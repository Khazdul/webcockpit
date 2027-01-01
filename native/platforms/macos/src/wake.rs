//! In time. macOS wakes a thread that sleeps with a limit when it suits: GitHub's Mac was 8 ms late for 2, and some 20 for 8, whatever the
//! thread's QoS (../examples/waits.rs, 2026-12-30), and what is to be drawn in time with the screen then came a picture or two too late. A
//! timer of the kernel's that is said to be critical was 0.1 ms late.

use std::collections::HashMap;
use std::ptr::{null, null_mut};
use std::sync::{Mutex, OnceLock};
use std::thread::Thread;
use std::time::Duration;

/// `MUMECOCKPIT_SOON=0`: a check that wants it as it was.
fn wanted() -> bool {
    static SAID: OnceLock<bool> = OnceLock::new();
    *SAID.get_or_init(|| std::env::var_os("MUMECOCKPIT_SOON").is_none_or(|v| v != "0"))
}

fn timer(of: usize, d: Duration) -> libc::kevent {
    // (NOTE_USECONDS | NOTE_CRITICAL. The same name again: the timer there was is set anew.)
    libc::kevent { ident: of, filter: libc::EVFILT_TIMER, flags: libc::EV_ADD | libc::EV_ONESHOT, fflags: 0x2 | 0x20, data: d.as_micros().max(1) as isize, udata: null_mut() }
}

/// This thread sleeps so long.
pub fn sleep(d: Duration) {
    thread_local!(static OWN: i32 = unsafe { libc::kqueue() });
    let mut out = timer(1, d);
    // SAFETY: one event in, one out.
    if !wanted() || OWN.with(|q| unsafe { libc::kevent(*q, &timer(1, d), 1, &mut out, 1, null()) }) != 1 {
        std::thread::sleep(d);
    }
}

/// This thread is about to wait for a message, so long at most: it is woken then (`unpark`: `recv_timeout` looks at the clock, and gives up in time).
pub fn wake_in(d: Duration) {
    static ALL: OnceLock<(i32, Mutex<HashMap<usize, Thread>>)> = OnceLock::new();
    // (What is far off need not be to the ms, and what is now is not waited for.)
    if !wanted() || d.is_zero() || d > Duration::from_millis(100) {
        return;
    }
    let all = ALL.get_or_init(|| {
        std::thread::Builder::new().name("wake".into()).spawn(|| {
            let (q, who) = ALL.wait();
            loop {
                let mut out = timer(0, Duration::ZERO);
                // SAFETY: room for one event.
                match unsafe { libc::kevent(*q, null(), 0, &mut out, 1, null()) } {
                    1 => who.lock().unwrap().get(&{ out.ident }).into_iter().for_each(Thread::unpark),
                    _ => std::thread::sleep(Duration::from_millis(1)),
                }
            }
        }).expect("a thread");
        // SAFETY: only makes a queue.
        (unsafe { libc::kqueue() }, Mutex::default())
    });
    thread_local!(static MINE: usize = {
        static NEXT: std::sync::atomic::AtomicUsize = std::sync::atomic::AtomicUsize::new(1);
        NEXT.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
    });
    MINE.with(|mine| {
        all.1.lock().unwrap().entry(*mine).or_insert_with(std::thread::current);
        // SAFETY: one event in, none out.
        unsafe { libc::kevent(all.0, &timer(*mine, d), 1, null_mut(), 0, null()) };
    });
}
