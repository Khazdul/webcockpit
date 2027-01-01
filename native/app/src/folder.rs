//! The app's folder: one start of the app at a time has it, and what holds
//! private things is the owner's alone.

use crate::gfx::Cell;
use crate::system;
use std::fs::{File, OpenOptions, TryLockError};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
use winit::application::ApplicationHandler;
use winit::event::{ElementState, StartCause, WindowEvent};
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::keyboard::{Key, NamedKey};
use winit::window::{Window, WindowId};

/// A start that tries the app out, and nobody plays.
pub fn is_check(args: &[String]) -> bool {
    ["--play", "--shot", "--trace", "--speed", "--marks", "--size", "--tcp"].iter().any(|c| args.iter().any(|a| a == c))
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
        return Err(format!("a check (--play, --shot, --trace, --speed, --marks, --size, --tcp) needs a folder of its own: --dir, and not {}", usual.display()));
    }
    Ok(given.unwrap_or(usual))
}

/// Where copies lie that can be made again: the system's own place for them, or within `--dir` when it is given.
pub fn cache(args: &[String], dir: &Path) -> PathBuf {
    if args.iter().any(|a| a == "--dir") { dir.join("cache") } else { system::cache_folder() }
}

/// New folders are for the owner's eyes only; those that are there stay as they are.
pub fn make(dir: &Path) -> io::Result<()> {
    system::make_private(dir)
}
pub fn private_file(path: &Path) -> io::Result<File> {
    system::private(OpenOptions::new().write(true).create(true).truncate(true)).open(path)
}

/// Writes beside the file first, then moves it over: a crash never leaves
/// half. `private`: nobody else on the machine reads it.
pub fn replace(path: &Path, text: &str, private: bool) -> io::Result<()> {
    let dir = path.parent().expect("a folder");
    if private { make(dir)? } else { std::fs::create_dir_all(dir)? }
    write(path, text.as_bytes(), private)
}
/// What may be lost with the machine's power, and is written while one plays: nobody waits for the disk.
pub fn replace_soon(path: &Path, text: &str) -> io::Result<()> {
    make(path.parent().expect("a folder"))?;
    put(path, text.as_bytes(), true, false)
}
/// The same into a folder that is there, which is left as it is.
pub fn write(path: &Path, text: &[u8], private: bool) -> io::Result<()> {
    put(path, text, private, true)
}
fn put(path: &Path, text: &[u8], private: bool, sync: bool) -> io::Result<()> {
    let tmp = path.with_extension("new~");
    let mut f = if private { private_file(&tmp)? } else { File::create(&tmp)? };
    f.write_all(text)?;
    if sync {
        f.sync_all()?;
    }
    std::fs::rename(tmp, path)
}

/// Copies of the account made before they were private (tells lie in them).
pub fn close_to_others(dir: &Path) -> io::Result<()> {
    system::close_to_others(dir)?;
    for e in std::fs::read_dir(dir)?.flatten() {
        match e.file_type()? {
            t if t.is_dir() => close_to_others(&e.path())?,
            t if t.is_file() => system::close_to_others(&e.path())?,
            _ => {} // a link leads out of here
        }
    }
    Ok(())
}

/// The folder is this start's while the file lives. The system lets go of it
/// when the program ends, however it ends, or starts itself again (`exec`).
pub fn lock(dir: &Path) -> io::Result<Option<File>> {
    make(dir)?;
    let f = system::private(OpenOptions::new().write(true).create(true).truncate(false)).open(dir.join("lock"))?;
    match f.try_lock() {
        Ok(()) => Ok(Some(f)),
        Err(TryLockError::WouldBlock) => Ok(None),
        Err(TryLockError::Error(e)) => Err(e),
    }
}

/// `open` in the folder: the app has begun and has not ended in order. One
/// that is there at a start is from a run that crashed, was killed or lost its power.
pub fn begin(dir: &Path) {
    if let Err(e) = private_file(&dir.join("open")) {
        crate::log::say(&format!("open: {e}"));
    }
}
pub fn ended_badly(dir: &Path) -> bool {
    dir.join("open").exists()
}
/// Everything is saved.
pub fn end(dir: &Path) {
    let _ = std::fs::remove_file(dir.join("open"));
}

/// The newest of the daily copies of the account (core/backup.ts): the folders are named by their day, and one is whole when it has its list.
fn newest_copy(dir: &Path) -> Option<PathBuf> {
    std::fs::read_dir(dir.join("backup")).ok()?.flatten().map(|e| e.path()).filter(|p| p.join("items.json").is_file()).max()
}

/// So many days' copies of an account are kept (the owner, 2026-12-27).
const COPIES: usize = 7;

/// A copy's day and account, when the name is one that core/backup.ts gives: `2026-12-27-ole`.
fn copy_name(name: &str) -> Option<(&str, &str)> {
    let (day, rest) = name.split_at_checked(10)?;
    let n = |r: std::ops::Range<usize>| day[r].parse::<u32>().ok();
    let form = day.bytes().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == b'-' } else { c.is_ascii_digit() });
    let real = form && (1..=12).contains(&n(5..7)?) && (1..=31).contains(&n(8..10)?);
    let account = rest.strip_prefix('-')?;
    (real && !account.is_empty()).then_some((day, account))
}
/// Takes away the copy `dir`, if there is nothing in it but what the app puts there; else it stays whole.
/// The list goes first: what is left of one half gone is not taken for a copy.
fn drop_copy(dir: &Path) -> io::Result<bool> {
    let ours = |e: &std::fs::DirEntry, name: fn(&str) -> bool| e.file_type().is_ok_and(|t| t.is_file()) && e.file_name().to_str().is_some_and(name);
    let profiles = dir.join("profiles");
    for e in std::fs::read_dir(dir)? {
        let e = e?;
        let folder = e.file_name() == "profiles" && e.file_type()?.is_dir();
        if !folder && !ours(&e, |n| n == "items.json" || n == "items.new~") {
            return Ok(false);
        }
    }
    let has = profiles.is_dir();
    if has {
        for e in std::fs::read_dir(&profiles)? {
            if !ours(&e?, |n| n.ends_with(".tin") || n.ends_with(".new~")) {
                return Ok(false);
            }
        }
    }
    for f in ["items.json", "items.new~"] {
        match std::fs::remove_file(dir.join(f)) {
            Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
            _ => {}
        }
    }
    if has {
        for e in std::fs::read_dir(&profiles)? {
            std::fs::remove_file(e?.path())?;
        }
        std::fs::remove_dir(&profiles)?;
    }
    // (Only when it is empty: what came there meanwhile is not ours.)
    std::fs::remove_dir(dir)?;
    Ok(true)
}
/// `new` (`2026-12-27-ole`) is whole and on the disk: of the same account's copies the newest days stay, it among them, and
/// older ones go. Days that have not come yet (the clock was ahead) are neither counted nor touched. Other accounts' are left alone.
/// How many went.
pub fn tidy_copies(backup: &Path, new: &str) -> io::Result<usize> {
    let Some((today, account)) = copy_name(new) else { return Ok(0) };
    if !backup.join(new).join("items.json").is_file() {
        return Ok(0);
    }
    // (Its names too are on the disk before anything goes. Windows opens no folder, and has no such call.)
    for at in [backup.join(new).join("profiles"), backup.join(new), backup.into()] {
        if let Ok(f) = File::open(at) {
            f.sync_all()?;
        }
    }
    let mut days = vec![]; // whole, newest first
    let mut all = vec![];
    for e in std::fs::read_dir(backup)? {
        let e = e?;
        // (A link is somebody's own.)
        if !e.file_type()?.is_dir() {
            continue;
        }
        let Ok(name) = e.file_name().into_string() else { continue };
        match copy_name(&name) {
            Some((day, whose)) if whose == account && day <= today => {
                if e.path().join("items.json").is_file() {
                    days.push(day.to_string());
                }
                all.push((day.to_string(), e.path()));
            }
            _ => {}
        }
    }
    days.sort_by(|a, b| b.cmp(a));
    let Some(oldest) = days.get(COPIES - 1) else { return Ok(0) };
    let mut gone = 0;
    for (_, path) in all.iter().filter(|(day, _)| day < oldest) {
        match drop_copy(path) {
            Ok(true) => gone += 1,
            Ok(false) => {} // the player has put something in it
            Err(e) => crate::log::say(&format!("backup: an old copy could not be taken away: {e}")),
        }
    }
    Ok(gone)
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
    /// The key that goes on without a look, if there is one, and whether it was pressed.
    anyway: Option<bool>,
    win: Option<crate::Win>,
    shot: Option<String>,
}

/// Waits for the folder in a small window; false when the player gave up.
/// (winit has one event loop a program, so who gets true starts again.)
pub fn wait<T>(el: EventLoop<T>, dir: &Path, shot: Option<String>) -> bool {
    let rows = ["MUME Cockpit is already open.", "", "Two at once would write over each other in", &dir.display().to_string(), "", "Enter   try again", "Esc     close this one"];
    ask(el, &rows, shot, false, || matches!(lock(dir), Ok(Some(_)))).0
}
/// The same when the data file cannot be opened (the disk is full, the file is damaged or may not be written).
pub fn no_data<T>(el: EventLoop<T>, file: &Path, why: &str, shot: Option<String>) -> bool {
    let rows = ["MUME Cockpit cannot open its data.", "", why, "", &file.display().to_string(), "It is left as it is.", "", "Enter   try again", "Esc     close"];
    with_copy(file, &rows, |rows| ask(el, rows, shot, false, || crate::store::opens(file).is_ok()).0)
}
/// The same when it opens and is damaged further in. The second: open it as it is.
/// (The damage may lie in an old run that nobody reads.)
pub fn damaged<T>(el: EventLoop<T>, file: &Path, shot: Option<String>) -> (bool, bool) {
    let rows = ["MUME Cockpit cannot read all of its data.", "", "A part of the file is damaged:", &file.display().to_string(), "It is left as it is.", "", "Enter   try again", "O       open it anyway: the app may close when it reads that part", "Esc     close"];
    with_copy(file, &rows, |rows| ask(el, rows, shot, true, || crate::store::sound(file).is_ok()))
}
/// `rows` with where the newest copy of the account is, above the keys.
fn with_copy<R>(file: &Path, rows: &[&str], then: impl FnOnce(&[&str]) -> R) -> R {
    let copy = file.parent().and_then(newest_copy).map(|p| p.display().to_string());
    let mut rows = rows.to_vec();
    if let Some(c) = &copy {
        let at = rows.iter().position(|r| r.starts_with("Enter")).unwrap_or(rows.len());
        rows.splice(at..at, ["The newest copy of your account is in", c, ""]);
    }
    then(&rows)
}
fn ask<T>(el: EventLoop<T>, rows: &[&str], shot: Option<String>, anyway: bool, look: impl Fn() -> bool) -> (bool, bool) {
    let rows = rows.iter().map(|r| r.to_string()).collect();
    let mut w = Taken { rows, look: Box::new(look), begun: Instant::now(), free: false, anyway: anyway.then_some(false), win: None, shot };
    el.run_app(&mut w).expect("event loop");
    (w.free, w.anyway == Some(true))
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
                Key::Character(c) if self.anyway.is_some() && c.eq_ignore_ascii_case("o") => {
                    self.anyway = Some(true);
                    el.exit();
                }
                _ => {}
            },
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    fn mode(p: &Path) -> u32 {
        use std::os::unix::fs::PermissionsExt;
        std::fs::metadata(p).unwrap().permissions().mode() & 0o777
    }
    pub fn trial(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    #[test]
    fn copies_lie_in_the_systems_place_or_in_the_folder_that_is_named() {
        let args = |a: &[&str]| a.iter().map(|a| a.to_string()).collect::<Vec<_>>();
        let d = Path::new("/x/y");
        assert_eq!(cache(&args(&["--dir", "/x/y"]), d), d.join("cache"));
        assert_eq!(cache(&args(&["--enter"]), d), system::cache_folder());
        assert!(system::cache_folder() != system::players_folder());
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
    fn a_run_that_ended_badly_leaves_its_mark_and_the_newest_whole_copy_is_found() {
        let d = trial("open");
        assert_eq!(newest_copy(&d), None);
        for n in ["2026-12-20-Ole", "2026-12-22-Ole", "2026-12-23-Ole"] {
            make(&d.join("backup").join(n)).unwrap();
        }
        assert_eq!(newest_copy(&d), None);
        for n in ["2026-12-20-Ole", "2026-12-22-Ole"] {
            std::fs::write(d.join("backup").join(n).join("items.json"), "{}").unwrap();
        }
        assert_eq!(newest_copy(&d), Some(d.join("backup/2026-12-22-Ole")));
        assert!(!ended_badly(&d));
        begin(&d);
        assert!(ended_badly(&d));
        end(&d);
        assert!(!ended_badly(&d));
        std::fs::remove_dir_all(d).unwrap();
    }

    /// A whole copy, as core/backup.ts leaves it.
    fn copy(backup: &Path, name: &str) {
        make(&backup.join(name).join("profiles")).unwrap();
        std::fs::write(backup.join(name).join("profiles/default.tin"), "#nop").unwrap();
        std::fs::write(backup.join(name).join("items.json"), "{}").unwrap();
    }
    fn names(backup: &Path) -> Vec<String> {
        let mut n: Vec<_> = std::fs::read_dir(backup).unwrap().map(|e| e.unwrap().file_name().into_string().unwrap()).collect();
        n.sort();
        n
    }

    #[test]
    fn a_copys_name_is_a_day_and_an_account_and_nothing_else_is_one() {
        assert_eq!(copy_name("2026-12-27-ole"), Some(("2026-12-27", "ole")));
        assert_eq!(copy_name("2026-12-27-2026-12-26-x"), Some(("2026-12-27", "2026-12-26-x")));
        for n in ["", "ole", "2026-12-27", "2026-12-27-", "2026-13-01-ole", "2026-00-10-ole", "2026-12-32-ole", "2026-1-01-ole", "20261227-ole", "2026-12-27_ole", "+026-12-27-ole", "2026-12-2å-ole", "x2026-12-27-ole"] {
            assert_eq!(copy_name(n), None, "{n}");
        }
    }

    #[test]
    fn the_seven_newest_days_of_an_account_stay_and_nothing_else_is_touched() {
        let d = trial("tidy");
        for i in 1..=20 {
            copy(&d, &format!("2026-12-{i:02}-ole"));
        }
        // Not whole: an old one goes with the old, a newer stays and is not counted.
        for n in ["2026-12-05-ole", "2026-12-16-ole"] {
            std::fs::remove_file(d.join(n).join("items.json")).unwrap();
        }
        // Another account's, one whose name only ends alike, and the player's own things.
        let others = ["2026-12-01-borin", "2026-12-01-x-ole", "2026-12-01-Ole2", "2026-12-01-ole.old", "2026-12-01-ole (copy)", "ole", "2026-99-01-ole"];
        for n in others {
            copy(&d, n);
        }
        std::fs::write(d.join("2026-11-01-ole"), "a file with such a name").unwrap();
        std::fs::write(d.join("2026-12-02-ole/mine.txt"), "x").unwrap();
        std::fs::write(d.join("2026-12-03-ole/profiles/mine.txt"), "x").unwrap();
        make(&d.join("2026-12-04-ole/profiles/more")).unwrap();
        assert_eq!(tidy_copies(&d, "2026-12-20-ole").unwrap(), 12 - 3);
        let mut want: Vec<String> = [13, 14, 15, 16, 17, 18, 19, 20, 2, 3, 4].iter().map(|i| format!("2026-12-{i:02}-ole")).collect();
        want.extend(others.map(String::from));
        want.push("2026-11-01-ole".into());
        want.sort();
        assert_eq!(names(&d), want);
        // What the player has added to is whole still.
        assert!(d.join("2026-12-02-ole/items.json").is_file() && d.join("2026-12-03-ole/profiles/default.tin").is_file());
        assert_eq!(tidy_copies(&d, "2026-12-20-ole").unwrap(), 0);
        std::fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn fewer_than_seven_all_stay_and_none_goes_before_the_new_one_is_whole() {
        let d = trial("few");
        for i in 1..=6 {
            copy(&d, &format!("2026-12-{i:02}-ole"));
        }
        // (One that is not whole does not make it seven.)
        make(&d.join("2026-11-30-ole")).unwrap();
        assert_eq!((tidy_copies(&d, "2026-12-06-ole").unwrap(), names(&d).len()), (0, 7));
        copy(&d, "2026-12-07-ole");
        // The eighth is being made: nothing goes.
        make(&d.join("2026-12-08-ole/profiles")).unwrap();
        assert_eq!((tidy_copies(&d, "2026-12-08-ole").unwrap(), names(&d).len()), (0, 9));
        copy(&d, "2026-12-08-ole");
        assert_eq!(tidy_copies(&d, "2026-12-08-ole").unwrap(), 2);
        assert_eq!(names(&d)[0], "2026-12-02-ole");
        assert_eq!(tidy_copies(&d, "nonsense").unwrap(), 0);
        std::fs::remove_dir_all(d).unwrap();
    }

    #[test]
    fn a_clock_that_was_wrong_costs_no_copy_of_the_days_that_were_right() {
        let d = trial("clock");
        for i in 1..=7 {
            copy(&d, &format!("2026-12-{i:02}-ole"));
        }
        // Set back: the new one is the oldest of all, and stays with the rest.
        copy(&d, "1970-01-01-ole");
        assert_eq!((tidy_copies(&d, "1970-01-01-ole").unwrap(), names(&d).len()), (0, 8));
        // Right again: it is what goes.
        copy(&d, "2026-12-08-ole");
        assert_eq!(tidy_copies(&d, "2026-12-08-ole").unwrap(), 2);
        assert_eq!(names(&d)[0], "2026-12-02-ole");
        // Seven made while it was ahead do not push out those of the days that come after.
        for i in 1..=7 {
            copy(&d, &format!("2031-01-{i:02}-ole"));
        }
        for i in 9..=10 {
            copy(&d, &format!("2026-12-{i:02}-ole"));
            tidy_copies(&d, &format!("2026-12-{i:02}-ole")).unwrap();
        }
        assert_eq!((names(&d)[0].as_str(), names(&d).len()), ("2026-12-04-ole", 14));
        std::fs::remove_dir_all(d).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn a_link_among_the_copies_is_left_with_what_it_leads_to() {
        let d = trial("links");
        let mine = trial("links-mine");
        copy(&mine, "2026-12-01-ole");
        for i in 2..=9 {
            copy(&d, &format!("2026-12-{i:02}-ole"));
        }
        std::os::unix::fs::symlink(mine.join("2026-12-01-ole"), d.join("2026-12-01-ole")).unwrap();
        // One that leads out from within a copy.
        std::fs::remove_dir_all(d.join("2026-12-02-ole/profiles")).unwrap();
        std::os::unix::fs::symlink(mine.join("2026-12-01-ole/profiles"), d.join("2026-12-02-ole/profiles")).unwrap();
        assert_eq!(tidy_copies(&d, "2026-12-09-ole").unwrap(), 0);
        assert!(mine.join("2026-12-01-ole/profiles/default.tin").is_file());
        assert_eq!(names(&d).len(), 9);
        std::fs::remove_dir_all(d).unwrap();
        std::fs::remove_dir_all(mine).unwrap();
    }

    #[cfg(unix)] // (what a right is differs)
    #[test]
    fn copies_are_the_owners_alone() {
        use std::{fs::Permissions, os::unix::fs::PermissionsExt};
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
