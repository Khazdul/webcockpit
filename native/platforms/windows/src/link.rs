//! Links out: an address to the browser, and what watches the game's connection.

use std::io;
use std::net::TcpStream;
use std::os::windows::io::AsRawSocket;
use std::time::Duration;
use windows::Win32::Networking::WinSock::{IPPROTO_TCP, SO_KEEPALIVE, SOCKET, SOL_SOCKET, TCP_KEEPCNT, TCP_KEEPIDLE, TCP_KEEPINTVL, TCP_MAXRTMS, setsockopt};
use windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoInitializeEx, CoUninitialize};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::System::WindowsProgramming::{QueryInterruptTimePrecise, QueryUnbiasedInterruptTimePrecise};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::{HSTRING, w};

/// (Windows opens programs and files by the same call: only an address of the web goes to it.)
pub fn open_link(address: &str) -> Result<(), String> {
    if !["https://", "http://"].iter().any(|p| address.get(..p.len()).is_some_and(|a| a.eq_ignore_ascii_case(p))) {
        return Err("not an address of the web".into());
    }
    // SAFETY: COM is this thread's for the call, and the address ends as it should.
    let done = unsafe {
        let com = CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok();
        let done = ShellExecuteW(None, w!("open"), &HSTRING::from(address), None, None, SW_SHOWNORMAL);
        if com {
            CoUninitialize();
        }
        done
    };
    // (Over 32 is well.)
    if done.0 as usize > 32 { Ok(()) } else { Err(format!("ShellExecute: {}", done.0 as usize)) }
}

/// (0: the computer runs on its battery; 255: Windows does not know.)
pub fn on_mains() -> bool {
    let mut now = SYSTEM_POWER_STATUS::default();
    // SAFETY: fills in `now`.
    unsafe { GetSystemPowerStatus(&mut now) }.is_err() || now.ACLineStatus != 0
}

pub fn slept() -> Duration {
    // SAFETY: two clocks, in 100 ns.
    let (awake, all) = unsafe { (QueryUnbiasedInterruptTimePrecise(), QueryInterruptTimePrecise()) };
    Duration::from_nanos(all.saturating_sub(awake) * 100)
}

/// (Two limits: what was sent and not acknowledged has `dead`, and so has a link where nothing is sent.)
pub fn watch(s: &TcpStream, dead: Duration, (idle, between): (Duration, Duration)) -> io::Result<()> {
    let set = |level: i32, name: i32, v: u128| {
        // SAFETY: a number of 32 bits for an option that takes one, on a socket that is open.
        match unsafe { setsockopt(SOCKET(s.as_raw_socket() as usize), level, name, Some(&(v as u32).to_ne_bytes())) } {
            0 => Ok(()),
            _ => Err(io::Error::last_os_error()),
        }
    };
    set(SOL_SOCKET, SO_KEEPALIVE, 1)?;
    set(IPPROTO_TCP.0, TCP_KEEPIDLE, idle.as_secs().into())?;
    set(IPPROTO_TCP.0, TCP_KEEPINTVL, between.as_secs().into())?;
    set(IPPROTO_TCP.0, TCP_KEEPCNT, (dead.saturating_sub(idle).as_millis() / between.as_millis().max(1)).max(1))?;
    set(IPPROTO_TCP.0, TCP_MAXRTMS, dead.as_millis())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_link_takes_its_limits() {
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let s = TcpStream::connect(l.local_addr().unwrap()).unwrap();
        watch(&s, Duration::from_secs(20), (Duration::from_secs(10), Duration::from_secs(5))).unwrap();
    }

    #[test]
    fn time_asleep_does_not_grow_awake() {
        let before = slept();
        std::thread::sleep(Duration::from_millis(50));
        assert!(slept().saturating_sub(before) < Duration::from_millis(10));
    }

    #[test]
    fn only_the_web_is_opened() {
        assert!(open_link("C:\\Windows\\notepad.exe").is_err());
        assert!(open_link("file:///C:/").is_err());
    }
}

/// (Asked for by `beat`, for all of the program.)
pub fn wake_in(_d: Duration) {}
