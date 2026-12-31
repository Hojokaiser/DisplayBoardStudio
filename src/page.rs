//! The files of the page: packed by build.rs, or from an updated part. The browser gets one script instead of thirty.
use crate::{reply, App};
use std::io;
use std::net::TcpStream;

pub struct File { name: &'static str, data: &'static [u8], packed: bool, len: u32, crc: u32 }
include!(concat!(env!("OUT_DIR"), "/ui.rs"));

const CSP: &str = "Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'\r\n";

fn kind(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap() {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css",
        "svg" => "image/svg+xml",
        "woff2" => "font/woff2",
        _ => "text/plain; charset=utf-8",
    }
}
fn own(name: &str) -> Option<&'static File> { FILES.iter().find(|f| f.name == name) }

/// a·b in the arithmetic of CRC-32, where the highest bit is 1 and each step to the right is times x.
fn times(a: u32, mut b: u32) -> u32 {
    let mut p = 0;
    for bit in (0..32).rev() {
        if a >> bit & 1 != 0 { p ^= b; }
        b = if b & 1 != 0 { b >> 1 ^ 0xEDB8_8320 } else { b >> 1 };
    }
    p
}
/// The sum of two pieces after each other, from the sums of both.
fn join(first: u32, second: u32, len: u32) -> u32 {
    let (mut by, mut step, mut n) = (1 << 31, 1 << 23, len); // 1, and x^8: one byte further
    while n > 0 {
        if n & 1 != 0 { by = times(by, step); }
        step = times(step, step);
        n >>= 1;
    }
    times(by, first) ^ second
}
fn sum(text: &[u8]) -> u32 {
    !text.iter().fold(!0, |c, b| (0..8).fold(c ^ *b as u32, |c, _| if c & 1 != 0 { c >> 1 ^ 0xEDB8_8320 } else { c >> 1 }))
}

/// Files after each other in one gzip stream.
struct Stream { out: Vec<u8>, crc: u32, len: u32 }
impl Stream {
    fn new() -> Stream { Stream { out: vec![31, 139, 8, 0, 0, 0, 0, 0, 0, 255], crc: 0, len: 0 } }
    fn add(&mut self, crc: u32, len: u32) { self.crc = join(self.crc, crc, len); self.len = self.len.wrapping_add(len); }
    fn text(&mut self, text: &[u8]) {
        for part in text.chunks(65_535) {
            let n = part.len() as u16;
            self.out.push(0); // as it is, and not the last block
            self.out.extend(n.to_le_bytes());
            self.out.extend((!n).to_le_bytes());
            self.out.extend(part);
        }
        self.add(sum(text), text.len() as u32);
    }
    fn file(&mut self, app: &App, name: &str) -> bool {
        if let Some(t) = app.parts.asset(name) { self.text(&t); return true; }
        let Some(f) = own(name) else { return false };
        if f.packed { self.out.extend(f.data); self.add(f.crc, f.len); } else { self.text(f.data); }
        true
    }
    fn end(mut self) -> Vec<u8> {
        self.out.extend([3, 0]); // an empty last block
        self.out.extend(self.crc.to_le_bytes());
        self.out.extend(self.len.to_le_bytes());
        self.out
    }
}

/// The page itself, and the scripts that all.js holds: all but the first, which looks after new parts.
fn html(app: &App) -> (String, Vec<String>) {
    let name = if app.mode() == "screen" { "viewer.html" } else { "designer.html" };
    let text = String::from_utf8_lossy(own(name).map_or(&[], |f| f.data)).into_owned();
    let (mut page, mut scripts) = (String::new(), Vec::new());
    for l in text.lines() {
        match l.strip_prefix("<script src=\"").and_then(|r| r.strip_suffix("\"></script>")) {
            Some(s) if s != "boot.js" => { if scripts.is_empty() { page += "<script src=\"all.js\"></script>\n"; } scripts.push(s.to_string()); }
            _ => { page += l; page.push('\n'); }
        }
    }
    (page, scripts)
}

pub fn send(app: &App, name: &str, out: &TcpStream) -> io::Result<()> {
    const GZIP: &str = "Content-Encoding: gzip\r\n";
    if name.is_empty() {
        app.parts.starting(if app.mode() == "screen" { "screen" } else { "board" });
        return reply(out, "200 OK", kind(".html"), CSP, html(app).0.as_bytes());
    }
    let mut s = Stream::new();
    if name == "all.js" {
        for f in html(app).1 { s.file(app, &f); }
        return reply(out, "200 OK", kind(name), GZIP, &s.end());
    }
    match own(name).filter(|_| !name.ends_with(".html")) {
        Some(f) if !f.packed && f.name != "credit.js" => match app.parts.asset(name) { // letters
            Some(new) => reply(out, "200 OK", kind(name), "", &new),
            None => reply(out, "200 OK", kind(name), "", f.data),
        },
        Some(_) => { s.file(app, name); reply(out, "200 OK", kind(name), GZIP, &s.end()) }
        None => reply(out, "404 Not Found", "text/plain", "", b""),
    }
}
pub fn changed(out: &TcpStream) -> io::Result<()> { reply(out, "200 OK", kind(".html"), CSP, crate::seal::CHANGED.as_bytes()) }
