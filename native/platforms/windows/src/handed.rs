//! The map and the weather draw with a Direct3D device of their own, behind the window's in the card's queue: with one device for all, a text
//! waited until the map's picture under way was drawn. What they draw in is shared by a handle, and the window's device opens it.
//!
//! There is no lock on the pictures: the card is done with one before the window hears of it (`finish`), and
//! none that the window has is drawn in (`Pictures` in app/src/map.rs).

use crate::egl;
use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::{CStr, c_void};
use std::ptr::{null, null_mut};
use std::sync::{Mutex, OnceLock};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Graphics::Direct3D11::{
    D3D11_BIND_RENDER_TARGET, D3D11_BIND_SHADER_RESOURCE, D3D11_RESOURCE_MISC_SHARED, D3D11_TEXTURE2D_DESC, D3D11_USAGE_DEFAULT, ID3D11Device, ID3D11Texture2D,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_R8G8B8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{IDXGIDevice, IDXGIResource};
use windows::core::Interface;

/// The least the card's queue knows (-7 to 7, 0 is every program's).
const LAST: i32 = -7;

/// The device beside the window's: its display, and a context that all the others there share with. It stays.
#[derive(Clone, Copy)]
pub struct Beside {
    pub display: egl::Display,
    pub root: egl::Context,
}
// SAFETY: ANGLE's display and contexts may be made and shared with from any thread; it locks them itself.
unsafe impl Send for Beside {}
unsafe impl Sync for Beside {}

/// Both displays, when there are two.
static TWO: OnceLock<Option<(Beside, Shown)>> = OnceLock::new();
#[derive(Clone, Copy)]
struct Shown(egl::Display);
// SAFETY: as above.
unsafe impl Send for Shown {}
unsafe impl Sync for Shown {}

fn function<F: Copy>(name: &CStr) -> Option<F> {
    // SAFETY: a name that ends as it should; the caller names the function's own type.
    unsafe {
        let f = egl::eglGetProcAddress(name.as_ptr());
        (!f.is_null()).then(|| std::mem::transmute_copy::<*const c_void, F>(&f))
    }
}

/// The Direct3D device a display draws with.
fn device(display: egl::Display) -> Option<ID3D11Device> {
    type Ask = extern "system" fn(*mut c_void, i32, *mut isize) -> u32;
    let (of_display, of_device): (Ask, Ask) = (function(c"eglQueryDisplayAttribEXT")?, function(c"eglQueryDeviceAttribEXT")?);
    let (mut device, mut d3d) = (0isize, 0isize);
    if of_display(display, egl::DEVICE, &mut device) == 0 || of_device(device as *mut c_void, egl::D3D11_DEVICE, &mut d3d) == 0 {
        return None;
    }
    let d3d = d3d as *mut c_void;
    // SAFETY: ANGLE's own device, which lives as long as the display; this counts one more.
    unsafe { ID3D11Device::from_raw_borrowed(&d3d) }.cloned()
}

/// The second device, made the first time it is asked for; none: all draw with the window's, as before.
/// (`MUMECOCKPIT_DEVICES=1`: a check that wants that.)
pub fn beside(shown: egl::Display, context: impl Fn(egl::Display) -> Option<egl::Context>) -> Option<Beside> {
    TWO.get_or_init(|| {
        if std::env::var_os("MUMECOCKPIT_DEVICES").is_some_and(|v| v == "1") {
            return None;
        }
        // SAFETY: Direct3D's own calls on a living device.
        let on = unsafe { device(shown)?.cast::<IDXGIDevice>().ok()?.GetAdapter().ok()?.GetDesc().ok()?.AdapterLuid };
        // (The same card, named: that makes it another display to ANGLE. Its "device id" is asked for as the LUID first.)
        let want = [
            egl::PLATFORM_ANGLE_TYPE, egl::TYPE_D3D11, egl::PLATFORM_ANGLE_DEVICE_TYPE, egl::DEVICE_HARDWARE,
            egl::PLATFORM_ANGLE_DEVICE_ID_HIGH, on.HighPart as isize, egl::PLATFORM_ANGLE_DEVICE_ID_LOW, on.LowPart as isize, egl::NONE as isize,
        ];
        // SAFETY: a list that ends as it should.
        let display = unsafe {
            let d = egl::eglGetPlatformDisplay(egl::PLATFORM_ANGLE, null_mut(), want.as_ptr());
            if d.is_null() || d == shown || egl::eglInitialize(d, null_mut(), null_mut()) == 0 {
                return None;
            }
            d
        };
        let its = device(display)?.cast::<IDXGIDevice>().ok()?;
        // SAFETY: as above. (Without the order it is still better than one queue.)
        let same = unsafe {
            // (`MUMECOCKPIT_BEHIND`: a check that wants another.)
            let behind = std::env::var("MUMECOCKPIT_BEHIND").ok().and_then(|v| v.parse().ok()).unwrap_or(LAST);
            if let Err(e) = its.SetGPUThreadPriority(behind) {
                eprintln!("the card's order: {e}");
            }
            its.GetAdapter().ok()?.GetDesc().ok()?.AdapterLuid == on
        };
        // (A handle opens on the same card only.)
        if !same {
            return None;
        }
        let two = Beside { display, root: context(display)? };
        // The whole way once, before anything is left to it.
        opens(display, shown).then_some((two, Shown(shown)))
    })
    .map(|t| t.0)
}

/// What the window has to open: the handle, and which one of that name it is.
#[derive(Clone, Copy)]
struct Made {
    handle: isize,
    nth: u64,
}
static MADE: Mutex<Option<(u64, HashMap<u32, Made>)>> = Mutex::new(None);

/// A texture that may be opened by another device.
fn shared(display: egl::Display, w: i32, h: i32) -> Option<(ID3D11Texture2D, isize)> {
    let of = D3D11_TEXTURE2D_DESC {
        Width: w.max(1) as u32,
        Height: h.max(1) as u32,
        MipLevels: 1,
        ArraySize: 1,
        Format: DXGI_FORMAT_R8G8B8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC { Count: 1, Quality: 0 },
        Usage: D3D11_USAGE_DEFAULT,
        BindFlags: (D3D11_BIND_RENDER_TARGET.0 | D3D11_BIND_SHADER_RESOURCE.0) as u32,
        CPUAccessFlags: 0,
        MiscFlags: D3D11_RESOURCE_MISC_SHARED.0 as u32,
    };
    let mut made = None;
    // SAFETY: Direct3D's own calls on a living device.
    unsafe {
        device(display)?.CreateTexture2D(&of, None, Some(&mut made)).ok()?;
        let made = made?;
        let handle = made.cast::<IDXGIResource>().ok()?.GetSharedHandle().ok()?;
        Some((made, handle.0 as isize))
    }
}
fn opened(display: egl::Display, handle: isize) -> Option<ID3D11Texture2D> {
    let mut there: Option<ID3D11Texture2D> = None;
    // SAFETY: a handle of `shared`'s.
    unsafe { device(display)?.OpenSharedResource(HANDLE(handle as *mut c_void), &mut there).ok()? };
    there
}
fn opens(from: egl::Display, to: egl::Display) -> bool {
    shared(from, 16, 16).is_some_and(|(_kept, h)| opened(to, h).is_some())
}

/// Puts a Direct3D texture under the one that is bound to `GL_TEXTURE_2D`, which holds on to it from then on.
fn put(display: egl::Display, t: &ID3D11Texture2D) -> Option<()> {
    const TEXTURE_2D: u32 = 0x0DE1;
    type Make = extern "system" fn(*mut c_void, *mut c_void, u32, *mut c_void, *const isize) -> *mut c_void;
    let make: Make = function(c"eglCreateImage")?;
    let drop: extern "system" fn(*mut c_void, *mut c_void) -> u32 = function(c"eglDestroyImage")?;
    let under: extern "system" fn(u32, *mut c_void) = function(c"glEGLImageTargetTexture2DOES")?;
    let image = make(display, null_mut(), egl::D3D11_TEXTURE, t.as_raw(), null());
    if image.is_null() {
        return None;
    }
    under(TEXTURE_2D, image);
    drop(display, image);
    Some(())
}

/// Room for a picture that the window will show, under the texture that is bound (`tex`), on a thread that draws beside
/// it. `false`: there is no second device, or it would not; the caller makes room as for any other.
pub fn room(tex: u32, w: i32, h: i32) -> bool {
    let Some(Some((two, _))) = TWO.get() else { return false };
    let Some((t, handle)) = shared(two.display, w, h) else { return false };
    if put(two.display, &t).is_none() {
        return false;
    }
    let mut made = MADE.lock().unwrap();
    let (n, all) = made.get_or_insert_default();
    *n += 1;
    all.insert(tex, Made { handle, nth: *n });
    true
}

/// The window's texture for one of theirs, opened the first time. In the window's context (all windows' share).
pub fn seen(tex: u32, make: impl FnOnce() -> u32, drop: impl Fn(u32)) -> Option<u32> {
    let Some(Some((_, shown))) = TWO.get() else { return Some(tex) };
    thread_local!(static HAVE: RefCell<HashMap<u32, (u64, Option<u32>)>> = RefCell::default());
    let made = MADE.lock().unwrap().as_ref().and_then(|m| m.1.get(&tex).copied())?;
    HAVE.with_borrow_mut(|have| {
        if let Some((nth, mine)) = have.get(&tex) {
            if *nth == made.nth {
                return *mine;
            }
            mine.iter().for_each(|t| drop(*t));
        }
        let mine = opened(shown.0, made.handle).and_then(|t| {
            let mine = make();
            put(shown.0, &t).map(|_| mine).or_else(|| {
                drop(mine);
                None
            })
        });
        have.insert(tex, (made.nth, mine));
        mine
    })
}
