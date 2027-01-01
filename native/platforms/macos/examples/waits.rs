//! How late macOS wakes a thread that sleeps: by each way to ask for it. (GitHub's virtual Mac was 18 ms late in 2026-12, whatever QoS said.)
#[cfg(target_os = "macos")]
mod ways {
    use objc2::{class, msg_send, runtime::AnyObject};
    use objc2_foundation::NSString;
    use std::time::{Duration, Instant};
    unsafe extern "C" {
        fn mach_absolute_time() -> u64;
        fn mach_wait_until(at: u64) -> i32;
        fn mach_timebase_info(info: *mut [u32; 2]) -> i32;
        fn mach_thread_self() -> u32;
        fn thread_policy_set(thread: u32, flavor: u32, info: *const u32, count: u32) -> i32;
    }
    fn ticks(us: u64) -> u64 {
        let mut t = [1u32; 2];
        unsafe { mach_timebase_info(&mut t) };
        us * 1000 * t[1] as u64 / t[0] as u64
    }
    pub fn soon() {
        unsafe { libc::pthread_set_qos_class_self_np(libc::qos_class_t::QOS_CLASS_USER_INTERACTIVE, 0) };
    }
    /// Latency tier 0 for this thread alone (THREAD_LATENCY_QOS_POLICY).
    pub fn tier() {
        println!("  tier: {}", unsafe { thread_policy_set(mach_thread_self(), 7, [0xFF0001u32].as_ptr(), 1) });
    }
    /// As sound is played: a little work at set times (THREAD_TIME_CONSTRAINT_POLICY).
    pub fn strict() {
        let of = [ticks(16_600) as u32, ticks(3_000) as u32, ticks(10_000) as u32, 1];
        println!("  strict: {}", unsafe { thread_policy_set(mach_thread_self(), 2, of.as_ptr(), 4) });
    }
    /// The whole program is busy with something that cannot wait (NSActivityLatencyCritical, NSActivityUserInitiated without keeping the computer awake).
    pub fn critical() {
        unsafe {
            let info: *mut AnyObject = msg_send![class!(NSProcessInfo), processInfo];
            let it: *mut AnyObject = msg_send![info, beginActivityWithOptions: 0xFF00EFFFFFu64, reason: &*NSString::from_str("a check")];
            let _: *mut AnyObject = msg_send![it, retain];
        }
    }
    pub fn say(what: &str, us: u64, wait: impl Fn(Duration)) {
        let mut v: Vec<f64> = (0..200).map(|_| { let t = Instant::now(); wait(Duration::from_micros(us)); t.elapsed().as_secs_f64() * 1000.0 - us as f64 / 1000.0 }).collect();
        v.sort_by(f64::total_cmp);
        println!("{what}, {us} us: late {:.2} / {:.2} / {:.2} ms", v[100], v[180], v[199]);
    }
    pub fn all(who: &str) {
        for us in [200, 2000, 8000] {
            say(&format!("{who}: sleep"), us, std::thread::sleep);
            let (_keep, rx) = std::sync::mpsc::channel::<()>();
            say(&format!("{who}: a message's limit"), us, |d| _ = rx.recv_timeout(d));
            say(&format!("{who}: mach_wait_until"), us, |d| unsafe { _ = mach_wait_until(mach_absolute_time() + ticks(d.as_micros() as u64)) });
            // (NOTE_USECONDS | NOTE_CRITICAL)
            let q = unsafe { libc::kqueue() };
            say(&format!("{who}: a timer that is critical"), us, |d| unsafe {
                let mut k: libc::kevent = std::mem::zeroed();
                (k.ident, k.filter, k.flags, k.fflags, k.data) = (1, libc::EVFILT_TIMER, libc::EV_ADD | libc::EV_ONESHOT, 0x2 | 0x20, d.as_micros() as isize);
                let mut out: libc::kevent = std::mem::zeroed();
                libc::kevent(q, &k, 1, &mut out, 1, std::ptr::null());
            });
        }
    }
}
#[cfg(target_os = "macos")]
fn main() {
    let on = |f: fn()| std::thread::spawn(f).join().unwrap();
    on(|| ways::all("plain"));
    on(|| { ways::soon(); ways::all("interactive") });
    on(|| { ways::tier(); ways::all("tier 0") });
    on(|| { ways::strict(); ways::all("strict") });
    ways::critical();
    on(|| ways::all("plain, critical program"));
    on(|| { ways::soon(); ways::all("interactive, critical program") });
}
#[cfg(not(target_os = "macos"))]
fn main() {}
