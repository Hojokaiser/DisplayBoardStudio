#![cfg_attr(windows, windows_subsystem = "windows")]
#![cfg_attr(bare, no_main)]
#[cfg(bare)]
mod bare;

fn main() {
    vfstudio_app::run()
}
