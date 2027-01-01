//! ANGLE's EGL, as little of it as is needed.
#![allow(non_snake_case)]

use objc2::{msg_send, runtime::AnyObject};
use raw_window_handle::{HasWindowHandle, RawWindowHandle};
use std::ffi::{CStr, c_char, c_void};
use std::ptr::{null, null_mut};
use winit::window::Window;

type P = *mut c_void;
macro_rules! egl { ($($name:ident($($t:ty),*) -> $r:ty;)*) => {
    pub struct Egl { _lib: libloading::Library, pub display: P, config: P, $($name: unsafe extern "C" fn($($t),*) -> $r,)* }
    impl Egl {
        unsafe fn load(lib: libloading::Library) -> Egl {
            $(let $name = *unsafe { lib.get(concat!(stringify!($name), "\0").as_bytes()) }.expect(stringify!($name));)*
            Egl { _lib: lib, display: null_mut(), config: null_mut(), $($name,)* }
        }
    }
} }
egl! {
    eglGetPlatformDisplay(u32, P, *const isize) -> P;
    eglInitialize(P, *mut i32, *mut i32) -> u32;
    eglChooseConfig(P, *const i32, *mut P, i32, *mut i32) -> u32;
    eglBindAPI(u32) -> u32;
    eglCreateContext(P, P, P, *const i32) -> P;
    eglCreateWindowSurface(P, P, P, *const i32) -> P;
    eglMakeCurrent(P, P, P, P) -> u32;
    eglSwapInterval(P, i32) -> u32;
    eglSwapBuffers(P, P) -> u32;
    eglGetError() -> i32;
    eglQueryString(P, i32) -> *const c_char;
    eglGetProcAddress(*const c_char) -> *const c_void;
}
// SAFETY: EGL's functions may be called from any thread.
unsafe impl Send for Egl {}
unsafe impl Sync for Egl {}

/// A context, with a window's surface or without.
#[derive(Clone, Copy)]
pub struct Ctx { ctx: P, surface: P }
unsafe impl Send for Ctx {}

impl Egl {
    pub fn start() -> Egl {
        let dir = std::env::var("ANGLE_DIR").expect("ANGLE_DIR");
        unsafe {
            let mut e = Egl::load(libloading::Library::new(format!("{dir}/libEGL.dylib")).expect("libEGL"));
            // EGL_PLATFORM_ANGLE_ANGLE; its type: Metal.
            e.display = (e.eglGetPlatformDisplay)(0x3202, null_mut(), [0x3203, 0x3489, 0x3038].as_ptr());
            let (mut a, mut b) = (0, 0);
            assert!((e.eglInitialize)(e.display, &mut a, &mut b) != 0, "initialize {:x}", (e.eglGetError)());
            println!("EGL {a}.{b}: {}", CStr::from_ptr((e.eglQueryString)(e.display, 0x3055)).to_string_lossy());
            assert!((e.eglBindAPI)(0x30A0) != 0);
            // 8 bits of each colour, no depth, for windows, ES 3.
            let want = [0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3025, 0, 0x3026, 0, 0x3033, 4, 0x3040, 0x40, 0x3038];
            let mut n = 0;
            assert!((e.eglChooseConfig)(e.display, want.as_ptr(), &mut e.config, 1, &mut n) != 0 && n == 1, "no config");
            e
        }
    }
    fn context(&self, share: Option<Ctx>) -> P {
        let c = unsafe { (self.eglCreateContext)(self.display, self.config, share.map_or(null_mut(), |s| s.ctx), [0x3098, 3, 0x30FB, 0, 0x3038].as_ptr()) };
        assert!(!c.is_null(), "context {:x}", unsafe { (self.eglGetError)() });
        c
    }
    pub fn aside(&self, share: Option<Ctx>) -> Ctx {
        Ctx { ctx: self.context(share), surface: null_mut() }
    }
    pub fn window(&self, w: &Window) -> Ctx {
        let RawWindowHandle::AppKit(h) = w.window_handle().unwrap().as_raw() else { panic!("not AppKit") };
        unsafe {
            let view: *mut AnyObject = h.ns_view.as_ptr().cast();
            let () = msg_send![view, setWantsLayer: true];
            let layer: *mut AnyObject = msg_send![view, layer];
            let () = msg_send![layer, setContentsScale: w.scale_factor()];
            let surface = (self.eglCreateWindowSurface)(self.display, self.config, layer.cast(), null());
            assert!(!surface.is_null(), "surface {:x}", (self.eglGetError)());
            Ctx { ctx: self.context(None), surface }
        }
    }
    pub fn current(&self, c: Ctx) {
        assert!(unsafe { (self.eglMakeCurrent)(self.display, c.surface, c.surface, c.ctx) } != 0, "current {:x}", unsafe { (self.eglGetError)() });
    }
    pub fn interval(&self, n: i32) {
        assert!(unsafe { (self.eglSwapInterval)(self.display, n) } != 0);
    }
    pub fn swap(&self, c: Ctx) {
        assert!(unsafe { (self.eglSwapBuffers)(self.display, c.surface) } != 0, "swap {:x}", unsafe { (self.eglGetError)() });
    }
    pub fn gl(&self) -> glow::Context {
        unsafe { glow::Context::from_loader_function_cstr(|n| (self.eglGetProcAddress)(n.as_ptr())) }
    }
}
