//! The Windows installer is this same program under the name "...setup....exe". It installs for the
//! current user only, so Windows doesn't ask for an administrator. With /S it asks nothing, for companies with many PCs:
//! it ends with 0, or with 1 if something went wrong. Removing with /S keeps the boards.
use crate::win::{shortcut as make_shortcut, wide};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use windows_sys::Win32::System::Registry::{RegDeleteTreeW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_DWORD, REG_SZ};
use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, IDRETRY, IDYES, MB_DEFBUTTON2, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION, MB_OK, MB_RETRYCANCEL, MB_YESNO};

const KEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\DisplayBoardStudio";
const QUIET: u32 = 0x0800_0000; // no console window

fn say(text: &str, kind: u32) -> i32 { unsafe { MessageBoxW(std::ptr::null_mut(), wide(text).as_ptr(), wide("Display Board Studio").as_ptr(), kind) } }
fn set(name: &str, value: &str) {
    let v = wide(value);
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, wide(KEY).as_ptr(), wide(name).as_ptr(), REG_SZ, v.as_ptr().cast(), (v.len() * 2) as u32) };
}
fn number(name: &str, value: u32) {
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, wide(KEY).as_ptr(), wide(name).as_ptr(), REG_DWORD, (&value as *const u32).cast(), 4) };
}
fn folder() -> Option<PathBuf> { Some(PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join("Programs\\DisplayBoardStudio")) }
fn shortcut() -> Option<PathBuf> { Some(PathBuf::from(std::env::var_os("APPDATA")?).join("Microsoft\\Windows\\Start Menu\\Programs\\Display Board Studio.lnk")) }

fn install(exe: &Path) -> Result<PathBuf, String> {
    let dir = folder().ok_or("Windows did not say where programs go.")?;
    let to = dir.join("DisplayBoardStudio.exe");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    // The version before runs on for some seconds after its window was closed, and Windows does not replace a running program.
    let mut tries = 0;
    while let Err(e) = std::fs::copy(exe, &to) {
        tries += 1;
        if tries < 24 { std::thread::sleep(Duration::from_millis(500)); continue; }
        let text = format!("If Display Board Studio is open, close it and try again.\n\n{e}");
        if quiet() || say(&text, MB_RETRYCANCEL | MB_ICONERROR) != IDRETRY { return Err(text); }
        tries = 0;
    }
    let link = shortcut().ok_or("Windows did not say where the Start menu is.")?;
    if let Some(d) = link.parent() { let _ = std::fs::create_dir_all(d); }
    let made = make_shortcut(&link, &to);
    set("DisplayName", "Display Board Studio");
    set("DisplayVersion", include_str!("../VERSION").trim());
    set("Publisher", "Hojokaiser");
    set("DisplayIcon", &to.to_string_lossy());
    set("InstallLocation", &dir.to_string_lossy());
    set("UninstallString", &format!("\"{}\" --uninstall", to.display()));
    set("QuietUninstallString", &format!("\"{}\" --uninstall /S", to.display()));
    number("NoModify", 1);
    number("NoRepair", 1);
    number("EstimatedSize", std::fs::metadata(&to).map_or(1000, |m| (m.len() / 1024) as u32));
    if made && link.is_file() { Ok(to) } else { Err(format!("Display Board Studio is installed, but the Start menu entry could not be made. You can open it here:\n\n{}", to.display())) }
}

fn quiet() -> bool { std::env::args().any(|a| a.eq_ignore_ascii_case("/S")) }

fn uninstall() {
    if !quiet() && say("Remove Display Board Studio from this computer?", MB_YESNO | MB_ICONQUESTION) != IDYES { return; }
    let data = std::env::var_os("APPDATA").map(|d| PathBuf::from(d).join("DisplayBoardStudio")).filter(|d| d.is_dir() && !quiet());
    if let Some(d) = data {
        if say("Also delete the boards, pictures and videos you made in Display Board Studio?\n\nThis can't be undone. Choose No to keep them.", MB_YESNO | MB_ICONQUESTION | MB_DEFBUTTON2) == IDYES {
            let _ = std::fs::remove_dir_all(d);
        }
    }
    if let Some(l) = shortcut() { let _ = std::fs::remove_file(l); }
    unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, wide(KEY).as_ptr()) };
    // A running program can't delete itself: this does it a moment after it has ended.
    if let Some(dir) = folder() {
        let _ = Command::new("cmd").raw_arg("/d /c ping -n 4 127.0.0.1 >nul & del /q \"%LB_DIR%\\DisplayBoardStudio.exe\" & rmdir \"%LB_DIR%\"")
            .env("LB_DIR", dir).current_dir(std::env::temp_dir()).creation_flags(QUIET).spawn();
    }
    if !quiet() { say("Display Board Studio has been removed.", MB_OK | MB_ICONINFORMATION); }
}

/// True if this start was for installing or removing and there is nothing more to do.
pub fn handled() -> bool {
    if std::env::args().any(|a| a == "--uninstall") { uninstall(); return true; }
    let Ok(exe) = std::env::current_exe() else { return false };
    if !exe.file_stem().is_some_and(|n| n.to_string_lossy().to_lowercase().contains("setup")) { return false; }
    if quiet() {
        if let Err(e) = install(&exe) { eprintln!("{e}"); std::process::exit(1); }
        return true;
    }
    if say("Install Display Board Studio on this computer?\n\nIt is added to your Start menu. You can remove it again in Windows Settings, under Apps.", MB_YESNO | MB_ICONQUESTION) != IDYES { return true; }
    match install(&exe) {
        Ok(to) => { if say("Display Board Studio is installed. Open it now?", MB_YESNO | MB_ICONQUESTION) == IDYES { let _ = Command::new(to).spawn(); } }
        Err(e) => { if !e.starts_with("If Display") { say(&e, MB_OK | MB_ICONERROR); } }
    }
    true
}
