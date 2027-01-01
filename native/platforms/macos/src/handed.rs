//! The map and the weather with a queue of their own to the card, as on Windows (../../windows/src/handed.rs): a second display of ANGLE's
//! on the same card. What they draw in is a Metal texture that both displays hold, so nothing is copied.
//!
//! There is no lock on the pictures: the card is done with one before the window hears of it (`finish`), and
//! none that the window has is drawn in (`Pictures` in app/src/map.rs).

use crate::egl::{Egl, P};
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2::{class, msg_send, msg_send_id};
use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::CStr;
use std::ptr::null_mut;
use std::sync::{Mutex, OnceLock};

/// The display beside the window's, and a context that all the others there share with. It stays.
pub struct Beside {
    pub egl: Egl,
    pub root: P,
}
// SAFETY: ANGLE's display and contexts may be made and shared with from any thread; it locks them itself.
unsafe impl Send for Beside {}
unsafe impl Sync for Beside {}
static TWO: OnceLock<Option<Beside>> = OnceLock::new();

/// A Metal texture; Metal's objects may be held by any thread.
#[derive(Clone)]
struct Tex(Retained<AnyObject>);
unsafe impl Send for Tex {}

/// Since 0.5.3 (../progress.md, 2026-12-30): with one display a text waited, by ANGLE's lock, while Metal built what the map or the weather drew for the first time.
/// `MUMECOCKPIT_DEVICES=1`: one for all, for checks.
pub fn beside(shown: &'static Egl) -> Option<&'static Beside> {
    TWO.get_or_init(|| {
        if std::env::var_os("MUMECOCKPIT_DEVICES").is_some_and(|v| v == "1") {
            return None;
        }
        let egl = shown.another().inspect_err(|e| eprintln!("a queue of the map's own: {e}")).ok()?;
        // (A texture is good on the card that made it only.)
        if egl.metal().is_none() || egl.metal() != shown.metal() {
            eprintln!("a queue of the map's own: on another card");
            return None;
        }
        let root = egl.context(null_mut()).ok()?;
        eprintln!("the map has a queue of its own");
        Some(Beside { egl, root })
    })
    .as_ref()
}

fn function<F: Copy>(egl: &Egl, name: &CStr) -> Option<F> {
    let f = egl.function(name);
    // SAFETY: the caller names the function's own type.
    (!f.is_null()).then(|| unsafe { std::mem::transmute_copy(&f) })
}

/// The pictures the window has to take up, and which one of that name each is.
static MADE: Mutex<Option<(u64, HashMap<u32, (u64, Tex)>)>> = Mutex::new(None);

fn texture(egl: &Egl, w: i32, h: i32) -> Option<Tex> {
    let card = egl.metal()? as *mut AnyObject;
    // SAFETY: Metal's own calls. RGBA8Unorm; for the card alone; to draw in and to look in.
    unsafe {
        let of: Retained<AnyObject> = msg_send_id![class!(MTLTextureDescriptor), texture2DDescriptorWithPixelFormat: 70usize, width: w.max(1) as usize, height: h.max(1) as usize, mipmapped: false];
        let _: () = msg_send![&of, setUsage: 5usize];
        let _: () = msg_send![&of, setStorageMode: 2usize];
        let made: Option<Retained<AnyObject>> = msg_send_id![card, newTextureWithDescriptor: &*of];
        made.map(Tex)
    }
}

/// Puts a Metal texture under the one that is bound to `GL_TEXTURE_2D`, which holds on to it from then on.
fn put(egl: &Egl, t: &Tex) -> Option<()> {
    type Make = extern "C" fn(P, P, u32, P, *const isize) -> P;
    let make: Make = function(egl, c"eglCreateImage")?;
    let drop: extern "C" fn(P, P) -> u32 = function(egl, c"eglDestroyImage")?;
    let under: extern "C" fn(u32, P) = function(egl, c"glEGLImageTargetTexture2DOES")?;
    // EGL_METAL_TEXTURE_ANGLE; EGL_NONE
    let image = make(egl.display(), null_mut(), 0x34A7, Retained::as_ptr(&t.0) as P, [0x3038].as_ptr());
    if image.is_null() {
        return None;
    }
    under(0x0DE1, image); // GL_TEXTURE_2D
    drop(egl.display(), image);
    Some(())
}

/// Room for a picture that the window will show, under the texture that is bound (`tex`), on a thread that draws beside
/// it. `false`: there is no second queue, or it would not; the caller makes room as for any other.
pub fn room(tex: u32, w: i32, h: i32) -> bool {
    let Some(Some(two)) = TWO.get() else { return false };
    let Some(t) = texture(&two.egl, w, h) else { return false };
    if put(&two.egl, &t).is_none() {
        return false;
    }
    let mut made = MADE.lock().unwrap();
    let (n, all) = made.get_or_insert_default();
    *n += 1;
    all.insert(tex, (*n, t));
    true
}

/// The window's texture for one of theirs, taken up the first time. In the window's context (all windows' share).
pub fn seen(tex: u32, make: impl FnOnce() -> u32, drop: impl Fn(u32)) -> Option<u32> {
    let (Some(Some(_)), Some(shown)) = (TWO.get(), crate::graphics::egl()) else { return Some(tex) };
    thread_local!(static HAVE: RefCell<HashMap<u32, (u64, Option<u32>)>> = RefCell::default());
    let (n, t) = MADE.lock().unwrap().as_ref().and_then(|m| m.1.get(&tex).cloned())?;
    HAVE.with_borrow_mut(|have| {
        if let Some((nth, mine)) = have.get(&tex) {
            if *nth == n {
                return *mine;
            }
            mine.iter().for_each(|t| drop(*t));
        }
        let name = make();
        let mine = put(shown, &t).map(|_| name).or_else(|| {
            drop(name);
            None
        });
        have.insert(tex, (n, mine));
        mine
    })
}
