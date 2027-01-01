//! What is said without a window of the app's.

use objc2_app_kit::{NSAlert, NSAlertStyle};
use objc2_foundation::{MainThreadMarker, NSString};

pub const GRAPHICS_HELP: &str = "Start the computer again. If that does not help, fetch the app anew from mumecockpit.com: a part of it may be missing.";

/// (Only the window's thread may; from another it is only in the log.)
pub fn alert(title: &str, text: &str) {
    let Some(mtm) = MainThreadMarker::new() else { return };
    // SAFETY: AppKit's own calls, on its thread.
    unsafe {
        let a = NSAlert::new(mtm);
        a.setAlertStyle(NSAlertStyle::Critical);
        a.setMessageText(&NSString::from_str(title));
        a.setInformativeText(&NSString::from_str(text));
        a.runModal();
    }
}
