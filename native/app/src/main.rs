// No black window beside the client on Windows. (Elsewhere this says nothing.)
#![windows_subsystem = "windows"]

mod cloud;
mod editor;
mod files;
mod folder;
mod ending;
mod font;
mod gfx;
mod glass;
mod image;
mod input;
mod js;
mod js_core;
mod keys;
mod link;
mod log;
mod look;
mod map;
mod model;
mod net;
mod output;
mod paint;
mod play;
mod raw_core;
mod running;
mod scene;
mod shelf;
mod sky;
mod store;
mod system;
mod textpane;
mod trace;
mod update;

use gfx::{Cell, Gfx, measure, rgb};
use editor::{Does, Editor};
use input::Input;
use model::*;
use scene::{Grid, Panel, Panes};
use output::ECHO;
use system::{Clipboard, Screen, WindowGl};
use textpane::TextPane;
use std::{
    num::NonZeroU32,
    collections::{HashMap, HashSet},
    sync::{atomic::{AtomicBool, Ordering::Relaxed}, mpsc::{RecvTimeoutError, channel}},
    time::{Duration, Instant},
};
use winit::platform::modifier_supplement::KeyEventExtModifierSupplement;
use winit::{
    application::ApplicationHandler,
    event::{ElementState, KeyEvent, MouseButton, MouseScrollDelta, StartCause, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, ModifiersState, NamedKey},
    window::{CursorIcon, Window, WindowId},
};

/// Asks for a map file with the desktop's own dialog. A check never opens one: it takes the file in `PICK`.
fn pick_map(check: bool) -> UiEvent {
    let none = |why: &str| UiEvent::Picked { name: String::new(), bytes: vec![], why: why.into() };
    let path = if check {
        std::env::var("PICK").unwrap_or_default()
    } else {
        match system::pick_map() {
            Ok(p) => p.map_or(String::new(), |p| p.to_string_lossy().into()),
            Err(why) => return none(&why),
        }
    };
    if path.is_empty() {
        return none("");
    }
    let name = std::path::Path::new(&path).file_name().map_or(String::new(), |n| n.to_string_lossy().into());
    match std::fs::read(&path) {
        Ok(bytes) => UiEvent::Picked { name, bytes, why: String::new() },
        Err(e) => none(&format!("Import failed: {name}: {e}")),
    }
}

/// How often the start page looks whether it can be seen (only while the heartbeat may go).
const LOOK: Duration = Duration::from_secs(30);
/// Pictures closer together than this are drawn as one (a flood of text).
/// Between two steps of a drag that scrolls.
const PULL: Duration = Duration::from_millis(50);
const MIN_GAP: Duration = Duration::from_millis(3);
/// How often the core hears that the mouse moves in a played run.
const STIR: Duration = Duration::from_millis(200);
/// Half a blink of the caret.
const BLINK: Duration = Duration::from_millis(500);

const TITLE: &str = "MUME Cockpit";

struct Win {
    /// The client's own, with the game text.
    main: bool,
    /// Of a played run: its stage's distance from the window's sides, logical px.
    stage: Option<[f32; 4]>,
    gfx: Gfx,
    surface: WindowGl,
    window: Window,
    /// The core knows its size. (X11 says none for a window that got the one it asked for.)
    sized: std::cell::Cell<bool>,
    /// The size and the scale its graphics were made for (`fits`).
    made_for: std::cell::Cell<(winit::dpi::PhysicalSize<u32>, f64)>,
}

impl Win {
    /// The panes' cells, from the top; the last row is the input line's. The client's window has its padding round them (`pad`).
    fn grid(&self) -> Grid {
        let s = self.window.inner_size();
        let Cell { w: cw, h: ch, .. } = self.gfx.cell;
        let [l, t, r, b] = self.sides();
        Grid { y0: 0.0, cw, ch, w: (s.width as f32 - l - r).max(0.0), h: (s.height as f32 - t - b).max(0.0) }
    }
    /// What is round the cells (left, top, right, bottom), device px: the padding, and what is beside a played run. The panes' own windows have none.
    fn sides(&self) -> [f32; 4] {
        let px = |v: f32| (v * self.gfx.cell.scale).round();
        let pad = if self.main { px(look::padding()) } else { 0.0 };
        self.stage.unwrap_or_default().map(|v| px(v) + pad)
    }
    /// Where the cells begin.
    fn origin(&self) -> (f32, f32) {
        let [l, t, ..] = self.sides();
        (l, t)
    }
    /// A place that counts from the cells' corner is in the played run.
    fn on_stage(&self, (x, y): (f32, f32)) -> bool {
        let g = self.grid();
        let pad = (look::padding() * self.gfx.cell.scale).round();
        self.stage.is_some() && x >= -pad && y >= -pad && x < g.w + pad && y < g.h + pad
    }
    fn resize(&self, s: winit::dpi::PhysicalSize<u32>) {
        self.sized.set(true);
        self.made_for.set((s, self.window.scale_factor()));
        if let (Some(w), Some(h)) = (NonZeroU32::new(s.width), NonZeroU32::new(s.height)) {
            self.surface.resize(w, h);
        }
    }
    /// Its graphics are as large as it is.
    fn fits(&self) -> bool {
        self.made_for.get() == (self.window.inner_size(), self.window.scale_factor())
    }
    /// Writes the picture just drawn.
    fn picture(&self, path: &str) {
        let s = self.window.inner_size();
        let mut f = format!("P6 {} {} 255\n", s.width, s.height).into_bytes();
        f.extend(self.gfx.read(s.width, s.height));
        std::fs::write(path, f).expect("write the picture");
    }
    fn show(&mut self) {
        let s = self.window.inner_size();
        self.gfx.flush(s.width, s.height, rgb(look::BG, 0));
    }
    fn swap(&self) {
        self.surface.swap().expect("swap");
    }
}

/// So often it is looked whether a covered window can be seen again.
const UNCOVERED: Duration = Duration::from_millis(250);
/// So long the core has to ask about a window that is to close.
const ANSWER: Duration = Duration::from_secs(1);

enum AppEvent {
    /// A window that fills its screen has another size, place or scale.
    Fill(WindowId),
    /// The screen has taken up what that window last drew, then; or it was covered a moment ago. (Where `system::beat` tells.)
    Shown(WindowId, Instant),
    Core(Vec<CoreEvent>),
    /// There is a new picture of the map.
    Map,
    /// And one of the weather.
    Sky,
    /// A picture for the menus, or the name of one that is gone.
    Sheet(Result<paint::Sheet, String>),
    /// A character can be drawn that could not.
    Font,
    /// The desktop or a terminal asks the app to end (ending.rs).
    End,
    /// `ANSWER` has passed since the core was told that the window is to close.
    Unasked,
    /// Every `LOOK`: can the start page be seen?
    Look,
    /// `--play`
    Play(play::Step, Instant),
}

struct App {
    /// The player's folder.
    dir: std::path::PathBuf,
    win: Option<Win>,
    screen: Option<Screen>,
    /// The panes in windows of their own.
    own: HashMap<WindowId, (String, Win)>,
    /// MUME's texts to edit or read; `true`: the mouse is held in it.
    editors: HashMap<WindowId, (Editor, Win, bool)>,
    /// The menus' own windows (an editor beside the game); `true`: drawn anew the next time.
    tools: HashMap<WindowId, (String, Win, bool)>,
    /// Asked for but not opened yet: id, title, size in logical px.
    tools_new: Vec<(String, String, [f32; 2])>,
    /// Where a check's keys and mouse go: a window of the menus', or '' the client's.
    to: String,
    /// The menus have the keys and the mouse.
    modal: bool,
    /// The pane whose own window shows a popup, which has that window's mouse and keys.
    menu_pane: String,
    /// The window that the last key came to: '' the client's, else a pane's.
    key_win: String,
    /// The one that has the keys now, while some typed in another still wait (`kept_keys`).
    newest_win: String,
    /// Fields that lost the keys because another window got them, by their window: they have them again with it.
    left: HashMap<String, scene::Focus>,
    /// The start page's last picture has not been wanted by the screen yet; the core was told that nobody sees it.
    awaited: bool,
    unseen: bool,
    /// The button is held on a sheet; the mouse was last over one.
    menu_drag: bool,
    in_menu: bool,
    /// Asked for but not opened yet: key, title, text, only to read.
    editors_new: Vec<(String, String, String, bool, Option<usize>)>,
    /// A character may be in the game.
    connected: bool,
    /// Something could not be written, and is still only in memory.
    unsaved: bool,
    /// The window was asked to close while connected.
    asking: bool,
    /// Since when that question has been seen.
    asked: Option<Instant>,
    /// When what was asked for last did not come in time.
    gave_up: Option<Instant>,
    /// It was a note's card.
    for_note: bool,
    /// The key that goes through now is held down.
    repeat: bool,
    /// The core was told that the window is to close, and whether it has asked the player.
    closing: Option<bool>,
    /// For what comes later.
    proxy: winit::event_loop::EventLoopProxy<AppEvent>,
    /// The window the mouse is in: '' the client's.
    over: String,
    panes: Panes,
    rule_cursor: bool,
    /// The mouse was last seen by a pane.
    in_pane: bool,
    /// A press the panes have until the button comes up.
    pane_drag: bool,
    /// It is the right button that drags.
    right: bool,
    /// The press began in a text field.
    in_field: bool,
    to_core: std::sync::Arc<dyn Fn(UiEvent) + Send + Sync>,
    /// The map's thread, until it is started and after.
    map_start: Option<Box<dyn FnOnce(&Screen, &Win) -> [std::thread::JoinHandle<()>; 2]>>,
    map_threads: Vec<std::thread::JoinHandle<()>>,
    pictures: map::Shared<map::Picture>,
    map_shown: Option<map::Picture>,
    /// The weather's, and its thread.
    layers: map::Shared<sky::Layers>,
    to_sky: std::sync::mpsc::Sender<sky::SkyIn>,
    /// The weather's last picture: drawn next, or drawn and not yet wanted by the screen.
    sky_new: bool,
    sky_awaited: bool,
    /// What is awaited is the same picture once more (sky::AGAIN).
    sky_again: bool,
    /// The windows that will say when the map's picture in them is on the screen (map::SHOWN).
    map_awaited: HashSet<WindowId>,
    /// Windows that nobody sees, of which `Shown` is on its way.
    covered: HashSet<WindowId>,
    /// Asks for `Shown`, where the system's own redraw does not come in time with the screen.
    beat: Option<std::sync::mpsc::Sender<WindowId>>,
    macros: HashSet<String>,
    /// The aliases that open something and begin with anything (`%1 inn`).
    shapes: Vec<keys::Shape>,
    clipboard: Option<Clipboard>,
    quit: bool,
    restart: bool,
    /// The core has read what it has, and it is painted: drawn next.
    ready: bool,
    /// P1a's core.
    raw: bool,
    playing: bool,
    /// And nobody looks at its window: it is not waited for. (`MUMECOCKPIT_SEEN=1`: somebody does, how even the pictures come is measured.)
    hidden: bool,
    /// `--marks`: says on stderr, beside WAYLAND_DEBUG's, which pictures bring game text.
    marks: bool,
    /// Game text has come that is not drawn.
    fresh: bool,
    text: TextPane,
    /// The game's own text, while a played run has its place.
    aside: Option<TextPane>,
    /// What is shown while much of its text comes (`CoreEvent::Behind`).
    shown: Option<TextPane>,
    /// When the core was last told that the mouse moves in it.
    stirred: Instant,
    /// The game's text and the input line, px: x, y, width, height.
    game: [f32; 4],
    line: [f32; 4],
    input: Input,
    /// Ctrl+F: what is looked for in the text, and which match of how many is shown.
    find: Option<(Input, (usize, usize))>,
    mods: ModifiersState,
    altgr: keys::AltGr,
    /// The last key was a dead one that ran a macro.
    dead_ran: bool,
    /// A key that may move the keys elsewhere (it closes a menu, opens the search) is on its way through the core.
    settling: bool,
    /// The keys pressed since: they go where it has put them, in their order. None is lost, and no half of a line sent.
    kept_keys: std::collections::VecDeque<Kept>,
    /// When they began to wait, and whether the core has not answered in time: then nothing waits until it does.
    held_since: Instant,
    /// What they waited for did not come in time.
    late: bool,
    deaf: bool,
    /// AltGr as it was when the key that is given now was pressed.
    altgr_then: Option<bool>,
    mouse: (f32, f32),
    /// The last press: when, where, how many in a row.
    click: (Instant, (f32, f32), u32),
    /// The window last pressed in, and when; `stray`: the button is down for a press that was not meant.
    pressed: Option<(WindowId, Instant)>,
    stray: bool,
    /// The button went down in the input line.
    in_input: bool,
    /// The first character of the input line in view.
    input_first: usize,
    wheel: f32,
    wheel_x: f32,
    last_draw: Instant,
    last_pull: Instant,
    /// The link whose address the tip shows.
    told_link: Option<textpane::Link>,
    /// The last picture that brought game text.
    last_text: Instant,
    dirty: bool,
    /// The caret has stood still since then: it shows, and blinks from there on.
    still: Instant,
    /// The blink was drawn as on.
    lit: bool,
    /// One of the app's windows has the keys.
    focused: bool,
    /// `--shot`: write the picture here at the first drawing after
    /// `--after` seconds (1) and leave.
    shot: Option<(String, Instant)>,
    shot_after: Duration,
    /// It stays after the picture.
    snap: bool,
}

/// The window it was pressed in, its name, what was held, what it means and what it types.
enum Kept {
    /// Its name for macros, the modifiers and AltGr as they were, what it means, what it types.
    Key(Option<String>, ModifiersState, bool, Key, Option<String>),
    /// Pasted with the middle button.
    Paste(String),
    /// A word for the input line (`CoreEvent::Fill`).
    Word(String),
    /// From here on they are typed in this window.
    Window(String),
}
/// The menus' own windows and the editors', which have keys of their own: no pane's name.
const TOOL: &str = "\0tool";
/// A key so lately: the player is in the middle of a word.
const TYPING: Duration = Duration::from_millis(1500);
/// No answer from the core keeps the keys longer than this (its own limit, core/main.ts, is shorter).
const HOLD: Duration = Duration::from_millis(2500);
/// A line begun so soon after the core gave up may still be meant for what did not come.
const BLIND: Duration = Duration::from_secs(5);
/// A question is not answered by a key pressed before one can have seen it.
const SEEN: Duration = Duration::from_millis(300);

/// All of its screen, or back to the size it had.
fn fill_screen(w: &Window) {
    w.set_fullscreen(w.fullscreen().is_none().then_some(winit::window::Fullscreen::Borderless(None)));
}

/// `--size 1200x760@1`, for the scenes of `reference/`: the client's window in device px, and the scale
/// of all of them whatever the screen has.
static SIZE: std::sync::OnceLock<(u32, u32, f32)> = std::sync::OnceLock::new();
fn size_of(text: &str) -> Option<(u32, u32, f32)> {
    let (size, scale) = text.split_once('@')?;
    let (w, h) = size.split_once('x')?;
    Some((w.parse().ok()?, h.parse().ok()?, scale.parse().ok()?))
}
/// Device px a logical px.
fn scale_of(window: &Window) -> f32 {
    SIZE.get().map_or_else(|| window.scale_factor() as f32, |s| s.2)
}

fn cell_for(window: &Window) -> Cell {
    measure(&font::current(), look::size(), scale_of(window))
}

/// The address of the link under the mouse, whole, and the pointer that says it can be clicked.
fn tell_link(text: &TextPane, told: &mut Option<textpane::Link>, panes: &mut Panes, window: &Window, (x, y): (f32, f32)) {
    if *told == text.hover {
        return;
    }
    *told = text.hover;
    let address = text.hover.and_then(|l| text.address(l)).unwrap_or("");
    let says = address.strip_prefix(output::INPUT).map_or_else(|| address.to_string(), |t| format!("To the input line: {t}"));
    panes.tip = (String::new(), x, y, says);
    window.set_cursor(if address.is_empty() { CursorIcon::Text } else { CursorIcon::Pointer });
}

/// `on_screen` is told when the screen has taken up what the window has just drawn.
fn tell_when_shown(beat: &Option<std::sync::mpsc::Sender<WindowId>>, window: &Window) {
    match beat {
        Some(b) => _ = b.send(window.id()),
        None => window.request_redraw(),
    }
}

impl App {
    fn on_core(&mut self, evs: Vec<CoreEvent>) {
        for ev in evs {
            match ev {
                CoreEvent::Line { line, local } => {
                    self.fresh |= !local;
                    self.text.line(line, local);
                }
                CoreEvent::Links(l) => self.text.links(l),
                CoreEvent::Partial(line) => {
                    self.fresh = true;
                    self.text.out.set_partial(line);
                }
                CoreEvent::ServerEcho(on, answered) => {
                    // (A password is not for the search.)
                    if on {
                        self.end_find();
                    }
                    self.input.set_masked(on, answered, self.still.elapsed() < TYPING);
                }
                CoreEvent::Echo(t) => self.text.out.echo(&t),
                CoreEvent::Macros(m) => {
                    self.shapes = m.iter().filter_map(|n| keys::Shape::read(n)).collect();
                    self.macros = m.into_iter().collect();
                }
                CoreEvent::At(us) => self.text.out.now = us,
                CoreEvent::Clear => {
                    let band = self.text.band;
                    self.text = TextPane::default();
                    self.text.band = band;
                }
                CoreEvent::Mark(m) => {
                    if let Some(at) = self.text.set_mark(m) {
                        (self.to_core)(UiEvent::Marked(at));
                    }
                }
                CoreEvent::Player(p) => self.player(p),
                CoreEvent::Behind(true) => _ = self.shown.get_or_insert_with(|| self.text.last_of_it()),
                CoreEvent::Behind(false) => self.shown = None,
                CoreEvent::Split(s) => self.text.share = Some(s),
                CoreEvent::Edit { key, title, text, read_only, most } => self.editors_new.push((key, title, text, read_only, most)),
                CoreEvent::EditState { key, state, note } => {
                    if state == "closed" {
                        self.editors_new.retain(|e| e.0 != key);
                        self.editors.retain(|_, e| e.0.key != key);
                    } else if let Some(e) = self.editors.values_mut().find(|e| e.0.key == key) {
                        e.0.set_state(state, note);
                    }
                }
                CoreEvent::State(state, s) => {
                    self.connected = matches!(state.as_str(), "login" | "playing");
                    self.asking &= self.connected || self.unsaved;
                    if state == "disconnected" {
                        self.input.disconnected();
                    }
                    // (With a menu over it: the next one who plays does not begin in a field of the last.)
                    if !self.connected && self.panes.held.is_some() {
                        self.leave_field();
                    }
                    // The TypeScript core has said it in a line already.
                    if self.raw {
                        self.text.line(Line::plain(&format!("[SYSTEM] {s}"), 6), true);
                    }
                }
                CoreEvent::Anchor(id) => self.text.out.anchor(id),
                CoreEvent::Append(id, more, links) => self.text.append(id, more, links),
                CoreEvent::After(id, line) => self.text.after(id, line),
                CoreEvent::Modal(on) => {
                    self.modal = on;
                    if !on { self.give_back() } else if self.connected { self.panes.hold(&self.key_win) } else { self.leave_field() }
                    // What a pane said of the place that was pressed goes.
                    if on {
                        (self.to_core)(UiEvent::Mouse { win: String::new(), what: "leave", x: 0.0, y: 0.0, shift: false });
                    }
                }
                CoreEvent::OwnModal(pane) => {
                    self.menu_pane = pane;
                    if self.menu_pane.is_empty() { self.give_back() } else if self.menu_pane == self.key_win { self.panes.hold(&self.key_win) }
                }
                CoreEvent::Pick => {
                    let (to_core, check) = (self.to_core.clone(), !image::DIALOGS.load(std::sync::atomic::Ordering::Relaxed));
                    std::thread::spawn(move || to_core(pick_map(check)));
                }
                CoreEvent::Cells { win, id, cells } => {
                    if win.is_empty() {
                        if let Some(w) = &mut self.win {
                            w.gfx.text(id, cells);
                        }
                    } else if let Some((_, w, new)) = self.tools.values_mut().find(|t| t.0 == win) {
                        w.gfx.text(id, cells);
                        *new = true;
                    }
                }
                CoreEvent::Tool { id, title: None, .. } => {
                    self.tools_new.retain(|t| t.0 != id);
                    self.tools.retain(|_, t| t.0 != id);
                    if self.over.strip_prefix("tool/") == Some(&id) {
                        self.over.clear();
                    }
                }
                CoreEvent::Tool { id, title: Some(title), size } => match self.tools.values().find(|t| t.0 == id) {
                    Some((_, w, _)) => {
                        w.window.set_title(&title);
                        w.window.focus_window();
                    }
                    None => self.tools_new.push((id, title, size)),
                },
                CoreEvent::Copy { text, primary } => self.copy(text, primary),
                CoreEvent::Fill(s) if self.settling => self.kept_keys.push_back(Kept::Word(s)),
                CoreEvent::Fill(s) => self.input.put_word(&s),
                CoreEvent::ResetDead => {
                    for w in self.win.iter().chain(self.tools.values().map(|t| &t.1)) {
                        w.window.reset_dead_keys();
                    }
                }
                CoreEvent::Browse(address) => self.open(address),
                CoreEvent::Fullscreen => {
                    if let Some(w) = &self.win {
                        fill_screen(&w.window);
                    }
                }
                CoreEvent::FillOwn(pane) => {
                    if let Some(w) = self.own_win(&pane) {
                        fill_screen(&w.window);
                    }
                }
                CoreEvent::Look(l) => {
                    if look::set(&l) {
                        self.letters();
                    }
                }
                CoreEvent::Unsaved(on) => {
                    self.unsaved = on;
                    self.asking &= self.connected || on;
                }
                // (What is not saved is asked about, as when the window is closed.)
                CoreEvent::Quit if self.unsaved && !self.asking => self.asking = true,
                CoreEvent::Quit => self.quit = true,
                CoreEvent::Closing(on) => {
                    self.closing = on.then_some(true);
                    self.asking &= !on || self.unsaved;
                }
                CoreEvent::Restart => (self.quit, self.restart) = (true, true),
                CoreEvent::Ready => self.ready = true,
                CoreEvent::Settled(late) => {
                    (self.settling, self.deaf) = (false, false);
                    self.late |= late;
                }
                CoreEvent::Panel(Panel::Cursor(c)) => self.cursor(&c),
                CoreEvent::Panel(p) => {
                    // (The core says itself where the keys are: what was left there is past.)
                    let field = matches!(&p, Panel::Focus(pane, ..) if !pane.is_empty());
                    if let Panel::Focus(pane, ..) = &p {
                        self.left.remove(&self.panes.window_of(pane));
                    }
                    self.panes.take(p);
                    // (Asked for before the core hung: the player types in the input line by now.)
                    if field && self.deaf {
                        self.leave_field();
                    }
                }
            }
        }
    }

    /// A played run takes the place of the game's text and panes, or gives it back.
    fn player(&mut self, p: Option<([f32; 4], u32)>) {
        self.end_find();
        let Some(win) = &mut self.win else { return };
        let (was, stage) = (win.stage, p.map(|p| p.0));
        win.stage = stage;
        if p.is_none() {
            self.shown = None;
        }
        match (p, self.aside.is_some()) {
            (Some(_), false) => self.aside = Some(std::mem::take(&mut self.text)),
            (None, true) => self.text = self.aside.take().unwrap_or_default(),
            _ => {}
        }
        if was.is_some() != stage.is_some() {
            // (Those that come are told whole.)
            self.panes = Panes::default();
        }
        self.text.band = p.map(|p| p.1);
        if was != stage {
            self.tell_size();
            self.place();
        }
    }
    /// The menus have every key, and the mouse wherever it is.
    fn shut(&self) -> bool {
        self.modal && self.aside.is_none()
    }
    /// The mouse does something in a played run: what lies over it shows.
    fn stir(&mut self, now: bool, rows: f32) {
        if self.aside.is_some() && (now || self.stirred.elapsed() > STIR) {
            self.stirred = Instant::now();
            (self.to_core)(UiEvent::Stir(rows));
        }
    }

    fn seen(&mut self, on: bool) {
        if self.unseen == on {
            self.unseen = !on;
            (self.to_core)(UiEvent::Seen(on));
        }
    }
    /// winit says nothing on Wayland of a window nobody sees, but a compositor asks for no new
    /// picture of one: a redraw asked for after this picture then never comes. The start page alone
    /// asks (a game counts seen or not), so nothing of this is on the game's path.
    fn look(&mut self) {
        if !self.modal || self.connected {
            self.awaited = false;
            return self.seen(true);
        }
        if self.awaited {
            return self.seen(false);
        }
        let Some(w) = &self.win else { return };
        w.window.pre_present_notify();
        self.draw();
        if let Some(w) = &self.win {
            w.window.request_redraw();
            self.awaited = true;
        }
    }

    /// The window's last picture is on the screen: the weather and the map may go on. `false`: nobody waited for that.
    fn on_screen(&mut self, id: WindowId, at: Instant) -> bool {
        let map = self.map_shown_in(id);
        let sky = std::mem::take(&mut self.sky_awaited);
        if sky {
            if let Some(hz) = self.win.as_ref().and_then(|w| w.window.current_monitor()).and_then(|m| m.refresh_rate_millihertz()) {
                map::SCREEN.store(hz, Relaxed);
            }
            let _ = self.to_sky.send(if std::mem::take(&mut self.sky_again) { sky::SkyIn::ShownAgain(at) } else { sky::SkyIn::Shown(Some(at)) });
            if sky::AGAIN.swap(false, Relaxed) {
                (self.sky_new, self.sky_again) = (true, true);
                self.draw();
            }
        }
        sky || map
    }

    /// Only to say that the map's picture is on the screen there.
    fn map_shown_in(&mut self, id: WindowId) -> bool {
        let due = self.map_awaited.remove(&id);
        if due && !self.unseen {
            let window = self.own.get(&id).map(|o| &o.1.window).or(self.win.as_ref().map(|w| &w.window));
            if let Some(hz) = window.and_then(|w| w.current_monitor()).and_then(|m| m.refresh_rate_millihertz()) {
                map::SCREEN.store(hz, Relaxed);
            }
            map::shown();
        }
        due
    }

    fn copy(&self, t: String, primary: bool) {
        if self.playing {
            println!("copied {t:?}"); // a check leaves the clipboard alone
        } else if let Some(c) = &self.clipboard {
            if primary { c.store_primary(t) } else { c.store(t) }
        }
    }

    /// The mouse is on the game's text there, or away from it.
    fn on_link(&mut self, el: &ActiveEventLoop, at: Option<(f32, f32)>) {
        // (A drag goes on outside the window, and its place is `drag`'s.)
        if self.text.dragging() || !self.text.point(at) {
            return;
        }
        let cell = self.cell();
        if let Some(win) = &self.win {
            tell_link(&self.text, &mut self.told_link, &mut self.panes, &win.window, cell);
        }
        self.draw_soon(el);
    }
    fn on_text(&self) -> bool {
        self.over.is_empty() && !self.shut() && !self.on_menu() && !self.on_pane()
    }

    /// The player clicked a link: the desktop's own browser takes it. No shell is in between.
    fn open(&self, address: String) {
        if !output::may_open(&address) {
            return;
        }
        if self.playing {
            return println!("opened {address}");
        }
        let run = move || {
            if let Err(e) = system::open_link(&address) {
                log::say(&format!("a link did not open: {e}"));
            }
        };
        let _ = std::thread::Builder::new().name("link".into()).spawn(run);
    }

    /// The letters are others or the padding is, and with them every cell's place.
    fn letters(&mut self) {
        let own = self.own.values_mut().map(|o| &mut o.1);
        let texts = self.editors.values_mut().map(|e| &mut e.1);
        let tools = self.tools.values_mut().map(|t| &mut t.1);
        for w in self.win.iter_mut().chain(own).chain(texts).chain(tools) {
            let cell = cell_for(&w.window);
            if !w.gfx.has(cell) {
                w.surface.make_current().expect("make current");
                w.gfx.set_cell(cell);
            }
        }
        self.tell_size();
        for (pane, win) in self.own.values() {
            self.tell_own(pane, win);
        }
        for (id, win, _) in self.tools.values() {
            self.tell_tool(id, win);
        }
        self.place();
    }

    fn tell_size(&self) {
        let Some(win) = &self.win else { return };
        let g = win.grid();
        let (cols, rows) = ((g.w / g.cw) as u16, (g.h / g.ch) as u16);
        let s = win.window.inner_size();
        (self.to_core)(UiEvent::Size { cols, rows, cell: [g.cw, g.ch, scale_of(&win.window)], px: [g.w, g.h], whole: [s.width as f32, s.height as f32], full: win.window.fullscreen().is_some() });
    }

    fn tell_own(&self, pane: &str, win: &Win) {
        let g = win.grid();
        let (cols, rows) = ((g.w / g.cw - 1.0).max(1.0) as u16, (g.h / g.ch).max(1.0) as u16);
        (self.to_core)(UiEvent::Own { pane: pane.into(), cols, rows, cell: [g.cw, g.ch, scale_of(&win.window)], px: [g.w, g.h], full: win.window.fullscreen().is_some() });
    }
    fn own_win(&self, pane: &str) -> Option<&Win> {
        self.own.values().find(|o| o.0 == pane).map(|o| &o.1)
    }

    fn tell_tool(&self, id: &str, win: &Win) {
        let g = win.grid();
        (self.to_core)(UiEvent::Tool { id: id.into(), what: "size", px: [g.w, g.h], cell: [g.cw, g.ch, scale_of(&win.window)] });
    }

    /// Draws at once, without waiting for the compositor's frame clock; only
    /// a flood is held to one picture per `MIN_GAP`. Game text waits for the
    /// last picture with game text, never for one of the panes' or the map's.
    fn draw_soon(&mut self, el: &ActiveEventLoop) {
        let last = if self.fresh { self.last_text } else { self.last_draw };
        if last.elapsed() >= MIN_GAP {
            self.draw();
        } else {
            self.dirty = true;
            self.wait(el);
        }
    }

    /// The caret blinks: only while the app has the keys and the line shows it.
    fn blinks(&self) -> bool {
        look::blink() && (self.focused || self.playing) && !self.modal && self.panes.focus.is_none() && self.input.selection().is_none()
    }
    fn lit_now(&self) -> bool {
        !self.blinks() || (self.still.elapsed().as_millis() / BLINK.as_millis()).is_multiple_of(2)
    }
    /// Sleeps until something is to be drawn.
    fn wait(&self, el: &ActiveEventLoop) {
        let flood = self.dirty.then(|| if self.fresh { self.last_text } else { self.last_draw } + MIN_GAP);
        let turn = self.blinks().then(|| self.still + BLINK * (self.still.elapsed().as_millis() / BLINK.as_millis() + 1) as u32);
        let pull = (self.text.pull() != 0).then(|| self.last_pull + PULL);
        let held = self.settling.then(|| self.held_since + HOLD);
        el.set_control_flow(flood.into_iter().chain(turn).chain(pull).chain(held).min().map_or(ControlFlow::Wait, ControlFlow::WaitUntil));
    }

    fn draw(&mut self) {
        self.fit();
        trace::took("draw", || self.draw_now());
    }

    /// A window may have another size than the last that was said of it: on a Mac, out of fullscreen, the client once stood in a part of it, with grey beside.
    fn fit(&mut self) {
        if let Some(win) = self.win.as_ref().filter(|w| !w.fits()) {
            win.resize(win.window.inner_size());
            self.tell_size();
            self.place();
        }
        for (pane, win) in self.own.values().filter(|o| !o.1.fits()) {
            win.resize(win.window.inner_size());
            self.tell_own(pane, win);
        }
    }

    fn draw_now(&mut self) {
        self.lit = self.lit_now();
        let Some(win) = &mut self.win else { return };
        // Another window may have drawn, opened or closed since.
        if !win.surface.is_current() {
            win.surface.make_current().expect("make current");
        }
        let grid = win.grid();
        let [gx, gy, gw, gh] = self.game;
        let [ix, y, w, line_h] = self.line;
        let picture = self.pictures.lock().unwrap().show().and_then(|p| Some(map::Picture { tex: system::seen(&win.gfx.gl, p.tex, false)?, ..p }));
        let origin = win.origin();
        let played = win.stage.is_some();
        let mut layers = self.layers.lock().unwrap().show().unwrap_or_default();
        for l in [&mut layers.back, &mut layers.front, &mut layers.sheet] {
            *l = l.and_then(|t| system::seen(&win.gfx.gl, t, true));
        }
        let g = &mut win.gfx;
        g.map = picture;
        if played {
            // What it stands on (the start page's sky, its box), and its own ground. It has no weather, as in the web.
            let pad = (look::padding() * g.cell.scale).round();
            let s = win.window.inner_size();
            g.origin = (pad, pad);
            g.weather(if layers.page { layers } else { sky::Layers::default() }, s.width as f32 - 2.0 * pad, s.height as f32 - 2.0 * pad);
            g.front();
            g.lay_menus(9);
            g.origin = origin;
            g.rect(-pad, -pad, grid.w + 2.0 * pad, grid.h + 2.0 * pad, rgb(look::BG, 0));
        } else {
            g.origin = origin;
            g.weather(layers, grid.w, grid.h);
            g.sky(None);
        }
        let Cell { w: cw, .. } = g.cell;
        self.shown.as_mut().unwrap_or(&mut self.text).draw(g, gx, gy, gw, gh);
        g.balloons(true, None);
        tell_link(&self.text, &mut self.told_link, &mut self.panes, &win.window, grid.cell(self.mouse.0, self.mouse.1));
        // The input line: `> `, then the text; what is selected is inverse. (A played run has none.)
        if !played {
            let input = self.find.as_ref().map_or(&self.input, |f| &f.0);
            let (prompt, said) = match &self.find {
                None => (">", String::new()),
                Some((f, _)) if f.text().is_empty() => ("Find:", "Enter older   Shift+Enter newer   Esc".into()),
                Some((_, (0, _))) => ("Find:", "nothing found".into()),
                Some((_, (n, of))) => ("Find:", format!("{n} of {of}")),
            };
            for (i, c) in prompt.chars().enumerate() {
                g.char(ix + i as f32 * cw, y, c, 0, rgb(ECHO, 0));
            }
            let x0 = ix + (prompt.len() + 1) as f32 * cw;
            let mut cols = (w / cw).max(1.0) as usize - prompt.len();
            cols = cols.saturating_sub(1).max(1);
            if !said.is_empty() && cols > said.len() + 12 {
                cols -= said.len() + 1;
                for (i, c) in said.chars().enumerate() {
                    g.char(x0 + (cols + i) as f32 * cw, y, c, 0, rgb(8, 0));
                }
            }
            let text = input.shown();
            let first = (input.caret() + 1).saturating_sub(cols);
            self.input_first = first;
            let sel = input.selection().map_or(0..0, |(a, b)| a..b);
            for (i, c) in text.iter().enumerate().skip(first).take(cols) {
                let x = x0 + (i - first) as f32 * cw;
                if sel.contains(&i) {
                    g.rect(x, y, cw, line_h, rgb(look::FG, 0));
                }
                g.char(x, y, *c, 0, if sel.contains(&i) { rgb(look::BG, 0) } else { rgb(ECHO, 0) });
            }
            // The rest of an earlier line, greyed.
            let ghost: Vec<char> = if self.find.is_none() && look::autosuggest() && self.panes.focus.is_none() { self.input.suggestion().chars().collect() } else { vec![] };
            for (i, c) in ghost.iter().enumerate().take((first + cols).saturating_sub(text.len())) {
                g.char(x0 + (text.len() + i - first) as f32 * cw, y, *c, 0, rgb(8, 0));
            }
            if self.panes.focus.is_none() && sel.is_empty() && self.lit {
                let at = input.caret() - first;
                let ([dx, dy, dw, dh], block) = look::caret(&g.cell);
                let x = x0 + at as f32 * cw;
                g.rect(x + dx, y + dy, dw, dh, rgb(look::FG, 0));
                if let Some(c) = text.get(first + at).or(ghost.first()).filter(|_| block) {
                    g.char(x, y, *c, 0, rgb(look::BG, 0));
                }
            }
        }
        self.panes.draw(g, "", grid);
        if !played {
            g.front();
        }
        scene::draw_menus(g, grid.w, grid.h);
        self.asked = self.asking.then(|| self.asked.unwrap_or_else(Instant::now));
        if self.asking {
            notice(g, grid.w, grid.h, &[if self.unsaved { "What is new is not saved, and is lost if you close." } else { "Your character is still in the game." }, "", "Enter   close anyway", "Esc     stay"]);
        }
        win.show();
        let shot = self.shot.take_if(|(_, at)| at.elapsed() > self.shot_after).map(|s| s.0);
        if let Some(path) = &shot {
            win.picture(path);
        }
        if self.marks {
            eprintln!("mark {}", if self.fresh { "text" } else { "other" });
        }
        let text = std::mem::take(&mut self.fresh);
        if text {
            self.last_text = Instant::now();
        }
        // The weather gets no further than the screen asks for: a window that nobody sees has none.
        let sky = std::mem::take(&mut self.sky_new);
        // Nor does what moves by itself on the map.
        let map = std::mem::take(&mut win.gfx.map_drawn) && !map::SHOWN.load(Relaxed);
        if sky || map {
            win.window.pre_present_notify();
        }
        win.surface.swap().expect("swap");
        if picture != self.map_shown {
            self.map_shown = picture;
            trace::lag(picture.and_then(|p| p.of));
        }
        // (Not after game text: what waits for this is what the next picture would have waited for.)
        if !text {
            win.surface.next_buffer();
        }
        if !played {
            // (The weather keeps out of the text's way: core/sky2/reach.ts.)
            sky::reach(self.shown.as_ref().unwrap_or(&self.text).reach(), win.gfx.cell.scale);
        }
        if sky && self.hidden {
            let _ = self.to_sky.send(sky::SkyIn::Shown(None)); // (A check's window is never seen.)
        } else if sky {
            tell_when_shown(&self.beat, &win.window);
            self.sky_awaited = true;
        }
        if map && self.hidden {
            map::shown();
        } else if map {
            tell_when_shown(&self.beat, &win.window);
            self.map_awaited.insert(win.window.id());
        }
        for (id, own) in self.own.values_mut() {
            own.surface.make_current().expect("make current");
            let grid = own.grid();
            own.gfx.map = picture;
            self.panes.draw(&mut own.gfx, id, grid);
            own.show();
            if let Some(path) = &shot {
                own.picture(&format!("{path}.{id}"));
            }
            // A check's windows are never shown: they would come up where somebody works.
            let map = std::mem::take(&mut own.gfx.map_drawn) && !map::SHOWN.load(Relaxed);
            if self.hidden {
                if map {
                    map::shown();
                }
                continue;
            }
            if map {
                own.window.pre_present_notify();
            }
            own.surface.swap().expect("swap");
            if map {
                tell_when_shown(&self.beat, &own.window);
                self.map_awaited.insert(own.window.id());
            }
        }
        for (e, w, _) in self.editors.values_mut() {
            w.surface.make_current().expect("make current");
            let s = w.window.inner_size();
            e.draw(&mut w.gfx, s.width as f32, s.height as f32);
            w.show();
            if let Some(path) = &shot {
                w.picture(&format!("{path}.{}", e.key));
            }
            if !self.hidden {
                w.surface.swap().expect("swap");
            }
        }
        for (id, w, new) in self.tools.values_mut() {
            if !std::mem::take(new) && shot.is_none() {
                continue;
            }
            w.surface.make_current().expect("make current");
            let s = w.window.inner_size();
            scene::draw_menus(&mut w.gfx, s.width as f32, s.height as f32);
            w.show();
            if let Some(path) = &shot {
                w.picture(&format!("{path}.{id}"));
            }
            if !self.hidden {
                w.surface.swap().expect("swap");
            }
        }
        if shot.is_some() && !std::mem::take(&mut self.snap) {
            // As a player's exit: everything is saved.
            let (tx, rx) = channel();
            (self.to_core)(UiEvent::Quit(tx));
            ending::saved(&rx);
            // (Without the graphics driver's own farewell: the map and the weather may still be drawing.)
            system::exit_now(0)
        }
        self.last_draw = Instant::now();
        self.dirty = false;
    }

    /// Where the game's text and the input line are now, in pixels.
    fn place(&mut self) {
        let Some(win) = &self.win else { return };
        let g = win.grid();
        let line = g.ch;
        let l = &self.panes.layout;
        if l.game[2] == 0.0 {
            // Nothing said yet, or P1a's core: the whole window.
            let rows = (g.h / g.ch).floor().max(2.0) - 1.0;
            self.game = [0.0, 0.0, g.w, rows * line];
            self.line = [0.0, rows * line, g.w, line];
            return;
        }
        let cols = (g.w / g.cw).floor();
        let right = |r: scene::Rect| if r[0] + r[2] >= cols { g.w } else { ((r[0] + r[2]) * g.cw).round() };
        let (r, x) = (l.input, (l.input[0] * g.cw).round());
        let y = (g.y0 + r[1] * g.ch).round();
        self.line = [x, y, right(r) - x, g.ch];
        let (r, x) = (l.game, (l.game[0] * g.cw).round());
        let y = if r[1] <= 0.0 { 0.0 } else { (g.y0 + r[1] * g.ch).round() };
        self.game = [x, y, right(r) - x, (g.y0 + (r[1] + r[3]) * g.ch).round() - y];
    }

    fn cursor(&self, name: &str) {
        let icon = match name {
            "pointer" => CursorIcon::Pointer,
            "grab" => CursorIcon::Grab,
            "grabbing" => CursorIcon::Grabbing,
            "ew" => CursorIcon::EwResize,
            "ns" => CursorIcon::NsResize,
            "nwse" => CursorIcon::NwseResize,
            "nesw" => CursorIcon::NeswResize,
            "text" => CursorIcon::Text,
            _ => CursorIcon::Default,
        };
        let tool = self.over.strip_prefix("tool/").and_then(|id| self.tools.values().find(|t| t.0 == id)).map(|t| &t.1);
        let own = self.own.values().find(|o| o.0 == self.over).map(|o| &o.1).or(tool);
        if let Some(w) = own.or(self.win.as_ref()) {
            w.window.set_cursor(icon);
        }
    }

    /// Opens and closes the panes' own windows as the core has it.
    fn own_windows(&mut self, el: &ActiveEventLoop) {
        // A window that goes takes the keys of its field along: neither the client nor a new window goes on in it.
        for (_, (id, _)) in self.own.extract_if(|_, (id, _)| !self.panes.own().any(|b| b.id == *id)).collect::<Vec<_>>() {
            self.left.remove(&id);
            if let Some(f) = self.panes.focus.take_if(|f| f.pane == id).or_else(|| self.panes.held.take_if(|h| h.1.pane == id).map(|h| h.1)) {
                self.panes.seq += 1;
                (self.to_core)(UiEvent::Field { pane: f.pane, id: f.id, what: "away", text: f.input.text(), seq: self.panes.seq });
            }
        }
        let (Some(screen), Some(cell)) = (&self.screen, self.win.as_ref().map(|w| w.gfx.cell)) else { return };
        for b in self.panes.own() {
            if let Some((_, w)) = self.own.values().find(|o| o.0 == b.id) {
                w.window.set_title(&b.title);
                continue;
            }
            let size = winit::dpi::PhysicalSize::new((b.rect[2] * cell.w).ceil(), (b.rect[3] * cell.h).ceil());
            let name = format!("mumecockpit-{}", b.id.replace('/', "-"));
            let attrs = system::named(Window::default_attributes(), &name, "pane").with_title(&b.title).with_inner_size(size);
            let window = screen.window(el, attrs).expect("a window");
            let win = open(window, screen, self.win.as_ref().map(|w| &w.surface));
            self.own.insert(win.window.id(), (b.id.clone(), win));
        }
    }

    /// Opens the menus' own windows.
    fn tool_windows(&mut self, el: &ActiveEventLoop) {
        let (Some(screen), Some(main)) = (&self.screen, &self.win) else { return };
        for (id, title, [w, h]) in std::mem::take(&mut self.tools_new) {
            let size = winit::dpi::LogicalSize::new(w, h);
            let attrs = system::named(Window::default_attributes(), &format!("mumecockpit-{id}"), "tool").with_title(&title).with_inner_size(size);
            let window = screen.window(el, attrs).expect("a window");
            let win = open(window, screen, Some(&main.surface));
            self.tell_tool(&id, &win);
            self.tools.insert(win.window.id(), (id, win, true));
        }
    }

    /// An event of a window of the menus'.
    fn tool_event(&mut self, el: &ActiveEventLoop, at: WindowId, ev: WindowEvent) {
        let Some((id, w, new)) = self.tools.get_mut(&at) else { return };
        let id = id.clone();
        let (k, ch) = (scale_of(&w.window), w.gfx.cell.h);
        let says = |what| UiEvent::Tool { id: id.clone(), what, px: [0.0; 2], cell: [0.0; 3] };
        match ev {
            WindowEvent::CloseRequested => (self.to_core)(says("close")),
            WindowEvent::Focused(false) => (self.to_core)(says("blur")),
            WindowEvent::Resized(s) => {
                w.resize(s);
                *new = true;
                let (id, w, _) = &self.tools[&at];
                self.tell_tool(id, w);
                self.draw();
            }
            WindowEvent::ScaleFactorChanged { .. } => {
                let _ = w.surface.make_current();
                w.gfx.set_cell(cell_for(&w.window));
                *new = true;
                let (id, w, _) = &self.tools[&at];
                self.tell_tool(id, w);
            }
            WindowEvent::RedrawRequested => {
                *new = true;
                self.draw();
            }
            WindowEvent::ModifiersChanged(m) => self.mods = system::held(m.state()),
            WindowEvent::KeyboardInput { event: e, .. } if e.state == ElementState::Pressed => self.menu_press(&id, keys::name(e.physical_key, self.mods), &e.logical_key, e.text.as_deref()),
            WindowEvent::CursorMoved { position: p, .. } => {
                self.over = format!("tool/{id}");
                self.tool_mouse(&id, "move", (p.x as f32, p.y as f32), k, 0.0);
            }
            WindowEvent::CursorLeft { .. } => self.tool_mouse(&id, "leave", self.mouse, k, 0.0),
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => {
                let down = state == ElementState::Pressed;
                let n = if down { self.count_click() } else { 0 };
                self.tool_mouse(&id, if down { "down" } else { "up" }, self.mouse, k, n as f32);
            }
            WindowEvent::MouseInput { state: ElementState::Pressed, button: MouseButton::Middle, .. } => {
                self.tool_mouse(&id, "down", self.mouse, k, 1.0);
                self.tool_mouse(&id, "up", self.mouse, k, 0.0);
                self.paste_primary(&id);
            }
            WindowEvent::MouseWheel { delta, .. } => {
                let rows = self.wheel_rows(delta, ch);
                if rows != 0.0 {
                    self.tool_mouse(&id, "wheel", self.mouse, k, rows);
                }
            }
            _ => {}
        }
        let _ = el;
    }
    fn tool_mouse(&mut self, id: &str, what: &'static str, at: (f32, f32), k: f32, n: f32) {
        self.mouse = at;
        (self.to_core)(UiEvent::MenuMouse { win: id.into(), what, x: at.0 / k, y: at.1 / k, n, shift: self.mods.shift_key() });
    }
    /// What was selected last, for the menus.
    fn paste_primary(&self, win: &str) {
        if let Some(text) = self.clipboard.as_ref().filter(|_| !self.playing).and_then(|c| c.load_primary()) {
            (self.to_core)(UiEvent::MenuKey { win: win.into(), name: "Paste".into(), text, letter: String::new() });
        }
    }
    /// Whole rows down of the wheel; what is left waits for the next turn.
    fn wheel_rows(&mut self, delta: MouseScrollDelta, ch: f32) -> f32 {
        self.wheel -= match delta {
            MouseScrollDelta::LineDelta(_, y) => y * 3.0,
            MouseScrollDelta::PixelDelta(p) => p.y as f32 / ch,
        };
        let rows = self.wheel.trunc();
        self.wheel -= rows;
        rows
    }
    /// The second press of a double click that closed a window with its first: it was not meant for
    /// what stood behind (a pane taken home left the mouse on the cross of another).
    fn is_stray(&mut self, id: WindowId, down: bool) -> bool {
        if !down {
            return std::mem::take(&mut self.stray);
        }
        let there = |w: &WindowId| self.win.as_ref().is_some_and(|m| m.window.id() == *w) || self.own.contains_key(w) || self.tools.contains_key(w) || self.editors.contains_key(w);
        self.stray = self.pressed.is_some_and(|(w, at)| !there(&w) && at.elapsed() < Duration::from_millis(500));
        if !self.stray {
            self.pressed = Some((id, Instant::now()));
        }
        self.stray
    }
    /// The button went down: how many times in a row now.
    fn count_click(&mut self) -> u32 {
        let (x, y) = self.mouse;
        let (at, (px, py), n) = self.click;
        let again = at.elapsed() < Duration::from_millis(400) && (x - px).abs() + (y - py).abs() < 8.0;
        self.click = (Instant::now(), (x, y), if again { n % 3 + 1 } else { 1 });
        self.click.2
    }
    /// A key for the menus of a window ('' the client's).
    fn menu_press(&self, win: &str, name: Option<String>, key: &Key, text: Option<&str>) {
        let held = self.mods.control_key() || self.mods.alt_key();
        let letter = match key {
            Key::Character(c) if held => c.to_lowercase(),
            _ => String::new(),
        };
        let text = if held { "" } else { text.unwrap_or("") };
        // (Where a key has no letter of its own, as in another script, its place counts.)
        let paste = (self.mods.control_key() && !self.mods.alt_key() && (letter == "v" || !letter.is_ascii() && name.as_deref() == Some("Ctrl+V"))) || name.as_deref() == Some("Shift+Insert");
        let win = win.to_string();
        let event = match self.clipboard.as_ref().filter(|_| paste).and_then(|c| c.load()) {
            Some(text) => UiEvent::MenuKey { win, name: "Paste".into(), text, letter: String::new() },
            None => UiEvent::MenuKey { win, name: menu_key(name, key), text: text.into(), letter },
        };
        (self.to_core)(event);
    }

    /// Opens the windows for MUME's texts.
    fn editor_windows(&mut self, el: &ActiveEventLoop) {
        let (Some(screen), Some(win)) = (&self.screen, &self.win) else { return };
        for (key, title, text, read_only, most) in self.editors_new.drain(..) {
            let c = win.gfx.cell;
            let size = winit::dpi::PhysicalSize::new(c.w * 82.0, c.h * 30.0);
            let attrs = system::named(Window::default_attributes(), "mumecockpit-edit", "edit").with_title(&title).with_inner_size(size);
            let window = screen.window(el, attrs).expect("a window");
            let w = open(window, screen, Some(&win.surface));
            self.editors.insert(w.window.id(), (Editor::new(key, &text, read_only, most), w, false));
        }
    }

    fn editor_does(&mut self, id: WindowId, does: Does) {
        let Some((e, _, _)) = self.editors.get_mut(&id) else { return };
        match does {
            Does::Nothing => {}
            Does::Send => (self.to_core)(UiEvent::Edited { key: e.key.clone(), does: "send", text: e.text() }),
            Does::Close => (self.to_core)(UiEvent::Edited { key: e.key.clone(), does: "close", text: String::new() }),
            Does::Remake(does, text) => (self.to_core)(UiEvent::Edited { key: e.key.clone(), does, text }),
            Does::Copy(s) => {
                if let Some(c) = self.clipboard.as_ref().filter(|_| !self.playing) {
                    c.store(s);
                }
            }
            Does::Paste => {
                if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load()) {
                    e.insert(&t.replace("\r\n", "\n"), false);
                }
            }
        }
    }

    /// An event of a text's window.
    fn editor_event(&mut self, el: &ActiveEventLoop, id: WindowId, ev: WindowEvent) {
        let Some((e, w, held)) = self.editors.get_mut(&id) else { return };
        let (cw, ch) = (w.gfx.cell.w, w.gfx.cell.h);
        let does = match ev {
            WindowEvent::CloseRequested => e.close(),
            WindowEvent::KeyboardInput { event, .. } if event.state == ElementState::Pressed => e.press(self.mods, &event.logical_key, event.text.as_deref()),
            WindowEvent::ModifiersChanged(m) => {
                self.mods = system::held(m.state());
                return;
            }
            WindowEvent::Resized(s) => {
                w.resize(s);
                return self.draw();
            }
            WindowEvent::ScaleFactorChanged { .. } => {
                let _ = w.surface.make_current();
                return w.gfx.set_cell(cell_for(&w.window));
            }
            WindowEvent::RedrawRequested => return self.draw(),
            WindowEvent::MouseWheel { delta, .. } => {
                e.wheel(match delta {
                    MouseScrollDelta::LineDelta(_, y) => (y * -3.0) as isize,
                    MouseScrollDelta::PixelDelta(p) => (-p.y as f32 / ch).round() as isize,
                });
                Does::Nothing
            }
            WindowEvent::CursorMoved { position: p, .. } => {
                self.mouse = (p.x as f32, p.y as f32);
                if !*held {
                    return;
                }
                e.point(self.mouse.0 / cw, self.mouse.1 / ch, true);
                Does::Nothing
            }
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => {
                *held = state == ElementState::Pressed;
                if *held {
                    e.point(self.mouse.0 / cw, self.mouse.1 / ch, self.mods.shift_key());
                }
                Does::Nothing
            }
            _ => return,
        };
        self.editor_does(id, does);
        self.draw_soon(el);
    }

    /// The window is to close: a character in the game is asked about once, by
    /// the core, which has Exit's stars. One that does not answer: here.
    fn close(&mut self, el: &ActiveEventLoop) {
        if self.asking || self.closing.is_some() || !self.connected && !self.unsaved {
            return el.exit();
        }
        if self.unsaved || self.raw {
            self.asking = true;
            return self.draw();
        }
        self.closing = Some(false);
        (self.to_core)(UiEvent::Tool { id: String::new(), what: "close", px: [0.0; 2], cell: [0.0; 3] });
        let proxy = self.proxy.clone();
        std::thread::spawn(move || {
            std::thread::sleep(ANSWER);
            proxy.send_event(AppEvent::Unasked)
        });
    }

    /// Where the client's cells begin.
    fn origin(&self) -> (f32, f32) {
        self.win.as_ref().map_or((0.0, 0.0), |w| w.origin())
    }
    /// The mouse in the cells of the window it is in.
    fn cell(&self) -> (f32, f32) {
        let own = self.own.values().find(|o| o.0 == self.over).map(|o| o.1.grid());
        let Some(g) = own.or_else(|| self.win.as_ref().map(|w| w.grid())) else { return (0.0, 0.0) };
        g.cell(self.mouse.0, self.mouse.1)
    }

    /// The mouse is over a pane, or on a dock's side, which can be dragged.
    fn on_pane(&self) -> bool {
        if self.raw {
            return false;
        }
        let (cx, cy) = self.cell();
        if !self.over.is_empty() || self.panes.at("", cx, cy).is_some() {
            return true;
        }
        let (x, y) = self.mouse;
        let [gx, gy, gw, gh] = self.game;
        let [ix, iy, iw, ih] = self.line;
        // (Below the input line there is less than a row left: it is the line's too.)
        !(x >= gx && x < gx + gw && y >= gy && y < gy + gh || x >= ix && x < ix + iw && y >= iy && (y < iy + ih || iy + 2.0 * ih > self.height()))
    }

    fn height(&self) -> f32 {
        self.win.as_ref().map_or(0.0, |w| w.grid().h)
    }

    /// The mouse is the menus': on a sheet, or anywhere while they have it.
    fn on_menu(&self) -> bool {
        let Some(win) = self.win.as_ref().filter(|_| self.over.is_empty()) else { return false };
        let k = scale_of(&win.window);
        let (ox, oy) = win.origin();
        let (x, y) = ((self.mouse.0 + ox) / k, (self.mouse.1 + oy) / k);
        self.modal && !win.on_stage(self.mouse) || self.menu_drag || win.gfx.sheets.iter().any(|(p, _)| p.hit && x >= p.rect[0] && x < p.rect[0] + p.rect[2] && y >= p.rect[1] && y < p.rect[1] + p.rect[3])
    }

    fn tell_menu(&self, what: &'static str, n: f32) {
        let k = self.win.as_ref().map_or(1.0, |w| scale_of(&w.window));
        let (ox, oy) = self.origin();
        (self.to_core)(UiEvent::MenuMouse { win: String::new(), what, x: (self.mouse.0 + ox) / k, y: (self.mouse.1 + oy) / k, n, shift: self.mods.shift_key() });
    }

    fn tell_mouse(&self, what: &'static str) {
        let (x, y) = self.cell();
        (self.to_core)(UiEvent::Mouse { win: self.over.clone(), what, x, y, shift: self.mods.shift_key() });
    }

    /// Shift lets a dragged pane float: it shows at once.
    fn set_mods(&mut self, m: ModifiersState) {
        let shift = self.mods.shift_key() != m.shift_key();
        self.mods = m;
        if shift && self.pane_drag {
            self.tell_mouse("move");
        }
    }

    /// The field that has the keys loses them, or says what was done.
    fn tell_field(&mut self, what: &'static str, text: String) {
        if let Some(f) = &self.panes.focus {
            self.panes.seq += 1;
            (self.to_core)(UiEvent::Field { pane: f.pane.clone(), id: f.id, what, text, seq: self.panes.seq });
        }
    }

    /// Text for the line that has the keys: a pane's field, or the input line.
    fn paste(&mut self, t: &str) {
        let most = self.panes.focused().map(|f| f.6);
        let (Some(f), Some(most)) = (&mut self.panes.focus, most) else {
            let Some((f, at)) = &mut self.find else { return self.input.insert(&input::one_line(t)) };
            f.insert(&input::one_line(t));
            return *at = self.text.look_for(&f.text());
        };
        let taken = f.input.selection().map_or(0, |(a, b)| b - a);
        let room = most.saturating_sub(f.input.text().chars().count() - taken);
        f.input.insert(&input::one_line(t).chars().take(room).collect::<String>());
        let now = f.input.text();
        self.tell_field("change", now);
    }

    /// A key in a pane's text field.
    fn on_field_key(&mut self, name: Option<String>, key: &Key, text: Option<&str>) {
        let given = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Tab", "Shift+Tab"];
        let Some((most, more)) = self.panes.focused().map(|f| (f.6, f.9.clone())) else { return self.panes.focus = None };
        let Some(f) = &mut self.panes.focus else { return };
        let before = f.input.text();
        match key {
            // (With Shift or Ctrl it may be another thing than to send.)
            Key::Named(NamedKey::Enter) if name.as_ref().is_some_and(|n| more.contains(n)) => {}
            Key::Named(NamedKey::Enter) => return self.tell_field("submit", before),
            Key::Named(NamedKey::Escape) => return self.tell_field("cancel", String::new()),
            _ => {}
        }
        if let Some(n) = name.filter(|n| given.contains(&n.as_str()) || more.contains(n)) {
            return self.tell_field("key", n);
        }
        if self.mods.control_key() && !self.mods.alt_key() && *key == Key::Character("v".into()) {
            if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load()) {
                self.paste(&t);
            }
            return;
        }
        edit(&mut f.input, self.mods, key, text, self.clipboard.as_ref());
        if f.input.text().chars().count() > most {
            f.input.set(&before);
        }
        let now = f.input.text();
        if now != before {
            self.tell_field("change", now);
        }
    }

    /// The character of the input line under the mouse.
    fn input_char(&self) -> usize {
        let Some(win) = &self.win else { return 0 };
        let cw = win.gfx.cell.w;
        self.input_first + ((self.mouse.0 - self.line[0]) / cw - 2.0).round().max(0.0) as usize
    }

    /// The pointer says that the divider can be dragged.
    fn over_rule(&mut self, on: bool) {
        if on != self.rule_cursor {
            self.rule_cursor = on;
            self.cursor(if on { "ns" } else { "text" });
        }
    }

    /// `left`: a wheel that goes sideways too.
    fn on_wheel(&mut self, el: &ActiveEventLoop, rows_up: f32, left: f32) {
        self.wheel -= rows_up;
        self.wheel_x -= left;
        let cols = self.wheel_x.trunc();
        self.wheel_x -= cols;
        let rows = self.wheel.trunc();
        self.wheel -= rows;
        if rows != 0.0 && self.on_menu() {
            return self.tell_menu("wheel", rows);
        }
        if (rows != 0.0 || cols != 0.0) && self.on_pane() {
            let (x, y) = self.cell();
            return (self.to_core)(UiEvent::Wheel { win: self.over.clone(), x, y, dx: cols, dy: rows, shift: self.mods.shift_key() });
        }
        if rows != 0.0 && self.aside.is_some() {
            return self.stir(true, rows);
        }
        if rows != 0.0 {
            self.text.scroll(rows as isize);
            self.draw_soon(el);
        }
    }

    fn on_move(&mut self, el: &ActiveEventLoop, x: f32, y: f32) {
        // In the client from inside the padding: `mouse` is where the panes and the text count from.
        let (ox, oy) = if self.over.is_empty() { self.origin() } else { (0.0, 0.0) };
        let (x, y) = (x - ox, y - oy);
        self.mouse = (x, y);
        self.stir(false, 0.0);
        if self.text.rule_held {
            self.text.drag_rule(y);
            return self.draw_soon(el);
        }
        if self.pane_drag {
            return self.tell_mouse("move");
        }
        let busy = self.in_input || self.in_field || self.text.dragging();
        if !busy {
            let on = self.on_menu();
            if on {
                self.tell_menu("move", 0.0);
            } else if self.in_menu {
                self.tell_menu("leave", 0.0);
                self.rule_cursor = true; // the game's own pointer again
            }
            self.in_menu = on;
            if on {
                self.on_link(el, None);
                if std::mem::take(&mut self.in_pane) {
                    self.tell_mouse("leave");
                }
                return;
            }
            let on = self.on_pane();
            if on {
                self.on_link(el, None); // before the pane says its own
                self.tell_mouse("move");
            } else if self.in_pane {
                self.tell_mouse("leave");
            }
            self.in_pane = on;
            if on {
                return;
            }
            self.on_link(el, Some((x, y)));
            self.over_rule(self.text.on_rule(y));
        }
        if self.in_field {
            return;
        }
        if self.in_input {
            self.input.point(self.input_char(), true);
            self.draw_soon(el);
        } else if self.text.drag(x, y) {
            self.draw_soon(el);
        }
    }

    /// The right button: a drag of the pane's own, as the left one's (it turns the map in 3D), or a click (a room's card).
    fn on_right(&mut self, el: &ActiveEventLoop, down: bool) {
        if down {
            if self.pane_drag || self.on_menu() || !self.on_pane() {
                return;
            }
            self.stir(true, 0.0);
            self.pane_drag = true;
            self.right = true;
            self.tell_mouse("turn");
        } else if std::mem::take(&mut self.right) {
            self.pane_drag = false;
            self.tell_mouse("up");
        }
        self.draw_soon(el);
    }

    fn on_button(&mut self, el: &ActiveEventLoop, down: bool) {
        if self.right {
            return;
        }
        let (x, y) = self.mouse;
        if down {
            self.count_click();
            self.stir(true, 0.0);
            self.tell_mouse("press");
            if self.on_menu() {
                self.menu_drag = true;
                return self.tell_menu("down", self.click.2 as f32);
            }
            let (cx, cy) = self.cell();
            let was = self.panes.focus.as_ref().map(|f| (f.pane.clone(), f.id, f.input.text()));
            self.in_field = self.aside.is_none() && (self.menu_pane.is_empty() || self.menu_pane != self.over) && self.panes.press(&self.over, cx, cy);
            // The field it was in hears that it lost the keys.
            if let Some((pane, id, text)) = was
                && !self.panes.focus.as_ref().is_some_and(|f| self.in_field && f.pane == pane && f.id == id)
            {
                self.panes.seq += 1;
                (self.to_core)(UiEvent::Field { pane, id, what: "blur", text, seq: self.panes.seq });
                if !self.in_field {
                    self.panes.focus = None;
                }
            }
            if self.in_field {
                if self.click.2 > 1
                    && let Some(f) = &mut self.panes.focus
                {
                    f.input.select_all();
                }
                return self.draw_soon(el);
            }
            if self.on_pane() {
                self.pane_drag = true;
                self.tell_mouse("down");
                return self.draw_soon(el);
            }
            self.in_input = y >= self.line[1] && self.aside.is_none();
            if self.in_input && self.find.is_some() {
                self.in_input = false;
                return;
            }
            if !self.in_input && self.text.on_rule(y) {
                self.text.rule_held = true;
            } else if !self.in_input {
                self.text.press(x, y, self.click.2);
            } else if self.click.2 > 1 {
                self.input.select_all();
                self.in_input = false;
            } else {
                self.input.point(self.input_char(), false);
            }
        } else {
            if std::mem::take(&mut self.menu_drag) {
                return self.tell_menu("up", 0.0);
            }
            if std::mem::take(&mut self.pane_drag) {
                self.tell_mouse("up");
                // (The press may have opened a menu, which has the mouse now.)
                return if self.shut() { self.tell_mouse("leave") };
            }
            if std::mem::take(&mut self.text.rule_held)
                && let Some(s) = self.text.share
            {
                (self.to_core)(UiEvent::Split(s));
            }
            // What is marked in a line of input is there for the middle button; the clipboard is for Ctrl+C.
            let line = if self.in_field { self.panes.focus.as_ref().map(|f| &f.input) } else { self.in_input.then_some(&self.input) };
            if let Some(t) = line.and_then(|i| i.selected()) {
                self.copy(t, true);
            }
            self.in_input = false;
            self.in_field = false;
            if let Some(t) = self.text.release() {
                self.copy(t.clone(), false);
                self.copy(t, true);
            } else if let Some(address) = self.text.clicked(x, y) {
                match address.strip_prefix(output::INPUT) {
                    Some(_) if self.modal || self.input.masked => {}
                    // (Over what is marked, as if it were typed; the player sends it.)
                    Some(t) => self.input.insert(t),
                    None => self.open(address),
                }
            } else if self.aside.is_some()
                && let Some(at) = self.text.mark_at(y)
            {
                (self.to_core)(UiEvent::Marked(at));
            }
            if self.text.point(self.on_text().then_some((x, y))) {
                self.dirty = true;
            }
        }
        self.draw_soon(el);
    }

    fn play(&mut self, el: &ActiveEventLoop, step: play::Step) {
        use play::Step::*;
        let tool = self.tools.values().find(|t| t.0 == self.to).map(|t| &t.1);
        let own = self.own.values().find(|o| o.0 == self.over).map(|o| &o.1);
        let Some((size, k)) = tool.or(own).or(self.win.as_ref()).map(|w| (w.window.inner_size(), scale_of(&w.window))) else { return };
        if tool.is_some() {
            let id = self.to.clone();
            match step {
                Type(c) => return self.menu_press(&id, None, &Key::Character(c.to_string().into()), Some(&c.to_string())),
                Press { name, mods, key } => {
                    self.mods = mods;
                    self.menu_press(&id, Some(name), &key, key.to_text());
                    return self.mods = ModifiersState::default();
                }
                Move(x, y) => return self.tool_mouse(&id, "move", (x * size.width as f32, y * size.height as f32), k, 0.0),
                Button(down) => {
                    let n = if down { self.count_click() } else { 0 };
                    return self.tool_mouse(&id, if down { "down" } else { "up" }, self.mouse, k, n as f32);
                }
                Wheel(rows) => return self.tool_mouse(&id, "wheel", self.mouse, k, -rows),
                Close => return (self.to_core)(UiEvent::Tool { id, what: "close", px: [0.0; 2], cell: [0.0; 3] }),
                _ => {}
            }
        }
        let at = |x: f32, y: f32| (x * size.width as f32, y * size.height as f32);
        match step {
            Type(c) => self.on_press(el, None, &Key::Character(c.to_string().into()), Some(&c.to_string())),
            Over(pane) => {
                self.keys_in(el, &pane);
                self.over = pane;
            }
            Held(on) => self.repeat = on,
            Unsaved => self.on_core(vec![CoreEvent::Unsaved(true), CoreEvent::Quit]),
            Press { name, mods, key } => {
                self.mods = mods;
                self.on_press(el, Some(name), &key, key.to_text());
                self.mods = ModifiersState::default();
            }
            Move(x, y) => {
                let (x, y) = at(x, y);
                self.on_move(el, x, y);
            }
            Button(down) => self.on_button(el, down),
            Right(down) => self.on_right(el, down),
            Shift(on) => self.set_mods(if on { ModifiersState::SHIFT } else { ModifiersState::empty() }),
            Wheel(rows) => self.on_wheel(el, rows, 0.0),
            Shot(path) => {
                self.shot_after = Duration::ZERO;
                self.shot = Some((path, Instant::now()));
                self.draw();
            }
            Snap(path) => {
                self.snap = true;
                self.shot_after = Duration::ZERO;
                self.shot = Some((path, Instant::now()));
                self.draw();
            }
            Close => self.close(el),
            Woke => (self.to_core)(UiEvent::Woke),
            Dump => {
                for n in self.text.out.first()..=self.text.out.end() {
                    let l = self.text.out.get(n).map(|l| l.text.iter().collect::<String>());
                    println!("| {}", l.unwrap_or_default());
                }
            }
            To(win) => self.to = win,
            Until(words) => {
                let out = &self.text.out;
                if (out.first()..=out.end()).rev().take(200).any(|n| out.get(n).is_some_and(|l| l.text.iter().collect::<String>().contains(&words))) {
                    play::FOUND.store(true, std::sync::atomic::Ordering::Relaxed);
                }
            }
            Wait(_) | Pace(_) | Slow(_) | Hang(_) => {}
        }
    }

    fn on_key(&mut self, el: &ActiveEventLoop, ev: KeyEvent) {
        self.altgr.key(ev.physical_key, &ev.logical_key, ev.state == ElementState::Pressed);
        self.repeat = ev.repeat;
        if ev.state == ElementState::Pressed {
            let name = keys::name(ev.physical_key, self.mods);
            // (A modifier's own press is not the next key.)
            if name.is_some() && std::mem::take(&mut self.dead_ran) && !self.altgr.held() && !ev.repeat
                && let Some(key) = keys::unaccented(&ev.key_without_modifiers(), &ev.logical_key, ev.text.as_deref())
            {
                return self.on_press(el, name, &key, key.to_text());
            }
            self.on_press(el, name, &ev.logical_key, ev.text.as_deref());
        }
    }

    /// A key went down: its name for macros, what it means and what it types.
    /// The search in the text ends; the view stays where it is.
    fn end_find(&mut self) {
        if self.find.take().is_some() {
            self.text.look_for("");
        }
    }

    /// Ctrl+F has the input line's place: the browser's search, for a text that grows at the bottom.
    fn on_find_key(&mut self, key: &Key, text: Option<&str>) {
        let Some((input, at)) = &mut self.find else { return };
        let was = input.text();
        match key {
            Key::Named(NamedKey::Escape) => return self.end_find(),
            Key::Named(NamedKey::Enter) => *at = self.text.look_on(!self.mods.shift_key()),
            Key::Named(NamedKey::ArrowUp) => *at = self.text.look_on(true),
            Key::Named(NamedKey::ArrowDown) => *at = self.text.look_on(false),
            Key::Named(NamedKey::PageUp) => self.text.page(true),
            Key::Named(NamedKey::PageDown) => self.text.page(false),
            Key::Character(c) if self.mods.control_key() && c.eq_ignore_ascii_case("f") => input.select_all(),
            _ => _ = edit(input, self.mods, key, text, self.clipboard.as_ref()),
        }
        let now = input.text();
        if now != was {
            *at = self.text.look_for(&now);
        }
    }

    /// The next keys wait until the core has done with this one.
    fn settle(&mut self) {
        if !self.raw && !self.deaf {
            (self.settling, self.held_since) = (true, Instant::now());
            self.for_note = false;
            (self.to_core)(UiEvent::Settle);
        }
    }
    /// The line is the client's own, or says a word that opens something (core/openers.ts).
    fn opens(&self, line: &str) -> bool {
        // (Few players have any.)
        if !self.shapes.is_empty() && line.split(';').any(|part| self.shapes.iter().any(|s| s.fits(part.trim()))) {
            return true;
        }
        line.split(';').any(|part| {
            let word = part.split_whitespace().next().unwrap_or("");
            word.starts_with('#') || self.macros.contains(&format!("{word} ")) || word.eq_ignore_ascii_case("mapsearch") && self.macros.contains("mapsearch ")
        })
    }
    /// The keys that waited, until one of them has the others wait again.
    fn give_kept(&mut self, el: &ActiveEventLoop) {
        if std::mem::take(&mut self.late) {
            self.keep_unsent(el);
        }
        while !self.settling
            && let Some(kept) = self.kept_keys.pop_front()
        {
            // (They were pressed before the question was seen: they are no answer to it.)
            if self.asking && !matches!(kept, Kept::Window(_)) {
                continue;
            }
            match kept {
                Kept::Window(win) => self.change_win(el, win),
                Kept::Paste(t) => self.paste(&t),
                Kept::Word(w) => self.input.put_word(&w),
                Kept::Key(name, mods, altgr, key, text) => {
                    let mods = std::mem::replace(&mut self.mods, mods);
                    self.altgr_then = Some(altgr);
                    self.repeat = false;
                    self.on_press(el, name, &key, text.as_deref());
                    (self.mods, self.altgr_then) = (mods, None);
                }
            }
            self.draw_soon(el);
        }
    }

    /// The last menu is closed: the field that had the keys has them again. Where the caret is drawn is where they go.
    fn give_back(&mut self) {
        if self.in_menu() {
            return;
        }
        if let Some((win, f)) = self.panes.held.take()
            && self.panes.focus.is_none()
        {
            // (Its window may have changed, or be gone.)
            let win = if win == self.key_win { win } else { self.panes.window_of(&f.pane) };
            self.left.insert(win, f);
        }
        self.take_back();
    }
    /// The field that had the keys of this window has them again.
    fn take_back(&mut self) {
        if !self.in_menu()
            && let Some(f) = self.left.remove(&self.key_win)
            && self.panes.focus.is_none()
            && self.panes.fields.get(&f.pane).is_some_and(|l| l.iter().any(|x| x.0 == f.id))
        {
            self.panes.focus = Some(f);
        }
    }
    /// What is typed is a menu's.
    fn in_menu(&self) -> bool {
        self.modal || !self.menu_pane.is_empty() && self.menu_pane == self.key_win
    }
    /// The field that has the keys has them no more.
    fn leave_field(&mut self) {
        if let Some((_, f)) = self.panes.held.take() {
            self.panes.focus.get_or_insert(f);
        }
        if let Some(text) = self.panes.focus.as_ref().map(|f| f.input.text()) {
            self.tell_field("blur", text);
            self.panes.focus = None;
        }
    }
    fn say(&mut self, what: &str) {
        self.text.line(Line::plain(&format!("[SYSTEM] {what}"), 6), true);
    }

    /// What was typed for something that did not come in time: it stands in the input line, and nothing of it is sent
    /// (nor what a macro's key would send). The lines are parted as the client parts commands.
    fn keep_unsent(&mut self, el: &ActiveEventLoop) {
        self.leave_field();
        let (mut new_line, mut any) = (true, false);
        // The window that the last of it was typed in.
        let mut typed_in = self.key_win.clone();
        for kept in std::mem::take(&mut self.kept_keys) {
            let text = match kept {
                Kept::Window(win) => {
                    new_line |= any && win != typed_in;
                    self.change_win(el, win);
                    continue;
                }
                Kept::Paste(t) | Kept::Word(t) => input::one_line(&t),
                Kept::Key(_, _, _, Key::Named(NamedKey::Enter), _) => {
                    new_line = true;
                    continue;
                }
                Kept::Key(_, mods, _, Key::Named(NamedKey::Backspace), _) => {
                    if !new_line {
                        self.input.backspace(mods.control_key() || mods.alt_key());
                    }
                    continue;
                }
                Kept::Key(_, mods, altgr, _, Some(t)) if altgr || !(mods.control_key() || mods.alt_key()) => t.chars().filter(|c| !c.is_control()).collect(),
                Kept::Key(..) => continue,
            };
            if !text.is_empty() {
                self.input.put_unsent(&text, std::mem::take(&mut new_line));
                any = true;
                typed_in.clone_from(&self.key_win);
            }
        }
        // (One who types on without looking begins a new line.)
        if any && new_line {
            self.input.put_unsent("", true);
        }
        any &= !self.input.text().is_empty();
        // (With nothing typed yet only for a note's card: the next line may be the note. Else it is a command, and is sent.)
        if any || self.for_note {
            self.input.hold_enter();
            self.gave_up = Some(Instant::now());
        }
        if any && !self.input.masked {
            self.say("What you typed since then is in the input line, not sent. Enter marks it, Enter once more sends it.");
        }
        self.draw_soon(el);
    }

    /// A window has the keys (said by its focus, or by a key in it: either may come first, or twice). In turn
    /// with the keys that wait: those typed before are for the window they were typed in.
    fn keys_in(&mut self, el: &ActiveEventLoop, win: &str) {
        if self.newest_win == win {
            return;
        }
        self.newest_win = win.into();
        if self.settling { self.kept_keys.push_back(Kept::Window(win.into())) } else { self.change_win(el, win.into()) }
    }
    /// Another window has the keys: a field in the one before loses them, and has them again when its own gets
    /// them back. (Within one window nothing is asked: Ctrl+F in the client's types in the map's own.)
    fn change_win(&mut self, el: &ActiveEventLoop, win: String) {
        self.key_win = win;
        if self.key_win == TOOL {
            return;
        }
        if let Some(f) = &self.panes.focus {
            let home = self.panes.window_of(&f.pane);
            if home != self.key_win {
                let text = f.input.text();
                self.tell_field("away", text);
                self.left.extend(self.panes.focus.take().map(|f| (home, f)));
            }
        }
        self.take_back();
        self.still = Instant::now();
        self.draw_soon(el);
    }

    fn on_press(&mut self, el: &ActiveEventLoop, name: Option<String>, key: &Key, text: Option<&str>) {
        if self.asking {
            match key {
                // (Held since before, or on its way when the question came: no answer to it.)
                Key::Named(NamedKey::Enter) if self.repeat || self.asked.is_none_or(|t| t.elapsed() < SEEN) => {}
                Key::Named(NamedKey::Enter) => return el.exit(),
                Key::Named(NamedKey::Escape) => self.asking = false,
                _ => {}
            }
            return self.draw_soon(el);
        }
        if self.settling {
            return self.kept_keys.push_back(Kept::Key(name, self.mods, self.altgr.held(), key.clone(), text.map(String::from)));
        }
        // A check's keys go to an open text, as the player's would.
        if self.playing && let Some((id, does)) = self.editors.iter_mut().next().map(|(id, e)| (*id, e.0.press(self.mods, key, text))) {
            return self.editor_does(id, does);
        }
        if self.in_menu() {
            // (The same question, asked by the core.)
            if self.closing == Some(true) && self.repeat && *key == Key::Named(NamedKey::Enter) {
                return;
            }
            self.menu_press("", name, key, text);
            return self.settle();
        }
        if let Some(name) = &name
            && self.macros.contains(name)
            && keys::may_run(self.input.masked, self.altgr_then.unwrap_or_else(|| self.altgr.held()), self.panes.focus.is_some() || self.find.is_some(), self.mods, key, text)
        {
            // A dead key (´ ¨ ^ ~ `) that ran a macro leaves no accent for the next letter.
            if let Some(w) = &self.win {
                w.window.reset_dead_keys();
            }
            self.dead_ran = matches!(key, Key::Dead(_));
            (self.to_core)(UiEvent::Key(name.clone()));
            // (`!`: core/main.ts `tellMacros`.)
            if self.macros.contains(&format!("{name}!")) {
                self.settle();
            }
            return;
        }
        // Escape is the text's while it is scrolled or searched, then the map's search has it (core/main.ts `FREE_ESC`).
        if name.as_deref() == Some("Escape") && self.macros.contains("Escape?") && self.panes.focus.is_none() && (self.own_win(&self.key_win).is_some() || self.find.is_none() && !self.text.scrolled()) {
            return (self.to_core)(UiEvent::Key("Escape?".into()));
        }
        // In a pane's own window; a macro of the player's own went first, and an open card's Escape.
        if let Some(w) = self.own_win(&self.key_win)
            && (*key == Key::Named(NamedKey::F11) || *key == Key::Named(NamedKey::Escape) && self.panes.focus.is_none() && w.window.fullscreen().is_some())
        {
            return fill_screen(&w.window);
        }
        if self.panes.focus.is_some() {
            self.on_field_key(name, key, text);
            if matches!(key, Key::Named(NamedKey::Enter | NamedKey::Escape)) {
                self.settle();
            }
            return self.draw_soon(el);
        }
        self.still = Instant::now();
        if self.gave_up.take_if(|t| t.elapsed() > BLIND).is_some() {
            self.input.forget_late();
        }
        if self.find.is_some() {
            self.on_find_key(key, text);
            return self.draw_soon(el);
        }
        // (Ctrl+F is the search on the map, or a macro of the player's: with Shift it is always this.)
        if self.mods - ModifiersState::SHIFT == ModifiersState::CONTROL && matches!(key, Key::Character(c) if c.eq_ignore_ascii_case("f")) && !self.input.masked {
            self.find = Some(Default::default());
            return self.draw_soon(el);
        }
        match key {
            Key::Named(NamedKey::Enter) => {
                let enter = if self.repeat && self.input.waits() { return } else { self.input.enter(|t| t.trim_start().split_whitespace().next().is_some_and(|w| w.eq_ignore_ascii_case("#map"))) };
                let input::Enter::Send(text, secret) = enter else {
                    self.say("Not sent yet: Enter sends the marked line. What you type instead takes its place, and Arrow Up brings it back.");
                    return self.draw_soon(el);
                };
                // Send first: nothing is drawn before the command is on its way.
                let of_client = !secret && self.opens(&text);
                // (With words after it no card comes.)
                let note = text.rsplit(';').next().is_some_and(|t| t.split_whitespace().map(str::to_lowercase).eq(["#map", "note"]));
                (self.to_core)(UiEvent::Submit { text, secret });
                if of_client {
                    self.settle();
                    self.for_note = note;
                }
                // The split shows the answer already (ADR 0117).
            }
            Key::Named(NamedKey::ArrowUp) if !self.mods.shift_key() => self.input.older(),
            Key::Named(NamedKey::ArrowDown) if !self.mods.shift_key() => self.input.newer(),
            Key::Named(NamedKey::PageUp) => self.text.page(true),
            Key::Named(NamedKey::PageDown) => self.text.page(false),
            Key::Named(NamedKey::Escape) => self.text.to_tail(),
            Key::Named(k @ (NamedKey::ArrowRight | NamedKey::End | NamedKey::Tab)) if self.mods.is_empty() && look::autosuggest() && self.input.accept(*k == NamedKey::Tab) => {}
            _ => {
                if !edit(&mut self.input, self.mods, key, text, self.clipboard.as_ref()) {
                    return;
                }
            }
        }
        self.draw_soon(el);
    }
}

/// A key's name for the menus: by its place, but what the layout makes of it
/// goes first (Caps Lock as Escape, a letter where Escape sits).
fn menu_key(name: Option<String>, key: &Key) -> String {
    let named = match key {
        Key::Named(k) => format!("{k:?}"),
        _ => String::new(),
    };
    let Some(name) = name else { return named };
    let at = name.rfind('+').map_or(0, |i| i + 1);
    let (held, place) = name.split_at(at);
    if place.starts_with("Numpad") || place == named {
        return name;
    }
    const TEXT: [&str; 10] = ["Escape", "Enter", "Tab", "Backspace", "Delete", "Space", "Home", "End", "PageUp", "PageDown"];
    let moved = TEXT.contains(&named.as_str()) || named.starts_with("Arrow") || named.is_empty() && TEXT.contains(&place);
    if moved { format!("{held}{named}") } else { name }
}

/// A key that edits a line; false when it does not.
fn edit(input: &mut Input, mods: ModifiersState, key: &Key, text: Option<&str>, clipboard: Option<&Clipboard>) -> bool {
    let (ctrl, shift, alt) = (mods.control_key(), mods.shift_key(), mods.alt_key());
    match key {
            Key::Named(k) => match k {
                NamedKey::Backspace => input.backspace(ctrl || alt),
                NamedKey::Delete => input.delete(ctrl),
                NamedKey::ArrowLeft => input.left(ctrl, shift),
                NamedKey::ArrowRight => input.right(ctrl, shift),
                NamedKey::ArrowUp if shift => input.home(true),
                NamedKey::ArrowDown if shift => input.end(true),
                NamedKey::Home => input.home(shift),
                NamedKey::End => input.end(shift),
                NamedKey::Space => input.insert(" "),
                _ => return false,
            },
            Key::Character(c) if ctrl => match c.as_str() {
                "a" => input.select_all(),
                "e" => input.end(false),
                "u" => input.clear(),
                "w" => input.rub_out(),
                "c" | "x" => {
                    if let (Some(t), Some(c)) = (input.selected(), clipboard) {
                        c.store(t);
                        if key.to_text() == Some("x") {
                            input.backspace(false);
                        }
                    }
                }
                "v" => {
                    if let Some(t) = clipboard.and_then(|c| c.load()) {
                        input.insert(&input::one_line(&t));
                    }
                }
                _ => return false,
            },
            Key::Character(c) if alt => match c.as_str() {
                "b" => input.word_left(),
                "f" => input.word_right(),
                "d" => input.delete(true),
                _ => return false,
            },
            _ => match text {
                Some(t) if !alt => input.insert(t),
                _ => return false,
            },
    }
    true
}

/// A few words in the middle of a window, the first row bold.
fn notice(g: &mut Gfx, w: f32, h: f32, rows: &[&str]) {
    let Cell { w: cw, h: ch, .. } = g.cell;
    let widest = rows.iter().map(|r| r.chars().count()).max().unwrap_or(0);
    let (bw, bh) = (cw * (widest as f32 + 4.0), ch * (rows.len() as f32 + 2.0));
    let (x, y) = (((w - bw) / 2.0).round(), ((h - bh) / 2.0).round());
    g.rect(x - 2.0, y - 2.0, bw + 4.0, bh + 4.0, rgb(TRUECOLOR | 0xd4a04e, 0));
    g.rect(x, y, bw, bh, rgb(TRUECOLOR | 0x1c1814, 0));
    for (i, r) in rows.iter().enumerate() {
        for (n, c) in r.chars().enumerate() {
            g.char(x + (n + 2) as f32 * cw, y + (i + 1) as f32 * ch, c, u8::from(i == 0), rgb(TRUECOLOR | 0xe6d9c4, 0));
        }
    }
}

/// The first window is being made, and nothing has been drawn in it: what fails now, the player can only be told in another way.
static NOTHING_YET: AtomicBool = AtomicBool::new(false);

/// The first window of an event loop, and how the others are to be made. Without OpenGL ES 3 it does not come back.
fn first_window(el: &ActiveEventLoop, attrs: winit::window::WindowAttributes, name: &str) -> (Win, Screen) {
    NOTHING_YET.store(true, Relaxed);
    let (window, screen) = Screen::start(el, system::named(attrs, "mumecockpit", name)).unwrap_or_else(|e| cannot_draw(&e));
    let surface = screen.attach(&window, None).unwrap_or_else(|e| cannot_draw(&e));
    let win = drawn_by(window, &screen, surface, true);
    NOTHING_YET.store(false, Relaxed);
    (win, screen)
}
/// For the hook of `log.rs`: a library may end the app there instead of saying no.
pub fn ends_without_a_window(why: &str) {
    if NOTHING_YET.load(Relaxed) && std::thread::current().name() == Some("main") {
        cannot_draw(why);
    }
}
/// There is no window to say it in: the system says what is wrong and what to do, and the app ends.
fn cannot_draw(why: &str) -> ! {
    NOTHING_YET.store(false, Relaxed);
    log::last(&format!("ended without a window, no OpenGL ES 3: {why}"));
    // (A new version's first start: the one before is waiting to come back, and works.)
    if image::DIALOGS.load(Relaxed) && !update::first() {
        // (The folder is let go of in order; the box may stand for long.)
        ending::save();
        system::alert("MUME Cockpit cannot start", &no_graphics(why, log::path().as_deref()));
    }
    system::exit_now(1)
}
fn no_graphics(why: &str, log: Option<&std::path::Path>) -> String {
    let log = log.map_or(String::new(), |p| format!("\nMore is in {}", p.display()));
    format!(
        "MUME Cockpit draws with the graphics card, by OpenGL ES 3, and this computer did not give it that.\n\nWhat to do: {} In a virtual machine, turn on its 3D graphics.\n\nYou can play in the browser meanwhile: mumecockpit.com\n\nWhat went wrong: {why}{log}",
        system::GRAPHICS_HELP
    )
}

/// `share`: the first window's context, whose textures the others see.
fn open(window: Window, screen: &Screen, share: Option<&WindowGl>) -> Win {
    let surface = screen.attach(&window, share).expect("a window's graphics");
    drawn_by(window, screen, surface, share.is_none())
}
fn drawn_by(window: Window, screen: &Screen, surface: WindowGl, main: bool) -> Win {
    let gfx = Gfx::new(screen.gl(), cell_for(&window));
    let made_for = (window.inner_size(), window.scale_factor()).into();
    Win { main, stage: None, gfx, surface, window, sized: false.into(), made_for }
}

impl ApplicationHandler<AppEvent> for App {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() {
            return;
        }
        let mut attrs = Window::default_attributes().with_title(TITLE);
        if let Some((w, h, _)) = SIZE.get() {
            attrs = attrs.with_inner_size(winit::dpi::PhysicalSize::new(*w, *h));
        } else {
            // (Where windows float. winit's own, 800x600, has no room for the panes.)
            attrs = attrs.with_inner_size(winit::dpi::LogicalSize::new(1280.0, 800.0));
        }
        let (win, screen) = first_window(el, attrs, "main");
        self.map_threads = self.map_start.take().map_or(vec![], |f| f(&screen, &win).into());
        let window = &win.window;
        self.clipboard = Clipboard::new(window);
        self.win = Some(win);
        self.screen = Some(screen);
        self.place();
        self.draw();
    }

    fn new_events(&mut self, _el: &ActiveEventLoop, cause: StartCause) {
        if matches!(cause, StartCause::ResumeTimeReached { .. }) {
            let by = self.text.pull();
            if by != 0 && self.last_pull.elapsed() >= PULL {
                self.last_pull = Instant::now();
                self.text.scroll(by);
                self.draw(); // the rows it is over now
                let (x, y) = self.mouse;
                self.dirty |= self.text.drag(x, y);
            }
            if self.dirty || self.lit != self.lit_now() {
                self.draw();
            }
        }
    }

    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        if self.settling && self.held_since.elapsed() >= HOLD {
            self.say("The client was busy for too long.");
            // (The core hangs. What comes now does not wait, and the field that had the keys has them no more.)
            (self.settling, self.deaf) = (false, true);
            self.keep_unsent(el);
        }
        self.wait(el);
    }

    fn user_event(&mut self, el: &ActiveEventLoop, ev: AppEvent) {
        match ev {
            AppEvent::Core(evs) => {
                let laid = evs.iter().any(|e| matches!(e, CoreEvent::Panel(Panel::Layout(_))));
                trace::took("news", || self.on_core(evs));
                if laid {
                    self.place();
                    self.own_windows(el);
                }
                self.editor_windows(el);
                self.tool_windows(el);
                self.give_kept(el);
            }
            // (Not in the window's own event: winit gives it a size after that.)
            AppEvent::Fill(id) => {
                let own = self.own.get(&id).map(|o| &o.1.window);
                if let Some(w) = own.or(self.win.as_ref().map(|w| &w.window)).filter(|w| w.id() == id && w.fullscreen().is_some()) {
                    system::fill_again(w);
                }
                return;
            }
            AppEvent::Shown(id, at) => {
                self.covered.remove(&id);
                let window = self.own.get(&id).map(|o| &o.1.window).or(self.win.as_ref().map(|w| &w.window));
                // (One that nobody sees is not said to be on the screen until it is, as on Wayland: the map and the weather rest. The text is drawn all the same.)
                if window.is_some_and(system::covered) {
                    if (self.sky_awaited || self.map_awaited.contains(&id)) && self.covered.insert(id) {
                        let proxy = self.proxy.clone();
                        std::thread::spawn(move || {
                            std::thread::sleep(UNCOVERED);
                            let _ = proxy.send_event(AppEvent::Shown(id, Instant::now()));
                        });
                    }
                    return;
                }
                self.on_screen(id, at);
                return;
            }
            AppEvent::Map => {}
            AppEvent::Sky => self.sky_new = true,
            AppEvent::Font => self.tools.values_mut().for_each(|t| t.2 = true),
            AppEvent::End => self.quit = true,
            AppEvent::Unasked if self.closing == Some(false) => (self.closing, self.asking) = (None, true),
            AppEvent::Unasked => return,
            AppEvent::Look => return self.look(),
            AppEvent::Sheet(s) => {
                // `own/<pane>/...` lies in the pane's own window (core/cockpit.ts).
                let id = s.as_ref().map_or_else(|id| id, |s| &s.place.id);
                let part = |of: &str| id.strip_prefix(of).and_then(|r| r.split('/').next());
                // (A pane's id may have a `/` of its own.)
                let within = |pane: &str| id.strip_prefix("own/").and_then(|r| r.strip_prefix(pane)).is_some_and(|r| r.starts_with('/'));
                let win = match (id.starts_with("own/"), part("tool/")) {
                    (_, Some(tool)) => self.tools.values_mut().find(|t| t.0 == tool).map(|t| {
                        t.2 = true;
                        &mut t.1
                    }),
                    (true, _) => self.own.values_mut().find(|(p, _)| within(p)).map(|o| &mut o.1),
                    _ => self.win.as_mut(),
                };
                if let Some(win) = win {
                    if !win.surface.is_current() {
                        win.surface.make_current().expect("make current");
                    }
                    win.gfx.sheet(s);
                }
            }
            AppEvent::Play(step, at) => {
                trace::moved(Some(at));
                self.play(el, step);
                return trace::moved(None);
            }
        }
        if self.quit {
            return el.exit();
        }
        if std::mem::take(&mut self.ready) {
            self.draw();
            update::reached(&self.dir, true);
        }
        self.draw_soon(el);
    }

    fn window_event(&mut self, el: &ActiveEventLoop, id: WindowId, ev: WindowEvent) {
        // A key that was down already when the window got the keys (X11, Windows) was pressed for another window: the Enter
        // that started the app, or half of a word, in the case the letter has now.
        if let WindowEvent::KeyboardInput { event: e, is_synthetic: true, .. } = &ev
            && e.state == ElementState::Pressed
        {
            return self.altgr.key(e.physical_key, &e.logical_key, true);
        }
        if let WindowEvent::Focused(on) = ev {
            // (Without the keys the caret stands.)
            (self.focused, self.still) = (on, Instant::now());
            if !self.hidden {
                let _ = self.to_sky.send(sky::SkyIn::Focus(on));
            }
            if on {
                let win = if self.editors.contains_key(&id) || self.tools.contains_key(&id) { TOOL.into() } else { self.own.get(&id).map_or(String::new(), |o| o.0.clone()) };
                self.keys_in(el, &win);
            }
            if look::blink() {
                self.draw_soon(el);
            }
        }
        if let WindowEvent::MouseInput { state, button: MouseButton::Left, .. } = ev
            && self.is_stray(id, state == ElementState::Pressed)
        {
            return;
        }
        if self.editors.contains_key(&id) {
            return self.editor_event(el, id, ev);
        }
        if self.tools.contains_key(&id) {
            return self.tool_event(el, id, ev);
        }
        if matches!(ev, WindowEvent::Resized(_) | WindowEvent::Moved(_) | WindowEvent::ScaleFactorChanged { .. }) {
            let window = self.own.get(&id).map(|o| &o.1.window).or(self.win.as_ref().map(|w| &w.window));
            if window.is_some_and(|w| w.fullscreen().is_some()) {
                let _ = self.proxy.send_event(AppEvent::Fill(id));
            }
        }
        if let Some((pane, win)) = self.own.get_mut(&id) {
            match &ev {
                WindowEvent::CloseRequested => return (self.to_core)(UiEvent::Own { pane: pane.clone(), cols: 0, rows: 0, cell: [0.0; 3], px: [0.0; 2], full: false }),
                WindowEvent::Resized(s) => {
                    win.resize(*s);
                    let (pane, win) = &self.own[&id];
                    self.tell_own(pane, win);
                    return self.draw();
                }
                WindowEvent::RedrawRequested if !win.sized.replace(true) => {
                    let (pane, win) = &self.own[&id];
                    self.tell_own(pane, win);
                }
                WindowEvent::ScaleFactorChanged { .. } => {
                    let _ = win.surface.make_current();
                    win.gfx.set_cell(cell_for(&win.window));
                    // (Its size may stay as it is, as in fullscreen: then no `Resized` comes to tell of the new cells.)
                    let (pane, win) = &self.own[&id];
                    self.tell_own(pane, win);
                    return self.draw();
                }
                WindowEvent::CursorMoved { .. } if self.over != *pane => self.over = pane.clone(),
                _ => {}
            }
        } else if matches!(ev, WindowEvent::CursorMoved { .. }) {
            self.over.clear();
        }
        match ev {
            WindowEvent::CloseRequested => self.close(el),
            WindowEvent::CursorLeft { .. } if !self.in_pane => self.on_link(el, None),
            WindowEvent::CursorLeft { .. } if self.in_pane && !self.pane_drag => {
                self.in_pane = false;
                self.tell_mouse("leave");
            }
            WindowEvent::Resized(s) => {
                if let Some(win) = &self.win {
                    win.resize(s);
                    self.tell_size();
                    self.place();
                    self.draw();
                }
            }
            WindowEvent::ScaleFactorChanged { .. } => {
                if let Some(win) = &mut self.win {
                    let _ = win.surface.make_current();
                    win.gfx.set_cell(cell_for(&win.window));
                    self.tell_size();
                    self.place();
                    self.draw();
                }
            }
            WindowEvent::RedrawRequested => {
                if self.win.as_ref().is_some_and(|w| !w.sized.replace(true)) {
                    self.tell_size();
                }
                if std::mem::take(&mut self.awaited) {
                    self.seen(true);
                }
                if self.beat.is_none() && self.on_screen(id, Instant::now()) {
                    return; // it only says that the last picture is on the screen
                }
                self.draw();
            }
            WindowEvent::Occluded(on) => self.seen(!on),
            WindowEvent::ModifiersChanged(m) => self.set_mods(system::held(m.state())),
            WindowEvent::KeyboardInput { event, .. } => {
                let win = self.own.get(&id).map_or(String::new(), |o| o.0.clone());
                self.keys_in(el, &win);
                self.on_key(el, event);
            }
            WindowEvent::MouseWheel { delta, .. } => {
                let Some(win) = &self.win else { return };
                self.on_wheel(
                    el,
                    match delta {
                        MouseScrollDelta::LineDelta(_, y) => y * 3.0,
                        MouseScrollDelta::PixelDelta(p) => p.y as f32 / win.gfx.cell.h,
                    },
                    match delta {
                        MouseScrollDelta::LineDelta(x, _) => x * 3.0,
                        MouseScrollDelta::PixelDelta(p) => p.x as f32 / win.gfx.cell.w,
                    },
                );
            }
            WindowEvent::CursorMoved { position: p, .. } => self.on_move(el, p.x as f32, p.y as f32),
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => self.on_button(el, state == ElementState::Pressed),
            WindowEvent::MouseInput { state, button: MouseButton::Right, .. } => self.on_right(el, state == ElementState::Pressed),
            WindowEvent::Focused(false) => {
                self.altgr.lost();
                if self.modal {
                    (self.to_core)(UiEvent::Tool { id: String::new(), what: "blur", px: [0.0; 2], cell: [0.0; 3] });
                }
            }
            WindowEvent::MouseInput { state: ElementState::Pressed, button: MouseButton::Middle, .. } => {
                if self.modal {
                    self.tell_menu("down", 1.0);
                    self.tell_menu("up", 0.0);
                    return self.paste_primary("");
                }
                if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load_primary()) {
                    if self.settling { self.kept_keys.push_back(Kept::Paste(t)) } else { self.paste(&t) }
                    self.draw_soon(el);
                }
            }
            _ => {}
        }
    }
}

/// Says to the start that comes after `folder::damaged` that the player wants the file as it is.
const ANYWAY: &str = "MUMECOCKPIT_ANYWAY";

const USAGE: &str = "usage: mumecockpit [--url wss://... | --tcp host:port] [--dir folder] [--cloud address [--cloud-write kind,...]] [--raw] [--enter] [--play steps] [--shot picture.ppm [--after seconds]] [--trace file] [--speed times] [--size 1200x760@1] [--marks] [--update list --update-key hex] [--version]";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--help") {
        return println!("{USAGE}");
    }
    if args.iter().any(|a| a == "--version") {
        return println!("{}", update::VERSION);
    }
    system::first();
    // Two of rustls's providers may be built in (a library's choice): ours is ring, for every connection.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1).cloned());
    let addr = match opt("--tcp") {
        Some(a) => net::Address::Tcp(a),
        None => net::Address::Web(opt("--url").unwrap_or("wss://mume.org/ws-play/".into())),
    };
    let check = folder::is_check(&args);
    let dir = match folder::of(&args, system::players_folder()) {
        Ok(d) => d,
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(2);
        }
    };
    // (The portal opens its dialog on the desktop itself, also for an app in a compositor of its own.)
    if check {
        image::DIALOGS.store(false, Relaxed);
    }
    let timed = link::wanted(if let net::Address::Web(u) = &addr { Some(u) } else { None }, check);
    // (A package goes to the real service without being told; one built here only when it is. `--cloud none`: not at all.)
    let packaged = (!check && system::update_to().is_some()).then(|| cloud::REAL_ADDRESS.to_string());
    let cloud = opt("--cloud").or(packaged).filter(|a| a != "none").map(|a| {
        let address = a.trim_end_matches('/').to_string();
        let writes = cloud::may_write(&address, opt("--cloud-write").as_deref(), check);
        let beats = cloud::may_beat(&address, check);
        js_core::Cloud { address, writes, beats }
    });
    if let Some(s) = opt("--size") {
        let _ = SIZE.set(size_of(&s).expect("--size 1200x760@1"));
    }
    if let Some(path) = opt("--trace") {
        trace::start(&path);
    }
    let speed: f64 = opt("--speed").map_or(1.0, |s| s.parse().expect("--speed times"));
    // What is written then has times that have not been.
    assert!(speed == 1.0 || (cloud.is_none() && opt("--dir").is_some()), "--speed is for a check: with --dir, without --cloud");
    let play = opt("--play").map(|p| play::parse(&std::fs::read_to_string(p).expect("the --play file")));
    let raw = args.iter().any(|a| a == "--raw");
    let el = EventLoop::<AppEvent>::with_user_event().build().expect("event loop");
    // Before anything of the folder is read: one start at a time has it.
    let (mut _lock, mut no_lock) = (None, None);
    if !raw {
        match folder::lock(&dir) {
            Ok(Some(f)) => _lock = Some(f),
            Ok(None) if play.is_some() => {
                eprintln!("{} is in use by another start of the app", dir.display());
                std::process::exit(1);
            }
            Ok(None) => return if folder::wait(el, &dir, opt("--shot")) { start_again() },
            // (A folder that takes no locks: better to play than not.)
            Err(e) => no_lock = Some(e),
        }
        log::start(&dir);
        log::note("started");
        if let Some(e) = no_lock {
            log::say(&format!("no lock on the folder: {e}"));
        }
        let begun = update::begin(&dir);
        if begun.back {
            return start_again();
        }
        if let Err(e) = update::start(&dir, begun, opt("--update"), opt("--update-key"), check) {
            eprintln!("{e}");
            std::process::exit(2);
        }
        let data = dir.join("data.sqlite");
        if let Err(why) = store::opens(&data) {
            log::say(&format!("the data file cannot be opened: {why}"));
            if play.is_some() {
                std::process::exit(1);
            }
            return if folder::no_data(el, &data, &why, opt("--shot")) { start_again() };
        }
        // Only then is it worth the time to look through all of it.
        let anyway = std::env::var_os(ANYWAY).is_some();
        if folder::ended_badly(&dir)
            && !anyway
            && let Err(why) = store::sound(&data)
        {
            log::say(&format!("the data file is damaged: {why}"));
            if play.is_some() {
                std::process::exit(1);
            }
            let (whole, anyway) = folder::damaged(el, &data, opt("--shot"));
            return if whole || anyway { again(anyway) };
        }
        folder::begin(&dir);
        let copies = dir.join("backup");
        std::thread::spawn(move || {
            if copies.is_dir()
                && let Err(e) = folder::close_to_others(&copies)
            {
                log::say(&format!("backup: {e}"));
            }
        });
    }
    let at = dir.clone();
    let proxy = el.create_proxy();
    let later = proxy.clone();
    let playing = play.is_some();
    let font_proxy = proxy.clone();
    gfx::find_fonts(move || _ = font_proxy.send_event(AppEvent::Font));
    if let Some(steps) = play {
        let proxy = proxy.clone();
        play::run(steps, move |s, at| _ = proxy.send_event(AppEvent::Play(s, at)));
    }
    if cloud.as_ref().is_some_and(|c| c.beats) {
        let proxy = proxy.clone();
        std::thread::spawn(move || {
            loop {
                std::thread::sleep(LOOK);
                if proxy.send_event(AppEvent::Look).is_err() {
                    return;
                }
            }
        });
    }
    let (pictures, layers) = (map::Shared::<map::Picture>::default(), map::Shared::<sky::Layers>::default());
    let ((to_map, map_rx), (to_sky, sky_rx)) = (channel(), channel());
    let mut map_start: Option<Box<dyn FnOnce(&Screen, &Win) -> [std::thread::JoinHandle<()>; 2]>> = None;
    let (map_proxy, sky_proxy, proxy_end) = (proxy.clone(), proxy.clone(), proxy.clone());
    let (proxy_paint, proxy_beat) = (proxy.clone(), proxy.clone());
    let emit = move |evs| {
        let _ = proxy.send_event(AppEvent::Core(evs));
    };
    let to_core: std::sync::Arc<dyn Fn(UiEvent) + Send + Sync> = if raw {
        let net::Address::Tcp(a) = addr else { panic!("--raw needs --tcp") };
        let (tx, rx) = channel();
        raw_core::start(a, rx, emit);
        std::sync::Arc::new(move |e| _ = tx.send(e))
    } else {
        let paint = paint::start(move |s| _ = proxy_paint.send_event(AppEvent::Sheet(s)));
        let map_cache = folder::cache(&args, &dir).join("map");
        let sky_cache = map_cache.with_file_name("sky-programs");
        let tx = js_core::start(addr, dir, cloud, speed, timed, args.iter().any(|a| a == "--enter"), to_map.clone(), to_sky.clone(), paint, emit);
        let (core, shared, sky_shared, ear) = (tx.clone(), pictures.clone(), layers.clone(), to_sky.clone());
        map_start = Some(Box::new(move |screen, win| {
            let gl = || {
                let aside = screen.aside(&win.surface).expect("a context for the map");
                move || aside.begin().expect("the map's context").gl()
            };
            let (map_gl, build_gl, sky_gl, sky_build) = (gl(), gl(), gl(), gl());
            let map = move || map::run(map_rx, &map_cache, core, shared, map_gl, build_gl, move || _ = map_proxy.send_event(AppEvent::Map));
            let sky = move || sky::run(ear, sky_rx, sky_shared, speed, &sky_cache, sky_gl, sky_build, move || _ = sky_proxy.send_event(AppEvent::Sky));
            let thread = |name: &str| std::thread::Builder::new().name(name.into()).stack_size(8 << 20);
            [thread("map").spawn(map).expect("the map's thread"), thread("sky").spawn(sky).expect("the weather's thread")]
        }));
        std::sync::Arc::new(move |e| _ = tx.send(js_core::CoreIn::Ui(e, trace::moved_at())))
    };
    let beat = system::beat().map(|mut wait| {
        let (tx, rx) = channel::<WindowId>();
        let work = move || {
            loop {
                let first = match rx.recv_timeout(Duration::from_secs(1)) {
                    Ok(id) => id,
                    Err(RecvTimeoutError::Disconnected) => return,
                    Err(RecvTimeoutError::Timeout) => {
                        wait(false);
                        let Ok(id) = rx.recv() else { return };
                        id
                    }
                };
                let mut ids = HashSet::from([first]);
                ids.extend(rx.try_iter());
                wait(true);
                let at = Instant::now();
                for id in ids {
                    if proxy_beat.send_event(AppEvent::Shown(id, at)).is_err() {
                        return;
                    }
                }
            }
        };
        std::thread::Builder::new().name("beat".into()).spawn(work).expect("the screen's beat");
        tx
    });
    let mut app = App {
        dir: at.clone(),
        win: None,
        screen: None,
        own: HashMap::new(),
        editors: HashMap::new(),
        editors_new: vec![],
        tools: HashMap::new(),
        tools_new: vec![],
        to: String::new(),
        modal: false,
        menu_pane: String::new(),
        key_win: String::new(),
        newest_win: String::new(),
        left: HashMap::new(),
        awaited: false,
        unseen: false,
        menu_drag: false,
        in_menu: false,
        connected: false,
        unsaved: false,
        asking: false,
        asked: None,
        gave_up: None,
        for_note: false,
        repeat: false,
        shapes: vec![],
        closing: None,
        proxy: later,
        over: String::new(),
        panes: Panes::default(),
        in_pane: false,
        rule_cursor: false,
        pane_drag: false,
        right: false,
        in_field: false,
        game: [0.0; 4],
        line: [0.0; 4],
        to_core,
        map_start,
        map_threads: vec![],
        pictures,
        map_shown: None,
        layers,
        to_sky: to_sky.clone(),
        sky_new: false,
        sky_awaited: false,
        sky_again: false,
        map_awaited: HashSet::new(),
        covered: HashSet::new(),
        beat,
        macros: HashSet::new(),
        clipboard: None,
        quit: false,
        restart: false,
        ready: false,
        raw,
        playing,
        hidden: playing && std::env::var_os("MUMECOCKPIT_SEEN").is_none(),
        marks: args.iter().any(|a| a == "--marks"),
        fresh: false,
        text: TextPane::default(),
        aside: None,
        shown: None,
        stirred: Instant::now(),
        input: Input::default(),
        find: None,
        mods: ModifiersState::default(),
        altgr: keys::AltGr::default(),
        dead_ran: false,
        settling: false,
        kept_keys: Default::default(),
        held_since: Instant::now(),
        late: false,
        deaf: false,
        altgr_then: None,
        mouse: (0.0, 0.0),
        click: (Instant::now(), (0.0, 0.0), 0),
        pressed: None,
        stray: false,
        in_input: false,
        input_first: 0,
        wheel: 0.0,
        wheel_x: 0.0,
        last_draw: Instant::now() - MIN_GAP,
        last_pull: Instant::now(),
        told_link: None,
        last_text: Instant::now() - MIN_GAP,
        dirty: false,
        still: Instant::now(),
        lit: true,
        focused: false,
        snap: false,
        shot_after: Duration::from_secs_f32(opt("--after").and_then(|s| s.parse().ok()).unwrap_or(1.0)),
        shot: opt("--shot").map(|p| (p, Instant::now())),
    };
    {
        let proxy = proxy_end;
        ending::watch(app.to_core.clone(), move || proxy.send_event(AppEvent::End).is_ok());
    }
    if let Err(e) = el.run_app(&mut app) {
        // The compositor is gone, and with it all that is drawn: nothing of it may be touched again.
        ending::now(&format!("the window's connection ended: {e}"));
    }
    // The clipboard and the window go before their display does.
    app.clipboard = None;
    app.own.clear();
    app.editors.clear();
    app.tools.clear();
    let (tx, rx) = channel();
    ending::begun(); // (what fails from here on has nothing more to save)
    (app.to_core)(UiEvent::Quit(tx));
    ending::saved(&rx);
    // The map lets go of the graphics before the window does.
    let _ = to_map.send(map::MapIn::Stop);
    let _ = to_sky.send(sky::SkyIn::Stop);
    for t in app.map_threads.drain(..) {
        let _ = t.join();
    }
    // (A new version that was closed before its start page came is no bad one.)
    update::reached(&at, false);
    let (restart, playing) = (app.restart, app.playing);
    if restart && !raw && update::waits(&at) {
        // This one waits for the new one's start page, without a window, the graphics or the folder.
        drop(app);
        drop(_lock);
        if update::hand_over(&at, myself()) {
            start_again();
        }
    } else if restart && !playing {
        // (A check stays where it was put: it is started again by hand.)
        start_again();
    }
}

/// The same program in this one's place; the folder's lock is let go in the same moment.
fn start_again() {
    again(false);
}
fn myself() -> std::process::Command {
    let mut next = system::myself().expect("this program");
    next.args(std::env::args_os().skip(1)).env_remove(ANYWAY);
    next
}
/// `anyway`: with the data file as it is.
fn again(anyway: bool) {
    let mut next = myself();
    if anyway {
        next.env(ANYWAY, "1");
    }
    let e = system::instead(next);
    log::last(&format!("could not start again: {e}"));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_scenes_size() {
        assert_eq!(size_of("1200x760@1.5"), Some((1200, 760, 1.5)));
        assert_eq!((size_of("1200x760"), size_of("x@1")), (None, None));
    }

    #[test]
    fn without_graphics_the_player_reads_what_is_wrong_and_what_to_do() {
        let said = no_graphics("no way to draw in a window", Some(std::path::Path::new("/x/log.txt")));
        for part in ["OpenGL ES 3", "What to do: ", "mumecockpit.com", "What went wrong: no way to draw in a window\n", "/x/log.txt"] {
            assert!(said.contains(part), "{part}");
        }
    }

    #[test]
    fn a_menu_key_is_what_the_layout_says() {
        let name = |place: &str, key: Key| menu_key(Some(place.into()), &key);
        assert_eq!(name("Ctrl+S", Key::Character("s".into())), "Ctrl+S");
        assert_eq!(name("Escape", Key::Character("e".into())), "");
        assert_eq!(name("CapsLock", Key::Named(NamedKey::Escape)), "Escape");
        assert_eq!(name("Ctrl+1", Key::Named(NamedKey::Home)), "Ctrl+Home");
        assert_eq!(name("Numpad8", Key::Named(NamedKey::ArrowUp)), "Numpad8");
        assert_eq!(menu_key(None, &Key::Named(NamedKey::Escape)), "Escape");
    }
}
