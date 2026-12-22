//! The letters of the game text: Hack, which is in the program, or another
//! of the web client's families, read from its files (`paint::assets`). The
//! core says which files and sizes (core/look.ts, src/theme/fonts.ts).

use crate::paint::assets;
use serde::Deserialize;
use std::sync::{Arc, Mutex, OnceLock};
use swash::FontRef;

static REGULAR: &[u8] = include_bytes!("../fonts/Hack-Regular.ttf");
static BOLD: &[u8] = include_bytes!("../fonts/Hack-Bold.ttf");

/// The files in public/fonts, those that come first first; none: Hack.
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct Files {
    pub regular: Vec<String>,
    pub bold: Vec<String>,
    /// A letter's width, the height that `█` fills and what the cell is lower than it: em, em, px.
    pub advance: f32,
    pub block: f32,
    pub margin: f32,
}

/// A family ready to draw with.
pub struct Font {
    files: Files,
    regular: Vec<Vec<u8>>,
    bold: Vec<Vec<u8>>,
    /// Over and under the line, em.
    pub ascent: f32,
    pub descent: f32,
}

impl Font {
    fn load(files: &Files) -> Font {
        let read = |names: &[String]| -> Vec<Vec<u8>> {
            let one = |n: &String| {
                let file = assets().join("fonts").join(n);
                let font = std::fs::read(&file).ok().and_then(|b| wuff::decompress_woff2(&b).ok());
                if font.is_none() {
                    crate::log::say(&format!("no font {}", file.display()));
                }
                font
            };
            names.iter().filter_map(one).collect()
        };
        let mut f = Font { files: files.clone(), regular: read(&files.regular), bold: read(&files.bold), ascent: 0.0, descent: 0.0 };
        // Without its files it is Hack, whose sizes are the default ones.
        if !files.regular.is_empty() && f.regular.len() < files.regular.len() {
            f = Font { files: Files { regular: files.regular.clone(), bold: files.bold.clone(), ..hack() }, regular: vec![], bold: vec![], ..f };
        }
        // The family itself is the largest: the others only have the characters it lacks.
        let own = f.regular.iter().max_by_key(|b| b.len()).map_or(REGULAR, |b| b);
        if let Some(r) = FontRef::from_index(own, 0) {
            let m = r.metrics(&[]);
            (f.ascent, f.descent) = (m.ascent / m.units_per_em as f32, m.descent.abs() / m.units_per_em as f32);
        }
        f
    }

    /// The font that has `c`.
    pub fn of(&self, c: char, bold: bool) -> Option<&[u8]> {
        let (own, hack) = if bold { (&self.bold, BOLD) } else { (&self.regular, REGULAR) };
        let has = |f: &&[u8]| FontRef::from_index(f, 0).is_some_and(|f| f.charmap().map(c) != 0);
        own.iter().map(Vec::as_slice).chain([hack]).find(has)
    }
    pub fn advance(&self) -> f32 {
        self.files.advance
    }
    pub fn block(&self) -> f32 {
        self.files.block
    }
    pub fn margin(&self) -> f32 {
        self.files.margin
    }
}

fn hack() -> Files {
    Files { regular: vec![], bold: vec![], advance: 1233.0 / 2048.0, block: 2442.0 / 2048.0, margin: 0.5 }
}

fn now() -> &'static Mutex<Arc<Font>> {
    static NOW: OnceLock<Mutex<Arc<Font>>> = OnceLock::new();
    NOW.get_or_init(|| Mutex::new(Arc::new(Font::load(&hack()))))
}
pub fn current() -> Arc<Font> {
    now().lock().unwrap().clone()
}
/// Takes another family; true when it was another. The files are read here, once.
pub fn choose(files: &Files) -> bool {
    let was = current();
    if (&was.files.regular, &was.files.bold) == (&files.regular, &files.bold) {
        return false;
    }
    *now().lock().unwrap() = Arc::new(Font::load(files));
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hack_has_its_own_sizes_and_what_a_family_lacks() {
        let f = Font::load(&hack());
        assert_eq!((f.ascent, f.descent), (1901.0 / 2048.0, 483.0 / 2048.0));
        assert_eq!(f.of('a', true).unwrap().as_ptr(), BOLD.as_ptr());
        let agave = Files { regular: vec!["Agave-Regular.woff2".into()], bold: vec!["Agave-Bold.woff2".into(), "Agave-Regular.woff2".into()], advance: 0.5, block: 2112.0 / 2048.0, margin: 0.5 };
        let a = Font::load(&agave);
        assert_eq!(a.of('a', true).unwrap().as_ptr(), a.bold[0].as_ptr());
        // Its bold has no block: the regular one's stands in.
        assert_eq!(a.of('█', true).unwrap().as_ptr(), a.bold[1].as_ptr());
        assert!(a.of('\u{e000}', false).is_none());
        assert_eq!(Font::load(&Files { regular: vec!["none.woff2".into()], ..agave }).advance(), hack().advance);
    }
}
