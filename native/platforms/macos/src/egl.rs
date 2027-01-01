//! ANGLE: OpenGL ES 3 carried out by Metal. Its two libraries lie in the app
//! (`Contents/Frameworks`), or where `ANGLE_DIR` says, for a build that is not packed.
#![allow(non_snake_case)]

use std::ffi::{CStr, CString, c_char, c_void};
use std::path::PathBuf;
use std::ptr::{null, null_mut};
use std::time::Duration;

pub type P = *mut c_void;

macro_rules! egl { ($($name:ident($($t:ty),*) -> $r:ty;)*) => {
    #[derive(Clone, Copy)]
    struct Calls { $($name: unsafe extern "C" fn($($t),*) -> $r,)* }
    impl Calls {
        /// `lib`: from `dlopen`, and never closed.
        unsafe fn of(lib: P) -> Result<Calls, String> {
            $(
                let name = concat!(stringify!($name), "\0");
                let f = unsafe { libc::dlsym(lib, name.as_ptr().cast()) };
                if f.is_null() {
                    return Err(format!("ANGLE has no {}", stringify!($name)));
                }
                // SAFETY: EGL 1.5's own function of that name.
                let $name = unsafe { std::mem::transmute::<P, unsafe extern "C" fn($($t),*) -> $r>(f) };
            )*
            Ok(Calls { $($name,)* })
        }
    }
} }
egl! {
    eglGetPlatformDisplay(u32, P, *const isize) -> P;
    eglInitialize(P, *mut i32, *mut i32) -> u32;
    eglChooseConfig(P, *const i32, *mut P, i32, *mut i32) -> u32;
    eglBindAPI(u32) -> u32;
    eglCreateContext(P, P, P, *const i32) -> P;
    eglDestroyContext(P, P) -> u32;
    eglCreateWindowSurface(P, P, P, *const i32) -> P;
    eglDestroySurface(P, P) -> u32;
    eglMakeCurrent(P, P, P, P) -> u32;
    eglGetCurrentContext() -> P;
    eglSwapInterval(P, i32) -> u32;
    eglSwapBuffers(P, P) -> u32;
    eglGetError() -> i32;
    eglGetProcAddress(*const c_char) -> *const c_void;
}

pub struct Egl {
    calls: Calls,
    display: P,
    config: P,
}
// SAFETY: EGL's functions may be called from any thread, with handles of any.
unsafe impl Send for Egl {}
unsafe impl Sync for Egl {}

fn folder() -> PathBuf {
    if let Some(d) = std::env::var_os("ANGLE_DIR") {
        return d.into();
    }
    let here = std::env::current_exe().unwrap_or_default();
    here.parent().map(|p| p.join("../Frameworks")).unwrap_or_default()
}

impl Egl {
    pub fn start() -> Result<Egl, String> {
        let file = folder().join("libEGL.dylib");
        let name = CString::new(file.as_os_str().as_encoded_bytes()).map_err(|e| e.to_string())?;
        // SAFETY: a library of our own; the lists end as EGL's do (0x3038, EGL_NONE).
        unsafe {
            let lib = libc::dlopen(name.as_ptr(), libc::RTLD_NOW | libc::RTLD_LOCAL);
            if lib.is_null() {
                return Err(format!("{}: {}", file.display(), CStr::from_ptr(libc::dlerror()).to_string_lossy()));
            }
            let calls = Calls::of(lib)?;
            Egl::on(calls, &[])
        }
    }
    /// Another display on the same card, with a queue of its own to it.
    pub fn another(&self) -> Result<Egl, String> {
        // EGL_PLATFORM_ANGLE_DISPLAY_KEY_ANGLE: only a name.
        // SAFETY: the calls are there as long as the program.
        unsafe { Egl::on(self.calls, &[0x34DC, 2]) }
    }
    /// # Safety
    /// `more`: pairs that EGL knows.
    unsafe fn on(calls: Calls, more: &[isize]) -> Result<Egl, String> {
        unsafe {
            // EGL_PLATFORM_ANGLE_ANGLE; EGL_PLATFORM_ANGLE_TYPE_ANGLE: _METAL_.
            let of = [&[0x3203, 0x3489], more, &[0x3038]].concat();
            let display = (calls.eglGetPlatformDisplay)(0x3202, null_mut(), of.as_ptr());
            let mut egl = Egl { calls, display, config: null_mut() };
            if display.is_null() || (egl.calls.eglInitialize)(display, null_mut(), null_mut()) == 0 {
                return Err(egl.why("ANGLE does not start"));
            }
            (egl.calls.eglBindAPI)(0x30A0); // EGL_OPENGL_ES_API
            // Red, green, blue, alpha of 8 bits; no depth, no stencil; for a window; ES 3.
            let want = [0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3025, 0, 0x3026, 0, 0x3033, 4, 0x3040, 0x40, 0x3038];
            let mut n = 0;
            if (egl.calls.eglChooseConfig)(display, want.as_ptr(), &mut egl.config, 1, &mut n) == 0 || n == 0 {
                return Err(egl.why("no way to draw"));
            }
            Ok(egl)
        }
    }

    pub fn display(&self) -> P {
        self.display
    }
    /// Metal's own name for the card it draws with.
    pub fn metal(&self) -> Option<P> {
        type Ask = unsafe extern "C" fn(P, i32, *mut isize) -> u32;
        let (of_display, of_device) = (self.function(c"eglQueryDisplayAttribEXT"), self.function(c"eglQueryDeviceAttribEXT"));
        if of_display.is_null() || of_device.is_null() {
            return None;
        }
        let (mut device, mut metal) = (0isize, 0isize);
        // SAFETY: EGL's own functions of those names. EGL_DEVICE_EXT; EGL_METAL_DEVICE_ANGLE.
        unsafe {
            let (of_display, of_device): (Ask, Ask) = (std::mem::transmute(of_display), std::mem::transmute(of_device));
            (of_display(self.display, 0x322C, &mut device) != 0 && of_device(device as P, 0x34A6, &mut metal) != 0 && metal != 0).then_some(metal as P)
        }
    }

    fn why(&self, what: &str) -> String {
        format!("{what} (EGL {:#x})", unsafe { (self.calls.eglGetError)() })
    }
    fn done(&self, yes: u32, what: &str) -> Result<(), String> {
        if yes != 0 { Ok(()) } else { Err(self.why(what)) }
    }

    /// `share`: a context, or null.
    pub fn context(&self, share: P) -> Result<P, String> {
        // EGL_CONTEXT_MAJOR_VERSION 3, _MINOR_ 0
        let c = unsafe { (self.calls.eglCreateContext)(self.display, self.config, share, [0x3098, 3, 0x30FB, 0, 0x3038].as_ptr()) };
        if c.is_null() { Err(self.why("an OpenGL ES 3 context")) } else { Ok(c) }
    }
    /// # Safety
    /// `layer` is a CALayer that outlives the surface.
    pub unsafe fn surface(&self, layer: P) -> Result<P, String> {
        let s = unsafe { (self.calls.eglCreateWindowSurface)(self.display, self.config, layer, null()) };
        if s.is_null() { Err(self.why("a window to draw in")) } else { Ok(s) }
    }
    pub fn make_current(&self, ctx: P, surface: P) -> Result<(), String> {
        self.done(unsafe { (self.calls.eglMakeCurrent)(self.display, surface, surface, ctx) }, "making a context current")
    }
    pub fn is_current(&self, ctx: P) -> bool {
        unsafe { (self.calls.eglGetCurrentContext)() == ctx }
    }
    /// For the surface that is current.
    pub fn wait_for_no_screen(&self) -> Result<(), String> {
        self.done(unsafe { (self.calls.eglSwapInterval)(self.display, 0) }, "the swap interval")
    }
    pub fn swap(&self, surface: P) -> Result<(), String> {
        self.done(unsafe { (self.calls.eglSwapBuffers)(self.display, surface) }, "swapping")
    }
    /// They go when nothing has them current any more.
    pub fn free(&self, ctx: P, surface: P) {
        unsafe {
            if self.is_current(ctx) {
                (self.calls.eglMakeCurrent)(self.display, null_mut(), null_mut(), null_mut());
            }
            (self.calls.eglDestroySurface)(self.display, surface);
            (self.calls.eglDestroyContext)(self.display, ctx);
        }
    }
    pub fn function(&self, name: &CStr) -> *const c_void {
        if name == c"glFinish" {
            return finish as *const c_void;
        }
        unsafe { (self.calls.eglGetProcAddress)(name.as_ptr()) }
    }
}

/// `glFinish`, but the others may draw meanwhile. ANGLE keeps the lock that
/// contexts with shared textures have in common for as long as its own waits:
/// the text would wait for the map's picture (measured: ../CLAUDE.md). A
/// question that waits for nothing keeps it for some microseconds.
extern "C" fn finish() {
    use std::sync::OnceLock;
    struct Gl {
        fence: unsafe extern "C" fn(u32, u32) -> P,
        flush: unsafe extern "C" fn(),
        wait: unsafe extern "C" fn(P, u32, u64) -> u32,
        delete: unsafe extern "C" fn(P),
    }
    static GL: OnceLock<Gl> = OnceLock::new();
    let egl = crate::graphics::egl().expect("a context is current");
    // SAFETY: OpenGL ES 3's own functions, by their names.
    let gl = GL.get_or_init(|| unsafe {
        let f = |n: &CStr| egl.function(n);
        Gl { fence: std::mem::transmute::<*const c_void, _>(f(c"glFenceSync")), flush: std::mem::transmute::<*const c_void, _>(f(c"glFlush")), wait: std::mem::transmute::<*const c_void, _>(f(c"glClientWaitSync")), delete: std::mem::transmute::<*const c_void, _>(f(c"glDeleteSync")) }
    });
    unsafe {
        let all = (gl.fence)(0x9117, 0); // GL_SYNC_GPU_COMMANDS_COMPLETE
        (gl.flush)();
        while (gl.wait)(all, 0, 0) == 0x911B { // GL_TIMEOUT_EXPIRED
            crate::wake::sleep(Duration::from_micros(200));
        }
        (gl.delete)(all);
    }
}
