//! The map: the web client's worker and WebGL2 renderer (core/map.ts) in a
//! V8 of its own, on a thread and a GL context of its own. It draws into
//! textures it shares with the window, so the text never waits for it.

use crate::js::*;
use crate::js_core::CoreIn;
use crate::shelf::{self, keep, kept, unkeep};
use crate::sky::on_mains;
use glow::HasContext;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet, VecDeque};
use std::num::NonZeroU32;
use std::path::{Component, PathBuf};
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering::Relaxed};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, TryRecvError};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

static MAP_JS: &str = include_str!(concat!(env!("OUT_DIR"), "/map.js"));

pub enum MapIn {
    /// From the core, packed; when the hand moved that it is of (checks only).
    Say(Vec<u8>, Option<Instant>),
    Stop,
}

/// A finished picture, bottom row first, premultiplied.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Picture {
    pub tex: glow::NativeTexture,
    pub w: i32,
    pub h: i32,
    /// The newest movement of the hand it shows (checks only).
    pub of: Option<Instant>,
}

/// The map's last picture has been on the screen (the window says so, `main.rs`).
pub static SHOWN: AtomicBool = AtomicBool::new(false);
/// When that was, µs since the clock began (0: never), and the screen's pictures in a thousand seconds.
static SHOWN_AT: AtomicU64 = AtomicU64::new(0);
pub static SCREEN: AtomicU32 = AtomicU32::new(0);
/// It is on the screen now.
pub fn shown() {
    let now = clock().0.elapsed().as_micros() as u64;
    let last = SHOWN_AT.swap(now, Relaxed);
    crate::trace::lasted("mapGap", Duration::from_micros(now - last)); // (How evenly they come.)
    SHOWN.store(true, Relaxed);
}

/// The picture the window shows and the one after it; neither is drawn in.
pub struct Pictures<T> {
    front: Option<T>,
    next: Option<T>,
}
pub type Shared<T> = Arc<Mutex<Pictures<T>>>;

impl<T> Default for Pictures<T> {
    fn default() -> Self {
        Pictures { front: None, next: None }
    }
}
impl<T: Copy> Pictures<T> {
    /// The newest; it is the window's until it asks again.
    pub fn show(&mut self) -> Option<T> {
        if let Some(n) = self.next.take() {
            self.front = Some(n);
        }
        self.front
    }
    /// Those that may not be drawn in.
    pub fn taken(&self) -> [Option<T>; 2] {
        [self.front, self.next]
    }
    pub fn give(&mut self, new: T) {
        self.next = Some(new);
    }
}

struct Slot {
    pic: Picture,
    fbo: glow::NativeFramebuffer,
}

struct Host {
    gl: Rc<glow::Context>,
    slots: Vec<Slot>,
    /// The slot being drawn in, and the last one that was.
    at: usize,
    heard: Option<Instant>,
    begun: Instant,
    shared: Shared<Picture>,
    core: Sender<CoreIn>,
    assets: PathBuf,
    ready: Box<dyn Fn()>,
}

thread_local!(static HOST: RefCell<Option<Host>> = const { RefCell::new(None) });
fn host<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with_borrow_mut(|h| f(h.as_mut().expect("the map's thread")))
}

/// Programs for the map in 3D, built on a thread and a context of their own: a large one takes the
/// driver up to some seconds the first time, and the map goes on living meanwhile.
struct Builder {
    /// Makes the context, until the first is asked for.
    gl: Option<Box<dyn FnOnce() -> glow::Context + Send>>,
    done: Arc<(Mutex<Built>, Condvar)>,
}
#[derive(Default)]
struct Built {
    /// Those to be built, the next first.
    line: VecDeque<(glow::NativeProgram, String, String)>,
    /// The map has ended.
    over: bool,
    /// What became of each: empty when it is well, or what the driver says.
    said: HashMap<u32, String>,
    /// Those nobody wants any more.
    dropped: HashSet<u32>,
}
thread_local!(static BUILDER: RefCell<Option<Builder>> = const { RefCell::new(None) });

impl Drop for Builder {
    fn drop(&mut self) {
        self.done.0.lock().unwrap().over = true;
        self.done.1.notify_all();
    }
}
impl Builder {
    fn build(&mut self, p: glow::NativeProgram, vs: String, fs: String) {
        if let Some(gl) = self.gl.take() {
            let done = self.done.clone();
            std::thread::Builder::new().name("shaders".into()).stack_size(8 << 20).spawn(move || builds(&done, &gl())).expect("the shaders' thread");
        }
        self.done.0.lock().unwrap().line.push_back((p, vs, fs));
        self.done.1.notify_all();
    }
}
fn builds(done: &(Mutex<Built>, Condvar), gl: &glow::Context) {
    // SAFETY: as below.
    let papers = unsafe { [(0, glow::RGBA8), (4, glow::RGBA8), (0, glow::RGBA16F)].map(|(samples, inks)| paper(gl, samples, inks)) };
    loop {
        let next = |b: &mut Built| (!b.over).then(|| b.line.pop_front()).flatten();
        let mut b = done.1.wait_while(done.0.lock().unwrap(), |b| !b.over && b.line.is_empty()).unwrap();
        let Some((p, vs, fs)) = next(&mut b) else { return };
        drop(b);
        let gone = |b: &mut Built| b.dropped.remove(&p.0.get());
        // SAFETY: the context is this thread's; nobody uses the program before it is said to be done.
        unsafe {
            if gone(&mut done.0.lock().unwrap()) {
                gl.delete_program(p);
                continue;
            }
            let said = build(gl, p, &vs, &fs);
            if said.is_empty() {
                try_out(gl, p, &papers);
            }
            gl.finish();
            let mut b = done.0.lock().unwrap();
            if gone(&mut b) {
                gl.delete_program(p);
            } else {
                b.said.insert(p.0.get(), said);
            }
        }
        done.1.notify_all();
    }
}
/// A small picture with a depth, to try programs on.
unsafe fn paper(gl: &glow::Context, samples: i32, inks: u32) -> glow::NativeFramebuffer {
    unsafe {
        let f = gl.create_framebuffer().unwrap();
        gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
        for (at, what) in [(glow::COLOR_ATTACHMENT0, inks), (glow::DEPTH_ATTACHMENT, glow::DEPTH_COMPONENT24)] {
            let r = gl.create_renderbuffer().unwrap();
            gl.bind_renderbuffer(glow::RENDERBUFFER, Some(r));
            gl.renderbuffer_storage_multisample(glow::RENDERBUFFER, samples, what, 8, 8);
            gl.framebuffer_renderbuffer(glow::FRAMEBUFFER, at, glow::RENDERBUFFER, Some(r));
        }
        f
    }
}
/// A triangle on each paper: a driver makes the last of a program when it is first drawn with.
unsafe fn try_out(gl: &glow::Context, p: glow::NativeProgram, papers: &[glow::NativeFramebuffer]) {
    unsafe {
        gl.use_program(Some(p));
        // (Two kinds of texture must not be on one unit; the map says where they are before it draws.)
        let kinds = [glow::SAMPLER_2D, glow::SAMPLER_2D_ARRAY, glow::SAMPLER_3D, glow::SAMPLER_CUBE, glow::INT_SAMPLER_2D, glow::UNSIGNED_INT_SAMPLER_2D, glow::UNSIGNED_INT_SAMPLER_2D_ARRAY];
        for i in 0..gl.get_active_uniforms(p) {
            let Some(u) = gl.get_active_uniform(p, i) else { continue };
            if let Some(unit) = kinds.iter().position(|k| *k == u.utype) {
                gl.uniform_1_i32(gl.get_uniform_location(p, &u.name).as_ref(), unit as i32);
            }
        }
        let v = gl.create_vertex_array().unwrap();
        gl.bind_vertex_array(Some(v));
        gl.viewport(0, 0, 8, 8);
        for f in papers {
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(*f));
            gl.draw_arrays(glow::TRIANGLES, 0, 3);
        }
        gl.delete_vertex_array(v);
        gl.use_program(None);
    }
}
/// Until the driver has done with a shader or a program: asked now and then, and slept between. To ask at once how it went is to wait
/// within the call, and ANGLE (Windows, macOS) holds its one lock for all contexts meanwhile: the text would stand still for as
/// long as a program takes, up to some seconds there.
fn slept(gl: &glow::Context, done: impl Fn() -> bool) {
    thread_local!(static CAN: std::cell::OnceCell<bool> = const { std::cell::OnceCell::new() });
    if !CAN.with(|c| *c.get_or_init(|| gl.supported_extensions().contains("GL_KHR_parallel_shader_compile"))) {
        return;
    }
    let (begun, mut nap) = (Instant::now(), Duration::from_micros(100));
    // (A driver that never says it is asked the other way.)
    while !done() && begun.elapsed() < Duration::from_secs(60) {
        std::thread::sleep(nap);
        nap = (nap * 2).min(Duration::from_millis(3));
    }
}
/// How it went, waited for as `slept` does.
pub unsafe fn compiled(gl: &glow::Context, s: glow::NativeShader) -> bool {
    unsafe {
        slept(gl, || gl.get_shader_completion_status(s));
        gl.get_shader_compile_status(s)
    }
}
pub unsafe fn linked(gl: &glow::Context, p: glow::NativeProgram) -> bool {
    unsafe {
        slept(gl, || gl.get_program_completion_status(p));
        gl.get_program_link_status(p)
    }
}
/// Builds one; what went wrong, or nothing.
unsafe fn build(gl: &glow::Context, p: glow::NativeProgram, vs: &str, fs: &str) -> String {
    unsafe {
        let mut said = String::new();
        let shaders = [(glow::VERTEX_SHADER, vs), (glow::FRAGMENT_SHADER, fs)].map(|(kind, source)| {
            let s = gl.create_shader(kind).unwrap();
            gl.shader_source(s, source);
            gl.compile_shader(s);
            if !compiled(gl, s) {
                said += &gl.get_shader_info_log(s);
                said.push(' ');
            }
            gl.attach_shader(p, s);
            s
        });
        if said.is_empty() {
            gl.link_program(p);
            if !linked(gl, p) {
                said = gl.get_program_info_log(p) + " ";
            }
        }
        for s in shaders {
            gl.detach_shader(p, s);
            gl.delete_shader(s);
        }
        said
    }
}
/// `glBuild(vertex shader, fragment shader)`: a program that will be built.
fn gl_build(scope: &mut Scope, a: Args, mut r: Ret) {
    let (vs, fs) = (s(scope, &a, 0), s(scope, &a, 1));
    let p = host(|h| unsafe { h.gl.create_program().unwrap() });
    // (The other context is to find it.)
    host(|h| unsafe { h.gl.flush() });
    BUILDER.with_borrow_mut(|b| b.as_mut().expect("the map's thread").build(p, vs, fs));
    r.set_uint32(p.0.get());
}
/// `glBuilt(program, wait)`: null while it is being built, then empty or what went wrong.
fn gl_built(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = a.get(0).uint32_value(scope).unwrap_or(0);
    let done = BUILDER.with_borrow(|b| b.as_ref().expect("the map's thread").done.clone());
    let mut b = done.0.lock().unwrap();
    // (One that is waited for goes before all the others: the flat map's own, while a look's stand in line.)
    if a.get(1).is_true() && let Some(i) = b.line.iter().position(|w| w.0.0.get() == p) {
        let first = b.line.remove(i).expect("it is there");
        b.line.push_front(first);
    }
    while a.get(1).is_true() && !b.said.contains_key(&p) {
        b = done.1.wait(b).unwrap();
    }
    match b.said.get(&p) {
        Some(said) => r.set(v8::String::new(scope, said).unwrap().into()),
        None => r.set_null(),
    }
}
/// `glDrop(program)`: it goes, built or not.
fn gl_drop(scope: &mut Scope, a: Args, _: Ret) {
    let Some(p) = NonZeroU32::new(a.get(0).uint32_value(scope).unwrap_or(0)) else { return };
    let done = BUILDER.with_borrow(|b| b.as_ref().expect("the map's thread").done.clone());
    let mut b = done.0.lock().unwrap();
    if b.said.remove(&p.get()).is_some() {
        host(|h| unsafe { h.gl.delete_program(glow::NativeProgram(p)) });
    } else {
        b.dropped.insert(p.get());
    }
}

/// Runs the map on this thread until told to stop. `gl` makes the context
/// current here, `build_gl` another that shares with it; `ready` says that there is a new picture.
pub fn run(rx: Receiver<MapIn>, cache: &std::path::Path, core: Sender<CoreIn>, shared: Shared<Picture>, gl: impl FnOnce() -> glow::Context, build_gl: impl FnOnce() -> glow::Context + Send + 'static, ready: impl Fn() + 'static) {
    // Nothing is started for a map that is never shown.
    let Ok(MapIn::Say(first, _)) = rx.recv() else { return };
    let gl = Rc::new(gl());
    HOST.set(Some(Host { gl: gl.clone(), slots: vec![], at: 0, heard: None, begun: Instant::now(), shared, core, assets: crate::paint::assets(), ready: Box::new(ready) }));

    BUILDER.set(Some(Builder { gl: Some(Box::new(build_gl)), done: Arc::default() }));

    boot();
    let isolate = &mut v8::Isolate::new(v8::CreateParams::default());
    v8::scope!(let hs, isolate);
    let context = v8::Context::new(hs, Default::default());
    let scope = &mut v8::ContextScope::new(hs, context);
    let obj = v8::Object::new(scope);
    basics(scope, obj);
    macro_rules! give { ($($name:literal $f:ident)*) => { $({
        let k = v8::String::new(scope, $name).unwrap();
        let f = v8::Function::new(scope, $f).unwrap();
        obj.set(scope, k.into(), f.into());
    })* } }
    give!("post" post "png" png "drawing" drawing "sha256" sha256 "asset" asset "inflate" inflate "glBegin" begin "glPresent" present "glBuild" gl_build "glBuilt" gl_built "glDrop" gl_drop "onMains" on_mains "mapShown" map_shown "mapScreen" map_screen "kept" kept "keep" keep "unkeep" unkeep);
    let funcs = v8::Object::new(scope);
    gl_functions(scope, funcs, gl);
    let k = v8::String::new(scope, "gl").unwrap();
    obj.set(scope, k.into(), funcs.into());
    let k = v8::String::new(scope, "host").unwrap();
    context.global(scope).set(scope, k.into(), obj.into());
    shelf::open(cache, MAP_JS);
    load(scope, MAP_JS);
    let message = function(scope, "mapMessage");
    let tick = function(scope, "coreTick");
    let next = function(scope, "coreNext");

    call(scope, &message, &[Arg::Buffer(first)]);
    let mut heap = crate::trace::Heap::default();
    loop {
        heap.look(scope, "mapHeap", "mapOutside");
        crate::trace::took("map", || call(scope, &tick, &[]));
        let wait = call(scope, &next, &[]);
        let mut got = if wait < 0.0 { rx.recv().map_err(|_| RecvTimeoutError::Disconnected) } else { rx.recv_timeout(Duration::from_secs_f64(wait / 1000.0)) };
        // All that has come, before the next picture: one at a time, with a picture between, a hand on the mouse is
        // faster than the map, and what it did waits in a longer and longer line.
        loop {
            match got {
                Ok(MapIn::Say(b, of)) => {
                    host(|h| h.heard = of.or(h.heard));
                    crate::trace::took("map", || _ = call(scope, &message, &[Arg::Buffer(b)]));
                }
                Err(RecvTimeoutError::Timeout) => break,
                Ok(MapIn::Stop) | Err(RecvTimeoutError::Disconnected) => return,
            }
            got = rx.try_recv().map_err(|e| if e == TryRecvError::Empty { RecvTimeoutError::Timeout } else { RecvTimeoutError::Disconnected });
        }
    }
}

fn post(_: &mut Scope, a: Args, _: Ret) {
    crate::play::hold_answer();
    host(|h| _ = h.core.send(CoreIn::Map(ab(a.get(0)))));
}
fn map_shown(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_bool(SHOWN.load(Relaxed));
}
fn map_screen(scope: &mut Scope, _: Args, mut r: Ret) {
    let at = SHOWN_AT.load(Relaxed) as f64 / 1000.0 * speed_now();
    let both = [at, SCREEN.load(Relaxed) as f64 / 1000.0].map(|n| v8::Number::new(scope, n).into());
    r.set(v8::Array::new_with_elements(scope, &both).into());
}
fn sha256(scope: &mut Scope, a: Args, mut r: Ret) {
    let d = ring::digest::digest(&ring::digest::SHA256, &bytes(&a, 0));
    r.set(buffer(scope, d.as_ref().to_vec()).into());
}
fn asset(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = PathBuf::from(s(scope, &a, 0));
    let inside = p.components().all(|c| matches!(c, Component::Normal(_)));
    match inside.then(|| std::fs::read(host(|h| h.assets.join(&p)))) {
        Some(Ok(b)) => r.set(buffer(scope, b).into()),
        _ => r.set_null(),
    }
}
fn inflate(scope: &mut Scope, a: Args, mut r: Ret) {
    let most = a.get(1).number_value(scope).unwrap_or(0.0) as usize;
    match miniz_oxide::inflate::decompress_to_vec_zlib_with_limit(&bytes(&a, 0), most) {
        Ok(b) => r.set(buffer(scope, b).into()),
        Err(e) => throw(scope, &e.to_string()),
    }
}

/// A PNG as RGBA bytes: width, height, pixels.
fn decode(data: &[u8], flip: bool, premultiply: bool) -> Result<(u32, u32, Vec<u8>), png::DecodingError> {
    let mut d = png::Decoder::new(std::io::Cursor::new(data));
    d.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut d = d.read_info()?;
    let mut raw = vec![0; d.output_buffer_size().unwrap_or(0)];
    let f = d.next_frame(&mut raw)?;
    let n = f.color_type.samples();
    let mut out = Vec::with_capacity((f.width * f.height * 4) as usize);
    let mut row = |r: &[u8]| {
        for p in r.chunks_exact(n) {
            let [c0, c1, c2, a] = match *p {
                [g] => [g, g, g, 255],
                [g, a] => [g, g, g, a],
                [r, g, b] => [r, g, b, 255],
                _ => [p[0], p[1], p[2], p[3]],
            };
            let m = |c: u8| if premultiply { ((c as u32 * a as u32 + 127) / 255) as u8 } else { c };
            out.extend([m(c0), m(c1), m(c2), a]);
        }
    };
    let rows = raw[..f.buffer_size()].chunks_exact(f.line_size);
    if flip { rows.rev().for_each(&mut row) } else { rows.for_each(&mut row) }
    Ok((f.width, f.height, out))
}
fn pixels<'s>(scope: &mut Scope<'s, '_>, (w, h, px): (u32, u32, Vec<u8>)) -> v8::Local<'s, v8::Value> {
    let v = [v8::Number::new(scope, w.into()).into(), v8::Number::new(scope, h.into()).into(), buffer(scope, px).into()];
    v8::Array::new_with_elements(scope, &v).into()
}
/// `png(file, turned over, premultiplied)`. The tokens' pictures (WebP, JPEG) come this way too, always premultiplied from the top.
fn png(scope: &mut Scope, a: Args, mut r: Ret) {
    let file = bytes(&a, 0);
    let got = if file.starts_with(b"\x89PNG") {
        decode(&file, a.get(1).is_true(), a.get(2).is_true()).map_err(|e| e.to_string())
    } else {
        crate::paint::unpack(file).map(|m| (m.width(), m.height(), m.take())).ok_or("not a picture".into())
    };
    match got {
        Ok(p) => r.set(pixels(scope, p)),
        Err(e) => throw(scope, &format!("png: {e}")),
    }
}
fn drawing(scope: &mut Scope, a: Args, mut r: Ret) {
    let n = |i| a.get(i).number_value(scope).unwrap_or(1.0) as u32;
    let (w, h) = (n(1), n(2));
    match crate::paint::drawing(&s(scope, &a, 0), w, h) {
        Some(m) => r.set(pixels(scope, (w, h, m.take()))),
        None => throw(scope, "a drawing that does not read"),
    }
}

/// Binds a texture of this size that the window does not have.
fn begin(scope: &mut Scope, a: Args, mut r: Ret) {
    let w = a.get(0).int32_value(scope).unwrap_or(1).max(1);
    let h = a.get(1).int32_value(scope).unwrap_or(1).max(1);
    host(|o| unsafe {
        o.begun = Instant::now();
        let gl = &o.gl;
        while o.slots.len() < 4 {
            let pic = Picture { tex: gl.create_texture().unwrap(), w: 0, h: 0, of: None };
            o.slots.push(Slot { pic, fbo: gl.create_framebuffer().unwrap() });
        }
        let taken = o.shared.lock().unwrap().taken().map(|p| p.map(|p| p.tex));
        let n = o.slots.len();
        o.at = (1..=n).map(|i| (o.at + i) % n).find(|i| !taken.contains(&Some(o.slots[*i].pic.tex))).expect("two of four are free");
        let s = &mut o.slots[o.at];
        s.pic.of = o.heard.take();
        gl.bind_framebuffer(glow::FRAMEBUFFER, Some(s.fbo));
        if (s.pic.w, s.pic.h) != (w, h) {
            (s.pic.w, s.pic.h) = (w, h);
            gl.active_texture(glow::TEXTURE0);
            gl.bind_texture(glow::TEXTURE_2D, Some(s.pic.tex));
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, w, h, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
            for k in [glow::TEXTURE_MIN_FILTER, glow::TEXTURE_MAG_FILTER] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, glow::NEAREST as i32);
            }
            gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(s.pic.tex), 0);
        }
        r.set_uint32(s.fbo.0.get());
    });
}
/// The picture is done: the graphics card too, before the window hears of it.
fn present(_: &mut Scope, _: Args, _: Ret) {
    host(|h| {
        unsafe { h.gl.finish() };
        crate::trace::lasted("mapPicture", h.begun.elapsed());
        SHOWN.store(false, Relaxed);
        h.shared.lock().unwrap().give(h.slots[h.at].pic);
        (h.ready)();
    });
}

thread_local!(static GL: RefCell<Option<Rc<glow::Context>>> = const { RefCell::new(None) });

/// The WebGL2 calls src/map/render, core/map3d and core/sky2 make, into this thread's context; core/gl-shim.js fits the rest.
pub fn gl_functions(scope: &mut Scope, obj: v8::Local<v8::Object>, gl: Rc<glow::Context>) {
    GL.set(Some(gl));
    /// One call's arguments.
    struct A<'a, 's>(&'a Args<'s>);
    impl A<'_, '_> {
        fn f(&self, i: i32) -> f32 {
            v8::Local::<v8::Number>::try_from(self.0.get(i)).map_or(0.0, |n| n.value() as f32)
        }
        fn i(&self, i: i32) -> i32 {
            v8::Local::<v8::Number>::try_from(self.0.get(i)).map_or(0, |n| n.value() as i64 as i32)
        }
        fn u(&self, i: i32) -> u32 {
            self.i(i) as u32
        }
        fn id(&self, i: i32) -> Option<NonZeroU32> {
            NonZeroU32::new(self.u(i))
        }
        /// A place of a uniform; `null` is none.
        fn at(&self, i: i32) -> Option<glow::NativeUniformLocation> {
            self.0.get(i).is_number().then(|| glow::NativeUniformLocation(self.u(i)))
        }
    }
    use glow::{NativeBuffer as Buf, NativeFramebuffer as Fbo, NativeProgram as Prog, NativeRenderbuffer as Rbo, NativeShader as Shad, NativeTexture as Tex, NativeVertexArray as Vao};
    macro_rules! gl { ($($name:ident |$g:pat_param, $a:pat_param, $s:pat_param, $r:pat_param| $body:expr;)*) => { $({
        fn $name(scope: &mut Scope, args: Args, mut ret: Ret) {
            GL.with_borrow(|gl| {
                let ($g, $a, $s, $r) = (gl.as_deref().expect("a thread that draws"), A(&args), &mut *scope, &mut ret);
                // SAFETY: the context is this thread's; the renderer keeps to WebGL's rules.
                #[allow(unused_unsafe)]
                unsafe { $body }
            });
        }
        let k = v8::String::new(scope, stringify!($name)).unwrap();
        let f = v8::Function::new(scope, $name).unwrap();
        obj.set(scope, k.into(), f.into());
    })* } }
    #[allow(non_snake_case)]
    {
        gl! {
            activeTexture |g, a, _, _| g.active_texture(a.u(0));
            attachShader |g, a, _, _| g.attach_shader(Prog(a.id(0).unwrap()), Shad(a.id(1).unwrap()));
            bindBuffer |g, a, _, _| g.bind_buffer(a.u(0), a.id(1).map(Buf));
            bindFramebuffer |g, a, _, _| g.bind_framebuffer(a.u(0), a.id(1).map(Fbo));
            bindRenderbuffer |g, a, _, _| g.bind_renderbuffer(a.u(0), a.id(1).map(Rbo));
            bindTexture |g, a, _, _| g.bind_texture(a.u(0), a.id(1).map(Tex));
            bindVertexArray |g, a, _, _| g.bind_vertex_array(a.id(0).map(Vao));
            blendEquation |g, a, _, _| g.blend_equation(a.u(0));
            blendFunc |g, a, _, _| g.blend_func(a.u(0), a.u(1));
            blendFuncSeparate |g, a, _, _| g.blend_func_separate(a.u(0), a.u(1), a.u(2), a.u(3));
            blitFramebuffer |g, a, _, _| g.blit_framebuffer(a.i(0), a.i(1), a.i(2), a.i(3), a.i(4), a.i(5), a.i(6), a.i(7), a.u(8), a.u(9));
            bufferData |g, a, _, _| g.buffer_data_u8_slice(a.u(0), &bytes(a.0, 1), a.u(2));
            bufferSubData |g, a, _, _| g.buffer_sub_data_u8_slice(a.u(0), a.i(1), &bytes(a.0, 2));
            checkFramebufferStatus |g, a, _, r| r.set_uint32(g.check_framebuffer_status(a.u(0)));
            clear |g, a, _, _| g.clear(a.u(0));
            clearColor |g, a, _, _| g.clear_color(a.f(0), a.f(1), a.f(2), a.f(3));
            colorMask |g, a, _, _| g.color_mask(a.0.get(0).is_true(), a.0.get(1).is_true(), a.0.get(2).is_true(), a.0.get(3).is_true());
            compileShader |g, a, _, _| g.compile_shader(Shad(a.id(0).unwrap()));
            createBuffer |g, _, _, r| r.set_uint32(g.create_buffer().unwrap().0.get());
            createFramebuffer |g, _, _, r| r.set_uint32(g.create_framebuffer().unwrap().0.get());
            createProgram |g, _, _, r| r.set_uint32(g.create_program().unwrap().0.get());
            createRenderbuffer |g, _, _, r| r.set_uint32(g.create_renderbuffer().unwrap().0.get());
            createShader |g, a, _, r| r.set_uint32(g.create_shader(a.u(0)).unwrap().0.get());
            createTexture |g, _, _, r| r.set_uint32(g.create_texture().unwrap().0.get());
            createVertexArray |g, _, _, r| r.set_uint32(g.create_vertex_array().unwrap().0.get());
            cullFace |g, a, _, _| g.cull_face(a.u(0));
            deleteBuffer |g, a, _, _| if let Some(n) = a.id(0) { g.delete_buffer(Buf(n)) };
            deleteFramebuffer |g, a, _, _| if let Some(n) = a.id(0) { g.delete_framebuffer(Fbo(n)) };
            deleteProgram |g, a, _, _| if let Some(n) = a.id(0) { g.delete_program(Prog(n)) };
            deleteRenderbuffer |g, a, _, _| if let Some(n) = a.id(0) { g.delete_renderbuffer(Rbo(n)) };
            deleteTexture |g, a, _, _| if let Some(n) = a.id(0) { g.delete_texture(Tex(n)) };
            deleteVertexArray |g, a, _, _| if let Some(n) = a.id(0) { g.delete_vertex_array(Vao(n)) };
            depthFunc |g, a, _, _| g.depth_func(a.u(0));
            depthMask |g, a, _, _| g.depth_mask(a.0.get(0).is_true());
            disable |g, a, _, _| g.disable(a.u(0));
            drawArrays |g, a, _, _| g.draw_arrays(a.u(0), a.i(1), a.i(2));
            drawArraysInstanced |g, a, _, _| g.draw_arrays_instanced(a.u(0), a.i(1), a.i(2), a.i(3));
            drawBuffers |g, a, _, _| g.draw_buffers(&[glow::COLOR_ATTACHMENT0, glow::COLOR_ATTACHMENT1, glow::COLOR_ATTACHMENT2, glow::COLOR_ATTACHMENT3][..(a.i(0).clamp(0, 4) as usize)]);
            drawElements |g, a, _, _| g.draw_elements(a.u(0), a.i(1), a.u(2), a.i(3));
            drawElementsInstanced |g, a, _, _| g.draw_elements_instanced(a.u(0), a.i(1), a.u(2), a.i(3), a.i(4));
            enable |g, a, _, _| g.enable(a.u(0));
            enableVertexAttribArray |g, a, _, _| g.enable_vertex_attrib_array(a.u(0));
            finish |g, _, _, _| g.finish();
            // (Whole numbers only.)
            getParameter |g, a, _, r| r.set_int32(g.get_parameter_i32(a.u(0)));
            framebufferRenderbuffer |g, a, _, _| g.framebuffer_renderbuffer(a.u(0), a.u(1), a.u(2), a.id(3).map(Rbo));
            framebufferTexture2D |g, a, _, _| g.framebuffer_texture_2d(a.u(0), a.u(1), a.u(2), a.id(3).map(Tex), a.i(4));
            framebufferTextureLayer |g, a, _, _| g.framebuffer_texture_layer(a.u(0), a.u(1), a.id(2).map(Tex), a.i(3), a.i(4));
            generateMipmap |g, a, _, _| g.generate_mipmap(a.u(0));
            getProgramInfoLog |g, a, s, r| r.set(v8::String::new(s, &g.get_program_info_log(Prog(a.id(0).unwrap()))).unwrap().into());
            getProgramParameter |g, a, _, r| r.set_bool(linked(g, Prog(a.id(0).unwrap())));
            getShaderInfoLog |g, a, s, r| r.set(v8::String::new(s, &g.get_shader_info_log(Shad(a.id(0).unwrap()))).unwrap().into());
            getShaderParameter |g, a, _, r| r.set_bool(compiled(g, Shad(a.id(0).unwrap())));
            getUniformLocation |g, a, s, r| r.set_int32(g.get_uniform_location(Prog(a.id(0).unwrap()), &crate::js::s(s, a.0, 1)).map_or(-1, |u| u.0 as i32));
            linkProgram |g, a, _, _| g.link_program(Prog(a.id(0).unwrap()));
            pixelStorei |g, a, _, _| g.pixel_store_i32(a.u(0), a.i(1));
            polygonOffset |g, a, _, _| g.polygon_offset(a.f(0), a.f(1));
            renderbufferStorage |g, a, _, _| g.renderbuffer_storage(a.u(0), a.u(1), a.i(2), a.i(3));
            renderbufferStorageMultisample |g, a, _, _| g.renderbuffer_storage_multisample(a.u(0), a.i(1), a.u(2), a.i(3), a.i(4));
            scissor |g, a, _, _| g.scissor(a.i(0), a.i(1), a.i(2), a.i(3));
            shaderSource |g, a, s, _| g.shader_source(Shad(a.id(0).unwrap()), &crate::js::s(s, a.0, 1));
            texImage2D |g, a, _, _| g.tex_image_2d(a.u(0), a.i(1), a.i(2), a.i(3), a.i(4), 0, a.u(5), a.u(6), glow::PixelUnpackData::Slice(a.0.get(7).is_array_buffer_view().then(|| bytes(a.0, 7)).as_deref()));
            texParameteri |g, a, _, _| g.tex_parameter_i32(a.u(0), a.u(1), a.i(2));
            texStorage3D |g, a, _, _| g.tex_storage_3d(a.u(0), a.i(1), a.u(2), a.i(3), a.i(4), a.i(5));
            texSubImage2D |g, a, _, _| g.tex_sub_image_2d(a.u(0), a.i(1), a.i(2), a.i(3), a.i(4), a.i(5), a.u(6), a.u(7), glow::PixelUnpackData::Slice(Some(&bytes(a.0, 8))));
            texSubImage3D |g, a, _, _| g.tex_sub_image_3d(a.u(0), a.i(1), a.i(2), a.i(3), a.i(4), a.i(5), a.i(6), a.i(7), a.u(8), a.u(9), glow::PixelUnpackData::Slice(Some(&bytes(a.0, 10))));
            uniform1f |g, a, _, _| g.uniform_1_f32(a.at(0).as_ref(), a.f(1));
            uniform1i |g, a, _, _| g.uniform_1_i32(a.at(0).as_ref(), a.i(1));
            uniform2f |g, a, _, _| g.uniform_2_f32(a.at(0).as_ref(), a.f(1), a.f(2));
            uniform3f |g, a, _, _| g.uniform_3_f32(a.at(0).as_ref(), a.f(1), a.f(2), a.f(3));
            uniform4f |g, a, _, _| if a.0.get(1).is_array_buffer_view() {
                let v: Vec<f32> = bytes(a.0, 1).chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
                g.uniform_4_f32_slice(a.at(0).as_ref(), &v);
            } else {
                g.uniform_4_f32(a.at(0).as_ref(), a.f(1), a.f(2), a.f(3), a.f(4));
            };
            uniformMatrix4fv |g, a, _, _| {
                let v: Vec<f32> = bytes(a.0, 1).chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
                g.uniform_matrix_4_f32_slice(a.at(0).as_ref(), false, &v);
            };
            useProgram |g, a, _, _| g.use_program(a.id(0).map(Prog));
            vertexAttribDivisor |g, a, _, _| g.vertex_attrib_divisor(a.u(0), a.u(1));
            vertexAttribIPointer |g, a, _, _| g.vertex_attrib_pointer_i32(a.u(0), a.i(1), a.u(2), a.i(3), a.i(4));
            vertexAttribPointer |g, a, _, _| g.vertex_attrib_pointer_f32(a.u(0), a.i(1), a.u(2), a.0.get(3).is_true(), a.i(4), a.i(5));
            viewport |g, a, _, _| g.viewport(a.i(0), a.i(1), a.i(2), a.i(3));
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_png_turns_over_and_keeps_its_colours() {
        let mut file = vec![];
        let mut e = png::Encoder::new(&mut file, 1, 2);
        e.set_color(png::ColorType::Rgba);
        e.write_header().unwrap().write_image_data(&[255, 0, 0, 255, 0, 200, 0, 128]).unwrap();
        assert_eq!(super::decode(&file, false, false).unwrap(), (1, 2, vec![255, 0, 0, 255, 0, 200, 0, 128]));
        assert_eq!(super::decode(&file, true, true).unwrap().2, vec![0, 100, 0, 128, 255, 0, 0, 255]);
    }

    #[test]
    fn the_window_keeps_its_picture_until_there_is_a_new_one() {
        let pic = |n| super::Picture { tex: glow::NativeTexture(std::num::NonZeroU32::new(n).unwrap()), w: 1, h: 1, of: None };
        let mut p = super::Pictures::default();
        assert_eq!(p.show(), None);
        p.give(pic(1));
        assert_eq!((p.show(), p.show()), (Some(pic(1)), Some(pic(1))));
    }
}
