//! "MUME Cockpit.app", the folder this program lies in, which a new version takes the place of. What comes
//! is the new folder as a .zip (package/build.sh). (The running version reads its fonts and its map by their
//! place: from the new one, for the moments until it is started again.)

use std::ffi::CString;
use std::io;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

const PROGRAM: &str = "Contents/MacOS/mumecockpit";

/// The app's folder, when this program is in one that is ours.
fn app() -> Option<PathBuf> {
    app_of(&std::env::current_exe().ok()?)
}
fn app_of(program: &Path) -> Option<PathBuf> {
    let app = program.ancestors().nth(3)?;
    let ours = app.join(PROGRAM) == program && std::fs::read_to_string(app.join("Contents/Info.plist")).is_ok_and(|t| t.contains("<string>com.mumecockpit.desktop</string>"));
    ours.then(|| app.into())
}
/// A name beside it: `.<name>.<end>`.
fn beside(app: &Path, end: &str) -> PathBuf {
    let name = app.file_name().unwrap_or_default().to_string_lossy();
    app.with_file_name(format!(".{name}.{end}"))
}

pub fn myself() -> io::Result<Command> {
    // SAFETY: only marks what is open; it is closed when another program begins.
    unsafe {
        for n in 3..libc::getdtablesize().min(10_240) {
            libc::fcntl(n, libc::F_SETFD, libc::FD_CLOEXEC);
        }
    }
    // (Its place's own path, so whatever `put` has laid there.)
    std::env::current_exe().map(Command::new)
}

fn path(p: &Path) -> io::Result<CString> {
    CString::new(p.as_os_str().as_encoded_bytes()).map_err(io::Error::other)
}

pub fn update_to() -> Option<Result<PathBuf, String>> {
    let app = app()?;
    let dir = app.parent()?;
    // (An app that is opened where it was downloaded is run by macOS from a hidden copy that cannot be written.)
    let write = |p: &Path| path(p).is_ok_and(|p| unsafe { libc::access(p.as_ptr(), libc::W_OK | libc::X_OK) } == 0);
    let lent = app.components().any(|c| c.as_os_str() == "AppTranslocation") || dir.starts_with("/Volumes");
    Some(if !lent && write(dir) && write(&app) { Ok(beside(&app, "new")) } else { Err("the app has to lie in Applications (move it there), and you must be allowed to change it".into()) })
}

pub fn update_put(new: &Path) -> io::Result<()> {
    put(&app().ok_or_else(none)?, new)
}
pub fn update_back() -> io::Result<()> {
    back(&app().ok_or_else(none)?)
}
fn none() -> io::Error {
    io::Error::other("not an app of ours")
}

/// Whether it was there or not.
fn remove(p: &Path) -> io::Result<()> {
    match std::fs::remove_dir_all(p) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}
/// The two change places in one step; on a disk that cannot (not Apple's own), in three.
fn change(a: &Path, b: &Path) -> io::Result<()> {
    let (from, to) = (path(a)?, path(b)?);
    // SAFETY: two paths that end.
    if unsafe { libc::renamex_np(from.as_ptr(), to.as_ptr(), libc::RENAME_SWAP) } == 0 {
        return Ok(());
    }
    let aside = beside(a, "aside");
    remove(&aside)?;
    std::fs::rename(a, &aside)?;
    if let Err(e) = std::fs::rename(b, a) {
        std::fs::rename(&aside, a)?;
        return Err(e);
    }
    std::fs::rename(aside, b)
}

fn put(app: &Path, new: &Path) -> io::Result<()> {
    let half = beside(app, "half");
    remove(&half)?;
    let done = (|| {
        let out = Command::new("/usr/bin/ditto").args(["-x", "-k"]).arg(new).arg(&half).stdin(Stdio::null()).output()?;
        if !out.status.success() {
            return Err(io::Error::other(format!("ditto: {}", String::from_utf8_lossy(&out.stderr).trim())));
        }
        let mut inside = std::fs::read_dir(&half)?.filter_map(|e| Some(e.ok()?.path())).filter(|p| p.join(PROGRAM).is_file());
        let fresh = inside.next().ok_or_else(|| io::Error::other("there is no app in what came"))?;
        change(app, &fresh)?;
        // From here the new one is in place, and `fresh` is the one before.
        let kept = beside(app, "before");
        remove(&kept)?;
        std::fs::rename(&fresh, kept)
    })();
    let _ = remove(&half);
    done?;
    let _ = std::fs::remove_file(new);
    Ok(())
}
fn back(app: &Path) -> io::Result<()> {
    let kept = beside(app, "before");
    if !kept.join(PROGRAM).is_file() {
        return Err(io::Error::other("no version before is kept"));
    }
    change(app, &kept)?;
    remove(&kept)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_new_app_takes_the_place_and_the_one_before_comes_back() {
        let d = std::env::temp_dir().canonicalize().unwrap().join(format!("mumecockpit-test-{}-package", std::process::id()));
        let make = |app: &Path, n: &str| {
            std::fs::create_dir_all(app.join("Contents/MacOS")).unwrap();
            std::fs::write(app.join(PROGRAM), n).unwrap();
            std::fs::write(app.join("Contents/Info.plist"), "<string>com.mumecockpit.desktop</string>").unwrap();
        };
        // (Renamed by the player.)
        let app = d.join("Å b.app");
        make(&app, "1");
        assert_eq!(app_of(&app.join(PROGRAM)), Some(app.clone()));
        assert_eq!(app_of(&d.join("target/release/mumecockpit")), None);
        let read = |p: &Path| std::fs::read_to_string(p.join(PROGRAM)).unwrap();
        for n in ["2", "3"] {
            let other = d.join("made/MUME Cockpit.app");
            make(&other, n);
            assert!(Command::new("/usr/bin/ditto").args(["-c", "-k", "--keepParent"]).arg(&other).arg(beside(&app, "new")).status().unwrap().success());
            std::fs::remove_dir_all(d.join("made")).unwrap();
            put(&app, &beside(&app, "new")).unwrap();
        }
        assert_eq!((read(&app), read(&beside(&app, "before"))), ("3".into(), "2".into()));
        std::fs::write(beside(&app, "new"), "no zip").unwrap();
        assert!(put(&app, &beside(&app, "new")).is_err());
        assert_eq!((read(&app), read(&beside(&app, "before"))), ("3".into(), "2".into()));
        std::fs::remove_file(beside(&app, "new")).unwrap();
        back(&app).unwrap();
        assert_eq!(read(&app), "2");
        assert!(back(&app).is_err());
        assert_eq!((read(&app), std::fs::read_dir(&d).unwrap().count()), ("2".into(), 1));
        std::fs::remove_dir_all(d).unwrap();
    }
}
