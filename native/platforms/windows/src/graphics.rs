//! OpenGL ES 3 through ANGLE, which draws with Direct3D 11. Why not the
//! driver's own OpenGL (WGL): `../CLAUDE.md`.

use crate::{egl, handed};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::ffi::{CStr, c_void};
use std::num::NonZeroU32;
use std::ptr::null_mut;
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow};
use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, IsIconic, SWP_NOACTIVATE, SWP_NOZORDER, SetWindowPos};
use winit::dpi::Size;
use winit::event_loop::ActiveEventLoop;
use winit::platform::windows::WindowAttributesExtWindows;
use winit::window::{Icon, Window, WindowAttributes};

/// No rules go by a window's name here; it gets the app's picture instead (64 by 64, from public/favicon.svg).
pub fn named(attrs: WindowAttributes, _class: &str, _name: &str) -> WindowAttributes {
    let icon = Icon::from_rgba(include_bytes!("icon-64.rgba").to_vec(), 64, 64).ok();
    attrs.with_window_icon(icon.clone()).with_taskbar_icon(icon)
}

/// What EGL says went wrong last.
fn error(what: &str) -> String {
    // SAFETY: asks for a number.
    format!("{what}: EGL error {:#x}", unsafe { egl::eglGetError() })
}

/// When a screen is unplugged Windows moves the window to another, and winit gives a window that fills its screen
/// the size it had if the new one has another scale (`WM_DPICHANGED`): larger than the screen, over the taskbar.
pub fn fill_again(window: &Window) {
    let Ok(RawWindowHandle::Win32(w)) = window.window_handle().map(|h| h.as_raw()) else { return };
    let w = HWND(w.hwnd.get() as *mut _);
    let mut of = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    let mut has = RECT::default();
    // SAFETY: the window is there as long as `window`, and both structures are ours.
    unsafe {
        if IsIconic(w).as_bool() || !GetMonitorInfoW(MonitorFromWindow(w, MONITOR_DEFAULTTONEAREST), &mut of).as_bool() || GetWindowRect(w, &mut has).is_err() {
            return;
        }
        let to = of.rcMonitor;
        if has != to {
            let _ = SetWindowPos(w, None, to.left, to.top, to.right - to.left, to.bottom - to.top, SWP_NOZORDER | SWP_NOACTIVATE);
        }
    }
}

pub fn first() {}

pub fn held(m: winit::keyboard::ModifiersState) -> winit::keyboard::ModifiersState {
    m
}

#[derive(Clone)]
pub struct Screen {
    display: egl::Display,
    config: egl::Config,
    /// The screen of a thread that draws beside the window's.
    aside: bool,
}
// SAFETY: ANGLE's display and configs may be used from any thread; it locks them itself.
unsafe impl Send for Screen {}

/// The graphics card, or where there is none that will do, Windows's own drawing in software.
fn display() -> Result<egl::Display, String> {
    let mut why = String::new();
    for device in [egl::DEVICE_HARDWARE, egl::DEVICE_WARP] {
        let want = [egl::PLATFORM_ANGLE_TYPE, egl::TYPE_D3D11, egl::PLATFORM_ANGLE_DEVICE_TYPE, device, egl::NONE as isize];
        // SAFETY: a list that ends as it should; no window is part of it yet.
        unsafe {
            let d = egl::eglGetPlatformDisplay(egl::PLATFORM_ANGLE, null_mut(), want.as_ptr());
            if !d.is_null() && egl::eglInitialize(d, null_mut(), null_mut()) != 0 {
                return Ok(d);
            }
        }
        why = error("Direct3D 11");
    }
    Err(why)
}

impl Screen {
    fn find() -> Result<Screen, String> {
        Self::of(display()?)
    }
    fn of(display: egl::Display) -> Result<Screen, String> {
        let want = [egl::RED_SIZE, 8, egl::GREEN_SIZE, 8, egl::BLUE_SIZE, 8, egl::SURFACE_TYPE, egl::WINDOW_BIT, egl::RENDERABLE_TYPE, egl::OPENGL_ES3_BIT, egl::NONE];
        let (mut configs, mut n) = ([null_mut(); 64], 0);
        // SAFETY: room for as many as it says.
        if unsafe { egl::eglChooseConfig(display, want.as_ptr(), configs.as_mut_ptr(), configs.len() as i32, &mut n) } == 0 {
            return Err(error("a way to draw"));
        }
        let of = |c, what| {
            let mut v = 0;
            // SAFETY: fills in `v`.
            unsafe { egl::eglGetConfigAttrib(display, c, what, &mut v) };
            v
        };
        // (Eight bits a colour: a config of ten would come first.)
        let config = configs[..n as usize].iter().copied().filter(|c| of(*c, egl::RED_SIZE) == 8).min_by_key(|c| (of(*c, egl::SAMPLES), of(*c, egl::ALPHA_SIZE)));
        Ok(Screen { display, config: config.ok_or("no way to draw in a window")?, aside: false })
    }

    fn context(&self, share: egl::Context) -> Result<egl::Context, String> {
        let want = [egl::CONTEXT_MAJOR_VERSION, 3, egl::NONE];
        // SAFETY: the display and the config are of the same EGL, `share` is a living context or none.
        let c = unsafe {
            egl::eglBindAPI(egl::OPENGL_ES_API);
            egl::eglCreateContext(self.display, self.config, share, want.as_ptr())
        };
        if c.is_null() { Err(error("an OpenGL ES 3 context")) } else { Ok(c) }
    }

    pub fn window(&self, el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<Window, String> {
        el.create_window(attrs).map_err(|e| e.to_string())
    }

    pub fn attach(&self, window: &Window, share: Option<&WindowGl>) -> Result<WindowGl, String> {
        let RawWindowHandle::Win32(w) = window.window_handle().map_err(|e| e.to_string())?.as_raw() else { return Err("not a window of Windows".into()) };
        let context = self.context(share.map_or(null_mut(), |s| s.context))?;
        // SAFETY: the window lives longer than its surface.
        let surface = |want: &[i32]| unsafe { egl::eglCreateWindowSurface(self.display, self.config, w.hwnd.get() as *mut c_void, want.as_ptr()) };
        // (The other way copies each picture to the desktop, which shows it a beat of the screen later. `MUMECOCKPIT_SWAP=copy`: a check that wants that.)
        let mut made = null_mut();
        if std::env::var_os("MUMECOCKPIT_SWAP").is_none_or(|v| v != "copy") {
            made = surface(&[egl::DIRECT_COMPOSITION, 1, egl::NONE]);
        }
        let surface = if made.is_null() { surface(&[egl::NONE]) } else { made };
        let gl = WindowGl { display: self.display, surface, context };
        if surface.is_null() {
            return Err(error("a window's surface"));
        }
        gl.make_current()?;
        // SAFETY: the surface is current. Not kept to the screen's beat.
        if unsafe { egl::eglSwapInterval(self.display, 0) } == 0 {
            return Err(error("a swap that does not wait"));
        }
        Ok(gl)
    }

    /// With a device of its own, behind the window's (`handed`); where that cannot be had, with the window's: whose work comes first is drawn first.
    pub fn aside(&self, with: &WindowGl) -> Result<Aside, String> {
        let two = handed::beside(self.display, |d| Screen::of(d).ok()?.context(null_mut()).ok());
        let (screen, share) = match two {
            Some(two) => (Screen::of(two.display)?, two.root),
            None => (self.clone(), with.context),
        };
        Ok(Aside(screen.context(share)?, Screen { aside: true, ..screen }))
    }

    pub fn function(&self, name: &CStr) -> *const c_void {
        if self.aside && name == c"glFinish" {
            return finish as *const c_void;
        }
        // SAFETY: a name that ends as it should.
        unsafe { egl::eglGetProcAddress(name.as_ptr()) }
    }
}

pub fn start(el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<(Window, Screen), String> {
    let screen = Screen::find()?;
    // (A size in real pixels is a check's own.)
    let ours = matches!(attrs.inner_size, Some(Size::Logical(_)));
    let window = screen.window(el, attrs)?;
    if ours {
        keep_in_sight(&window);
    }
    Ok((window, screen))
}
/// Windows gives a new window a place a little further down each time, and any size it asks for: the row one writes in
/// was under the taskbar on a screen of 1080 rows, and with everything at 150 % the window was larger than the screen.
fn keep_in_sight(window: &Window) {
    let Ok(RawWindowHandle::Win32(w)) = window.window_handle().map(|h| h.as_raw()) else { return };
    let w = HWND(w.hwnd.get() as *mut _);
    let mut of = MONITORINFO { cbSize: size_of::<MONITORINFO>() as u32, ..Default::default() };
    let mut has = RECT::default();
    // SAFETY: the window is there as long as `window`, and both structures are ours.
    unsafe {
        if !GetMonitorInfoW(MonitorFromWindow(w, MONITOR_DEFAULTTONEAREST), &mut of).as_bool() || GetWindowRect(w, &mut has).is_err() {
            return;
        }
        let to = within(has, of.rcWork);
        if to != has {
            let _ = SetWindowPos(w, None, to.left, to.top, to.right - to.left, to.bottom - to.top, SWP_NOZORDER | SWP_NOACTIVATE);
        }
    }
}
/// The nearest place in `room` for what is at `has`, and no larger than it.
fn within(has: RECT, room: RECT) -> RECT {
    let along = |from: i32, to: i32, low: i32, high: i32| {
        let long = (to - from).min(high - low);
        let at = from.clamp(low, high - long);
        (at, at + long)
    };
    let ((left, right), (top, bottom)) = (along(has.left, has.right, room.left, room.right), along(has.top, has.bottom, room.top, room.bottom));
    RECT { left, top, right, bottom }
}
#[cfg(test)]
#[test]
fn a_new_window_is_where_all_of_it_is_seen() {
    let r = |left, top, right, bottom| RECT { left, top, right, bottom };
    let room = r(0, 0, 1920, 1032);
    assert_eq!(within(r(100, 100, 1396, 939), room), r(100, 100, 1396, 939));
    assert_eq!(within(r(234, 235, 1530, 1074), room), r(234, 193, 1530, 1032));
    assert_eq!(within(r(78, 78, 2022, 1336), room), r(0, 0, 1920, 1032));
    // A screen to the left of the first.
    assert_eq!(within(r(-900, 700, 396, 1539), r(-1920, 0, 0, 1040)), r(-1296, 201, 0, 1040));
}

/// `glFinish` for a thread beside the window's. ANGLE's own holds its one lock
/// while the card works, and the text would wait at its next call for as long as a map takes to
/// draw. A fence is asked for now and then instead, and nothing is held between.
extern "system" fn finish() {
    const COMPLETE: u32 = 0x9117;
    const TIMEOUT: u32 = 0x911B;
    const FLUSH: u32 = 1;
    const AGAIN: Duration = Duration::from_millis(5);
    /// (Windows itself takes a card for lost after two seconds.)
    const GIVEN_UP: Duration = Duration::from_secs(5);
    struct Gl {
        fence: extern "system" fn(u32, u32) -> *const c_void,
        wait: extern "system" fn(*const c_void, u32, u64) -> u32,
        delete: extern "system" fn(*const c_void),
        finish: extern "system" fn(),
        flush: extern "system" fn(),
    }
    static GL: OnceLock<Gl> = OnceLock::new();
    let gl = GL.get_or_init(|| {
        // SAFETY: OpenGL ES 3 has all five, with these arguments.
        unsafe {
            let f = |n: &CStr| egl::eglGetProcAddress(n.as_ptr());
            Gl {
                fence: std::mem::transmute::<*const c_void, extern "system" fn(u32, u32) -> *const c_void>(f(c"glFenceSync")),
                wait: std::mem::transmute::<*const c_void, extern "system" fn(*const c_void, u32, u64) -> u32>(f(c"glClientWaitSync")),
                delete: std::mem::transmute::<*const c_void, extern "system" fn(*const c_void)>(f(c"glDeleteSync")),
                finish: std::mem::transmute::<*const c_void, extern "system" fn()>(f(c"glFinish")),
                flush: std::mem::transmute::<*const c_void, extern "system" fn()>(f(c"glFlush")),
            }
        }
    });
    let fence = (gl.fence)(COMPLETE, 0);
    if fence.is_null() {
        return (gl.finish)();
    }
    // (Pushed on by hand, and again now and then: on a device of the map's and the weather's own there is no window whose swaps do it, and a
    // thread stood here for good.)
    (gl.flush)();
    let (begun, mut pushed) = (Instant::now(), Instant::now());
    let mut flush = FLUSH;
    while (gl.wait)(fence, flush, 0) == TIMEOUT {
        if begun.elapsed() > GIVEN_UP {
            eprintln!("the card never said that a picture was done");
            break;
        }
        std::thread::sleep(Duration::from_micros(200));
        flush = if pushed.elapsed() > AGAIN {
            pushed = Instant::now();
            FLUSH
        } else {
            0
        };
    }
    if begun.elapsed() > Duration::from_millis(500) {
        eprintln!("a picture was done after {} ms", begun.elapsed().as_millis());
    }
    (gl.delete)(fence);
}

/// A window's context with its surface.
pub struct WindowGl {
    display: egl::Display,
    surface: egl::Surface,
    context: egl::Context,
}

impl WindowGl {
    pub fn is_current(&self) -> bool {
        // SAFETY: asks what this thread has.
        unsafe { egl::eglGetCurrentContext() == self.context && egl::eglGetCurrentSurface(egl::DRAW) == self.surface }
    }
    pub fn make_current(&self) -> Result<(), String> {
        // SAFETY: both are this window's and live.
        if unsafe { egl::eglMakeCurrent(self.display, self.surface, self.surface, self.context) } == 0 { Err(error("a window's context")) } else { Ok(()) }
    }
    /// ANGLE sees the window's size by itself, but only at a swap: the first picture of
    /// a new size would be drawn in the old one. This lets it look now.
    pub fn resize(&self, _: NonZeroU32, _: NonZeroU32) {
        if self.is_current() || self.make_current().is_ok() {
            // SAFETY: the window's context is current.
            unsafe { egl::eglWaitNative(egl::CORE_NATIVE_ENGINE) };
        }
    }
    pub fn swap(&self) -> Result<(), String> {
        // SAFETY: the surface lives.
        if unsafe { egl::eglSwapBuffers(self.display, self.surface) } == 0 { Err(error("a swap")) } else { Ok(()) }
    }
    /// (Nothing waits for a buffer here: ANGLE draws in one of its own and copies it at the swap.)
    pub fn next_buffer(&self) {}
}

impl Drop for WindowGl {
    fn drop(&mut self) {
        // SAFETY: they are ours, and let go of before they go.
        unsafe {
            if egl::eglGetCurrentContext() == self.context {
                egl::eglMakeCurrent(self.display, null_mut(), null_mut(), null_mut());
            }
            if !self.surface.is_null() {
                egl::eglDestroySurface(self.display, self.surface);
            }
            egl::eglDestroyContext(self.display, self.context);
        }
    }
}

/// A context without a window, until its thread has it.
pub struct Aside(egl::Context, Screen);
// SAFETY: a context may go to another thread while it is current on none.
unsafe impl Send for Aside {}

impl Aside {
    pub fn begin(self) -> Result<Screen, String> {
        // SAFETY: the context is current nowhere else. It stays for as long as the program runs.
        if unsafe { egl::eglMakeCurrent(self.1.display, null_mut(), null_mut(), self.0) } == 0 { Err(error("a context without a window")) } else { Ok(self.1) }
    }
}
