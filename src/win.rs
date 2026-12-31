//! What Windows does for us, from Windows 7 on: reading links with its own certificates and proxies, checking signatures,
//! and the entry in the Start menu.
use crate::net::{split, Ask, Headers, Sink};
use std::ffi::{c_void, OsStr};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;
use std::ptr::{null, null_mut};
use std::time::{Duration, Instant};
use windows_sys::core::GUID;
use windows_sys::Win32::Foundation::GetLastError;
use windows_sys::Win32::Networking::WinHttp::*;
use windows_sys::Win32::Security::Cryptography::*;
use windows_sys::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED};

pub fn wide(s: impl AsRef<OsStr>) -> Vec<u16> { s.as_ref().encode_wide().chain([0]).collect() }

/// A thing of WinHTTP, closed when it is no longer needed.
struct Open(*mut c_void);
impl Drop for Open { fn drop(&mut self) { unsafe { WinHttpCloseHandle(self.0) }; } }
fn open(h: *mut c_void) -> Result<Open, &'static str> { if h.is_null() { Err(why()) } else { Ok(Open(h)) } }
fn why() -> &'static str {
    match unsafe { GetLastError() } {
        12002 => "timeout",
        12005 | 12006 => "bad",
        12007 => "dns",
        12037 | 12038 | 12044 | 12045 | 12055 | 12057 | 12157 | 12169 | 12170 | 12175 | 12179 => "cert",
        12150..=12152 | 12156 => "http",
        _ => "connect",
    }
}

pub fn direct(url: &str, want: &Ask, sink: Sink) -> Result<(u16, Headers), &'static str> {
    let (tls, host, port, path) = split(url).ok_or("bad")?;
    let start = Instant::now();
    let fine = |ok: i32| if ok == 0 { Err(why()) } else { Ok(()) };
    let set = |h: &Open, what: u32, value: u32| unsafe { WinHttpSetOption(h.0, what, (&raw const value).cast(), 4) };
    // SAFETY: every text ends with a zero and lives until the call is over, and every size is that of its buffer.
    unsafe {
        let me = wide("DisplayBoardStudio");
        let session = match open(WinHttpOpen(me.as_ptr(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, null(), null(), 0)) {
            Ok(s) => s,
            Err(_) => { // Windows 7 and 8, which use today's encryption only when asked
                let s = open(WinHttpOpen(me.as_ptr(), WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, null(), null(), 0))?;
                set(&s, WINHTTP_OPTION_SECURE_PROTOCOLS, WINHTTP_FLAG_SECURE_PROTOCOL_TLS1 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_1 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2);
                s
            }
        };
        fine(WinHttpSetTimeouts(session.0, 8000, 8000, 12_000, 12_000))?;
        let there = open(WinHttpConnect(session.0, wide(host.trim_matches(['[', ']'])).as_ptr(), port, 0))?;
        let how = wide(if want.post.is_some() { "POST" } else { "GET" });
        let flags = WINHTTP_FLAG_ESCAPE_DISABLE | WINHTTP_FLAG_ESCAPE_DISABLE_QUERY | if tls { WINHTTP_FLAG_SECURE } else { 0 };
        let r = open(WinHttpOpenRequest(there.0, how.as_ptr(), wide(&path).as_ptr(), null(), null(), null(), flags))?;
        set(&r, WINHTTP_OPTION_REDIRECT_POLICY, if want.stay { WINHTTP_OPTION_REDIRECT_POLICY_NEVER } else { WINHTTP_OPTION_REDIRECT_POLICY_ALWAYS });
        set(&r, WINHTTP_OPTION_MAX_HTTP_AUTOMATIC_REDIRECTS, 6);
        set(&r, WINHTTP_OPTION_DISABLE_FEATURE, WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION);
        let more = wide(format!("Accept: */*\r\n{}{}", if want.post.is_some() { "Content-Type: application/x-www-form-urlencoded\r\n" } else { "" }, want.extra));
        let form = want.post.unwrap_or("");
        fine(WinHttpSendRequest(r.0, more.as_ptr(), (more.len() - 1) as u32, if form.is_empty() { null() } else { form.as_ptr().cast() }, form.len() as u32, form.len() as u32, 0))?;
        fine(WinHttpReceiveResponse(r.0, null_mut()))?;
        let (mut status, mut size) = (0u32, 4);
        fine(WinHttpQueryHeaders(r.0, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, null(), (&raw mut status).cast(), &mut size, null_mut()))?;
        size = 0;
        WinHttpQueryHeaders(r.0, WINHTTP_QUERY_RAW_HEADERS_CRLF, null(), null_mut(), &mut size, null_mut());
        let mut text = vec![0u16; size as usize / 2 + 1];
        fine(WinHttpQueryHeaders(r.0, WINHTTP_QUERY_RAW_HEADERS_CRLF, null(), text.as_mut_ptr().cast(), &mut size, null_mut()))?;
        let headers: Headers = String::from_utf16_lossy(&text[..size as usize / 2]).lines().filter_map(|l| l.split_once(':')).map(|(k, v)| (k.to_ascii_lowercase(), v.trim().to_string())).collect();
        let status = status as u16;
        if want.head_only || (300..400).contains(&status) || status == 204 { return Ok((status, headers)); }
        let whole: Option<usize> = headers.iter().find(|h| h.0 == "content-length").and_then(|h| h.1.parse().ok());
        if whole.is_some_and(|n| n > want.max) { return Err("big"); }
        let (mut b, mut had) = (vec![0u8; 16 << 10], 0);
        loop {
            if start.elapsed() > Duration::from_secs(want.secs) { return Err("timeout"); }
            let mut n = 0;
            fine(WinHttpReadData(r.0, b.as_mut_ptr().cast(), b.len() as u32, &mut n))?;
            if n == 0 { break; }
            had += n as usize;
            if had > want.max { return Err("big"); }
            if !sink(&b[..n as usize]) { return Err("room"); }
        }
        if whole.is_some_and(|n| had < n) { return Err("http"); }
        Ok((status, headers))
    }
}

/// Whether `sign` is the signature of `body` by the one who has the private half of the key: with RSA (its number, SHA-512) or, for the 65 bytes of a point, P-256 (SHA-256).
pub fn signed(key: &[u8], body: &[u8], sign: &[u8]) -> bool {
    let rsa = key.len() != 65;
    let mut blob = Vec::new();
    if rsa {
        for n in [BCRYPT_RSAPUBLIC_MAGIC, key.len() as u32 * 8, 3, key.len() as u32, 0, 0] { blob.extend(n.to_le_bytes()); }
        blob.extend([1, 0, 1]);
        blob.extend(key);
    } else {
        blob.extend(BCRYPT_ECDSA_PUBLIC_P256_MAGIC.to_le_bytes());
        blob.extend(32u32.to_le_bytes());
        blob.extend(&key[1..]);
    }
    let mut sum = [0u8; 64];
    let sum = &mut sum[..if rsa { 64 } else { 32 }];
    let digest = if rsa { BCRYPT_SHA512_ALGORITHM } else { BCRYPT_SHA256_ALGORITHM };
    let pad = BCRYPT_PKCS1_PADDING_INFO { pszAlgId: digest };
    // SAFETY: every pointer is to a buffer of the length given with it, and every handle is closed once.
    unsafe {
        let (mut alg, mut h, mut k) = (null_mut(), null_mut(), null_mut());
        if BCryptOpenAlgorithmProvider(&mut alg, digest, null(), 0) != 0 { return false; }
        let mut fine = BCryptCreateHash(alg, &mut h, null_mut(), 0, null(), 0, 0) == 0;
        if fine {
            fine = BCryptHashData(h, body.as_ptr(), body.len() as u32, 0) == 0 && BCryptFinishHash(h, sum.as_mut_ptr(), sum.len() as u32, 0) == 0;
            BCryptDestroyHash(h);
        }
        BCryptCloseAlgorithmProvider(alg, 0);
        if !fine || BCryptOpenAlgorithmProvider(&mut alg, if rsa { BCRYPT_RSA_ALGORITHM } else { BCRYPT_ECDSA_P256_ALGORITHM }, null(), 0) != 0 { return false; }
        fine = false;
        if BCryptImportKeyPair(alg, null_mut(), if rsa { BCRYPT_RSAPUBLIC_BLOB } else { BCRYPT_ECCPUBLIC_BLOB }, &mut k, blob.as_ptr(), blob.len() as u32, 0) == 0 {
            fine = BCryptVerifySignature(k, if rsa { (&raw const pad).cast() } else { null() }, sum.as_ptr(), sum.len() as u32, sign.as_ptr(), sign.len() as u32, if rsa { BCRYPT_PAD_PKCS1 } else { 0 }) == 0;
            BCryptDestroyKey(k);
        }
        BCryptCloseAlgorithmProvider(alg, 0);
        fine
    }
}

/// Shows a web address in the usual browser.
pub fn show(url: &str) {
    unsafe { windows_sys::Win32::UI::Shell::ShellExecuteW(null_mut(), wide("open").as_ptr(), wide(url).as_ptr(), null(), null(), 1) };
}

/// Makes a shortcut `link` that starts `exe` in its own folder.
pub fn shortcut(link: &Path, exe: &Path) -> bool {
    const SHELL_LINK: GUID = GUID::from_u128(0x00021401_0000_0000_c000_000000000046);
    const I_SHELL_LINK: GUID = GUID::from_u128(0x000214f9_0000_0000_c000_000000000046);
    const I_PERSIST_FILE: GUID = GUID::from_u128(0x0000010b_0000_0000_c000_000000000046);
    type Thing = *mut *const *const c_void;
    // A thing of COM starts with the list of its functions, here in the order of shobjidl_core.h and objidl.h.
    unsafe fn at(o: Thing, n: usize) -> *const c_void { unsafe { *(*o).add(n) } }
    type Text = unsafe extern "system" fn(Thing, *const u16) -> i32;
    type Save = unsafe extern "system" fn(Thing, *const u16, i32) -> i32;
    type Other = unsafe extern "system" fn(Thing, *const GUID, *mut Thing) -> i32;
    type Done = unsafe extern "system" fn(Thing) -> u32;
    let (link, to, dir) = (wide(link), wide(exe), wide(exe.parent().unwrap_or(exe)));
    let (mut l, mut f): (Thing, Thing) = (null_mut(), null_mut());
    // SAFETY: the numbers are the places of SetPath, SetWorkingDirectory, QueryInterface, Save and Release.
    unsafe {
        CoInitializeEx(null(), COINIT_APARTMENTTHREADED as u32);
        if CoCreateInstance(&SHELL_LINK, null_mut(), CLSCTX_INPROC_SERVER, &I_SHELL_LINK, (&raw mut l).cast()) < 0 { return false; }
        let text = |n: usize, t: &[u16]| std::mem::transmute::<_, Text>(at(l, n))(l, t.as_ptr()) >= 0;
        let mut fine = text(20, &to) && text(9, &dir);
        if fine && std::mem::transmute::<_, Other>(at(l, 0))(l, &I_PERSIST_FILE, &mut f) >= 0 {
            fine = std::mem::transmute::<_, Save>(at(f, 6))(f, link.as_ptr(), 1) >= 0;
            std::mem::transmute::<_, Done>(at(f, 2))(f);
        } else { fine = false; }
        std::mem::transmute::<_, Done>(at(l, 2))(l);
        fine
    }
}
