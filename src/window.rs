//! Opens the page in a window of its own if Chrome, Chromium, Brave or Edge is here, else in the usual browser.
use crate::{apart, App};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[cfg(windows)]
fn browsers() -> Vec<PathBuf> {
    let mut out = Vec::new();
    for exe in ["Microsoft\\Edge\\Application\\msedge.exe", "Google\\Chrome\\Application\\chrome.exe", "BraveSoftware\\Brave-Browser\\Application\\brave.exe"] {
        for base in ["ProgramFiles(x86)", "ProgramW6432", "ProgramFiles", "LOCALAPPDATA"] {
            out.extend(std::env::var_os(base).map(|b| PathBuf::from(b).join(exe)));
        }
    }
    out
}
#[cfg(unix)]
fn browsers() -> Vec<PathBuf> {
    let path = std::env::var_os("PATH").unwrap_or_default();
    // The Snap version may not use our folder for its settings. It can also hide behind a short script.
    let snap = |p: &Path| {
        let real = p.canonicalize().unwrap_or_default();
        real.starts_with("/usr/bin/snap") || p.starts_with("/snap") || real.metadata().is_ok_and(|m| m.len() < 20_000) && std::fs::read(&real).is_ok_and(|b| String::from_utf8_lossy(&b).contains("/snap/bin"))
    };
    ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser", "brave-browser", "microsoft-edge-stable", "microsoft-edge"]
        .iter().flat_map(|n| std::env::split_paths(&path).map(move |p| p.join(n))).filter(|p| p.is_file() && !snap(p)).collect()
}

/// In a Flatpak the browser is outside the sandbox: this looks for it there and becomes it. $1 is the page.
const OUTSIDE: &str = r#"for b in google-chrome-stable google-chrome chromium chromium-browser brave-browser microsoft-edge-stable microsoft-edge; do
p=$(command -v "$b") || continue; r=$(readlink -f "$p"); case "$r" in /snap/*|/usr/bin/snap) continue;; esac
if [ "$(wc -c < "$r")" -lt 20000 ] && grep -q /snap/bin "$r"; then continue; fi
exec "$p" "$@"; done; exit 77"#;

/// The window only ever shows our own page, so everything else a browser does by itself stays off: looking for updates,
/// translating, guessing, loading lists. That saves about 70 MB of memory and 170 MB of downloads.
const CALM: [&str; 22] = ["--no-first-run", "--disable-background-mode", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "--window-size=1380,860", "--class=display-board-studio",
    "--disable-extensions", "--disable-component-update", "--disable-component-extensions-with-background-pages", "--disable-background-networking", "--disable-sync", "--disable-default-apps",
    "--disable-breakpad", "--disable-domain-reliability", "--disable-client-side-phishing-detection", "--metrics-recording-only", "--no-pings", "--no-service-autorun", "--disable-search-engine-choice-screen",
    "--disk-cache-size=10485760", "--media-cache-size=10485760",
    "--disable-features=Translate,MediaRouter,DialMediaRouteProvider,OptimizationHints,OptimizationGuideModelDownloading,OptimizationTargetPrediction,InterestFeedContentSuggestions,GlobalMediaControls,CertificateTransparencyComponentUpdater,AutofillServerCommunication"];

/// What the browser loaded for itself before December 2026.
fn tidy(window: &Path) {
    for n in ["ActorSafetyLists", "CertificateRevocation", "component_crx_cache", "Crowd Deny", "hyphen-data", "OnDeviceHeadSuggestModel", "optimization_guide_model_store", "OptimizationHints",
        "PKIMetadata", "Safe Browsing", "Subresource Filter", "WasmTtsEngine", "WidevineCdm", "ZxcvbnData"] {
        let _ = std::fs::remove_dir_all(window.join(n));
    }
}

pub fn open(app: &App, url: &str) {
    let full = match app.mode().as_str() {
        "screen" => app.dir.join("screen.json").is_file(),
        "board" => std::fs::read_to_string(app.dir.join("shows.json")).is_ok_and(|t| t.contains("\"autoplay\":true")),
        _ => false,
    };
    let window = app.dir.join("window");
    tidy(&window);
    let mut args = vec![format!("--app={url}"), format!("--user-data-dir={}", window.display())];
    args.extend(CALM.map(String::from));
    if full { args.push("--start-fullscreen".into()); }
    let quiet = |mut c: Command| c.stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn();
    if Path::new("/.flatpak-info").exists() {
        let mut c = Command::new("flatpak-spawn");
        c.args(["--host", "sh", "-c", OUTSIDE, "display-board-studio"]).args(&args);
        if let Ok(mut child) = quiet(c) {
            let url = url.to_string();
            // 77: no such browser. Anything else quick and wrong: flatpak-spawn itself was refused.
            apart(move || {
                let start = std::time::Instant::now();
                if child.wait().is_ok_and(|s| !s.success()) && start.elapsed().as_secs() < 5 { usual(&url); }
            });
            return;
        }
    }
    for b in browsers() {
        let mut c = Command::new(b);
        c.args(&args);
        if let Ok(mut child) = quiet(c) { return apart(move || { let _ = child.wait(); }); }
    }
    usual(url)
}

#[cfg(windows)]
fn usual(url: &str) { crate::win::show(url) }
#[cfg(unix)]
fn usual(url: &str) {
    match Command::new("xdg-open").arg(url).spawn() {
        Ok(mut child) => apart(move || { let _ = child.wait(); }),
        Err(_) => eprintln!("Open this address in a browser: {url}"),
    }
}
