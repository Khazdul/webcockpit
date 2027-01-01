//! The folder that the installer made, and a new version's way into it.
//!
//! In it: `mumecockpit.exe` and the files it reads, in a folder with its version's number, so that
//! two versions stand side by side and one name decides which is in place. A new version comes as a
//! zip of the two. The one before is `mumecockpit.before.exe`.

use std::io;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use windows::Win32::System::Threading::CREATE_NO_WINDOW;

const ASSETS: &str = "assets-";
const BEFORE: &str = "mumecockpit.before.exe";
/// What was in place and still ran when it was put away.
const GONE: &str = "mumecockpit.gone";

pub fn myself() -> io::Result<Command> {
    std::env::current_exe().map(Command::new)
}

/// The program's file, when it lies where the installer put it (the installer leaves its own way out beside it).
/// Windows says the name it was started by, also when the file has another since.
fn installed() -> Option<PathBuf> {
    std::env::current_exe().ok().filter(|p| p.with_file_name("unins000.exe").is_file())
}

pub fn update_to() -> Option<Result<PathBuf, String>> {
    let file = installed()?;
    let trial = file.with_file_name("may-write~");
    let may = std::fs::write(&trial, "").and_then(|()| std::fs::remove_file(&trial));
    Some(may.map(|()| file.with_file_name("update.zip")).map_err(|e| format!("{} may not be written: {e}", file.parent().unwrap_or(&file).display())))
}
pub fn update_put(new: &Path) -> io::Result<()> {
    put(&installed().ok_or_else(none)?, new)
}
pub fn update_back() -> io::Result<()> {
    back(&installed().ok_or_else(none)?)
}
fn none() -> io::Error {
    io::Error::other("not where the installer puts it")
}

/// Windows's own `tar` (since 2018), which reads zip.
fn unpack(zip: &Path, to: &Path) -> io::Result<()> {
    let tar = PathBuf::from(std::env::var_os("SystemRoot").unwrap_or("C:\\Windows".into())).join("System32\\tar.exe");
    let done = Command::new(tar).arg("-xf").arg(zip).arg("-C").arg(to).creation_flags(CREATE_NO_WINDOW.0).output()?;
    if done.status.success() { Ok(()) } else { Err(io::Error::other(format!("tar: {}", String::from_utf8_lossy(&done.stderr).trim()))) }
}

/// `new` gets `file`'s name. What had it may be running: such a file can be renamed, and not always replaced.
fn swap(new: &Path, file: &Path) -> io::Result<()> {
    if std::fs::rename(new, file).is_ok() {
        return Ok(());
    }
    let gone = (0..).map(|n| file.with_file_name(format!("{GONE}{n}.exe"))).find(|p| !p.exists()).expect("a free name");
    std::fs::rename(file, &gone)?;
    std::fs::rename(new, file).inspect_err(|_| _ = std::fs::rename(&gone, file))?;
    let _ = std::fs::remove_file(gone);
    Ok(())
}

fn put(file: &Path, zip: &Path) -> io::Result<()> {
    let dir = file.parent().ok_or_else(none)?;
    let new = dir.join("new~");
    if new.exists() {
        std::fs::remove_dir_all(&new)?;
    }
    std::fs::create_dir(&new)?;
    let done = place(file, dir, zip, &new);
    let _ = std::fs::remove_dir_all(&new);
    if done.is_ok() {
        let _ = std::fs::remove_file(zip);
    }
    done
}
fn place(file: &Path, dir: &Path, zip: &Path, new: &Path) -> io::Result<()> {
    unpack(zip, new)?;
    let program = new.join("mumecockpit.exe");
    let named = |d: &Path| -> io::Result<Vec<PathBuf>> { Ok(std::fs::read_dir(d)?.flatten().map(|e| e.path()).filter(|p| p.is_dir() && p.file_name().is_some_and(|n| n.to_string_lossy().starts_with(ASSETS))).collect()) };
    let assets = named(new)?;
    let ([assets], true) = (&assets[..], program.is_file()) else { return Err(io::Error::other("it is not a version of this app")) };
    // A new version's files hurt nobody before its program is in place.
    let theirs = dir.join(assets.file_name().ok_or_else(none)?);
    if theirs.exists() {
        std::fs::remove_dir_all(&theirs)?;
    }
    std::fs::rename(assets, &theirs)?;
    let (kept, half) = (dir.join(BEFORE), dir.join("before~"));
    let _ = std::fs::remove_file(&half);
    std::fs::hard_link(file, &half).or_else(|_| std::fs::copy(file, &half).map(drop))?;
    swap(&half, &kept)?;
    swap(&program, file)?;
    // Of those there were, only this version's and the new one's are still for something.
    let mine = dir.join(format!("{ASSETS}{}", version(&kept).unwrap_or_default()));
    if mine.is_dir() {
        for old in named(dir)?.iter().filter(|p| **p != theirs && **p != mine) {
            let _ = std::fs::remove_dir_all(old);
        }
    }
    sweep(dir);
    Ok(())
}
/// (What it says itself: the app's number is not known here.)
fn version(program: &Path) -> Option<String> {
    let said = Command::new(program).arg("--version").creation_flags(CREATE_NO_WINDOW.0).output().ok()?;
    Some(String::from_utf8(said.stdout).ok()?.trim().into())
}
/// (Those that run still stay for the next time.)
fn sweep(dir: &Path) {
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if e.file_name().to_string_lossy().starts_with(GONE) {
            let _ = std::fs::remove_file(e.path());
        }
    }
}

fn back(file: &Path) -> io::Result<()> {
    let kept = file.with_file_name(BEFORE);
    if !kept.is_file() {
        return Err(io::Error::other("no version before is kept"));
    }
    swap(&kept, file)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The program in place runs all the time, as it does when the app updates itself.
    #[test]
    fn a_new_version_takes_the_place_and_the_one_before_comes_back() {
        let d = std::env::temp_dir().join(format!("mumecockpit test å {}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        let (file, make) = (d.join("mumecockpit.exe"), d.join("make"));
        std::fs::create_dir_all(d.join("assets-1")).unwrap();
        let system = PathBuf::from(std::env::var_os("SystemRoot").unwrap()).join("System32");
        std::fs::copy(system.join("ping.exe"), &file).unwrap();
        let run = || Command::new(&file).args(["-n", "60", "127.0.0.1"]).stdout(std::process::Stdio::null()).spawn().unwrap();
        let is = |p: &Path, name: &str| std::fs::read(p).unwrap() == std::fs::read(system.join(name)).unwrap();
        let zip = |name: &str, version: &str| {
            let _ = std::fs::remove_dir_all(&make);
            std::fs::create_dir_all(make.join(format!("assets-{version}/fonts"))).unwrap();
            std::fs::write(make.join(format!("assets-{version}/fonts/a")), version).unwrap();
            std::fs::copy(system.join(name), make.join("mumecockpit.exe")).unwrap();
            let z = d.join("update.zip");
            let made = Command::new(system.join("tar.exe")).args(["-a", "-cf"]).arg(&z).arg("-C").arg(&make).args(["mumecockpit.exe", &format!("assets-{version}")]).status().unwrap();
            assert!(made.success());
            z
        };
        let mut one = run();
        put(&file, &zip("where.exe", "2")).unwrap();
        assert!(is(&file, "where.exe") && is(&d.join(BEFORE), "ping.exe"));
        assert_eq!(std::fs::read_to_string(d.join("assets-2/fonts/a")).unwrap(), "2");
        assert!(d.join("assets-1").is_dir() && !d.join("new~").exists() && !d.join("update.zip").exists());
        back(&file).unwrap();
        assert!(is(&file, "ping.exe") && back(&file).is_err());
        one.kill().unwrap();
        one.wait().unwrap();
        // The one that is taken back runs too.
        let mut two = run();
        put(&file, &zip("where.exe", "3")).unwrap();
        back(&file).unwrap();
        assert!(is(&file, "ping.exe"));
        // Not one of ours: nothing is changed.
        std::fs::write(d.join("update.zip"), "no zip").unwrap();
        assert!(put(&file, &d.join("update.zip")).is_err() && is(&file, "ping.exe"));
        two.kill().unwrap();
        two.wait().unwrap();
        std::fs::remove_dir_all(d).unwrap();
    }
}
