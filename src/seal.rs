//! The credit file, ui/credit.js: its first line is a seal (RSA-4096 with SHA-512) over all the rest. Only the maker's
//! private key can make one; this program only has the public half. See seal.py.
use crate::parts::unhex;

const FILE: &[u8] = include_bytes!("../ui/credit.js");
const KEY: &str = include_str!("../ui/credit.key");

/// Whether the credit is as its maker sealed it.
pub fn genuine() -> bool {
    static YES: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *YES.get_or_init(|| {
        let Some(rest) = FILE.strip_prefix(b"// ") else { return false };
        if rest.len() < 1026 || rest[1024] != b'\n' { return false; }
        let (Some(sign), Some(key)) = (unhex(&rest[..1024]), unhex(KEY.trim().as_bytes())) else { return false };
        key.len() == 512 && signed(&key, &rest[1025..], &sign)
    })
}

/// What a changed copy shows instead of the app.
pub const CHANGED: &str = "<!DOCTYPE html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Changed copy</title><body style=\"font:18px/1.6 sans-serif;max-width:34em;margin:15vh auto;padding:0 1.5em;color:#1b212b\"><h1 style=\"font-size:1.5em\">This copy was changed</h1><p>The file that says who made this app is damaged or was changed, so the app does not start. Your boards are safe.</p><p>The real app is free, for everyone:<br><b>hojokaiser.github.io/DisplayBoardStudio</b></p></body></html>";

#[cfg(unix)]
fn signed(key: &[u8], body: &[u8], sign: &[u8]) -> bool {
    ring::signature::RsaPublicKeyComponents { n: key, e: &[1u8, 0, 1][..] }.verify(&ring::signature::RSA_PKCS1_2048_8192_SHA512, body, sign).is_ok()
}
#[cfg(windows)]
use crate::win::signed;
