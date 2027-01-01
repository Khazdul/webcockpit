//! The player's folder, and the system's fonts.

use std::fs::OpenOptions;
use std::io;
use std::path::{Path, PathBuf};
use windows::Win32::Graphics::DirectWrite::{DWRITE_FACTORY_TYPE_SHARED, DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_NORMAL, DWriteCreateFactory, IDWriteFactory, IDWriteFont, IDWriteFont1, IDWriteFontFile, IDWriteLocalFontFileLoader};
use windows::core::{BOOL, Interface};

pub fn home() -> PathBuf {
    std::env::var_os("USERPROFILE").map(PathBuf::from).unwrap_or_default()
}
/// (The first that is asked for at a start: so this is where a program waits for the one it takes the place of.)
pub fn players_folder() -> PathBuf {
    crate::ending::arrived();
    std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(|| home().join("AppData").join("Roaming")).join("mumecockpit")
}
/// (Local: what is in Roaming follows the player from one machine to the next.)
pub fn cache_folder() -> PathBuf {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| home().join("AppData").join("Local")).join("mumecockpit").join("cache")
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

pub fn font_with(c: char) -> Option<PathBuf> {
    // SAFETY: DirectWrite's own objects, on this thread only.
    unsafe {
        let dw: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED).ok()?;
        let mut all = None;
        dw.GetSystemFontCollection(&mut all, false).ok()?;
        let all = all?;
        let (mut other, mut last) = (None, None);
        // (Some 100 families; Windows keeps what is in them in a service of its own.)
        for i in 0..all.GetFontFamilyCount() {
            let Ok(font) = all.GetFontFamily(i).and_then(|f| f.GetFirstMatchingFont(DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL)) else { continue };
            if !font.HasCharacter(c as u32).is_ok_and(BOOL::as_bool) {
                continue;
            }
            let one_width = font.cast::<IDWriteFont1>().is_ok_and(|f| f.IsMonospacedFont().as_bool());
            if !one_width && other.is_some() {
                continue;
            }
            match file(&font) {
                Some(f) if one_width => return Some(f),
                // (Made for its colours, which are not drawn here: another one's sign is clearer.)
                Some(f) if f.file_name().is_some_and(|n| n.eq_ignore_ascii_case("seguiemj.ttf")) => last = Some(f),
                f => other = f,
            }
        }
        other.or(last)
    }
}

/// The font's file, when it is the first (or only) one in it: the app reads no other.
unsafe fn file(font: &IDWriteFont) -> Option<PathBuf> {
    // SAFETY: as the caller's; `name` has room for the ending 0.
    unsafe {
        let face = font.CreateFontFace().ok()?;
        if face.GetIndex() != 0 {
            return None;
        }
        let (mut n, mut one) = (1, [None::<IDWriteFontFile>]);
        face.GetFiles(&mut n, Some(one.as_mut_ptr())).ok()?;
        let one = one[0].take()?;
        let (mut key, mut size) = (std::ptr::null_mut(), 0);
        one.GetReferenceKey(&mut key, &mut size).ok()?;
        let local: IDWriteLocalFontFileLoader = one.GetLoader().ok()?.cast().ok()?;
        let mut name = vec![0; local.GetFilePathLengthFromKey(key, size).ok()? as usize + 1];
        local.GetFilePathFromKey(key, size, &mut name).ok()?;
        name.pop();
        Some(String::from_utf16(&name).ok()?.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_character_has_a_font_file() {
        for c in ['a', '\u{2694}', '\u{444}'] {
            let t = std::time::Instant::now();
            let f = font_with(c).unwrap();
            println!("{c}: {} in {:?}", f.display(), t.elapsed());
            assert!(f.is_file(), "{}", f.display());
        }
        assert_eq!(font_with('\u{10fff0}'), None);
    }
}
