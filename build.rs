fn main() {
    println!("cargo:rerun-if-changed=ui");
    println!("cargo:rerun-if-changed=VERSION");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let version = std::fs::read_to_string("VERSION").expect("VERSION is missing");
        let mut res = winresource::WindowsResource::new();
        res.set_icon("packaging/display-board-studio.ico").set("ProductName", "Display Board Studio").set("FileDescription", "Display Board Studio")
            .set("FileVersion", version.trim()).set("ProductVersion", version.trim());
        res.compile().expect("Windows resources failed to compile");
    }
}
