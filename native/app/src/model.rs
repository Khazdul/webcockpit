//! What the core tells the window (`CoreEvent`) and what the window tells
//! the core (`UiEvent`). Nothing here knows of a window system or of V8.

/// A colour as the TypeScript core packs it (src/core/types.ts `Color`):
/// 0-255 palette, `TRUECOLOR | rgb`. `NONE` = default.
pub type Color = u32;
pub const NONE: Color = u32::MAX;
pub const TRUECOLOR: Color = 0x100_0000;

pub const BOLD: u8 = 1;
pub const ITALIC: u8 = 2;
pub const UNDERLINE: u8 = 4;
pub const INVERSE: u8 = 8;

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
    /// Characters `[start, end)` and the address they open.
    pub links: Vec<(u32, u32, String)>,
    /// Ended as a prompt: the next command is echoed on it, once.
    pub prompt: bool,
    /// Of a played run: when it came, us of its log.
    pub at: f64,
}

impl Line {
    pub fn plain(s: &str, fg: Color) -> Line {
        let text: Vec<char> = s.chars().collect();
        let end = text.len() as u32;
        let runs = if fg == NONE || end == 0 { vec![] } else { vec![Run { start: 0, end, fg, bg: NONE, flags: 0 }] };
        Line { text, runs, ..Line::default() }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum CoreEvent {
    /// A finished line; it takes the place of the partial one, unless `local`.
    Line { line: Line, local: bool },
    /// The links of the line just sent, in UTF-16 units.
    Links(Vec<(u32, u32, String)>),
    /// The unfinished tail (an open prompt); an empty one clears it.
    Partial(Line),
    /// The server echoes (a password is asked for): mask the input.
    ServerEcho(bool),
    /// A command was sent: show it.
    Echo(String),
    /// A word for the input line (the Room pane).
    Fill(String),
    /// The keys that are bound, by their names (src/script/keys.ts).
    Macros(Vec<String>),
    /// The connection's state (`ConnState`), and why it closed.
    State(String, String),
    /// The panes (scene.rs).
    Panel(crate::scene::Panel),
    /// The line just said may get lines after it later.
    Anchor(u32),
    /// More at the end of that line (what the map knows of a room's exits), its links as in `Links`.
    Append(u32, Line, Vec<(u32, u32, String)>),
    /// A line of ours after that one (a room's note).
    After(u32, Line),
    /// The live part's share of a split game window.
    Split(f32),
    /// A recorded run is played: how far its stage is from the window's sides (left, top, right, bottom; logical px), and the colour under the cursor line. None: it is over.
    Player(Option<([f32; 4], u32)>),
    /// The time of the played run's lines from here on.
    At(f64),
    /// The played run begins again: its text goes.
    Clear,
    /// Where the played run's cursor line goes, answered with `Marked`.
    Mark(Mark),
    /// Much text of a played run comes: what is shown stays until it is there.
    Behind(bool),
    /// MUME gives a text to edit, or only to read.
    Edit { key: String, title: String, text: String, read_only: bool, most: Option<usize> },
    /// `open`, `sending`, `disconnected` or `closed`, and why.
    EditState { key: String, state: String, note: String },
    /// Text in cells over the sheets of a window ('' the client's); none: it is gone.
    Cells { win: String, id: String, cells: Option<crate::scene::Cells> },
    /// A window of the menus' own (an editor): its title and size in logical px; no title closes it.
    Tool { id: String, title: Option<String>, size: [f32; 2] },
    /// For the clipboard, or the one of the middle button.
    Copy { text: String, primary: bool },
    /// A dead key was taken: it leaves no accent for the next letter.
    ResetDead,
    /// The menus have the keys and the mouse (paint.rs' sheets).
    Modal(bool),
    /// A popup in that pane's own window has its mouse and keys; '' when it has closed.
    OwnModal(String),
    /// The player chooses a map file; answered with `Picked`.
    Pick,
    /// Fullscreen, or not any more.
    Fullscreen,
    /// The same of that pane's own window.
    FillOwn(String),
    /// An address for the desktop's browser.
    Browse(String),
    /// The settings of how it looks.
    Look(Box<crate::look::Look>),
    /// Another account's things, or a new version: the app starts again.
    Restart,
    /// The start page, or the game, is painted with all the app has read.
    Ready,
    /// The answer to `UiEvent::Settle`.
    /// `true`: too late, and what was typed meanwhile is not to be sent.
    Settled(bool),
    /// Something is not on the disk, and is lost if the app ends now; or all is.
    Unsaved(bool),
    /// Something for the desktop to tell the player (core/notices.ts): a new one with the same key takes the place of the last. `unread`: things they have not seen.
    Notice { key: String, title: String, body: String, urgent: bool, unread: u32 },
    /// That key's is no more true; '': the player is back, and all go.
    Unnotice(String),
    /// `#exit`.
    Quit,
    /// The core asks about the window that is to close, or not any more.
    Closing(bool),
}

#[derive(serde::Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Mark {
    /// None.
    Off,
    /// The last line, in view.
    End,
    /// So many lines further down; past the end is the last one.
    By(i32),
}

#[derive(Debug)]
pub enum UiEvent {
    /// Enter on the input line. `secret`: typed under a mask.
    Submit { text: String, secret: bool },
    /// A bound key.
    Key(String),
    /// Answered with `CoreEvent::Settled` when all before it is done and told.
    Settle,
    /// The window's size in cells, the input line's row among them;
    /// a cell's width and height in pixels, and the screen's scale; `px`: what the cells have in pixels, `whole`: the window.
    Size { cols: u16, rows: u16, cell: [f32; 3], px: [f32; 2], whole: [f32; 2], full: bool },
    /// The mouse in cells; `win` is '' or the pane whose own window it is in.
    Mouse { win: String, what: &'static str, x: f32, y: f32, shift: bool },
    Wheel { win: String, x: f32, y: f32, dx: f32, dy: f32, shift: bool },
    /// The mouse over a sheet of a window ('' the client's), in logical px; `n`: clicks in a row, or rows of the wheel.
    MenuMouse { win: String, what: &'static str, x: f32, y: f32, n: f32, shift: bool },
    /// A key for the menus: its name, what it types, and with Ctrl or Alt the letter on it.
    MenuKey { win: String, name: String, text: String, letter: String },
    /// A window of the menus': `size` (px, a cell, the scale), `close` (the player wants it closed) or `blur`.
    Tool { id: String, what: &'static str, px: [f32; 2], cell: [f32; 3] },
    /// What was done in a text field (`FieldEvent`), numbered.
    Field { pane: String, id: u32, what: &'static str, text: String, seq: u32 },
    /// A pane's own window: its size, or 0 when the player closed it.
    Own { pane: String, cols: u16, rows: u16, cell: [f32; 3], px: [f32; 2], full: bool },
    /// The map file that was chosen, or why there is none ('' when the player changed their mind).
    Picked { name: String, bytes: Vec<u8>, why: String },
    /// The start page can be seen, or not (another workspace, minimised).
    Seen(bool),
    /// One of the app's windows has the keys, or none has.
    Keys(bool),
    /// `--play`: as if the computer had slept (net.rs `Woke`).
    Woke,
    /// The divider was dragged.
    Split(f32),
    /// The cursor line of a played run was moved: that line's time, or none for the last line.
    Marked(Option<f64>),
    /// The mouse did something in a played run; `n`: rows of the wheel over its text.
    Stir(f32),
    /// A text to send back to MUME; none: the player closed it.
    /// `does`: core/remote.ts `EditDoes`.
    Edited { key: String, does: &'static str, text: String },
    /// Save and hang up; answered when it is done.
    Quit(std::sync::mpsc::Sender<()>),
}
