//! Everything the app asks of the system it runs on: the one list. Each of
//! `platforms/<system>` has these names with these signatures, and nothing
//! else in `app/` knows which system it is. What is added here is added in
//! all three (one that cannot do it yet says so, and still compiles).
//! Only types of `std`, `winit` and the system's own go across.

#[cfg(target_os = "linux")]
use mumecockpit_linux as here;
#[cfg(target_os = "macos")]
use mumecockpit_macos as here;
#[cfg(windows)]
use mumecockpit_windows as here;

use glow::HasContext;
use std::ffi::{CStr, c_void};
use std::fs::OpenOptions;
use std::io;
use std::net::TcpStream;
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use winit::event_loop::ActiveEventLoop;
use winit::keyboard::ModifiersState;
use winit::window::{Window, WindowAttributes};

/// What the system is called, for the player: "Linux", "macOS", "Windows".
pub const NAME: &str = here::NAME;

// ------------------------------------------------------------------ files

/// What `~` stands for in a path the player writes.
pub fn home() -> PathBuf {
    here::home()
}
/// Where the player's own things are (`--dir` for another). Not made here.
pub fn players_folder() -> PathBuf {
    here::players_folder()
}
/// Where copies lie that can be made again: the system may clear it. Not made here.
pub fn cache_folder() -> PathBuf {
    here::cache_folder()
}
/// Makes a folder and those above it, the new ones for the player's eyes only.
pub fn make_private(dir: &Path) -> io::Result<()> {
    here::make_private(dir)
}
/// A file made with these is the player's alone from the start.
pub fn private(options: &mut OpenOptions) -> &mut OpenOptions {
    here::private(options)
}
/// Makes a file or folder that is there the player's alone (itself, not what is in it).
pub fn close_to_others(path: &Path) -> io::Result<()> {
    here::close_to_others(path)
}
/// A font file of the system's that has `c`, of one width if there is one. May take its time.
pub fn font_with(c: char) -> Option<PathBuf> {
    here::font_with(c)
}

// ------------------------------------------------------------- the desktop

/// The text kept in the keyring for a service and an app folder.
pub fn secret_read(service: &str, folder: &str) -> Option<String> {
    here::secret_read(service, folder)
}
/// An empty text takes the entry away. False: it was not kept.
pub fn secret_write(service: &str, folder: &str, secret: &str) -> bool {
    here::secret_write(service, folder, secret)
}
/// Asks for a picture file (png, jpeg, webp, gif, bmp) and waits for the
/// answer, on a thread that may. `None`: the player chose none; an error: there is no dialog, and why.
pub fn pick_picture() -> Result<Option<PathBuf>, String> {
    here::pick_picture()
}
/// The same for a map (`*.mm2`). The error is shown to the player as it is.
pub fn pick_map() -> Result<Option<PathBuf>, String> {
    here::pick_map()
}
/// Opens an address in the desktop's browser, with no shell in between. May wait.
pub fn open_link(address: &str) -> Result<(), String> {
    here::open_link(address)
}

/// A message in a box of the system's own, for when the app has no window to say it in. Waits until it has been read.
pub fn alert(title: &str, text: &str) {
    here::alert(title, text)
}
/// What a player can do when there is no OpenGL ES 3.
pub const GRAPHICS_HELP: &str = here::GRAPHICS_HELP;

/// A window that fills its screen fills the one it is on now, after a screen was taken away or changed. (Only Windows leaves that to the app.)
pub fn fill_again(window: &Window) {
    here::fill_again(window)
}
/// Waits until the screen takes up what has been drawn, on a thread of its own (`false`: nothing is waited for just now, it may rest). None: a window that is asked to be drawn anew is, just then.
pub fn beat() -> Option<Box<dyn FnMut(bool) + Send>> {
    here::beat()
}
/// Nobody sees the window: another lies over all of it, it is put away, or on another desktop. Asked while the map or the weather moves.
/// (Only Windows leaves that to the app.)
pub fn covered(window: &Window) -> bool {
    here::covered(window)
}

/// The clipboard, and where the system has one, that of the middle button ("primary").
pub struct Clipboard(here::Clipboard);

impl Clipboard {
    /// `window`: the client's own. It goes before the event loop does.
    pub fn new(window: &Window) -> Option<Clipboard> {
        here::Clipboard::new(window).map(Clipboard)
    }
    pub fn store(&self, text: String) {
        self.0.store(text)
    }
    pub fn load(&self) -> Option<String> {
        self.0.load()
    }
    pub fn store_primary(&self, text: String) {
        self.0.store_primary(text)
    }
    pub fn load_primary(&self) -> Option<String> {
        self.0.load_primary()
    }
}

// -------------------------------------------------------------- the network

/// How long the computer has slept since it was started.
pub fn slept() -> Duration {
    here::slept()
}
/// The thread is about to wait for a message, so long at most, and has something to do then that must be in time with the screen. (Only macOS is late by itself.)
pub fn wake_in(d: Duration) {
    here::wake_in(d)
}
/// The computer is on mains, or has no battery: the weather is drawn at its best then. Asked every few seconds.
/// (`MUMECOCKPIT_POWER=battery` or `mains`: a check that says it itself.)
pub fn on_mains() -> bool {
    match std::env::var("MUMECOCKPIT_POWER").as_deref() {
        Ok("battery") => false,
        Ok("mains") => true,
        _ => here::on_mains(),
    }
}
/// The system watches over a link: one where nothing sent is acknowledged for
/// `dead` ends with `TimedOut`. It asks by itself after a silence of the first of `ask`, and then every second.
pub fn watch(s: &TcpStream, dead: Duration, ask: (Duration, Duration)) -> io::Result<()> {
    here::watch(s, dead, ask)
}

// ---------------------------------------------------------------- the ends

/// Ends the program at once: nothing of a library's or a driver's runs.
pub fn exit_now(code: i32) -> ! {
    here::exit_now(code)
}
/// `then` runs once, on a thread of its own, when the system or a terminal
/// asks the program to end (the player logs out, `kill`). A second time ends it at once.
pub fn asked_to_end(then: impl FnOnce() + Send + 'static) {
    here::asked_to_end(then)
}
/// Runs `next` in this program's place, which lets go of the folder's lock.
/// Comes back only with why it did not.
pub fn instead(next: Command) -> io::Error {
    here::instead(next)
}

// ------------------------------------------------------------- the program

/// This program again, or what `update_put` has put in its place since. Without arguments; for
/// `instead`, or to be started beside this one. Nothing of this one is left open in it.
pub fn myself() -> io::Result<Command> {
    here::myself()
}
/// Where the app writes a new version's file before it is checked and put in place: on the same disk, the
/// player's alone, and the app's own name. `None`: this program is not a package of ours (it was built here), and then nothing is asked at all.
/// An error: it is one and cannot be replaced where it lies, and why; then the player is only told.
pub fn update_to() -> Option<Result<PathBuf, String>> {
    here::update_to()
}
/// Puts that file, checked, in this program's place, which is kept beside it (and the one kept before goes). At every
/// moment there is a whole program in the place. This one runs on, and may read its own files.
pub fn update_put(file: &Path) -> io::Result<()> {
    here::update_put(file)
}
/// The version kept is put back; the one that was in its place goes. Asked by the new version or by the kept one, which may be running.
pub fn update_back() -> io::Result<()> {
    here::update_back()
}

// ------------------------------------------------------------- the graphics

/// What the graphics need set before all else, while the app has one thread.
pub fn first() {
    here::first()
}
/// A window's names for the desktop's rules: the app's or a pane's, and its part.
pub fn named(attrs: WindowAttributes, class: &str, name: &str) -> WindowAttributes {
    here::named(attrs, class, name)
}

/// The keys held down, as the app knows them: its own shortcuts and the player's macros are written with
/// Ctrl, and on a Mac the hand goes to Cmd for them.
pub fn held(m: ModifiersState) -> ModifiersState {
    here::held(m)
}

/// The way to the graphics card: OpenGL ES 3, whatever carries it. The same
/// for every window and thread.
#[derive(Clone)]
pub struct Screen(here::Screen);

impl Screen {
    /// Finds it, and makes the client's window.
    pub fn start(el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<(Window, Screen), String> {
        here::start(el, attrs).map(|(w, s)| (w, Screen(s)))
    }
    /// Another window that can be drawn in.
    pub fn window(&self, el: &ActiveEventLoop, attrs: WindowAttributes) -> Result<Window, String> {
        self.0.window(el, attrs)
    }
    /// A window's context, current, sharing textures with `share`. A swap never
    /// waits for the screen: a picture is handed over as soon as it is drawn.
    pub fn attach(&self, window: &Window, share: Option<&WindowGl>) -> Result<WindowGl, String> {
        self.0.attach(window, share.map(|s| &s.0)).map(WindowGl)
    }
    /// A context without a window for another thread, whose finished textures
    /// `with` can show; behind the text where the card can choose.
    pub fn aside(&self, with: &WindowGl) -> Result<Aside, String> {
        self.0.aside(&with.0).map(Aside)
    }
    /// The functions of a context that is current.
    pub fn gl(&self) -> glow::Context {
        let find = |name: &CStr| -> *const c_void { self.0.function(name) };
        // SAFETY: they are OpenGL ES's own.
        unsafe { glow::Context::from_loader_function_cstr(find) }
    }
}

/// Makes room, on a thread beside the window's, for a picture in the texture that is bound: one that the window will show (`seen`).
pub fn room(gl: &glow::Context, tex: glow::NativeTexture, w: i32, h: i32) {
    if !here::room(tex.0.get(), w, h) {
        // SAFETY: a texture is bound; nothing is read.
        unsafe { gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, w, h, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None)) };
    }
}
/// That picture in the window's context, which is current; `smooth` as its maker has it. (None: it could not be had, and is not drawn.)
pub fn seen(gl: &glow::Context, tex: glow::NativeTexture, smooth: bool) -> Option<glow::NativeTexture> {
    let make = || {
        // SAFETY: the context is current.
        unsafe {
            let t = gl.create_texture().expect("a texture");
            // (The map's own place, which each picture binds anew: the letters stay bound in the first.)
            gl.active_texture(glow::TEXTURE1);
            gl.bind_texture(glow::TEXTURE_2D, Some(t));
            let (near, over) = if smooth { (glow::LINEAR, glow::REPEAT) } else { (glow::NEAREST, glow::CLAMP_TO_EDGE) };
            for (k, v) in [(glow::TEXTURE_MIN_FILTER, near), (glow::TEXTURE_MAG_FILTER, near), (glow::TEXTURE_WRAP_S, over), (glow::TEXTURE_WRAP_T, over)] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, v as i32);
            }
            t.0.get()
        }
    };
    let name = |n| NonZeroU32::new(n).map(glow::NativeTexture);
    // SAFETY: as above.
    let drop = |t| name(t).into_iter().for_each(|t| unsafe { gl.delete_texture(t) });
    let mine = here::seen(tex.0.get(), make, drop);
    // SAFETY: as above.
    unsafe { gl.active_texture(glow::TEXTURE0) };
    mine.and_then(name)
}

/// A window's context with its surface. Goes before its window does.
pub struct WindowGl(here::WindowGl);

impl WindowGl {
    pub fn is_current(&self) -> bool {
        self.0.is_current()
    }
    pub fn make_current(&self) -> Result<(), String> {
        self.0.make_current()
    }
    pub fn resize(&self, w: NonZeroU32, h: NonZeroU32) {
        self.0.resize(w, h)
    }
    pub fn swap(&self) -> Result<(), String> {
        self.0.swap()
    }
    /// After a swap when nothing hurries: what the next picture would else wait for.
    pub fn next_buffer(&self) {
        self.0.next_buffer()
    }
}

/// A context made for another thread, on its way there.
pub struct Aside(here::Aside);

impl Aside {
    /// Makes it current here, for as long as the program runs.
    pub fn begin(self) -> Result<Screen, String> {
        self.0.begin().map(Screen)
    }
}
