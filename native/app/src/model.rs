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
    /// Ended as a prompt: the next command is echoed on it, once.
    pub prompt: bool,
}

impl Line {
    pub fn plain(s: &str, fg: Color) -> Line {
        let text: Vec<char> = s.chars().collect();
        let end = text.len() as u32;
        let runs = if fg == NONE || end == 0 { vec![] } else { vec![Run { start: 0, end, fg, bg: NONE, flags: 0 }] };
        Line { text, runs, prompt: false }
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
    /// A command was sent: show it.
    Echo(String),
    /// The keys that are bound, by their names (src/script/keys.ts).
    Macros(Vec<String>),
    /// The connection's state (`ConnState`), and why it closed.
    State(String, String),
    /// The panes (scene.rs).
    Panel(crate::scene::Panel),
    /// Text marked in a pane.
    Copy(String),
    /// The line just said may get lines after it later.
    Anchor(u32),
    /// A line of ours after that one (a room's note).
    After(u32, Line),
    /// The live part's share of a split game window.
    Split(f32),
    /// MUME gives a text to edit, or only to read.
    Edit { key: String, title: String, text: String, read_only: bool },
    /// `open`, `sending`, `disconnected` or `closed`, and why.
    EditState { key: String, state: String, note: String },
    /// The menus have the keys and the mouse (paint.rs' sheets).
    Modal(bool),
    /// A popup in that pane's own window has its mouse and keys; '' when it has closed.
    OwnModal(String),
    /// The player chooses a map file; answered with `Picked`.
    Pick,
    /// Fullscreen, or not any more.
    Fullscreen,
    /// The settings of how it looks.
    Look(Box<crate::look::Look>),
    /// Another account's things: the app starts again.
    Restart,
    /// `#exit`.
    Quit,
}

#[derive(Debug)]
pub enum UiEvent {
    /// Enter on the input line. `secret`: typed under a mask.
    Submit { text: String, secret: bool },
    /// A bound key.
    Key(String),
    /// The window's size in cells, the input line's row among them;
    /// a cell's width and height in pixels, and the screen's scale; `px`: the window in pixels.
    Size { cols: u16, rows: u16, cell: [f32; 3], px: [f32; 2], full: bool },
    /// The mouse in cells; `win` is '' or the pane whose own window it is in.
    Mouse { win: String, what: &'static str, x: f32, y: f32 },
    Wheel { win: String, x: f32, y: f32, dx: f32, dy: f32 },
    /// The mouse over a sheet, in logical px; `n`: clicks in a row, or rows of the wheel.
    MenuMouse { what: &'static str, x: f32, y: f32, n: f32 },
    /// A key for the menus: its name and what it types.
    MenuKey { name: String, text: String },
    /// What was done in a text field (`FieldEvent`), numbered.
    Field { pane: String, id: u32, what: &'static str, text: String, seq: u32 },
    /// A pane's own window: its size, or 0 when the player closed it.
    Own { pane: String, cols: u16, rows: u16, cell: [f32; 3] },
    /// The map file that was chosen, or why there is none ('' when the player changed their mind).
    Picked { name: String, bytes: Vec<u8>, why: String },
    /// The divider was dragged.
    Split(f32),
    /// A text to send back to MUME; none: the player closed it.
    Edited { key: String, text: Option<String> },
    /// Save and hang up; answered when it is done.
    Quit(std::sync::mpsc::Sender<()>),
}
