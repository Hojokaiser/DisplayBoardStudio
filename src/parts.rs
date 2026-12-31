//! Parts of the app that can be updated one at a time: pages, scripts and styles, never this program itself.
//! A .flowpart file: "VFLOWPART\n", 128 hex digits (ECDSA P-256 signature of the rest), "\n", then the lines
//! part, version, "api needs…" (like "2 data:2"), what is new; then "file size" lines, an empty line, and the files.
//! `ui/parts.txt` says which parts there are. A part can only replace its own files.
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

/// Goes up when parts from before could no longer work with this program.
const API: u32 = 3;
const LIST: &str = include_str!("../ui/parts.txt");
const KEY: &str = include_str!("../ui/parts.key");
/// Where updates are published; empty: only from a file.
const ADDRESS: &str = include_str!("../ui/updates.txt");
pub const MOST: u64 = 3 << 20;

struct Known { id: &'static str, version: u32, on: &'static str, name: &'static str, files: Vec<&'static str> }
fn known() -> Vec<Known> {
    LIST.lines().filter_map(|l| { let mut p = l.split(';'); Some(Known { id: p.next()?, version: p.next()?.parse().ok()?, on: p.next()?, name: p.next()?, files: p.next()?.split(' ').collect() }) }).collect()
}

pub struct Part { id: String, version: u32, needs: Vec<(String, u32)>, note: String, files: HashMap<String, Arc<Vec<u8>>> }

fn open(data: &[u8]) -> Result<Part, &'static str> {
    let rest = data.strip_prefix(b"VFLOWPART\n").ok_or("file")?;
    if rest.len() < 130 || rest[128] != b'\n' { return Err("file"); }
    let (sign, body) = (unhex(&rest[..128]).ok_or("file")?, &rest[129..]);
    if !signed(&unhex(KEY.trim().as_bytes()).ok_or("sign")?, body, &sign) { return Err("sign"); }
    let cut = body.windows(2).position(|w| w == b"\n\n").ok_or("file")?;
    let head = std::str::from_utf8(&body[..cut]).map_err(|_| "file")?;
    let mut lines = head.split('\n');
    let mut next = || lines.next().ok_or("file");
    let (id, version, link, note) = (next()?.to_string(), next()?.parse().map_err(|_| "file")?, next()?, next()?.to_string());
    let mut link = link.split(' ');
    if link.next().and_then(|a| a.parse().ok()) != Some(API) { return Err("app"); }
    let needs = link.map(|n| { let (a, b) = n.split_once(':')?; Some((a.to_string(), b.parse().ok()?)) }).collect::<Option<Vec<_>>>().ok_or("file")?;
    let k = known().into_iter().find(|k| k.id == id).ok_or("app")?;
    let (mut files, mut at) = (HashMap::new(), cut + 2);
    for l in lines {
        let (name, size) = l.split_once(' ').ok_or("file")?;
        let size: usize = size.parse().map_err(|_| "file")?;
        if !k.files.contains(&name) { return Err("app"); }
        files.insert(name.to_string(), Arc::new(body.get(at..at.checked_add(size).ok_or("file")?).ok_or("file")?.to_vec()));
        at += size;
    }
    if at != body.len() || files.is_empty() { return Err("file"); }
    Ok(Part { id, version, needs, note, files })
}
pub fn unhex(h: &[u8]) -> Option<Vec<u8>> {
    h.chunks(2).map(|c| u8::from_str_radix(std::str::from_utf8(c).ok()?, 16).ok()).collect()
}
/// Whether the makers signed this; the signature is in hex.
pub fn by_makers(body: &[u8], sign: &str) -> bool { matches!((unhex(KEY.trim().as_bytes()), unhex(sign.as_bytes())), (Some(k), Some(s)) if signed(&k, body, &s)) }
#[cfg(unix)]
fn signed(key: &[u8], body: &[u8], sign: &[u8]) -> bool {
    ring::signature::UnparsedPublicKey::new(&ring::signature::ECDSA_P256_SHA256_FIXED, key).verify(body, sign).is_ok()
}
#[cfg(windows)]
fn signed(key: &[u8], body: &[u8], sign: &[u8]) -> bool {
    use windows_sys::Win32::Security::Cryptography::*;
    if key.len() != 65 || sign.len() != 64 { return false; }
    let mut blob = Vec::from(BCRYPT_ECDSA_PUBLIC_P256_MAGIC.to_le_bytes());
    blob.extend(32u32.to_le_bytes());
    blob.extend(&key[1..]);
    let mut hash = [0u8; 32];
    // SAFETY: every pointer is to a buffer of the length given with it, and the handles are closed once.
    unsafe {
        if BCryptHash(BCRYPT_SHA256_ALG_HANDLE, std::ptr::null(), 0, body.as_ptr(), body.len() as u32, hash.as_mut_ptr(), 32) != 0 { return false; }
        let (mut alg, mut k) = (std::ptr::null_mut(), std::ptr::null_mut());
        if BCryptOpenAlgorithmProvider(&mut alg, BCRYPT_ECDSA_P256_ALGORITHM, std::ptr::null(), 0) != 0 { return false; }
        let mut fine = false;
        if BCryptImportKeyPair(alg, std::ptr::null_mut(), BCRYPT_ECCPUBLIC_BLOB, &mut k, blob.as_ptr(), blob.len() as u32, 0) == 0 {
            fine = BCryptVerifySignature(k, std::ptr::null(), hash.as_ptr(), 32, sign.as_ptr(), 64, 0) == 0;
            BCryptDestroyKey(k);
        }
        BCryptCloseAlgorithmProvider(alg, 0);
        fine
    }
}

pub struct Parts { dir: PathBuf, on: Mutex<HashMap<String, Part>> }

impl Parts {
    pub fn load(data: &Path) -> Parts {
        let p = Parts { dir: data.join("parts"), on: Default::default() };
        p.read();
        p
    }
    fn file(&self, id: &str, end: &str) -> PathBuf { self.dir.join(format!("{id}.{end}")) }
    /// Reads the installed parts. One that is no newer than what the app itself brings is thrown away.
    fn read(&self) {
        let mut on = HashMap::new();
        for k in known() {
            let f = self.file(k.id, "flowpart");
            let Ok(data) = fs::read(&f) else { continue };
            match open(&data) {
                Ok(p) if p.id == k.id && p.version > k.version => { on.insert(p.id.clone(), p); }
                _ => { let _ = fs::remove_file(&f); let _ = fs::remove_file(self.file(k.id, "old")); }
            }
        }
        *self.on.lock().unwrap() = on;
    }
    pub fn asset(&self, name: &str) -> Option<Arc<Vec<u8>>> { self.on.lock().unwrap().values().find_map(|p| p.files.get(name).cloned()) }
    /// One line for this app, then one per part: "id, name, version, version in the app, what is new", with tabs.
    pub fn list(&self) -> String {
        let on = self.on.lock().unwrap();
        let mut t = format!("{}\t{API}\t{}\t{}\n", ADDRESS.trim(), include_str!("../VERSION").trim(), fs::read_to_string(self.dir.join("failed")).unwrap_or_default().trim());
        for k in known() { let p = on.get(k.id); t += &format!("{}\t{}\t{}\t{}\t{}\n", k.id, k.name, p.map_or(k.version, |p| p.version), k.version, p.map_or("", |p| &p.note)); }
        t
    }
    fn trial(&self) -> (bool, Vec<String>) {
        let t = fs::read_to_string(self.dir.join("trial")).unwrap_or_default();
        (t.starts_with("started"), t.lines().skip(1).map(str::to_string).collect())
    }
    fn set_trial(&self, started: bool, ids: &[String]) {
        let f = self.dir.join("trial");
        if ids.is_empty() { let _ = fs::remove_file(f); } else { let _ = crate::write_safely(&f, format!("{}\n{}", if started { "started" } else { "new" }, ids.join("\n")).as_bytes()); }
    }
    /// Checks a part and puts it in place. It is on trial until a page has started with it.
    pub fn install(&self, data: &[u8]) -> Result<String, &'static str> {
        let p = open(data)?;
        let version = |id: &str| self.on.lock().unwrap().get(id).map(|p| p.version).or_else(|| known().iter().find(|k| k.id == id).map(|k| k.version)).unwrap_or(0);
        if p.version <= version(&p.id) { return Err("old"); }
        if p.needs.iter().any(|(id, v)| version(id) < *v) { return Err("needs"); }
        let put = || { fs::create_dir_all(&self.dir)?; let f = self.file(&p.id, "flowpart"); if f.exists() { fs::copy(&f, self.file(&p.id, "old"))?; } crate::write_safely(&f, data) };
        put().map_err(|_| "room")?;
        let _ = fs::remove_file(self.dir.join("failed"));
        let mut ids = self.trial().1;
        if !ids.contains(&p.id) { ids.push(p.id.clone()); }
        self.set_trial(false, &ids);
        self.read();
        Ok(p.id)
    }
    /// Back to the version before, or to the one in the app.
    pub fn undo(&self, id: &str) {
        if !known().iter().any(|k| k.id == id) { return; }
        let f = self.file(id, "flowpart");
        if fs::rename(self.file(id, "old"), &f).is_err() { let _ = fs::remove_file(&f); }
        self.set_trial(false, &self.trial().1.into_iter().filter(|x| x != id).collect::<Vec<_>>());
        self.read();
    }
    fn runs(id: &str, page: &str) -> bool { known().iter().any(|k| k.id == id && (k.on == "both" || k.on == page)) }
    /// The page is about to start. If new parts were tried before and it never said that it works, they go.
    pub fn starting(&self, page: &str) {
        let (started, ids) = self.trial();
        if !ids.iter().any(|i| Self::runs(i, page)) { return; }
        if !started { return self.set_trial(true, &ids); }
        let bad: Vec<_> = ids.iter().filter(|i| Self::runs(i, page)).cloned().collect();
        for i in &bad { self.undo(i); }
        let _ = fs::write(self.dir.join("failed"), bad.join(" "));
    }
    /// The page works.
    pub fn works(&self, page: &str) {
        let left: Vec<_> = self.trial().1.into_iter().filter(|i| !Self::runs(i, page)).collect();
        self.set_trial(false, &left);
    }
    pub fn on_trial(&self) -> bool { self.trial().0 }
    /// The installed parts as files, in the order in which they can be installed.
    pub fn files(&self) -> Vec<Vec<u8>> {
        let ids: Vec<_> = { let on = self.on.lock().unwrap(); known().iter().filter(|k| on.contains_key(k.id)).map(|k| k.id).collect() };
        ids.iter().filter_map(|i| fs::read(self.file(i, "flowpart")).ok()).collect()
    }
}
