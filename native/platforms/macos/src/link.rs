//! Links out: an address to the browser, and what watches the game's connection.

use core_foundation::base::{CFRelease, TCFType};
use core_foundation::string::{CFString, CFStringRef};
use std::ffi::c_void;
use std::net::TcpStream;
use std::os::fd::AsRawFd;
use std::process::{Command, Stdio};
use std::time::Duration;

pub fn open_link(address: &str) -> Result<(), String> {
    match Command::new("/usr/bin/open").arg(address).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status() {
        Ok(s) if s.success() => Ok(()),
        Ok(s) => Err(format!("open: {s}")),
        Err(e) => Err(format!("open: {e}")),
    }
}

#[link(name = "IOKit", kind = "framework")]
unsafe extern "C" {
    fn IOPSCopyPowerSourcesInfo() -> *const c_void;
    fn IOPSGetProvidingPowerSourceType(all: *const c_void) -> CFStringRef;
}
/// (A Mac without a battery says mains.)
pub fn on_mains() -> bool {
    // SAFETY: IOKit's own calls; the first's answer is ours to let go, the second's is a part of it.
    unsafe {
        let all = IOPSCopyPowerSourcesInfo();
        if all.is_null() {
            return true;
        }
        let from = IOPSGetProvidingPowerSourceType(all);
        let mains = from.is_null() || CFString::wrap_under_get_rule(from) != "Battery Power";
        CFRelease(all);
        mains
    }
}

/// (Two clocks with one beginning: only the first goes on while the computer sleeps.)
pub fn slept() -> Duration {
    let clock = |id| {
        let mut t = libc::timespec { tv_sec: 0, tv_nsec: 0 };
        // SAFETY: fills in `t`.
        unsafe { libc::clock_gettime(id, &mut t) };
        Duration::new(t.tv_sec as u64, t.tv_nsec as u32)
    };
    let up = clock(libc::CLOCK_UPTIME_RAW);
    clock(libc::CLOCK_MONOTONIC_RAW).saturating_sub(up)
}

/// TCP_RXT_CONNDROPTIME (netinet/tcp.h): the seconds that what is sent is
/// sent again before the link is dropped. `libc` has no name for it.
const DROP_TIME: libc::c_int = 0x80;

pub fn watch(s: &TcpStream, dead: Duration, (idle, between): (Duration, Duration)) -> std::io::Result<()> {
    let set = |level, name, v: libc::c_int| {
        // SAFETY: an int for an option that takes one, on a socket that is open.
        match unsafe { libc::setsockopt(s.as_raw_fd(), level, name, (&raw const v).cast(), size_of_val(&v) as libc::socklen_t) } {
            0 => Ok(()),
            _ => Err(std::io::Error::last_os_error()),
        }
    };
    let asks = dead.saturating_sub(idle).as_secs() / between.as_secs().max(1);
    set(libc::SOL_SOCKET, libc::SO_KEEPALIVE, 1)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPALIVE, idle.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPINTVL, between.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPCNT, asks.max(1) as _)?;
    set(libc::IPPROTO_TCP, DROP_TIME, dead.as_secs() as _)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_link_can_be_watched() {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let s = TcpStream::connect(l.local_addr().unwrap()).unwrap();
        watch(&s, Duration::from_secs(10), (Duration::from_secs(5), Duration::from_secs(1))).unwrap();
        let get = |name| {
            let (mut v, mut n) = (0 as libc::c_int, size_of::<libc::c_int>() as libc::socklen_t);
            // SAFETY: fills in `v`.
            assert_eq!(unsafe { libc::getsockopt(s.as_raw_fd(), libc::IPPROTO_TCP, name, (&raw mut v).cast(), &mut n) }, 0);
            v
        };
        assert_eq!([libc::TCP_KEEPALIVE, libc::TCP_KEEPINTVL, libc::TCP_KEEPCNT, DROP_TIME].map(get), [5, 1, 5, 10]);
        // (Two clocks, read one after the other: some microseconds either way.)
        assert!(slept().abs_diff(slept()) < Duration::from_millis(50));
    }
}
