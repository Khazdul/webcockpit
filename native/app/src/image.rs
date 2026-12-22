//! A picture of the player's own, for the look picker: the desktop's file
//! dialog, the file unpacked, and squares of it as small JPEGs (what
//! src/looks/crop.ts does with a canvas). All on threads of their own; the
//! file itself is only read.

use crate::cloud::Done;
use ashpd::desktop::{ResponseError, file_chooser::{FileFilter, SelectedFiles}};
use image::codecs::jpeg::JpegEncoder;
use image::imageops::{FilterType, resize};
use image::{DynamicImage, ImageDecoder, ImageReader, Limits, RgbImage};
use std::io::Cursor;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering::Relaxed};
use std::sync::{Arc, Mutex};

/// More than any photo; the longest side one is kept at, and shown at.
const FILE: u64 = 64 << 20;
const SIDE: u32 = 20_000;
const KEPT: u32 = 2048;
const SHOWN: u32 = 1024;
/// crop.ts QUALITIES.
const QUALITIES: [u8; 12] = [92, 86, 80, 74, 68, 60, 52, 44, 36, 28, 20, 12];
/// crop.ts JPEG_GROUND: under what is see-through.
const GROUND: [u8; 3] = [0x17, 0x13, 0x0f];

/// Off in a check: a dialog would come up where somebody works.
pub static DIALOGS: AtomicBool = AtomicBool::new(true);

/// The picture being cropped.
static OPEN: Mutex<Option<Arc<RgbImage>>> = Mutex::new(None);

/// The path of the file the player picks: 200 with it, 204 when none was, 503 when the desktop has no dialog.
pub fn pick(id: f64, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let ask = async {
            let kinds = ["image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp"].iter().fold(FileFilter::new("Pictures"), |f, m| f.mimetype(m));
            SelectedFiles::open_file().title("Add image").accept_label("Open").multiple(false).filter(kinds).send().await?.response()
        };
        let (status, path) = match DIALOGS.load(Relaxed).then(|| pollster::block_on(ask)) {
            Some(Ok(f)) => match f.uris().first().and_then(|u| from_uri(u.as_str())) {
                Some(p) => (200, p),
                None => (204, vec![]),
            },
            Some(Err(ashpd::Error::Response(ResponseError::Cancelled))) => (204, vec![]),
            _ => (503, vec![]),
        };
        done(Done(id, status, String::new(), path));
    });
}
/// `file:///a%20b` as a path.
fn from_uri(uri: &str) -> Option<Vec<u8>> {
    let path = uri.strip_prefix("file://")?.as_bytes();
    let mut out = vec![];
    let mut i = 0;
    while i < path.len() {
        let hex = (path[i] == b'%').then(|| path.get(i + 1..i + 3)).flatten().and_then(|h| u8::from_str_radix(std::str::from_utf8(h).ok()?, 16).ok());
        out.push(hex.unwrap_or(path[i]));
        i += if hex.is_some() { 3 } else { 1 };
    }
    String::from_utf8(out).ok().map(String::into_bytes)
}

/// A file as pixels, upright as its camera held it, on the token's dark ground.
fn unpack(file: &[u8]) -> Option<RgbImage> {
    let mut r = ImageReader::new(Cursor::new(file)).with_guessed_format().ok()?;
    let mut l = Limits::default();
    (l.max_image_width, l.max_image_height, l.max_alloc) = (Some(SIDE), Some(SIDE), Some(512 << 20));
    r.limits(l);
    let mut d = r.into_decoder().ok()?;
    let turn = d.orientation().ok();
    let mut img = DynamicImage::from_decoder(d).ok()?;
    if let Some(t) = turn {
        img.apply_orientation(t);
    }
    let long = img.width().max(img.height());
    if long > KEPT {
        img = img.resize(KEPT, KEPT, FilterType::Triangle);
    }
    if !img.color().has_alpha() {
        return Some(img.into_rgb8());
    }
    let img = img.into_rgba8();
    Some(RgbImage::from_fn(img.width(), img.height(), |x, y| {
        let [r, g, b, a] = img.get_pixel(x, y).0;
        let mix = |c: u8, g: u8| ((u32::from(c) * u32::from(a) + u32::from(g) * (255 - u32::from(a)) + 127) / 255) as u8;
        image::Rgb([mix(r, GROUND[0]), mix(g, GROUND[1]), mix(b, GROUND[2])])
    }))
}
fn jpeg(img: &RgbImage, quality: u8) -> Option<Vec<u8>> {
    let mut out = vec![];
    JpegEncoder::new_with_quality(&mut out, quality).encode_image(img).ok()?;
    Some(out)
}
/// The square of `side` px at `x`, `y`, made `px` wide, at the best quality that takes `most` bytes. Err: none does.
fn square(img: &RgbImage, [x, y, side]: [f64; 3], px: u32, most: usize) -> Result<Vec<u8>, ()> {
    let (w, h) = img.dimensions();
    let side = (side.round() as u32).clamp(1, w.min(h));
    let (x, y) = ((x.round().max(0.0) as u32).min(w - side), (y.round().max(0.0) as u32).min(h - side));
    let part = image::imageops::crop_imm(img, x, y, side, side).to_image();
    let small = resize(&part, px, px, FilterType::Lanczos3);
    QUALITIES.iter().filter_map(|q| jpeg(&small, *q)).find(|b| b.len() <= most).ok_or(())
}

/// Reads `path` as the picture to crop: `show` gets a smaller one for the window, the answer its size (`w h`); 415: it is none.
pub fn open(id: f64, path: &Path, show: impl FnOnce(Vec<u8>) + Send + 'static, done: impl FnOnce(Done) + Send + 'static) {
    let path = path.to_owned();
    std::thread::spawn(move || {
        let file = std::fs::metadata(&path).ok().filter(|m| m.is_file() && m.len() <= FILE).and_then(|_| std::fs::read(&path).ok());
        let img = file.and_then(|f| unpack(&f));
        let shown = img.as_ref().and_then(|i| {
            let long = i.width().max(i.height());
            let to = |v: u32| (v * SHOWN / long).max(1);
            if long > SHOWN { jpeg(&resize(i, to(i.width()), to(i.height()), FilterType::Triangle), 88) } else { jpeg(i, 92) }
        });
        let answer = match (img, shown) {
            (Some(i), Some(s)) => {
                let size = format!("{} {}", i.width(), i.height());
                *OPEN.lock().unwrap() = Some(Arc::new(i));
                show(s);
                Done(id, 200, String::new(), size.into_bytes())
            }
            _ => Done(id, 415, String::new(), vec![]),
        };
        done(answer);
    });
}
/// The crop is over.
pub fn shut() {
    *OPEN.lock().unwrap() = None;
}
/// A square as a file: of the open picture, or of `file` (its middle, when `side` is 0). 413: too big at any quality; 415: no picture.
pub fn cut(id: f64, file: Option<Vec<u8>>, [x, y, side]: [f64; 3], px: u32, most: usize, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let img = match file {
            Some(f) => unpack(&f).map(Arc::new),
            None => OPEN.lock().unwrap().clone(),
        };
        let (status, body) = match img {
            None => (415, vec![]),
            Some(i) => {
                let least = f64::from(i.width().min(i.height()));
                let at = if side > 0.0 { [x, y, side] } else { [(f64::from(i.width()) - least) / 2.0, (f64::from(i.height()) - least) / 2.0, least] };
                square(&i, at, px, most).map_or((413, vec![]), |b| (200, b))
            }
        };
        done(Done(id, status, String::new(), body));
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageFormat, Rgba, RgbaImage};

    fn png(img: &RgbaImage) -> Vec<u8> {
        let mut b = Cursor::new(vec![]);
        img.write_to(&mut b, ImageFormat::Png).unwrap();
        b.into_inner()
    }

    #[test]
    fn a_square_is_cut_where_it_was_put_and_fits() {
        // Red to the left, blue to the right, nothing at the top.
        let img = RgbaImage::from_fn(600, 300, |x, y| if y < 50 { Rgba([0, 0, 0, 0]) } else if x < 300 { Rgba([255, 0, 0, 255]) } else { Rgba([0, 0, 255, 255]) });
        let i = unpack(&png(&img)).unwrap();
        let near = |a: [u8; 3], b: [u8; 3]| a.iter().zip(b).all(|(a, b)| a.abs_diff(b) < 12);
        assert!(near(i.get_pixel(5, 5).0, GROUND));
        let b = square(&i, [300.0, 0.0, 300.0], 256, 30_720).unwrap();
        assert!(b.len() <= 30_720 && b.starts_with(&[0xff, 0xd8]));
        let got = unpack(&b).unwrap();
        assert_eq!(got.dimensions(), (256, 256));
        assert!(near(got.get_pixel(20, 200).0, [0, 0, 255]) && near(got.get_pixel(128, 10).0, GROUND));
        // Beside the picture it is the nearest that is in it.
        assert!(near(unpack(&square(&i, [-50.0, 0.0, 300.0], 64, 9999).unwrap()).unwrap().get_pixel(30, 50).0, [255, 0, 0]));
        assert!(square(&i, [0.0, 0.0, 300.0], 256, 100).is_err());
    }

    #[test]
    fn a_noisy_one_gives_way_in_quality_and_a_huge_or_broken_one_is_none() {
        let mut n = 1u32;
        let img = RgbaImage::from_fn(2600, 1300, |_, _| {
            n = n.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            Rgba([(n >> 24) as u8, (n >> 16) as u8, (n >> 8) as u8, 255])
        });
        let i = unpack(&png(&img)).unwrap();
        assert_eq!(i.dimensions(), (2048, 1024));
        assert!(square(&i, [0.0, 0.0, 256.0], 256, 30_720).unwrap().len() <= 30_720);
        let good = png(&RgbaImage::from_pixel(64, 64, Rgba([9, 9, 9, 255])));
        assert!(unpack(&good[..good.len() / 2]).is_none() && unpack(b"text").is_none() && unpack(&[]).is_none());
        // One that says it is 60000 px wide.
        let mut wide = good.clone();
        wide[16..20].copy_from_slice(&60_000u32.to_be_bytes());
        assert!(unpack(&wide).is_none());
    }

    #[test]
    fn a_path_comes_out_of_its_address() {
        assert_eq!(from_uri("file:///home/a%20b/%C3%A5.png").unwrap(), "/home/a b/å.png".as_bytes());
        assert_eq!(from_uri("file:///50%").unwrap(), b"/50%");
        assert!(from_uri("https://x/y").is_none());
    }
}
