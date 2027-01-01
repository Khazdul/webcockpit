//! What is said without a window of the app's.

use windows::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MB_SETFOREGROUND, MessageBoxW};
use windows::core::HSTRING;

pub const GRAPHICS_HELP: &str = "Get the newest driver from the maker of the graphics card, or run Windows Update, and start the computer again.";

pub fn alert(title: &str, text: &str) {
    // SAFETY: two texts that end as they should, and no window above it.
    unsafe {
        MessageBoxW(None, &HSTRING::from(text), &HSTRING::from(title), MB_OK | MB_ICONERROR | MB_SETFOREGROUND);
    }
}
