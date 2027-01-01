//! Drawing in OpenGL ES 3: filled boxes and glyphs from one atlas, and sheets,
//! in one or two draw calls per frame (each costs the text some 2 us). Knows of no window system: it is given a `glow` context.

use crate::font::{self, Font};
use crate::glass::{self, Glass};
use crate::look;
use crate::map::Picture;
use crate::model::*;
use crate::paint::{Place, Sheet};
use crate::sky::Layers;
use glow::HasContext;
use std::collections::HashMap;
use std::sync::mpsc::{Sender, channel};
use std::sync::{Arc, Mutex, OnceLock};
use swash::{
    FontRef,
    scale::{Render, ScaleContext, Source},
    zeno::{Cap, Format, Join, Mask, Placement, Stroke, Transform},
};

const ATLAS: i32 = 2048;
/// Floats an instance: box, atlas box, colour.
const STRIDE: usize = 12;
/// Sheets a draw call: GLES 3 promises 16 textures, two are the atlas and the map.
const SHEETS: usize = 14;

const VERT: &str = r#"#version 300 es
layout(location=0) in vec4 box;
layout(location=1) in vec4 tex;
layout(location=2) in vec4 col;
uniform vec2 view;
out vec2 uv;
flat out vec4 c;
void main() {
  vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 p = (box.xy + k * box.zw) / view * 2.0 - 1.0;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
  uv = tex.xy + k * tex.zw;
  c = col;
}"#;
const FRAG: &str = r#"#version 300 es
precision mediump float;
uniform sampler2D atlas;
uniform sampler2D map;
uniform sampler2D sheet[14];
in highp vec2 uv;
flat in vec4 c;
out vec4 o;
void main() {
  if (c.a < -1.0) {
    vec4 s = vec4(0.0);
    switch (int(c.g)) {
CASES    }
    o = s * c.r;
    return;
  }
  if (c.a < 0.0) {
    ivec2 p = ivec2(uv);
    // (Beyond its edges, mirrored: a moment's strip at the side of a pane that grows.)
    ivec2 s = textureSize(map, 0);
    p = clamp(s - 1 - abs(s - 1 - abs(p)), ivec2(0), s - 1);
    o = texelFetch(map, ivec2(p.x, s.y - 1 - p.y), 0);
    return;
  }
  float a = c.a * texelFetch(atlas, ivec2(uv), 0).r;
  o = vec4(c.rgb * a, a);
}"#;

/// A map's picture that differs more from its pane than rounding does, px.
const OTHER_SIZE: f32 = 8.0;
/// A frame's corners and sides, logical px: they are not stretched.
const FRAME: f32 = 36.0;

/// A frame of the size `from`, laid as `to`: its corners and its hood as they are, all between them drawn out.
/// Gives boxes on the screen and what of the frame's picture goes in each (0..1).
fn stretched(from: [f32; 2], to: [f32; 4], hood: [f32; 2], corner: f32) -> Vec<([f32; 4], [f32; 4])> {
    let k = corner.min(from[0].min(to[2]) / 3.0).min(from[1].min(to[3]) / 3.0).floor();
    // (The hood is as far from the middle in both.)
    let off = (from[0] - to[2]) / 2.0;
    let (h0, h1) = ((hood[0] - 4.0).floor(), (hood[1] + 4.0).ceil());
    let clear = h1 > h0 + 8.0 && h0.min(h0 + off) > k && h1 < to[2] - k && h1 + off < from[0] - k;
    let across: &[(f32, f32)] = if clear { &[(0.0, 0.0), (k, k), (h0 + off, h0), (h1 + off, h1), (from[0] - k, to[2] - k), (from[0], to[2])] } else { &[(0.0, 0.0), (k, k), (from[0] - k, to[2] - k), (from[0], to[2])] };
    let down = [(0.0, 0.0), (k, k), (from[1] - k, to[3] - k), (from[1], to[3])];
    let mut out = vec![];
    for y in down.windows(2) {
        for x in across.windows(2) {
            let ((u0, x0), (u1, x1), (v0, y0), (v1, y1)) = (x[0], x[1], y[0], y[1]);
            out.push(([to[0] + x0, to[1] + y0, x1 - x0, y1 - y0], [u0 / from[0], v0 / from[1], (u1 - u0) / from[0], (v1 - v0) / from[1]]));
        }
    }
    out
}

#[derive(Clone, Copy)]
struct Glyph {
    /// Place in the atlas and size, px.
    at: [f32; 4],
    left: f32,
    top: f32,
}

/// The size of a character cell in device pixels.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cell {
    pub w: f32,
    pub h: f32,
    base: f32,
    px: f32,
    /// Device px a logical px.
    pub scale: f32,
}

impl Cell {
    /// The beam caret's width (ui.css: an eighth of the font, whole logical px).
    pub fn caret(&self) -> f32 {
        ((self.px / self.scale / 8.0).floor().max(1.0) * self.scale).round()
    }
}

/// The web client's cell (src/theme/cells.ts) for a font of about `size`
/// logical px at `scale` device px a logical one: the size nudged so that the
/// advance is whole, the height that the block fills, the baseline where
/// Chromium has it. Between whole scales the cell is fitted to device px.
/// (The web sets some families at whole sizes for Chromium's sake; not here.)
pub fn measure(f: &Font, size: f32, scale: f32) -> Cell {
    let (advance, block) = (f.advance(), f.block());
    let w = (size * advance).round().max(1.0);
    let whole = (scale - scale.round()).abs() < 1e-3;
    let (cw, px, ch) = if whole {
        let px = w / advance;
        let margin = f.margin() + if scale > 1.0 { 0.5 } else { 0.0 };
        (w * scale, px * scale, (px * block - margin + 1e-4).floor().max(1.0) * scale)
    } else {
        let cw = (w * scale).round().max(1.0);
        let margin = f.margin() + if scale < 1.5 { 0.5 } else { 0.0 };
        (cw, cw / advance, (cw / advance * block - margin * scale + 1e-4).floor().max(1.0))
    };
    // Chromium rounds the ascent and the descent to logical px.
    let (up, down) = ((f.ascent * px / scale).round(), (f.descent * px / scale).round());
    let base = (((ch / scale - up - down) / 2.0).floor() + up) * scale;
    Cell { w: cw, h: ch, base: base.round(), px, scale }
}

/// Fonts of the system's for the characters that neither the family nor Hack has. Asking
/// the system takes 10 ms or more, so a thread of its own does it: the
/// character is drawn when its font is there, and no text waits for it.
struct Spare {
    /// `None`: asked for. An empty font: there is none.
    known: Mutex<HashMap<char, Option<Arc<Vec<u8>>>>>,
    ask: Mutex<Sender<char>>,
}
static SPARE: OnceLock<Spare> = OnceLock::new();

/// Starts the search; `ready` says that a character can be drawn now.
pub fn find_fonts(ready: impl Fn() + Send + 'static) {
    let (ask, asked) = channel::<char>();
    let _ = SPARE.set(Spare { known: Mutex::default(), ask: Mutex::new(ask) });
    let search = move || {
        let mut files: HashMap<std::path::PathBuf, Arc<Vec<u8>>> = HashMap::new();
        for c in asked {
            let path = crate::system::font_with(c).unwrap_or_default();
            let font = files.entry(path).or_insert_with_key(|p| Arc::new(std::fs::read(p).unwrap_or_default())).clone();
            if let Some(s) = SPARE.get() {
                s.known.lock().unwrap().insert(c, Some(font));
            }
            ready();
        }
    };
    std::thread::Builder::new().name("fonts".into()).spawn(search).expect("the fonts' thread");
}

/// The font for `c`, or `None` while it is looked for.
fn spare_font(c: char) -> Option<Arc<Vec<u8>>> {
    let Some(s) = SPARE.get() else { return Some(Arc::default()) };
    let mut known = s.known.lock().unwrap();
    known.get(&c).cloned().unwrap_or_else(|| {
        known.insert(c, None);
        let _ = s.ask.lock().unwrap().send(c);
        None
    })
}

pub struct Gfx {
    pub gl: glow::Context,
    prog: glow::NativeProgram,
    view: Option<glow::UniformLocation>,
    ctx: ScaleContext,
    /// The family of `cell`.
    font: Arc<Font>,
    /// Added to every place but the menus': the padding round the client.
    pub origin: (f32, f32),
    /// By character, and bold 1, italic 2.
    glyphs: HashMap<(char, u8), Option<Glyph>>,
    /// Those of ASCII, by character and style.
    everyday: [Option<Option<Glyph>>; 512],
    icons: HashMap<String, HashMap<u32, Option<Glyph>>>,
    pen: (i32, i32, i32),
    data: Vec<f32>,
    /// Left, top, right, bottom: nothing is drawn outside.
    pub clip: Option<[f32; 4]>,
    pub cell: Cell,
    /// The frames of the pane that is drawn, as they are to be.
    pub awaited: Vec<crate::scene::Awaited>,
    /// The map as it is now.
    pub map: Option<Picture>,
    /// It has been drawn since this was last taken.
    pub map_drawn: bool,
    /// The weather, and its size on the screen.
    layers: (Layers, f32, f32),
    /// The sheets, the nearest last: the panes' (`z` under 0) and the menus'.
    pub sheets: Vec<(Place, glow::NativeTexture)>,
    /// The menus' texts in cells, by their name, the nearest last.
    pub cells: Vec<(String, crate::scene::Cells)>,
    /// The menus' sheets under this `z` are laid.
    laid_to: i32,
    /// Which boxes of `data` are sheets, and their pictures.
    laid: Vec<(usize, glow::NativeTexture)>,
    glass: Option<Glass>,
    /// Before which boxes of `data` what is drawn so far is blurred, and where.
    blurs: Vec<(usize, [f32; 4])>,
    /// What the texture units from 2 on hold.
    bound: [Option<glow::NativeTexture>; SHEETS],
}

impl Gfx {
    pub fn new(gl: glow::Context, cell: Cell) -> Gfx {
        let cases: String = (0..SHEETS).map(|i| format!("case {i}: s = textureLod(sheet[{i}], uv, 0.0); break;\n")).collect();
        let prog = glass::program(&gl, VERT, &FRAG.replace("CASES", &cases));
        let view = unsafe {
            gl.use_program(Some(prog));
            let vao = gl.create_vertex_array().unwrap();
            gl.bind_vertex_array(Some(vao));
            gl.bind_buffer(glow::ARRAY_BUFFER, Some(gl.create_buffer().unwrap()));
            for i in 0..3 {
                gl.enable_vertex_attrib_array(i);
                gl.vertex_attrib_pointer_f32(i, 4, glow::FLOAT, false, STRIDE as i32 * 4, i as i32 * 16);
                gl.vertex_attrib_divisor(i, 1);
            }
            gl.bind_texture(glow::TEXTURE_2D, Some(gl.create_texture().unwrap()));
            for (k, v) in [(glow::TEXTURE_MIN_FILTER, glow::NEAREST), (glow::TEXTURE_MAG_FILTER, glow::NEAREST)] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, v as i32);
            }
            gl.enable(glow::BLEND);
            gl.blend_func(glow::ONE, glow::ONE_MINUS_SRC_ALPHA);
            gl.pixel_store_i32(glow::UNPACK_ALIGNMENT, 1);
            gl.uniform_1_i32(gl.get_uniform_location(prog, "map").as_ref(), 1);
            gl.uniform_1_i32_slice(gl.get_uniform_location(prog, "sheet").as_ref(), &std::array::from_fn::<i32, SHEETS, _>(|i| i as i32 + 2));
            gl.get_uniform_location(prog, "view")
        };
        let mut g = Gfx { gl, prog, view, ctx: ScaleContext::new(), font: font::current(), origin: (0.0, 0.0), glyphs: HashMap::new(), everyday: [None; 512], icons: HashMap::new(), pen: (0, 0, 0), data: vec![], clip: None, cell, awaited: vec![], map: None, map_drawn: false, layers: (Layers::default(), 0.0, 0.0), sheets: vec![], cells: vec![], laid_to: 0, laid: vec![], glass: None, blurs: vec![], bound: [None; SHEETS] };
        g.set_cell(cell);
        g
    }

    /// This cell with the family chosen is the one it has.
    pub fn has(&self, cell: Cell) -> bool {
        self.cell == cell && Arc::ptr_eq(&self.font, &font::current())
    }
    /// A new size or family: the atlas starts over, with a solid patch for the boxes.
    pub fn set_cell(&mut self, cell: Cell) {
        self.cell = cell;
        self.font = font::current();
        self.glyphs.clear();
        self.everyday = [None; 512];
        self.icons.clear();
        self.pen = (8, 0, 8);
        unsafe {
            self.gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::R8 as i32, ATLAS, ATLAS, 0, glow::RED, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
        }
        self.upload(0, 0, 4, 4, &[255; 16]);
        // The everyday characters now, so that no line waits for its letters.
        for style in [0, BOLD, ITALIC] {
            for c in ' '..='~' {
                self.glyph(c, style);
            }
        }
    }

    fn upload(&self, x: i32, y: i32, w: i32, h: i32, px: &[u8]) {
        unsafe { self.gl.tex_sub_image_2d(glow::TEXTURE_2D, 0, x, y, w, h, glow::RED, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(Some(px))) }
    }

    fn glyph(&mut self, c: char, style: u8) -> Option<Glyph> {
        // Every character of the screen comes here at every picture: the everyday ones without a search.
        let at = (c as usize) << 2 | (style & (BOLD | ITALIC)) as usize;
        if let Some(Some(g)) = self.everyday.get(at) {
            return *g;
        }
        if let Some(g) = self.glyphs.get(&(c, style)) {
            return *g;
        }
        let font = self.font.clone();
        let g = match font.of(c, style & BOLD != 0) {
            Some(f) => self.raster(c, style, f),
            None => self.raster(c, style, &spare_font(c)?),
        };
        self.glyphs.insert((c, style), g);
        if let Some(e) = self.everyday.get_mut(at) {
            *e = Some(g);
        }
        g
    }

    fn raster(&mut self, c: char, style: u8, font: &[u8]) -> Option<Glyph> {
        let f = FontRef::from_index(font, 0)?;
        let id = f.charmap().map(c);
        let mut scaler = self.ctx.builder(f).size(self.cell.px).hint(style & ITALIC == 0).build();
        // Italic is the upright face leaning, as a browser makes it when a family has none.
        let lean = (style & ITALIC != 0).then_some(Transform::new(1.0, 0.0, 0.25, 1.0, 0.0, 0.0));
        let img = Render::new(&[Source::Outline]).format(Format::Alpha).transform(lean).render(&mut scaler, id)?;
        self.keep(&img.data, img.placement)
    }

    /// Puts a picture in the atlas.
    fn keep(&mut self, data: &[u8], place: Placement) -> Option<Glyph> {
        let (w, h) = (place.width as i32, place.height as i32);
        if w == 0 || h == 0 {
            return None;
        }
        let (mut x, mut y, mut row) = self.pen;
        if x + w + 1 > ATLAS {
            (x, y, row) = (0, y + row + 1, 0);
        }
        if y + h > ATLAS {
            return None; // full: thousands of different characters at one size
        }
        self.upload(x, y, w, h, data);
        self.pen = (x + w + 1, y, row.max(h));
        Some(Glyph { at: [x as f32, y as f32, w as f32, h as f32], left: place.left as f32, top: place.top as f32 })
    }

    /// Blurs what is drawn so far in a box.
    pub fn blur(&mut self, [x, y, w, h]: [f32; 4]) {
        self.blurs.push((self.data.len() / STRIDE, [x + self.origin.0, y + self.origin.1, w, h]));
    }

    /// A box of the atlas (`at`) on the screen, cut to the clip.
    fn quad(&mut self, mut p: [f32; 4], mut at: [f32; 4], c: [f32; 4]) {
        if let Some([l, t, r, b]) = self.clip {
            let (x0, y0, x1, y1) = (p[0].max(l), p[1].max(t), (p[0] + p[2]).min(r), (p[1] + p[3]).min(b));
            if x0 >= x1 || y0 >= y1 {
                return;
            }
            if at[2] > 0.0 {
                at = [at[0] + x0 - p[0], at[1] + y0 - p[1], x1 - x0, y1 - y0];
            }
            p = [x0, y0, x1 - x0, y1 - y0];
        }
        p[0] += self.origin.0;
        p[1] += self.origin.1;
        self.data.extend(p);
        self.data.extend(at);
        self.data.extend(c);
    }

    pub fn rect(&mut self, x: f32, y: f32, w: f32, h: f32, c: [f32; 4]) {
        self.quad([x, y, w, h], [1.0, 1.0, 0.0, 0.0], c);
    }

    /// The map, dot for dot. While its pane is dragged larger or smaller its picture is that of a moment ago:
    /// the middle is where the middle is now, and the pane is filled (`strip`).
    pub fn picture(&mut self, x: f32, y: f32) {
        if let Some(m) = self.map {
            self.map_drawn = true;
            let (w, h) = (m.w as f32, m.h as f32);
            let [bw, bh] = self.clip.map_or([w, h], |c| [c[2] - x, c[3] - y]);
            let ([ax, u, w], [ay, v, h]) = (strip(bw, w), strip(bh, h));
            self.quad([x + ax, y + ay, w, h], [u, v, w, h], [0.0, 0.0, 0.0, -1.0]);
        }
    }

    /// The weather for this picture, `w` by `h` px from inside the padding.
    pub fn weather(&mut self, l: Layers, w: f32, h: f32) {
        if self.layers.0 != l {
            // (A texture that another context has drawn in is seen anew only when it is bound anew.)
            self.bound = [None; SHEETS];
        }
        self.layers = (l, w, h);
    }
    /// What the weather has behind the text, whole or only in a box.
    pub fn sky(&mut self, only: Option<[f32; 4]>) {
        let (l, w, h) = self.layers;
        if let Some(t) = l.back.filter(|_| !l.page) {
            let [x, y, bw, bh] = only.unwrap_or([0.0, 0.0, w, h]);
            self.layer(t, [x, y, x + bw, y + bh], w, h);
        }
        self.balloons(false, only);
    }
    /// And what it has over everything but the menus: the start page's sky is there whole.
    pub fn front(&mut self) {
        let (l, w, h) = self.layers;
        if let Some(t) = l.back.filter(|_| l.page) {
            let pad = std::mem::take(&mut self.origin);
            let (w, h) = (w + 2.0 * pad.0, h + 2.0 * pad.1);
            self.layer(t, [0.0, 0.0, w, h], w, h);
            self.origin = pad;
        }
        if let Some(t) = l.front {
            self.layer(t, [0.0, 0.0, w, h], w, h);
        }
    }
    /// The balloons behind the text or over it.
    pub fn balloons(&mut self, front: bool, only: Option<[f32; 4]>) {
        let (l, w, h) = self.layers;
        let Some(sheet) = l.sheet.filter(|_| !l.page) else { return };
        let [cx, cy, cw, ch] = only.unwrap_or([0.0, 0.0, w, h]);
        for b in l.balloons.iter().filter(|b| b.alpha > 0.0 && b.front == front) {
            let [x, y, bw, bh] = b.to;
            let (x0, y0, x1, y1) = (x.max(cx), y.max(cy), (x + bw).min(cx + cw), (y + bh).min(cy + ch));
            if x0 >= x1 || y0 >= y1 {
                continue;
            }
            let (kx, ky) = (b.from[2] / bw, b.from[3] / bh);
            let from = [b.from[0] + (x0 - x) * kx, b.from[1] + (y0 - y) * ky, (x1 - x0) * kx, (y1 - y0) * ky];
            self.texture(sheet, [x0, y0, x1 - x0, y1 - y0], from, b.alpha);
        }
    }
    fn layer(&mut self, tex: glow::NativeTexture, [l, t, r, b]: [f32; 4], w: f32, h: f32) {
        let (l, t, r, b) = (l.max(0.0), t.max(0.0), r.min(w), b.min(h));
        if l >= r || t >= b {
            return;
        }
        self.texture(tex, [l, t, r - l, b - t], [l / w, t / h, (r - l) / w, (b - t) / h], 1.0);
    }
    fn texture(&mut self, tex: glow::NativeTexture, at: [f32; 4], from: [f32; 4], alpha: f32) {
        let slot = (self.laid.len() % SHEETS) as f32;
        self.laid.push((self.data.len() / STRIDE, tex));
        self.data.extend([at[0] + self.origin.0, at[1] + self.origin.1, at[2], at[3]]);
        self.data.extend(from);
        self.data.extend([alpha, slot, 0.0, -2.0]);
    }

    /// An SVG path in a box of 24 drawn with a round 2 wide line, `size` px high.
    pub fn icon(&mut self, x: f32, y: f32, size: f32, path: &str, c: [f32; 4]) {
        let n = size as u32;
        let known = self.icons.get(path).and_then(|m| m.get(&n)).copied();
        let g = known.unwrap_or_else(|| {
            let k = size / 24.0;
            let mut line = Stroke::new(2.0);
            line.cap(Cap::Round).join(Join::Round);
            let (data, place) = Mask::new(path).style(line).transform(Some(Transform::scale(k, k))).size(n, n).render();
            let g = self.keep(&data, place);
            self.icons.entry(path.into()).or_default().insert(n, g);
            g
        });
        if let Some(g) = g {
            self.quad([x, y, g.at[2], g.at[3]], g.at, c);
        }
    }

    /// One character in the cell whose top left corner is `x`, `y`; `style`: `BOLD | ITALIC`.
    pub fn char(&mut self, x: f32, y: f32, c: char, style: u8, col: [f32; 4]) {
        if c == ' ' {
            return;
        }
        if let Some(g) = self.glyph(c, style & (BOLD | ITALIC)) {
            let y = y + self.cell.base - g.top;
            self.quad([x + g.left, y, g.at[2], g.at[3]], g.at, col);
        }
    }

    /// A sheet's new picture, or that it is gone.
    pub fn sheet(&mut self, s: Result<Sheet, String>) {
        let id = s.as_ref().map_or_else(|id| id, |s| &s.place.id);
        let old = self.sheets.iter().position(|o| o.0.id == *id).map(|i| self.sheets.remove(i));
        // Only its place is new.
        if let Ok(Sheet { place, px, .. }) = &s
            && px.is_empty()
        {
            if let Some((_, tex)) = old {
                let at = self.sheets.partition_point(|o| o.0.z <= place.z);
                self.sheets.insert(at, (place.clone(), tex));
            }
            return;
        }
        unsafe {
            let gl = &self.gl;
            gl.active_texture(glow::TEXTURE2);
            self.bound = [None; SHEETS];
            match s {
                Ok(Sheet { place, w, h, px }) => {
                    let tex = old.map_or_else(|| gl.create_texture().unwrap(), |o| o.1);
                    gl.bind_texture(glow::TEXTURE_2D, Some(tex));
                    for (k, v) in [(glow::TEXTURE_MIN_FILTER, glow::LINEAR), (glow::TEXTURE_MAG_FILTER, glow::LINEAR), (glow::TEXTURE_WRAP_S, glow::CLAMP_TO_EDGE), (glow::TEXTURE_WRAP_T, glow::CLAMP_TO_EDGE)] {
                        gl.tex_parameter_i32(glow::TEXTURE_2D, k, v as i32);
                    }
                    gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGBA8 as i32, w as i32, h as i32, 0, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(Some(&px)));
                    let at = self.sheets.partition_point(|o| o.0.z <= place.z);
                    self.sheets.insert(at, (place, tex));
                }
                Err(_) => {
                    if let Some((_, t)) = old {
                        gl.delete_texture(t);
                    }
                }
            }
            gl.active_texture(glow::TEXTURE0);
        }
    }

    /// How far the sheet that a box's fields lie on (`field:<id>` in its frames) is from where it is to be: the painter
    /// may be behind. None: it is not there yet.
    pub fn drift(&self, frames: &[crate::scene::Awaited]) -> Option<[f32; 2]> {
        let Some((id, a)) = frames.iter().find_map(|a| a.0.strip_prefix("field:").map(|id| (id, a))) else { return Some([0.0; 2]) };
        let (p, _) = self.sheets.iter().find(|s| s.0.id == id)?;
        Some([(p.rect[0] - a.1) * self.cell.scale, (p.rect[1] - a.2) * self.cell.scale])
    }

    /// Lays the sheets that `which` wants over what is drawn so far.
    pub fn lay(&mut self, which: impl Fn(&Place) -> bool) {
        for (p, tex) in &self.sheets {
            if !which(p) {
                continue;
            }
            let mut r = p.rect.map(|v| (v * self.cell.scale).round());
            // The panes' and what stands by them (core/cockpit.ts) count from inside the padding, the bar and the menus from the window's corner.
            let (ox, oy) = if p.z < 0 || p.id.starts_with("tell/") { self.origin } else { (0.0, 0.0) };
            (r[0], r[1]) = (r[0] + ox, r[1] + oy);
            let slot = (self.laid.len() % SHEETS) as f32;
            if let Some(a) = self.awaited.iter().find(|a| a.0 == p.id && p.cut.is_none()) {
                let t = [a.1, a.2, a.3, a.4].map(|v| (v * self.cell.scale).round());
                let to = [t[0] + ox, t[1] + oy, t[2], t[3]];
                if to[2] != r[2] || to[3] != r[3] {
                    self.laid.push((self.data.len() / STRIDE, *tex));
                    let hood = [a.5, a.6].map(|v| v * self.cell.scale);
                    for (r, uv) in stretched([r[2], r[3]], to, hood, FRAME * self.cell.scale) {
                        self.data.extend(r);
                        self.data.extend(uv);
                        self.data.extend([p.opacity, slot, 0.0, -2.0]);
                    }
                    continue;
                }
                r = to;
            }
            let mut uv = [0.0, 0.0, 1.0, 1.0];
            if let Some(c) = p.cut {
                let [l, t, right, b] = c.map(|v| (v * self.cell.scale).round());
                let (l, t, right, b) = (l + ox, t + oy, right + ox, b + oy);
                let (x0, y0, x1, y1) = (r[0].max(l), r[1].max(t), (r[0] + r[2]).min(right), (r[1] + r[3]).min(b));
                if x0 >= x1 || y0 >= y1 {
                    continue;
                }
                uv = [(x0 - r[0]) / r[2], (y0 - r[1]) / r[3], (x1 - x0) / r[2], (y1 - y0) / r[3]];
                r = [x0, y0, x1 - x0, y1 - y0];
            }
            self.laid.push((self.data.len() / STRIDE, *tex));
            self.data.extend(r);
            self.data.extend(uv);
            self.data.extend([p.opacity, slot, 0.0, -2.0]);
        }
    }

    /// Lays the menus' sheets up to `z` that are not laid yet.
    pub fn lay_menus(&mut self, z: i32) {
        let from = self.laid_to;
        // (The start page's still sky until the moving one is there.)
        let moving = self.layers.0.page;
        self.lay(|p| p.z >= from && p.z <= z && !(moving && p.id.starts_with("sky-")));
        self.laid_to = from.max(z + 1);
    }

    /// A text's new contents, or that it is gone.
    pub fn text(&mut self, id: String, cells: Option<crate::scene::Cells>) {
        self.cells.retain(|c| c.0 != id);
        if let Some(c) = cells {
            let at = self.cells.partition_point(|o| o.1.z <= c.z);
            self.cells.insert(at, (id, c));
        }
    }

    /// The boxes `from..to` of what was given.
    fn boxes(&self, from: usize, to: usize) {
        if from == to {
            return;
        }
        unsafe {
            for a in 0..3 {
                self.gl.vertex_attrib_pointer_f32(a, 4, glow::FLOAT, false, STRIDE as i32 * 4, (from * STRIDE * 4) as i32 + a as i32 * 16);
            }
            self.gl.draw_arrays_instanced(glow::TRIANGLE_STRIP, 0, 4, (to - from) as i32);
        }
    }

    /// The boxes `from..to`, and between them the blurs that come there.
    fn span(&mut self, mut from: usize, to: usize, blurs: &[(usize, [f32; 4])], (w, h): (u32, u32)) {
        let first = from;
        for &(at, r) in blurs.iter().filter(|b| b.0 >= first && b.0 < to) {
            self.boxes(from, at);
            from = at;
            let side = |v: f32, most: u32| v.round().clamp(0.0, most as f32) as i32;
            let (x0, x1, y0, y1) = (side(r[0], w), side(r[0] + r[2], w), side(r[1], h), side(r[1] + r[3], h));
            if x0 >= x1 || y0 >= y1 {
                continue;
            }
            unsafe {
                self.glass.get_or_insert_with(|| Glass::new(&self.gl)).blur(&self.gl, [x0, h as i32 - y1, x1 - x0, y1 - y0], self.cell.scale);
                self.gl.use_program(Some(self.prog));
                self.gl.viewport(0, 0, w as i32, h as i32);
                self.gl.bind_texture(glow::TEXTURE_2D, self.map.map(|m| m.tex));
            }
        }
        self.boxes(from, to);
    }

    /// Clears to `bg` and draws everything given since the last frame, the menus' sheets on top.
    pub fn flush(&mut self, w: u32, h: u32, bg: [f32; 4]) {
        self.lay_menus(i32::MAX - 1);
        self.laid_to = 0;
        unsafe {
            self.gl.viewport(0, 0, w as i32, h as i32);
            self.gl.clear_color(bg[0], bg[1], bg[2], 1.0);
            self.gl.clear(glow::COLOR_BUFFER_BIT);
            self.gl.uniform_2_f32(self.view.as_ref(), w as f32, h as f32);
            if let Some(m) = self.map {
                self.gl.active_texture(glow::TEXTURE1);
                self.gl.bind_texture(glow::TEXTURE_2D, Some(m.tex));
            }
            let bytes = std::slice::from_raw_parts(self.data.as_ptr().cast::<u8>(), self.data.len() * 4);
            self.gl.buffer_data_u8_slice(glow::ARRAY_BUFFER, bytes, glow::STREAM_DRAW);
            let (blurs, laid) = (std::mem::take(&mut self.blurs), std::mem::take(&mut self.laid));
            let mut done = 0;
            for (n, some) in laid.chunks(SHEETS).enumerate() {
                if n > 0 {
                    self.span(done, some[0].0, &blurs, (w, h));
                    done = some[0].0;
                }
                for (i, (_, tex)) in some.iter().enumerate().filter(|(i, s)| self.bound[*i] != Some(s.1)) {
                    self.gl.active_texture(glow::TEXTURE2 + i as u32);
                    self.gl.bind_texture(glow::TEXTURE_2D, Some(*tex));
                }
                for (b, s) in self.bound.iter_mut().zip(some) {
                    *b = Some(s.1);
                }
            }
            self.span(done, self.data.len() / STRIDE, &blurs, (w, h));
            self.gl.active_texture(glow::TEXTURE0);
        }
        self.data.clear();
    }

    /// The picture just drawn, RGB rows from the top (reference pictures).
    pub fn read(&self, w: u32, h: u32) -> Vec<u8> {
        let mut px = vec![0u8; (w * h * 4) as usize];
        unsafe { self.gl.read_pixels(0, 0, w as i32, h as i32, glow::RGBA, glow::UNSIGNED_BYTE, glow::PixelPackData::Slice(Some(&mut px))) };
        px.chunks((w * 4) as usize).rev().flat_map(|r| r.chunks(4).flat_map(|p| [p[0], p[1], p[2]])).collect()
    }
}

/// The settings' palette and colours (look.rs), then xterm's.
pub fn rgb(c: Color, default: u32) -> [f32; 4] {
    let step = |n: u32| [0, 0x5f, 0x87, 0xaf, 0xd7, 0xff][n as usize % 6];
    let v = match c {
        NONE => default,
        0..=15 | look::INPUT..=look::LAST => look::color(c).unwrap_or(default),
        16..=231 => step((c - 16) / 36) << 16 | step((c - 16) / 6) << 8 | step(c - 16),
        232..=255 => (8 + (c - 232) * 10) * 0x010101,
        _ => c & 0xffffff,
    };
    [(v >> 16 & 255) as f32 / 255.0, (v >> 8 & 255) as f32 / 255.0, (v & 255) as f32 / 255.0, 1.0]
}

/// Along one side of a pane, `pane` px, with a map's picture of `picture` px: where it begins, its first dot, and how many.
/// A little that is missing at the ends is filled, mirrored. Much is left empty: a picture that is late (the
/// card has much to do) would be another map, upside down and backwards.
fn strip(pane: f32, picture: f32) -> [f32; 3] {
    let off = ((pane - picture) / 2.0).round();
    if (pane - picture).abs() <= OTHER_SIZE {
        [0.0, 0.0, picture]
    } else if off > picture / 8.0 {
        [off, 0.0, picture]
    } else {
        [0.0, -off, pane]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_old_picture_of_the_map_fills_its_pane_only_when_little_is_missing() {
        assert_eq!(strip(400.0, 400.0), [0.0, 0.0, 400.0]);
        assert_eq!(strip(440.0, 400.0), [0.0, -20.0, 440.0]);
        assert_eq!(strip(300.0, 400.0), [0.0, 50.0, 300.0]);
        assert_eq!(strip(900.0, 400.0), [250.0, 0.0, 400.0]);
    }

    /// The numbers of src/theme/cells.ts for Hack at 17 px (`nominalCell`).
    #[test]
    fn the_cell_is_the_web_clients() {
        let c = measure(&font::current(), 17.0, 2.0);
        assert_eq!((c.w, c.h, c.base, c.caret()), (20.0, 36.0, 28.0, 4.0));
        assert!((c.px - 33.2198).abs() < 1e-3);
        let c = measure(&font::current(), 17.0, 1.0);
        assert_eq!((c.w, c.h, c.caret()), (10.0, 19.0, 2.0));
        let c = measure(&font::current(), 17.0, 1.5);
        assert_eq!((c.w, c.h), (15.0, 28.0));
    }

    #[test]
    fn a_frame_drawn_out_covers_its_place_and_keeps_its_hood() {
        for (to, hood) in [([10.0, 20.0, 900.0, 700.0], [410.0, 490.0]), ([0.0, 0.0, 300.0, 200.0], [110.0, 190.0]), ([5.0, 5.0, 90.0, 60.0], [0.0, 0.0])] {
            let parts = super::stretched([600.0, 400.0], to, hood, 72.0);
            let all: f32 = parts.iter().map(|(r, _)| r[2] * r[3]).sum();
            let of: f32 = parts.iter().map(|(_, u)| u[2] * u[3]).sum();
            assert!((all - to[2] * to[3]).abs() < 1.0 && (of - 1.0).abs() < 1e-4);
            assert!(parts.iter().all(|(r, u)| r[2] > 0.0 && r[3] > 0.0 && u[2] > 0.0 && u[3] > 0.0));
        }
        // The hood's own part: as wide as it is, from the middle of the old frame.
        let parts = super::stretched([600.0, 400.0], [0.0, 0.0, 900.0, 700.0], [410.0, 490.0], 72.0);
        let (r, u) = parts[2];
        assert_eq!((r[0], r[2]), (406.0, 88.0));
        assert!((u[0] * 600.0 - 256.0).abs() < 0.01 && (u[2] * 600.0 - 88.0).abs() < 0.01);
    }
}
