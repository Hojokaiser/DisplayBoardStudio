//! Pictures and videos, and the .displayboard file that carries a show with them:
//!   "VFLOWBOARD\n", 12 digits (length of the next part), lines "file size", an empty line, the show, then the files.
use crate::App;
use std::collections::HashSet;
use std::fs;
use std::io::{self, Read, Write};

pub fn media_type(name: &str) -> Option<&'static str> {
    let (id, ext) = name.split_once('.')?;
    if id.len() != 16 || !id.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) {
        return None;
    }
    kind(ext)
}
fn kind(ext: &str) -> Option<&'static str> {
    Some(match ext {
        "jpg" | "jpeg" => "image/jpeg", "png" => "image/png", "webp" => "image/webp", "gif" => "image/gif", "bmp" => "image/bmp", "avif" => "image/avif",
        "mp4" | "m4v" => "video/mp4", "webm" => "video/webm", "mov" => "video/quicktime", "mkv" => "video/x-matroska", "ogv" => "video/ogg",
        "mp3" => "audio/mpeg", "m4a" => "audio/mp4", "aac" => "audio/aac", "ogg" | "oga" | "opus" => "audio/ogg", "wav" => "audio/wav", "flac" => "audio/flac",
        _ => return None,
    })
}
fn bad(s: &str) -> io::Error { io::Error::new(io::ErrorKind::InvalidData, s) }

/// Copies exactly `size` bytes into media/`name`; nothing stays behind if that fails.
fn save(app: &App, name: &str, size: u64, from: &mut impl Read) -> io::Result<()> {
    let (path, tmp) = (app.dir.join("media").join(name), app.dir.join("media").join(format!("{name}.{}", crate::random_hex(6))));
    let copied = fs::File::create(&tmp).and_then(|mut f| { let n = io::copy(&mut from.take(size), &mut f)?; f.sync_all()?; Ok(n) });
    match copied {
        Ok(n) if n == size => fs::rename(&tmp, path),
        r => { let _ = fs::remove_file(&tmp); Err(r.err().unwrap_or_else(|| io::ErrorKind::UnexpectedEof.into())) }
    }
}

pub fn store(app: &App, ext: &str, body: &mut io::Take<impl Read>) -> io::Result<String> {
    kind(ext).ok_or_else(|| bad("type"))?;
    let name = format!("{}.{ext}", crate::random_hex(16));
    save(app, &name, body.limit(), body)?;
    Ok(name)
}

/// Deletes Display Board Studio's own copies that no show uses any more.
pub fn clean(app: &App, keep: &HashSet<&str>) {
    // Both sides of the app share this folder; never delete what the other side still uses.
    let used = ["shows.json", "screen.json"].map(|n| fs::read_to_string(app.dir.join(n)).unwrap_or_default());
    for f in fs::read_dir(app.dir.join("media")).into_iter().flatten().flatten() {
        let old = f.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|e| e.as_secs() > 600);
        if old && f.file_name().to_str().is_some_and(|n| !keep.contains(n) && !used.iter().any(|u| u.contains(n))) {
            let _ = fs::remove_file(f.path());
        }
    }
}

/// The start of a .displayboard file, and the size of the whole file.
pub fn head(app: &App, files: &[String], show: &str) -> io::Result<(String, u64)> {
    let (mut list, mut total) = (String::new(), 0);
    for f in files {
        media_type(f).ok_or_else(|| bad("name"))?;
        let size = fs::metadata(app.dir.join("media").join(f))?.len();
        list += &format!("{f} {size}\n");
        total += size;
    }
    let part = format!("{list}\n{show}");
    let head = format!("VFLOWBOARD\n{:012}{part}", part.len());
    total += head.len() as u64;
    Ok((head, total))
}
pub fn write(app: &App, head: &str, files: &[String], out: &mut impl Write) -> io::Result<()> {
    out.write_all(head.as_bytes())?;
    for f in files {
        io::copy(&mut fs::File::open(app.dir.join("media").join(f))?, out)?;
    }
    out.flush()
}

/// Unpacks a .displayboard file and gives back the show.
pub fn read(app: &App, from: &mut impl Read) -> io::Result<String> {
    let mut start = [0; 23];
    from.read_exact(&mut start)?;
    let len = start.strip_prefix(b"VFLOWBOARD\n").and_then(|n| std::str::from_utf8(n).ok()).and_then(|n| n.parse::<u64>().ok());
    let len = len.filter(|n| *n < 50 << 20).ok_or_else(|| bad("not a Display Board Studio file"))?;
    let mut part = String::new();
    if from.take(len).read_to_string(&mut part)? as u64 != len {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    let (list, show) = if let Some(s) = part.strip_prefix('\n') { ("", s) } else { part.split_once("\n\n").ok_or_else(|| bad("list"))? };
    if !show.starts_with('{') {
        return Err(bad("show"));
    }
    for line in list.lines() {
        let (name, size) = line.split_once(' ').ok_or_else(|| bad("list"))?;
        let size: u64 = size.parse().map_err(|_| bad("size"))?;
        media_type(name).ok_or_else(|| bad("name"))?;
        // Names are random and never reused, so a file of the same name and size is the same file.
        if fs::metadata(app.dir.join("media").join(name)).is_ok_and(|m| m.len() == size) {
            if io::copy(&mut from.take(size), &mut io::sink())? != size {
                return Err(io::ErrorKind::UnexpectedEof.into());
            }
        } else {
            save(app, name, size, from)?;
        }
    }
    Ok(show.to_string())
}
