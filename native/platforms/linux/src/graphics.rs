//! OpenGL ES 3 through EGL, and the windows' names.

use glutin::{
    config::{Config, ConfigTemplateBuilder, GlConfig},
    context::{ContextApi, ContextAttributesBuilder, NotCurrentContext, NotCurrentGlContext, PossiblyCurrentContext, PossiblyCurrentGlContext, Priority, Version},
    display::{GetGlDisplay, GlDisplay},
    surface::{GlSurface, Surface, SwapInterval, WindowSurface},
};
use glutin_winit::{ApiPreference, DisplayBuilder, GlWindow};
use raw_window_handle::HasWindowHandle;
use std::ffi::{CStr, c_void};
use std::num::NonZeroU32;
use winit::event_loop::ActiveEventLoop;
use winit::keyboard::ModifiersState;
use winit::platform::wayland::WindowAttributesExtWayland;
use winit::window::{Window, WindowAttributes};

/// The compositor sees to it.
pub fn fill_again(_window: &Window) {}
/// (The window's context shares its textures with those beside it: they need no other way to it.)
pub fn room(_tex: u32, _w: i32, _h: i32) -> bool {
    false
}
pub fn seen(tex: u32, _make: impl FnOnce() -> u32, _drop: impl Fn(u32)) -> Option<u32> {
    Some(tex)
}
/// (A redraw comes in time with the screen.)
pub fn beat() -> Option<Box<dyn FnMut(bool) + Send>> {
    None
}
/// (The compositor asks for no picture of a window that nobody sees.)
pub fn covered(_window: &Window) -> bool {
    false
}

/// (On X11 the same names are the window's class.)
pub fn named(attrs: WindowAttributes, class: &str, name: &str) -> WindowAttributes {
    attrs.with_name(class, name)
}

pub fn held(m: ModifiersState) -> ModifiersState {
    m
}

/// Mesa's own options are read from the environment by name.
pub const NO_THROTTLE: &str = "disable_throttling";

/// With each swap Mesa waits until the card is done with the picture before it. Text that came just after a picture
/// of the weather stood 2 to 4 ms in that wait. What is under way is bounded without it: `MIN_GAP`, the window's
/// three buffers, and the weather that waits for the screen. (Intel's drivers have the option; others take no notice.)
pub fn first() {
    if std::env::var_os(NO_THROTTLE).is_none() {
        // SAFETY: called before there is another thread.
        unsafe { std::env::set_var(NO_THROTTLE, "true") };
    }
}

#[derive(Clone)]
pub struct Screen(Config);

pub fn start(el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<(Window, Screen), String> {
    // glibc keeps what each thread has freed in a heap of the thread's own. With the map in 3D that grew to
    // 1.1 GB in five minutes of changing styles, of which 0.6 was nobody's; with two heaps it stays at 0.5.
    #[cfg(target_env = "gnu")]
    // SAFETY: a number for an option that takes one.
    unsafe {
        libc::mallopt(libc::M_ARENA_MAX, 2);
    }
    // (EGL on X11 too: the map's thread draws without a surface.)
    let (window, config) = DisplayBuilder::new()
        .with_preference(ApiPreference::PreferEgl)
        .with_window_attributes(Some(attrs))
        .build(el, ConfigTemplateBuilder::new(), |c| c.min_by_key(|c| (c.num_samples(), c.alpha_size())).expect("a GL config"))
        .map_err(|e| e.to_string())?;
    // (X11 without EGL gives GLX, and there the map and the weather cannot draw.)
    #[allow(irrefutable_let_patterns)]
    let Config::Egl(_) = config else { return Err("there is no EGL".into()) };
    Ok((window.ok_or("no window")?, Screen(config)))
}

/// A window's context with its surface.
pub struct WindowGl {
    surface: Surface<WindowSurface>,
    ctx: PossiblyCurrentContext,
}

fn gles() -> ContextAttributesBuilder {
    ContextAttributesBuilder::new().with_context_api(ContextApi::Gles(Some(Version::new(3, 0))))
}

impl Screen {
    pub fn window(&self, el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<Window, String> {
        glutin_winit::finalize_window(el, attrs, &self.0).map_err(|e| e.to_string())
    }

    pub fn attach(&self, window: &Window, share: Option<&WindowGl>) -> Result<WindowGl, String> {
        let display = self.0.display();
        let raw = window.window_handle().map_err(|e| e.to_string())?.as_raw();
        let mut want = gles();
        if let Some(s) = share {
            want = want.with_sharing(&s.ctx);
        }
        let want = want.build(Some(raw));
        // SAFETY: the window's handle is good while the window lives, which is longer than its surface.
        let ctx = unsafe { display.create_context(&self.0, &want) }.map_err(|e| format!("an OpenGL ES 3 context: {e}"))?;
        let size = window.build_surface_attributes(Default::default()).map_err(|e| e.to_string())?;
        // SAFETY: as above.
        let surface = unsafe { display.create_window_surface(&self.0, &size) }.map_err(|e| e.to_string())?;
        let ctx = ctx.make_current(&surface).map_err(|e| e.to_string())?;
        surface.set_swap_interval(&ctx, SwapInterval::DontWait).map_err(|e| e.to_string())?;
        Ok(WindowGl { surface, ctx })
    }

    /// (The text goes first where the graphics card can choose.)
    pub fn aside(&self, with: &WindowGl) -> Result<Aside, String> {
        let want = |p| gles().with_sharing(&with.ctx).with_priority(p).build(None);
        let display = self.0.display();
        // SAFETY: no window is part of it.
        let ctx = unsafe { display.create_context(&self.0, &want(Priority::Low)).or_else(|_| display.create_context(&self.0, &want(Priority::Medium))) };
        Ok(Aside(ctx.map_err(|e| e.to_string())?, self.clone()))
    }

    pub fn function(&self, name: &CStr) -> *const c_void {
        self.0.display().get_proc_address(name)
    }
}

impl WindowGl {
    pub fn is_current(&self) -> bool {
        self.surface.is_current(&self.ctx)
    }
    pub fn make_current(&self) -> Result<(), String> {
        self.ctx.make_current(&self.surface).map_err(|e| e.to_string())
    }
    pub fn resize(&self, w: NonZeroU32, h: NonZeroU32) {
        self.surface.resize(&self.ctx, w, h);
    }
    pub fn swap(&self) -> Result<(), String> {
        self.surface.swap_buffers(&self.ctx).map_err(|e| e.to_string())
    }
    /// Asking for its age makes Mesa choose the next picture's buffer now, while the screen holds
    /// the last two: so the window goes round three, and none is given back for want of use. Left
    /// to the next drawing, the choice took 5 ms when that was game text and a new buffer was due.
    pub fn next_buffer(&self) {
        self.surface.buffer_age();
    }
}

/// A context without a window, until its thread has it.
pub struct Aside(NotCurrentContext, Screen);

impl Aside {
    pub fn begin(self) -> Result<Screen, String> {
        #[allow(irrefutable_let_patterns)]
        let NotCurrentContext::Egl(ctx) = self.0 else { return Err("the map needs EGL".into()) };
        let _ = Box::leak(Box::new(ctx.make_current_surfaceless().map_err(|e| e.to_string())?));
        Ok(self.1)
    }
}
