//! The screen's own time. Windows gives a redraw at once, whatever the screen does: the weather and the map took that for the screen's
//! beat, began their pictures at any moment of it, and now and then fell into one of three pictures.
//!
//! Not `DwmFlush`: it comes back a picture later than the one ours was taken up in, and the weather then had every third, always
//! (measured 2026-12-29).

use std::sync::atomic::{AtomicIsize, Ordering::Relaxed};
use std::time::{Duration, Instant};
use windows::Win32::Foundation::HWND;
use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1, IDXGIOutput};
use windows::Win32::Graphics::Gdi::{MONITOR_DEFAULTTONEAREST, MonitorFromWindow};
use windows::Win32::Media::{timeBeginPeriod, timeEndPeriod};

/// The screen the window was on last (0: not known, any will do).
static ON: AtomicIsize = AtomicIsize::new(0);
pub fn is_on(window: HWND) {
    // SAFETY: a question about a window.
    ON.store(unsafe { MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST) }.0 as isize, Relaxed);
}

/// A screen that is asleep or gone answers at once, or not at all well: then a clock does.
const CLOCK: Duration = Duration::from_millis(16);
/// No screen is so quick.
const TOO_SOON: Duration = Duration::from_millis(2);

fn output(monitor: isize) -> Option<IDXGIOutput> {
    // SAFETY: DXGI's own questions, each answered with an object that is ours.
    unsafe {
        let all: IDXGIFactory1 = CreateDXGIFactory1().ok()?;
        let outputs = (0..).map_while(|a| all.EnumAdapters1(a).ok()).flat_map(|a| (0..).map_while(move |o| a.EnumOutputs(o).ok()));
        let mut first = None;
        for o in outputs {
            if o.GetDesc().is_ok_and(|d| d.Monitor.0 as isize == monitor) {
                return Some(o);
            }
            first = first.or(Some(o));
        }
        first
    }
}

/// Windows wakes a thread that sleeps with a limit only each 15.6 ms, nearly a whole picture of the screen: what was to begin in time
/// with it came one or two too late, and the weather had 23 pictures a second. Asked for each ms instead, while something moves.
struct Fine(bool);
impl Fine {
    fn set(&mut self, on: bool) {
        if self.0 != on {
            self.0 = on;
            // SAFETY: one end to each beginning.
            unsafe { if on { timeBeginPeriod(1) } else { timeEndPeriod(1) } };
        }
    }
}
impl Drop for Fine {
    fn drop(&mut self) {
        self.set(false);
    }
}

/// `false`: nobody has asked for a while.
/// `MUMECOCKPIT_BEAT=0`: a check that wants it as it was, told at once.
pub fn beat() -> Option<Box<dyn FnMut(bool) + Send>> {
    if std::env::var_os("MUMECOCKPIT_BEAT").is_some_and(|v| v == "0") {
        return Some(Box::new(|_| {}));
    }
    let mut last = Instant::now();
    // (Found on the thread that waits, and again when the window has another screen or the one there is does not answer.)
    let mut has: Option<(isize, Option<Output>)> = None;
    let mut fine = Fine(false);
    Some(Box::new(move |asked| {
        fine.set(asked);
        if !asked {
            return;
        }
        let on = ON.load(Relaxed);
        if has.as_ref().is_none_or(|h| h.0 != on) {
            has = Some((on, output(on).map(Output)));
        }
        // SAFETY: only waits.
        let well = has.as_ref().and_then(|h| h.1.as_ref()).is_some_and(|o| unsafe { o.0.WaitForVBlank() }.is_ok());
        if !well {
            has = None;
        }
        if !well || last.elapsed() < TOO_SOON {
            std::thread::sleep(CLOCK);
        }
        last = Instant::now();
    }))
}

struct Output(IDXGIOutput);
// SAFETY: DXGI's objects may be used from any thread, and this one is used from one alone.
unsafe impl Send for Output {}
