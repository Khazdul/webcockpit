//! The app ends without the player having asked: the compositor went away,
//! something in the window failed, the desktop logs out. What the core has is
//! saved first, as at any other end.

use crate::log;
use crate::model::UiEvent;
use crate::system;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::channel;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

type ToCore = Arc<dyn Fn(UiEvent) + Send + Sync>;
static CORE: OnceLock<ToCore> = OnceLock::new();
static BEGUN: AtomicBool = AtomicBool::new(false);

/// Saves once; false when it is under way or done already.
pub fn begun() -> bool {
    !BEGUN.swap(true, Ordering::SeqCst)
}

fn save() {
    if !begun() {
        return;
    }
    if let Some(core) = CORE.get() {
        let (tx, rx) = channel();
        core(UiEvent::Quit(tx));
        let _ = rx.recv_timeout(Duration::from_secs(5));
    }
}

/// Saves and ends, without another look at the window or the graphics.
pub fn now(why: &str) -> ! {
    log::last(why);
    save();
    // (No handler of a library's runs on what is gone.)
    system::exit_now(1)
}

/// `end` asks the window's loop to stop, as the player's own Quit; false: there is none.
pub fn watch(core: ToCore, end: impl Fn() -> bool + Send + 'static) {
    let _ = CORE.set(core);
    let usual = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |p| {
        usual(p);
        // The core's own threads cannot save when they are what failed. (The program aborts after this.)
        if !matches!(std::thread::current().name(), Some("core" | "store" | "log")) {
            save();
        }
    }));
    system::asked_to_end(move || {
        log::note("asked to end");
        // (A window that has stopped answering: not waited for.)
        if !end() || { std::thread::sleep(Duration::from_secs(3)); !BEGUN.load(Ordering::SeqCst) } {
            now("ended without its window");
        }
    });
}
