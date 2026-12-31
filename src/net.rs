//! Reading links and checking servers. Errors are short words that the page turns into sentences.
use std::io;
use std::io::Write;
#[cfg(unix)]
use std::io::Read;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::time::{Duration, Instant};

type Answer = Result<(u16, Vec<u8>), &'static str>;
type Headers = Vec<(String, String)>;
type Full = Result<(u16, Headers, Vec<u8>), &'static str>;

/// What to ask for: only whether it answers, how much and how long at most, extra header lines, a form to send, and whether to stay at this address.
struct Ask<'a> { head_only: bool, max: usize, secs: u64, extra: &'a str, post: Option<&'a str>, stay: bool }

fn split(url: &str) -> Option<(bool, String, u16, String)> {
    let (tls, rest) = if let Some(r) = url.strip_prefix("https://") { (true, r) } else { (false, url.strip_prefix("http://")?) };
    let rest = rest.split('#').next()?;
    let cut = rest.find(['/', '?']).unwrap_or(rest.len());
    let (host, path) = rest.split_at(cut);
    let (name, port) = match host.rsplit_once(':') {
        Some((n, p)) if !p.contains(']') => (n, p.parse().ok()?),
        _ => (host, if tls { 443 } else { 80 }),
    };
    let fine = !name.is_empty() && url.chars().all(|c| !c.is_control() && c != ' ') && !name.contains('@');
    let path = if path.starts_with('/') { path.to_string() } else { format!("/{path}") };
    // Letters outside ASCII in the path are sent as %XX.
    let path = path.bytes().map(|b| if b.is_ascii() { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
    fine.then(|| (tls, name.to_string(), port, path))
}
fn why(e: &io::Error) -> &'static str {
    match e.kind() {
        io::ErrorKind::TimedOut | io::ErrorKind::WouldBlock => "timeout",
        io::ErrorKind::InvalidData => "cert",
        _ => "connect",
    }
}
fn connect(host: &str, port: u16, limit: Duration) -> Result<TcpStream, &'static str> {
    let name = host.trim_start_matches('[').trim_end_matches(']');
    let all: Vec<SocketAddr> = (name, port).to_socket_addrs().map_err(|_| "dns")?.collect();
    let mut last = "dns";
    for a in all.iter().take(4) {
        match TcpStream::connect_timeout(a, limit) { Ok(s) => return Ok(s), Err(e) => last = why(&e) }
    }
    Err(last)
}

/// Gets a link, following redirects. With `head_only` the content is left out.
/// A picture or a piece of music.
pub fn grab(url: &str) -> Answer { fetch(url, &Ask { head_only: false, max: 30 << 20, secs: 90, extra: "", post: None, stay: false }).map(|a| (a.0, a.2)) }
pub fn get(url: &str, head_only: bool) -> Answer {
    fetch(url, &Ask { head_only, max: 5 << 20, secs: 20, extra: "", post: None, stay: false }).map(|a| (a.0, a.2))
}
/// With a key (a whole header line) or a form, which must not follow a redirect to someone else.
pub fn private(url: &str, key: &str, form: Option<&str>) -> Answer {
    let extra = if key.is_empty() { String::new() } else { format!("{key}\r\n") };
    fetch(url, &Ask { head_only: false, max: 10 << 20, secs: 40, extra: &extra, post: form, stay: true }).map(|a| (a.0, a.2))
}
fn fetch(url: &str, ask: &Ask) -> Full {
    let url = url.trim();
    split(url).ok_or("bad")?;
    if cfg!(windows) || std::env::var_os("VFS_CURL").is_some() { curl(url, ask) } else { direct(url, ask) }
}

/// A board at a link, if it isn't the one with the tag `seen`; with its own tag, which is empty if the other side gives none.
pub fn newer(url: &str, seen: &str) -> Result<Option<(Vec<u8>, String)>, &'static str> {
    let extra = match seen.split_once(' ') {
        Some(("etag", t)) => format!("If-None-Match: {t}\r\n"),
        Some(("date", t)) => format!("If-Modified-Since: {t}\r\n"),
        _ => String::new(),
    };
    let (status, headers, body) = fetch(url, &Ask { head_only: false, max: 300 << 20, secs: 900, extra: &extra, post: None, stay: false })?;
    let get = |k: &str, n: &str| headers.iter().find(|h| h.0 == k).map(|h| format!("{n} {}", h.1));
    match status {
        304 => Ok(None),
        200 => {
            let tag = get("etag", "etag").or_else(|| get("last-modified", "date")).unwrap_or_default();
            Ok(if !tag.is_empty() && tag == seen { None } else { Some((body, tag)) })
        }
        401 | 403 => Err("private"),
        404 | 410 => Err("gone"),
        _ => Err("http"),
    }
}

/// Windows has curl, which knows the company's certificates and proxies.
fn curl(url: &str, ask: &Ask) -> Full {
    let head_only = ask.head_only;
    let heads = std::env::temp_dir().join(format!("vfs-{}", crate::random_hex(12)));
    let exe = std::env::var_os("SystemRoot").map_or("curl".into(), |r| std::path::PathBuf::from(r).join("System32\\curl.exe"));
    let mut c = std::process::Command::new(exe);
    c.args(["-q", if ask.stay { "-s" } else { "-sL" }, "-K", "-", "--proto", "=http,https", "--proto-redir", "=http,https", "--max-redirs", "6", "--connect-timeout", "8", "-g",
        "-A", "DisplayBoardStudio", "-w", "\n%{http_code}"]);
    c.args(["--max-time", &ask.secs.to_string(), "--max-filesize", &ask.max.to_string(), "-D"]).arg(&heads);
    if head_only { c.args(["-o", if cfg!(windows) { "NUL" } else { "/dev/null" }]); }
    c.arg("--url").arg(url).stdin(std::process::Stdio::piped()).stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null());
    // Keys go in through a pipe: other programs can read a command line.
    let quote = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    let mut told: String = ask.extra.lines().map(|l| format!("header = \"{}\"\n", quote(l))).collect();
    if let Some(f) = ask.post { told += &format!("data = \"{}\"\n", quote(f)); }
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut c, 0x0800_0000); // no black window
    let out = c.spawn().and_then(|mut p| { p.stdin.take().map_or(Ok(()), |mut i| i.write_all(told.as_bytes()))?; p.wait_with_output() }).map_err(|_| "connect");
    let text = String::from_utf8_lossy(&std::fs::read(&heads).unwrap_or_default()).into_owned();
    let _ = std::fs::remove_file(&heads);
    let out = out?;
    match out.status.code() {
        Some(0) => {}
        Some(6) => return Err("dns"),
        Some(28) => return Err("timeout"),
        Some(35 | 51 | 58 | 60 | 77) => return Err("cert"),
        Some(63) if !head_only => return Err("big"),
        Some(63) => {}
        _ => return Err("connect"),
    }
    let cut = out.stdout.iter().rposition(|b| *b == b'\n').ok_or("http")?;
    let status = std::str::from_utf8(&out.stdout[cut + 1..]).ok().and_then(|s| s.trim().parse().ok()).ok_or("http")?;
    // After redirects there are several blocks of headers: the last one counts.
    let last = text.trim_end().replace("\r\n", "\n");
    let headers = last.rsplit("\n\n").next().unwrap_or("").lines().filter_map(|l| l.split_once(':')).map(|(k, v)| (k.to_ascii_lowercase(), v.trim().to_string())).collect();
    let mut body = out.stdout;
    body.truncate(cut);
    Ok((status, headers, body))
}

#[cfg(windows)]
fn direct(_: &str, _: &Ask) -> Full { Err("connect") }

#[cfg(unix)]
fn direct(first: &str, want: &Ask) -> Full {
    let mut url = first.to_string();
    for _ in 0..7 {
        let (tls, host, port, path) = split(&url).ok_or("bad")?;
        let s = connect(&host, port, Duration::from_secs(8))?;
        s.set_read_timeout(Some(Duration::from_secs(12))).map_err(|_| "connect")?;
        s.set_write_timeout(Some(Duration::from_secs(12))).map_err(|_| "connect")?;
        let name = if port == if tls { 443 } else { 80 } { host.clone() } else { format!("{host}:{port}") };
        let (how, form) = want.post.map_or(("GET", String::new()), |f| ("POST", format!("Content-Type: application/x-www-form-urlencoded\r\nContent-Length: {}\r\n", f.len())));
        let ask = format!("{how} {path} HTTP/1.1\r\nHost: {name}\r\nUser-Agent: DisplayBoardStudio\r\nAccept: */*\r\nAccept-Encoding: identity\r\nConnection: close\r\n{form}{}\r\n{}", want.extra, want.post.unwrap_or(""));
        let (status, headers, body) = if tls {
            let id = rustls::pki_types::ServerName::try_from(host.trim_matches(['[', ']']).to_string()).map_err(|_| "bad")?;
            let c = rustls::ClientConnection::new(trust()?, id).map_err(|_| "cert")?;
            talk(rustls::StreamOwned::new(c, s), &ask, want)?
        } else { talk(s, &ask, want)? };
        let to = headers.iter().find(|h| h.0 == "location").map(|h| h.1.clone());
        match to {
            Some(to) if !want.stay && (300..400).contains(&status) => {
                let base = format!("{}://{name}", if tls { "https" } else { "http" });
                url = if to.contains("://") { to } else if let Some(r) = to.strip_prefix("//") { format!("{}://{r}", if tls { "https" } else { "http" }) }
                    else if to.starts_with('/') { base + &to } else { format!("{base}{}/{to}", path.split('?').next().unwrap().rsplit_once('/').map_or("", |p| p.0)) };
            }
            _ => return Ok((status, headers, body)),
        }
    }
    Err("http")
}

/// The certificates this system trusts.
#[cfg(unix)]
fn trust() -> Result<std::sync::Arc<rustls::ClientConfig>, &'static str> {
    use rustls::pki_types::{pem::PemObject, CertificateDer};
    static CONFIG: std::sync::OnceLock<Option<std::sync::Arc<rustls::ClientConfig>>> = std::sync::OnceLock::new();
    #[allow(deprecated)]
    CONFIG.get_or_init(|| {
        let own = std::env::var("SSL_CERT_FILE").ok();
        let places = ["/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt", "/etc/ssl/ca-bundle.pem", "/etc/ssl/cert.pem"];
        let file = own.as_deref().into_iter().chain(places).find(|p| std::path::Path::new(p).is_file())?;
        let mut roots = rustls::RootCertStore::empty();
        roots.add_parsable_certificates(CertificateDer::pem_file_iter(file).ok()?.flatten());
        let c = rustls::ClientConfig::builder_with_provider(rustls::crypto::ring::default_provider().into()).with_safe_default_protocol_versions().ok()?;
        Some(c.with_root_certificates(roots).with_no_client_auth().into())
    }).clone().ok_or("cert")
}

#[cfg(unix)]
fn talk(mut s: impl Read + Write, ask: &str, want: &Ask) -> Full {
    let max = want.max;
    use std::io::{BufRead, BufReader};
    s.write_all(ask.as_bytes()).and_then(|_| s.flush()).map_err(|e| why(&e))?;
    let (mut r, start) = (BufReader::new(s), Instant::now());
    let (mut status, mut headers) = (0, Vec::new());
    loop {
        let mut line = Vec::new();
        let n = r.by_ref().take(16 << 10).read_until(b'\n', &mut line).map_err(|e| why(&e))?;
        let line = String::from_utf8_lossy(&line).trim_end().to_string();
        if status == 0 {
            status = line.strip_prefix("HTTP/1.").and_then(|l| l.split(' ').nth(1)).and_then(|c| c.parse::<u16>().ok()).ok_or("http")?;
        } else if line.is_empty() {
            if status >= 200 { break; }
            status = 0; // "100 Continue" and the like: the real answer follows
        } else if let Some((k, v)) = line.split_once(':') {
            headers.push((k.to_ascii_lowercase(), v.trim().to_string()));
        }
        if n == 0 || headers.len() > 200 { return Err("http"); }
    }
    let mut body = Vec::new();
    if want.head_only || (300..400).contains(&status) || status == 204 { return Ok((status, headers, body)); }
    let get = |k: &str| headers.iter().find(|h| h.0 == k).map(|h| h.1.to_ascii_lowercase());
    // Reads up to `n` bytes; false if the connection ended first.
    let take = |r: &mut BufReader<_>, n: usize, body: &mut Vec<u8>| -> Result<bool, &'static str> {
        if n > max || body.len() + n > max { return Err("big"); }
        let (end, mut b) = (body.len() + n, [0; 16 << 10]);
        while body.len() < end {
            if start.elapsed() > Duration::from_secs(want.secs) { return Err("timeout"); }
            let some = (end - body.len()).min(b.len());
            match r.read(&mut b[..some]) {
                Ok(0) => return Ok(false),
                Ok(k) => body.extend_from_slice(&b[..k]),
                Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(false),
                Err(e) => return Err(why(&e)),
            }
        }
        Ok(true)
    };
    if get("transfer-encoding").is_some_and(|v| v.contains("chunked")) {
        loop {
            let mut line = String::new();
            r.by_ref().take(1000).read_line(&mut line).map_err(|e| why(&e))?;
            let n = usize::from_str_radix(line.split(';').next().unwrap().trim(), 16).map_err(|_| "http")?;
            if n == 0 { break; }
            if !take(&mut r, n, &mut body)? { return Err("http"); }
            let mut end = String::new();
            r.by_ref().take(2).read_line(&mut end).map_err(|e| why(&e))?;
        }
    } else if let Some(n) = get("content-length").and_then(|v| v.parse().ok()) {
        if !take(&mut r, n, &mut body)? { return Err("http"); }
    } else {
        while take(&mut r, 1, &mut body)? { if body.len() == max { return Err("big"); } }
    }
    Ok((status, headers, body))
}

/// {"state": "up" | "warn" | "down", "ms", "code", "err"}. A web address must give a page; for a plain
/// name or number it is enough that the machine answers, even if only to say that nothing listens there.
pub fn check(address: &str) -> String {
    let start = Instant::now();
    let say = |state: &str, code: u16, err: &str| format!("{{\"state\":\"{state}\",\"ms\":{},\"code\":{code},\"err\":\"{err}\"}}", start.elapsed().as_millis());
    let page = address.starts_with("http://") || address.starts_with("https://");
    let bare = address.split_once(':').is_none_or(|(_, p)| p.parse::<u16>().is_err());
    // "shop.com" is a website; "192.168.1.5" and "server1" are machines.
    let site = !page && bare && address.parse::<std::net::IpAddr>().is_err() && address.contains('.');
    if page || site {
        let url = if page { address.to_string() } else { format!("https://{address}") };
        let r = match get(&url, true) { Err("connect" | "timeout") if site => get(&format!("http://{address}"), true), r => r };
        return match r {
            Ok((c, _)) if c >= 500 => say("down", c, ""),
            Ok((c, _)) if c >= 400 => say("warn", c, ""),
            Ok((c, _)) => say("up", c, ""),
            Err("cert") => say("warn", 0, "cert"),
            Err(e) => say("down", 0, e),
        };
    }
    if !bare {
        let (h, p) = address.rsplit_once(':').unwrap();
        return match connect(h, p.parse().unwrap_or(0), Duration::from_secs(5)) { Ok(_) => say("up", 0, ""), Err(e) => say("down", 0, e) };
    }
    let (tx, rx) = std::sync::mpsc::channel();
    for port in [443, 80, 22, 445, 3389, 53] {
        let (tx, host) = (tx.clone(), address.to_string());
        std::thread::spawn(move || {
            let up = (host.as_str(), port).to_socket_addrs().ok().and_then(|mut a| a.next()).is_some_and(|a| match TcpStream::connect_timeout(&a, Duration::from_secs(4)) {
                Ok(_) => true,
                Err(e) => e.kind() == io::ErrorKind::ConnectionRefused,
            });
            let _ = tx.send(up);
        });
    }
    drop(tx);
    if rx.iter().any(|up| up) { say("up", 0, "") } else { say("down", 0, "timeout") }
}
