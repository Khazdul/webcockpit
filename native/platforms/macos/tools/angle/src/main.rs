//! ANGLE on a Mac, before the app is built on it: may a second thread draw
//! pictures that the window shows, does the window's text wait for that
//! thread, and does a swap wait for the screen? ANGLE_DIR: the libraries' folder.
//!
//! Each row: the wait for `lock + draw`, for the swap, both (ms, median / p90 /
//! most), and from the start until the graphics card was done with the picture.

mod egl;

use egl::{Ctx, Egl};
use glow::{HasContext, PixelPackData, PixelUnpackData};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::*};
use std::sync::{Arc, Mutex, mpsc};
use std::time::{Duration, Instant};
use winit::application::ApplicationHandler;
use winit::dpi::LogicalSize;
use winit::event::WindowEvent;
use winit::event_loop::{ActiveEventLoop, ControlFlow, EventLoop};
use winit::window::{Window, WindowId};

const VERT: &str = "#version 300 es
void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = vec4(k * 2.0 - 1.0, 0.0, 1.0); }";
/// A picture as slow as `n` says, whose colour is its number.
const SLOW: &str = "#version 300 es
precision highp float; uniform int n; uniform vec3 c; out vec4 o;
void main() { float v = gl_FragCoord.x; for (int i = 0; i < n; i++) v = sin(v * 1.1 + float(i)); o = vec4(c + v * 1e-9, 1.0); }";
/// The text's: the shared picture, and something of its own.
const SHOW: &str = "#version 300 es
precision highp float; uniform sampler2D t; uniform float a; out vec4 o;
void main() { o = texelFetch(t, ivec2(gl_FragCoord.xy) % textureSize(t, 0), 0) + vec4(a) * 0.01; }";
const SIZE: (i32, i32) = (1600, 1200);

#[derive(Clone, Copy, PartialEq, Debug)]
enum Map {
    /// No second thread draws.
    Still,
    /// It ends each picture with `glFinish`, as the app does.
    Finish,
    /// It asks a fence now and then, and sleeps between.
    Fence,
}

struct Shared {
    mode: Mutex<Map>,
    /// The newest finished picture: texture and number.
    done: Mutex<(u32, u32)>,
    shown: AtomicU32,
    made: AtomicU32,
    stop: AtomicBool,
}

fn program(gl: &glow::Context, frag: &str) -> glow::NativeProgram {
    unsafe {
        let p = gl.create_program().unwrap();
        for (kind, text) in [(glow::VERTEX_SHADER, VERT), (glow::FRAGMENT_SHADER, frag)] {
            let s = gl.create_shader(kind).unwrap();
            gl.shader_source(s, text);
            gl.compile_shader(s);
            assert!(gl.get_shader_compile_status(s), "{}", gl.get_shader_info_log(s));
            gl.attach_shader(p, s);
        }
        gl.link_program(p);
        assert!(gl.get_program_link_status(p), "{}", gl.get_program_info_log(p));
        gl.use_program(Some(p));
        let v = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(Some(v));
        p
    }
}

/// Waits for all that was asked for, without keeping ANGLE's lock.
fn fence(gl: &glow::Context) {
    unsafe {
        let f = gl.fence_sync(glow::SYNC_GPU_COMMANDS_COMPLETE, 0).unwrap();
        gl.flush();
        while gl.client_wait_sync(f, 0, 0) == glow::TIMEOUT_EXPIRED {
            std::thread::sleep(Duration::from_micros(200));
        }
        gl.delete_sync(f);
    }
}

fn colour(n: u32) -> [u8; 3] {
    [(n % 251) as u8, (n / 251 % 251) as u8, 77]
}

fn map(egl: Arc<Egl>, ctx: Ctx, s: Arc<Shared>, ready: mpsc::Sender<()>) {
    egl.current(ctx);
    let gl = egl.gl();
    unsafe {
        let p = program(&gl, SLOW);
        let (n_at, c_at) = (gl.get_uniform_location(p, "n"), gl.get_uniform_location(p, "c"));
        let slots: Vec<_> = (0..4).map(|_| {
            let t = gl.create_texture().unwrap();
            gl.bind_texture(glow::TEXTURE_2D, Some(t));
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, SIZE.0, SIZE.1, 0, glow::RGBA, glow::UNSIGNED_BYTE, PixelUnpackData::Slice(None));
            for k in [glow::TEXTURE_MIN_FILTER, glow::TEXTURE_MAG_FILTER] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, glow::NEAREST as i32);
            }
            let f = gl.create_framebuffer().unwrap();
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
            gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(t), 0);
            assert_eq!(gl.check_framebuffer_status(glow::FRAMEBUFFER), glow::FRAMEBUFFER_COMPLETE);
            (t, f)
        }).collect();
        gl.viewport(0, 0, SIZE.0, SIZE.1);
        let draw = |i: usize, num: u32, n: i32| {
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(slots[i].1));
            let c = colour(num).map(|c| c as f32 / 255.0);
            gl.uniform_1_i32(n_at.as_ref(), n);
            gl.uniform_3_f32(c_at.as_ref(), c[0], c[1], c[2]);
            gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
        };
        // So much work that a picture takes some 10 ms here.
        let mut n = 8;
        loop {
            draw(0, 0, n);
            gl.finish();
            let t = Instant::now();
            for _ in 0..3 {
                draw(0, 0, n);
                gl.finish();
            }
            let ms = t.elapsed().as_secs_f64() * 1000.0 / 3.0;
            if ms > 7.0 || n > 200_000 {
                println!("the map's picture: {ms:.1} ms alone ({n} turns, {}x{})", SIZE.0, SIZE.1);
                break;
            }
            n = (n as f64 * (10.0 / ms).clamp(1.3, 4.0)) as i32;
        }
        let (mut at, mut num) = (0, 0u32);
        loop {
            let mode = *s.mode.lock().unwrap();
            if s.stop.load(Relaxed) {
                return;
            }
            if mode == Map::Still && num > 0 {
                std::thread::sleep(Duration::from_millis(1));
                continue;
            }
            let taken = [s.done.lock().unwrap().0, s.shown.load(Acquire)];
            at = (1..=4).map(|i| (at + i) % 4).find(|i| !taken.contains(&slots[*i].0.0.get())).unwrap();
            num += 1;
            draw(at, num, n);
            if mode == Map::Fence { fence(&gl) } else { gl.finish() }
            *s.done.lock().unwrap() = (slots[at].0.0.get(), num);
            s.made.fetch_add(1, Relaxed);
            if num == 1 {
                _ = ready.send(());
            }
        }
    }
}

/// Does a tile that is drawn into an array get its smaller pictures when another context has sent work off
/// meanwhile? As src/map/render/upload.ts does it. ANGLE as Google has it: no. How many of 20 did not.
fn lost() -> usize {
    let egl = Arc::new(Egl::start());
    let (a, b) = { let a = egl.aside(None); (a, egl.aside(Some(a))) };
    let ((go, begun), (sent, done)) = (mpsc::channel::<()>(), mpsc::channel::<()>());
    let other = { let egl = egl.clone(); std::thread::spawn(move || {
        egl.current(b);
        let gl = egl.gl();
        unsafe {
            let (t, f) = (gl.create_texture().unwrap(), gl.create_framebuffer().unwrap());
            gl.bind_texture(glow::TEXTURE_2D, Some(t));
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, 64, 64, 0, glow::RGBA, glow::UNSIGNED_BYTE, PixelUnpackData::Slice(None));
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
            gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(t), 0);
            while begun.recv().is_ok() {
                gl.clear(glow::COLOR_BUFFER_BIT);
                fence(&gl);
                sent.send(()).unwrap();
            }
        }
    }) };
    egl.current(a);
    let gl = egl.gl();
    let mut wrong = 0;
    for _ in 0..20 {
        unsafe {
            let array = gl.create_texture().unwrap();
            gl.bind_texture(glow::TEXTURE_2D_ARRAY, Some(array));
            gl.tex_storage_3d(glow::TEXTURE_2D_ARRAY, 9, glow::RGBA8, 256, 256, 2);
            let small = gl.create_texture().unwrap();
            gl.bind_texture(glow::TEXTURE_2D, Some(small));
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, 128, 128, 0, glow::RGBA, glow::UNSIGNED_BYTE, PixelUnpackData::Slice(Some(&[200; 128 * 128 * 4])));
            let (from, to) = (gl.create_framebuffer().unwrap(), gl.create_framebuffer().unwrap());
            gl.bind_framebuffer(glow::READ_FRAMEBUFFER, Some(from));
            gl.framebuffer_texture_2d(glow::READ_FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(small), 0);
            gl.bind_framebuffer(glow::DRAW_FRAMEBUFFER, Some(to));
            gl.framebuffer_texture_layer(glow::DRAW_FRAMEBUFFER, glow::COLOR_ATTACHMENT0, Some(array), 0, 0);
            gl.blit_framebuffer(0, 0, 128, 128, 0, 0, 256, 256, glow::COLOR_BUFFER_BIT, glow::LINEAR);
            gl.bind_framebuffer(glow::READ_FRAMEBUFFER, None);
            gl.bind_framebuffer(glow::DRAW_FRAMEBUFFER, None);
            gl.delete_framebuffer(from);
            gl.delete_framebuffer(to);
            gl.delete_texture(small);
            // Here, before the next tile: that one's upload would else end the drawing, and all be well.
            go.send(()).unwrap();
            done.recv().unwrap();
            gl.tex_sub_image_3d(glow::TEXTURE_2D_ARRAY, 0, 0, 0, 1, 256, 256, 1, glow::RGBA, glow::UNSIGNED_BYTE, PixelUnpackData::Slice(Some(&[100; 256 * 256 * 4])));
            gl.generate_mipmap(glow::TEXTURE_2D_ARRAY);
            fence(&gl);
            let f = gl.create_framebuffer().unwrap();
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
            let got: Vec<u8> = [(0, 0), (1, 0), (2, 0), (1, 1)].iter().map(|(level, layer)| {
                gl.framebuffer_texture_layer(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, Some(array), *level, *layer);
                let mut px = [0u8; 4];
                gl.read_pixels(9, 9, 1, 1, glow::RGBA, glow::UNSIGNED_BYTE, PixelPackData::Slice(Some(&mut px)));
                px[0]
            }).collect();
            if got != [200, 200, 200, 100] {
                if wrong == 0 { println!("  a tile and its half and quarter, and another's half: {got:?}, not [200, 200, 200, 100]"); }
                wrong += 1;
            }
            gl.delete_framebuffer(f);
            gl.delete_texture(array);
            assert_eq!(gl.get_error(), 0);
        }
    }
    drop(go);
    other.join().unwrap();
    println!("a tile without its smaller pictures: {wrong} of 20");
    wrong
}

struct Phase { map: Map, gap: f64, ahead: bool, interval: i32, sends: usize, check: bool }

struct Win { window: Window, egl: Arc<Egl>, ctx: Ctx, gl: glow::Context, alpha: Option<glow::UniformLocation>, s: Arc<Shared> }

struct Trial { win: Option<Win>, phases: Vec<Phase>, at: usize, rows: Vec<[f64; 4]>, wrong: usize, made: u32, began: Instant, next: Instant }

fn say(name: &str, v: &mut [f64]) -> String {
    v.sort_by(f64::total_cmp);
    let q = |p: f64| v[((v.len() - 1) as f64 * p) as usize];
    format!("{name} {:6.2} /{:6.2} /{:6.2}", q(0.5), q(0.9), q(1.0))
}

impl Trial {
    fn sample(&mut self) {
        let (p, w) = (&self.phases[self.at], self.win.as_ref().unwrap());
        let gl = &w.gl;
        let t0 = Instant::now();
        // (Held, so that the map takes no picture that is being chosen.)
        let (tex, num) = {
            let d = w.s.done.lock().unwrap();
            w.s.shown.store(d.0, Release);
            *d
        };
        let size = w.window.inner_size();
        let ms = |t: Instant| t.elapsed().as_secs_f64() * 1000.0;
        unsafe {
            gl.viewport(0, 0, size.width as i32, size.height as i32);
            gl.bind_texture(glow::TEXTURE_2D, Some(glow::NativeTexture(std::num::NonZeroU32::new(tex).unwrap())));
            gl.uniform_1_f32(w.alpha.as_ref(), 0.0);
            for _ in 0..3 {
                gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
            }
            if p.check {
                let mut px = [0u8; 4];
                gl.read_pixels(5, 5, 1, 1, glow::RGBA, glow::UNSIGNED_BYTE, PixelPackData::Slice(Some(&mut px)));
                if px[..3] != colour(num) {
                    if self.wrong < 5 { println!("  wrong: {px:?}, not {:?}", colour(num)); }
                    self.wrong += 1;
                }
            }
            let f = gl.fence_sync(glow::SYNC_GPU_COMMANDS_COMPLETE, 0).unwrap();
            let drawn = ms(t0);
            w.egl.swap(w.ctx);
            let all = ms(t0);
            while gl.client_wait_sync(f, 0, 0) == glow::TIMEOUT_EXPIRED {
                std::thread::sleep(Duration::from_micros(100));
            }
            gl.delete_sync(f);
            let done = ms(t0);
            if p.ahead {
                // The next picture's place in the window, asked for now.
                gl.clear(glow::COLOR_BUFFER_BIT);
                gl.flush();
            }
            assert_eq!(gl.get_error(), 0);
            // (The first ones warm up.)
            self.rows.push([drawn, all - drawn, all, done]);
        }
    }
    fn begin(&mut self) {
        let (p, w) = (&self.phases[self.at], self.win.as_ref().unwrap());
        *w.s.mode.lock().unwrap() = p.map;
        w.egl.interval(p.interval);
        self.rows.clear();
        self.wrong = 0;
        self.made = w.s.made.load(Relaxed);
        self.began = Instant::now();
    }
    fn end(&mut self) {
        let (p, w) = (&self.phases[self.at], self.win.as_ref().unwrap());
        let rows = &self.rows[self.rows.len() / 10..];
        let col = |i: usize| rows.iter().map(|r| r[i]).collect::<Vec<f64>>();
        let pace = (w.s.made.load(Relaxed) - self.made) as f64 / self.began.elapsed().as_secs_f64();
        println!("map {:<7} every {:>4} ms, swap interval {}{}{}", format!("{:?}", p.map), p.gap, p.interval, if p.ahead { ", next asked for ahead" } else { "" }, if p.check { ", read back" } else { "" });
        println!("    {} | {} | {} | {}", say("draw", &mut col(0)), say("swap", &mut col(1)), say("both", &mut col(2)), say("card done", &mut col(3)));
        println!("    map {pace:.0} pictures/s; {} of {} shown wrong", if p.check { self.wrong.to_string() } else { "-".into() }, self.rows.len());
    }
}

impl ApplicationHandler for Trial {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() {
            return;
        }
        let window = el.create_window(Window::default_attributes().with_title("ANGLE").with_inner_size(LogicalSize::new(1000.0, 700.0))).unwrap();
        println!("scale {}, screen {:?} Hz", window.scale_factor(), window.current_monitor().and_then(|m| m.refresh_rate_millihertz()).map(|h| h as f64 / 1000.0));
        let egl = Arc::new(Egl::start());
        let ctx = egl.window(&window);
        egl.current(ctx);
        let gl = egl.gl();
        unsafe {
            println!("{} | {}", gl.get_parameter_string(glow::RENDERER), gl.get_parameter_string(glow::VERSION));
            println!("textures a shader: {}, largest {}", gl.get_parameter_i32(glow::MAX_TEXTURE_IMAGE_UNITS), gl.get_parameter_i32(glow::MAX_TEXTURE_SIZE));
        }
        let alpha = unsafe { gl.get_uniform_location(program(&gl, SHOW), "a") };
        let s = Arc::new(Shared { mode: Mutex::new(Map::Finish), done: Mutex::default(), shown: 0.into(), made: 0.into(), stop: false.into() });
        let (tx, rx) = mpsc::channel();
        let (e, c, sh) = (egl.clone(), egl.aside(Some(ctx)), s.clone());
        std::thread::spawn(move || map(e, c, sh, tx));
        rx.recv_timeout(Duration::from_secs(60)).expect("the map's first picture");
        self.win = Some(Win { window, egl, ctx, gl, alpha, s });
        self.begin();
    }
    fn window_event(&mut self, _: &ActiveEventLoop, _: WindowId, _: WindowEvent) {}
    fn about_to_wait(&mut self, el: &ActiveEventLoop) {
        if self.win.is_some() && Instant::now() >= self.next {
            self.sample();
            let p = &self.phases[self.at];
            // (Uneven, so as not to fall in step with the screen.)
            let uneven = 0.7 + 0.6 * ((self.rows.len() * 61 % 100) as f64 / 100.0);
            self.next = Instant::now() + Duration::from_secs_f64(p.gap * uneven / 1000.0);
            if self.rows.len() >= p.sends {
                self.end();
                self.at += 1;
                if self.at == self.phases.len() {
                    self.win.as_ref().unwrap().s.stop.store(true, Relaxed);
                    std::thread::sleep(Duration::from_millis(200));
                    return el.exit();
                }
                self.begin();
            }
        }
        el.set_control_flow(ControlFlow::WaitUntil(self.next));
    }
}

fn main() {
    let wrong = lost();
    if wrong > 0 || std::env::args().any(|a| a == "lost") {
        std::process::exit((wrong > 0) as i32);
    }
    let phase = |map, gap, ahead| Phase { map, gap, ahead, interval: 0, sends: 150, check: false };
    let mut phases = vec![];
    // Does the text wait for the map? Twice, the order turned.
    for m in [Map::Still, Map::Finish, Map::Fence, Map::Fence, Map::Finish, Map::Still] {
        phases.push(phase(m, 25.0, false));
    }
    phases.push(phase(Map::Fence, 25.0, true));
    phases.push(Phase { check: true, ..phase(Map::Fence, 10.0, false) });
    // Does the window wait for the screen? 3 ms is the app's own least.
    for gap in [0.0, 3.0, 8.0] {
        phases.push(phase(Map::Still, gap, false));
        phases.push(phase(Map::Still, gap, true));
    }
    phases.push(Phase { interval: 1, ..phase(Map::Still, 3.0, false) });
    let now = Instant::now();
    let mut t = Trial { win: None, phases, at: 0, rows: vec![], wrong: 0, made: 0, began: now, next: now };
    EventLoop::new().unwrap().run_app(&mut t).unwrap();
}
