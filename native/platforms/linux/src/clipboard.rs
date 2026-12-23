//! The clipboard and the one of the middle button.

use raw_window_handle::{HasDisplayHandle, RawDisplayHandle};
use winit::window::Window;

pub struct Clipboard(smithay_clipboard::Clipboard);

impl Clipboard {
    /// `None`: not on Wayland.
    pub fn new(window: &Window) -> Option<Clipboard> {
        match window.display_handle().expect("display handle").as_raw() {
            // SAFETY: the display lives as long as the event loop, which outlives the app.
            RawDisplayHandle::Wayland(d) => Some(Clipboard(unsafe { smithay_clipboard::Clipboard::new(d.display.as_ptr()) })),
            _ => None,
        }
    }
    pub fn store(&self, text: String) {
        self.0.store(text);
    }
    pub fn load(&self) -> Option<String> {
        self.0.load().ok()
    }
    pub fn store_primary(&self, text: String) {
        self.0.store_primary(text);
    }
    pub fn load_primary(&self) -> Option<String> {
        self.0.load_primary().ok()
    }
}
