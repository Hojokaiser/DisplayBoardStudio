#![cfg_attr(windows, windows_subsystem = "windows")]
#![cfg_attr(bare, no_main)]
//! The starter of the PortableApps.com version: DisplayBoardStudioPortable.exe. It starts the program in App and keeps
//! everything in Data, so that nothing stays behind on the PC. It waits, so that the menu knows when the drive is free.
#[cfg(bare)]
mod bare;
use std::path::Path;

fn copy(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let there = to.join(e.file_name());
        if e.file_type()?.is_dir() { copy(&e.path(), &there)?; } else if !there.exists() { std::fs::copy(e.path(), there)?; }
    }
    Ok(())
}

fn start() -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let top = exe.parent().ok_or("The folder was not found.")?;
    let (app, data, first) = (top.join("App").join("DisplayBoardStudio").join("DisplayBoardStudio.exe"), top.join("Data"), top.join("App").join("DefaultData"));
    if !data.is_dir() && first.is_dir() { copy(&first, &data).map_err(|e| format!("The folder Data could not be made: {e}"))?; }
    std::fs::create_dir_all(&data).map_err(|e| format!("The folder Data could not be made: {e}"))?;
    std::process::Command::new(&app).args(std::env::args_os().skip(1)).env("DISPLAY_BOARD_STUDIO_DATA", &data).status()
        .map(drop).map_err(|e| format!("{} could not be started: {e}", app.display()))
}

fn main() {
    if let Err(e) = start() {
        eprintln!("{e}");
        #[cfg(windows)]
        unsafe {
            let wide = |t: &str| t.encode_utf16().chain([0]).collect::<Vec<u16>>();
            windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW(std::ptr::null_mut(), wide(&e).as_ptr(), wide("Display Board Studio Portable").as_ptr(), 0x10);
        }
        std::process::exit(1);
    }
}
