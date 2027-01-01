//! The clipboard. There is none of the middle button here.

use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::time::Duration;
use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND};
use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData};
use windows::Win32::System::Memory::{GMEM_MOVEABLE, GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock};
use windows::Win32::System::Ole::CF_UNICODETEXT;
use winit::window::Window;

pub struct Clipboard(HWND);

/// Open for as long as it lives.
struct Open;
impl Open {
    /// Another program may have it for a moment.
    fn new(owner: HWND) -> Option<Open> {
        for n in 0..10 {
            if n > 0 {
                std::thread::sleep(Duration::from_millis(5));
            }
            // SAFETY: the window is the client's own, or none.
            if unsafe { OpenClipboard(Some(owner)) }.is_ok() {
                return Some(Open);
            }
        }
        eprintln!("the clipboard is another program's");
        None
    }
}
impl Drop for Open {
    fn drop(&mut self) {
        // SAFETY: this thread opened it.
        let _ = unsafe { CloseClipboard() };
    }
}

impl Clipboard {
    pub fn new(window: &Window) -> Option<Clipboard> {
        match window.window_handle().ok()?.as_raw() {
            RawWindowHandle::Win32(w) => Some(Clipboard(HWND(w.hwnd.get() as *mut _))),
            _ => None,
        }
    }

    /// (Windows's programs end a row with two characters.)
    pub fn store(&self, text: String) {
        let wide: Vec<u16> = text.replace("\r\n", "\n").replace('\n', "\r\n").encode_utf16().chain([0]).collect();
        let Some(_open) = Open::new(self.0) else { return };
        // SAFETY: the memory is as long as what is copied to it, and Windows's own once it has taken it.
        unsafe {
            let Ok(memory) = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2) else { return };
            let to = GlobalLock(memory);
            if !to.is_null() {
                std::ptr::copy_nonoverlapping(wide.as_ptr(), to.cast(), wide.len());
                let _ = GlobalUnlock(memory);
                if EmptyClipboard().is_ok() && SetClipboardData(CF_UNICODETEXT.0.into(), Some(HANDLE(memory.0))).is_ok() {
                    return;
                }
            }
            let _ = GlobalFree(Some(memory));
        }
    }

    pub fn load(&self) -> Option<String> {
        let _open = Open::new(self.0)?;
        // SAFETY: the text is read before the clipboard is closed, and not past the end of its memory.
        unsafe {
            let memory = HGLOBAL(GetClipboardData(CF_UNICODETEXT.0.into()).ok()?.0);
            let from = GlobalLock(memory);
            if from.is_null() {
                return None;
            }
            let all = std::slice::from_raw_parts(from.cast::<u16>(), GlobalSize(memory) / 2);
            let text = String::from_utf16_lossy(all.split(|c| *c == 0).next().unwrap_or_default());
            let _ = GlobalUnlock(memory);
            Some(text.replace("\r\n", "\n"))
        }
    }

    pub fn store_primary(&self, _: String) {}
    pub fn load_primary(&self) -> Option<String> {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_text_comes_back_with_its_rows() {
        // SAFETY: a window of a kind that is always there; it goes with the test.
        let w = unsafe {
            use windows::{Win32::UI::WindowsAndMessaging::*, core::w};
            CreateWindowExW(WINDOW_EX_STYLE(0), w!("STATIC"), w!(""), WINDOW_STYLE(0), 0, 0, 1, 1, None, None, None, None).unwrap()
        };
        let c = Clipboard(w);
        c.store("one\ntwå \u{1f409}".into());
        assert_eq!(c.load().as_deref(), Some("one\ntwå \u{1f409}"));
        c.store(String::new());
        assert_eq!(c.load().as_deref(), Some(""));
    }
}
