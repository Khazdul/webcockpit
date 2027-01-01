//! Does anybody see the window? Windows leaves that to the app: one that lies behind others is asked for its pictures as before.

use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute};
use windows::Win32::Graphics::Gdi::{
    CombineRgn, CreateRectRgn, DeleteObject, EnumDisplayMonitors, GetMonitorInfoW, GetWindowRgnBox, HDC, HMONITOR, HRGN, MONITORINFO, NULLREGION, RGN_AND, RGN_COMBINE_MODE, RGN_DIFF, RGN_OR,
};
use windows::Win32::UI::WindowsAndMessaging::{GW_HWNDPREV, GWL_EXSTYLE, GetWindow, GetWindowLongW, IsIconic, IsWindowVisible, WS_EX_LAYERED, WS_EX_TRANSPARENT};
use windows::core::BOOL;
use winit::window::Window;

/// So long an answer holds, for it asks about every window above ours.
const HOLDS: Duration = Duration::from_millis(250);

pub fn covered(window: &Window) -> bool {
    thread_local!(static SAID: RefCell<HashMap<isize, (Instant, bool)>> = RefCell::default());
    let Ok(RawWindowHandle::Win32(w)) = window.window_handle().map(|h| h.as_raw()) else { return false };
    SAID.with_borrow_mut(|said| {
        let had = said.get(&w.hwnd.get()).filter(|s| s.0.elapsed() < HOLDS).map(|s| s.1);
        had.unwrap_or_else(|| {
            crate::beat::is_on(HWND(w.hwnd.get() as *mut _));
            let now = is_covered(HWND(w.hwnd.get() as *mut _));
            said.insert(w.hwnd.get(), (Instant::now(), now));
            now
        })
    })
}

/// A piece of the screens, of any form.
struct Piece(HRGN);
impl Piece {
    fn of(r: RECT) -> Piece {
        // SAFETY: made here, let go of in `drop`.
        Piece(unsafe { CreateRectRgn(r.left, r.top, r.right, r.bottom) })
    }
    /// Says whether something is left.
    fn with(&self, other: &Piece, how: RGN_COMBINE_MODE) -> bool {
        // SAFETY: both are ours.
        unsafe { CombineRgn(Some(self.0), Some(self.0), Some(other.0), how) != NULLREGION }
    }
}
impl Drop for Piece {
    fn drop(&mut self) {
        // SAFETY: ours, and used no more.
        let _ = unsafe { DeleteObject(self.0.into()) };
    }
}

fn asked<T: Default>(w: HWND, what: windows::Win32::Graphics::Dwm::DWMWINDOWATTRIBUTE) -> Option<T> {
    let mut v = T::default();
    // SAFETY: room for as much as it is told.
    unsafe { DwmGetWindowAttribute(w, what, (&raw mut v).cast::<c_void>(), size_of::<T>() as u32) }.is_ok().then_some(v)
}
/// Without the rim that is not seen; in real pixels.
fn place(w: HWND) -> Option<RECT> {
    asked(w, DWMWA_EXTENDED_FRAME_BOUNDS)
}
/// On another desktop, or an app of Windows's own that sleeps with its window open.
fn cloaked(w: HWND) -> bool {
    asked::<u32>(w, DWMWA_CLOAKED).is_some_and(|n| n != 0)
}

/// All the screens, without the taskbar: what of a window lies under that, or outside, is seen by nobody.
fn screens() -> Piece {
    unsafe extern "system" fn each(m: HMONITOR, _: HDC, _: *mut RECT, all: LPARAM) -> BOOL {
        let mut of = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
        // SAFETY: `all` is `screens`'s own, which waits.
        unsafe {
            if GetMonitorInfoW(m, &mut of).as_bool() {
                (*(all.0 as *const Piece)).with(&Piece::of(of.rcWork), RGN_OR);
            }
        }
        true.into()
    }
    let all = Piece::of(RECT::default());
    // SAFETY: it calls `each` before it returns.
    let _ = unsafe { EnumDisplayMonitors(None, None, Some(each), LPARAM(&raw const all as isize)) };
    all
}

pub fn is_covered(ours: HWND) -> bool {
    // SAFETY: questions about windows, which answer also of one that is gone.
    unsafe {
        if IsIconic(ours).as_bool() || cloaked(ours) {
            return true;
        }
        let Some(left) = place(ours).map(Piece::of) else { return false };
        // (Nothing to be seen anywhere: a screen may be on its way in or out. It draws on.)
        if !left.with(&screens(), RGN_AND) {
            return false;
        }
        let mut above = GetWindow(ours, GW_HWNDPREV);
        // (Windows may change their order meanwhile: no more than there can be.)
        for _ in 0..2000 {
            let Ok(w) = above else { return false };
            // (One that may be seen through covers nothing, nor one with a form of its own, which may have holes. 0: it has none.)
            let through = GetWindowLongW(w, GWL_EXSTYLE) as u32 & (WS_EX_LAYERED.0 | WS_EX_TRANSPARENT.0) != 0;
            if IsWindowVisible(w).as_bool() && !through && !IsIconic(w).as_bool() && !cloaked(w) && GetWindowRgnBox(w, &mut RECT::default()).0 == 0 {
                if let Some(r) = place(w) && !left.with(&Piece::of(r), RGN_DIFF) {
                    return true;
                }
            }
            above = GetWindow(w, GW_HWNDPREV);
        }
        false
    }
}
