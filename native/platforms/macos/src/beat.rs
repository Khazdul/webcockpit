//! The screen's own time. winit gives a redraw at once, whatever the screen does: the weather and the map took that for the screen's
//! beat and began their pictures at any moment of it (on Windows that was seen and measured: ../../windows/src/beat.rs).

use std::ffi::c_void;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};
use std::sync::{Condvar, Mutex};
use std::time::{Duration, Instant};
use winit::platform::macos::MonitorHandleExtMacOS;
use winit::window::Window;

type Link = *mut c_void;
type Told = extern "C" fn(Link, *const c_void, *const c_void, u64, *mut u64, *mut c_void) -> i32;
#[link(name = "CoreVideo", kind = "framework")]
unsafe extern "C" {
    fn CVDisplayLinkCreateWithActiveCGDisplays(link: *mut Link) -> i32;
    fn CVDisplayLinkSetOutputCallback(link: Link, told: Told, with: *mut c_void) -> i32;
    fn CVDisplayLinkSetCurrentCGDisplay(link: Link, display: u32) -> i32;
    fn CVDisplayLinkStart(link: Link) -> i32;
    fn CVDisplayLinkStop(link: Link) -> i32;
    fn CVDisplayLinkRelease(link: Link);
}

/// The screen the window was on last (0: not known, any will do).
static ON: AtomicU32 = AtomicU32::new(0);
pub fn is_on(window: &Window) {
    ON.store(window.current_monitor().map_or(0, |m| m.native_id()), Relaxed);
}

/// The screen's pictures so far.
static COUNT: Mutex<u64> = Mutex::new(0);
static NEXT: Condvar = Condvar::new();
extern "C" fn told(_: Link, _: *const c_void, _: *const c_void, _: u64, _: *mut u64, _: *mut c_void) -> i32 {
    *COUNT.lock().unwrap() += 1;
    NEXT.notify_all();
    0
}

/// A screen that is asleep or gone says nothing: then a clock does.
const CLOCK: Duration = Duration::from_millis(16);
const LOST: Duration = Duration::from_millis(60);
/// No screen is so quick.
const TOO_SOON: Duration = Duration::from_millis(2);

/// `on`: it runs, for that screen.
struct Beat {
    link: Link,
    on: Option<u32>,
}
// SAFETY: CoreVideo's link may be used from any thread, and this one is used from one alone.
unsafe impl Send for Beat {}
impl Beat {
    fn stop(&mut self) {
        if !self.link.is_null() {
            // SAFETY: a link of ours, once.
            unsafe {
                CVDisplayLinkStop(self.link);
                CVDisplayLinkRelease(self.link);
            }
        }
        (self.link, self.on) = (null_mut(), None);
    }
    fn go(&mut self, on: u32) {
        if self.on == Some(on) {
            return;
        }
        self.stop();
        // SAFETY: CoreVideo's own calls; `told` is there as long as the program.
        unsafe {
            if CVDisplayLinkCreateWithActiveCGDisplays(&mut self.link) != 0 {
                self.link = null_mut();
            } else {
                if on != 0 {
                    CVDisplayLinkSetCurrentCGDisplay(self.link, on);
                }
                CVDisplayLinkSetOutputCallback(self.link, told, null_mut());
                CVDisplayLinkStart(self.link);
            }
        }
        self.on = Some(on);
    }
}
impl Drop for Beat {
    fn drop(&mut self) {
        self.stop();
    }
}

/// `MUMECOCKPIT_BEAT=0`: a check that wants it as it was, told at once.
pub fn beat() -> Option<Box<dyn FnMut(bool) + Send>> {
    if std::env::var_os("MUMECOCKPIT_BEAT").is_some_and(|v| v == "0") {
        return None;
    }
    let (mut its, mut last) = (Beat { link: null_mut(), on: None }, Instant::now());
    Some(Box::new(move |asked| {
        // (A whole variable, not its fields: `Send` is said of that.)
        let its = &mut its;
        if !asked {
            return its.stop();
        }
        its.go(ON.load(Relaxed));
        let count = COUNT.lock().unwrap();
        let was = *count;
        let (count, late) = NEXT.wait_timeout_while(count, LOST, |n| *n == was).unwrap();
        drop(count);
        if late.timed_out() {
            // (Asked for anew the next time: another screen may be there.)
            its.stop();
        }
        if late.timed_out() || last.elapsed() < TOO_SOON {
            std::thread::sleep(CLOCK);
        }
        last = Instant::now();
    }))
}
