mod gfx;
mod input;
mod js_core;
mod keys;
mod model;
mod net;
mod output;
mod raw_core;

use gfx::{Cell, Gfx, measure, rgb};
use glutin::{
    config::{ConfigTemplateBuilder, GlConfig},
    context::{ContextApi, ContextAttributesBuilder, NotCurrentGlContext, PossiblyCurrentContext, Version},
    display::{GetGlDisplay, GlDisplay},
    surface::{GlSurface, Surface, SwapInterval, WindowSurface},
};
use glutin_winit::{DisplayBuilder, GlWindow};
use input::Input;
use model::*;
use output::{ECHO, Output, Row};
use raw_window_handle::{HasDisplayHandle, HasWindowHandle, RawDisplayHandle};
use std::{
    num::NonZeroU32,
    collections::HashSet,
    path::PathBuf,
    sync::mpsc::channel,
    time::{Duration, Instant},
};
use winit::{
    application::ApplicationHandler,
    event::{ElementState, KeyEvent, MouseScrollDelta, StartCause, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, ModifiersState, NamedKey},
    platform::wayland::WindowAttributesExtWayland,
    window::{Window, WindowId},
};

/// Font size in logical px, as the web client's default.
const FONT: f32 = 17.0;
const TEXT: u32 = 0xc0c0c0;
/// Pictures closer together than this are drawn as one (a flood of text).
const MIN_GAP: Duration = Duration::from_millis(3);

struct Win {
    gfx: Gfx,
    surface: Surface<WindowSurface>,
    ctx: PossiblyCurrentContext,
    window: Window,
}

struct App {
    win: Option<Win>,
    to_core: Box<dyn Fn(UiEvent)>,
    macros: HashSet<String>,
    clipboard: Option<smithay_clipboard::Clipboard>,
    quit: bool,
    /// P1a's core.
    raw: bool,
    out: Output,
    input: Input,
    mods: ModifiersState,
    /// Rows scrolled back from the end.
    back: usize,
    last_draw: Instant,
    dirty: bool,
    /// `--shot`: write the picture here at the first drawing after
    /// `--after` seconds (1) and leave.
    shot: Option<(String, Instant)>,
    shot_after: Duration,
}

fn cell_for(window: &Window) -> Cell {
    measure((FONT as f64 * window.scale_factor()) as f32)
}

impl App {
    fn on_core(&mut self, evs: Vec<CoreEvent>) {
        for ev in evs {
            match ev {
                CoreEvent::Line { line, local } => self.out.push(line, local),
                CoreEvent::Partial(line) => self.out.set_partial(line),
                CoreEvent::ServerEcho(on) => self.input.set_masked(on),
                CoreEvent::Echo(t) => self.out.echo(&t),
                CoreEvent::Macros(m) => self.macros = m.into_iter().collect(),
                CoreEvent::State(_, s) => {
                    // The TypeScript core has said it in a line already.
                    if self.raw {
                        self.out.push(Line::plain(&format!("[SYSTEM] {s}"), 6), true);
                    }
                }
                CoreEvent::Quit => self.quit = true,
            }
        }
    }

    /// Draws at once, without waiting for the compositor's frame clock; only
    /// a flood is held to one picture per `MIN_GAP`.
    fn draw_soon(&mut self, el: &ActiveEventLoop) {
        let since = self.last_draw.elapsed();
        if since >= MIN_GAP {
            self.draw();
        } else {
            self.dirty = true;
            el.set_control_flow(ControlFlow::WaitUntil(self.last_draw + MIN_GAP));
        }
    }

    fn draw(&mut self) {
        let Some(win) = &mut self.win else { return };
        let size = win.window.inner_size();
        let g = &mut win.gfx;
        let Cell { w: cw, h: ch, .. } = g.cell;
        let (w, h) = (size.width as f32, size.height as f32);
        let pad = (cw / 2.0).round();
        let cols = ((w - 2.0 * pad) / cw).max(1.0) as usize;
        let line_h = (ch * 1.5).round();
        let rows = ((h - line_h) / ch).max(1.0) as usize;
        let mut view = self.out.view(self.out.end(), 0, cols, rows + self.back);
        self.back = self.back.min(view.len().saturating_sub(rows));
        view.truncate(view.len() - self.back);
        let top = h - line_h - view.len().min(rows) as f32 * ch;
        let skip = view.len().saturating_sub(rows);
        for (i, r) in view[skip..].iter().enumerate() {
            draw_row(g, &self.out, r, pad, (top + i as f32 * ch).round());
        }
        // The input line.
        let y = h - line_h;
        g.rect(0.0, y, w, 1.0, rgb(8, 0));
        let ty = (y + (line_h - ch) / 2.0).round();
        let text = self.input.shown();
        let first = (self.input.caret() + 1).saturating_sub(cols);
        if let Some((a, b)) = self.input.selection() {
            let (a, b) = (a.max(first), b.max(first).min(first + cols));
            g.rect(pad + (a - first) as f32 * cw, ty, (b - a) as f32 * cw, ch, rgb(TRUECOLOR | 0x30507a, 0));
        }
        for (i, c) in text.iter().skip(first).take(cols).enumerate() {
            g.char(pad + i as f32 * cw, ty, *c, false, rgb(ECHO, 0));
        }
        g.rect(pad + (self.input.caret() - first) as f32 * cw, ty, (cw / 6.0).ceil(), ch, rgb(ECHO, 0));
        g.flush(size.width, size.height, rgb(0, 0));
        if let Some((path, at)) = &self.shot
            && at.elapsed() > self.shot_after
        {
            let mut f = format!("P6 {} {} 255\n", size.width, size.height).into_bytes();
            f.extend(g.read(size.width, size.height));
            std::fs::write(path, f).expect("write the picture");
            std::process::exit(0);
        }
        win.surface.swap_buffers(&win.ctx).expect("swap");
        self.last_draw = Instant::now();
        self.dirty = false;
    }

    fn on_key(&mut self, el: &ActiveEventLoop, ev: KeyEvent) {
        if ev.state != ElementState::Pressed {
            return;
        }
        if let Some(name) = keys::name(ev.physical_key, self.mods)
            && self.macros.contains(&name)
        {
            return (self.to_core)(UiEvent::Key(name));
        }
        let (ctrl, shift, alt) = (self.mods.control_key(), self.mods.shift_key(), self.mods.alt_key());
        match &ev.logical_key {
            Key::Named(k) => match k {
                NamedKey::Enter => {
                    let (text, secret) = self.input.submit();
                    // Send first: nothing is drawn before the command is on its way.
                    (self.to_core)(UiEvent::Submit { text, secret });
                    self.back = 0;
                }
                NamedKey::Backspace => self.input.backspace(ctrl || alt),
                NamedKey::Delete => self.input.delete(ctrl),
                NamedKey::ArrowLeft => self.input.left(ctrl, shift),
                NamedKey::ArrowRight => self.input.right(ctrl, shift),
                NamedKey::ArrowUp => self.input.older(),
                NamedKey::ArrowDown => self.input.newer(),
                NamedKey::Home => self.input.home(shift),
                NamedKey::End => self.input.end(shift),
                NamedKey::PageUp => self.back += 20,
                NamedKey::PageDown => self.back = self.back.saturating_sub(20),
                NamedKey::Escape => self.back = 0,
                NamedKey::Space => self.input.insert(" "),
                _ => return,
            },
            Key::Character(c) if ctrl => match c.as_str() {
                "a" => self.input.select_all(),
                "u" => self.input.clear(),
                "w" => self.input.backspace(true),
                "c" | "x" => {
                    if let (Some(t), Some(c)) = (self.input.selected(), &self.clipboard) {
                        c.store(t);
                        if c_is_cut(ev.logical_key.to_text()) {
                            self.input.backspace(false);
                        }
                    }
                }
                "v" => {
                    if let Some(t) = self.clipboard.as_ref().and_then(|c| c.load().ok()) {
                        self.input.insert(t.lines().next().unwrap_or(""));
                    }
                }
                _ => return,
            },
            _ => match &ev.text {
                Some(t) if !alt => self.input.insert(t),
                _ => return,
            },
        }
        self.draw_soon(el);
    }
}

fn c_is_cut(key: Option<&str>) -> bool {
    key == Some("x")
}

fn draw_row(g: &mut Gfx, out: &Output, r: &Row, x: f32, y: f32) {
    let Some(line) = out.get(r.line) else { return };
    let Cell { w: cw, h: ch, .. } = g.cell;
    let mut run = 0;
    for i in r.start..r.end {
        while line.runs.get(run).is_some_and(|q| q.end as usize <= i) {
            run += 1;
        }
        let q = line.runs.get(run).filter(|q| q.start as usize <= i);
        let px = x + (i - r.start) as f32 * cw;
        let (mut fg, mut bg, flags) = q.map_or((NONE, NONE, 0), |q| (q.fg, q.bg, q.flags));
        if flags & INVERSE != 0 {
            (fg, bg) = (if bg == NONE { 0 } else { bg }, if fg == NONE { TRUECOLOR | TEXT } else { fg });
        }
        if bg != NONE {
            g.rect(px, y, cw, ch, rgb(bg, 0));
        }
        // "Bold brightens colours", on by default as on the web.
        if flags & BOLD != 0 {
            fg = match fg {
                NONE => 15,
                0..=7 => fg + 8,
                _ => fg,
            };
        }
        let col = rgb(fg, TEXT);
        g.char(px, y, line.text[i], flags & BOLD != 0, col);
        if flags & UNDERLINE != 0 {
            g.rect(px, y + ch - (ch / 12.0).ceil(), cw, (ch / 20.0).ceil(), col);
        }
    }
}

impl ApplicationHandler<Vec<CoreEvent>> for App {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() {
            return;
        }
        let attrs = Window::default_attributes().with_title("MUME Cockpit").with_name("mumecockpit", "main");
        let (window, config) = DisplayBuilder::new()
            .with_window_attributes(Some(attrs))
            .build(el, ConfigTemplateBuilder::new(), |c| c.min_by_key(|c| (c.num_samples(), c.alpha_size())).expect("a GL config"))
            .expect("a window with OpenGL");
        let window = window.expect("a window");
        let display = config.display();
        let raw = window.window_handle().expect("window handle").as_raw();
        let want = ContextAttributesBuilder::new().with_context_api(ContextApi::Gles(Some(Version::new(3, 0)))).build(Some(raw));
        let ctx = unsafe { display.create_context(&config, &want) }.expect("an OpenGL ES 3 context");
        let surface = unsafe { display.create_window_surface(&config, &window.build_surface_attributes(Default::default()).expect("surface size")) }.expect("a GL surface");
        let ctx = ctx.make_current(&surface).expect("make current");
        // Never wait for the screen: a picture is handed over as soon as it is drawn.
        surface.set_swap_interval(&ctx, SwapInterval::DontWait).expect("swap interval 0");
        let gl = unsafe { glow::Context::from_loader_function_cstr(|s| display.get_proc_address(s)) };
        let gfx = Gfx::new(gl, cell_for(&window));
        if let RawDisplayHandle::Wayland(d) = window.display_handle().expect("display handle").as_raw() {
            // SAFETY: the display lives as long as the event loop, which outlives the app.
            self.clipboard = Some(unsafe { smithay_clipboard::Clipboard::new(d.display.as_ptr()) });
        }
        self.win = Some(Win { gfx, surface, ctx, window });
        self.draw();
    }

    fn new_events(&mut self, el: &ActiveEventLoop, cause: StartCause) {
        if matches!(cause, StartCause::ResumeTimeReached { .. }) {
            el.set_control_flow(ControlFlow::Wait);
            if self.dirty {
                self.draw();
            }
        }
    }

    fn user_event(&mut self, el: &ActiveEventLoop, evs: Vec<CoreEvent>) {
        self.on_core(evs);
        if self.quit {
            return el.exit();
        }
        self.draw_soon(el);
    }

    fn window_event(&mut self, el: &ActiveEventLoop, _: WindowId, ev: WindowEvent) {
        match ev {
            WindowEvent::CloseRequested => el.exit(),
            WindowEvent::Resized(s) => {
                if let (Some(win), Some(w), Some(h)) = (&mut self.win, NonZeroU32::new(s.width), NonZeroU32::new(s.height)) {
                    win.surface.resize(&win.ctx, w, h);
                    let Cell { w: cw, h: ch, .. } = win.gfx.cell;
                    (self.to_core)(UiEvent::Size { cols: (s.width as f32 / cw) as u16 - 1, rows: ((s.height as f32 / ch) - 1.5) as u16 });
                    self.draw();
                }
            }
            WindowEvent::ScaleFactorChanged { .. } => {
                if let Some(win) = &mut self.win {
                    win.gfx.set_cell(cell_for(&win.window));
                    self.draw();
                }
            }
            WindowEvent::RedrawRequested => self.draw(),
            WindowEvent::ModifiersChanged(m) => self.mods = m.state(),
            WindowEvent::KeyboardInput { event, .. } => self.on_key(el, event),
            WindowEvent::MouseWheel { delta, .. } => {
                let rows = match delta {
                    MouseScrollDelta::LineDelta(_, y) => (y * 3.0) as i32,
                    MouseScrollDelta::PixelDelta(p) => (p.y / 20.0) as i32,
                };
                self.back = self.back.saturating_add_signed(rows as isize);
                self.draw_soon(el);
            }
            _ => {}
        }
    }
}

const USAGE: &str = "usage: mumecockpit [--url wss://... | --tcp host:port] [--dir folder] [--raw] [--shot picture.ppm [--after seconds]]";

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.iter().any(|a| a == "--help") {
        return println!("{USAGE}");
    }
    let opt = |name: &str| args.iter().position(|a| a == name).and_then(|i| args.get(i + 1).cloned());
    let addr = match opt("--tcp") {
        Some(a) => net::Address::Tcp(a),
        None => net::Address::Web(opt("--url").unwrap_or("wss://mume.org/ws-play/".into())),
    };
    let dir = opt("--dir").map(PathBuf::from).unwrap_or_else(|| {
        let config = std::env::var_os("XDG_CONFIG_HOME").map(PathBuf::from).filter(|p| p.is_absolute());
        config.unwrap_or_else(|| PathBuf::from(std::env::var_os("HOME").expect("HOME")).join(".config")).join("mumecockpit")
    });
    let raw = args.iter().any(|a| a == "--raw");
    let el = EventLoop::<Vec<CoreEvent>>::with_user_event().build().expect("event loop");
    let proxy = el.create_proxy();
    let emit = move |evs| {
        let _ = proxy.send_event(evs);
    };
    let to_core: Box<dyn Fn(UiEvent)> = if raw {
        let net::Address::Tcp(a) = addr else { panic!("--raw needs --tcp") };
        let (tx, rx) = channel();
        raw_core::start(a, rx, emit);
        Box::new(move |e| _ = tx.send(e))
    } else {
        let tx = js_core::start(addr, dir, emit);
        Box::new(move |e| _ = tx.send(js_core::CoreIn::Ui(e)))
    };
    let mut app = App {
        win: None,
        to_core,
        macros: HashSet::new(),
        clipboard: None,
        quit: false,
        raw,
        out: Output::default(),
        input: Input::default(),
        mods: ModifiersState::default(),
        back: 0,
        last_draw: Instant::now() - MIN_GAP,
        dirty: false,
        shot_after: Duration::from_secs_f32(opt("--after").and_then(|s| s.parse().ok()).unwrap_or(1.0)),
        shot: opt("--shot").map(|p| (p, Instant::now())),
    };
    el.run_app(&mut app).expect("event loop");
    // The clipboard and the window go before their display does.
    app.clipboard = None;
    let (tx, rx) = channel();
    (app.to_core)(UiEvent::Quit(tx));
    let _ = rx.recv_timeout(Duration::from_secs(2));
}
