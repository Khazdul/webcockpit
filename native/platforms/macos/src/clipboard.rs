//! The clipboard. There is none of the middle button's here.

use objc2_app_kit::{NSPasteboard, NSPasteboardTypeString};
use objc2_foundation::NSString;
use winit::window::Window;

pub struct Clipboard;

impl Clipboard {
    pub fn new(_: &Window) -> Option<Clipboard> {
        Some(Clipboard)
    }
    pub fn store(&self, text: String) {
        // SAFETY: the pasteboard's own calls, with a type that is the system's.
        unsafe {
            let board = NSPasteboard::generalPasteboard();
            board.clearContents();
            board.setString_forType(&NSString::from_str(&text), NSPasteboardTypeString);
        }
    }
    pub fn load(&self) -> Option<String> {
        // SAFETY: as above.
        unsafe { NSPasteboard::generalPasteboard().stringForType(NSPasteboardTypeString) }.map(|s| s.to_string())
    }
    pub fn store_primary(&self, _: String) {}
    pub fn load_primary(&self) -> Option<String> {
        None
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn what_is_stored_is_loaded() {
        let c = super::Clipboard;
        c.store("Bree är här ⚔".into());
        assert_eq!(c.load().as_deref(), Some("Bree är här ⚔"));
    }
}
