//! BSFX effects from the downloadable component "bsfx" (Luma & Sonus Studio's library, made for any app). Nothing of it is
//! built in or packed: `components.json` says where the archive is and what its SHA-256 is, the page asks to get it, and
//! it is unpacked into `<data>/components/bsfx/<version>` (lib/, effects/, NOTICE.txt). libbsfx is then loaded at run time.
//! Without it the app is the same as before: the page offers its own six effects and a button to get these.
//!
//! api/bsfx              what is offered and installed, with every effect's effect.json
//! api/bsfx/get          downloads and installs it          api/bsfx/file   installs the same archive from a file
//! api/bsfx/run?<name>   "<w> <h>\n<setting> <value>...\n...\n\n" and w*h RGBA pixels: the same pixels with the effect
//!
//! If the library's calls change, BSFX_ABI goes up and an old app refuses the new library (the page then says so).
use std::collections::HashMap;
use std::ffi::c_char;
use std::fs;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const LIST: &str = include_str!("components.json");
const UNIFORM_FLOATS: usize = 1024;
/// Where a downloaded component is offered. The Windows program is 32-bit, and the library has no such build.
const PLATFORM: Option<&str> = if cfg!(all(target_os = "linux", target_arch = "x86_64")) { Some("linux-x86_64") } else { None };
const LIB_FILE: &str = if cfg!(windows) { "bsfx.dll" } else { "libbsfx.so" };
/// The biggest picture: 16384 x 16384.
const MOST_PIXELS: usize = 1 << 28;

// ---- The component list: a little JSON reader, enough for components.json
#[derive(Debug, Clone, PartialEq)]
pub enum Json { Null, Bool(bool), Num(f64), Str(String), List(Vec<Json>), Map(Vec<(String, Json)>) }
impl Json {
    pub fn parse(t: &str) -> Option<Json> {
        let mut at = 0;
        let v = value(t.as_bytes(), &mut at)?;
        skip(t.as_bytes(), &mut at);
        (at == t.len()).then_some(v)
    }
    pub fn get(&self, k: &str) -> Option<&Json> { if let Json::Map(m) = self { m.iter().find(|e| e.0 == k).map(|e| &e.1) } else { None } }
    pub fn str(&self) -> Option<&str> { if let Json::Str(s) = self { Some(s) } else { None } }
    pub fn num(&self) -> Option<f64> { if let Json::Num(n) = self { Some(*n) } else { None } }
    pub fn list(&self) -> &[Json] { if let Json::List(l) = self { l } else { &[] } }
}
fn skip(b: &[u8], at: &mut usize) { while *at < b.len() && b[*at].is_ascii_whitespace() { *at += 1; } }
fn value(b: &[u8], at: &mut usize) -> Option<Json> {
    skip(b, at);
    let word = |at: &mut usize, w: &str, v: Json| { if b[*at..].starts_with(w.as_bytes()) { *at += w.len(); Some(v) } else { None } };
    match *b.get(*at)? {
        b'{' | b'[' => {
            let map = b[*at] == b'{';
            let (end, mut m, mut l) = (if map { b'}' } else { b']' }, vec![], vec![]);
            *at += 1;
            skip(b, at);
            if b.get(*at) == Some(&end) { *at += 1; } else {
                loop {
                    if map {
                        skip(b, at);
                        let Json::Str(k) = value(b, at)? else { return None };
                        skip(b, at);
                        if b.get(*at) != Some(&b':') { return None; }
                        *at += 1;
                        m.push((k, value(b, at)?));
                    } else { l.push(value(b, at)?); }
                    skip(b, at);
                    match b.get(*at)? { b',' => *at += 1, c if *c == end => { *at += 1; break } _ => return None }
                }
            }
            Some(if map { Json::Map(m) } else { Json::List(l) })
        }
        b'"' => {
            let mut s = Vec::new();
            *at += 1;
            loop {
                let c = *b.get(*at)?;
                *at += 1;
                match c {
                    b'"' => return String::from_utf8(s).ok().map(Json::Str),
                    b'\\' => {
                        let e = *b.get(*at)?;
                        *at += 1;
                        let one = match e { b'n' => '\n', b't' => '\t', b'r' => '\r', b'b' => '\u{8}', b'f' => '\u{c}', b'u' => {
                            let n = u32::from_str_radix(std::str::from_utf8(b.get(*at..*at + 4)?).ok()?, 16).ok()?;
                            *at += 4;
                            char::from_u32(n).unwrap_or('\u{fffd}')
                        } c => c as char };
                        s.extend_from_slice(one.encode_utf8(&mut [0; 4]).as_bytes());
                    }
                    c => s.push(c),
                }
            }
        }
        b't' => word(at, "true", Json::Bool(true)),
        b'f' => word(at, "false", Json::Bool(false)),
        b'n' => word(at, "null", Json::Null),
        _ => {
            let from = *at;
            while *at < b.len() && (b[*at].is_ascii_digit() || b"+-.eE".contains(&b[*at])) { *at += 1; }
            std::str::from_utf8(&b[from..*at]).ok()?.parse().ok().map(Json::Num)
        }
    }
}

/// The archive for this system: (version, url, sha256, size).
pub fn offered() -> Option<(String, String, String, u64)> {
    let all = Json::parse(LIST)?;
    let c = all.get("components")?.list().iter().find(|c| c.get("id").and_then(Json::str) == Some("bsfx"))?;
    let f = c.get("files")?.get(PLATFORM?)?;
    let url = f.get("url")?.str()?;
    let sha = f.get("sha256")?.str()?;
    if url.is_empty() || sha.len() != 64 || f.get("unpack").and_then(Json::str) != Some("tar") { return None; }
    Some((c.get("version")?.str()?.to_string(), url.to_string(), sha.to_ascii_lowercase(), f.get("size")?.num()? as u64))
}

// ---- Getting it
fn folder(data: &Path) -> PathBuf { data.join("components").join("bsfx") }
/// The version that is unpacked and whole, if any.
fn installed(data: &Path) -> Option<(String, PathBuf)> {
    let v = fs::read_to_string(folder(data).join("current")).ok()?.trim().to_string();
    let dir = folder(data).join(&v);
    (fine_name(&v) && dir.join("lib").join(LIB_FILE).is_file()).then_some((v, dir))
}
fn fine_name(n: &str) -> bool { !n.is_empty() && n.len() < 64 && n != "." && n != ".." && n.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c)) }

#[cfg(unix)]
fn sha256(b: &[u8]) -> Option<String> { Some(ring::digest::digest(&ring::digest::SHA256, b).as_ref().iter().map(|x| format!("{x:02x}")).collect()) }
#[cfg(not(unix))]
fn sha256(_: &[u8]) -> Option<String> { None }

/// Checks the archive against the list and unpacks it. Only plain files and folders, with names that stay inside.
pub fn install(data: &Path, archive: &[u8]) -> Result<String, &'static str> {
    let (version, _, sha, _) = offered().ok_or("none")?;
    if sha256(archive).as_deref() != Some(sha.as_str()) { return Err("sum"); }
    let mut tar = Vec::new();
    flate2::read::GzDecoder::new(archive).take(512 << 20).read_to_end(&mut tar).map_err(|_| "broken")?;
    let top = folder(data);
    let part = top.join(format!("{version}.part"));
    let _ = fs::remove_dir_all(&part);
    let done = untar(&tar, &part).and_then(|()| if part.join("lib").join(LIB_FILE).is_file() { Ok(()) } else { Err("broken") });
    let done = done.and_then(|()| {
        let dir = top.join(&version);
        let _ = fs::remove_dir_all(&dir);
        fs::rename(&part, &dir).map_err(|_| "write")?;
        crate::write_safely(&top.join("current"), version.as_bytes()).map_err(|_| "write")
    });
    if done.is_err() { let _ = fs::remove_dir_all(&part); return done.map(|()| version); }
    // Versions before this one are not needed any more. One that is loaded now stays usable until the app ends.
    for e in fs::read_dir(&top).into_iter().flatten().flatten() {
        if e.path().is_dir() && e.file_name() != version.as_str() { let _ = fs::remove_dir_all(e.path()); }
    }
    Ok(version)
}
fn untar(t: &[u8], to: &Path) -> Result<(), &'static str> {
    fs::create_dir_all(to).map_err(|_| "write")?;
    let mut at = 0;
    while at + 512 <= t.len() {
        let h = &t[at..at + 512];
        if h.iter().all(|&b| b == 0) { return Ok(()); }
        let text = |r: std::ops::Range<usize>| { let f = &h[r]; String::from_utf8_lossy(&f[..f.iter().position(|&b| b == 0).unwrap_or(f.len())]).into_owned() };
        let size = usize::from_str_radix(text(124..136).trim(), 8).map_err(|_| "broken")?;
        // the longer names of POSIX tar; GNU tar keeps other things there
        let (prefix, name) = (if &h[257..263] == b"ustar\0" { text(345..500) } else { String::new() }, text(0..100));
        let name = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
        let body = t.get(at + 512..at + 512 + size).ok_or("broken")?;
        at += 512 + size.div_ceil(512) * 512;
        // extra facts about the next entry (pax), not needed here
        if matches!(h[156], b'x' | b'g') { continue; }
        let parts: Vec<&str> = name.split('/').filter(|p| !p.is_empty() && *p != ".").collect();
        if parts.iter().any(|p| !fine_name(p) || p.starts_with('.')) || name.starts_with('/') { return Err("broken"); }
        if parts.is_empty() { continue; }
        let path = parts.iter().fold(to.to_path_buf(), |p, n| p.join(n));
        match h[156] {
            b'5' => fs::create_dir_all(&path).map_err(|_| "write")?,
            b'0' | 0 => {
                if let Some(p) = path.parent() { fs::create_dir_all(p).map_err(|_| "write")?; }
                fs::write(&path, body).map_err(|_| "write")?;
            }
            _ => return Err("broken"),
        }
    }
    Ok(())
}

// ---- Using it
type E = *mut std::ffi::c_void;
struct Lib {
    load: unsafe extern "C" fn(*const c_char) -> E,
    error: unsafe extern "C" fn(E) -> *const c_char,
    uniforms: unsafe extern "C" fn(E, *mut f32, i32, i32, f64, i32),
    set: unsafe extern "C" fn(E, *mut f32, *const c_char, *const f32, i32) -> i32,
    margin: unsafe extern "C" fn(E, *const f32) -> i32,
    run: unsafe extern "C" fn(E, *mut u8, i32, i32, *mut f32, i32) -> i32,
    gpu_reason: unsafe extern "C" fn() -> *const c_char,
    gpu_release_all: unsafe extern "C" fn(),
}
#[cfg(unix)]
fn open_lib(path: &Path) -> Option<Lib> {
    use std::os::unix::ffi::OsStrExt;
    let p = std::ffi::CString::new(path.as_os_str().as_bytes()).ok()?;
    // Stays loaded until the app ends: its graphics threads may still be about.
    let h = unsafe { libc::dlopen(p.as_ptr(), libc::RTLD_NOW | libc::RTLD_LOCAL) };
    if h.is_null() { return None; }
    let f = |n: &str| { let n = std::ffi::CString::new(format!("bsfx_{n}")).unwrap(); let f = unsafe { libc::dlsym(h, n.as_ptr()) }; (!f.is_null()).then_some(f) };
    unsafe {
        const ABI: i32 = 1; // BSFX_ABI in bsfx.h: the calls and layout this was written for
        let abi: unsafe extern "C" fn() -> i32 = std::mem::transmute(f("abi")?);
        if abi() != ABI { libc::dlclose(h); return None; }
        Some(Lib {
            load: std::mem::transmute(f("load")?), error: std::mem::transmute(f("error")?), uniforms: std::mem::transmute(f("uniforms")?),
            set: std::mem::transmute(f("set")?), margin: std::mem::transmute(f("margin")?), run: std::mem::transmute(f("run")?),
            gpu_reason: std::mem::transmute(f("gpu_reason")?), gpu_release_all: std::mem::transmute(f("gpu_release_all")?),
        })
    }
}
#[cfg(not(unix))]
fn open_lib(_: &Path) -> Option<Lib> { None }

struct State { lib: Option<(Lib, PathBuf)>, effects: HashMap<String, E>, used: Instant, holds_card: bool }
// The library's effects are only touched under the lock.
unsafe impl Send for State {}
fn state() -> &'static Mutex<State> {
    static S: OnceLock<Mutex<State>> = OnceLock::new();
    S.get_or_init(|| {
        // The graphics card's memory goes back 30 seconds after the last effect.
        std::thread::spawn(|| loop {
            std::thread::sleep(Duration::from_secs(5));
            let mut s = state().lock().unwrap();
            if s.holds_card && s.used.elapsed() > Duration::from_secs(30) {
                if let Some((l, _)) = &s.lib { unsafe { (l.gpu_release_all)() } }
                s.holds_card = false;
            }
        });
        Mutex::new(State { lib: None, effects: HashMap::new(), used: Instant::now(), holds_card: false })
    })
}
fn said(p: *const c_char) -> Option<String> { (!p.is_null()).then(|| unsafe { std::ffi::CStr::from_ptr(p) }.to_string_lossy().into_owned()) }

/// Runs one effect of the component on w*h RGBA pixels, in place. settings: (id, 1 to 4 values).
pub fn apply(data: &Path, name: &str, px: &mut [u8], w: usize, h: usize, settings: &[(String, Vec<f32>)]) -> Result<(), String> {
    if !fine_name(name) || w == 0 || h == 0 || w * h > MOST_PIXELS || px.len() != w * h * 4 { return Err("bad".into()); }
    let (_, dir) = installed(data).ok_or("none")?;
    let mut s = state().lock().unwrap();
    if s.lib.is_none() { s.lib = Some((open_lib(&dir.join("lib").join(LIB_FILE)).ok_or("old")?, dir.clone())); }
    let e = match s.effects.get(name) {
        Some(e) => *e,
        None => {
            let at = s.lib.as_ref().unwrap().1.join("effects").join(format!("{name}.bsfx"));
            if !at.join("effect.json").is_file() { return Err("missing".into()); }
            let p = std::ffi::CString::new(at.to_string_lossy().as_bytes()).map_err(|_| "bad")?;
            let e = unsafe { (s.lib.as_ref().unwrap().0.load)(p.as_ptr()) };
            if e.is_null() { return Err("missing".into()); }
            s.effects.insert(name.into(), e);
            e
        }
    };
    s.used = Instant::now();
    s.holds_card = true;
    let l = &s.lib.as_ref().unwrap().0;
    unsafe {
        if let Some(why) = said((l.error)(e)) { return Err(why); }
        let mut u = vec![0f32; UNIFORM_FLOATS];
        (l.uniforms)(e, u.as_mut_ptr(), w as i32, h as i32, 0.0, 0);
        for (id, v) in settings {
            let Ok(id) = std::ffi::CString::new(id.as_str()) else { return Err("bad".into()) };
            if v.is_empty() || v.len() > 4 || (l.set)(e, u.as_mut_ptr(), id.as_ptr(), v.as_ptr(), v.len() as i32) != 0 { return Err("bad".into()); }
        }
        let m = (l.margin)(e, u.as_ptr());
        if (l.run)(e, px.as_mut_ptr(), w as i32, h as i32, u.as_mut_ptr(), m) != 0 {
            return Err(said((l.error)(e)).or_else(|| said((l.gpu_reason)())).unwrap_or_else(|| "card".into()));
        }
    }
    s.used = Instant::now();
    Ok(())
}

/// What the page sees: {"offered": version, "size": bytes, "have": version, "effects": [{"name": folder, "e": effect.json}]}
pub fn about(data: &Path) -> String {
    let (offer, size) = offered().map_or((String::new(), 0), |o| (o.0, o.3));
    let mut effects = vec![];
    let have = installed(data).map(|(v, dir)| {
        let mut l: Vec<_> = fs::read_dir(dir.join("effects")).into_iter().flatten().flatten().filter_map(|e| {
            let n = e.file_name().to_string_lossy().strip_suffix(".bsfx").filter(|n| fine_name(n))?.to_string();
            let j = fs::read_to_string(e.path().join("effect.json")).ok()?;
            Json::parse(&j).is_some().then(|| format!("{{\"name\":{},\"e\":{}}}", crate::json(&n), j.trim()))
        }).collect();
        l.sort();
        effects = l;
        v
    }).unwrap_or_default();
    format!("{{\"offered\":{},\"size\":{size},\"have\":{},\"effects\":[{}]}}", crate::json(&offer), crate::json(&have), effects.join(","))
}

/// The head of api/bsfx/run: "<w> <h>" and one line per setting.
pub fn head(t: &str) -> Option<(usize, usize, Vec<(String, Vec<f32>)>)> {
    let mut lines = t.lines();
    let (w, h) = lines.next()?.split_once(' ')?;
    let mut set = vec![];
    for l in lines {
        let mut p = l.split(' ');
        let id = p.next()?.to_string();
        let v: Option<Vec<f32>> = p.map(|x| x.parse().ok().filter(|f: &f32| f.is_finite())).collect();
        set.push((id, v?));
    }
    Some((w.parse().ok()?, h.parse().ok()?, set))
}

pub fn answer(app: &crate::App, route: &str, query: &str, req: &mut crate::Request, out: &std::net::TcpStream) -> io::Result<()> {
    let failed = |e: &str| crate::reply(out, "502 Bad Gateway", "text/plain; charset=utf-8", "", e.as_bytes());
    let done = |r: Result<String, &str>| match r { Ok(v) => crate::ok_text(out, &v), Err(e) => failed(e) };
    match route {
        "api/bsfx" => crate::reply(out, "200 OK", "application/json", "", about(&app.dir).as_bytes()),
        "api/bsfx/get" => {
            let Some((_, url, _, size)) = offered() else { return failed("none") };
            done(match crate::net::grab(&url) {
                Ok((200, b)) if b.len() as u64 == size => install(&app.dir, &b),
                Ok((200, _)) => Err("sum"),
                Ok(_) => Err("http"),
                Err(e) => Err(e),
            })
        }
        "api/bsfx/file" => {
            if req.body.limit() > 64 << 20 { return failed("sum"); }
            let mut b = Vec::new();
            req.body.read_to_end(&mut b)?;
            done(install(&app.dir, &b))
        }
        "api/bsfx/run" => {
            if req.body.limit() > (MOST_PIXELS * 4 + 65536) as u64 { return failed("big"); }
            let mut b = Vec::new();
            req.body.read_to_end(&mut b)?;
            let Some(cut) = b.windows(2).position(|w| w == b"\n\n").filter(|&c| c < 65536) else { return failed("bad") };
            let Some((w, h, set)) = std::str::from_utf8(&b[..cut]).ok().and_then(head) else { return failed("bad") };
            let mut px = b.split_off(cut + 2);
            match apply(&app.dir, query, &mut px, w, h, &set) {
                Ok(()) => crate::reply(out, "200 OK", "application/octet-stream", "", &px),
                Err(e) => failed(&e),
            }
        }
        _ => crate::reply(out, "404 Not Found", "text/plain", "", b""),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_the_list() {
        assert_eq!(Json::parse(r#"{"a": [1, -2.5e1, "x\"\u00e9"], "b": {}, "c": null}"#).unwrap().get("a").unwrap().list()[2], Json::Str("x\"é".into()));
        assert!(Json::parse("{\"a\": 1,}").is_none());
        if PLATFORM.is_some() { let o = offered().unwrap(); assert_eq!((o.0.as_str(), o.2.len()), ("0.1", 64)); }
    }
    #[test]
    fn reads_settings() {
        assert_eq!(head("4 2\nlevels 3\ntint 1 0.5 0 1"), Some((4, 2, vec![("levels".into(), vec![3.0]), ("tint".into(), vec![1.0, 0.5, 0.0, 1.0])])));
        assert_eq!(head("4 2\nlevels x"), None);
    }
}
