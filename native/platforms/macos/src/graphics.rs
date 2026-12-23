//! How the graphics start. A stub: there is no window yet.
//! glutin has no EGL on a Mac: see ../CLAUDE.md.

use crate::later;
use std::ffi::{CStr, c_void};
use std::num::NonZeroU32;
use winit::event_loop::ActiveEventLoop;
use winit::window::{Window, WindowAttributes};

/// (No rules go by a window's name here.)
pub fn named(attrs: WindowAttributes, _class: &str, _name: &str) -> WindowAttributes {
    attrs
}

/// None can be made yet: so what is asked of one below never happens.
#[derive(Clone)]
pub enum Screen {}
pub enum WindowGl {}
pub enum Aside {}

pub fn start(_: &ActiveEventLoop, _: WindowAttributes) -> Result<(Window, Screen), String> {
    Err(later("the graphics"))
}

impl Screen {
    pub fn window(&self, _: &ActiveEventLoop, _: WindowAttributes) -> Result<Window, String> {
        match *self {}
    }
    pub fn attach(&self, _: &Window, _: Option<&WindowGl>) -> Result<WindowGl, String> {
        match *self {}
    }
    pub fn aside(&self, _: &WindowGl) -> Result<Aside, String> {
        match *self {}
    }
    pub fn function(&self, _: &CStr) -> *const c_void {
        match *self {}
    }
}

impl WindowGl {
    pub fn is_current(&self) -> bool {
        match *self {}
    }
    pub fn make_current(&self) -> Result<(), String> {
        match *self {}
    }
    pub fn resize(&self, _: NonZeroU32, _: NonZeroU32) {
        match *self {}
    }
    pub fn swap(&self) -> Result<(), String> {
        match *self {}
    }
    pub fn next_buffer(&self) {
        match *self {}
    }
}

impl Aside {
    pub fn begin(self) -> Result<Screen, String> {
        match self {}
    }
}
