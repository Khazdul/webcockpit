//! The app's folder: one start of the app at a time has it, and what holds
//! private things is the owner's alone.

use crate::gfx::Cell;
use std::fs::{DirBuilder, File, OpenOptions, Permissions, TryLockError};
use std::io::{self, Write};
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use winit::application::ApplicationHandler;
use winit::event::{ElementState, StartCause, WindowEvent};
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::keyboard::{Key, NamedKey};
use winit::window::{Window, WindowId};

/// Where the player's own things are.
pub fn usual() -> PathBuf {
    let config = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
    config.unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").expect("HOME")).join(".config")).join("mumecockpit")
}
/// A start that tries the app out, and nobody plays.
pub fn is_check(args: &[String]) -> bool {
    ["--play", "--shot", "--trace", "--speed", "--marks", "--tcp"].iter().any(|c| args.iter().any(|a| a == c))
}
/// The folder of this start. A check never has the player's: what it is told
/// by a stand-in for the game would be kept there as if it had been played.
/// (`--raw` has no folder at all.)
pub fn of(args: &[String], usual: PathBuf) -> Result<PathBuf, String> {
    let given = args.iter().position(|a| a == "--dir").map(|i| args.get(i + 1).filter(|d| !d.is_empty() && !d.starts_with("--")));
    let given = match given {
        Some(None) => return Err("--dir names a folder".into()),
        Some(Some(d)) => Some(PathBuf::from(d)),
        None => None,
    };
    let real = |p: &Path| p.canonicalize().or_else(|_| std::path::absolute(p)).unwrap_or_else(|_| p.into());
    let own = given.as_deref().is_none_or(|d| real(d) == real(&usual));
    if own && is_check(args) && !args.iter().any(|a| a == "--raw") {
        return Err(format!("a check (--play, --shot, --trace, --speed, --marks, --tcp) needs a folder of its own: --dir, and not {}", usual.display()));
    }
    Ok(given.unwrap_or(usual))
}

/// New folders are for the owner's eyes only; those that are there stay as they are.
pub fn make(dir: &Path) -> io::Result<()> {
    DirBuilder::new().recursive(true).mode(0o700).create(dir)
}
pub fn private_file(path: &Path) -> io::Result<File> {
    OpenOptions::new().write(true).create(true).truncate(true).mode(0o600).open(path)
}

/// Writes beside the file first, then moves it over: a crash never leaves
/// half. `private`: nobody else on the machine reads it.
pub fn replace(path: &Path, text: &str, private: bool) -> io::Result<()> {
    let dir = path.parent().expect("a folder");
    if private { make(dir)? } else { std::fs::create_dir_all(dir)? }
    write(path, text.as_bytes(), private)
}
/// The same into a folder that is there, which is left as it is.
pub fn write(path: &Path, text: &[u8], private: bool) -> io::Result<()> {
    let tmp = path.with_extension("new~");
    let mut f = if private { private_file(&tmp)? } else { File::create(&tmp)? };
    f.write_all(text)?;
    f.sync_all()?;
    std::fs::rename(tmp, path)
}

/// Copies of the account made before they were private (tells lie in them).
pub fn close_to_others(dir: &Path) -> io::Result<()> {
    let set = |p: &Path, mode| {
        let now = std::fs::symlink_metadata(p)?.permissions().mode() & 0o777;
        if now == mode { Ok(()) } else { std::fs::set_permissions(p, Permissions::from_mode(mode)) }
    };
    set(dir, 0o700)?;
    for e in std::fs::read_dir(dir)?.flatten() {
        match e.file_type()? {
            t if t.is_dir() => close_to_others(&e.path())?,
            t if t.is_file() => set(&e.path(), 0o600)?,
            _ => {} // a link leads out of here
        }
    }
    Ok(())
}

/// The folder is this start's while the file lives. The system lets go of it
/// when the program ends, however it ends, or starts itself again (`exec`).
pub fn lock(dir: &Path) -> io::Result<Option<File>> {
    make(dir)?;
    let f = OpenOptions::new().write(true).create(true).truncate(false).mode(0o600).open(dir.join("lock"))?;
    match f.try_lock() {
        Ok(()) => Ok(Some(f)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(e)) => Err(e),
    }
}

/// How long a start waits by itself: the one before may be saving its last.
const WAIT: Duration = Duration::from_secs(8);
const LOOK: Duration = Duration::from_millis(250);

/// The window of a start that cannot go on: who has the folder, or what is
/// wrong with it. It writes nothing.
struct Taken<'a> {
    rows: Vec<String>,
    /// Whether it can go on now.
    look: Box<dyn Fn() -> bool + 'a>,
    begun: Instant,
    free: bool,
    win: Option<crate::Win>,
    shot: Option<String>,
}

/// Waits for the folder in a small window; false when the player gave up.
/// (winit has one event loop a program, so who gets true starts again.)
pub fn wait<T>(el: EventLoop<T>, dir: &Path, shot: Option<String>) -> bool {
    let rows = ["MUME Cockpit is already open.", "", "Two at once would write over each other in", &dir.display().to_string(), "", "Enter   try again", "Esc     close this one"];
    ask(el, &rows, shot, || matches!(lock(dir), Ok(Some(_))))
}
/// The same when the data file cannot be opened (the disk is full, the file is damaged or may not be written).
pub fn no_data<T>(el: EventLoop<T>, file: &Path, why: &str, shot: Option<String>) -> bool {
    let rows = ["MUME Cockpit cannot open its data.", "", why, "", &file.display().to_string(), "It is left as it is.", "", "Enter   try again", "Esc     close"];
    ask(el, &rows, shot, || crate::store::opens(file).is_ok())
}
fn ask<T>(el: EventLoop<T>, rows: &[&str], shot: Option<String>, look: impl Fn() -> bool) -> bool {
    let rows = rows.iter().map(|r| r.to_string()).collect();
    let mut w = Taken { rows, look: Box::new(look), begun: Instant::now(), free: false, win: None, shot };
    el.run_app(&mut w).expect("event loop");
    w.free
}

impl Taken<'_> {
    fn look(&mut self, el: &ActiveEventLoop) {
        self.free = (self.look)();
        if self.free {
            el.exit();
        }
    }
    fn draw(&mut self) {
        let Some(w) = &mut self.win else { return };
        let s = w.window.inner_size();
        let rows: Vec<&str> = self.rows.iter().map(String::as_str).collect();
        crate::notice(&mut w.gfx, s.width as f32, s.height as f32, &rows);
        w.show();
        if let Some(path) = self.shot.take() {
            w.picture(&path);
            std::process::exit(0);
        }
        w.swap();
    }
}

impl<T: 'static> ApplicationHandler<T> for Taken<'_> {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() {
            return;
        }
        // Some compositors keep the size it is made with: near enough before the font is known.
        let wide = self.rows.iter().map(|r| r.chars().count()).max().unwrap_or(0).max(48) + 8;
        let high = self.rows.len() + 4;
        let attrs = Window::default_attributes().with_title(self.rows[0].trim_end_matches('.')).with_inner_size(winit::dpi::LogicalSize::new(wide as f64 * 10.0, high as f64 * 20.0)).with_resizable(false);
        let win = crate::first_window(el, attrs, "taken").0;
        let Cell { w, h, .. } = win.gfx.cell;
        let _ = win.window.request_inner_size(winit::dpi::PhysicalSize::new(w * wide as f32, h * high as f32));
        self.win = Some(win);
        self.draw();
        el.set_control_flow(ControlFlow::WaitUntil(Instant::now() + LOOK));
    }
    fn new_events(&mut self, el: &ActiveEventLoop, cause: StartCause) {
        if matches!(cause, StartCause::ResumeTimeReached { .. }) {
            self.look(el);
            el.set_control_flow(if self.begun.elapsed() < WAIT { ControlFlow::WaitUntil(Instant::now() + LOOK) } else { ControlFlow::Wait });
        }
    }
    fn window_event(&mut self, el: &ActiveEventLoop, _: WindowId, ev: WindowEvent) {
        match ev {
            WindowEvent::CloseRequested => el.exit(),
            WindowEvent::Resized(s) => {
                if let Some(w) = &self.win {
                    w.resize(s);
                }
                self.draw();
            }
            WindowEvent::RedrawRequested => self.draw(),
            WindowEvent::KeyboardInput { event, .. } if event.state == ElementState::Pressed => match event.logical_key {
                Key::Named(NamedKey::Enter) => self.look(el),
                Key::Named(NamedKey::Escape) => el.exit(),
                _ => {}
            },
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mode(p: &Path) -> u32 {
        std::fs::metadata(p).unwrap().permissions().mode() & 0o777
    }
    pub fn trial(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn one_start_at_a_time_has_the_folder() {
        let d = trial("lock");
        let first = lock(&d).unwrap();
        assert!(first.is_some());
        assert!(lock(&d).unwrap().is_none());
        drop(first);
        assert!(lock(&d).unwrap().is_some());
        std::fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn copies_are_the_owners_alone() {
        let d = trial("modes");
        std::fs::create_dir_all(d.join("old/profiles")).unwrap();
        std::fs::write(d.join("old/items.json"), "x").unwrap();
        for (p, m) in [("old", 0o755), ("old/items.json", 0o644)] {
            std::fs::set_permissions(d.join(p), Permissions::from_mode(m)).unwrap();
        }
        close_to_others(&d).unwrap();
        assert_eq!((mode(&d), mode(&d.join("old")), mode(&d.join("old/profiles")), mode(&d.join("old/items.json"))), (0o700, 0o700, 0o700, 0o600));
        replace(&d.join("new/profiles/a.tin"), "a", true).unwrap();
        assert_eq!((mode(&d.join("new")), mode(&d.join("new/profiles")), mode(&d.join("new/profiles/a.tin"))), (0o700, 0o700, 0o600));
        // Into the player's own folder: the file is private, the folder as it was.
        std::fs::create_dir(d.join("theirs")).unwrap();
        std::fs::set_permissions(d.join("theirs"), Permissions::from_mode(0o755)).unwrap();
        write(&d.join("theirs/runs.gz"), b"r", true).unwrap();
        assert_eq!((mode(&d.join("theirs")), mode(&d.join("theirs/runs.gz"))), (0o755, 0o600));
        std::fs::remove_dir_all(d).unwrap();
    }
}
