//! OpenGL ES 3 through ANGLE, which draws with Direct3D 11. Why not the
//! driver's own OpenGL (WGL): `../CLAUDE.md`.

use crate::egl;
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::ffi::{CStr, c_void};
use std::num::NonZeroU32;
use std::ptr::{null, null_mut};
use std::sync::OnceLock;
use std::time::Duration;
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
        let display = display()?;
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
        let surface = unsafe { egl::eglCreateWindowSurface(self.display, self.config, w.hwnd.get() as *mut c_void, [egl::NONE].as_ptr()) };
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

    /// (Direct3D 11 has no order between the contexts of one program: whose work comes first is drawn first.)
    pub fn aside(&self, with: &WindowGl) -> Result<Aside, String> {
        Ok(Aside(self.context(with.context)?, Screen { aside: true, ..self.clone() }))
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
    Ok((screen.window(el, attrs)?, screen))
}

/// `glFinish` for a thread beside the window's. ANGLE's own holds its one lock
/// while the card works, and the text would wait at its next call for as long as a map takes to
/// draw. A fence is asked for now and then instead, and nothing is held between.
extern "system" fn finish() {
    const COMPLETE: u32 = 0x9117;
    const TIMEOUT: u32 = 0x911B;
    const FLUSH: u32 = 1;
    struct Gl {
        fence: extern "system" fn(u32, u32) -> *const c_void,
        wait: extern "system" fn(*const c_void, u32, u64) -> u32,
        delete: extern "system" fn(*const c_void),
        finish: extern "system" fn(),
    }
    static GL: OnceLock<Gl> = OnceLock::new();
    let gl = GL.get_or_init(|| {
        // SAFETY: OpenGL ES 3 has all four, with these arguments.
        unsafe {
            let f = |n: &CStr| egl::eglGetProcAddress(n.as_ptr());
            Gl {
                fence: std::mem::transmute::<*const c_void, extern "system" fn(u32, u32) -> *const c_void>(f(c"glFenceSync")),
                wait: std::mem::transmute::<*const c_void, extern "system" fn(*const c_void, u32, u64) -> u32>(f(c"glClientWaitSync")),
                delete: std::mem::transmute::<*const c_void, extern "system" fn(*const c_void)>(f(c"glDeleteSync")),
                finish: std::mem::transmute::<*const c_void, extern "system" fn()>(f(c"glFinish")),
            }
        }
    });
    let fence = (gl.fence)(COMPLETE, 0);
    if fence == null() {
        return (gl.finish)();
    }
    let mut flush = FLUSH;
    loop {
        match (gl.wait)(fence, flush, 0) {
            TIMEOUT => std::thread::sleep(Duration::from_micros(200)),
            _ => break, // (done, or the card is gone)
        }
        flush = 0;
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
