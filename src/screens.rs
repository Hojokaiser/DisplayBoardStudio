//! A board maker (Designer) finds screens (Viewers) on the network, connects once with the code on their screen, and sends shows.
use crate::{json, ok_text, pack, random_hex, reply, App, Request};
use std::fs;
use std::io::{self, BufReader, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream, ToSocketAddrs, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

pub const PORT: u16 = 47811;
const CALL: &[u8] = b"VFLOWBOARD who is there";

/// This Viewer: lines "id", "name" and one key per connected Designer are kept in the file "screen".
pub struct Screen { file: PathBuf, id: String, name: String, code: String, keys: Vec<String>, wrong: u32, port: u16, report: Option<(Instant, String)>, link: String }

fn new_code() -> String { format!("{:06}", u64::from_str_radix(&random_hex(15), 16).unwrap() % 1_000_000) }

impl Screen {
    pub fn load(dir: &Path) -> Screen {
        let file = dir.join("screen");
        let text = fs::read_to_string(&file).unwrap_or_default();
        let mut l = text.lines().map(str::to_string);
        let known = l.next().zip(l.next());
        let (id, name) = known.unwrap_or_else(|| { let id = random_hex(16); let n = format!("Screen {}", &id[..3].to_uppercase()); (id, n) });
        Screen { file, id, name, code: new_code(), keys: l.collect(), wrong: 0, port: 0, report: None, link: String::new() }
    }
    fn save(&self) {
        let _ = crate::write_safely(&self.file, format!("{}\n{}\n{}", self.id, self.name, self.keys.join("\n")).as_bytes());
    }
    pub fn rename(&mut self, name: &str) {
        let n: String = name.chars().filter(|c| !c.is_control()).take(40).collect();
        if !n.trim().is_empty() { self.name = n.trim().to_string(); self.save(); }
    }
    pub fn info(&self) -> String {
        let address = my_address().filter(|_| self.port > 0).map(|ip| if self.port == PORT { ip.to_string() } else { format!("{ip}:{}", self.port) }).unwrap_or_default();
        format!("{{\"name\":{},\"code\":{},\"address\":{},\"turn\":{}}}", json(&self.name), json(&self.code), json(&address), json(&self.turn()))
    }
    /// What the screen's page says about itself: "playing" or "open", the board, the card with (after tabs) size, turn and place ("3/6"), then one line per problem.
    pub fn report(&mut self, text: String) { self.report = Some((Instant::now(), text)); }
    /// The seconds since the page last said something or -1, the internet link with how it went, and what the page said.
    fn status(&self) -> String {
        let (age, text) = self.report.as_ref().map_or((-1, ""), |r| (r.0.elapsed().as_secs() as i64, r.1.as_str()));
        format!("VFLOWBOARD\n{}\n{}\n{age}\n{}\n{text}", self.id, self.name, self.link)
    }
    /// The last line is what the page said about its size: "1920x1080", a space, and how it hangs.
    fn hello(&self) -> String {
        let size = self.report.as_ref().and_then(|r| r.1.lines().nth(2)).and_then(|l| l.split_once('\t')).map_or(String::new(), |l| l.1.replace('\t', " "));
        format!("VFLOWBOARD\n{}\n{}\n{}\n{size}", self.id, self.port, self.name)
    }
    /// How the screen hangs: "" (automatic), "no", "right", "left", "over" or the size of a billboard ("dots:1400x400+0+0", "fill:1400x400"), kept in the file "turn".
    fn turn(&self) -> String { fs::read_to_string(self.file.with_file_name("turn")).unwrap_or_default() }
    pub fn set_turn(&self, t: &str) -> bool { (["", "no", "right", "left", "over"].contains(&t) || billboard(t)) && crate::write_safely(&self.file.with_file_name("turn"), t.as_bytes()).is_ok() }
    /// The key for a right code. Five wrong ones change the code, so guessing leads nowhere.
    fn pair(&mut self, code: &str) -> Option<String> {
        if code != self.code {
            self.wrong += 1;
            if self.wrong >= 5 { self.code = new_code(); self.wrong = 0; }
            return None;
        }
        let key = random_hex(64);
        self.keys.push(key.clone());
        if self.keys.len() > 50 { self.keys.remove(0); }
        self.wrong = 0;
        self.code = new_code();
        self.save();
        Some(key)
    }
}

fn my_address() -> Option<IpAddr> {
    let s = UdpSocket::bind("0.0.0.0:0").ok()?;
    s.connect("192.0.2.1:9").ok()?; // sends nothing, only asks which address would be used
    s.local_addr().ok().map(|a| a.ip()).filter(|ip| !ip.is_loopback() && !ip.is_unspecified())
}

/// The Viewer's side.
pub fn listen(app: &Arc<App>) {
    let Ok(server) = TcpListener::bind(("0.0.0.0", PORT)).or_else(|_| TcpListener::bind("0.0.0.0:0")) else { return };
    app.screen.lock().unwrap().port = server.local_addr().map_or(0, |a| a.port());
    let a = app.clone();
    crate::apart(move || crate::accept(server, 16, move |s| crate::serve(s, |req| answer(&a, req, s))));
    let a = app.clone();
    crate::apart(move || follow(&a));
    let a = app.clone();
    crate::apart(move || {
        let Ok(s) = UdpSocket::bind(("0.0.0.0", PORT)) else { return };
        let mut b = [0; 64];
        loop {
            match s.recv_from(&mut b) {
                Ok((n, from)) if &b[..n] == CALL => { let _ = s.send_to(a.screen.lock().unwrap().hello().as_bytes(), from); }
                Ok(_) => {}
                Err(_) => std::thread::sleep(Duration::from_millis(200)),
            }
        }
    });
}

fn answer(app: &App, req: &mut Request, out: &TcpStream) -> io::Result<()> {
    // Browsers name the page a request comes from; a Designer never does.
    if req.header("origin").is_some() { return reply(out, "403 Forbidden", "text/plain", "", b""); }
    match (req.method.as_str(), req.path.as_str()) {
        ("GET", "/hello") => { let t = app.screen.lock().unwrap().hello(); ok_text(out, &t) }
        ("POST", "/pair") => {
            let code = req.text(20)?;
            std::thread::sleep(Duration::from_millis(400));
            let key = app.screen.lock().unwrap().pair(code.trim());
            ok_text(out, key.as_deref().unwrap_or("wrong"))
        }
        ("POST", "/show") => {
            let key = req.header("x-key").unwrap_or("").to_string();
            if key.len() != 64 || !app.screen.lock().unwrap().keys.contains(&key) { return ok_text(out, "key"); }
            let done = pack::read(app, &mut req.body).and_then(|show| crate::write_safely(&app.dir.join("screen.json"), show.as_bytes()));
            if done.is_ok() { app.tell(&app.shows); }
            ok_text(out, if done.is_ok() { "ok" } else { "failed" })
        }
        // The signature decides whether a part is used; the key only says who may bring one.
        ("POST", "/part") => {
            let known = app.screen.lock().unwrap().keys.iter().any(|k| Some(k.as_str()) == req.header("x-key"));
            if !known { return ok_text(out, "key"); }
            if req.body.limit() > crate::parts::MOST { return ok_text(out, "file"); }
            let mut b = Vec::new();
            req.body.read_to_end(&mut b)?;
            ok_text(out, match app.parts.install(&b) { Ok(_) => "ok", Err(e) => e })
        }
        ("POST", "/renew") => {
            let known = app.screen.lock().unwrap().keys.iter().any(|k| Some(k.as_str()) == req.header("x-key"));
            if known { app.tell(&app.renewed); }
            ok_text(out, if known { "ok" } else { "key" })
        }
        ("POST", "/status" | "/notice" | "/link" | "/turn") => {
            let known = app.screen.lock().unwrap().keys.iter().any(|k| Some(k.as_str()) == req.header("x-key"));
            if !known { return ok_text(out, "key"); }
            if req.path == "/status" { let t = app.screen.lock().unwrap().status(); return ok_text(out, &t); }
            let text = req.text(5000)?;
            if req.path == "/turn" {
                let done = app.screen.lock().unwrap().set_turn(&text);
                app.tell(&app.notices); // the page looks at both
                return ok_text(out, if done { "ok" } else { "failed" });
            }
            if req.path == "/link" {
                if !text.is_empty() && !text.starts_with("https://") && !text.starts_with("http://") || text.chars().any(char::is_control) { return ok_text(out, "failed"); }
                let done = crate::write_safely(&app.dir.join("link"), text.as_bytes()).is_ok();
                app.screen.lock().unwrap().link = if text.is_empty() { String::new() } else { format!("{text}\twait") };
                return ok_text(out, if done { "ok" } else { "failed" });
            }
            ok_text(out, &notice(app, &text))
        }
        _ => reply(out, "404 Not Found", "text/plain", "", b""),
    }
}

/// Looks at the internet link once a minute and plays the board that is there when it changes. The file "link" has
/// the address and, once a board came from it, that board's tag. Without tags the whole file is read every 15 minutes.
fn follow(app: &App) {
    let file = app.dir.join("link");
    // `broken`: the tag of a board that could not be used, so that it is not loaded again every minute.
    let (mut last, mut next, mut broken) = (String::new(), Instant::now(), String::new());
    loop {
        let text = fs::read_to_string(&file).unwrap_or_default();
        let (url, seen) = text.split_once('\n').unwrap_or((&text, ""));
        if url != last { last = url.to_string(); next = Instant::now(); broken.clear(); }
        if !url.is_empty() && Instant::now() >= next {
            let (mut wait, part) = (60, app.dir.join("link.part"));
            let known = if broken.is_empty() { seen } else { &broken };
            let how = match board_at(url, known, &part) {
                Ok(None) => {
                    if known.starts_with("sum ") { wait = 900; }
                    if broken.is_empty() { "ok" } else { "bad" }
                }
                // Someone may have changed the link meanwhile.
                Ok(Some(_)) if fs::read_to_string(&file).unwrap_or_default() != text => "wait",
                Ok(Some(tag)) => {
                    if tag.starts_with("sum ") { wait = 900; }
                    match fs::File::open(&part).and_then(|f| pack::read(app, &mut BufReader::new(f))).and_then(|show| crate::write_safely(&app.dir.join("screen.json"), show.as_bytes())) {
                        Ok(()) => { let _ = crate::write_safely(&file, format!("{url}\n{tag}").as_bytes()); broken.clear(); app.tell(&app.shows); "ok" }
                        Err(e) => { if matches!(e.kind(), io::ErrorKind::InvalidData | io::ErrorKind::UnexpectedEof) { broken = tag; } "bad" }
                    }
                }
                Err(e) => e,
            };
            let _ = fs::remove_file(&part);
            let mut s = app.screen.lock().unwrap();
            if s.link.is_empty() || s.link.starts_with(url) { s.link = format!("{url}\t{how}"); }
            next = Instant::now() + Duration::from_secs(wait);
        }
        std::thread::sleep(Duration::from_secs(2));
    }
}

/// Reads the board at a link into the file `part`, unless it is the one we have, and gives its tag. A board can be as big as
/// its videos, so it goes to the disk and not into memory; and to spare that, only when it is a new one.
fn board_at(url: &str, seen: &str, part: &Path) -> Result<Option<String>, &'static str> {
    const NONE: u64 = 0xcbf2_9ce4_8422_2325;
    let add = |sum: &mut u64, b: &[u8]| for x in b { *sum = (*sum ^ *x as u64).wrapping_mul(0x100_0000_01b3); };
    let mut sum = NONE;
    if seen.starts_with("sum ") {
        // This place gives no tags. Is it still the same?
        crate::net::newer(url, "", &mut |b| { add(&mut sum, b); true })?;
        if seen == format!("sum {sum:016x}") { return Ok(None); }
        sum = NONE;
    }
    let mut file = None;
    let tag = crate::net::newer(url, seen, &mut |b| {
        add(&mut sum, b);
        if file.is_none() { file = fs::File::create(part).ok(); }
        file.as_mut().is_some_and(|f| f.write_all(b).is_ok())
    })?;
    Ok(tag.map(|t| if t.is_empty() { format!("sum {sum:016x}") } else { t }))
}

/// The file "notices" has one line per notice: id, tab, JSON. An empty text asks for them, "id\njson" puts one there and "id\n" takes it off.
fn notice(app: &App, text: &str) -> String {
    let file = app.dir.join("notices");
    let _one = app.write.lock().unwrap();
    let old = fs::read_to_string(&file).unwrap_or_default();
    if text.is_empty() { return format!("list\n{old}"); }
    let (id, json) = text.split_once('\n').unwrap_or((text, ""));
    if id.is_empty() || id.len() > 24 || !id.bytes().all(|b| b.is_ascii_alphanumeric()) || json.chars().any(char::is_control) { return "failed".into(); }
    let mut l: Vec<String> = old.lines().filter(|l| l.split('\t').next() != Some(id)).map(str::to_string).collect();
    if !json.is_empty() { l.push(format!("{id}\t{json}")); }
    let from = l.len().saturating_sub(50);
    if crate::write_safely(&file, l[from..].join("\n").as_bytes()).is_err() { return "failed".into(); }
    app.tell(&app.notices);
    "ok".into()
}

// ---- The Designer's side
fn entry(hello: &str, ip: IpAddr) -> Option<(String, String)> {
    let mut l = hello.lines();
    if l.next()? != "VFLOWBOARD" { return None; }
    let (id, port, name) = (l.next()?, l.next()?.parse::<u16>().ok()?, l.next()?);
    if id.len() != 16 || !id.bytes().all(|b| b.is_ascii_hexdigit()) { return None; }
    Some((id.into(), format!("{{\"id\":{},\"name\":{},\"addr\":{},\"size\":{}}}", json(id), json(name), json(&format!("{ip}:{port}")), json(l.next().unwrap_or("")))))
}

/// Screens that answer: all on this network, or the one at an address someone typed.
pub fn find(addr: &str) -> String {
    let mut found: Vec<(String, String)> = Vec::new();
    if !addr.is_empty() {
        if let Ok((ip, text)) = call(addr, "GET", "/hello", "", 0, |_| Ok(())) { found.extend(entry(&text, ip)); }
    } else if let Ok(s) = UdpSocket::bind("0.0.0.0:0") {
        let _ = s.set_broadcast(true);
        let _ = s.set_read_timeout(Some(Duration::from_millis(200)));
        let mut to = vec![Ipv4Addr::BROADCAST, Ipv4Addr::LOCALHOST];
        if let Some(IpAddr::V4(me)) = my_address() { let o = me.octets(); to.push(Ipv4Addr::new(o[0], o[1], o[2], 255)); }
        for t in to { let _ = s.send_to(CALL, (t, PORT)); }
        let (start, mut b) = (Instant::now(), [0; 500]);
        while start.elapsed() < Duration::from_millis(900) {
            if let Ok((n, from)) = s.recv_from(&mut b) {
                if let Some(e) = entry(&String::from_utf8_lossy(&b[..n]), from.ip()) {
                    match found.iter_mut().find(|f| f.0 == e.0) {
                        Some(f) if from.ip().is_loopback() => *f = e, // this very computer
                        Some(_) => {}
                        None => found.push(e),
                    }
                }
            }
        }
    }
    format!("[{}]", found.into_iter().map(|f| f.1).collect::<Vec<_>>().join(","))
}

fn call(addr: &str, method: &str, path: &str, key: &str, len: u64, body: impl FnOnce(&mut TcpStream) -> io::Result<()>) -> io::Result<(IpAddr, String)> {
    let addr = addr.trim().trim_start_matches("http://").trim_end_matches('/');
    let full = if addr.contains(':') { addr.to_string() } else { format!("{addr}:{PORT}") };
    let to: SocketAddr = full.to_socket_addrs()?.find(|a| a.is_ipv4()).ok_or(io::ErrorKind::NotFound)?;
    let mut s = TcpStream::connect_timeout(&to, Duration::from_secs(4))?;
    s.set_read_timeout(Some(Duration::from_secs(if path == "/show" { 60 } else { 8 })))?;
    s.set_write_timeout(Some(Duration::from_secs(30)))?;
    s.set_nodelay(true)?;
    let key = if key.is_empty() { String::new() } else { format!("X-Key: {key}\r\n") };
    s.write_all(format!("{method} {path} HTTP/1.1\r\nHost: {to}\r\nContent-Length: {len}\r\nConnection: close\r\n{key}\r\n").as_bytes())?;
    let sent = body(&mut s);
    let mut text = String::new();
    s.take(300_000).read_to_string(&mut text)?;
    let answer = text.split_once("\r\n\r\n").map(|p| p.1.to_string()).ok_or(io::ErrorKind::InvalidData)?;
    if answer.is_empty() { sent?; }
    Ok((to.ip(), answer))
}

pub fn pair(addr: &str, code: &str) -> String {
    call(addr, "POST", "/pair", "", code.len() as u64, |s| s.write_all(code.as_bytes())).map_or("none".into(), |a| a.1)
}

/// Gives a screen the parts that were updated here, then has it load its page again.
pub fn send_parts(app: &App, addr: &str, key: &str) -> String {
    if !key.bytes().all(|b| b.is_ascii_hexdigit()) { return "key".into(); }
    let mut new = false;
    for b in app.parts.files() {
        match call(addr, "POST", "/part", key, b.len() as u64, |s| s.write_all(&b)).map(|a| a.1) {
            Ok(a) if a == "ok" => new = true,
            Ok(a) if a == "old" => {}
            Ok(a) => return a,
            Err(_) => return "none".into(),
        }
    }
    if new { ask("/renew", addr, key, "") } else { "ok".into() }
}
/// "/status" or "/notice" at a screen that knows the key; "none" if it doesn't answer.
pub fn ask(path: &str, addr: &str, key: &str, text: &str) -> String {
    if !key.bytes().all(|b| b.is_ascii_hexdigit()) { return "key".into(); }
    call(addr, "POST", path, key, text.len() as u64, |s| s.write_all(text.as_bytes())).map_or("none".into(), |a| a.1)
}

pub fn send(app: &App, addr: &str, key: &str, files: &[String], show: &str) -> &'static str {
    if !key.bytes().all(|b| b.is_ascii_hexdigit()) { return "key"; }
    let Ok((head, size)) = pack::head(app, files, show) else { return "failed" };
    match call(addr, "POST", "/show", key, size, |s| pack::write(app, &head, files, s)) {
        Ok((_, a)) if a == "ok" => "ok",
        Ok((_, a)) if a == "key" => "key",
        _ => "failed",
    }
}

/// "dots:1400x400+0+0" or "fill:1400x400": see areaOf in ui/player.js.
fn billboard(t: &str) -> bool {
    let Some(t) = t.strip_prefix("dots:").or_else(|| t.strip_prefix("fill:")) else { return false };
    let mut p = t.split('+');
    let num = |s: &str, least: usize| s.len() >= least && s.len() <= 4 && s.bytes().all(|b| b.is_ascii_digit());
    let size = p.next().and_then(|s| s.split_once('x')).is_some_and(|(w, h)| num(w, 2) && num(h, 2));
    let place: Vec<_> = p.collect();
    size && (place.is_empty() || place.len() == 2 && place.iter().all(|s| num(s, 1)))
}
