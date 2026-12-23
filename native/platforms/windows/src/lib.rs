//! What the app asks of Windows: `app/src/system.rs` is the list, and says what
//! each of these is for. Nothing here knows the app. A stub so far: what is
//! missing says so (`later`), and the app ends at its first window.

mod graphics;

pub use graphics::{Aside, Screen, WindowGl, named, start};

use std::fs::OpenOptions;
use std::io;
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;
use winit::window::Window;

/// Why something does not work yet.
pub(crate) fn later(what: &str) -> String {
    format!("not built for Windows yet: {what}")
}

pub fn home() -> PathBuf {
    std::env::var_os("USERPROFILE").map(PathBuf::from).unwrap_or_default()
}
pub fn players_folder() -> PathBuf {
    std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(|| home().join("AppData").join("Roaming")).join("mumecockpit")
}
/// (What is made under the player's own folder is theirs alone here already.
/// With `--dir` somewhere else it has that place's rights.)
pub fn make_private(dir: &Path) -> io::Result<()> {
    std::fs::create_dir_all(dir)
}
pub fn private(options: &mut OpenOptions) -> &mut OpenOptions {
    options
}
pub fn close_to_others(_: &Path) -> io::Result<()> {
    Ok(())
}
/// (Not looked up yet: there is no mark in its place.)
pub fn font_with(_: char) -> Option<PathBuf> {
    None
}

pub fn secret_read(_: &str, _: &str) -> Option<String> {
    eprintln!("{}", later("the keyring"));
    None
}
pub fn secret_write(_: &str, _: &str, _: &str) -> bool {
    eprintln!("{}", later("the keyring"));
    false
}
pub fn pick_picture() -> Result<Option<PathBuf>, String> {
    Err(later("choosing a file"))
}
pub fn pick_map() -> Result<Option<PathBuf>, String> {
    Err(later("choosing a file"))
}
pub fn open_link(_: &str) -> Result<(), String> {
    Err(later("opening a link"))
}

pub struct Clipboard;

impl Clipboard {
    pub fn new(_: &Window) -> Option<Clipboard> {
        eprintln!("{}", later("the clipboard"));
        None
    }
    pub fn store(&self, _: String) {}
    pub fn load(&self) -> Option<String> {
        None
    }
    /// (There is none here, and there will be none.)
    pub fn store_primary(&self, _: String) {}
    pub fn load_primary(&self) -> Option<String> {
        None
    }
}

/// (Nothing: a link that died in a sleep is found by the core's pings, later.)
pub fn slept() -> Duration {
    Duration::ZERO
}
pub fn watch(_: &TcpStream, _: Duration, _: (Duration, Duration)) -> io::Result<()> {
    Err(io::Error::other(later("the watch over the connection")))
}

/// (Libraries' farewells still run: `exit` and not the system's own end.)
pub fn exit_now(code: i32) -> ! {
    std::process::exit(code)
}
pub fn asked_to_end(_: impl FnOnce() + Send + 'static) {
    eprintln!("{}", later("being asked to end"));
}
/// (No program takes another's place here: the next one waits for the folder
/// while this one ends, `folder::wait`.)
pub fn instead(mut next: Command) -> io::Error {
    match next.spawn() {
        Ok(_) => std::process::exit(0),
        Err(e) => e,
    }
}

pub fn myself() -> io::Result<Command> {
    std::env::current_exe().map(Command::new)
}
/// (No package yet, so nothing is asked.)
pub fn update_to() -> Option<Result<PathBuf, String>> {
    None
}
pub fn update_put(_: &Path) -> io::Result<()> {
    Err(io::Error::other(later("the update")))
}
pub fn update_back() -> io::Result<()> {
    Err(io::Error::other(later("the update")))
}

pub fn held(m: winit::keyboard::ModifiersState) -> winit::keyboard::ModifiersState {
    m
}
