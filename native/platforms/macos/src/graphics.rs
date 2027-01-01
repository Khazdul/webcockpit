//! The windows, and OpenGL ES 3 in them through ANGLE (`egl.rs`). Each has a
//! layer of its own (CAMetalLayer) in winit's view, that ANGLE draws in.

use crate::egl::{Egl, P};
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{class, msg_send, msg_send_id};
use objc2_app_kit::{NSView, NSWindow};
use objc2_foundation::{CGFloat, NSDictionary, NSNull, NSObject, NSPoint, NSRect, NSSize, NSString};
use std::ffi::{CStr, c_void};
use std::num::NonZeroU32;
use std::ptr::null_mut;
use std::sync::OnceLock;
use winit::event_loop::ActiveEventLoop;
use winit::keyboard::ModifiersState;
use winit::platform::macos::{OptionAsAlt, WindowAttributesExtMacOS};
use winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
use winit::window::{Theme, Window, WindowAttributes};

/// macOS sees to it.
pub fn fill_again(_window: &Window) {}
/// (winit says it: `Occluded`. Here only which screen the window is on.)
pub fn covered(window: &Window) -> bool {
    crate::beat::is_on(window);
    false
}

/// (No rules go by a window's name here.) The left Option is the macros' Alt; the right one
/// writes signs (@, |, { on many layouts), as AltGr does elsewhere. The title bar is dark, as the app is.
pub fn named(attrs: WindowAttributes, _class: &str, _name: &str) -> WindowAttributes {
    attrs.with_option_as_alt(OptionAsAlt::OnlyLeft).with_theme(Some(Theme::Dark))
}

pub fn first() {}

/// Cmd is Ctrl: Cmd+C copies, and a macro on Ctrl+F1 runs by Cmd+F1 too. (Cmd+Q and Cmd+H are the system's, by the menu.)
pub fn held(m: ModifiersState) -> ModifiersState {
    if m.super_key() { (m - ModifiersState::SUPER) | ModifiersState::CONTROL } else { m }
}

static EGL: OnceLock<Egl> = OnceLock::new();
pub(crate) fn egl() -> Option<&'static Egl> {
    EGL.get()
}

#[derive(Clone)]
pub struct Screen(&'static Egl);

fn view_of(window: &Window) -> Result<Retained<NSView>, String> {
    match window.window_handle().map_err(|e| e.to_string())?.as_raw() {
        // SAFETY: winit's own view, which lives as long as its window.
        RawWindowHandle::AppKit(h) => unsafe { Retained::retain(h.ns_view.as_ptr().cast()) }.ok_or("a window without a view".into()),
        _ => Err("not a window of AppKit's".into()),
    }
}

pub fn start(el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<(Window, Screen), String> {
    if EGL.get().is_none() {
        let _ = EGL.set(Egl::start()?);
    }
    let window = el.create_window(attrs).map_err(|e| e.to_string())?;
    let own: Retained<NSWindow> = view_of(&window)?.window().ok_or("a view without a window")?;
    crate::ending::client(own);
    Ok((window, Screen(egl().expect("just set"))))
}

/// A window's context with its surface.
pub struct WindowGl {
    egl: &'static Egl,
    ctx: P,
    surface: P,
    layer: Retained<NSObject>,
    view: Retained<NSView>,
}

#[link(name = "QuartzCore", kind = "framework")]
#[link(name = "CoreGraphics", kind = "framework")]
unsafe extern "C" {
    static kCGColorSpaceSRGB: *const c_void;
    fn CGColorSpaceCreateWithName(name: *const c_void) -> P;
    fn CGColorSpaceRelease(space: P);
}

/// A layer that fills the view, dot for dot, and never moves by itself.
fn layer_in(view: &NSView) -> Retained<NSObject> {
    // SAFETY: QuartzCore's own calls, on the main thread.
    unsafe {
        view.setWantsLayer(true);
        let layer: Retained<NSObject> = msg_send_id![class!(CAMetalLayer), layer];
        let null: Retained<AnyObject> = Retained::cast(NSNull::null());
        let still: Vec<Retained<AnyObject>> = (0..4).map(|_| null.clone()).collect();
        let names = ["bounds", "position", "contents", "contentsScale"].map(NSString::from_str);
        let still = NSDictionary::from_vec(&names.each_ref().map(|n| &**n), still);
        let _: () = msg_send![&layer, setActions: &*still];
        let _: () = msg_send![&layer, setOpaque: true];
        // (What is left over while a window grows stays where it is.)
        let _: () = msg_send![&layer, setContentsGravity: &*NSString::from_str("topLeft")];
        // The app's colours are the web's: without this a wide screen shows them too strong.
        let space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
        let set: unsafe extern "C" fn(*const NSObject, objc2::runtime::Sel, P) = std::mem::transmute(objc2::ffi::objc_msgSend as *const c_void);
        set(Retained::as_ptr(&layer), objc2::sel!(setColorspace:), space);
        CGColorSpaceRelease(space);
        let under: *mut AnyObject = msg_send![view, layer];
        let _: () = msg_send![under, addSublayer: &*layer];
        layer
    }
}

impl Screen {
    pub fn window(&self, el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<Window, String> {
        el.create_window(attrs).map_err(|e| e.to_string())
    }

    pub fn attach(&self, window: &Window, share: Option<&WindowGl>) -> Result<WindowGl, String> {
        let egl = self.0;
        let view = view_of(window)?;
        let layer = layer_in(&view);
        let size = window.inner_size();
        fit(&layer, &view, size.width, size.height);
        let ctx = egl.context(share.map_or(null_mut(), |s| s.ctx))?;
        // SAFETY: the layer is kept beside its surface, which goes first (`drop`).
        let surface = unsafe { egl.surface(Retained::as_ptr(&layer) as P) }?;
        egl.make_current(ctx, surface)?;
        egl.wait_for_no_screen()?;
        Ok(WindowGl { egl, ctx, surface, layer, view })
    }

    pub fn aside(&self, with: &WindowGl) -> Result<Aside, String> {
        // (A queue of their own to the card, when there is one.)
        match crate::handed::beside(self.0) {
            Some(two) => Ok(Aside(two.egl.context(two.root)?, Screen(&two.egl))),
            None => Ok(Aside(self.0.context(with.ctx)?, self.clone())),
        }
    }

    pub fn function(&self, name: &CStr) -> *const c_void {
        self.0.function(name)
    }
}

/// `w` by `h` dots of the screen's.
fn fit(layer: &NSObject, view: &NSView, w: u32, h: u32) {
    // SAFETY: QuartzCore's own calls, on the main thread.
    unsafe {
        let scale: CGFloat = view.window().map_or(1.0, |w| w.backingScaleFactor());
        let frame = NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(w as f64 / scale, h as f64 / scale));
        let _: () = msg_send![layer, setContentsScale: scale];
        let _: () = msg_send![layer, setFrame: frame];
    }
}

impl WindowGl {
    pub fn is_current(&self) -> bool {
        self.egl.is_current(self.ctx)
    }
    pub fn make_current(&self) -> Result<(), String> {
        self.egl.make_current(self.ctx, self.surface)
    }
    /// (ANGLE sees the layer's size at its next picture.)
    pub fn resize(&self, w: NonZeroU32, h: NonZeroU32) {
        fit(&self.layer, &self.view, w.get(), h.get());
    }
    pub fn swap(&self) -> Result<(), String> {
        self.egl.swap(self.surface)
    }
    pub fn next_buffer(&self) {}
}

impl Drop for WindowGl {
    fn drop(&mut self) {
        self.egl.free(self.ctx, self.surface);
        // SAFETY: QuartzCore's own call, on the main thread.
        let _: () = unsafe { msg_send![&self.layer, removeFromSuperlayer] };
    }
}

/// A context without a window, until its thread has it.
pub struct Aside(P, Screen);
// SAFETY: a context may go to another thread as long as none has it current.
unsafe impl Send for Aside {}

impl Aside {
    pub fn begin(self) -> Result<Screen, String> {
        self.1.0.make_current(self.0, null_mut())?;
        Ok(self.1)
    }
}
