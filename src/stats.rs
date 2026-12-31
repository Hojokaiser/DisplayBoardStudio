//! How busy this device is, in percent; -1 where that can't be told.
use std::path::Path;
use std::sync::Mutex;

static LAST: Mutex<(u64, u64)> = Mutex::new((0, 0));

fn percent(used: u64, total: u64) -> i64 {
    if total == 0 { -1 } else { ((used.min(total) * 100 + total / 2) / total) as i64 }
}
fn cpu() -> i64 {
    let Some(mut now) = busy() else { return -1 };
    let mut last = LAST.lock().unwrap();
    if last.1 == 0 {
        *last = now;
        std::thread::sleep(std::time::Duration::from_millis(400));
        now = busy().unwrap_or(now);
    }
    let p = percent(now.0.saturating_sub(last.0), now.1.saturating_sub(last.1));
    *last = now;
    p
}
pub fn json(dir: &Path) -> String {
    format!("{{\"cpu\":{},\"mem\":{},\"disk\":{}}}", cpu(), mem(), disk(dir))
}

#[cfg(unix)]
fn busy() -> Option<(u64, u64)> {
    let text = std::fs::read_to_string("/proc/stat").ok()?;
    let n: Vec<u64> = text.lines().next()?.split_whitespace().skip(1).take(8).filter_map(|x| x.parse().ok()).collect();
    let total: u64 = n.iter().sum();
    Some((total - n.get(3)? - n.get(4)?, total))
}
#[cfg(unix)]
fn mem() -> i64 {
    let text = std::fs::read_to_string("/proc/meminfo").unwrap_or_default();
    let get = |k: &str| text.lines().find_map(|l| l.strip_prefix(k)?.split_whitespace().next()?.parse::<u64>().ok());
    match (get("MemTotal:"), get("MemAvailable:")) { (Some(t), Some(a)) => percent(t.saturating_sub(a), t), _ => -1 }
}
#[cfg(unix)]
fn disk(dir: &Path) -> i64 {
    use std::os::unix::ffi::OsStrExt;
    let Ok(path) = std::ffi::CString::new(dir.as_os_str().as_bytes()) else { return -1 };
    let mut s: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(path.as_ptr(), &mut s) } != 0 { return -1; }
    let used = (s.f_blocks - s.f_bfree) as u64;
    percent(used, used + s.f_bavail as u64)
}

#[cfg(windows)]
fn busy() -> Option<(u64, u64)> {
    use windows_sys::Win32::{Foundation::FILETIME, System::Threading::GetSystemTimes};
    let mut t = [FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 }; 3];
    let [a, b, c] = &mut t;
    if unsafe { GetSystemTimes(a, b, c) } == 0 { return None; }
    let n = t.map(|f| (f.dwHighDateTime as u64) << 32 | f.dwLowDateTime as u64);
    Some((n[1] + n[2] - n[0], n[1] + n[2])) // the system's time includes the idle time
}
#[cfg(windows)]
fn mem() -> i64 {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut m: MEMORYSTATUSEX = unsafe { std::mem::zeroed() };
    m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 { -1 } else { m.dwMemoryLoad as i64 }
}
#[cfg(windows)]
fn disk(dir: &Path) -> i64 {
    use std::os::windows::ffi::OsStrExt;
    let path: Vec<u16> = dir.as_os_str().encode_wide().chain([0]).collect();
    let (mut free, mut total) = (0u64, 0u64);
    let ok = unsafe { windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(path.as_ptr(), &mut free, &mut total, std::ptr::null_mut()) };
    if ok == 0 { -1 } else { percent(total.saturating_sub(free), total) }
}
