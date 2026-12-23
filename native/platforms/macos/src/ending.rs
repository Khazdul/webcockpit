//! The ways the program is ended, and started again.
//!
//! The system asks in three ways: a signal; Quit in the app's menu (Cmd+Q),
//! which is the player's own and closes the client's window as its button does
//! (the app may have a question); and an Apple event, from the Dock (the same)
//! or, with a reason, from a logout.

use objc2::ffi::class_addMethod;
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
use objc2::{class, msg_send, msg_send_id, sel};
use objc2_app_kit::{NSApplication, NSWindow};
use objc2_foundation::{MainThreadMarker, NSObject};
use std::cell::RefCell;
use std::process::Command;
use std::sync::atomic::{AtomicI32, Ordering};

static PIPE: AtomicI32 = AtomicI32::new(-1);
thread_local!(static CLIENT: RefCell<Option<Retained<NSWindow>>> = const { RefCell::new(None) });

pub fn exit_now(code: i32) -> ! {
    // SAFETY: ends the process; no handler of a library's runs on what is gone.
    unsafe { libc::_exit(code) }
}

/// Only what a signal handler may call.
fn tell() {
    // SAFETY: a byte into our own pipe, or into none.
    unsafe { libc::write(PIPE.load(Ordering::Relaxed), [1u8].as_ptr().cast(), 1) };
}
extern "C" fn asked(signal: libc::c_int) {
    // SAFETY: as above. A second one ends the app at once.
    unsafe { libc::signal(signal, libc::SIG_DFL) };
    tell();
}

pub fn asked_to_end(then: impl FnOnce() + Send + 'static) {
    let mut ends = [0; 2];
    // SAFETY: a pipe of our own, for as long as the app runs; the handlers are reset by an exec.
    unsafe {
        if libc::pipe(ends.as_mut_ptr()) != 0 {
            return;
        }
        for e in ends {
            libc::fcntl(e, libc::F_SETFD, libc::FD_CLOEXEC);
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

/// As a press on the client's own button.
fn close_client() {
    let window = CLIENT.with_borrow(Clone::clone);
    match window {
        // SAFETY: AppKit's own call, on its thread.
        Some(w) => unsafe { w.performClose(None) },
        None => tell(),
    }
}
/// `applicationShouldTerminate:`. Never by AppKit's way, which ends the
/// program without a word to the app: 0 is "not now".
extern "C" fn should_end(_: &AnyObject, _: Sel, _: *mut AnyObject) -> usize {
    close_client();
    0
}
/// The Apple event `quit`.
extern "C" fn quit_event(_: &AnyObject, _: Sel, event: *mut AnyObject, _: *mut AnyObject) {
    // SAFETY: an NSAppleEventDescriptor, for as long as this runs. `why?` is there when the player logs out.
    let why: *mut AnyObject = unsafe { msg_send![event, attributeDescriptorForKeyword: u32::from_be_bytes(*b"why?")] };
    if why.is_null() { close_client() } else { tell() }
}

/// From now on the client has a window, and AppKit is up: its ways of quitting go by the app.
pub(crate) fn client(window: Retained<NSWindow>) {
    let mtm = MainThreadMarker::new().expect("a window is made on the main thread");
    CLIENT.set(Some(window));
    let app = NSApplication::sharedApplication(mtm);
    // SAFETY: winit's delegate has neither method (0.30: only DidFinishLaunching and WillTerminate); the functions fit their types.
    unsafe {
        let Some(delegate) = app.delegate() else { return };
        let delegate: Retained<NSObject> = Retained::cast(delegate);
        let class = objc2::ffi::object_getClass(Retained::as_ptr(&delegate).cast()) as *mut _;
        let end: extern "C" fn(&AnyObject, Sel, *mut AnyObject) -> usize = should_end;
        let quit: extern "C" fn(&AnyObject, Sel, *mut AnyObject, *mut AnyObject) = quit_event;
        let on_quit = sel!(cockpitQuit:reply:);
        class_addMethod(class, sel!(applicationShouldTerminate:).as_ptr(), Some(std::mem::transmute::<_, Imp>(end)), c"Q@:@".as_ptr());
        class_addMethod(class, on_quit.as_ptr(), Some(std::mem::transmute::<_, Imp>(quit)), c"v@:@@".as_ptr());
        // (What a delegate can do is looked up when it is set.)
        app.setDelegate(None);
        let _: () = msg_send![&app, setDelegate: &*delegate];
        let manager: &AnyClass = class!(NSAppleEventManager);
        let manager: Retained<NSObject> = msg_send_id![manager, sharedAppleEventManager];
        let (class, id) = (u32::from_be_bytes(*b"aevt"), u32::from_be_bytes(*b"quit"));
        let _: () = msg_send![&manager, setEventHandler: &*delegate, andSelector: on_quit, forEventClass: class, andEventID: id];
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_signal_is_told_of_once() {
        let (tx, rx) = std::sync::mpsc::channel();
        super::asked_to_end(move || tx.send(()).unwrap());
        // SAFETY: to this process, which has a handler now.
        unsafe { libc::kill(libc::getpid(), libc::SIGHUP) };
        rx.recv_timeout(std::time::Duration::from_secs(5)).unwrap();
    }
}
