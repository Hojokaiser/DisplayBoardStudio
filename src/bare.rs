//! The start of a Windows program without Microsoft's C library: an old PC may not have the one that today's programs ask
//! for, and what Rust needs of it is little. Only with --cfg bare, see packaging/windows.sh.
use std::ffi::c_void;
use std::ptr::null_mut;

type Call = Option<unsafe extern "C" fn()>;
type Told = Option<unsafe extern "system" fn(*mut c_void, u32, *mut c_void)>;

// The linker puts sections in the order of the letters behind the $. Between A and Z, others leave what is to be called.
#[used]
#[unsafe(link_section = ".CRT$XCA")]
static FIRST: Call = None;
#[used]
#[unsafe(link_section = ".CRT$XCZ")]
static LAST: Call = None;
#[used]
#[unsafe(link_section = ".CRT$XLA")]
static FIRST_TOLD: Told = None;
#[used]
#[unsafe(link_section = ".CRT$XLZ")]
static LAST_TOLD: Told = None;

/// Windows starts here.
#[unsafe(no_mangle)]
unsafe extern "C" fn WinMainCRTStartup() -> ! {
    let (mut at, end) = (&raw const FIRST, &raw const LAST);
    while at < end {
        if let Some(f) = unsafe { at.read_volatile() } { unsafe { f() }; }
        at = at.wrapping_add(1);
    }
    crate::main();
    std::process::exit(0)
}
/// For libraries that are unloaded before the program ends.
#[unsafe(no_mangle)]
extern "C" fn atexit(_: extern "C" fn()) -> i32 { 0 }

// What every thread has for itself: Windows copies all between START and END for each new one.
#[used]
#[unsafe(link_section = ".tls")]
static mut START: usize = 0; // can be changed, like the rest there: else the linker makes two areas of it
#[used]
#[unsafe(link_section = ".tls$ZZZ")]
static mut END: usize = 0;
#[unsafe(no_mangle)]
static mut _tls_index: u32 = 0;
#[repr(C)]
struct Threads { start: *const usize, end: *const usize, index: *mut u32, told: *const Told, zeros: u32, kind: u32 }
unsafe impl Sync for Threads {}
#[used]
#[unsafe(no_mangle)]
static _tls_used: Threads = Threads { start: &raw const START, end: &raw const END, index: &raw mut _tls_index, told: (&raw const FIRST_TOLD).wrapping_add(1), zeros: 0, kind: 0 };

// The program stops at a panic and never unwinds; only the name of these is asked for.
macro_rules! never { ($($n:ident)*) => { $(#[unsafe(no_mangle)] extern "C" fn $n() -> *mut c_void { null_mut() })* } }
never!(_Unwind_GetLanguageSpecificData _Unwind_GetIPInfo _Unwind_GetRegionStart _Unwind_SetGR _Unwind_SetIP _Unwind_GetDataRelBase _Unwind_GetTextRelBase);
