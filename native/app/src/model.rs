//! What the core tells the window (`CoreEvent`) and what the window tells
//! the core (`UiEvent`). Nothing here knows of a window system or of V8.

/// A colour as the TypeScript core packs it (src/core/types.ts `Color`):
/// 0-255 palette, `TRUECOLOR | rgb`, `ADAPTIVE | rgb`. `NONE` = default.
pub type Color = u32;
pub const NONE: Color = u32::MAX;
pub const TRUECOLOR: Color = 0x100_0000;
pub const SHADE: Color = 0x200_0000;
pub const ADAPTIVE: Color = 0x400_0000;

pub const BOLD: u8 = 1;
pub const ITALIC: u8 = 2;
pub const UNDERLINE: u8 = 4;
pub const INVERSE: u8 = 8;
pub const BLINK: u8 = 16;

/// Style of `[start, end)` in characters of the line. Sorted, not overlapping.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Run {
    pub start: u32,
    pub end: u32,
    pub fg: Color,
    pub bg: Color,
    pub flags: u8,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Line {
    pub text: Vec<char>,
    pub runs: Vec<Run>,
}

impl Line {
    pub fn plain(s: &str, fg: Color) -> Line {
        let text: Vec<char> = s.chars().collect();
        let end = text.len() as u32;
        let runs = if fg == NONE || end == 0 { vec![] } else { vec![Run { start: 0, end, fg, bg: NONE, flags: 0 }] };
        Line { text, runs }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum CoreEvent {
    /// A finished line; it takes the place of the partial one, unless `local`.
    Line { line: Line, local: bool },
    /// The unfinished tail (an open prompt); an empty one clears it.
    Partial(Line),
    /// The server echoes (a password is asked for): mask the input.
    ServerEcho(bool),
    /// The connection's state in words.
    State(String),
}

#[derive(Clone, Debug, PartialEq)]
pub enum UiEvent {
    /// Enter on the input line. `secret`: typed under a mask.
    Submit { text: String, secret: bool },
    /// The output's size in cells.
    Size { cols: u16, rows: u16 },
}
