mod cloud;
mod editor;
mod font;
mod gfx;
mod input;
mod js;
mod js_core;
mod keys;
mod look;
mod map;
mod model;
mod net;
mod output;
mod paint;
mod play;
mod raw_core;
mod scene;
mod store;
mod textpane;
mod trace;

use gfx::{Cell, Gfx, measure, rgb};
use editor::{Does, Editor};
use glutin::{
    config::{Config, ConfigTemplateBuilder, GlConfig},
    context::{ContextApi, ContextAttributesBuilder, NotCurrentContext, NotCurrentGlContext, PossiblyCurrentContext, PossiblyCurrentGlContext, Priority, Version},
    display::{GetGlDisplay, GlDisplay},
    surface::{GlSurface, Surface, SwapInterval, WindowSurface},
};
use glutin_winit::{DisplayBuilder, GlWindow};
use input::Input;
use model::*;
use scene::{Grid, Panel, Panes};
use output::ECHO;
use textpane::TextPane;
use raw_window_handle::{HasDisplayHandle, HasWindowHandle, RawDisplayHandle};
use std::{
    num::NonZeroU32,
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::mpsc::channel,
    time::{Duration, Instant},
};
use winit::{
    application::ApplicationHandler,
    event::{ElementState, KeyEvent, MouseButton, MouseScrollDelta, StartCause, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, ModifiersState, NamedKey},
    platform::wayland::WindowAttributesExtWayland,
    window::{CursorIcon, Window, WindowId},
};

/// Asks for a map file with the desktop's own dialog. A check never opens one: it takes the file in `PICK`.
fn pick_map(check: bool) -> UiEvent {
    let none = |why: &str| UiEvent::Picked { name: String::new(), bytes: vec![], why: why.into() };
    let path = if check {
        std::env::var("PICK").unwrap_or_default()
    } else {
        let zenity = ["--file-selection", "--title=Import map file", "--file-filter=MMapper maps | *.mm2"];
        let kdialog = ["--title", "Import map file", "--getopenfilename", ".", "*.mm2"];
        let ask = |program: &str, args: &[&str]| std::process::Command::new(program).args(args).output().ok();
        match ask("zenity", &zenity).or_else(|| ask("kdialog", &kdialog)) {
            Some(o) => String::from_utf8_lossy(&o.stdout).trim_end_matches('\n').to_string(),
            None => return none("Choosing a file needs zenity or kdialog, and neither is installed."),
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

/// Pictures closer together than this are drawn as one (a flood of text).
const MIN_GAP: Duration = Duration::from_millis(3);
/// Half a blink of the caret.
const BLINK: Duration = Duration::from_millis(500);

struct Win {
    /// The client's own, with the game text.
    main: bool,
    gfx: Gfx,
    surface: Surface<WindowSurface>,
    ctx: PossiblyCurrentContext,
    window: Window,
}

impl Win {
    /// The panes' cells, from the top; the last row is the input line's. The client's window has its padding round them (`pad`).
    fn grid(&self) -> Grid {
        let s = self.window.inner_size();
        let Cell { w: cw, h: ch, .. } = self.gfx.cell;
        let (w, h) = (s.width as f32 - 2.0 * self.pad(), s.height as f32 - 2.0 * self.pad());
        Grid { y0: 0.0, cw, ch, w, h }
    }
    /// The padding, device px; the panes' own windows have none.
    fn pad(&self) -> f32 {
        if self.main { (look::padding() * self.gfx.cell.scale).round() } else { 0.0 }
    }
    fn resize(&self, s: winit::dpi::PhysicalSize<u32>) {
        if let (Some(w), Some(h)) = (NonZeroU32::new(s.width), NonZeroU32::new(s.height)) {
            self.surface.resize(&self.ctx, w, h);
        }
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
}

enum AppEvent {
    Core(Vec<CoreEvent>),
    /// There is a new picture of the map.
    Map,
    /// A picture for the menus, or the name of one that is gone.
    Sheet(Result<paint::Sheet, String>),
    /// A character can be drawn that could not.
    Font,
    /// `--play`
    Play(play::Step),
}

struct App {
    win: Option<Win>,
    config: Option<Config>,
    /// The panes in windows of their own.
    own: HashMap<WindowId, (String, Win)>,
    /// MUME's texts to edit or read; `true`: the mouse is held in it.
    editors: HashMap<WindowId, (Editor, Win, bool)>,
    /// The menus have the keys and the mouse.
    modal: bool,
    /// The pane whose own window shows a popup, which has that window's mouse and keys.
    menu_pane: String,
    /// The window that the last key came to: '' the client's, else a pane's.
    key_win: String,
    /// The button is held on a sheet; the mouse was last over one.
    menu_drag: bool,
    in_menu: bool,
    /// Asked for but not opened yet: key, title, text, only to read.
    editors_new: Vec<(String, String, String, bool)>,
    /// A character may be in the game.
    connected: bool,
    /// The window was asked to close while connected.
    asking: bool,
    /// The window the mouse is in: '' the client's.
    over: String,
    panes: Panes,
    rule_cursor: bool,
    /// The mouse was last seen by a pane.
    in_pane: bool,
    /// A press the panes have until the button comes up.
    pane_drag: bool,
    /// The press began in a text field.
    in_field: bool,
    to_core: std::sync::Arc<dyn Fn(UiEvent) + Send + Sync>,
    /// The map's thread, until it is started and after.
    map_start: Option<Box<dyn FnOnce(&Config, &Win) -> std::thread::JoinHandle<()>>>,
    map_thread: Option<std::thread::JoinHandle<()>>,
    pictures: map::Shared,
    macros: HashSet<String>,
    clipboard: Option<smithay_clipboard::Clipboard>,
    quit: bool,
    restart: bool,
    /// P1a's core.
    raw: bool,
    playing: bool,
    /// `--marks`: says on stderr, beside WAYLAND_DEBUG's, which pictures bring game text.
    marks: bool,
    /// Game text has come that is not drawn.
    fresh: bool,
    text: TextPane,
    /// The game's text and the input line, px: x, y, width, height.
    game: [f32; 4],
    line: [f32; 4],
    input: Input,
    mods: ModifiersState,
    mouse: (f32, f32),
    /// The last press: when, where, how many in a row.
    click: (Instant, (f32, f32), u32),
    /// The button went down in the input line.
    in_input: bool,
    /// The first character of the input line in view.
    input_first: usize,
    wheel: f32,
    last_draw: Instant,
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
}

fn cell_for(window: &Window) -> Cell {
    measure(&font::current(), look::size(), window.scale_factor() as f32)
}

impl App {
    fn on_core(&mut self, evs: Vec<CoreEvent>) {
        for ev in evs {
            match ev {
                CoreEvent::Line { line, local } => {
                    self.fresh |= !local;
                    self.text.line(line, local);
                }
                CoreEvent::Partial(line) => {
                    self.fresh = true;
                    self.text.out.set_partial(line);
                }
                CoreEvent::ServerEcho(on) => self.input.set_masked(on),
                CoreEvent::Echo(t) => self.text.out.echo(&t),
                CoreEvent::Macros(m) => self.macros = m.into_iter().collect(),
                CoreEvent::Split(s) => self.text.share = Some(s),
                CoreEvent::Edit { key, title, text, read_only } => self.editors_new.push((key, title, text, read_only)),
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
                    self.asking &= self.connected;
                    // The TypeScript core has said it in a line already.
                    if self.raw {
                        self.text.line(Line::plain(&format!("[SYSTEM] {s}"), 6), true);
                    }
                }
                CoreEvent::Anchor(id) => self.text.out.anchor(id),
                CoreEvent::After(id, line) => self.text.after(id, line),
                CoreEvent::Modal(on) => {
                    self.modal = on;
                    self.panes.focus = None;
                }
                CoreEvent::OwnModal(pane) => {
                    self.menu_pane = pane;
                    self.panes.focus = None;
                }
                CoreEvent::Pick => {
                    let (to_core, check) = (self.to_core.clone(), self.playing);
                    std::thread::spawn(move || to_core(pick_map(check)));
                }
                CoreEvent::Fullscreen => {
                    if let Some(w) = &self.win {
                        let full = w.window.fullscreen().is_some();
                        w.window.set_fullscreen((!full).then_some(winit::window::Fullscreen::Borderless(None)));
                    }
                }
                CoreEvent::Look(l) => {
                    if look::set(&l) {
                        self.letters();
                    }
                }
                CoreEvent::Quit => self.quit = true,
                CoreEvent::Restart => (self.quit, self.restart) = (true, true),
                CoreEvent::Panel(Panel::Cursor(c)) => self.cursor(&c),
                CoreEvent::Copy(t) => self.copy(t),
                CoreEvent::Panel(p) => self.panes.take(p),
            }
        }
    }

    fn copy(&self, t: String) {
        if self.playing {
            println!("copied {t:?}"); // a check leaves the clipboard alone
        } else if let Some(c) = &self.clipboard {
            c.store(t);
        }
    }

    /// The letters are others or the padding is, and with them every cell's place.
    fn letters(&mut self) {
        let own = self.own.values_mut().map(|o| &mut o.1);
        let texts = self.editors.values_mut().map(|e| &mut e.1);
        for w in self.win.iter_mut().chain(own).chain(texts) {
            let cell = cell_for(&w.window);
            if !w.gfx.has(cell) {
                w.ctx.make_current(&w.surface).expect("make current");
                w.gfx.set_cell(cell);
            }
        }
        self.tell_size();
        for (pane, win) in self.own.values() {
            self.tell_own(pane, win);
        }
        self.place();
    }

    fn tell_size(&self) {
        let Some(win) = &self.win else { return };
        let g = win.grid();
        let (cols, rows) = ((g.w / g.cw) as u16, (g.h / g.ch) as u16);
        (self.to_core)(UiEvent::Size { cols, rows, cell: [g.cw, g.ch, win.window.scale_factor() as f32], px: [g.w, g.h], full: win.window.fullscreen().is_some() });
    }

    fn tell_own(&self, pane: &str, win: &Win) {
        let g = win.grid();
        let (cols, rows) = ((g.w / g.cw - 1.0).max(1.0) as u16, (g.h / g.ch).max(1.0) as u16);
        (self.to_core)(UiEvent::Own { pane: pane.into(), cols, rows, cell: [g.cw, g.ch, win.window.scale_factor() as f32] });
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
        el.set_control_flow(flood.into_iter().chain(turn).min().map_or(ControlFlow::Wait, ControlFlow::WaitUntil));
    }

    fn draw(&mut self) {
        trace::took("draw", || self.draw_now());
    }

    fn draw_now(&mut self) {
        self.lit = self.lit_now();
        let Some(win) = &mut self.win else { return };
        // Another window may have drawn, opened or closed since.
        if !win.surface.is_current(&win.ctx) {
            win.ctx.make_current(&win.surface).expect("make current");
        }
        let grid = win.grid();
        let [gx, gy, gw, gh] = self.game;
        let [ix, y, w, line_h] = self.line;
        let picture = self.pictures.lock().unwrap().show();
        let pad = win.pad();
        let g = &mut win.gfx;
        g.origin = (pad, pad);
        g.map = picture;
        let Cell { w: cw, .. } = g.cell;
        self.text.draw(g, gx, gy, gw, gh);
        // The input line: `> `, then the text; what is selected is inverse.
        g.char(ix, y, '>', 0, rgb(ECHO, 0));
        let x0 = ix + 2.0 * cw;
        let cols = (w / cw - 2.0).max(1.0) as usize;
        let text = self.input.shown();
        let first = (self.input.caret() + 1).saturating_sub(cols);
        self.input_first = first;
        let sel = self.input.selection().map_or(0..0, |(a, b)| a..b);
        for (i, c) in text.iter().enumerate().skip(first).take(cols) {
            let x = x0 + (i - first) as f32 * cw;
            if sel.contains(&i) {
                g.rect(x, y, cw, line_h, rgb(look::FG, 0));
            }
            g.char(x, y, *c, 0, if sel.contains(&i) { rgb(look::BG, 0) } else { rgb(ECHO, 0) });
        }
        // The rest of an earlier line, greyed.
        let ghost: Vec<char> = if look::autosuggest() && self.panes.focus.is_none() { self.input.suggestion().chars().collect() } else { vec![] };
        for (i, c) in ghost.iter().enumerate().take((first + cols).saturating_sub(text.len())) {
            g.char(x0 + (text.len() + i - first) as f32 * cw, y, *c, 0, rgb(8, 0));
        }
        if self.panes.focus.is_none() && sel.is_empty() && self.lit {
            let at = self.input.caret() - first;
            let ([dx, dy, dw, dh], block) = look::caret(&g.cell);
            let x = x0 + at as f32 * cw;
            g.rect(x + dx, y + dy, dw, dh, rgb(look::FG, 0));
            if let Some(c) = text.get(first + at).or(ghost.first()).filter(|_| block) {
                g.char(x, y, *c, 0, rgb(look::BG, 0));
            }
        }
        self.panes.draw(g, "", grid);
        if self.asking {
            ask(g, grid.w, grid.h);
        }
        win.show();
        let shot = self.shot.take_if(|(_, at)| at.elapsed() > self.shot_after).map(|s| s.0);
        if let Some(path) = &shot {
            win.picture(path);
        }
        if self.marks {
            eprintln!("mark {}", if self.fresh { "text" } else { "other" });
        }
        if std::mem::take(&mut self.fresh) {
            self.last_text = Instant::now();
        }
        win.surface.swap_buffers(&win.ctx).expect("swap");
        for (id, own) in self.own.values_mut() {
            own.ctx.make_current(&own.surface).expect("make current");
            let grid = own.grid();
            own.gfx.map = picture;
            self.panes.draw(&mut own.gfx, id, grid);
            own.show();
            if let Some(path) = &shot {
                own.picture(&format!("{path}.{id}"));
            }
            // A check's windows are never shown: they would come up where somebody works.
            if !self.playing {
                own.surface.swap_buffers(&own.ctx).expect("swap");
            }
        }
        for (e, w, _) in self.editors.values_mut() {
            w.ctx.make_current(&w.surface).expect("make current");
            let s = w.window.inner_size();
            e.draw(&mut w.gfx, s.width as f32, s.height as f32);
            w.show();
            if let Some(path) = &shot {
                w.picture(&format!("{path}.{}", e.key));
            }
            if !self.playing {
                w.surface.swap_buffers(&w.ctx).expect("swap");
            }
        }
        if shot.is_some() {
            // As a player's exit: everything is saved.
            let (tx, rx) = channel();
            (self.to_core)(UiEvent::Quit(tx));
            let _ = rx.recv_timeout(Duration::from_secs(5));
            std::process::exit(0);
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
        let own = self.own.values().find(|o| o.0 == self.over).map(|o| &o.1);
        if let Some(w) = own.or(self.win.as_ref()) {
            w.window.set_cursor(icon);
        }
    }

    /// Opens and closes the panes' own windows as the core has it.
    fn own_windows(&mut self, el: &ActiveEventLoop) {
        self.own.retain(|_, (id, _)| self.panes.own().any(|b| b.id == *id));
        let (Some(config), Some(cell)) = (&self.config, self.win.as_ref().map(|w| w.gfx.cell)) else { return };
        for b in self.panes.own() {
            if let Some((_, w)) = self.own.values().find(|o| o.0 == b.id) {
                w.window.set_title(&b.title);
                continue;
            }
            let size = winit::dpi::PhysicalSize::new((b.rect[2] * cell.w).ceil(), (b.rect[3] * cell.h).ceil());
            let name = format!("mumecockpit-{}", b.id.replace('/', "-"));
            let attrs = Window::default_attributes().with_title(&b.title).with_name(name, "pane").with_inner_size(size);
            let window = glutin_winit::finalize_window(el, attrs, config).expect("a window");
            let win = open(window, config, self.win.as_ref().map(|w| &w.ctx));
            self.own.insert(win.window.id(), (b.id.clone(), win));
        }
    }

    /// Opens the windows for MUME's texts.
    fn editor_windows(&mut self, el: &ActiveEventLoop) {
        let (Some(config), Some(win)) = (&self.config, &self.win) else { return };
        for (key, title, text, read_only) in self.editors_new.drain(..) {
            let c = win.gfx.cell;
            let size = winit::dpi::PhysicalSize::new(c.w * 82.0, c.h * 30.0);
            let attrs = Window::default_attributes().with_title(&title).with_name("mumecockpit-edit", "edit").with_inner_size(size);
            let window = glutin_winit::finalize_window(el, attrs, config).expect("a window");
            let w = open(window, config, Some(&win.ctx));
            self.editors.insert(w.window.id(), (Editor::new(key, &text, read_only), w, false));
        }
    }

    fn editor_does(&mut self, id: WindowId, does: Does) {
        let Some((e, _, _)) = self.editors.get_mut(&id) else { return };
        match does {
            Does::Nothing => {}
            Does::Send => (self.to_core)(UiEvent::Edited { key: e.key.clone(), text: Some(e.text()) }),
            Does::Close => (self.to_core)(UiEvent::Edited { key: e.key.clone(), text: None }),
            Does::Copy(s) => {
                if let Some(c) = self.clipboard.as_ref().filter(|_| !self.playing) {
                    c.store(s);
                }
            }
            Does::Paste => {
                if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load().ok()) {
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
                self.mods = m.state();
                return;
            }
            WindowEvent::Resized(s) => {
                w.resize(s);
                return self.draw();
            }
            WindowEvent::ScaleFactorChanged { .. } => {
                let _ = w.ctx.make_current(&w.surface);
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

    /// The window is to close: a character in the game is asked about once.
    fn close(&mut self, el: &ActiveEventLoop) {
        if self.connected && !self.asking {
            self.asking = true;
            return self.draw();
        }
        el.exit();
    }

    /// The client's padding.
    fn pad(&self) -> f32 {
        self.win.as_ref().map_or(0.0, |w| w.pad())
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
        let k = win.window.scale_factor() as f32;
        let (x, y) = ((self.mouse.0 + win.pad()) / k, (self.mouse.1 + win.pad()) / k);
        self.modal || self.menu_drag || win.gfx.sheets.iter().any(|(p, _)| p.hit && x >= p.rect[0] && x < p.rect[0] + p.rect[2] && y >= p.rect[1] && y < p.rect[1] + p.rect[3])
    }

    fn tell_menu(&self, what: &'static str, n: f32) {
        let k = self.win.as_ref().map_or(1.0, |w| w.window.scale_factor() as f32);
        let p = self.pad();
        (self.to_core)(UiEvent::MenuMouse { what, x: (self.mouse.0 + p) / k, y: (self.mouse.1 + p) / k, n });
    }

    fn tell_mouse(&self, what: &'static str) {
        let (x, y) = self.cell();
        (self.to_core)(UiEvent::Mouse { win: self.over.clone(), what, x, y });
    }

    /// The field that has the keys loses them, or says what was done.
    fn tell_field(&mut self, what: &'static str, text: String) {
        if let Some(f) = &self.panes.focus {
            self.panes.seq += 1;
            (self.to_core)(UiEvent::Field { pane: f.pane.clone(), id: f.id, what, text, seq: self.panes.seq });
        }
    }

    /// A key in a pane's text field.
    fn on_field_key(&mut self, name: Option<String>, key: &Key, text: Option<&str>) {
        let given = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Tab", "Shift+Tab"];
        let Some((most, more)) = self.panes.focused().map(|f| (f.6, f.9.clone())) else { return self.panes.focus = None };
        let Some(f) = &mut self.panes.focus else { return };
        let before = f.input.text();
        match key {
            Key::Named(NamedKey::Enter) => return self.tell_field("submit", before),
            Key::Named(NamedKey::Escape) => return self.tell_field("cancel", String::new()),
            _ => {}
        }
        if let Some(n) = name.filter(|n| given.contains(&n.as_str()) || more.contains(n)) {
            return self.tell_field("key", n);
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

    fn on_wheel(&mut self, el: &ActiveEventLoop, rows_up: f32) {
        self.wheel -= rows_up;
        let rows = self.wheel.trunc();
        self.wheel -= rows;
        if rows != 0.0 && self.on_menu() {
            return self.tell_menu("wheel", rows);
        }
        if rows != 0.0 && self.on_pane() {
            let (x, y) = self.cell();
            return (self.to_core)(UiEvent::Wheel { win: self.over.clone(), x, y, dx: 0.0, dy: rows });
        }
        if rows != 0.0 {
            self.text.scroll(rows as isize);
            self.draw_soon(el);
        }
    }

    fn on_move(&mut self, el: &ActiveEventLoop, x: f32, y: f32) {
        // In the client from inside the padding: `mouse` is where the panes and the text count from.
        let p = if self.over.is_empty() { self.pad() } else { 0.0 };
        let (x, y) = (x - p, y - p);
        self.mouse = (x, y);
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
                if std::mem::take(&mut self.in_pane) {
                    self.tell_mouse("leave");
                }
                return;
            }
            let on = self.on_pane();
            if on {
                self.tell_mouse("move");
            } else if self.in_pane {
                self.tell_mouse("leave");
            }
            self.in_pane = on;
            if on {
                return;
            }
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

    fn on_button(&mut self, el: &ActiveEventLoop, down: bool) {
        let (x, y) = self.mouse;
        if down {
            let (at, (px, py), n) = self.click;
            let again = at.elapsed() < Duration::from_millis(400) && (x - px).abs() + (y - py).abs() < 8.0;
            self.click = (Instant::now(), (x, y), if again { n % 3 + 1 } else { 1 });
            if self.on_menu() {
                self.menu_drag = true;
                return self.tell_menu("down", self.click.2 as f32);
            }
            let (cx, cy) = self.cell();
            let was = self.panes.focus.as_ref().map(|f| (f.pane.clone(), f.id, f.input.text()));
            self.in_field = (self.menu_pane.is_empty() || self.menu_pane != self.over) && self.panes.press(&self.over, cx, cy);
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
            self.in_input = y >= self.line[1];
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
                return self.tell_mouse("up");
            }
            if std::mem::take(&mut self.text.rule_held)
                && let Some(s) = self.text.share
            {
                (self.to_core)(UiEvent::Split(s));
            }
            self.in_input = false;
            self.in_field = false;
            if let Some(t) = self.text.release() {
                self.copy(t);
            }
        }
        self.draw_soon(el);
    }

    fn play(&mut self, el: &ActiveEventLoop, step: play::Step) {
        use play::Step::*;
        let own = self.own.values().find(|o| o.0 == self.over).map(|o| &o.1);
        let Some(size) = own.or(self.win.as_ref()).map(|w| w.window.inner_size()) else { return };
        let at = |x: f32, y: f32| (x * size.width as f32, y * size.height as f32);
        match step {
            Type(c) => self.on_press(el, None, &Key::Character(c.to_string().into()), Some(&c.to_string())),
            Over(pane) => {
                self.key_win = pane.clone();
                self.over = pane;
            }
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
            Wheel(rows) => self.on_wheel(el, rows),
            Shot(path) => {
                self.shot_after = Duration::ZERO;
                self.shot = Some((path, Instant::now()));
                self.draw();
            }
            Close => self.close(el),
            Dump => {
                for n in self.text.out.first()..=self.text.out.end() {
                    let l = self.text.out.get(n).map(|l| l.text.iter().collect::<String>());
                    println!("| {}", l.unwrap_or_default());
                }
            }
            Wait(_) => {}
        }
    }

    fn on_key(&mut self, el: &ActiveEventLoop, ev: KeyEvent) {
        if ev.state == ElementState::Pressed {
            self.on_press(el, keys::name(ev.physical_key, self.mods), &ev.logical_key, ev.text.as_deref());
        }
    }

    /// A key went down: its name for macros, what it means and what it types.
    fn on_press(&mut self, el: &ActiveEventLoop, name: Option<String>, key: &Key, text: Option<&str>) {
        if self.asking {
            match key {
                Key::Named(NamedKey::Enter) => return el.exit(),
                Key::Named(NamedKey::Escape) => self.asking = false,
                _ => {}
            }
            return self.draw_soon(el);
        }
        // A check's keys go to an open text, as the player's would.
        if self.playing && let Some((id, does)) = self.editors.iter_mut().next().map(|(id, e)| (*id, e.0.press(self.mods, key, text))) {
            return self.editor_does(id, does);
        }
        if self.modal || !self.menu_pane.is_empty() && self.menu_pane == self.key_win {
            let text = if self.mods.control_key() || self.mods.alt_key() { "" } else { text.unwrap_or("") };
            let paste = name.as_deref() == Some("Ctrl+v") || name.as_deref() == Some("Ctrl+V");
            let event = match self.clipboard.as_ref().filter(|_| paste).and_then(|c| c.load().ok()) {
                Some(t) => UiEvent::MenuKey { name: "Paste".into(), text: t.lines().next().unwrap_or("").into() },
                None => UiEvent::MenuKey { name: menu_key(name, key), text: text.into() },
            };
            return (self.to_core)(event);
        }
        if let Some(name) = &name
            && self.macros.contains(name)
        {
            // A dead key (´ ¨ ^ ~ `) that ran a macro leaves no accent for the next letter.
            if let Some(w) = &self.win {
                w.window.reset_dead_keys();
            }
            return (self.to_core)(UiEvent::Key(name.clone()));
        }
        if self.panes.focus.is_some() {
            self.on_field_key(name, key, text);
            return self.draw_soon(el);
        }
        self.still = Instant::now();
        match key {
            Key::Named(NamedKey::Enter) => {
                let (text, secret) = self.input.submit();
                // Send first: nothing is drawn before the command is on its way.
                (self.to_core)(UiEvent::Submit { text, secret });
                // The split shows the answer already (ADR 0117).
            }
            Key::Named(NamedKey::ArrowUp) => self.input.older(),
            Key::Named(NamedKey::ArrowDown) => self.input.newer(),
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

/// A key's name for the menus.
fn menu_key(name: Option<String>, key: &Key) -> String {
    name.unwrap_or_else(|| match key {
        Key::Named(k) => format!("{k:?}"),
        _ => String::new(),
    })
}

/// A key that edits a line; false when it does not.
fn edit(input: &mut Input, mods: ModifiersState, key: &Key, text: Option<&str>, clipboard: Option<&smithay_clipboard::Clipboard>) -> bool {
    let (ctrl, shift, alt) = (mods.control_key(), mods.shift_key(), mods.alt_key());
    match key {
            Key::Named(k) => match k {
                NamedKey::Backspace => input.backspace(ctrl || alt),
                NamedKey::Delete => input.delete(ctrl),
                NamedKey::ArrowLeft => input.left(ctrl, shift),
                NamedKey::ArrowRight => input.right(ctrl, shift),
                NamedKey::Home => input.home(shift),
                NamedKey::End => input.end(shift),
                NamedKey::Space => input.insert(" "),
                _ => return false,
            },
            Key::Character(c) if ctrl => match c.as_str() {
                "a" => input.select_all(),
                "e" => input.end(false),
                "u" => input.clear(),
                "w" => input.backspace(true),
                "c" | "x" => {
                    if let (Some(t), Some(c)) = (input.selected(), clipboard) {
                        c.store(t);
                        if key.to_text() == Some("x") {
                            input.backspace(false);
                        }
                    }
                }
                "v" => {
                    if let Some(t) = clipboard.and_then(|c| c.load().ok()) {
                        input.insert(t.lines().next().unwrap_or(""));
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

/// The question before the window closes on a character in the game.
fn ask(g: &mut Gfx, w: f32, h: f32) {
    let rows = ["Your character is still in the game.", "", "Enter   close anyway", "Esc     stay"];
    let Cell { w: cw, h: ch, .. } = g.cell;
    let (bw, bh) = (cw * 40.0, ch * 6.0);
    let (x, y) = (((w - bw) / 2.0).round(), ((h - bh) / 2.0).round());
    g.rect(x - 2.0, y - 2.0, bw + 4.0, bh + 4.0, rgb(TRUECOLOR | 0xd4a04e, 0));
    g.rect(x, y, bw, bh, rgb(TRUECOLOR | 0x1c1814, 0));
    for (i, r) in rows.iter().enumerate() {
        for (n, c) in r.chars().enumerate() {
            g.char(x + (n + 2) as f32 * cw, y + (i + 1) as f32 * ch, c, u8::from(i == 0), rgb(TRUECOLOR | 0xe6d9c4, 0));
        }
    }
}

/// A context that shares its textures with the window's, for the map's
/// thread; the text goes first where the graphics card can choose.
fn map_context(config: &Config, win: &Win) -> NotCurrentContext {
    let want = |p| ContextAttributesBuilder::new().with_context_api(ContextApi::Gles(Some(Version::new(3, 0)))).with_sharing(&win.ctx).with_priority(p).build(None);
    let display = config.display();
    let ctx = unsafe { display.create_context(config, &want(Priority::Low)).or_else(|_| display.create_context(config, &want(Priority::Medium))) };
    ctx.expect("a context for the map")
}

/// `share`: the first window's context, whose textures the others see.
fn open(window: Window, config: &Config, share: Option<&PossiblyCurrentContext>) -> Win {
    let display = config.display();
    let raw = window.window_handle().expect("window handle").as_raw();
    let mut want = ContextAttributesBuilder::new().with_context_api(ContextApi::Gles(Some(Version::new(3, 0))));
    if let Some(s) = share {
        want = want.with_sharing(s);
    }
    let want = want.build(Some(raw));
    let ctx = unsafe { display.create_context(config, &want) }.expect("an OpenGL ES 3 context");
    let surface = unsafe { display.create_window_surface(config, &window.build_surface_attributes(Default::default()).expect("surface size")) }.expect("a GL surface");
    let ctx = ctx.make_current(&surface).expect("make current");
    // Never wait for the screen: a picture is handed over as soon as it is drawn.
    surface.set_swap_interval(&ctx, SwapInterval::DontWait).expect("swap interval 0");
    let gl = unsafe { glow::Context::from_loader_function_cstr(|s| display.get_proc_address(s)) };
    let gfx = Gfx::new(gl, cell_for(&window));
    Win { main: share.is_none(), gfx, surface, ctx, window }
}

impl ApplicationHandler<AppEvent> for App {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() {
            return;
        }
        let attrs = Window::default_attributes().with_title("MUME Cockpit").with_name("mumecockpit", "main");
        let (window, config) = DisplayBuilder::new()
            .with_window_attributes(Some(attrs))
            .build(el, ConfigTemplateBuilder::new(), |c| c.min_by_key(|c| (c.num_samples(), c.alpha_size())).expect("a GL config"))
            .expect("a window with OpenGL");
        let win = open(window.expect("a window"), &config, None);
        self.map_thread = self.map_start.take().map(|f| f(&config, &win));
        let window = &win.window;
        if let RawDisplayHandle::Wayland(d) = window.display_handle().expect("display handle").as_raw() {
            // SAFETY: the display lives as long as the event loop, which outlives the app.
            self.clipboard = Some(unsafe { smithay_clipboard::Clipboard::new(d.display.as_ptr()) });
        }
        self.win = Some(win);
        self.config = Some(config);
        self.place();
        self.draw();
    }

    fn new_events(&mut self, _el: &ActiveEventLoop, cause: StartCause) {
        if matches!(cause, StartCause::ResumeTimeReached { .. }) {
            if self.dirty || self.lit != self.lit_now() {
                self.draw();
            }
        }
    }

    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        self.wait(el);
    }

    fn user_event(&mut self, el: &ActiveEventLoop, ev: AppEvent) {
        match ev {
            AppEvent::Core(evs) => {
                let laid = evs.iter().any(|e| matches!(e, CoreEvent::Panel(Panel::Layout(_))));
                self.on_core(evs);
                if laid {
                    self.place();
                    self.own_windows(el);
                }
                self.editor_windows(el);
            }
            AppEvent::Map | AppEvent::Font => {}
            AppEvent::Sheet(s) => {
                // `own/<pane>/...` lies in the pane's own window (core/cockpit.ts).
                let id = s.as_ref().map_or_else(|id| id, |s| &s.place.id);
                let own = id.strip_prefix("own/").and_then(|r| r.split('/').next());
                let win = match own {
                    Some(pane) => self.own.values_mut().find(|(p, _)| p == pane).map(|o| &mut o.1),
                    None => self.win.as_mut(),
                };
                if let Some(win) = win {
                    if !win.surface.is_current(&win.ctx) {
                        win.ctx.make_current(&win.surface).expect("make current");
                    }
                    win.gfx.sheet(s);
                }
            }
            AppEvent::Play(step) => return self.play(el, step),
        }
        if self.quit {
            return el.exit();
        }
        self.draw_soon(el);
    }

    fn window_event(&mut self, el: &ActiveEventLoop, id: WindowId, ev: WindowEvent) {
        if let WindowEvent::Focused(on) = ev {
            // (Without the keys the caret stands.)
            (self.focused, self.still) = (on, Instant::now());
            if look::blink() {
                self.draw_soon(el);
            }
        }
        if self.editors.contains_key(&id) {
            return self.editor_event(el, id, ev);
        }
        if let Some((pane, win)) = self.own.get_mut(&id) {
            match &ev {
                WindowEvent::CloseRequested => return (self.to_core)(UiEvent::Own { pane: pane.clone(), cols: 0, rows: 0, cell: [0.0; 3] }),
                WindowEvent::Resized(s) => {
                    win.resize(*s);
                    let (pane, win) = &self.own[&id];
                    self.tell_own(pane, win);
                    return self.draw();
                }
                WindowEvent::ScaleFactorChanged { .. } => {
                    let _ = win.ctx.make_current(&win.surface);
                    return win.gfx.set_cell(cell_for(&win.window));
                }
                WindowEvent::CursorMoved { .. } if self.over != *pane => self.over = pane.clone(),
                _ => {}
            }
        } else if matches!(ev, WindowEvent::CursorMoved { .. }) {
            self.over.clear();
        }
        match ev {
            WindowEvent::CloseRequested => self.close(el),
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
                    let _ = win.ctx.make_current(&win.surface);
                    win.gfx.set_cell(cell_for(&win.window));
                    self.draw();
                }
            }
            WindowEvent::RedrawRequested => self.draw(),
            WindowEvent::ModifiersChanged(m) => self.mods = m.state(),
            WindowEvent::KeyboardInput { event, .. } => {
                self.key_win = self.own.get(&id).map_or(String::new(), |o| o.0.clone());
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
                );
            }
            WindowEvent::CursorMoved { position: p, .. } => self.on_move(el, p.x as f32, p.y as f32),
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => self.on_button(el, state == ElementState::Pressed),
            WindowEvent::MouseInput { state: ElementState::Pressed, button: MouseButton::Middle, .. } => {
                if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load_primary().ok()) {
                    self.input.insert(t.lines().next().unwrap_or(""));
                    self.draw_soon(el);
                }
            }
            _ => {}
        }
    }
}

const USAGE: &str = "usage: mumecockpit [--url wss://... | --tcp host:port] [--dir folder] [--cloud address [--cloud-write kind,...]] [--raw] [--enter] [--play steps] [--shot picture.ppm [--after seconds]] [--trace file] [--speed times] [--marks]";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--help") {
        return println!("{USAGE}");
    }
    // Two of rustls's providers may be built in (a library's choice): ours is ring, for every connection.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1).cloned());
    let addr = match opt("--tcp") {
        Some(a) => net::Address::Tcp(a),
        None => net::Address::Web(opt("--url").unwrap_or("wss://mume.org/ws-play/".into())),
    };
    let dir = opt("--dir").map(PathBuf::from).unwrap_or_else(|| {
        let config = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
        config.unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").expect("HOME")).join(".config")).join("mumecockpit")
    });
    let cloud = opt("--cloud").map(|a| {
        let address = a.trim_end_matches('/').to_string();
        let writes = cloud::may_write(&address, opt("--cloud-write").as_deref());
        js_core::Cloud { address, writes }
    });
    if let Some(path) = opt("--trace") {
        trace::start(&path);
    }
    let speed: f64 = opt("--speed").map_or(1.0, |s| s.parse().expect("--speed times"));
    // What is written then has times that have not been.
    assert!(speed == 1.0 || (cloud.is_none() && opt("--dir").is_some()), "--speed is for a check: with --dir, without --cloud");
    let play = opt("--play").map(|p| play::parse(&std::fs::read_to_string(p).expect("the --play file")));
    let raw = args.iter().any(|a| a == "--raw");
    let el = EventLoop::<AppEvent>::with_user_event().build().expect("event loop");
    let proxy = el.create_proxy();
    let playing = play.is_some();
    let font_proxy = proxy.clone();
    gfx::find_fonts(move || _ = font_proxy.send_event(AppEvent::Font));
    if let Some(steps) = play {
        let proxy = proxy.clone();
        play::run(steps, move |s| _ = proxy.send_event(AppEvent::Play(s)));
    }
    let pictures = map::Shared::default();
    let (to_map, map_rx) = channel();
    let mut map_start: Option<Box<dyn FnOnce(&Config, &Win) -> std::thread::JoinHandle<()>>> = None;
    let map_proxy = proxy.clone();
    let proxy_paint = proxy.clone();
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
        let tx = js_core::start(addr, dir, cloud, speed, args.iter().any(|a| a == "--enter"), to_map.clone(), paint, emit);
        let (core, shared) = (tx.clone(), pictures.clone());
        map_start = Some(Box::new(move |config, win| {
            let (ctx, display) = (map_context(config, win), config.display());
            let gl = move || {
                #[allow(irrefutable_let_patterns)]
                let NotCurrentContext::Egl(ctx) = ctx else { panic!("the map needs EGL") };
                let _ = Box::leak(Box::new(ctx.make_current_surfaceless().expect("the map's context")));
                unsafe { glow::Context::from_loader_function_cstr(|s| display.get_proc_address(s)) }
            };
            let run = move || map::run(map_rx, core, shared, gl, move || _ = map_proxy.send_event(AppEvent::Map));
            std::thread::Builder::new().name("map".into()).stack_size(8 << 20).spawn(run).expect("the map's thread")
        }));
        std::sync::Arc::new(move |e| _ = tx.send(js_core::CoreIn::Ui(e)))
    };
    let mut app = App {
        win: None,
        config: None,
        own: HashMap::new(),
        editors: HashMap::new(),
        editors_new: vec![],
        modal: false,
        menu_pane: String::new(),
        key_win: String::new(),
        menu_drag: false,
        in_menu: false,
        connected: false,
        asking: false,
        over: String::new(),
        panes: Panes::default(),
        in_pane: false,
        rule_cursor: false,
        pane_drag: false,
        in_field: false,
        game: [0.0; 4],
        line: [0.0; 4],
        to_core,
        map_start,
        map_thread: None,
        pictures,
        macros: HashSet::new(),
        clipboard: None,
        quit: false,
        restart: false,
        raw,
        playing,
        marks: args.iter().any(|a| a == "--marks"),
        fresh: false,
        text: TextPane::default(),
        input: Input::default(),
        mods: ModifiersState::default(),
        mouse: (0.0, 0.0),
        click: (Instant::now(), (0.0, 0.0), 0),
        in_input: false,
        input_first: 0,
        wheel: 0.0,
        last_draw: Instant::now() - MIN_GAP,
        last_text: Instant::now() - MIN_GAP,
        dirty: false,
        still: Instant::now(),
        lit: true,
        focused: false,
        shot_after: Duration::from_secs_f32(opt("--after").and_then(|s| s.parse().ok()).unwrap_or(1.0)),
        shot: opt("--shot").map(|p| (p, Instant::now())),
    };
    el.run_app(&mut app).expect("event loop");
    // The clipboard and the window go before their display does.
    app.clipboard = None;
    app.own.clear();
    app.editors.clear();
    let (tx, rx) = channel();
    (app.to_core)(UiEvent::Quit(tx));
    let _ = rx.recv_timeout(Duration::from_secs(5));
    // The map lets go of the graphics before the window does.
    let _ = to_map.send(map::MapIn::Stop);
    if let Some(t) = app.map_thread.take() {
        let _ = t.join();
    }
    // (A check stays where it was put: it is started again by hand.)
    if app.restart && !app.playing {
        use std::os::unix::process::CommandExt;
        let e = std::process::Command::new(std::env::current_exe().expect("this program")).args(std::env::args_os().skip(1)).exec();
        eprintln!("could not start again: {e}");
    }
}
