//! The clipboard and the one of the middle button, on Wayland and on X11.

use arboard::{GetExtLinux, LinuxClipboardKind, SetExtLinux};
use raw_window_handle::{HasDisplayHandle, RawDisplayHandle};
use std::cell::RefCell;
use winit::window::Window;

pub enum Clipboard {
    Wayland(smithay_clipboard::Clipboard),
    /// (What was copied goes with the app, unless the desktop keeps clipboards.)
    X11(RefCell<arboard::Clipboard>),
}
use LinuxClipboardKind::{Clipboard as Usual, Primary};

impl Clipboard {
    pub fn new(window: &Window) -> Option<Clipboard> {
        match window.display_handle().expect("display handle").as_raw() {
            // SAFETY: the display lives as long as the event loop, which outlives the app.
            RawDisplayHandle::Wayland(d) => Some(Clipboard::Wayland(unsafe { smithay_clipboard::Clipboard::new(d.display.as_ptr()) })),
            _ => arboard::Clipboard::new().inspect_err(|e| { use std::io::Write; let _ = writeln!(std::io::stderr(), "the clipboard: {e}"); }).ok().map(|c| Clipboard::X11(RefCell::new(c))),
        }
    }
    fn put(c: &RefCell<arboard::Clipboard>, which: LinuxClipboardKind, text: String) {
        if let Err(e) = c.borrow_mut().set().clipboard(which).text(text) {
            { use std::io::Write; let _ = writeln!(std::io::stderr(), "the clipboard: {e}"); }
        }
    }
    fn get(c: &RefCell<arboard::Clipboard>, which: LinuxClipboardKind) -> Option<String> {
        c.borrow_mut().get().clipboard(which).text().ok()
    }
    pub fn store(&self, text: String) {
        match self {
            Clipboard::Wayland(c) => c.store(text),
            Clipboard::X11(c) => Self::put(c, Usual, text),
        }
    }
    pub fn load(&self) -> Option<String> {
        match self {
            Clipboard::Wayland(c) => c.load().ok(),
            Clipboard::X11(c) => Self::get(c, Usual),
        }
    }
    pub fn store_primary(&self, text: String) {
        match self {
            Clipboard::Wayland(c) => c.store_primary(text),
            Clipboard::X11(c) => Self::put(c, Primary, text),
        }
    }
    pub fn load_primary(&self) -> Option<String> {
        match self {
            Clipboard::Wayland(c) => c.load_primary().ok(),
            Clipboard::X11(c) => Self::get(c, Primary),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::process::{Command, Stdio};

    /// By hand, on an X11 of its own: `../tools/x11.sh cargo test -- --ignored x11` (needs xclip).
    #[test]
    #[ignore]
    fn x11_has_both_and_shares_them() {
        assert!(std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "x11"), "never with the player's: tools/x11.sh");
        let c = Clipboard::X11(RefCell::new(arboard::Clipboard::new().unwrap()));
        let out = |which: &str| String::from_utf8(Command::new("xclip").args(["-o", "-selection", which]).output().unwrap().stdout).unwrap();
        c.store("one å".into());
        c.store_primary("two".into());
        assert_eq!((out("clipboard"), out("primary")), ("one å".into(), "two".into()));
        let mut other = Command::new("xclip").args(["-i", "-selection", "primary"]).stdin(Stdio::piped()).spawn().unwrap();
        other.stdin.take().unwrap().write_all(b"three").unwrap();
        other.wait().unwrap();
        assert_eq!((c.load(), c.load_primary()), (Some("one å".into()), Some("three".into())));
    }
}
