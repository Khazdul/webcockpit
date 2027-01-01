//! The menus' pictures. The core describes a sheet as SVG (core/ui/) or
//! draws on a canvas (core/ui/canvas.ts); this thread makes the picture and
//! the window lays it over the rest. Game text never waits for one.

use resvg::tiny_skia as sk;
use resvg::usvg;
use serde_json::Value;
use std::borrow::Cow;
use std::collections::HashMap;
use std::fmt::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::mpsc::{Receiver, Sender, channel};
use std::sync::{Arc, OnceLock};
use swash::FontRef;
use swash::scale::ScaleContext;
use swash::shape::ShapeContext;
use swash::zeno::Verb;

/// The web client's public/ folder: beside the program, else the repository's. (With the version's number where
/// two versions stand in one folder: platforms/windows/src/package.rs.)
pub fn assets() -> PathBuf {
    let me = std::env::current_exe().unwrap_or_default();
    let beside = [format!("assets-{}", crate::update::VERSION), "assets".into()].map(|n| me.with_file_name(n));
    beside.into_iter().find(|p| p.is_dir()).unwrap_or_else(|| Path::new(env!("CARGO_MANIFEST_DIR")).join("../../public"))
}

// ------------------------------------------------------------------ fonts

/// Family, bold (600 and up), italic, file in public/fonts.
const FACES: [(&str, bool, bool, &str); 28] = [
    ("Cinzel", false, false, "Cinzel-Medium-latin"),
    ("Cinzel", true, false, "Cinzel-Bold-latin"),
    ("Cormorant Garamond", false, false, "CormorantGaramond-Medium-latin"),
    ("Cormorant Garamond", false, true, "CormorantGaramond-MediumItalic-latin"),
    ("Cormorant Garamond", true, false, "CormorantGaramond-SemiBold-latin"),
    ("Cormorant Garamond", true, true, "CormorantGaramond-SemiBoldItalic-latin"),
    ("Cormorant SC", true, false, "CormorantSC-SemiBold-latin"),
    ("Hack", false, false, "Hack-Regular"),
    ("Hack", true, false, "Hack-Bold"),
    // The other families of the game text: their names in the list of them.
    ("Agave", false, false, "Agave-Regular"),
    ("Anonymous Pro", false, false, "AnonymousPro-Regular"),
    ("Cascadia Mono", false, false, "CascadiaMono-Regular"),
    ("DejaVu Sans Mono", false, false, "DejaVuSansMono"),
    ("Fantasque Sans Mono", false, false, "FantasqueSansMono-Regular"),
    ("Fira Code", false, false, "FiraCode-Regular"),
    ("Go Mono", false, false, "GoMono-Regular"),
    ("Hermit", false, false, "Hermit-Regular"),
    ("IBM 3270", false, false, "IBM3270-Regular"),
    ("IBM Plex Mono", false, false, "IBMPlexMono-Regular"),
    ("Inconsolata", false, false, "Inconsolata-Regular"),
    ("JetBrains Mono", false, false, "JetBrainsMonoNL-Regular"),
    ("mononoki", false, false, "mononoki-Regular"),
    ("Noto Sans Mono", false, false, "NotoSansMono-Regular"),
    (LINING, false, false, "CormorantGaramond-Medium-latin"),
    // The balloons' signs.
    (LINING, true, false, "CormorantGaramond-SemiBold-latin"),
    ("WCB Engraved", false, false, "WCBEngraved-Roman-latin"),
    ("WCB Engraved", false, true, "WCBEngraved-Italic-latin"),
    ("WCB Engraved SC", false, false, "WCBEngravedSC-Regular-latin"),
];
/// Cormorant Garamond with figures as high as its capitals and all as wide
/// (`font-variant-numeric: lining-nums tabular-nums`, which SVG text here has not).
const LINING: &str = "Cormorant Lining";

/// A face's file as a TrueType font, read when it is first used.
fn face(i: usize) -> &'static Arc<Vec<u8>> {
    static DATA: [OnceLock<Arc<Vec<u8>>>; FACES.len()] = [const { OnceLock::new() }; FACES.len()];
    DATA[i].get_or_init(|| {
        let file = assets().join("fonts").join(FACES[i].3).with_extension("woff2");
        let font = std::fs::read(&file).ok().and_then(|b| wuff::decompress_woff2(&b).ok());
        if font.is_none() {
            crate::log::say(&format!("no font {}", file.display()));
        }
        let font = font.unwrap_or_default();
        Arc::new(if FACES[i].0 == LINING { lining(&font).unwrap_or(font) } else { font })
    })
}
/// The font with its lining figures where the usual ones are: a list of characters of its own.
fn lining(ttf: &[u8]) -> Option<Vec<u8>> {
    let font = FontRef::from_index(ttf, 0)?;
    let mut figures = Vec::new();
    let mut shapes = ShapeContext::new();
    let mut shaper = shapes.builder(font).features([("lnum", 1), ("tnum", 1)]).build();
    shaper.add_str("0123456789");
    shaper.shape_with(|c| figures.extend(c.glyphs.iter().map(|g| u32::from(g.id))));
    let glyph = |c: u32| figures.get(c.wrapping_sub(0x30) as usize).copied().or_else(|| Some(font.charmap().map(c).into()));
    let list: Vec<(u32, u32)> = (0x20..0x3000).filter_map(|c| Some((c, glyph(c)?))).filter(|q| q.1 != 0).collect();
    // One table for all of Unicode, with a group for each character (`cmap` format 12).
    let mut table: Vec<u8> = [0u16, 1, 3, 10, 0, 12, 12, 0].iter().flat_map(|v| v.to_be_bytes()).collect();
    for v in [16 + 12 * list.len() as u32, 0, list.len() as u32].into_iter().chain(list.iter().flat_map(|&(c, g)| [c, c, g])) {
        table.extend(v.to_be_bytes());
    }
    let mut out = ttf.to_vec();
    out.resize(out.len().next_multiple_of(4), 0);
    let entry = (0..u16::from_be_bytes([ttf[4], ttf[5]]) as usize).map(|i| 12 + 16 * i).find(|&at| ttf[at..].starts_with(b"cmap"))?;
    let at = out.len() as u32;
    out[entry + 8..entry + 12].copy_from_slice(&at.to_be_bytes());
    out[entry + 12..entry + 16].copy_from_slice(&(table.len() as u32).to_be_bytes());
    out.extend(table);
    Some(out)
}
fn has(i: usize, c: char) -> bool {
    FontRef::from_index(face(i), 0).is_some_and(|f| f.charmap().map(c) != 0)
}
fn find(family: &str, bold: bool, italic: bool) -> Option<usize> {
    let of = |i: &usize| FACES[*i].0 == family;
    let all = 0..FACES.len();
    all.clone().find(|i| of(i) && FACES[*i].1 == bold && FACES[*i].2 == italic).or_else(|| all.clone().find(|i| of(i) && FACES[*i].2 == italic)).or_else(|| all.clone().find(of))
}

struct Faces;
impl usvg::FontResolver for Faces {
    fn select_font(&self, font: &usvg::Font) -> Option<usvg::FontKey> {
        let italic = font.style() != usvg::FontStyle::Normal;
        let named = font.families().iter().find_map(|f| match f {
            usvg::FontFamily::Named(n) => find(n, font.weight() >= 600, italic),
            _ => None,
        });
        Some(usvg::FontKey(named.unwrap_or(7) as u64))
    }
    fn select_fallback(&self, c: char, _: &usvg::Font, used: &[usvg::FontKey]) -> Option<usvg::FontKey> {
        [7, 2, 0].into_iter().map(usvg::FontKey).find(|k| !used.contains(k) && has(k.0 as usize, c))
    }
    fn load(&self, key: usvg::FontKey) -> Option<usvg::FontData> {
        let data: Arc<Vec<u8>> = face(key.0 as usize).clone();
        Some(usvg::FontData::new(Shared(data), 0))
    }
}
struct Shared(Arc<Vec<u8>>);
impl AsRef<[u8]> for Shared {
    fn as_ref(&self) -> &[u8] {
        &self.0
    }
}

/// How wide `text` is, letter spacing after every letter as in CSS.
pub fn measure(family: &str, bold: bool, italic: bool, size: f32, spacing: f32, text: &str) -> f32 {
    thread_local!(static SHAPER: std::cell::RefCell<ShapeContext> = std::cell::RefCell::new(ShapeContext::new()));
    let i = find(family, bold, italic).unwrap_or(7);
    let Some(font) = FontRef::from_index(face(i), 0) else { return 0.0 };
    let mut w = 0.0;
    SHAPER.with_borrow_mut(|s| {
        let plain = u16::from(spacing == 0.0);
        let mut shaper = s.builder(font).size(size).features([("liga", plain), ("clig", plain)]).build();
        shaper.add_str(text);
        shaper.shape_with(|c| w += c.glyphs.iter().map(|g| g.advance).sum::<f32>());
    });
    w + spacing * text.chars().count() as f32
}

// ----------------------------------------------------------------- sheets

/// Where a sheet lies: in logical px of the window; more `z` is nearer.
#[derive(Clone, Debug)]
pub struct Place {
    pub id: String,
    pub z: i32,
    pub rect: [f32; 4],
    /// Takes the mouse although the game goes on.
    pub hit: bool,
    pub opacity: f32,
    /// Only what is inside this box of the window shows: left, top, right, bottom in logical px.
    pub cut: Option<[f32; 4]>,
}

pub enum PaintIn {
    Sheet { place: Place, scale: f32, svg: String },
    Drop(String),
    /// What was done on canvases, in order (`Canvases::play`).
    Canvas(String),
    /// A picture that is no file of public/: sheets name it `held:<name>`.
    /// Whether it can be drawn is told; one that cannot is not kept.
    Picture { name: String, file: Vec<u8>, taken: Box<dyn FnOnce(bool) + Send> },
    /// The same with a file this app made (app/src/image.rs), which may be bigger.
    Own { name: String, jpeg: Vec<u8> },
    Forget(String),
    /// Called when all before it is painted.
    Then(Box<dyn FnOnce() + Send>),
}

/// A finished picture: premultiplied RGBA from the top.
pub struct Sheet {
    pub place: Place,
    pub w: u32,
    pub h: u32,
    /// None: the picture it has, at another place.
    pub px: Vec<u8>,
}

/// The panes' small Hack text (`data-hint`, every letter with its place) as
/// hinted outlines, as a browser draws it; usvg's own are not hinted.
fn hinted(text: &str, scale: f32) -> Cow<'_, str> {
    const OPEN: &str = "<text x=\"";
    if !text.contains("data-hint") {
        return text.into();
    }
    thread_local!(static SCALER: std::cell::RefCell<ScaleContext> = std::cell::RefCell::new(ScaleContext::new()));
    let mut out = String::with_capacity(text.len() * 2);
    let mut rest = text;
    while let Some(at) = rest.find(OPEN) {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        let (Some(head), Some(end)) = (rest.find('>'), rest.find("</text>")) else { break };
        let (tag, body, whole) = (&rest[..head], &rest[head + 1..end], &rest[..end + 7]);
        rest = &rest[end + 7..];
        let attr = |name: &str| tag.split_once(&format!(" {name}=\"")).and_then(|(_, v)| v.split_once('"')).map_or("", |(v, _)| v);
        if attr("data-hint").is_empty() {
            out.push_str(whole);
            continue;
        }
        let (y, size) = (attr("y").parse::<f32>().unwrap_or(0.0), attr("font-size").parse::<f32>().unwrap_or(0.0));
        let body = body.replace("&lt;", "<").replace("&quot;", "\"").replace("&amp;", "&");
        let mut d = String::new();
        let mut spare = false;
        SCALER.with_borrow_mut(|ctx| {
            let Some(font) = FontRef::from_index(face(if attr("font-weight") == "700" { 8 } else { 7 }), 0) else { return };
            let mut scaler = ctx.builder(font).size(size * scale).hint(true).build();
            for (c, x) in body.chars().zip(attr("x").split(' ')) {
                let id = font.charmap().map(c);
                spare |= id == 0;
                let (Some(o), Ok(x)) = (scaler.scale_outline(id), x.parse::<f32>()) else { continue };
                let p = o.points();
                let mut i = 0;
                for v in o.verbs() {
                    let (n, name) = match v {
                        Verb::MoveTo => (1, 'M'),
                        Verb::LineTo => (1, 'L'),
                        Verb::QuadTo => (2, 'Q'),
                        Verb::CurveTo => (3, 'C'),
                        Verb::Close => (0, 'Z'),
                    };
                    d.push(name);
                    for q in &p[i..i + n] {
                        let _ = write!(d, "{} {} ", x + q.x / scale, y - q.y / scale);
                    }
                    i += n;
                }
            }
        });
        // (A character that Hack has not is found by usvg.)
        if spare {
            out.push_str(whole);
            continue;
        }
        let _ = write!(out, "<path d=\"{d}\" fill=\"{}\"", attr("fill"));
        if !attr("filter").is_empty() {
            let _ = write!(out, " filter=\"{}\"", attr("filter"));
        }
        out.push_str("/>");
    }
    out.push_str(rest);
    out.into()
}

/// Pictures the core gave, by name: own images and other players' shared
/// ones, so they may be anything.
type Held = HashMap<String, usvg::ImageKind>;
const HELD: &str = "held:";
/// The map's styles, for their choice in the settings (app/pictures, drawn by tools/map3d/look.mjs).
const STYLES: [(&str, &[u8]); 5] = [
    ("style:flat", include_bytes!("../pictures/map-flat.jpg")),
    ("style:land", include_bytes!("../pictures/map-land.jpg")),
    ("style:board", include_bytes!("../pictures/map-board.jpg")),
    ("style:parchment", include_bytes!("../pictures/map-parchment.jpg")),
    // The slip of paper with a room on it (core/ui/room-box.ts).
    ("style:slip", include_bytes!("../pictures/paper-slip.jpg")),
];
/// The service takes 32 KB for an own image and 16 for a shared one, 256 px at most.
const PICTURE_BYTES: usize = 64 << 10;
const PICTURE_SIDE: usize = 512;

/// The file as a picture when its kind and size are ones we take. Its size is
/// read before anything is unpacked: a small file can claim a huge one.
fn picture(file: Vec<u8>) -> Option<(usvg::ImageKind, u32, u32)> {
    use imagesize::ImageType::{Jpeg, Png, Webp};
    let kind = imagesize::image_type(&file).ok().filter(|_| file.len() <= PICTURE_BYTES)?;
    let size = imagesize::blob_size(&file).ok()?;
    let side = 1..=PICTURE_SIDE;
    if !side.contains(&size.width) || !side.contains(&size.height) {
        return None;
    }
    let file = Arc::new(file);
    let kind = match kind {
        Jpeg => usvg::ImageKind::JPEG(file),
        Png => usvg::ImageKind::PNG(file),
        Webp => usvg::ImageKind::WEBP(file),
        _ => return None,
    };
    Some((kind, size.width as u32, size.height as u32))
}

/// A picture's file as pixels, premultiplied from the top; None when it does
/// not unpack (or shows nothing at all).
pub fn unpack(file: Vec<u8>) -> Option<sk::Pixmap> {
    unpacked(file).map(|(_, m)| m)
}
fn unpacked(file: Vec<u8>) -> Option<(usvg::ImageKind, sk::Pixmap)> {
    let (kind, w, h) = picture(file)?;
    let held = Held::from([("it".into(), kind)]);
    let text = format!(r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><image width="{w}" height="{h}" href="{HELD}it"/></svg>"#);
    let m = svg(&text, 1.0, w, h, &held)?;
    m.data().iter().any(|b| *b != 0).then(|| (held.into_values().next().expect("it"), m))
}

/// `text` as pixels, for the map's drawn tokens.
pub fn drawing(text: &str, w: u32, h: u32) -> Option<sk::Pixmap> {
    svg(text, 1.0, w, h, &Held::new())
}

/// What `text` paints and no more, at most 4096 px a side: left, top, width, height, and the pixels.
pub fn cutout(text: &str, scale: f32) -> Option<([f32; 4], Vec<u8>)> {
    let tree = tree(text, scale, &Held::new())?;
    let b = tree.root().abs_layer_bounding_box()?;
    let (x, y) = ((b.left() * scale).floor() - 1.0, (b.top() * scale).floor() - 1.0);
    let (w, h) = ((b.right() * scale).ceil() + 1.0 - x, (b.bottom() * scale).ceil() + 1.0 - y);
    let mut map = sk::Pixmap::new(w.min(4096.0) as u32, h.min(4096.0) as u32)?;
    resvg::render(&tree, sk::Transform::from_scale(scale, scale).post_translate(-x, -y), &mut map.as_mut());
    Some(([x, y, map.width() as f32, map.height() as f32], map.take()))
}

fn svg(text: &str, scale: f32, w: u32, h: u32, held: &Held) -> Option<sk::Pixmap> {
    let tree = tree(text, scale, held)?;
    let mut map = sk::Pixmap::new(w, h)?;
    resvg::render(&tree, sk::Transform::from_scale(scale, scale), &mut map.as_mut());
    Some(map)
}
fn tree(text: &str, scale: f32, held: &Held) -> Option<usvg::Tree> {
    let text = &*hinted(text, scale);
    let faces = Faces;
    let file = usvg::ImageHrefResolver::default_string_resolver();
    let resolve_string = Box::new(move |href: &str, o: &usvg::Options, r: &usvg::Resolvers| match href.strip_prefix(HELD) {
        Some(name) => held.get(name).cloned(),
        None => match STYLES.iter().find(|s| s.0 == href) {
            Some(s) => Some(usvg::ImageKind::JPEG(Arc::new(s.1.to_vec()))),
            None => file(href, o, r),
        },
    });
    let images = usvg::ImageHrefResolver { resolve_string, ..Default::default() };
    let resolvers = usvg::Resolvers { font: &faces, image_href: images, ..Default::default() };
    let options = usvg::Options { resources_dir: Some(assets()), ..Default::default() };
    usvg::Tree::from_str(text, &options, &resolvers).map_err(|e| {
        crate::log::err(text); // (what a sheet says may be private: not in the file)
        crate::log::say(&format!("a sheet: {e}"));
    }).ok()
}

/// Starts the thread; `ready` gets every picture, or the name of a sheet that is gone.
pub fn start(ready: impl Fn(Result<Sheet, String>) + Send + 'static) -> Sender<PaintIn> {
    let (tx, rx) = channel();
    std::thread::Builder::new().name("paint".into()).stack_size(8 << 20).spawn(move || run(rx, ready)).expect("the painting thread");
    tx
}

/// Threads that paint at the same time.
const HANDS: usize = 4;

fn run(rx: Receiver<PaintIn>, ready: impl Fn(Result<Sheet, String>)) {
    let mut canvases = Canvases::default();
    // What each sheet shows: one that only moves is not painted again.
    let mut shown: HashMap<String, (u32, u32, u32, String)> = HashMap::new();
    let mut held = Held::new();
    while let Ok(first) = rx.recv() {
        let mut todo = vec![first];
        todo.extend(rx.try_iter());
        // Only the last word about a sheet counts.
        let mut last: HashMap<String, usize> = HashMap::new();
        for (i, p) in todo.iter().enumerate() {
            if let PaintIn::Drop(id) = p {
                shown.remove(id);
            }
            match p {
                PaintIn::Sheet { place: Place { id, .. }, .. } | PaintIn::Drop(id) => _ = last.insert(id.clone(), i),
                PaintIn::Canvas(_) | PaintIn::Picture { .. } | PaintIn::Own { .. } | PaintIn::Forget(_) | PaintIn::Then(_) => {}
            }
        }
        // The sheets to paint, by several threads: a page comes as fast as its slowest sheet.
        let work: Vec<_> = todo
            .iter()
            .enumerate()
            .filter_map(|(i, p)| match p {
                PaintIn::Sheet { place, scale, svg } if last[&place.id] == i => {
                    let (w, h) = ((place.rect[2] * scale).round() as u32, (place.rect[3] * scale).round() as u32);
                    let same = shown.get(&place.id).is_some_and(|s| (s.0, s.1, s.2) == (scale.to_bits(), w, h) && s.3 == *svg);
                    (!same).then_some((i, svg, *scale, w, h))
                }
                _ => None,
            })
            .collect();
        // (A picture given in the same batch must be there first.)
        let alone = work.len() < 2 || todo.iter().any(|p| matches!(p, PaintIn::Picture { .. } | PaintIn::Own { .. } | PaintIn::Forget(_)));
        let mut made: HashMap<usize, Option<sk::Pixmap>> = HashMap::new();
        if !alone {
            let next = AtomicUsize::new(0);
            let (work, next, held) = (&work, &next, &held);
            let one = move || std::iter::from_fn(|| work.get(next.fetch_add(1, Relaxed))).map(|&(i, text, scale, w, h)| (i, svg(text, scale, w, h, held))).collect::<Vec<_>>();
            std::thread::scope(|s| {
                let hands: Vec<_> = (1..work.len().min(HANDS)).map(|_| std::thread::Builder::new().name("paint".into()).stack_size(8 << 20).spawn_scoped(s, one).expect("a painting thread")).collect();
                made.extend(one());
                made.extend(hands.into_iter().flat_map(|t| t.join().expect("a painting thread")));
            });
        }
        drop(work);
        for (i, p) in todo.into_iter().enumerate() {
            match p {
                PaintIn::Then(tell) => tell(),
                PaintIn::Canvas(ops) => canvases.play(&ops, &ready),
                PaintIn::Picture { name, file, taken } => {
                    let got = unpacked(file);
                    let good = got.is_some();
                    held.extend(got.map(|(kind, _)| (name, kind)));
                    taken(good);
                }
                PaintIn::Own { name, jpeg } => _ = held.insert(name, usvg::ImageKind::JPEG(Arc::new(jpeg))),
                PaintIn::Forget(name) => _ = held.remove(&name),
                PaintIn::Drop(id) if last[&id] == i => ready(Err(id)),
                PaintIn::Sheet { place, scale, svg: text } if last[&place.id] == i => {
                    let (w, h) = ((place.rect[2] * scale).round() as u32, (place.rect[3] * scale).round() as u32);
                    let now = (scale.to_bits(), w, h, text);
                    if shown.get(&place.id) == Some(&now) {
                        ready(Ok(Sheet { place, w, h, px: vec![] }));
                    } else if let Some(m) = made.remove(&i).unwrap_or_else(|| svg(&now.3, scale, w, h, &held)) {
                        shown.insert(place.id.clone(), now);
                        ready(Ok(Sheet { place, w, h, px: m.take() }));
                    }
                }
                _ => {}
            }
        }
    }
}

// --------------------------------------------------------------- canvases

/// What core/ui/canvas.ts draws on.
#[derive(Default)]
struct Canvases(HashMap<u64, sk::Pixmap>);

fn num(v: &Value) -> f32 {
    v.as_f64().unwrap_or(0.0) as f32
}
fn nums(v: &Value) -> Vec<f32> {
    v.as_array().map(|a| a.iter().map(num).collect()).unwrap_or_default()
}
fn matrix(v: &Value) -> sk::Transform {
    let m = nums(v);
    sk::Transform::from_row(m[0], m[1], m[2], m[3], m[4], m[5])
}
fn color(c: &[f32]) -> sk::Color {
    sk::Color::from_rgba(c[0].clamp(0.0, 1.0), c[1].clamp(0.0, 1.0), c[2].clamp(0.0, 1.0), c[3].clamp(0.0, 1.0)).expect("a colour")
}
fn path(v: &Value) -> Option<sk::Path> {
    let n = nums(v);
    let mut p = sk::PathBuilder::new();
    let mut i = 0;
    while i < n.len() {
        let a = &n[i + 1..];
        i += match n[i] as i32 {
            0 => (p.move_to(a[0], a[1]), 3).1,
            1 => (p.line_to(a[0], a[1]), 3).1,
            2 => (p.cubic_to(a[0], a[1], a[2], a[3], a[4], a[5]), 7).1,
            _ => (p.close(), 1).1,
        };
    }
    p.finish()
}
fn blend(name: &str) -> sk::BlendMode {
    match name {
        "source-atop" => sk::BlendMode::SourceAtop,
        "lighter" => sk::BlendMode::Plus,
        "destination-in" => sk::BlendMode::DestinationIn,
        _ => sk::BlendMode::SourceOver,
    }
}
/// `[r,g,b,a]`, or a gradient: `[[x0,y0,r0,x1,y1,r1] or [x0,y0,x1,y1], [at,r,g,b,a,...]]`.
fn shader(v: &Value, alpha: f32) -> Option<sk::Shader<'static>> {
    let a = v.as_array()?;
    if a[0].is_number() {
        let mut c = nums(v);
        c[3] *= alpha;
        return Some(sk::Shader::SolidColor(color(&c)));
    }
    let (g, stops) = (nums(&a[0]), nums(&a[1]));
    let stops = stops
        .chunks_exact(5)
        .map(|s| {
            let mut c = [s[1], s[2], s[3], s[4]];
            c[3] *= alpha;
            sk::GradientStop::new(s[0], color(&c))
        })
        .collect();
    let (pad, id) = (sk::SpreadMode::Pad, sk::Transform::identity());
    let at = sk::Point::from_xy;
    if g.len() == 4 { sk::LinearGradient::new(at(g[0], g[1]), at(g[2], g[3]), stops, pad, id) } else { sk::RadialGradient::new(at(g[0], g[1]), g[2], at(g[3], g[4]), g[5], stops, pad, id) }
}

impl Canvases {
    fn play(&mut self, ops: &str, ready: &impl Fn(Result<Sheet, String>)) {
        let ops: Vec<Vec<Value>> = serde_json::from_str(ops).expect("canvas steps");
        for op in ops {
            self.step(&op, ready);
        }
    }

    /// `[what, canvas, ...]`
    fn step(&mut self, op: &[Value], ready: &impl Fn(Result<Sheet, String>)) {
        let id = op[1].as_u64().expect("a canvas");
        match op[0].as_str().expect("a step") {
            "size" => {
                let (w, h) = (num(&op[2]) as u32, num(&op[3]) as u32);
                self.0.insert(id, sk::Pixmap::new(w.max(1), h.max(1)).expect("a canvas"));
            }
            "free" => _ = self.0.remove(&id),
            // matrix, path, paint, alpha, composite, clip
            "fill" => {
                let Some(map) = self.0.get_mut(&id) else { return };
                let (Some(p), Some(shader)) = (path(&op[3]), shader(&op[4], num(&op[5]))) else { return };
                let paint = sk::Paint { shader, blend_mode: if op[6] == "clear" { sk::BlendMode::Clear } else { blend(op[6].as_str().unwrap_or("")) }, anti_alias: true, ..Default::default() };
                let clip = path(&op[7]).and_then(|c| {
                    let mut m = sk::Mask::new(map.width(), map.height())?;
                    m.fill_path(&c, sk::FillRule::Winding, true, sk::Transform::identity());
                    Some(m)
                });
                map.fill_path(&p, &paint, sk::FillRule::Winding, matrix(&op[2]), clip.as_ref());
            }
            // matrix, source, [x, y, w, h], alpha, composite
            "image" => {
                let from = op[3].as_u64().unwrap_or(0);
                let Some(src) = self.0.remove(&from) else { return };
                if let Some(map) = self.0.get_mut(&id) {
                    let r = nums(&op[4]);
                    let t = matrix(&op[2]).pre_translate(r[0], r[1]).pre_scale(r[2] / src.width() as f32, r[3] / src.height() as f32);
                    let paint = sk::PixmapPaint { opacity: num(&op[5]), blend_mode: blend(op[6].as_str().unwrap_or("")), quality: sk::FilterQuality::Bilinear };
                    map.draw_pixmap(0, 0, src.as_ref(), &paint, t, None);
                }
                self.0.insert(from, src);
            }
            // sheet, z, [x, y, w, h], opacity: it is laid in the window
            "show" => {
                let Some(map) = self.0.get(&id) else { return };
                let r = nums(&op[4]);
                let place = Place { id: op[2].as_str().unwrap_or("").into(), z: num(&op[3]) as i32, rect: [r[0], r[1], r[2], r[3]], hit: false, opacity: num(&op[5]), cut: None };
                ready(Ok(Sheet { place, w: map.width(), h: map.height(), px: map.data().to_vec() }));
            }
            what => crate::log::say(&format!("canvas: {what}?")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_face_is_there_and_measures() {
        for f in FACES {
            assert!(measure(f.0, f.1, f.2, 20.0, 0.0, "Enter") > 30.0, "{f:?}");
        }
        let (a, b) = (measure("Cinzel", true, false, 20.0, 0.0, "Enter"), measure("Cinzel", true, false, 20.0, 2.0, "Enter"));
        assert_eq!(b - a, 10.0);
        // The lining figures are all as wide; the letters are the same.
        let w = |t| measure(LINING, false, false, 20.0, 0.0, t);
        assert!((w("1111") - w("0000")).abs() < 0.01 && w("1111") > 20.0);
        assert_eq!(w("Saved"), measure("Cormorant Garamond", false, false, 20.0, 0.0, "Saved"));
    }

    #[test]
    fn svg_text_is_drawn_in_the_web_fonts() {
        let t = r##"<svg xmlns="http://www.w3.org/2000/svg" width="60" height="20"><text x="2" y="15" font-family="Cinzel" font-weight="700" font-size="14" fill="#fff">ABC</text></svg>"##;
        let m = svg(t, 2.0, 120, 40, &Held::new()).unwrap();
        assert!(m.pixels().iter().filter(|p| p.alpha() > 200).count() > 100);
    }

    fn token() -> Vec<u8> {
        std::fs::read(assets().join("tokens/t/elf-f-noldor.webp")).unwrap()
    }

    #[test]
    fn a_picture_of_the_cores_is_drawn_by_its_name() {
        let (tx, rx) = channel();
        let (out, got) = channel();
        let paint = start(move |s| _ = out.send(s.ok().unwrap().px));
        let give = |name: &str, file: Vec<u8>| {
            let tx = tx.clone();
            paint.send(PaintIn::Picture { name: name.into(), file, taken: Box::new(move |good| _ = tx.send(good)) }).unwrap();
            rx.recv().unwrap()
        };
        let show = |id: &str| {
            let place = Place { id: id.into(), z: 0, rect: [0.0, 0.0, 20.0, 20.0], hit: false, opacity: 1.0, cut: None };
            paint.send(PaintIn::Sheet { place, scale: 1.0, svg: r#"<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><image width="20" height="20" href="held:own:a"/></svg>"#.into() }).unwrap();
            got.recv().unwrap().iter().any(|b| *b != 0)
        };
        assert!(!show("before"));
        assert!(give("own:a", token()) && show("then"));
        paint.send(PaintIn::Forget("own:a".into())).unwrap();
        assert!(!show("after"));
        assert!(!give("own:a", b"no picture".to_vec()) && !show("bad"));
    }

    #[test]
    fn a_picture_too_big_or_of_another_kind_is_none() {
        assert!(unpack(token()).is_some_and(|m| (m.width(), m.height()) == (128, 128)));
        assert!(unpack([token(), vec![0; PICTURE_BYTES]].concat()).is_none());
        assert!(unpack(br#"<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="/etc/hostname"/></svg>"#.to_vec()).is_none());
        // A few bytes that claim 60000 x 60000.
        let mut png = vec![];
        let mut e = png::Encoder::new(&mut png, 1, 1);
        e.set_color(png::ColorType::Rgba);
        e.write_header().unwrap().write_image_data(&[255; 4]).unwrap();
        assert!(unpack(png.clone()).is_some());
        png[16..24].copy_from_slice(&[0, 0, 0xea, 0x60, 0, 0, 0xea, 0x60]);
        assert!(unpack(png).is_none());
    }

    /// Others' files reach the decoders: a broken one must come back as none, never end the thread.
    #[test]
    fn a_broken_picture_does_no_harm() {
        let whole = token();
        let mut seed = 7u32;
        let mut dice = |n: usize| {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (seed >> 8) as usize % n
        };
        for i in 0..3000 {
            let mut b = whole.clone();
            for _ in 0..=i % 8 {
                let at = dice(b.len());
                b[at] = dice(256) as u8;
            }
            if i % 3 == 0 {
                b.truncate(dice(b.len()));
            }
            let _ = unpack(b);
        }
    }

    #[test]
    fn canvas_steps() {
        let got = std::cell::RefCell::new(vec![]);
        let ops = r#"[["size",1,4,4],["fill",1,[1,0,0,1,0,0],[0,0,0,1,4,0,1,4,4,1,0,4,3],[1,0,0,1],0.5,"source-over",null],["show",1,"a",3,[0,0,8,8],1]]"#;
        Canvases::default().play(ops, &|s| got.borrow_mut().push(s.ok().unwrap()));
        let s = &got.borrow()[0];
        assert_eq!((s.w, s.h, s.place.z, &s.px[..4]), (4, 4, 3, &[128u8, 0, 0, 128][..]));
    }
}
