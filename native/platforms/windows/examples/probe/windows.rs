use glow::HasContext;
use glutin::{
    config::ConfigTemplateBuilder,
    context::{ContextApi, ContextAttributesBuilder, NotCurrentGlContext, Version},
    display::{GetGlDisplay, GlDisplay},
};
use glutin_winit::GlWindow;
use mumecockpit_windows::{Screen, WindowGl, start};
use raw_window_handle::HasWindowHandle;
use std::sync::{Arc, atomic::{AtomicU32, AtomicU64, Ordering::SeqCst}, mpsc::channel};
use std::time::{Duration, Instant};
use winit::{application::ApplicationHandler, dpi::PhysicalSize, event::WindowEvent, event_loop::{ActiveEventLoop, EventLoop}, window::{Window, WindowId}};

struct App;

fn functions(s: &Screen) -> glow::Context {
    // SAFETY: they are OpenGL's own.
    unsafe { glow::Context::from_loader_function_cstr(|n| s.function(n)) }
}
fn tell(name: &str, gl: &glow::Context) {
    // SAFETY: a context is current.
    unsafe {
        println!("{name}: {} | {} | {}", gl.get_parameter_string(glow::VENDOR), gl.get_parameter_string(glow::RENDERER), gl.get_parameter_string(glow::VERSION));
    }
}

/// The driver's own way, as far as it goes.
fn wgl(el: &ActiveEventLoop) -> Result<(), String> {
    let e = |e: glutin::error::Error| e.to_string();
    let attrs = Window::default_attributes().with_visible(false);
    let (w, config) = glutin_winit::DisplayBuilder::new().with_window_attributes(Some(attrs)).build(el, ConfigTemplateBuilder::new(), |mut c| c.next().unwrap()).map_err(|e| e.to_string())?;
    let (w, d) = (w.unwrap(), config.display());
    let raw = w.window_handle().unwrap().as_raw();
    let surface = w.build_surface_attributes(Default::default()).unwrap();
    // SAFETY: the window lives to the end of this function.
    let surface = unsafe { d.create_window_surface(&config, &surface) }.map_err(e)?;
    for (what, api) in [("WGL, any", None), ("WGL, ES 3", Some(ContextApi::Gles(Some(Version::new(3, 0)))))] {
        let mut want = ContextAttributesBuilder::new();
        if let Some(a) = api {
            want = want.with_context_api(a);
        }
        // SAFETY: as above.
        match unsafe { d.create_context(&config, &want.build(Some(raw))) }.map_err(e) {
            Ok(c) => {
                let _c = c.make_current(&surface).map_err(e)?;
                // SAFETY: the context is current.
                tell(what, &unsafe { glow::Context::from_loader_function_cstr(|n| d.get_proc_address(n)) });
            }
            Err(why) => println!("{what}: {why}"),
        }
    }
    Ok(())
}

fn program(gl: &glow::Context, frag: &str) -> glow::NativeProgram {
    const VERT: &str = "#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0, 0.0, 1.0); }";
    // SAFETY: a context is current.
    unsafe {
        let p = gl.create_program().unwrap();
        for (kind, src) in [(glow::VERTEX_SHADER, VERT), (glow::FRAGMENT_SHADER, frag)] {
            let s = gl.create_shader(kind).unwrap();
            gl.shader_source(s, src);
            gl.compile_shader(s);
            assert!(gl.get_shader_compile_status(s), "{}", gl.get_shader_info_log(s));
            gl.attach_shader(p, s);
        }
        gl.link_program(p);
        assert!(gl.get_program_link_status(p));
        p
    }
}

/// Median, nine of ten, the worst, in ms.
fn times(mut t: Vec<f64>) -> String {
    t.sort_by(f64::total_cmp);
    format!("{:6.2} {:6.2} {:6.2}", t[t.len() / 2], t[t.len() * 9 / 10], t[t.len() - 1])
}

fn angle(el: &ActiveEventLoop) -> Result<(), String> {
    let (w, screen) = start(el, Window::default_attributes().with_inner_size(PhysicalSize::new(800, 500)))?;
    let main: WindowGl = screen.attach(&w, None)?;
    let gl = functions(&screen);
    tell("ANGLE", &gl);
    let p = program(&gl, "#version 300 es\nprecision highp float; uniform sampler2D t; out vec4 o; void main() { o = texelFetch(t, ivec2(3, 3), 0); }");
    // What the other thread does: 0 nothing, 1 draws and finishes with ANGLE's glFinish, 2 with ours.
    let (mode, drawn, load) = (Arc::new(AtomicU32::new(0)), Arc::new(AtomicU64::new(0)), Arc::new(AtomicU32::new(0)));
    let (tx, rx) = channel();
    let (aside, theirs) = (screen.aside(&main)?, functions(&screen));
    let (m, n, l) = (mode.clone(), drawn.clone(), load.clone());
    std::thread::spawn(move || {
        let ours = functions(&aside.begin().expect("a context on another thread"));
        let gl = &ours;
        let p = program(gl, "#version 300 es\nprecision highp float; uniform int rounds; uniform vec4 c; out vec4 o; void main() { float a = 0.0; for (int i = 0; i < rounds; i++) a += sin(a + gl_FragCoord.x); o = c + a * 0.0000001; }");
        // SAFETY: the context is this thread's.
        unsafe {
            let made: Vec<_> = (0..2).map(|_| {
                let t = gl.create_texture().unwrap();
                gl.bind_texture(glow::TEXTURE_2D, Some(t));
                gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, 800, 500, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
                for k in [glow::TEXTURE_MIN_FILTER, glow::TEXTURE_MAG_FILTER] {
                    gl.tex_parameter_i32(glow::TEXTURE_2D, k, glow::NEAREST as i32);
                }
                let f = gl.create_framebuffer().unwrap();
                gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
                gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(t), 0);
                (t, f)
            }).collect();
            gl.use_program(Some(p));
            gl.viewport(0, 0, 800, 500);
            for i in 0u64.. {
                let how = m.load(SeqCst);
                if how == 0 && i > 1 {
                    std::thread::sleep(Duration::from_millis(1));
                    continue;
                }
                let (t, f) = made[i as usize % 2];
                gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
                gl.uniform_1_i32(gl.get_uniform_location(p, "rounds").as_ref(), l.load(SeqCst) as i32);
                let c = if i % 2 == 0 { [1.0, 0.0, 0.0, 1.0] } else { [0.0, 0.0, 1.0, 1.0] };
                gl.uniform_4_f32_slice(gl.get_uniform_location(p, "c").as_ref(), &c);
                gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
                if how == 1 { theirs.finish() } else { gl.finish() }
                n.fetch_add(1, SeqCst);
                if i < 2 {
                    tx.send(t).unwrap();
                }
            }
        }
    });
    let pictures = [rx.recv().unwrap(), rx.recv().unwrap()];
    // SAFETY: the window's context is current here.
    unsafe {
        gl.use_program(Some(p));
        let picture = |i: usize| {
            gl.bind_texture(glow::TEXTURE_2D, Some(pictures[i % 2]));
            gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
        };
        for i in 0..2 {
            picture(i);
            let mut px = [0; 4];
            gl.read_pixels(9, 9, 1, 1, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelPackData::Slice(Some(&mut px)));
            println!("picture {i} of the other thread is {px:?}");
        }
        println!("one picture and its swap, ms: median, nine of ten, worst (and pictures of the other thread meanwhile)");
        for (name, how, rounds) in [("alone", 0, 0), ("light, ANGLE's finish", 1, 10), ("light, ours", 2, 10), ("heavy, ANGLE's finish", 1, 600), ("heavy, ours", 2, 600)] {
            load.store(rounds, SeqCst);
            mode.store(how, SeqCst);
            std::thread::sleep(Duration::from_millis(200));
            let before = drawn.load(SeqCst);
            let took = (0..200).map(|i| {
                let t = Instant::now();
                picture(i);
                main.swap().unwrap();
                let t = t.elapsed().as_secs_f64() * 1e3;
                std::thread::sleep(Duration::from_millis(5));
                t
            }).collect();
            println!("{name:24} {}   ({})", times(took), drawn.load(SeqCst) - before);
        }
        mode.store(0, SeqCst);
    }
    Ok(())
}

impl ApplicationHandler for App {
    fn resumed(&mut self, el: &ActiveEventLoop) {
        if let Err(e) = wgl(el) {
            println!("WGL: {e}");
        }
        if let Err(e) = angle(el) {
            println!("ANGLE: {e}");
            std::process::exit(1);
        }
        std::process::exit(0);
    }
    fn window_event(&mut self, _: &ActiveEventLoop, _: WindowId, _: WindowEvent) {}
}

pub fn main() {
    EventLoop::new().unwrap().run_app(&mut App).unwrap();
}
