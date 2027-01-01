//! The ways the program is ended, and started again.

use std::process::Command;
use std::sync::atomic::{AtomicI32, Ordering};

static PIPE: AtomicI32 = AtomicI32::new(-1);

pub fn exit_now(code: i32) -> ! {
    // SAFETY: ends the process; no handler of a library's runs on what is gone.
    unsafe { libc::_exit(code) }
}

extern "C" fn asked(signal: libc::c_int) {
    // SAFETY: only what a signal handler may call. A second one ends the app at once.
    unsafe {
        libc::signal(signal, libc::SIG_DFL);
        libc::write(PIPE.load(Ordering::Relaxed), [1u8].as_ptr().cast(), 1);
    }
}

pub fn asked_to_end(then: impl FnOnce() + Send + 'static) {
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
        then();
    };
    let _ = std::thread::Builder::new().name("ending".into()).spawn(wait);
}

pub fn instead(mut next: Command) -> std::io::Error {
    use std::os::unix::process::CommandExt;
    next.exec()
}
