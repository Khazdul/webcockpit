//! The weather: the web client's engine (core/sky.ts) in a V8 of its own, on
//! a thread and a GL context of its own, as the map has it. Its drawing
//! (core/gl-canvas.ts) comes as a list of numbers and is played here, into
//! textures shared with the window: the text never waits for it.

use crate::js::*;
use crate::js_core::text_width;
use crate::map::{Shared, gl_build, gl_built, gl_drop};
use glow::HasContext;
use resvg::tiny_skia as sk;
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

static SKY_JS: &str = include_str!(concat!(env!("OUT_DIR"), "/sky.js"));

/// How far the game's text reaches on each row, logical px (y, x, y, x, …), and how many times it has changed.
static REACH: std::sync::Mutex<(u32, Vec<f32>)> = std::sync::Mutex::new((0, vec![]));
/// From the window, after a picture is out.
pub fn reach(rows: impl Iterator<Item = [f32; 2]>, scale: f32) {
    let Ok(mut r) = REACH.try_lock() else { return };
    let mut n = 0;
    let mut new = false;
    for v in rows.flatten().map(|v| v / scale) {
        match r.1.get_mut(n) {
            Some(old) if *old == v => {}
            Some(old) => (*old, new) = (v, true),
            None => {
                r.1.push(v);
                new = true;
            }
        }
        n += 1;
    }
    if new || r.1.len() != n {
        r.1.truncate(n);
        r.0 += 1;
    }
}

pub enum SkyIn {
    /// From the core, packed.
    Say(Vec<u8>),
    /// The window has shown the last picture, then (`None`: it has no screen to be in time with): there may be another.
    Shown(Option<Instant>),
    /// And the same once more (`skyAgain`).
    ShownAgain(Instant),
    /// The app has the keys, or not.
    Focus(bool),
    /// A picture `art` was asked for: its number, where it is and its scale, its pixels.
    Art { id: u32, head: [f32; 5], px: Vec<u8> },
    Stop,
}

/// What lies under the text and over the panes, the top row first,
/// premultiplied; `None`: nothing there.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Layers {
    pub back: Option<glow::NativeTexture>,
    pub front: Option<glow::NativeTexture>,
    /// The start page's: over the whole window, in front of the game view.
    pub page: bool,
    /// The balloons' pictures, and where each is.
    pub sheet: Option<glow::NativeTexture>,
    pub balloons: [Balloon; BALLOONS],
    /// Which of the slots this is (`Host::slots`).
    slot: Option<usize>,
}
/// So many fly at most, with one that fades.
pub const BALLOONS: usize = 6;
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Balloon {
    /// Left, top, width and height in the sheet, 0 to 1.
    pub from: [f32; 4],
    /// The same in the window, px from inside the padding.
    pub to: [f32; 4],
    /// 0: there is none.
    pub alpha: f32,
    /// Over the text.
    pub front: bool,
}

const VERT: &str = r#"#version 300 es
layout(location=0) in vec2 o;
layout(location=1) in vec4 axes;
layout(location=2) in vec4 uv;
layout(location=3) in vec4 col;
uniform vec2 view;
out highp vec2 at;
out highp vec2 src;
flat out highp vec2 len;
flat out highp vec4 part;
flat out vec4 c;
void main() {
  len = vec2(length(axes.xy), length(axes.zw));
  vec2 t = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * (len + 2.0) - 1.0) / len;
  vec2 p = o + axes.xy * t.x + axes.zw * t.y;
  gl_Position = vec4(p / view * 2.0 - 1.0, 0.0, 1.0);
  at = t * len;
  src = uv.xy + t * uv.zw;
  part = uv;
  c = col;
}"#;
// `kind`: 0 a colour, 1 a canvas, 2 and 3 a gradient, 4 a pattern, 5 a blurred canvas.
const FRAG: &str = r#"#version 300 es
precision highp float;
uniform int kind;
uniform bool smooth_;
// 1: by `mask`; 2: by a triangle, whose sides are `side` (pixels from each, inside is more).
uniform int masked;
uniform vec3 side[3];
uniform bool repeats;
uniform sampler2D image;
uniform sampler2D mask;
uniform ivec2 maskAt;
uniform vec3 inv0;
uniform vec3 inv1;
uniform vec4 g0;
uniform vec2 g1;
uniform int stops;
uniform float stopAt[24];
uniform vec4 stopCol[24];
uniform vec2 dir;
uniform float sigma;
in vec2 at;
in vec2 src;
flat in vec2 len;
flat in vec4 part;
flat in vec4 c;
out vec4 o;
vec4 ramp(float t) {
  vec4 k = stopCol[0];
  for (int i = 1; i < stops; i++) {
    if (t < stopAt[i - 1]) break;
    k = t >= stopAt[i] ? stopCol[i] : mix(stopCol[i - 1], stopCol[i], (t - stopAt[i - 1]) / max(stopAt[i] - stopAt[i - 1], 1e-6));
  }
  return vec4(k.rgb * k.a, k.a);
}
vec4 pick(vec2 p) {
  if (!smooth_) return texelFetch(image, clamp(ivec2(floor(p)), ivec2(0), textureSize(image, 0) - 1), 0);
  return textureLod(image, p / vec2(textureSize(image, 0)), 0.0);
}
void main() {
  vec2 cover = clamp(min(at + 0.5, len) - max(at - 0.5, 0.0), 0.0, 1.0);
  float a = cover.x * cover.y;
  if (masked == 1) a *= texelFetch(mask, ivec2(gl_FragCoord.xy) - maskAt, 0).r;
  else if (masked == 2) for (int i = 0; i < 3; i++) a *= clamp(dot(side[i], vec3(gl_FragCoord.xy, 1.0)) + 0.5, 0.0, 1.0);
  if (a <= 0.0) { o = vec4(0.0); return; }
  vec4 s = vec4(1.0);
  vec3 dev = vec3(gl_FragCoord.xy, 1.0);
  vec2 p = vec2(dot(inv0, dev), dot(inv1, dev));
  if (kind == 1) {
    vec2 lo = min(part.xy, part.xy + part.zw), hi = max(part.xy, part.xy + part.zw);
    vec2 h = min(vec2(0.5), (hi - lo) * 0.5);
    s = pick(clamp(src, lo + h, hi - h));
  } else if (kind == 2) {
    vec2 d = g0.zw - g0.xy;
    s = ramp(dot(p - g0.xy, d) / max(dot(d, d), 1e-9));
  } else if (kind == 3) {
    // The widest circle between the two that goes through the point.
    vec2 cd = vec2(g0.w, g1.x) - g0.xy, q = p - g0.xy;
    float rd = g1.y - g0.z;
    float A = dot(cd, cd) - rd * rd, B = dot(q, cd) + g0.z * rd, C = dot(q, q) - g0.z * g0.z;
    float t;
    if (abs(A) < 1e-6) t = C / (2.0 * B);
    else {
      float D = B * B - A * C;
      if (D < 0.0) { o = vec4(0.0); return; }
      float r = sqrt(D);
      float hi = max((B + r) / A, (B - r) / A), lo = min((B + r) / A, (B - r) / A);
      t = g0.z + hi * rd >= 0.0 ? hi : lo;
    }
    if (g0.z + t * rd < 0.0) { o = vec4(0.0); return; }
    s = ramp(t);
  } else if (kind == 4) {
    vec2 n = vec2(textureSize(image, 0));
    if (!repeats && (any(lessThan(p, vec2(0.0))) || any(greaterThan(p, n)))) { o = vec4(0.0); return; }
    s = pick(repeats ? mod(p, n) : p);
  } else if (kind == 5) {
    vec2 n = vec2(textureSize(image, 0));
    s = vec4(0.0);
    float w = 0.0;
    int m = int(ceil(sigma * 3.0));
    for (int i = -m; i <= m; i++) {
      float k = exp(-float(i * i) / (2.0 * sigma * sigma));
      ivec2 q = ivec2(gl_FragCoord.xy + dir * float(i));
      if (all(greaterThanEqual(q, ivec2(0))) && all(lessThan(q, ivec2(n)))) s += texelFetch(image, q, 0) * k;
      w += k;
    }
    s /= w;
  }
  s *= c * a;
  if ((kind == 2 || kind == 3) && s.a > 0.0) {
    // A gradient's steps are broken up, as a browser does it.
    float d = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5;
    s.a = clamp(s.a + d / 255.0, 0.0, 1.0);
    s.rgb = clamp(s.rgb + d / 255.0, 0.0, s.a);
  }
  o = s;
}"#;
/// Floats a quad: corner, its two sides, the part of the picture, the colour.
const STRIDE: usize = 14;
/// A gradient's most stops.
const STOPS: usize = 24;

struct Cv {
    tex: glow::NativeTexture,
    fbo: glow::NativeFramebuffer,
    w: i32,
    h: i32,
}

#[derive(Clone, PartialEq)]
enum Source {
    Solid,
    Image { id: u32, smooth: bool },
    Gradient { inv: [f32; 6], at: Vec<f32>, stops: Vec<f32> },
    Pattern { id: u32, repeat: bool, smooth: bool, inv: [f32; 6] },
}

struct Uniforms {
    view: Option<glow::UniformLocation>,
    kind: Option<glow::UniformLocation>,
    smooth: Option<glow::UniformLocation>,
    masked: Option<glow::UniformLocation>,
    repeats: Option<glow::UniformLocation>,
    mask_at: Option<glow::UniformLocation>,
    side: Option<glow::UniformLocation>,
    inv: [Option<glow::UniformLocation>; 2],
    g: [Option<glow::UniformLocation>; 2],
    stops: Option<glow::UniformLocation>,
    stop_at: Option<glow::UniformLocation>,
    stop_col: Option<glow::UniformLocation>,
    dir: Option<glow::UniformLocation>,
    sigma: Option<glow::UniformLocation>,
}

/// Plays core/gl-canvas.ts's lists.
struct Player {
    gl: Rc<glow::Context>,
    /// What core/sky2 leaves otherwise, for it draws in the same context.
    own: (glow::NativeProgram, glow::NativeVertexArray, glow::NativeBuffer),
    u: Uniforms,
    canvases: HashMap<u32, Cv>,
    mask: glow::NativeTexture,
    /// For a canvas drawn on itself, and between a blur's two ways.
    spare: Option<Cv>,
    target: u32,
    blend: u32,
    /// Left, top, right, bottom.
    clip: [i32; 4],
    source: Source,
    quads: Vec<f32>,
    /// Bytes of texture made since the last look for lost ones.
    made: usize,
}

/// `shown`: the window will show it.
fn canvas(gl: &glow::Context, w: i32, h: i32, shown: bool) -> Cv {
    unsafe {
        let (tex, fbo) = (gl.create_texture().unwrap(), gl.create_framebuffer().unwrap());
        gl.active_texture(glow::TEXTURE0);
        gl.bind_texture(glow::TEXTURE_2D, Some(tex));
        if shown {
            crate::system::room(gl, tex, w, h);
        } else {
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, w, h, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
        }
        for (k, v) in [(glow::TEXTURE_MIN_FILTER, glow::LINEAR), (glow::TEXTURE_MAG_FILTER, glow::LINEAR), (glow::TEXTURE_WRAP_S, glow::REPEAT), (glow::TEXTURE_WRAP_T, glow::REPEAT)] {
            gl.tex_parameter_i32(glow::TEXTURE_2D, k, v as i32);
        }
        gl.bind_framebuffer(glow::FRAMEBUFFER, Some(fbo));
        gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(tex), 0);
        let c = Cv { tex, fbo, w, h };
        wipe(gl, [0, 0, w, h]);
        c
    }
}
/// Clears a part of the canvas that is bound.
fn wipe(gl: &glow::Context, [l, t, r, b]: [i32; 4]) {
    if r > l && b > t {
        unsafe {
            gl.scissor(l, t, r - l, b - t);
            gl.clear_color(0.0, 0.0, 0.0, 0.0);
            gl.clear(glow::COLOR_BUFFER_BIT);
        }
    }
}

impl Player {
    fn new(gl: Rc<glow::Context>) -> Player {
        unsafe {
            let prog = gl.create_program().unwrap();
            for (kind, src) in [(glow::VERTEX_SHADER, VERT), (glow::FRAGMENT_SHADER, FRAG)] {
                let s = gl.create_shader(kind).unwrap();
                gl.shader_source(s, src);
                gl.compile_shader(s);
                assert!(crate::map::compiled(&gl, s), "{}", gl.get_shader_info_log(s));
                gl.attach_shader(prog, s);
            }
            gl.link_program(prog);
            assert!(crate::map::linked(&gl, prog), "{}", gl.get_program_info_log(prog));
            gl.use_program(Some(prog));
            let (vao, buffer) = (gl.create_vertex_array().unwrap(), gl.create_buffer().unwrap());
            gl.bind_vertex_array(Some(vao));
            gl.bind_buffer(glow::ARRAY_BUFFER, Some(buffer));
            let mut at = 0;
            for (i, n) in [2, 4, 4, 4].into_iter().enumerate() {
                gl.enable_vertex_attrib_array(i as u32);
                gl.vertex_attrib_pointer_f32(i as u32, n, glow::FLOAT, false, STRIDE as i32 * 4, at * 4);
                gl.vertex_attrib_divisor(i as u32, 1);
                at += n;
            }
            let l = |n: &str| gl.get_uniform_location(prog, n);
            gl.uniform_1_i32(l("image").as_ref(), 0);
            gl.uniform_1_i32(l("mask").as_ref(), 1);
            let u = Uniforms {
                view: l("view"),
                kind: l("kind"),
                smooth: l("smooth_"),
                masked: l("masked"),
                repeats: l("repeats"),
                mask_at: l("maskAt"),
                side: l("side"),
                inv: [l("inv0"), l("inv1")],
                g: [l("g0"), l("g1")],
                stops: l("stops"),
                stop_at: l("stopAt"),
                stop_col: l("stopCol"),
                dir: l("dir"),
                sigma: l("sigma"),
            };
            gl.enable(glow::BLEND);
            gl.enable(glow::SCISSOR_TEST);
            gl.pixel_store_i32(glow::UNPACK_ALIGNMENT, 1);
            let mask = gl.create_texture().unwrap();
            gl.active_texture(glow::TEXTURE1);
            gl.bind_texture(glow::TEXTURE_2D, Some(mask));
            for k in [glow::TEXTURE_MIN_FILTER, glow::TEXTURE_MAG_FILTER] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, glow::NEAREST as i32);
            }
            Player { gl, own: (prog, vao, buffer), u, canvases: HashMap::new(), mask, spare: None, target: 0, blend: 0, clip: [0; 4], source: Source::Solid, quads: vec![], made: 0 }
        }
    }

    /// Its own program and state again.
    fn enter(&self) {
        let (prog, vao, buffer) = self.own;
        unsafe {
            self.gl.use_program(Some(prog));
            self.gl.bind_vertex_array(Some(vao));
            self.gl.bind_buffer(glow::ARRAY_BUFFER, Some(buffer));
            self.gl.enable(glow::BLEND);
            self.gl.enable(glow::SCISSOR_TEST);
            self.gl.active_texture(glow::TEXTURE1);
            self.gl.bind_texture(glow::TEXTURE_2D, Some(self.mask));
        }
    }

    /// The steps of a list. What does not read ends it.
    fn play(&mut self, l: &[f32]) -> Option<()> {
        self.enter();
        let mut i = 0;
        let mut take = |n: usize| {
            let s = l.get(i..i + n);
            i += n;
            s
        };
        while let Some(op) = take(1) {
            match op[0] as u32 {
                0 => {
                    let s = take(3)?;
                    self.flush();
                    self.size(s[0] as u32, s[1] as i32, s[2] as i32);
                }
                1 => {
                    let id = take(1)?[0] as u32;
                    self.flush();
                    if let Some(c) = self.canvases.remove(&id) {
                        self.free(c);
                    }
                }
                2 => {
                    let id = take(1)?[0] as u32;
                    self.flush();
                    self.target = id;
                }
                3 => {
                    let b = take(1)?[0] as u32;
                    self.flush();
                    self.blend = b;
                }
                4 => {
                    let c = take(4)?;
                    self.flush();
                    self.clip = std::array::from_fn(|k| c[k] as i32);
                }
                5 => self.from(Source::Solid),
                6 => {
                    let s = take(2)?;
                    self.from(Source::Image { id: s[0] as u32, smooth: s[1] != 0.0 });
                }
                k @ (7 | 8) => {
                    let s = take(6 + if k == 7 { 4 } else { 6 } + 1)?;
                    let n = s[s.len() - 1] as usize;
                    let (inv, at) = (s[..6].try_into().ok()?, s[6..s.len() - 1].to_vec());
                    self.from(Source::Gradient { inv, at, stops: take(n * 5)?.to_vec() });
                }
                9 => {
                    let s = take(9)?;
                    self.from(Source::Pattern { id: s[0] as u32, repeat: s[1] != 0.0, smooth: s[2] != 0.0, inv: s[3..].try_into().ok()? });
                }
                10 => {
                    let q = take(STRIDE)?;
                    self.quads.extend_from_slice(q);
                    // What clears round it, or needs two ways, goes one by one.
                    if matches!(self.blend, 3 | 6 | 7 | 8) {
                        self.flush();
                    }
                }
                k @ (11 | 12) => {
                    let s = take(if k == 11 { 11 } else { 14 })?;
                    let d = take(s[s.len() - 1] as usize)?;
                    self.flush();
                    let line = (k == 12).then(|| [s[10], s[11], s[12]]);
                    self.shape(s[..4].try_into().ok()?, s[4..10].try_into().ok()?, line, d);
                }
                13 => {
                    let r = take(4)?;
                    self.flush();
                    if self.bind() {
                        let [l, t, rr, b] = self.clip;
                        wipe(&self.gl, [l.max(r[0].round() as i32), t.max(r[1].round() as i32), rr.min((r[0] + r[2]).round() as i32), b.min((r[1] + r[3]).round() as i32)]);
                    }
                }
                14 => {
                    let s = take(3)?;
                    self.flush();
                    self.blur(s[0] as u32, s[1], s[2]);
                }
                _ => return None,
            }
        }
        self.flush();
        Some(())
    }

    fn free(&self, c: Cv) {
        unsafe {
            self.gl.delete_framebuffer(c.fbo);
            self.gl.delete_texture(c.tex);
        }
    }
    fn size(&mut self, id: u32, w: i32, h: i32) {
        if let Some(c) = self.canvases.get(&id).filter(|c| (c.w, c.h) == (w, h)) {
            unsafe { self.gl.bind_framebuffer(glow::FRAMEBUFFER, Some(c.fbo)) };
            return wipe(&self.gl, [0, 0, w, h]);
        }
        self.made += (w * h * 4) as usize;
        let c = canvas(&self.gl, w, h, false);
        if let Some(old) = self.canvases.insert(id, c) {
            self.free(old);
        }
    }
    fn from(&mut self, s: Source) {
        if s != self.source {
            self.flush();
            self.source = s;
        }
    }
    /// The canvas drawn on is bound; false: there is none.
    fn bind(&self) -> bool {
        let Some(c) = self.canvases.get(&self.target) else { return false };
        unsafe {
            self.gl.bind_framebuffer(glow::FRAMEBUFFER, Some(c.fbo));
            self.gl.viewport(0, 0, c.w, c.h);
            self.gl.uniform_2_f32(self.u.view.as_ref(), c.w as f32, c.h as f32);
        }
        true
    }

    /// The picture to draw from; the canvas drawn on gives a copy of itself.
    fn picture(&mut self, id: u32) -> Option<glow::NativeTexture> {
        let c = self.canvases.get(&id)?;
        if id != self.target {
            return Some(c.tex);
        }
        let (w, h, from) = (c.w, c.h, c.fbo);
        self.spare_of(w, h);
        let s = self.spare.as_ref()?;
        copy(&self.gl, from, s.fbo, w, h);
        Some(s.tex)
    }
    fn spare_of(&mut self, w: i32, h: i32) {
        if self.spare.as_ref().is_none_or(|s| (s.w, s.h) != (w, h)) {
            if let Some(old) = self.spare.take() {
                self.free(old);
            }
            self.spare = Some(canvas(&self.gl, w, h, false));
        }
    }

    /// Draws the quads that wait.
    fn flush(&mut self) {
        if self.quads.is_empty() {
            return;
        }
        let quads = std::mem::take(&mut self.quads);
        self.draw(&quads, 0);
        self.quads = quads;
        self.quads.clear();
    }

    fn draw(&mut self, quads: &[f32], masked: i32) {
        let source = self.source.clone();
        let tex = match source {
            Source::Image { id, .. } | Source::Pattern { id, .. } => match self.picture(id) {
                Some(t) => Some(t),
                None => return,
            },
            _ => None,
        };
        if !self.bind() {
            return;
        }
        let (gl, u) = (&self.gl, &self.u);
        unsafe {
            gl.uniform_1_i32(u.masked.as_ref(), masked);
            let turn = |inv: &[f32; 6]| {
                gl.uniform_3_f32(u.inv[0].as_ref(), inv[0], inv[2], inv[4]);
                gl.uniform_3_f32(u.inv[1].as_ref(), inv[1], inv[3], inv[5]);
            };
            if let Some(t) = tex {
                gl.active_texture(glow::TEXTURE0);
                gl.bind_texture(glow::TEXTURE_2D, Some(t));
            }
            match &source {
                Source::Solid => gl.uniform_1_i32(u.kind.as_ref(), 0),
                Source::Image { smooth, .. } => {
                    gl.uniform_1_i32(u.kind.as_ref(), 1);
                    gl.uniform_1_i32(u.smooth.as_ref(), (*smooth).into());
                }
                Source::Gradient { inv, at, stops } => {
                    gl.uniform_1_i32(u.kind.as_ref(), if at.len() == 4 { 2 } else { 3 });
                    turn(inv);
                    let a = |i: usize| at.get(i).copied().unwrap_or(0.0);
                    gl.uniform_4_f32(u.g[0].as_ref(), a(0), a(1), a(2), a(3));
                    gl.uniform_2_f32(u.g[1].as_ref(), a(4), a(5));
                    let n = (stops.len() / 5).min(STOPS);
                    let (mut places, mut colors) = ([0.0; STOPS], [0.0; STOPS * 4]);
                    for (i, s) in stops.chunks_exact(5).take(n).enumerate() {
                        places[i] = s[0];
                        colors[i * 4..i * 4 + 4].copy_from_slice(&s[1..]);
                    }
                    gl.uniform_1_i32(u.stops.as_ref(), n as i32);
                    gl.uniform_1_f32_slice(u.stop_at.as_ref(), &places);
                    gl.uniform_4_f32_slice(u.stop_col.as_ref(), &colors);
                }
                Source::Pattern { repeat, smooth, inv, .. } => {
                    gl.uniform_1_i32(u.kind.as_ref(), 4);
                    gl.uniform_1_i32(u.repeats.as_ref(), (*repeat).into());
                    gl.uniform_1_i32(u.smooth.as_ref(), (*smooth).into());
                    turn(inv);
                }
            }
        }
        self.put(quads);
    }

    /// The quads onto the canvas that is bound, mixed as the web's `globalCompositeOperation` says.
    fn put(&self, quads: &[f32]) {
        let gl = &self.gl;
        let [l, t, r, b] = self.clip;
        if r <= l || b <= t {
            return;
        }
        unsafe {
            gl.scissor(l, t, r - l, b - t);
            let bytes = std::slice::from_raw_parts(quads.as_ptr().cast::<u8>(), quads.len() * 4);
            gl.buffer_data_u8_slice(glow::ARRAY_BUFFER, bytes, glow::STREAM_DRAW);
            let go = || gl.draw_arrays_instanced(glow::TRIANGLE_STRIP, 0, 4, (quads.len() / STRIDE) as i32);
            use glow::{DST_ALPHA, DST_COLOR, ONE, ONE_MINUS_DST_ALPHA, ONE_MINUS_SRC_ALPHA, SRC_ALPHA, ZERO};
            let (from, to) = match self.blend {
                1 => (ONE, ONE),
                2 => (ZERO, ONE_MINUS_SRC_ALPHA),
                3 => (ZERO, SRC_ALPHA),
                4 => (ONE_MINUS_DST_ALPHA, ONE),
                5 => (DST_ALPHA, ONE_MINUS_SRC_ALPHA),
                6 => (DST_ALPHA, ZERO),
                7 => (ONE, ZERO),
                8 => {
                    // s·d + d·(1 - sa), then s·(1 - da) with the alpha.
                    gl.blend_func_separate(DST_COLOR, ONE_MINUS_SRC_ALPHA, ZERO, ONE);
                    go();
                    gl.blend_func_separate(ONE_MINUS_DST_ALPHA, ONE, ONE, ONE_MINUS_SRC_ALPHA);
                    go();
                    return;
                }
                _ => (ONE, ONE_MINUS_SRC_ALPHA),
            };
            gl.blend_func(from, to);
            go();
        }
        // These three leave nothing outside what is drawn (upright boxes only, one at a time).
        if matches!(self.blend, 3 | 6 | 7) {
            let (xs, ys) = ([quads[0], quads[0] + quads[2] + quads[4]], [quads[1], quads[1] + quads[3] + quads[5]]);
            let (x0, x1) = (xs[0].min(xs[1]).floor() as i32, xs[0].max(xs[1]).ceil() as i32);
            let (y0, y1) = (ys[0].min(ys[1]).floor() as i32, ys[0].max(ys[1]).ceil() as i32);
            for part in [[l, t, r, y0.min(b)], [l, y1.max(t), r, b], [l, y0.max(t), x0.min(r), y1.min(b)], [x1.max(l), y0.max(t), r, y1.min(b)]] {
                wipe(gl, part);
            }
        }
    }

    /// A path filled, or drawn with a line (width, cap, join): its cover is made here, the colour by the card.
    fn shape(&mut self, col: [f32; 4], m: [f32; 6], line: Option<[f32; 3]>, d: &[f32]) -> Option<()> {
        let mut p = sk::PathBuilder::new();
        let mut i = 0;
        while i < d.len() {
            let n = [2, 2, 6, 0].get(d[i] as usize)?;
            let a = d.get(i + 1..i + 1 + n)?;
            match d[i] as u32 {
                0 => p.move_to(a[0], a[1]),
                1 => p.line_to(a[0], a[1]),
                2 => p.cubic_to(a[0], a[1], a[2], a[3], a[4], a[5]),
                _ => p.close(),
            }
            i += 1 + n;
        }
        let mut path = p.finish()?;
        let ts = sk::Transform::from_row(m[0], m[1], m[2], m[3], m[4], m[5]);
        if let Some([width, cap, join]) = line {
            let line_cap = [sk::LineCap::Butt, sk::LineCap::Round, sk::LineCap::Square][(cap as usize).min(2)];
            let line_join = [sk::LineJoin::Miter, sk::LineJoin::Round, sk::LineJoin::Bevel][(join as usize).min(2)];
            let scale = (m[0] * m[3] - m[1] * m[2]).abs().sqrt().max(0.01);
            path = path.stroke(&sk::Stroke { width, miter_limit: 10.0, line_cap, line_join, dash: None }, scale)?;
        }
        let path = path.transform(ts)?;
        let (b, c) = (path.bounds(), self.clip);
        let (x0, y0) = ((b.left().floor() as i32).max(c[0]), (b.top().floor() as i32).max(c[1]));
        let (x1, y1) = ((b.right().ceil() as i32).min(c[2]), (b.bottom().ceil() as i32).min(c[3]));
        if x1 <= x0 || y1 <= y0 {
            return None;
        }
        // The sun's rays are some ten triangles over all of the window, new at each picture: as
        // covers they were 200 MB a second to the card, and a GB of its memory.
        let sides = line.is_none().then(|| triangle(m, d)).flatten();
        let how = if sides.is_some() { 2 } else { 1 };
        if let Some(sides) = sides {
            unsafe { self.gl.uniform_3_f32_slice(self.u.side.as_ref(), &sides) };
        } else {
            let mut cover = sk::Mask::new((x1 - x0) as u32, (y1 - y0) as u32)?;
            cover.fill_path(&path, sk::FillRule::Winding, true, sk::Transform::from_translate(-x0 as f32, -y0 as f32));
            unsafe {
                self.gl.active_texture(glow::TEXTURE1);
                self.gl.bind_texture(glow::TEXTURE_2D, Some(self.mask));
                self.gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::R8 as i32, x1 - x0, y1 - y0, 0, glow::RED, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(Some(cover.data())));
                self.gl.uniform_2_i32(self.u.mask_at.as_ref(), x0, y0);
            }
        }
        let (x, y, w, h) = (x0 as f32, y0 as f32, (x1 - x0) as f32, (y1 - y0) as f32);
        self.draw(&[x, y, w, 0.0, 0.0, h, 0.0, 0.0, 0.0, 0.0, col[0], col[1], col[2], col[3]], how);
        Some(())
    }

    /// Another canvas, blurred, onto this one from its corner.
    fn blur(&mut self, id: u32, sigma: f32, alpha: f32) {
        let Some((tex, w, h)) = self.canvases.get(&id).filter(|_| id != self.target).map(|c| (c.tex, c.w, c.h)) else { return };
        self.spare_of(w, h);
        let Some((half, fbo)) = self.spare.as_ref().map(|s| (s.tex, s.fbo)) else { return };
        let quad = |a: f32| [0.0, 0.0, w as f32, 0.0, 0.0, h as f32, 0.0, 0.0, 0.0, 0.0, a, a, a, a];
        let (gl, u) = (&self.gl, &self.u);
        unsafe {
            gl.uniform_1_i32(u.kind.as_ref(), 5);
            gl.uniform_1_i32(u.masked.as_ref(), 0);
            gl.uniform_1_f32(u.sigma.as_ref(), sigma);
            gl.active_texture(glow::TEXTURE0);
            gl.bind_texture(glow::TEXTURE_2D, Some(tex));
            gl.uniform_2_f32(u.dir.as_ref(), 1.0, 0.0);
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(fbo));
            gl.viewport(0, 0, w, h);
            gl.uniform_2_f32(u.view.as_ref(), w as f32, h as f32);
        }
        let (blend, clip) = (std::mem::replace(&mut self.blend, 7), std::mem::replace(&mut self.clip, [0, 0, w, h]));
        self.put(&quad(1.0));
        (self.blend, self.clip) = (blend, clip);
        if self.bind() {
            unsafe {
                self.gl.bind_texture(glow::TEXTURE_2D, Some(half));
                self.gl.uniform_2_f32(self.u.dir.as_ref(), 0.0, 1.0);
            }
            self.put(&quad(alpha));
        }
    }

    fn pixels(&self, id: u32, [x, y, w, h]: [i32; 4], px: &[u8], premultiplied: bool) {
        let Some(c) = self.canvases.get(&id) else { return };
        // A browser's are not premultiplied.
        let made: Vec<u8> = if premultiplied { vec![] } else { px.chunks_exact(4).flat_map(|p| [0, 1, 2].map(|i| ((p[i] as u32 * p[3] as u32 + 127) / 255) as u8).into_iter().chain([p[3]])).collect() };
        let px = if premultiplied { px } else { &made };
        if px.len() != (w * h * 4) as usize || x < 0 || y < 0 || x + w > c.w || y + h > c.h {
            return;
        }
        unsafe {
            self.gl.active_texture(glow::TEXTURE0);
            self.gl.bind_texture(glow::TEXTURE_2D, Some(c.tex));
            self.gl.tex_sub_image_2d(glow::TEXTURE_2D, 0, x, y, w, h, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(Some(px)));
        }
    }
}

fn copy(gl: &glow::Context, from: glow::NativeFramebuffer, to: glow::NativeFramebuffer, w: i32, h: i32) {
    unsafe {
        gl.bind_framebuffer(glow::READ_FRAMEBUFFER, Some(from));
        gl.bind_framebuffer(glow::DRAW_FRAMEBUFFER, Some(to));
        gl.scissor(0, 0, w, h);
        gl.blit_framebuffer(0, 0, w, h, 0, 0, w, h, glow::COLOR_BUFFER_BIT, glow::NEAREST);
    }
}

/// The sides of a path that is one triangle, as the shader has them: a line's
/// normal (inwards, of length 1) and its distance from the corner of the canvas.
fn triangle(m: [f32; 6], d: &[f32]) -> Option<[f32; 9]> {
    let &[0.0, ax, ay, 1.0, bx, by, 1.0, cx, cy, 3.0] = d else { return None };
    let p = [(ax, ay), (bx, by), (cx, cy)].map(|(x, y)| (m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]));
    let area = (p[1].0 - p[0].0) * (p[2].1 - p[0].1) - (p[1].1 - p[0].1) * (p[2].0 - p[0].0);
    let mut out = [0.0; 9];
    for i in 0..3 {
        let (a, b) = (p[i], p[(i + 1) % 3]);
        let (x, y) = (a.1 - b.1, b.0 - a.0);
        let long = (x * x + y * y).sqrt() * area.signum();
        if long.abs() < 1e-3 || area.abs() < 1e-3 {
            return None;
        }
        let (x, y) = (x / long, y / long);
        out[i * 3..i * 3 + 3].copy_from_slice(&[x, y, -(x * a.0 + y * a.1)]);
    }
    Some(out)
}

struct Host {
    player: Player,
    /// For the window, the balloons' sheet last: two may be with it, one is drawn in.
    slots: [[Option<Cv>; 3]; 3],
    /// The slot core/sky2 draws in now, and the one that went to the window last.
    begun: Option<usize>,
    given: usize,
    shared: Shared<Layers>,
    /// Paints SVG for the balloons, on a thread that begins with the first.
    artist: Option<Sender<(u32, String, f32)>>,
    /// This thread's own ear.
    ear: Sender<SkyIn>,
    ready: Box<dyn Fn()>,
}
thread_local!(static HOST: RefCell<Option<Host>> = const { RefCell::new(None) });
fn host<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with_borrow_mut(|h| f(h.as_mut().expect("the weather's thread")))
}

fn play(_: &mut Scope, a: Args, _: Ret) {
    let b = bytes(&a, 0);
    let l: Vec<f32> = b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
    if host(|h| h.player.play(&l)).is_none() {
        crate::log::say("weather: steps that do not read");
    }
}
/// `skyPixels(canvas, x, y, w, h, rows, premultiplied)`
fn pixels(scope: &mut Scope, a: Args, _: Ret) {
    let n = |i| a.get(i).int32_value(scope).unwrap_or(0);
    let (id, at) = (n(0) as u32, [n(1), n(2), n(3), n(4)]);
    host(|h| h.player.pixels(id, at, &bytes(&a, 5), a.get(6).is_true()));
}
/// `skyArt(id, svg, scale)`: `skyDrawn` gets the picture.
fn art(scope: &mut Scope, a: Args, _: Ret) {
    let (id, text) = (a.get(0).uint32_value(scope).unwrap_or(0), s(scope, &a, 1));
    let scale = a.get(2).number_value(scope).unwrap_or(1.0) as f32;
    host(|h| {
        let ear = h.ear.clone();
        let artist = h.artist.get_or_insert_with(|| {
            let (tx, rx) = channel::<(u32, String, f32)>();
            let work = move || {
                for (id, text, scale) in rx {
                    let (at, px) = crate::paint::cutout(&text, scale).unwrap_or_default();
                    if ear.send(SkyIn::Art { id, head: [at[0], at[1], at[2], at[3], scale], px }).is_err() {
                        return;
                    }
                }
            };
            std::thread::Builder::new().name("balloons".into()).stack_size(8 << 20).spawn(work).expect("the balloons' painter");
            tx
        });
        let _ = artist.send((id, text, scale));
    });
}
impl Host {
    /// A slot the window has not.
    fn free_slot(&self) -> usize {
        let taken = self.shared.lock().unwrap().taken();
        (0..3).find(|n| !taken.iter().flatten().any(|l| l.slot == Some(*n))).expect("one of three is free")
    }
    /// One of a slot's canvases at a size.
    fn sized(&mut self, n: usize, i: usize, w: i32, h: i32) -> &Cv {
        if self.slots[n][i].as_ref().is_none_or(|s| (s.w, s.h) != (w, h)) {
            if let Some(old) = self.slots[n][i].replace(canvas(&self.player.gl, w, h, true)) {
                self.player.free(old);
            }
        }
        self.slots[n][i].as_ref().expect("just made")
    }
}
/// `skyBegin(w, h, front w, front h)`: core/sky2 draws right into the next picture; gives the two framebuffers, the back's first.
fn begin(scope: &mut Scope, a: Args, mut r: Ret) {
    let v = [0, 1, 2, 3].map(|i| a.get(i).int32_value(scope).unwrap_or(1).max(1));
    let ids = host(|h| {
        let n = h.free_slot();
        h.begun = Some(n);
        [h.sized(n, 0, v[0], v[1]).fbo.0.get(), h.sized(n, 1, v[2], v[3]).fbo.0.get()]
    });
    let ids = ids.map(|n| v8::Number::new(scope, n.into()).into());
    r.set(v8::Array::new_with_elements(scope, &ids).into());
}
/// `skyPresent(back, front, page, sheet, used, places)`: copied, for the engine draws on in its canvases. Back or front -1: what `skyBegin`
/// gave, or without one the last picture's again. Done by the card too before the window hears of it.
fn present(scope: &mut Scope, a: Args, _: Ret) {
    let page = a.get(2).is_true();
    let [back, front, sheet, used] = [0, 1, 3, 4].map(|i| a.get(i).int32_value(scope).unwrap_or(0));
    let places: Vec<f32> = bytes(&a, 5).chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect();
    host(|h| {
        let begun = h.begun.take();
        let n = begun.unwrap_or_else(|| h.free_slot());
        let mut out = [None; 3];
        let mut size = (1.0, 1.0);
        for (i, id) in [back, front, sheet].into_iter().enumerate() {
            if id == -1 && begun.is_some() {
                out[i] = h.slots[n][i].as_ref().map(|c| c.tex);
                continue;
            }
            let from = if id == -1 { h.slots[h.given][i].as_ref() } else { h.player.canvases.get(&(id as u32)) };
            let Some((fbo, w, hh)) = from.map(|c| (c.fbo, c.w, c.h)) else {
                // (The sheet's picture is kept for the next balloon only while one flies.)
                if let Some(old) = h.slots[n][i].take_if(|_| i == 2) {
                    h.player.free(old);
                }
                continue;
            };
            let to = h.sized(n, i, w, hh);
            let (to_fbo, tex) = (to.fbo, to.tex);
            unsafe { h.player.gl.enable(glow::SCISSOR_TEST) };
            copy(&h.player.gl, fbo, to_fbo, if i == 2 { w.min(used) } else { w }, hh);
            out[i] = Some(tex);
            size = (w as f32, hh as f32);
        }
        h.given = n;
        let gl = &h.player.gl;
        let mut balloons = [Balloon::default(); BALLOONS];
        for (b, p) in balloons.iter_mut().zip(places.chunks_exact(10)) {
            let from = [p[0] / size.0, p[1] / size.1, p[2] / size.0, p[3] / size.1];
            *b = Balloon { from, to: [p[4], p[5], p[6], p[7]], alpha: p[8], front: p[9] != 0.0 };
        }
        crate::trace::call("present", || unsafe { gl.finish() });
        h.shared.lock().unwrap().give(Layers { back: out[0], front: out[1], page, sheet: out[2], balloons, slot: Some(n) });
        (h.ready)();
        BUILT.with_borrow_mut(|b| b.iter_mut().for_each(|b| b.drawn(gl)));
    });
}

/// `textReach()`: how far the text reaches on each row (y, x, …), null when that is as it was last asked.
fn text_reach(scope: &mut Scope, _: Args, mut r: Ret) {
    thread_local!(static SEEN: std::cell::Cell<u32> = const { std::cell::Cell::new(0) });
    let at = REACH.lock().unwrap();
    if SEEN.replace(at.0) == at.0 {
        return r.set_null();
    }
    let v: Vec<v8::Local<v8::Value>> = at.1.iter().map(|n| v8::Number::new(scope, (*n).into()).into()).collect();
    r.set(v8::Array::new_with_elements(scope, &v).into());
}
/// `skyAgain()`: the window shows its picture once more when it has shown this one (core/sky2/pace.ts).
pub static AGAIN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
fn again(_: &mut Scope, _: Args, _: Ret) {
    AGAIN.store(true, std::sync::atomic::Ordering::Relaxed);
}
/// `onMains()`: the computer is on mains, or has no battery.
pub fn on_mains(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_bool(crate::system::on_mains());
}

/// The weather's programs, built once and kept from one start to the next (core/sky2/gl.ts `build`), as the map's are (`map::Kept`): some seconds of building with ANGLE,
/// partly waited for. What is spoilt, another version's, another card's or not taken by the driver is built as if it were not there. And a start that finds that the
/// last one ended while it drew its first pictures with kept ones (a driver that took one and fell of it) throws them away and builds all; the second time that
/// happens nothing is kept any more, until there is a new version or driver.
struct Built {
    kept: crate::map::Kept,
    /// Those to be kept: written when they have been drawn with, for the driver makes its last part of a program then. (One that is deleted before that leaves the line: its number may be another's by then.)
    line: std::collections::VecDeque<(glow::NativeProgram, String, Instant)>,
    /// The disk has a thread of its own.
    to: Option<Sender<(String, glow::ProgramBinary)>>,
    /// How many came from there, how many were built, and how long that took, ms; until it is said.
    count: Option<(u32, u32, f64)>,
}
const TRYING: &str = "trying ";
const ONCE: &str = "fell once ";
const TWICE: &str = "trying again ";
const OFF: &str = "off ";
/// So long after a kept one was taken all is well, when there have been pictures; and so long after one was built it is kept.
const WELL: Duration = Duration::from_secs(2);
/// By what a start finds in the file: what it is to say now, and while one is tried; '' for the last: none is kept.
fn first_word(left: Option<&str>, by: &str) -> (String, String) {
    let was = |what: &str| left.and_then(|l| l.strip_prefix(what)) == Some(by);
    if was(TWICE) || was(OFF) {
        (format!("{OFF}{by}"), String::new())
    } else if was(TRYING) || was(ONCE) {
        (format!("{ONCE}{by}"), format!("{TWICE}{by}"))
    } else {
        (String::new(), format!("{TRYING}{by}"))
    }
}
/// Says in `sky-kept` that kept programs are tried, before one is given to the driver, on whichever thread (`map::Kept::read`), until there have been pictures with all of them.
pub struct Guard {
    /// '' as a rule (`first_word`).
    file: crate::running::Running,
    /// What it says while one is tried.
    tries: String,
    /// How many the driver is at just now.
    at_it: u32,
    /// When it was done with the last of them, while it is not known whether all is well.
    tried: Option<Instant>,
}
impl Guard {
    /// False: what cannot be told afterwards is not tried.
    pub fn begins(&mut self) -> bool {
        if self.at_it == 0 && self.tried.is_none() && !self.file.set(&self.tries) {
            return false;
        }
        self.at_it += 1;
        true
    }
    pub fn ends(&mut self) {
        self.at_it -= 1;
        self.tried = Some(Instant::now());
    }
    /// There is a picture `now`. True: nothing is tried.
    fn drawn(&mut self, now: Instant) -> bool {
        if self.at_it == 0 && self.tried.is_some_and(|t| now.saturating_duration_since(t) > WELL) {
            self.over();
        }
        self.at_it == 0 && self.tried.is_none()
    }
    /// All is well with them, or the app ends as it should.
    fn over(&mut self) {
        if self.at_it > 0 || self.tried.is_some() {
            self.tried = None;
            self.file.set("");
        }
    }
}
thread_local!(static BUILT: RefCell<Option<Built>> = const { RefCell::new(None) });
impl Built {
    /// None: the driver keeps them itself, or cannot.
    fn of(gl: &glow::Context, dir: &std::path::Path) -> Option<Built> {
        // SAFETY: the context is this thread's.
        let mut kept = unsafe { crate::map::Kept::of(gl, gl.get_parameter_string(glow::RENDERER).contains("ANGLE"), Some(dir.into()), None) };
        kept.dir.as_ref()?;
        let beside = dir.parent()?;
        crate::folder::make(beside).ok()?;
        let (file, left) = crate::running::Running::named(beside, "sky-kept");
        let by = format!("{} {}", env!("CARGO_PKG_VERSION"), kept.by);
        let (says, tries) = first_word(left.as_deref(), &by);
        file.set(&says);
        if tries.is_empty() || left.as_deref().is_some_and(|l| l.starts_with(TRYING)) {
            crate::log::note("the weather's programs are built anew: the app ended while it began to draw with kept ones");
            _ = std::fs::remove_dir_all(dir);
        }
        if tries.is_empty() {
            return None;
        }
        kept.guard = Some(Arc::new(Mutex::new(Guard { file, tries, at_it: 0, tried: None })));
        Some(Built { kept, line: Default::default(), to: None, count: Some((0, 0, 0.0)) })
    }
    /// After each picture.
    fn drawn(&mut self, gl: &glow::Context) {
        let well = self.kept.guard.as_ref().is_none_or(|g| g.lock().unwrap().drawn(Instant::now()));
        // (One a picture: to read it back takes the driver a moment.)
        if self.line.front().is_some_and(|l| l.2.elapsed() > WELL) {
            let (p, name, _) = self.line.pop_front().expect("it is there");
            // SAFETY: the context is this thread's.
            if let Some(b) = unsafe { gl.get_program_binary(p) }.filter(|b| !b.buffer.is_empty()) {
                let to = self.to.get_or_insert_with(|| {
                    let (tx, rx) = channel::<(String, glow::ProgramBinary)>();
                    let kept = crate::map::Kept { dir: self.kept.dir.clone(), by: String::new(), guard: None };
                    _ = std::thread::Builder::new().name("sky-programs".into()).spawn(move || rx.iter().for_each(|(name, b)| kept.write(&name, &b)));
                    tx
                });
                _ = to.send((name, b));
            }
        }
        if self.line.is_empty() && well && let Some((from, new, ms)) = self.count.take_if(|c| c.0 + c.1 > 0) {
            crate::log::note(&format!("the weather's programs: {from} kept from before, {new} built in {:.1} s", ms / 1000.0));
        }
    }
}
/// This program is deleted now. (On the map's thread there is no line.)
pub fn program_gone(p: glow::NativeProgram) {
    BUILT.with_borrow_mut(|b| {
        if let Some(b) = b {
            b.line.retain(|l| l.0 != p);
        }
    });
}
fn program(a: &Args) -> glow::NativeProgram {
    let id = v8::Local::<v8::Number>::try_from(a.get(0)).map_or(0, |n| n.value() as u32);
    glow::NativeProgram(std::num::NonZeroU32::new(id).expect("a program"))
}
/// `skyKept(program, vertex shader, fragment shader)`: it has what was kept, and is linked.
fn sky_kept(scope: &mut Scope, a: Args, mut r: Ret) {
    let (p, vs, fs) = (program(&a), s(scope, &a, 1), s(scope, &a, 2));
    let gl = host(|h| h.player.gl.clone());
    r.set_bool(BUILT.with_borrow_mut(|b| {
        let Some(b) = b else { return false };
        let Some(was) = b.kept.read(&b.kept.name(&vs, &fs)) else { return false };
        // SAFETY: the context is this thread's.
        let took = unsafe {
            gl.program_binary(p, &was);
            let took = crate::map::linked(&gl, p);
            while gl.get_error() != glow::NO_ERROR {}
            took
        };
        b.kept.tried();
        if took && let Some(c) = &mut b.count {
            c.0 += 1;
        }
        took
    }));
}
fn sky_to_keep(_: &mut Scope, a: Args, _: Ret) {
    // SAFETY: as above.
    host(|h| unsafe { h.player.gl.program_binary_retrievable_hint(program(&a), true) });
}
/// `skyKeep(program, vertex shader, fragment shader, how long it took, ms)`
fn sky_keep(scope: &mut Scope, a: Args, _: Ret) {
    let (p, vs, fs, ms) = (program(&a), s(scope, &a, 1), s(scope, &a, 2), a.get(3).number_value(scope).unwrap_or(0.0));
    BUILT.with_borrow_mut(|b| {
        let Some(b) = b else { return };
        let name = b.kept.name(&vs, &fs);
        b.line.push_back((p, name, Instant::now()));
        if let Some(c) = &mut b.count {
            (c.1, c.2) = (c.1 + 1, c.2 + ms);
        }
    });
}

/// Runs the weather on this thread until told to stop. `gl` makes the context
/// current here, `build_gl` another that shares with it; where the driver does not keep the built programs itself they lie in `programs`; `ready` says that there is a new picture.
#[allow(clippy::too_many_arguments)]
pub fn run(ear: Sender<SkyIn>, rx: Receiver<SkyIn>, shared: Shared<Layers>, speed: f64, programs: &std::path::Path, gl: impl FnOnce() -> glow::Context, build_gl: impl FnOnce() -> glow::Context + Send + 'static, ready: impl Fn() + 'static) {
    // Nothing is started for a weather that is never on.
    let mut focused = true;
    let first = loop {
        match rx.recv() {
            Ok(SkyIn::Say(b)) => break b,
            Ok(SkyIn::Shown(_) | SkyIn::ShownAgain(_)) => {}
            Ok(SkyIn::Focus(on)) => focused = on,
            _ => return,
        }
    };
    let gl = Rc::new(gl());
    BUILT.set(Built::of(&gl, programs));
    // (Those built beside this thread, core/sky2/gl.ts `build`, lie with the others and stand under the same guard.)
    crate::map::builds_aside(build_gl, BUILT.with_borrow(|b| b.as_ref().map(|b| (programs.into(), b.kept.guard.clone()))));
    HOST.set(Some(Host { player: Player::new(gl.clone()), slots: Default::default(), begun: None, given: 0, shared, artist: None, ear, ready: Box::new(ready) }));
    boot();
    set_speed(speed);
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
    give!("skyPlay" play "skyPixels" pixels "skyBegin" begin "skyPresent" present "skyAgain" again "onMains" on_mains "textReach" text_reach "glBuild" gl_build "glBuilt" gl_built "glDrop" gl_drop "skyArt" art "measure" text_width);
    if BUILT.with_borrow(|b| b.is_some()) {
        give!("skyKept" sky_kept "skyToKeep" sky_to_keep "skyKeep" sky_keep);
    }
    let funcs = v8::Object::new(scope);
    crate::map::gl_functions(scope, funcs, gl);
    let k = v8::String::new(scope, "gl").unwrap();
    obj.set(scope, k.into(), funcs.into());
    let k = v8::String::new(scope, "host").unwrap();
    context.global(scope).set(scope, k.into(), obj.into());
    load(scope, SKY_JS);
    let message = function(scope, "skyMessage");
    let shown = function(scope, "skyShown");
    let focus = function(scope, "skyFocus");
    let drawn = function(scope, "skyDrawn");
    let tick = function(scope, "coreTick");
    let next = function(scope, "coreNext");

    call(scope, &focus, &[Arg::Num(focused.into())]);
    call(scope, &message, &[Arg::Buffer(first)]);
    let mut heap = crate::trace::Heap::default();
    let mut seen: Option<Instant> = None;
    loop {
        heap.look(scope, "skyHeap", "skyOutside");
        crate::trace::took("sky", || call(scope, &tick, &[]));
        // Canvases that nothing holds any more (a new size of the window) are found by a search of V8's, whose small heap alone gives it no reason.
        if host(|h| h.player.made) > 64 << 20 {
            host(|h| h.player.made = 0);
            scope.low_memory_notification();
        }
        while v8::Platform::pump_message_loop(&v8::V8::get_current_platform(), scope, false) {}
        let wait = call(scope, &next, &[]);
        let got = if wait < 0.0 { rx.recv().map_err(|_| RecvTimeoutError::Disconnected) } else {
            let long = real(wait).min(Duration::from_secs(3600));
            crate::system::wake_in(long);
            rx.recv_timeout(long)
        };
        match got {
            Ok(SkyIn::Say(b)) => _ = call(scope, &message, &[Arg::Buffer(b)]),
            Ok(SkyIn::Shown(at)) => {
                if let (Some(at), Some(last)) = (at, seen) {
                    crate::trace::lasted("skyGap", at - last); // (How evenly they come.)
                }
                seen = at;
                let ago = at.map_or(-1.0, |at| at.elapsed().as_secs_f64() * 1000.0 * speed);
                let hz = crate::map::SCREEN.load(std::sync::atomic::Ordering::Relaxed) as f64 / 1000.0;
                _ = call(scope, &shown, &[Arg::Num(ago), Arg::Num(hz)]);
            }
            Ok(SkyIn::ShownAgain(at)) => _ = call(scope, &shown, &[Arg::Num(at.elapsed().as_secs_f64() * 1000.0 * speed), Arg::Num(0.0), Arg::Num(1.0)]),
            Ok(SkyIn::Focus(on)) => _ = call(scope, &focus, &[Arg::Num(on.into())]),
            Ok(SkyIn::Art { id, head, px }) => {
                let b = head.iter().flat_map(|v| v.to_le_bytes()).chain(px).collect();
                call(scope, &drawn, &[Arg::Num(id.into()), Arg::Buffer(b)]);
            }
            Err(RecvTimeoutError::Timeout) => {}
            Ok(SkyIn::Stop) | Err(RecvTimeoutError::Disconnected) => {
                BUILT.with_borrow(|b| b.as_ref().and_then(|b| b.kept.guard.as_ref()).map(|g| g.lock().unwrap().over()));
                return;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_driver_that_falls_of_kept_programs_is_asked_twice_and_no_more() {
        let (by, new) = ("0.5.0 card 1", "0.5.0 card 2");
        let (says, tries) = first_word(None, by);
        assert_eq!((says.as_str(), first_word(Some(""), by).1 == tries), ("", true));
        // It fell: once more, with new ones; that start and those after it, until a kept one is tried.
        let (says, again) = first_word(Some(&tries), by);
        assert_eq!(first_word(Some(&says), by), (says.clone(), again.clone()));
        // And again: none is kept, for good.
        let (off, none) = first_word(Some(&again), by);
        assert_eq!((none.as_str(), first_word(Some(&off), by)), ("", (off.clone(), String::new())));
        // Another version, card or driver begins anew.
        assert_eq!(first_word(Some(&off), new), first_word(None, new));
        assert_eq!(first_word(Some(&tries), new), first_word(None, new));
    }

    #[test]
    fn a_kept_program_is_tried_under_the_guard_on_every_thread() {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-sky-kept", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let says = || crate::running::Running::named(&d, "sky-kept").1;
        let guard = Arc::new(Mutex::new(Guard { file: crate::running::Running::named(&d, "sky-kept").0, tries: "trying x".into(), at_it: 0, tried: None }));
        let kept = || crate::map::Kept { dir: Some(d.join("programs")), by: "card".into(), guard: Some(guard.clone()) };
        let (here, beside) = (kept(), kept());
        // What is not there is not tried.
        assert!(here.read(&here.name("v", "f")).is_none() && says().is_none());
        here.write(&here.name("v", "f"), &glow::ProgramBinary { format: 7, buffer: vec![1, 2] });
        let later = Instant::now() + 9 * WELL;
        // One is taken beside, and the driver is long at it: pictures without it say nothing of it.
        std::thread::scope(|s| s.spawn(|| assert_eq!(beside.read(&beside.name("v", "f")).unwrap().buffer, [1, 2])).join().unwrap());
        assert!(!guard.lock().unwrap().drawn(later) && says().as_deref() == Some("trying x"));
        // Another here is done first.
        assert!(here.read(&here.name("v", "f")).is_some());
        here.tried();
        assert!(!guard.lock().unwrap().drawn(later) && says().is_some());
        beside.tried();
        assert!(!guard.lock().unwrap().drawn(Instant::now()) && says().is_some());
        assert!(guard.lock().unwrap().drawn(Instant::now() + 9 * WELL) && says().is_none());
        std::fs::remove_dir_all(&d).unwrap();
        // No file to say it in: none is taken.
        guard.lock().unwrap().file = crate::running::Running::named(&d, "sky-kept").0;
        std::fs::create_dir_all(&d).unwrap();
        here.write(&here.name("v", "f"), &glow::ProgramBinary { format: 7, buffer: vec![1, 2] });
        assert!(here.read(&here.name("v", "f")).is_none());
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_triangle_has_its_inside_on_the_right_side_of_each_side() {
        let far = |s: &[f32; 9], x: f32, y: f32| (0..3).map(|i| s[i * 3] * x + s[i * 3 + 1] * y + s[i * 3 + 2]).fold(f32::MAX, f32::min);
        // Moved by 10, 0; both ways round.
        let m = [1.0, 0.0, 0.0, 1.0, 10.0, 0.0];
        for d in [[0.0, 0.0, 0.0, 1.0, 8.0, 0.0, 1.0, 0.0, 6.0, 3.0], [0.0, 0.0, 0.0, 1.0, 0.0, 6.0, 1.0, 8.0, 0.0, 3.0]] {
            let s = triangle(m, &d).unwrap();
            assert!((far(&s, 12.0, 2.0) - 2.0).abs() < 1e-4);
            assert!(far(&s, 9.0, 2.0) < 0.0 && far(&s, 18.0, 6.0) < 0.0);
        }
        assert!(triangle(m, &[0.0, 0.0, 0.0, 1.0, 8.0, 0.0, 1.0, 4.0, 0.0, 3.0]).is_none());
        assert!(triangle(m, &[0.0, 0.0, 0.0, 1.0, 8.0, 0.0, 3.0]).is_none());
    }
}
