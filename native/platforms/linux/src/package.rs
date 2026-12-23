//! The AppImage this program is in: one file, which a new version takes the place of.

use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

/// The file, when this program runs out of one. (Its two names stay in the environment of whatever an AppImage
/// starts, so a program built here may have another's: only one that lies in the folder it names is ours.)
fn appimage() -> Option<PathBuf> {
    let inside = std::env::var_os("APPDIR").and_then(|d| Path::new(&d).canonicalize().ok())?;
    let me = std::env::current_exe().ok()?.canonicalize().ok()?;
    let file = Path::new(&std::env::var_os("APPIMAGE")?).canonicalize().ok()?;
    (inside != Path::new("/") && me.starts_with(inside) && file.is_file()).then_some(file)
}
/// A name beside the file: `.<name>.<end>`.
fn beside(file: &Path, end: &str) -> PathBuf {
    let name = file.file_name().unwrap_or_default().to_string_lossy();
    file.with_file_name(format!(".{name}.{end}"))
}

pub fn myself() -> io::Result<Command> {
    let Some(file) = appimage() else { return std::env::current_exe().map(Command::new) };
    // The AppImage's own start holds a pipe open in this process, and lets go of the
    // folder it has mounted when the pipe ends: not to be left to the next one.
    // SAFETY: only marks what is open; it is closed when another program begins.
    unsafe { libc::syscall(libc::SYS_close_range, 3, libc::c_uint::MAX, libc::CLOSE_RANGE_CLOEXEC) };
    let mut next = Command::new(file);
    for name in ["APPIMAGE", "APPDIR", "ARGV0", "OWD"] {
        next.env_remove(name);
    }
    Ok(next)
}

fn may_write(dir: &Path) -> bool {
    let Ok(d) = std::ffi::CString::new(dir.as_os_str().as_encoded_bytes()) else { return false };
    // SAFETY: a path that ends.
    unsafe { libc::access(d.as_ptr(), libc::W_OK | libc::X_OK) == 0 }
}

pub fn update_to() -> Option<Result<PathBuf, String>> {
    let file = appimage()?;
    let dir = file.parent()?;
    Some(if may_write(dir) { Ok(beside(&file, "new")) } else { Err(format!("{} may not be written", dir.display())) })
}

pub fn update_put(new: &Path) -> io::Result<()> {
    put(&appimage().ok_or_else(none)?, new)
}
pub fn update_back() -> io::Result<()> {
    let file = appimage().ok_or_else(none)?;
    back(&file)
}
fn none() -> io::Error {
    io::Error::other("not an AppImage")
}

fn put(file: &Path, new: &Path) -> io::Result<()> {
    std::fs::set_permissions(new, std::fs::metadata(file)?.permissions())?;
    let kept = beside(file, "before");
    let half = beside(file, "half");
    let _ = std::fs::remove_file(&half);
    // (A disk without hard links gets a copy.)
    std::fs::hard_link(file, &half).or_else(|_| std::fs::copy(file, &half).map(drop))?;
    std::fs::rename(&half, kept)?;
    std::fs::rename(new, file)
}
fn back(file: &Path) -> io::Result<()> {
    std::fs::rename(beside(file, "before"), file)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    #[test]
    fn a_new_file_takes_the_place_and_the_one_before_comes_back() {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-package", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let file = d.join("Å b.AppImage");
        let read = |p: &Path| std::fs::read_to_string(p).unwrap();
        std::fs::write(&file, "1").unwrap();
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o750)).unwrap();
        for n in ["2", "3"] {
            std::fs::write(beside(&file, "new"), n).unwrap();
            put(&file, &beside(&file, "new")).unwrap();
        }
        assert_eq!((read(&file), read(&beside(&file, "before"))), ("3".into(), "2".into()));
        assert_eq!(std::fs::metadata(&file).unwrap().permissions().mode() & 0o777, 0o750);
        back(&file).unwrap();
        assert_eq!(read(&file), "2");
        assert!(back(&file).is_err());
        assert_eq!((read(&file), std::fs::read_dir(&d).unwrap().count()), ("2".into(), 1));
        std::fs::remove_dir_all(d).unwrap();
    }
}
