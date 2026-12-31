//! Reading prices from the shop's till. Each system is a JSON file, ui/till-*.json or a signed one that was added later
//! (docs/parts/till-*.till); ui/till.js reads the items as that file says. The keys stay in the file "till" here: they are
//! never given to the page, never part of a board and never sent anywhere but to the address they were first saved for.
use crate::{net, parts, write_safely, App};
use std::fs;
use std::io::Read;
use std::sync::Mutex;
use std::time::{Duration, Instant};

type Answer = Result<(u16, Vec<u8>), &'static str>;
/// What a system's file may ask for; a newer one needs a newer app.
const API: &str = "1";
const OWN: [&str; 3] = [include_str!("../ui/till-loyverse.json"), include_str!("../ui/till-zoho-inventory.json"), include_str!("../ui/till-zoho-books.json")];
/// The one-hour pass of a system that gives such passes, only in memory: which, since when, the pass.
static PASS: Mutex<Option<(String, Instant, String)>> = Mutex::new(None);

/// For the tests: a pretend till on this computer, never anywhere else.
fn at(real: &str) -> String {
    std::env::var("DBS_TILL_TEST").ok().filter(|t| t.strip_prefix("http://127.0.0.1:").is_some_and(|p| p.parse::<u16>().is_ok())).unwrap_or_else(|| real.into())
}
/// The text or number at "name": of an answer. The files of systems have these names only once.
fn field(json: &str, name: &str) -> Option<String> {
    let rest = json.split_once(&format!("\"{name}\""))?.1.trim_start().strip_prefix(':')?.trim_start();
    Some(match rest.strip_prefix('"') { Some(t) => t.split('"').next()?.replace("\\/", "/"), None => rest.split(|c: char| !c.is_ascii_digit()).next()?.into() })
}
fn plain(s: &str) -> bool { !s.is_empty() && s.len() < 500 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"-._~".contains(&b)) }

fn version(json: &str) -> u32 { field(json, "version").and_then(|v| v.parse().ok()).unwrap_or(0) }
fn name(json: &str) -> String { field(json, "id").unwrap_or_default() }
/// "VFLOWTILL", the makers' signature as in src/parts.rs, then the system's file.
fn signed(data: &str) -> Result<&str, &'static str> {
    let (sign, json) = data.strip_prefix("VFLOWTILL\n").and_then(|r| r.split_once('\n')).ok_or("file")?;
    if !parts::by_makers(json.as_bytes(), sign) { return Err("sign"); }
    if field(json, "api").as_deref() != Some(API) { return Err("app"); }
    let id = name(json);
    if id == "file" || id.is_empty() || !id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') { return Err("file"); }
    Ok(json)
}
/// Every system this copy knows, the newest file of each.
fn systems(app: &App) -> Vec<String> {
    let mut l: Vec<String> = OWN.iter().map(|s| s.to_string()).collect();
    for f in fs::read_dir(app.dir.join("tills")).into_iter().flatten().flatten() {
        let Ok(text) = fs::read_to_string(f.path()) else { continue };
        let Ok(json) = signed(&text) else { continue };
        match l.iter_mut().find(|s| name(s) == name(json)) {
            Some(s) => if version(json) > version(s) { *s = json.into() },
            None => l.push(json.into()),
        }
    }
    l
}
fn add(app: &App, data: &str) -> Result<(), &'static str> {
    let json = signed(data)?;
    if systems(app).iter().any(|s| name(s) == name(json) && version(s) >= version(json)) { return Err("old"); }
    fs::create_dir_all(app.dir.join("tills")).and_then(|()| write_safely(&app.dir.join("tills").join(name(json) + ".till"), data.as_bytes())).map_err(|_| "room")
}

/// What was saved for a till: which, its header, its host, the paths it may ask, and for passes also where to get them, id, secret and refresh key.
fn saved(app: &App, kind: &str) -> Result<Vec<String>, &'static str> {
    let text = fs::read_to_string(app.dir.join("till")).unwrap_or_default();
    text.lines().map(|l| l.split('\t').map(String::from).collect::<Vec<_>>()).find(|l| l[0] == kind).ok_or("none")
}
fn keep(app: &App, kind: &str, values: &[&str]) -> Result<(), &'static str> {
    if values.iter().any(|v| v.contains(['\t', '\n', '\r'])) { return Err("bad"); }
    let _one = app.write.lock().unwrap();
    let old = fs::read_to_string(app.dir.join("till")).unwrap_or_default();
    let mut lines: Vec<String> = old.lines().filter(|l| l.split('\t').next() != Some(kind)).map(String::from).collect();
    if !values.is_empty() { lines.push(format!("{kind}\t{}", values.join("\t"))); }
    *PASS.lock().unwrap() = None;
    write_safely(&app.dir.join("till"), lines.join("\n").as_bytes()).map_err(|_| "save")
}
/// Asks for a pass; gives the whole answer.
fn pass(url: &str, form: &str) -> Result<String, &'static str> {
    let path = url.splitn(4, '/').nth(3).unwrap_or("");
    let (_, body) = net::private(&format!("{}/{path}", at(url.strip_suffix(&format!("/{path}")).unwrap_or(url))), "", Some(form))?;
    let text = String::from_utf8_lossy(&body).into_owned();
    if field(&text, "access_token").is_some_and(|t| plain(&t)) { Ok(text) } else { Err("key") }
}
/// values: "name=value", one for each field of the system.
fn connect(app: &App, kind: &str, values: &[&str]) -> Result<(), &'static str> {
    let s = systems(app).into_iter().find(|s| name(s) == kind).ok_or("bad")?;
    let v: Vec<(&str, &str)> = values.iter().filter_map(|v| v.split_once('=')).collect();
    if v.iter().any(|v| !plain(v.1)) { return Err("bad"); }
    let get = |n: &str| v.iter().find(|v| v.0 == n).map_or("", |v| v.1);
    // Places for what the person typed, such as the name of their shop in the address.
    let fill = |n: &str| v.iter().fold(field(&s, n).unwrap_or_default(), |t, v| t.replace(&format!("{{{}}}", v.0), v.1));
    let (auth, mut host, paths) = (format!("{}: {}", field(&s, "header").unwrap_or("Authorization".into()), fill("auth")), fill("host"), fill("paths"));
    let mut all = vec![];
    if let Some(places) = field(&s, "signin") {
        let url = places.split(' ').filter_map(|p| p.split_once('=')).find(|p| p.0 == get("region")).ok_or("bad")?.1.to_string();
        let t = pass(&url, &format!("grant_type=authorization_code&client_id={}&client_secret={}&code={}", get("client"), get("secret"), get("code")))?;
        let refresh = field(&t, "refresh_token").filter(|r| plain(r)).ok_or("key")?;
        if let (Some(from), Some(like)) = (field(&s, "hostfrom"), field(&s, "hosttype")) {
            host = field(&t, &from).filter(|h| h.strip_prefix(like.as_str()).is_some_and(plain)).ok_or("http")?;
        }
        all = vec![url, get("client").into(), get("secret").into(), refresh];
    }
    if !host.strip_prefix("https://").is_some_and(plain) || host.contains(['{', '}']) || !paths.starts_with('/') { return Err("bad"); }
    all.splice(0..0, [auth, host, paths]);
    keep(app, kind, &all.iter().map(String::as_str).collect::<Vec<_>>())
}
fn get(app: &App, kind: &str, path: &str) -> Answer {
    let k = saved(app, kind)?;
    if k.len() < 4 || !path.starts_with(&k[3]) || path.contains("..") { return Err("bad"); }
    let url = format!("{}{path}", at(&k[2]));
    if k.len() < 8 { return net::private(&url, &k[1], None); }
    let mut again = true;
    loop {
        // Held while asking, so that two questions at once don't use up two passes.
        let one = {
            let mut p = PASS.lock().unwrap();
            if p.as_ref().is_none_or(|p| p.0 != kind || p.1.elapsed() > Duration::from_secs(3000)) {
                let t = pass(&k[4], &format!("grant_type=refresh_token&client_id={}&client_secret={}&refresh_token={}", k[5], k[6], k[7]))?;
                *p = Some((kind.into(), Instant::now(), field(&t, "access_token").ok_or("key")?));
            }
            p.as_ref().unwrap().2.clone()
        };
        let r = net::private(&url, &k[1].replace("{key}", &one), None)?;
        if r.0 != 401 || !again { return Ok(r); }
        (again, *PASS.lock().unwrap()) = (false, None);
    }
}
/// The first line says what to do, the second which till, the others are values.
pub fn ask(app: &App, text: &str) -> Answer {
    let (what, rest) = text.split_once('\n').unwrap_or((text, ""));
    let l: Vec<&str> = rest.split('\n').map(str::trim).collect();
    let done = |r: Result<(), &'static str>| r.map(|()| (200, vec![]));
    match (what, l[0]) {
        ("list", _) => Ok((200, format!("[{}]", systems(app).join(",")).into_bytes())),
        ("add", _) => done(add(app, rest)),
        ("drop", kind) => done(keep(app, kind, &[])),
        ("set", "file") => {
            let a = l.get(1).unwrap_or(&"").trim_matches('"');
            let p = a.strip_prefix("file://").map_or_else(|| a.to_string(), unescape);
            if !std::path::Path::new(&p).is_absolute() { return Err("path"); }
            read(&p)?;
            done(keep(app, "file", &[&p]))
        }
        ("set", kind) => done(connect(app, kind, &l[1..])),
        ("get", "file") => read(saved(app, "file")?.get(1).ok_or("none")?).map(|b| (200, b)),
        ("get", kind) => get(app, kind, l.get(1).unwrap_or(&"")),
        _ => Err("bad"),
    }
}
fn unescape(s: &str) -> String {
    let (b, mut o, mut i) = (s.as_bytes(), Vec::new(), 0);
    while i < b.len() {
        let hex = (b[i] == b'%').then(|| s.get(i + 1..i + 3).and_then(|h| u8::from_str_radix(h, 16).ok())).flatten();
        o.push(hex.unwrap_or(b[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8_lossy(&o).into_owned()
}
fn read(path: &str) -> Result<Vec<u8>, &'static str> {
    let p = std::path::Path::new(path);
    if !p.extension().and_then(|e| e.to_str()).is_some_and(|e| ["csv", "txt", "tsv", "json"].contains(&e.to_ascii_lowercase().as_str())) { return Err("ending"); }
    const MOST: u64 = 5 << 20;
    let mut b = Vec::new();
    if std::path::Path::new("/.flatpak-info").exists() {
        // The Flatpak can't see the file itself.
        let o = std::process::Command::new("flatpak-spawn").args(["--host", "head", "-c", &(MOST + 1).to_string(), "--", path]).stdin(std::process::Stdio::null()).output().map_err(|_| "file")?;
        if !o.status.success() { return Err("file"); }
        b = o.stdout;
    } else {
        if !fs::metadata(p).is_ok_and(|m| m.is_file()) { return Err("file"); }
        fs::File::open(p).and_then(|f| f.take(MOST + 1).read_to_end(&mut b)).map_err(|_| "file")?;
    }
    if b.len() as u64 > MOST { return Err("big"); }
    // Tills on older Windows PCs don't write UTF-8.
    Ok(if std::str::from_utf8(&b).is_ok() { b } else { b.iter().map(|c| *c as char).collect::<String>().into_bytes() })
}
