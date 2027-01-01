//! The player's folder, who may read it, and the system's fonts.

use core_foundation::base::{CFRange, CFTypeRef, TCFType};
use core_foundation::string::{CFString, CFStringRef};
use core_foundation::url::CFURL;
use std::ffi::c_void;
use std::fs::{DirBuilder, OpenOptions, Permissions};
use std::io;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

pub fn home() -> PathBuf {
    std::env::var_os("HOME").map(PathBuf::from).unwrap_or_default()
}

pub fn players_folder() -> PathBuf {
    home().join("Library/Application Support/mumecockpit")
}

pub fn cache_folder() -> PathBuf {
    home().join("Library/Caches/mumecockpit")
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

#[link(name = "CoreText", kind = "framework")]
unsafe extern "C" {
    static kCTFontURLAttribute: CFStringRef;
    fn CTFontCreateWithName(name: CFStringRef, size: f64, matrix: *const c_void) -> CFTypeRef;
    fn CTFontCreateForString(font: CFTypeRef, text: CFStringRef, range: CFRange) -> CFTypeRef;
    fn CTFontGetGlyphsForCharacters(font: CFTypeRef, chars: *const u16, glyphs: *mut u16, count: isize) -> bool;
    fn CTFontCopyAttribute(font: CFTypeRef, name: CFStringRef) -> CFTypeRef;
}

/// Those of one width first, then one with much, then what the system itself would show it in
/// (for Chinese, a file of Apple's own kind that the app cannot draw).
/// (The app takes the first font of a file: in these it is the upright one.)
pub fn font_with(c: char) -> Option<PathBuf> {
    let mut b = [0; 2];
    let units = c.encode_utf16(&mut b);
    // SAFETY: what is made here is given back by `wrap_under_create_rule`; the text and `glyphs` are as long as said.
    unsafe {
        let named = |n: &str| core_foundation::base::CFType::wrap_under_create_rule(CTFontCreateWithName(CFString::new(n).as_concrete_TypeRef(), 16.0, std::ptr::null()));
        let has = |f: &core_foundation::base::CFType| {
            let mut glyphs = [0u16; 2];
            CTFontGetGlyphsForCharacters(f.as_CFTypeRef(), units.as_ptr(), glyphs.as_mut_ptr(), units.len() as isize) && glyphs[0] != 0
        };
        let file = |f: &core_foundation::base::CFType| {
            let url = CTFontCopyAttribute(f.as_CFTypeRef(), kCTFontURLAttribute);
            (!url.is_null()).then(|| CFURL::wrap_under_create_rule(url.cast())).and_then(|u| u.to_path())
        };
        let mono = ["Menlo", "Monaco", "Courier New", "Arial Unicode MS"].map(named);
        if let Some(f) = mono.iter().find(|f| has(f)) {
            return file(f);
        }
        let text = CFString::new(c.encode_utf8(&mut [0; 4]));
        let whole = CFRange::init(0, units.len() as isize);
        let other = CTFontCreateForString(mono[0].as_CFTypeRef(), text.as_concrete_TypeRef(), whole);
        if other.is_null() {
            return None;
        }
        // (A font that is only the mark for "no such character" is none.)
        file(&core_foundation::base::CFType::wrap_under_create_rule(other)).filter(|p| !p.to_string_lossy().contains("LastResort"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_font_for_a_character() {
        for c in ['a', '─', 'ᚠ', '漢', '☠'] {
            let f = font_with(c).unwrap_or_else(|| panic!("none for {c}"));
            assert!(f.is_file(), "{c}: {}", f.display());
            println!("{c} {}", f.display());
        }
        assert_eq!(font_with('\u{10FFFE}'), None);
    }

    #[test]
    fn what_is_made_is_the_players_alone() {
        let d = std::env::temp_dir().join(format!("mumecockpit-files-{}", std::process::id()));
        make_private(&d.join("a")).unwrap();
        let f = d.join("a/f");
        private(OpenOptions::new().write(true).create(true)).open(&f).unwrap();
        let mode = |p: &Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!((mode(&d), mode(&f)), (0o700, 0o600));
        std::fs::set_permissions(&f, Permissions::from_mode(0o644)).unwrap();
        close_to_others(&f).unwrap();
        assert_eq!(mode(&f), 0o600);
        std::fs::remove_dir_all(d).unwrap();
    }
}
