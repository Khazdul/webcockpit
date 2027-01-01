//! Links out: an address to the browser, and what watches the game's connection.

use std::net::TcpStream;
use std::os::fd::AsRawFd;
use std::process::{Command, Stdio};
use std::time::Duration;

pub fn open_link(address: &str) -> Result<(), String> {
    match Command::new("xdg-open").arg(address).env_remove(crate::graphics::NO_THROTTLE).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status() {
        Ok(s) if s.success() => Ok(()),
        Ok(s) => Err(format!("xdg-open: {s}")),
        Err(e) => Err(format!("xdg-open: {e}")),
    }
}

/// A supply that is no battery and is on, or no battery of the computer's own that runs down.
pub fn on_mains() -> bool {
    let Ok(all) = std::fs::read_dir("/sys/class/power_supply") else { return true };
    let mut battery = false;
    for d in all.flatten() {
        let read = |name| std::fs::read_to_string(d.path().join(name)).unwrap_or_default().trim().to_owned();
        match read("type").as_str() {
            "Mains" | "USB" if read("online") == "1" => return true,
            // (A mouse has one too: `scope` Device.)
            "Battery" if read("scope") != "Device" => battery |= read("status") == "Discharging",
            _ => {}
        }
    }
    !battery
}

pub fn slept() -> Duration {
    let clock = |id| {
        let mut t = libc::timespec { tv_sec: 0, tv_nsec: 0 };
        // SAFETY: fills in `t`.
        unsafe { libc::clock_gettime(id, &mut t) };
        Duration::new(t.tv_sec as u64, t.tv_nsec as u32)
    };
    let up = clock(libc::CLOCK_MONOTONIC);
    clock(libc::CLOCK_BOOTTIME).saturating_sub(up)
}

pub fn watch(s: &TcpStream, dead: Duration, (idle, between): (Duration, Duration)) -> std::io::Result<()> {
    let set = |level, name, v: libc::c_int| {
        // SAFETY: an int for an option that takes one, on a socket that is open.
        match unsafe { libc::setsockopt(s.as_raw_fd(), level, name, (&raw const v).cast(), size_of_val(&v) as libc::socklen_t) } {
            0 => Ok(()),
            _ => Err(std::io::Error::last_os_error()),
        }
    };
    set(libc::SOL_SOCKET, libc::SO_KEEPALIVE, 1)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPIDLE, idle.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_KEEPINTVL, between.as_secs() as _)?;
    set(libc::IPPROTO_TCP, libc::TCP_USER_TIMEOUT, dead.as_millis() as _)
}

/// (Linux does.)
pub fn wake_in(_d: Duration) {}
