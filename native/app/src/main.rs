mod gfx;
mod input;
mod js_core;
mod keys;
mod model;
mod net;
mod output;
mod play;
mod raw_core;
mod store;
mod textpane;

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
use output::ECHO;
use textpane::TextPane;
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
    event::{ElementState, KeyEvent, MouseButton, MouseScrollDelta, StartCause, WindowEvent},
    event_loop::{ActiveEventLoop, ControlFlow, EventLoop},
    keyboard::{Key, ModifiersState, NamedKey},
    platform::wayland::WindowAttributesExtWayland,
    window::{Window, WindowId},
};

/// Font size in logical px, as the web client's default.
const FONT: f32 = 17.0;
/// Pictures closer together than this are drawn as one (a flood of text).
const MIN_GAP: Duration = Duration::from_millis(3);

struct Win {
    gfx: Gfx,
    surface: Surface<WindowSurface>,
    ctx: PossiblyCurrentContext,
    window: Window,
}

enum AppEvent {
    Core(Vec<CoreEvent>),
    /// `--play`
    Play(play::Step),
}

struct App {
    win: Option<Win>,
    to_core: Box<dyn Fn(UiEvent)>,
    macros: HashSet<String>,
    clipboard: Option<smithay_clipboard::Clipboard>,
    quit: bool,
    /// P1a's core.
    raw: bool,
    playing: bool,
    text: TextPane,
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
                CoreEvent::Line { line, local } => self.text.line(line, local),
                CoreEvent::Partial(line) => self.text.out.set_partial(line),
                CoreEvent::ServerEcho(on) => self.input.set_masked(on),
                CoreEvent::Echo(t) => self.text.out.echo(&t),
                CoreEvent::Macros(m) => self.macros = m.into_iter().collect(),
                CoreEvent::State(_, s) => {
                    // The TypeScript core has said it in a line already.
                    if self.raw {
                        self.text.line(Line::plain(&format!("[SYSTEM] {s}"), 6), true);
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
        let line_h = input_height(&g.cell);
        self.text.draw(g, w, h - line_h);
        // The input line.
        let y = h - line_h;
        g.rect(0.0, y, w, 1.0, rgb(8, 0));
        let ty = (y + (line_h - ch) / 2.0).round();
        let text = self.input.shown();
        let first = (self.input.caret() + 1).saturating_sub(cols);
        self.input_first = first;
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

    /// The character of the input line under the mouse.
    fn input_char(&self) -> usize {
        let Some(win) = &self.win else { return 0 };
        let cw = win.gfx.cell.w;
        self.input_first + ((self.mouse.0 - (cw / 2.0).round()) / cw).round().max(0.0) as usize
    }

    fn on_wheel(&mut self, el: &ActiveEventLoop, rows_up: f32) {
        self.wheel -= rows_up;
        let rows = self.wheel.trunc();
        self.wheel -= rows;
        if rows != 0.0 {
            self.text.scroll(rows as isize);
            self.draw_soon(el);
        }
    }

    fn on_move(&mut self, el: &ActiveEventLoop, x: f32, y: f32) {
        self.mouse = (x, y);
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
            self.in_input = self.win.as_ref().is_some_and(|w| y >= w.window.inner_size().height as f32 - input_height(&w.gfx.cell));
            if !self.in_input {
                self.text.press(x, y, self.click.2);
            } else if self.click.2 > 1 {
                self.input.select_all();
                self.in_input = false;
            } else {
                self.input.point(self.input_char(), false);
            }
        } else {
            self.in_input = false;
            if let Some(t) = self.text.release() {
                if self.playing {
                    println!("copied {t:?}"); // a check leaves the clipboard alone
                } else if let Some(c) = &self.clipboard {
                    c.store(t);
                }
            }
        }
        self.draw_soon(el);
    }

    fn play(&mut self, el: &ActiveEventLoop, step: play::Step) {
        use play::Step::*;
        let Some(size) = self.win.as_ref().map(|w| w.window.inner_size()) else { return };
        let at = |x: f32, y: f32| (x * size.width as f32, y * size.height as f32);
        match step {
            Type(c) => self.on_press(el, None, &Key::Character(c.to_string().into()), Some(&c.to_string())),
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
        if let Some(name) = name
            && self.macros.contains(&name)
        {
            return (self.to_core)(UiEvent::Key(name));
        }
        let (ctrl, shift, alt) = (self.mods.control_key(), self.mods.shift_key(), self.mods.alt_key());
        match key {
            Key::Named(k) => match k {
                NamedKey::Enter => {
                    let (text, secret) = self.input.submit();
                    // Send first: nothing is drawn before the command is on its way.
                    (self.to_core)(UiEvent::Submit { text, secret });
                    // The split shows the answer already (ADR 0117).
                }
                NamedKey::Backspace => self.input.backspace(ctrl || alt),
                NamedKey::Delete => self.input.delete(ctrl),
                NamedKey::ArrowLeft => self.input.left(ctrl, shift),
                NamedKey::ArrowRight => self.input.right(ctrl, shift),
                NamedKey::ArrowUp => self.input.older(),
                NamedKey::ArrowDown => self.input.newer(),
                NamedKey::Home => self.input.home(shift),
                NamedKey::End => self.input.end(shift),
                NamedKey::PageUp => self.text.page(true),
                NamedKey::PageDown => self.text.page(false),
                NamedKey::Escape => self.text.to_tail(),
                NamedKey::Space => self.input.insert(" "),
                _ => return,
            },
            Key::Character(c) if ctrl => match c.as_str() {
                "a" => self.input.select_all(),
                "e" => self.input.end(false),
                "u" => self.input.clear(),
                "w" => self.input.backspace(true),
                "c" | "x" => {
                    if let (Some(t), Some(c)) = (self.input.selected(), &self.clipboard) {
                        c.store(t);
                        if key.to_text() == Some("x") {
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
            Key::Character(c) if alt => match c.as_str() {
                "b" => self.input.word_left(),
                "f" => self.input.word_right(),
                "d" => self.input.delete(true),
                _ => return,
            },
            _ => match text {
                Some(t) if !alt => self.input.insert(t),
                _ => return,
            },
        }
        self.draw_soon(el);
    }
}

fn input_height(c: &Cell) -> f32 {
    (c.h * 1.5).round()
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

    fn user_event(&mut self, el: &ActiveEventLoop, ev: AppEvent) {
        match ev {
            AppEvent::Core(evs) => self.on_core(evs),
            AppEvent::Play(step) => return self.play(el, step),
        }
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

const USAGE: &str = "usage: mumecockpit [--url wss://... | --tcp host:port] [--dir folder] [--raw] [--play steps] [--shot picture.ppm [--after seconds]]";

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
    let play = opt("--play").map(|p| play::parse(&std::fs::read_to_string(p).expect("the --play file")));
    let raw = args.iter().any(|a| a == "--raw");
    let el = EventLoop::<AppEvent>::with_user_event().build().expect("event loop");
    let proxy = el.create_proxy();
    let playing = play.is_some();
    if let Some(steps) = play {
        let proxy = proxy.clone();
        play::run(steps, move |s| _ = proxy.send_event(AppEvent::Play(s)));
    }
    let emit = move |evs| {
        let _ = proxy.send_event(AppEvent::Core(evs));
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
        playing,
        text: TextPane::default(),
        input: Input::default(),
        mods: ModifiersState::default(),
        mouse: (0.0, 0.0),
        click: (Instant::now(), (0.0, 0.0), 0),
        in_input: false,
        input_first: 0,
        wheel: 0.0,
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
