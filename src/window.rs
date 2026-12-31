//! Opens the page in a window of its own if Chrome, Chromium, Brave or Edge is here, else in the usual browser.
use crate::App;
use std::path::PathBuf;
use std::process::{Command, Stdio};

fn browsers() -> Vec<PathBuf> {
    if cfg!(windows) {
        let mut out = Vec::new();
        for exe in ["Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe"] {
            for base in ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"] {
                out.extend(std::env::var_os(base).map(|b| PathBuf::from(b).join(exe)));
            }
        }
        return out;
    }
    let path = std::env::var_os("PATH").unwrap_or_default();
    ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser", "brave-browser", "microsoft-edge-stable", "microsoft-edge"]
        .iter().flat_map(|n| std::env::split_paths(&path).map(move |p| p.join(n)))
        // The Snap version may not use our folder for its settings.
        .filter(|p| !p.canonicalize().unwrap_or_default().starts_with("/usr/bin/snap") && !p.starts_with("/snap") && !std::fs::read(p).is_ok_and(|b| b.len() < 20_000 && String::from_utf8_lossy(&b).contains("/snap/bin")))
        .collect()
}

/// In a Flatpak the browser is outside the sandbox: this looks for it there and becomes it. $1 is the page.
const OUTSIDE: &str = r#"for b in google-chrome-stable google-chrome chromium chromium-browser brave-browser microsoft-edge-stable microsoft-edge; do
p=$(command -v "$b") || continue; r=$(readlink -f "$p"); case "$r" in /snap/*|/usr/bin/snap) continue;; esac
if [ "$(wc -c < "$r")" -lt 20000 ] && grep -q /snap/bin "$r"; then continue; fi
exec "$p" "$@"; done; exit 77"#;

pub fn open(app: &App, url: &str) {
    let full = match app.mode().as_str() {
        "screen" => app.dir.join("screen.json").is_file(),
        "board" => std::fs::read_to_string(app.dir.join("shows.json")).is_ok_and(|t| t.contains("\"autoplay\":true")),
        _ => false,
    };
    let mut args = vec![format!("--app={url}"), format!("--user-data-dir={}", app.dir.join("window").display())];
    args.extend(["--no-first-run", "--disable-background-mode", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--disable-features=Translate", "--window-size=1380,860",
        "--class=display-board-studio"].map(String::from));
    if full { args.push("--start-fullscreen".into()); }
    if std::path::Path::new("/.flatpak-info").exists() {
        let r = Command::new("flatpak-spawn").args(["--host", "sh", "-c", OUTSIDE, "display-board-studio"]).args(&args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
        if let Ok(mut child) = r {
            let url = url.to_string();
            // 77: no such browser. Anything else quick and wrong: flatpak-spawn itself was refused.
            std::thread::spawn(move || {
                let start = std::time::Instant::now();
                if child.wait().is_ok_and(|s| !s.success()) && start.elapsed().as_secs() < 5 { usual(&url); }
            });
            return;
        }
    }
    for b in browsers().into_iter().filter(|b| b.is_file()) {
        let mut c = Command::new(b);
        c.args(&args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        if let Ok(mut child) = c.spawn() {
            std::thread::spawn(move || child.wait());
            return;
        }
    }
    usual(url)
}

fn usual(url: &str) {
    let r = if cfg!(windows) { Command::new("rundll32").args(["url.dll,FileProtocolHandler", url]).spawn() } else { Command::new("xdg-open").arg(url).spawn() };
    match r {
        Ok(mut child) => { std::thread::spawn(move || child.wait()); }
        Err(_) => eprintln!("Open this address in a browser: {url}"),
    }
}
