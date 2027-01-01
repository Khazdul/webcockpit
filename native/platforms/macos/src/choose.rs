//! Choosing a file, in the system's own dialog. The game goes on behind it:
//! the dialog is only opened on the window's thread, and answers when it is done.

use block2::RcBlock;
use objc2_app_kit::{NSModalResponse, NSModalResponseOK, NSOpenPanel};
use objc2_foundation::{MainThreadMarker, NSArray, NSString};
use std::path::PathBuf;
use std::sync::mpsc::channel;

fn ask(title: &'static str, kinds: &'static [&'static str]) -> Result<Option<PathBuf>, String> {
    let (tx, rx) = channel();
    dispatch::Queue::main().exec_async(move || {
        let mtm = MainThreadMarker::new().expect("the main queue runs on the main thread");
        // SAFETY: AppKit's own calls, on its thread. The block keeps the panel until it has answered.
        unsafe {
            let panel = NSOpenPanel::openPanel(mtm);
            panel.setMessage(Some(&NSString::from_str(title)));
            panel.setCanChooseDirectories(false);
            panel.setAllowsMultipleSelection(false);
            let kinds: Vec<_> = kinds.iter().map(|k| NSString::from_str(k)).collect();
            #[allow(deprecated)] // (its follower knows no ending that no app has told of, as `mm2`)
            panel.setAllowedFileTypes(Some(&NSArray::from_vec(kinds)));
            let open = panel.clone();
            let done = RcBlock::new(move |answer: NSModalResponse| {
                let file = (answer == NSModalResponseOK).then(|| open.URL()).flatten().and_then(|u| u.path());
                let _ = tx.send(file.map(|p| PathBuf::from(p.to_string())));
            });
            panel.beginWithCompletionHandler(&done);
        }
    });
    rx.recv().map_err(|_| "the dialog did not answer".into())
}

pub fn pick_picture() -> Result<Option<PathBuf>, String> {
    ask("Add image", &["png", "jpg", "jpeg", "webp", "gif", "bmp"])
}

pub fn pick_map() -> Result<Option<PathBuf>, String> {
    ask("Import map file", &["mm2"])
}
