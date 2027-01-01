//! The player's colours and sizes (the web's Appearance settings), as the
//! core last said them. The defaults are the web client's.

use crate::gfx::Cell;
use crate::model::{BOLD, Color, NONE};
use serde::Deserialize;
use std::sync::atomic::{AtomicBool, AtomicU8, AtomicU32, AtomicUsize, Ordering::Relaxed};

/// The colours of the settings, whatever they are when it is drawn.
pub const INPUT: Color = 0x300_0000;
pub const FG: Color = INPUT + 1;
pub const BG: Color = INPUT + 2;
pub const BOLD_FG: Color = INPUT + 3;
/// The core's own lines in the game text, from here to `LAST` (core/look.ts `ownColor`).
const OWN: Color = INPUT + 4;
const OWNS: usize = 14;
pub const LAST: Color = OWN + OWNS as Color - 1;

/// core/look.ts `Look`.
#[derive(Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    size: f32,
    font: crate::font::Files,
    /// Round the client, logical px.
    padding: f32,
    fg: u32,
    bg: u32,
    input: u32,
    ansi: [u32; 16],
    bright: bool,
    bold_fg: u32,
    own: [u32; OWNS],
    cursor: String,
    blink: bool,
    autosuggest: bool,
    auto_clear: bool,
    scrollback: usize,
}

static SIZE: AtomicU32 = AtomicU32::new(17f32.to_bits());
static PADDING: AtomicU32 = AtomicU32::new(0);
/// The palette, `INPUT`, `FG`, `BG`, `BOLD_FG`, and those from `OWN` on black.
static COLORS: [AtomicU32; 20 + OWNS] = [
    const { AtomicU32::new(0x000000) }, const { AtomicU32::new(0x800000) }, const { AtomicU32::new(0x008000) }, const { AtomicU32::new(0x808000) },
    const { AtomicU32::new(0x000080) }, const { AtomicU32::new(0x800080) }, const { AtomicU32::new(0x008080) }, const { AtomicU32::new(0xc0c0c0) },
    const { AtomicU32::new(0x808080) }, const { AtomicU32::new(0xff0000) }, const { AtomicU32::new(0x00ff00) }, const { AtomicU32::new(0xffff00) },
    const { AtomicU32::new(0x0000ff) }, const { AtomicU32::new(0xff00ff) }, const { AtomicU32::new(0x00ffff) }, const { AtomicU32::new(0xffffff) },
    const { AtomicU32::new(0xf6b345) }, const { AtomicU32::new(0xc0c0c0) }, const { AtomicU32::new(0x000000) }, const { AtomicU32::new(0xffffff) },
    const { AtomicU32::new(0xbcbcbc) }, const { AtomicU32::new(0x8a8a8a) }, const { AtomicU32::new(0xb8923c) }, const { AtomicU32::new(0x5fafaf) },
    const { AtomicU32::new(0x8290a0) }, const { AtomicU32::new(0xc8a060) }, const { AtomicU32::new(0x87af87) }, const { AtomicU32::new(0x9b86b3) },
    const { AtomicU32::new(0x008787) }, const { AtomicU32::new(0x00d7d7) }, const { AtomicU32::new(0xffffff) }, const { AtomicU32::new(0x585858) },
    const { AtomicU32::new(0xff5f5f) }, const { AtomicU32::new(0xffd75f) },
];
static BRIGHT: AtomicBool = AtomicBool::new(true);
static AUTO_CLEAR: AtomicBool = AtomicBool::new(false);
static BLINK: AtomicBool = AtomicBool::new(false);
static AUTOSUGGEST: AtomicBool = AtomicBool::new(false);
static CURSOR: AtomicU8 = AtomicU8::new(b'b');
static SCROLLBACK: AtomicUsize = AtomicUsize::new(20_000);

/// Takes a look; true when the letters are others or the padding is.
pub fn set(l: &Look) -> bool {
    for (at, c) in COLORS.iter().zip(l.ansi.iter().chain([&l.input, &l.fg, &l.bg, &l.bold_fg]).chain(&l.own)) {
        at.store(*c, Relaxed);
    }
    BRIGHT.store(l.bright, Relaxed);
    AUTO_CLEAR.store(l.auto_clear, Relaxed);
    BLINK.store(l.blink, Relaxed);
    AUTOSUGGEST.store(l.autosuggest, Relaxed);
    // `bar`: the web's "beam" (block and beam begin alike).
    CURSOR.store(if l.cursor == "block" { b'k' } else { l.cursor.as_bytes().first().copied().unwrap_or(b'b') }, Relaxed);
    SCROLLBACK.store(l.scrollback.max(1), Relaxed);
    let font = crate::font::choose(&l.font);
    let size = SIZE.swap(l.size.to_bits(), Relaxed) != l.size.to_bits();
    let padding = PADDING.swap(l.padding.to_bits(), Relaxed) != l.padding.to_bits();
    font || size || padding
}

/// Font size, logical px.
pub fn size() -> f32 {
    f32::from_bits(SIZE.load(Relaxed))
}
pub fn padding() -> f32 {
    f32::from_bits(PADDING.load(Relaxed))
}
pub fn auto_clear() -> bool {
    AUTO_CLEAR.load(Relaxed)
}
pub fn blink() -> bool {
    BLINK.load(Relaxed)
}
pub fn autosuggest() -> bool {
    AUTOSUGGEST.load(Relaxed)
}
pub fn scrollback() -> usize {
    SCROLLBACK.load(Relaxed)
}

/// `0xrrggbb` of a palette colour or one of those above.
pub fn color(c: Color) -> Option<u32> {
    let i = match c {
        0..=15 => c,
        INPUT..=LAST => c - INPUT + 16,
        _ => return None,
    };
    COLORS.get(i as usize).map(|c| c.load(Relaxed))
}

/// "Bold brightens colours".
pub fn bold(fg: Color, flags: u8) -> Color {
    match fg {
        _ if flags & BOLD == 0 || !BRIGHT.load(Relaxed) => fg,
        NONE => BOLD_FG,
        0..=7 => fg + 8,
        _ => fg,
    }
}

/// The caret in a cell: left, top, width and height; a block is drawn under its letter.
pub fn caret(cell: &Cell) -> ([f32; 4], bool) {
    let (cw, ch) = (cell.w, cell.h);
    match CURSOR.load(Relaxed) {
        b'k' => ([0.0, 0.0, cw, ch], true),
        b'u' => ([0.0, ch - cell.caret(), cw, cell.caret()], false),
        _ => ([0.0, 0.0, cell.caret(), ch], false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::TRUECOLOR;

    #[test]
    fn the_settings_colours() {
        assert_eq!((color(1), color(INPUT), color(16), color(TRUECOLOR | 5)), (Some(0x800000), Some(0xf6b345), None, None));
        assert_eq!((color(OWN), color(LAST), color(LAST + 1)), (Some(0xbcbcbc), Some(0xffd75f), None));
        assert_eq!((bold(1, BOLD), bold(1, 0), bold(9, BOLD), bold(NONE, BOLD)), (9, 1, 9, BOLD_FG));
    }
}
