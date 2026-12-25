//! The player's folder, who may read it, and the system's fonts.

use std::fs::{DirBuilder, OpenOptions, Permissions};
use std::io;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

pub fn home() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default()
}

pub fn players_folder() -> PathBuf {
    let config = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
    config.unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").expect("HOME")).join(".config")).join("mumecockpit")
}

pub fn cache_folder() -> PathBuf {
    let cache = std::env::var_os("XDG_CACHE_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
    cache.unwrap_or_else(|| home().join(".cache")).join("mumecockpit")
}

pub fn make_private(dir: &Path) -> io::Result<()> {
    DirBuilder::new().recursive(true).mode(0o700).create(dir)
}

pub fn private(options: &mut OpenOptions) -> &mut OpenOptions {
    options.mode(0o600)
}

pub fn close_to_others(path: &Path) -> io::Result<()> {
    let now = std::fs::symlink_metadata(path)?;
    let mode = if now.is_dir() { 0o700 } else { 0o600 };
    if now.permissions().mode() & 0o777 == mode { Ok(()) } else { std::fs::set_permissions(path, Permissions::from_mode(mode)) }
}

pub fn font_with(c: char) -> Option<PathBuf> {
    let want = format!(":charset={:x}:spacing=mono", c as u32);
    let found = std::process::Command::new("fc-match").args(["-f", "%{file}", &want]).output().ok()?;
    String::from_utf8(found.stdout).ok().filter(|p| !p.is_empty()).map(PathBuf::from)
}
