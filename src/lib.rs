//! Display Board Studio on a PC. The program keeps the files, reads links, checks servers and talks to other
//! screens; the page in `ui` draws everything, in a window of the browser that is already there.
//!
//! One app with two sides: the board maker (ui/designer) and the screen (ui/viewer), which is only a page view.
//! The page's own server listens on 127.0.0.1 only and needs a secret in its address. On a device that is
//! a screen, a second one listens on the network and accepts a show from a board maker that knows its code.
mod bsfx;
#[cfg(windows)]
mod install;
mod net;
mod pack;
mod parts;
mod seal;
mod screens;
mod stats;
mod till;
mod window;

use std::collections::HashSet;
use std::fs;
use std::io::{self, BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering::SeqCst};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub struct App {
    pub dir: PathBuf,
    token: String,
    /// Goes up when a show arrives over the network.
    pub shows: AtomicU64,
    /// Goes up when a notice arrives or is taken off.
    pub notices: AtomicU64,
    pages: AtomicUsize,
    last_page: Mutex<Instant>,
    prepared: Mutex<(Vec<String>, String)>,
    pub screen: Mutex<screens::Screen>,
    pub write: Mutex<()>,
    listening: AtomicBool,
    pub parts: parts::Parts,
    /// Goes up when another device brought new parts.
    pub renewed: AtomicU64,
}

impl App {
    /// "board", "screen", or "" until someone has chosen.
    pub fn mode(&self) -> String { fs::read_to_string(self.dir.join("mode")).unwrap_or_default() }
    fn listen_if_screen(self: &Arc<App>) {
        if seal::genuine() && self.mode() == "screen" && !self.listening.swap(true, SeqCst) { screens::listen(self); }
    }
}

pub fn random_hex(chars: usize) -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut s = String::new();
    while s.len() < chars {
        // Each RandomState has secret keys from the system's random source.
        let mut h = std::collections::hash_map::RandomState::new().build_hasher();
        h.write_usize(s.len());
        s += &format!("{:016x}", h.finish());
    }
    s.truncate(chars);
    s
}

/// Writes a file so that a power cut leaves either the old or the new one.
pub fn write_safely(path: &Path, data: &[u8]) -> io::Result<()> {
    let tmp = path.with_extension("new");
    let mut f = fs::File::create(&tmp)?;
    f.write_all(data)?;
    f.sync_all()?;
    drop(f);
    fs::rename(tmp, path)
}

fn data_dir() -> PathBuf {
    // The PortableApps.com starter says where its folder Data is.
    if let Some(d) = std::env::var_os("DISPLAY_BOARD_STUDIO_DATA").map(PathBuf::from).filter(|d| d.is_absolute() && d.is_dir()) {
        return d;
    }
    // A folder "DisplayBoardStudio-data" beside the program, such as the AppImage on a USB stick, keeps everything.
    let exe = std::env::var_os("APPIMAGE").map(PathBuf::from).or_else(|| std::env::current_exe().ok());
    if let Some(beside) = exe.as_deref().and_then(Path::parent).map(|p| p.join("DisplayBoardStudio-data")) {
        if beside.is_dir() {
            return beside;
        }
    }
    let home = |v: &str| std::env::var_os(v).map(PathBuf::from).filter(|p| p.is_absolute());
    let base = if cfg!(windows) { home("APPDATA") } else { home("XDG_DATA_HOME").or_else(|| home("HOME").map(|h| h.join(".local/share"))) };
    let base = base.unwrap_or_else(std::env::temp_dir);
    let dir = base.join("DisplayBoardStudio");
    // Until December 2026 the app was called Visual Flow Studio: its boards, screens and settings come along once. The old folder stays.
    let old = base.join("VisualFlowStudio");
    if !dir.exists() && old.join("media").is_dir() {
        let part = base.join("DisplayBoardStudio.part");
        let _ = fs::remove_dir_all(&part);
        if let Err(e) = copy_all(&old, &part, true).and_then(|()| fs::rename(&part, &dir)) {
            eprintln!("The boards of Visual Flow Studio could not be copied: {e}");
            let _ = fs::remove_dir_all(&part);
        }
    }
    dir
}
/// Copies a folder. top: leaves out what belongs to a running app.
fn copy_all(from: &Path, to: &Path, top: bool) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let (kind, name) = (e.file_type()?, e.file_name());
        if top && (name == "window" || name == "running") { continue; }
        if kind.is_dir() { copy_all(&e.path(), &to.join(&name), false)?; } else if kind.is_file() { fs::copy(e.path(), to.join(&name))?; }
    }
    Ok(())
}

pub struct Request {
    pub method: String,
    pub path: String,
    pub headers: Vec<(String, String)>,
    pub body: io::Take<BufReader<TcpStream>>,
}

impl Request {
    pub fn read(stream: &TcpStream) -> Option<Request> {
        stream.set_read_timeout(Some(Duration::from_secs(60))).ok()?;
        stream.set_write_timeout(Some(Duration::from_secs(60))).ok()?;
        let mut r = BufReader::new(stream.try_clone().ok()?).take(32 << 10);
        let mut line = String::new();
        r.read_line(&mut line).ok()?;
        let mut parts = line.split_whitespace();
        let (method, path) = (parts.next()?.to_string(), parts.next()?.to_string());
        let mut headers = Vec::new();
        loop {
            let mut line = String::new();
            if r.read_line(&mut line).ok()? == 0 {
                return None;
            }
            let line = line.trim_end();
            if line.is_empty() {
                break;
            }
            let (k, v) = line.split_once(':')?;
            headers.push((k.to_ascii_lowercase(), v.trim().to_string()));
        }
        let mut req = Request { method, path, headers, body: r };
        let len = req.header("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
        req.body.set_limit(len);
        Some(req)
    }
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers.iter().find(|h| h.0 == name).map(|h| h.1.as_str())
    }
    pub fn text(&mut self, max: u64) -> io::Result<String> {
        let left = self.body.limit();
        if left > max {
            return Err(io::Error::other("too long"));
        }
        let mut s = String::new();
        self.body.read_to_string(&mut s)?;
        if s.len() as u64 != left {
            return Err(io::ErrorKind::UnexpectedEof.into());
        }
        Ok(s)
    }
}

pub fn reply(mut out: &TcpStream, status: &str, kind: &str, extra: &str, body: &[u8]) -> io::Result<()> {
    write!(out, "HTTP/1.1 {status}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\
        X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n{extra}\r\n", body.len())?;
    out.write_all(body)
}
pub fn ok_text(out: &TcpStream, body: &str) -> io::Result<()> {
    reply(out, "200 OK", "text/plain; charset=utf-8", "", body.as_bytes())
}

pub fn json(s: &str) -> String {
    let mut o = String::from("\"");
    for c in s.chars() {
        match c {
            '"' | '\\' => { o.push('\\'); o.push(c) }
            c if (c as u32) < 32 => o += &format!("\\u{:04x}", c as u32),
            c => o.push(c),
        }
    }
    o + "\""
}

const CSP: &str = "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'\r\n";

/// The phone version while someone looks at it here: its own scripts, but no way to this server.
const WEB_CSP: &str = "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; frame-ancestors 'self'; sandbox allow-scripts\r\n";
fn web_name(encoded: &str) -> String {
    let safe: String = encoded.replace("%20", " ").chars().filter(|c| c.is_ascii_alphanumeric() || " -_.".contains(*c)).collect();
    if safe.ends_with(".html") { safe } else { "menu.html".into() }
}

fn asset(mode: &str, name: &str) -> Option<(&'static str, &'static [u8])> {
    const JS: &str = "text/javascript; charset=utf-8";
    macro_rules! ui { ($f:literal) => { include_bytes!(concat!("../ui/", $f)) as &[u8] }; }
    Some(match name {
        "" => ("text/html; charset=utf-8", match mode { "screen" => ui!("viewer.html"), _ => ui!("designer.html") }),
        "app.css" => ("text/css", ui!("app.css")),
        "slides.css" => ("text/css", ui!("slides.css")),
        "data.js" => (JS, ui!("data.js")),
        "host.js" => (JS, ui!("host.js")),
        "qr.js" => (JS, ui!("qr.js")),
        "credit.js" => (JS, ui!("credit.js")),
        "page.js" => (JS, ui!("page.js")),
        "slides.js" => (JS, ui!("slides.js")),
        "player.js" => (JS, ui!("player.js")),
        "lock.js" => (JS, ui!("lock.js")),
        "cutout.js" => (JS, ui!("cutout.js")),
        "effects.js" => (JS, ui!("effects.js")),
        "looks.js" => (JS, ui!("looks.js")),
        "photo.js" => (JS, ui!("photo.js")),
        "share.js" => (JS, ui!("share.js")),
        "mp4.js" => (JS, ui!("mp4.js")),
        "video.js" => (JS, ui!("video.js")),
        "order.js" => (JS, ui!("order.js")),
        "inline.js" => (JS, ui!("inline.js")),
        "billboard.js" => (JS, ui!("billboard.js")),
        "about.js" => (JS, ui!("about.js")),
        "formats.js" => (JS, ui!("formats.js")),
        "campaign.js" => (JS, ui!("campaign.js")),
        "till.js" => (JS, ui!("till.js")),
        "many.js" => (JS, ui!("many.js")),
        "studio.js" => (JS, ui!("studio.js")),
        "props.js" => (JS, ui!("props.js")),
        "steps.js" => (JS, ui!("steps.js")),
        "choice.js" => (JS, ui!("choice.js")),
        "watch.js" => (JS, ui!("watch.js")),
        "manage.js" => (JS, ui!("manage.js")),
        "templates.js" => (JS, ui!("templates.js")),
        "free.js" => (JS, ui!("free.js")),
        "web.js" => (JS, ui!("web.js")),
        "web.css" => ("text/css", ui!("web.css")),
        "screens.js" => (JS, ui!("screens.js")),
        "boot.js" => (JS, ui!("boot.js")),
        "updates.js" => (JS, ui!("updates.js")),
        "schedule.js" => (JS, ui!("schedule.js")),
        "designer.js" => (JS, ui!("designer.js")),
        "viewer.js" => (JS, ui!("viewer.js")),
        "licenses.txt" => ("text/plain; charset=utf-8", ui!("licenses.txt")),
        "icon.svg" => ("image/svg+xml", ui!("icon.svg")),
        "OpenSans-Regular.woff2" => ("font/woff2", ui!("OpenSans-Regular.woff2")),
        "OpenSans-Bold.woff2" => ("font/woff2", ui!("OpenSans-Bold.woff2")),
        "OpenSans-Italic.woff2" => ("font/woff2", ui!("OpenSans-Italic.woff2")),
        "SourceSerif4-Regular.woff2" => ("font/woff2", ui!("SourceSerif4-Regular.woff2")),
        "SourceSerif4-Bold.woff2" => ("font/woff2", ui!("SourceSerif4-Bold.woff2")),
        "SourceSerif4-Italic.woff2" => ("font/woff2", ui!("SourceSerif4-Italic.woff2")),
        "Caladea-Regular.ttf" => ("font/ttf", ui!("Caladea-Regular.ttf")),
        "Caladea-Bold.ttf" => ("font/ttf", ui!("Caladea-Bold.ttf")),
        "Caladea-Italic.ttf" => ("font/ttf", ui!("Caladea-Italic.ttf")),
        "SourceCodePro-Regular.woff2" => ("font/woff2", ui!("SourceCodePro-Regular.woff2")),
        "SourceCodePro-Semibold.woff2" => ("font/woff2", ui!("SourceCodePro-Semibold.woff2")),
        "Inter-Regular.otf" => ("font/otf", ui!("Inter-Regular.otf")),
        "Inter-SemiBold.otf" => ("font/otf", ui!("Inter-SemiBold.otf")),
        "Inter-ExtraBold.otf" => ("font/otf", ui!("Inter-ExtraBold.otf")),
        _ => return None,
    })
}

fn send_media(app: &App, name: &str, range: Option<&str>, mut out: &TcpStream) -> io::Result<()> {
    let missing = || reply(out, "404 Not Found", "text/plain", "", b"");
    let Some(kind) = pack::media_type(name) else { return missing() };
    let Ok(mut f) = fs::File::open(app.dir.join("media").join(name)) else { return missing() };
    let size = f.metadata()?.len();
    let (mut from, mut to, mut part) = (0, size, false);
    if let Some((a, b)) = range.and_then(|r| r.strip_prefix("bytes=")).and_then(|r| r.split_once('-')) {
        match (a.parse::<u64>(), b.parse::<u64>()) {
            (Ok(a), b) => { from = a; to = b.map_or(size, |b| b.saturating_add(1).min(size)) }
            (_, Ok(last)) => from = size.saturating_sub(last),
            _ => {}
        }
        if from >= to {
            return reply(out, "416 Range Not Satisfiable", "text/plain", &format!("Content-Range: bytes */{size}\r\n"), b"");
        }
        part = true;
    }
    write!(out, "HTTP/1.1 {}\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nX-Content-Type-Options: nosniff\r\n\
        Cache-Control: private, max-age=86400\r\nConnection: close\r\n", if part { "206 Partial Content" } else { "200 OK" }, to - from)?;
    if part {
        write!(out, "Content-Range: bytes {from}-{}/{size}\r\n", to - 1)?;
    }
    out.write_all(b"\r\n")?;
    f.seek(SeekFrom::Start(from))?;
    io::copy(&mut f.take(to - from), &mut out)?;
    Ok(())
}

fn events(app: &App, mut out: &TcpStream) -> io::Result<()> {
    write!(out, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 1000\n\n")?;
    let (mut seen, mut told, mut quiet) = (app.shows.load(SeqCst), app.notices.load(SeqCst), 0);
    let renewed = app.renewed.load(SeqCst);
    loop {
        std::thread::sleep(Duration::from_millis(250));
        let now = app.shows.load(SeqCst);
        let notices = app.notices.load(SeqCst);
        quiet += 1;
        if app.renewed.load(SeqCst) != renewed { return out.write_all(b"event: part\ndata: 1\n\n"); }
        if notices != told {
            told = notices;
            out.write_all(b"event: notice\ndata: 1\n\n")?;
        }
        if now != seen {
            seen = now;
            out.write_all(b"event: show\ndata: 1\n\n")?;
        } else if quiet % 8 == 0 {
            out.write_all(b":\n\n")?;
        }
    }
}

fn file_name(encoded: &str) -> String {
    let safe: String = encoded.replace("%20", " ").chars().filter(|c| c.is_ascii_alphanumeric() || " -_.".contains(*c)).collect();
    if safe.ends_with(".displayboard") { safe } else { "board.displayboard".into() }
}

fn handle(app: &Arc<App>, out: &TcpStream, port: u16) -> io::Result<()> {
    let Some(mut req) = Request::read(out) else { return Ok(()) };
    let host = req.header("host").unwrap_or("").to_string();
    let inside = req.path.strip_prefix('/').and_then(|p| p.strip_prefix(app.token.as_str())).and_then(|p| p.strip_prefix('/')).map(str::to_string);
    let (Some(path), true) = (inside, host == format!("127.0.0.1:{port}")) else {
        return reply(out, "403 Forbidden", "text/plain", "", b"Open Display Board Studio from its icon.");
    };
    // A page of another site must not be able to post here, even if it learned the address.
    if req.method == "POST" && req.header("origin").is_some_and(|o| o != format!("http://{host}")) {
        return reply(out, "403 Forbidden", "text/plain", "", b"");
    }
    if !seal::genuine() { return reply(out, "200 OK", "text/html; charset=utf-8", CSP, seal::CHANGED.as_bytes()); }
    let failed = |e: &str| reply(out, "502 Bad Gateway", "text/plain; charset=utf-8", "", e.as_bytes());
    let (route, query) = path.split_once('?').unwrap_or((&path, ""));
    let file = app.dir.join(match query { "screen" => "screen.json", "notices" => "notices", _ => "shows.json" });
    match (req.method.as_str(), route) {
        ("GET", "api/load") => match fs::read(&file) {
            Ok(b) => reply(out, "200 OK", "application/json", "", &b),
            Err(e) if e.kind() == io::ErrorKind::NotFound => ok_text(out, ""),
            Err(e) => failed(&e.to_string()),
        },
        ("POST", "api/save") => {
            let text = req.text(50 << 20)?;
            let _one = app.write.lock().unwrap();
            match write_safely(&file, text.as_bytes()) { Ok(()) => ok_text(out, ""), Err(e) => failed(&e.to_string()) }
        }
        ("POST", "api/media") => match pack::store(app, query, &mut req.body) { Ok(n) => ok_text(out, &n), Err(e) => failed(&e.to_string()) },
        ("GET", r) if r.starts_with("media/") => send_media(app, &r[6..], req.header("range"), out),
        ("POST", "api/clean") => {
            let text = req.text(4 << 20)?;
            pack::clean(app, &text.lines().collect::<HashSet<_>>());
            ok_text(out, "")
        }
        ("POST", "api/fetch") => match net::get(&req.text(8192)?, false) {
            Ok((status, body)) => reply(out, "200 OK", "text/plain; charset=utf-8", &format!("X-Status: {status}\r\n"), &body),
            Err(e) => failed(e),
        },
        ("POST", "api/till") => match till::ask(app, &req.text(64 << 10)?) {
            Ok((status, body)) => reply(out, "200 OK", "text/plain; charset=utf-8", &format!("X-Status: {status}\r\n"), &body),
            Err(e) => failed(e),
        },
        ("POST", "api/grab") => match net::grab(&req.text(8192)?) {
            Ok((status, body)) => reply(out, "200 OK", "application/octet-stream", &format!("X-Status: {status}\r\n"), &body),
            Err(e) => failed(e),
        },
        ("POST", "api/check") => reply(out, "200 OK", "application/json", "", net::check(req.text(8192)?.trim()).as_bytes()),
        ("GET", "api/stats") => reply(out, "200 OK", "application/json", "", stats::json(&app.dir).as_bytes()),
        ("POST", "api/prepare") => {
            let text = req.text(50 << 20)?;
            let (files, show) = text.trim_start_matches('\n').split_once("\n\n").map_or((vec![], text.trim_start().to_string()), |(f, s)| (f.lines().map(str::to_string).collect(), s.to_string()));
            *app.prepared.lock().unwrap() = (files, show);
            ok_text(out, "")
        }
        // The phone version: one web file, to look at or to save.
        ("POST", "api/webfile") => { let t = req.text(60 << 20)?; match write_safely(&app.dir.join("phone.html"), t.as_bytes()) { Ok(()) => ok_text(out, ""), Err(e) => failed(&e.to_string()) } }
        ("GET", r) if r == "api/web" || r.starts_with("api/webfile/") => match fs::read(app.dir.join("phone.html")) {
            Ok(b) if r == "api/web" => reply(out, "200 OK", "text/html; charset=utf-8", WEB_CSP, &b),
            Ok(b) => reply(out, "200 OK", "application/octet-stream", &format!("Content-Disposition: attachment; filename=\"{}\"\r\n", web_name(&r[12..])), &b),
            Err(e) => failed(&e.to_string()),
        },
        ("GET", r) if r.starts_with("api/export/") => {
            let (files, show) = app.prepared.lock().unwrap().clone();
            let (head, size) = match pack::head(app, &files, &show) { Ok(h) => h, Err(e) => return failed(&e.to_string()) };
            let mut w = out;
            write!(w, "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: {size}\r\nConnection: close\r\nCache-Control: no-store\r\n\
                Content-Disposition: attachment; filename=\"{}\"\r\n\r\n", file_name(&r[11..]))?;
            pack::write(app, &head, &files, &mut w)
        }
        ("POST", "api/import") => match pack::read(app, &mut req.body) { Ok(show) => ok_text(out, &show), Err(e) => failed(&e.to_string()) },
        ("POST", "api/screens") => { let a = req.text(300)?; ok_text(out, &screens::find(a.trim())) }
        ("POST", "api/pair") => {
            let t = req.text(300)?;
            let (addr, code) = t.split_once('\n').unwrap_or((&t, ""));
            ok_text(out, &screens::pair(addr, code))
        }
        ("POST", "api/send") => {
            let t = req.text(50 << 20)?;
            let mut p = t.splitn(3, '\n');
            let (addr, key, rest) = (p.next().unwrap_or(""), p.next().unwrap_or(""), p.next().unwrap_or(""));
            let (files, show) = match rest.strip_prefix('\n').filter(|r| r.starts_with('\n') || r.starts_with('{')) {
                Some(s) => (vec![], s.trim_start()),
                None => rest.split_once("\n\n").map_or((vec![], rest), |(f, s)| (f.lines().map(str::to_string).collect(), s)),
            };
            ok_text(out, screens::send(app, addr, key, &files, show))
        }
        ("POST", "api/status" | "api/notice" | "api/link" | "api/turn") => {
            let t = req.text(6000)?;
            let mut p = t.splitn(3, '\n');
            let (addr, key, rest) = (p.next().unwrap_or(""), p.next().unwrap_or(""), p.next().unwrap_or(""));
            ok_text(out, &screens::ask(&route[3..], addr, key, rest))
        }
        ("POST", "api/hang") => { let t = req.text(40)?; if app.screen.lock().unwrap().set_turn(&t) { ok_text(out, "") } else { failed("turn") } }
        ("POST", "api/report") => { let t = req.text(20_000)?; app.screen.lock().unwrap().report(t); ok_text(out, "") }
        ("POST", "api/mode") => {
            let mode = req.text(20)?;
            if !["board", "screen"].contains(&mode.as_str()) { return failed("mode"); }
            if let Err(e) = write_safely(&app.dir.join("mode"), mode.as_bytes()) { return failed(&e.to_string()); }
            app.listen_if_screen();
            ok_text(out, "")
        }
        ("GET", "api/info") => reply(out, "200 OK", "application/json", "", app.screen.lock().unwrap().info().as_bytes()),
        ("POST", "api/rename") => {
            let name = req.text(400)?;
            app.screen.lock().unwrap().rename(&name);
            ok_text(out, "")
        }
        ("GET", "api/events") => {
            app.pages.fetch_add(1, SeqCst);
            let r = events(app, out);
            app.pages.fetch_sub(1, SeqCst);
            *app.last_page.lock().unwrap() = Instant::now();
            r
        }
        (_, r) if r == "api/bsfx" || r.starts_with("api/bsfx/") => bsfx::answer(app, r, query, &mut req, out),
        ("GET", "api/parts") => ok_text(out, &app.parts.list()),
        ("GET", "api/trial") => ok_text(out, if app.parts.on_trial() { "1" } else { "" }),
        ("POST", "api/works") => { app.parts.works(if app.mode() == "screen" { "screen" } else { "board" }); ok_text(out, "") }
        ("POST", "api/part") => {
            if req.body.limit() > parts::MOST { return failed("file"); }
            let mut b = Vec::new();
            req.body.read_to_end(&mut b)?;
            match app.parts.install(&b) { Ok(id) => ok_text(out, &id), Err(e) => failed(e) }
        }
        ("POST", "api/partback") => { let id = req.text(40)?; app.parts.undo(&id); ok_text(out, "") }
        ("POST", "api/partsend") => { let t = req.text(400)?; let (addr, key) = t.split_once('\n').unwrap_or((&t, "")); ok_text(out, &screens::send_parts(app, addr, key)) }
        ("GET", "api/ping") => { window::open(app, &format!("http://127.0.0.1:{port}/{}/", app.token)); ok_text(out, "Display Board Studio") }
        ("GET", name) => match asset(&app.mode(), name) {
            Some((kind, body)) => {
                if name.is_empty() { app.parts.starting(if app.mode() == "screen" { "screen" } else { "board" }); }
                let new = app.parts.asset(name);
                reply(out, "200 OK", kind, if name.is_empty() { CSP } else { "" }, new.as_ref().map_or(body, |b| b.as_slice()))
            }
            None => reply(out, "404 Not Found", "text/plain", "", b""),
        },
        _ => reply(out, "405 Method Not Allowed", "text/plain", "", b""),
    }
}

/// If this Display Board Studio is already open, asks it to show its window.
fn already_open(running: &Path) -> bool {
    let Ok(text) = fs::read_to_string(running) else { return false };
    let Some((port, token)) = text.split_once(' ') else { return false };
    let Ok(port) = port.parse::<u16>() else { return false };
    let Ok(mut s) = TcpStream::connect_timeout(&([127, 0, 0, 1], port).into(), Duration::from_millis(700)) else { return false };
    let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = write!(s, "GET /{token}/api/ping HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n\r\n");
    let mut answer = String::new();
    let _ = s.take(2000).read_to_string(&mut answer);
    answer.ends_with("Display Board Studio")
}

pub fn run() {
    #[cfg(windows)]
    if install::handled() {
        return;
    }
    let dir = data_dir();
    let running = dir.join("running");
    if let Err(e) = fs::create_dir_all(dir.join("media")) {
        eprintln!("Display Board Studio can't write to {}: {e}", dir.display());
        std::process::exit(1);
    }
    if already_open(&running) {
        return;
    }
    let listener = TcpListener::bind("127.0.0.1:0").expect("no local port is free");
    let port = listener.local_addr().unwrap().port();
    let app = Arc::new(App {
        token: random_hex(40), shows: AtomicU64::new(0), notices: AtomicU64::new(0), pages: AtomicUsize::new(0), last_page: Mutex::new(Instant::now()),
        prepared: Default::default(), screen: Mutex::new(screens::Screen::load(&dir)), write: Mutex::new(()), listening: AtomicBool::new(false), parts: parts::Parts::load(&dir), renewed: AtomicU64::new(0), dir,
    });
    let _ = fs::remove_file(&running);
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        let _ = fs::set_permissions(&app.dir, fs::Permissions::from_mode(0o700));
        let _ = fs::OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(&running);
    }
    let _ = fs::write(&running, format!("{port} {}", app.token));
    app.listen_if_screen();
    let url = format!("http://127.0.0.1:{port}/{}/", app.token);
    {
        let app = app.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                let app = app.clone();
                std::thread::spawn(move || { let _ = handle(&app, &stream, port); });
            }
        });
    }
    if std::env::args().any(|a| a == "--no-window") {
        println!("{url}");
    } else {
        window::open(&app, &url);
    }
    // Ends a little after its last window has closed.
    let mut limit = Duration::from_secs(180);
    loop {
        std::thread::sleep(Duration::from_secs(1));
        if app.pages.load(SeqCst) > 0 {
            limit = Duration::from_secs(8);
            *app.last_page.lock().unwrap() = Instant::now();
        } else if app.last_page.lock().unwrap().elapsed() > limit {
            break;
        }
    }
    let _ = fs::remove_file(running);
}
