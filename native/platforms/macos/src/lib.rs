//! What the app asks of macOS: `app/src/system.rs` is the list, and says what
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
    format!("not built for macOS yet: {what}")
}

pub fn home() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default()
}
pub fn players_folder() -> PathBuf {
    home().join("Library/Application Support/mumecockpit")
}
pub fn make_private(dir: &Path) -> io::Result<()> {
    use std::os::unix::fs::DirBuilderExt;
    std::fs::DirBuilder::new().recursive(true).mode(0o700).create(dir)
}
pub fn private(options: &mut OpenOptions) -> &mut OpenOptions {
    use std::os::unix::fs::OpenOptionsExt;
    options.mode(0o600)
}
pub fn close_to_others(path: &Path) -> io::Result<()> {
    use std::os::unix::fs::PermissionsExt;
    let mode = if std::fs::symlink_metadata(path)?.is_dir() { 0o700 } else { 0o600 };
    std::fs::set_permissions(path, std::fs::Permissions::from_mode(mode))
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
pub fn instead(mut next: Command) -> io::Error {
    use std::os::unix::process::CommandExt;
    next.exec()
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
