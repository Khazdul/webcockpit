//! The ways the program is ended, and started again.

use std::cell::RefCell;
use std::process::Command;
use std::time::Duration;
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcess, PROCESS_SYNCHRONIZE, TerminateProcess, WaitForSingleObject};
use windows::Win32::UI::WindowsAndMessaging::{CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, MSG, RegisterClassW, WINDOW_EX_STYLE, WM_CLOSE, WM_ENDSESSION, WM_QUERYENDSESSION, WNDCLASSW, WS_OVERLAPPED};
use windows::core::w;

pub fn exit_now(code: i32) -> ! {
    // SAFETY: ends this process; no library's farewell runs.
    let _ = unsafe { TerminateProcess(GetCurrentProcess(), code as u32) };
    std::process::abort()
}

type Then = Box<dyn FnOnce()>;
thread_local!(static THEN: RefCell<Option<Then>> = const { RefCell::new(None) });

/// Windows ends the program when this has answered, so it answers when the program is done, or nearly.
extern "system" fn hear(window: HWND, what: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    match what {
        WM_QUERYENDSESSION => LRESULT(1),
        // (`w` is 0 when the player took it back.)
        WM_ENDSESSION if w.0 != 0 => {
            asked();
            std::thread::sleep(Duration::from_secs(5));
            LRESULT(0)
        }
        // `taskkill` without force.
        WM_CLOSE => {
            asked();
            LRESULT(0)
        }
        // SAFETY: what came is passed on as it is.
        _ => unsafe { DefWindowProcW(window, what, w, l) },
    }
}
fn asked() {
    match THEN.take() {
        Some(then) => then(),
        None => exit_now(1),
    }
}

/// A window that is never shown hears that the player logs out or the computer is turned off:
/// winit does not say so of its own, and one that only takes messages is not told.
pub fn asked_to_end(then: impl FnOnce() + Send + 'static) {
    let listen = move || {
        THEN.set(Some(Box::new(then)));
        // SAFETY: a class and a window of our own, on this thread for as long as the program runs.
        unsafe {
            let Ok(module) = GetModuleHandleW(None) else { return };
            let name = w!("mumecockpit-ending");
            let class = WNDCLASSW { lpfnWndProc: Some(hear), hInstance: module.into(), lpszClassName: name, ..Default::default() };
            if RegisterClassW(&class) == 0 {
                return;
            }
            let Ok(_window) = CreateWindowExW(WINDOW_EX_STYLE(0), name, w!("MUME Cockpit"), WS_OVERLAPPED, 0, 0, 0, 0, None, None, Some(module.into()), None) else { return };
            let mut m = MSG::default();
            while GetMessageW(&mut m, None, 0, 0).0 > 0 {
                DispatchMessageW(&m);
            }
        }
    };
    let _ = std::thread::Builder::new().name("ending".into()).spawn(listen);
}

/// Whose end the next program waits for before it asks for the folder.
const AFTER: &str = "MUMECOCKPIT_AFTER";

/// No program takes another's place here: the next one is begun, and waits for this one's end (`arrived`).
pub fn instead(mut next: Command) -> std::io::Error {
    match next.env(AFTER, std::process::id().to_string()).spawn() {
        Ok(_) => exit_now(0),
        Err(e) => e,
    }
}

/// At the start, before anything of the folder is read: waits for the program
/// whose place this one takes. The system may let go of its lock a moment after it is gone.
pub(crate) fn arrived() {
    let Some(before) = std::env::var(AFTER).ok().and_then(|p| p.parse().ok()) else { return };
    // SAFETY: the program has one thread yet. The handle is ours, and closed.
    unsafe {
        std::env::remove_var(AFTER);
        if let Ok(p) = OpenProcess(PROCESS_SYNCHRONIZE, false, before) {
            WaitForSingleObject(p, 10_000);
            let _ = CloseHandle(p);
        }
    }
    std::thread::sleep(Duration::from_millis(20));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::mpsc::channel;
    use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, PostMessageW};

    #[test]
    fn it_hears_that_it_is_to_end() {
        let (tx, rx) = channel();
        asked_to_end(move || tx.send(()).unwrap());
        let window = (0..100).find_map(|_| {
            std::thread::sleep(Duration::from_millis(20));
            // SAFETY: looks for our own window.
            unsafe { FindWindowW(w!("mumecockpit-ending"), None) }.ok()
        });
        // SAFETY: as `taskkill` does.
        unsafe { PostMessageW(window, WM_CLOSE, WPARAM(0), LPARAM(0)) }.unwrap();
        rx.recv_timeout(Duration::from_secs(5)).unwrap();
    }
}
