//! The app ends without the player having asked: the compositor went away,
//! something in the window failed, the desktop logs out. What the core has is
//! saved first, as at any other end.

use crate::log;
use crate::model::UiEvent;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::mpsc::channel;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

type ToCore = Arc<dyn Fn(UiEvent) + Send + Sync>;
static CORE: OnceLock<ToCore> = OnceLock::new();
static BEGUN: AtomicBool = AtomicBool::new(false);
static PIPE: AtomicI32 = AtomicI32::new(-1);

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
    // SAFETY: ends the process; no handler of a library's runs on what is gone.
    unsafe { libc::_exit(1) }
}

extern "C" fn asked(signal: libc::c_int) {
    // SAFETY: only what a signal handler may call. A second one ends the app at once.
    unsafe {
        libc::signal(signal, libc::SIG_DFL);
        libc::write(PIPE.load(Ordering::Relaxed), [1u8].as_ptr().cast(), 1);
    }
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
    let mut ends = [0; 2];
    // SAFETY: a pipe of our own, for as long as the app runs; the handlers are reset by an exec.
    unsafe {
        if libc::pipe2(ends.as_mut_ptr(), libc::O_CLOEXEC) != 0 {
            return;
        }
        PIPE.store(ends[1], Ordering::Relaxed);
        for s in [libc::SIGTERM, libc::SIGHUP, libc::SIGINT] {
            libc::signal(s, asked as *const () as libc::sighandler_t);
        }
    }
    let wait = move || {
        let mut b = [0u8];
        // SAFETY: reads a byte into `b`.
        while unsafe { libc::read(ends[0], b.as_mut_ptr().cast(), 1) } < 0 {}
        log::note("asked to end");
        // (A window that has stopped answering: not waited for.)
        if !end() || { std::thread::sleep(Duration::from_secs(3)); !BEGUN.load(Ordering::SeqCst) } {
            now("ended without its window");
        }
    };
    let _ = std::thread::Builder::new().name("ending".into()).spawn(wait);
}
