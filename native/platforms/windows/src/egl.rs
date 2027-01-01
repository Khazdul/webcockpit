//! The few functions of EGL that the graphics use. ANGLE has them, and it is
//! in the program itself (the feature `angle`; without it nothing links).

#![allow(non_snake_case)]

use std::ffi::{c_char, c_void};

#[cfg(feature = "angle")]
use mozangle as _;

pub type Display = *mut c_void;
pub type Config = *mut c_void;
pub type Context = *mut c_void;
pub type Surface = *mut c_void;

pub const NONE: i32 = 0x3038;
pub const RED_SIZE: i32 = 0x3024;
pub const GREEN_SIZE: i32 = 0x3023;
pub const BLUE_SIZE: i32 = 0x3022;
pub const ALPHA_SIZE: i32 = 0x3021;
pub const SAMPLES: i32 = 0x3031;
pub const SURFACE_TYPE: i32 = 0x3033;
pub const WINDOW_BIT: i32 = 4;
pub const RENDERABLE_TYPE: i32 = 0x3040;
pub const OPENGL_ES3_BIT: i32 = 0x40;
pub const CONTEXT_MAJOR_VERSION: i32 = 0x3098;
pub const OPENGL_ES_API: u32 = 0x30A0;
pub const DRAW: i32 = 0x3059;
pub const CORE_NATIVE_ENGINE: i32 = 0x305B;
/// A window's pictures go to the desktop as they are, by DirectComposition, and are not copied into it first.
pub const DIRECT_COMPOSITION: i32 = 0x33A5;
pub const PLATFORM_ANGLE: u32 = 0x3202;
pub const PLATFORM_ANGLE_TYPE: isize = 0x3203;
pub const TYPE_D3D11: isize = 0x3208;
pub const PLATFORM_ANGLE_DEVICE_TYPE: isize = 0x3209;
/// (Which card, by Windows's own number for it.)
pub const PLATFORM_ANGLE_DEVICE_ID_HIGH: isize = 0x34D6;
pub const PLATFORM_ANGLE_DEVICE_ID_LOW: isize = 0x34D7;
/// What a display draws with, and Direct3D's device in that.
pub const DEVICE: i32 = 0x322C;
pub const D3D11_DEVICE: i32 = 0x33A1;
/// An image made of a texture of Direct3D's.
pub const D3D11_TEXTURE: u32 = 0x3484;
pub const DEVICE_HARDWARE: isize = 0x320A;
/// Windows's own drawing in software (WARP).
pub const DEVICE_WARP: isize = 0x320B;

unsafe extern "system" {
    pub fn eglGetError() -> i32;
    pub fn eglGetPlatformDisplay(platform: u32, native: *mut c_void, attributes: *const isize) -> Display;
    pub fn eglInitialize(d: Display, major: *mut i32, minor: *mut i32) -> u32;
    pub fn eglBindAPI(api: u32) -> u32;
    pub fn eglChooseConfig(d: Display, attributes: *const i32, configs: *mut Config, size: i32, n: *mut i32) -> u32;
    pub fn eglGetConfigAttrib(d: Display, c: Config, attribute: i32, value: *mut i32) -> u32;
    pub fn eglCreateContext(d: Display, c: Config, share: Context, attributes: *const i32) -> Context;
    pub fn eglDestroyContext(d: Display, c: Context) -> u32;
    pub fn eglCreateWindowSurface(d: Display, c: Config, window: *mut c_void, attributes: *const i32) -> Surface;
    pub fn eglDestroySurface(d: Display, s: Surface) -> u32;
    pub fn eglMakeCurrent(d: Display, draw: Surface, read: Surface, c: Context) -> u32;
    pub fn eglGetCurrentContext() -> Context;
    pub fn eglGetCurrentSurface(which: i32) -> Surface;
    pub fn eglSwapInterval(d: Display, interval: i32) -> u32;
    pub fn eglSwapBuffers(d: Display, s: Surface) -> u32;
    pub fn eglWaitNative(engine: i32) -> u32;
    pub fn eglGetProcAddress(name: *const c_char) -> *const c_void;
}
