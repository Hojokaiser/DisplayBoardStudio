//! Packs the page's files into the program. Text goes in compressed and leaves that way: the browser unpacks it, so the
//! program needs no code for that. Every piece ends at a full byte and refers to nothing before it, so pieces can be joined.
use flate2::{Compress, Compression, FlushCompress};
use std::fmt::Write;
use std::{env, fs, path::PathBuf};

fn pack(text: &[u8]) -> Vec<u8> {
    let (mut z, mut out) = (Compress::new(Compression::best(), false), Vec::with_capacity(text.len() + 1000));
    z.compress_vec(text, &mut out, FlushCompress::Full).expect("packing");
    assert_eq!(z.total_in() as usize, text.len());
    out
}

fn main() {
    println!("cargo:rerun-if-changed=ui");
    println!("cargo:rerun-if-changed=VERSION");
    println!("cargo:rerun-if-env-changed=DBS_UI");
    println!("cargo::rustc-check-cfg=cfg(bare)");
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let top = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap());
    // build.sh can put shortened copies of the scripts here.
    let short = env::var_os("DBS_UI").map(PathBuf::from);
    if let Some(d) = &short {
        println!("cargo:rerun-if-changed={}", d.display());
    }
    let mut names: Vec<String> = fs::read_dir(top.join("ui")).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    let mut list = String::from("pub static FILES: &[File] = &[\n");
    for n in names {
        let end = n.rsplit('.').next().unwrap();
        // Read by the program itself (the pages, the sealed credit) or packed already: these stay as they are.
        let packed = match end { "js" => n != "credit.js", "css" | "svg" => true, "txt" => { if n != "licenses.txt" { continue } true } "html" | "woff2" => false, _ => continue };
        let own = top.join("ui").join(&n);
        let file = short.as_ref().map(|d| d.join(&n)).filter(|f| f.is_file() && packed).unwrap_or(own);
        let text = fs::read(&file).unwrap();
        let from = if packed { let f = out.join(&n); fs::write(&f, pack(&text)).unwrap(); f } else { file };
        let mut sum = flate2::Crc::new();
        sum.update(&text);
        writeln!(list, "File {{ name: {n:?}, data: include_bytes!({:?}), packed: {packed}, len: {}, crc: {} }},", from.display().to_string(), text.len(), sum.sum()).unwrap();
    }
    fs::write(out.join("ui.rs"), list + "];\n").unwrap();
    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let version = fs::read_to_string("VERSION").expect("VERSION is missing");
        let mut res = winresource::WindowsResource::new();
        res.set_icon("packaging/display-board-studio.ico").set("ProductName", "Display Board Studio").set("FileDescription", "Display Board Studio")
            .set("FileVersion", version.trim()).set("ProductVersion", version.trim());
        res.compile().expect("Windows resources failed to compile");
    }
}
