//! What the core has drawn for the panes (core/scene.ts, core/cockpit.ts):
//! kept as sent, put on the screen, and the text fields in them.

use crate::gfx::{Gfx, rgb};
use crate::input::Input;
use crate::model::{TRUECOLOR, UNDERLINE};
use serde::Deserialize;
use std::collections::HashMap;

macro_rules! tag { ($($n:ident $s:literal)*) => { $(#[derive(Deserialize, Debug, Clone, PartialEq)] pub enum $n { #[serde(rename = $s)] Is })* } }
tag!(T "t" R "r" I "i" M "m" S "s");

/// Places in cells, colours 0xrrggbb; a box's 0xttrrggbb, `tt` how much shows through.
#[derive(Deserialize, Debug, Clone, PartialEq)]
#[serde(untagged)]
pub enum Op {
    Text(T, f32, f32, String, u32, u8),
    Rect(R, f32, f32, f32, f32, u32),
    /// x, y, size in rows, an SVG path in a box of 24 drawn with a 2 wide line.
    Icon(I, f32, f32, f32, String, u32),
    /// The map's picture from this corner.
    Map(M, f32, f32),
    /// The page and the weather on it, over what else is there: x, y, w, h.
    Sky(S, f32, f32, f32, f32),
}

/// x, y, width, height in cells.
pub type Rect = [f32; 4];

#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct PaneBox {
    pub id: String,
    /// Its own window's title.
    pub title: String,
    /// In a window of its own.
    pub win: bool,
    pub rect: Rect,
    pub content: Rect,
    /// None: what lies behind shows.
    pub bg: Option<u32>,
    /// Before its sheets: what is cut out of the panes under it.
    #[serde(default)]
    pub cuts: Vec<Op>,
    /// Glass: where all that is behind it is blurred.
    #[serde(default)]
    pub blur: Option<Rect>,
    /// The sheets of its frame as they are to be: the painter is behind a frame that is dragged larger.
    #[serde(default)]
    pub frames: Vec<Awaited>,
    pub ops: Vec<Op>,
    /// Over its content, with the sheets `top/<id>/`.
    #[serde(default)]
    pub top: Vec<Op>,
}

/// A sheet's id, where it is to be, and its hood from its left side: logical px.
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct Awaited(pub String, pub f32, pub f32, pub f32, pub f32, pub f32, pub f32);

#[derive(Deserialize, Debug, Clone, PartialEq, Default)]
pub struct Layout {
    pub game: Rect,
    pub input: Rect,
    pub boxes: Vec<PaneBox>,
    /// The docks', behind the panes.
    pub under: Vec<Op>,
    pub over: Vec<Op>,
}

/// core/cockpit.ts `fields`: id, x, y, w, value, placeholder, longest, colours
/// (the ground's as a box's), keys given away, the placeholder's and the caret's colour.
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct Field(pub u32, pub f32, pub f32, pub f32, pub String, pub String, pub usize, pub u32, pub u32, pub Vec<String>, pub Option<(u32, u32)>);

/// Text in cells over the menus' sheets (core/ui/cells.ts).
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct Cells {
    pub z: i32,
    /// Nothing is drawn outside: left, top, right, bottom, px.
    pub clip: [f32; 4],
    pub ops: Vec<Op>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Panel {
    Layout(Layout),
    Pane(String, Vec<Op>),
    Fields(String, u32, Vec<Field>),
    /// Window, place, text ('' ends it).
    Tip(String, f32, f32, String),
    Cursor(String),
    /// A field to give the keys to; no pane: the input line.
    Focus(String, u32, bool),
}

/// Cells to pixels in one window.
#[derive(Clone, Copy, Debug)]
pub struct Grid {
    /// The top of row 0.
    pub y0: f32,
    pub cw: f32,
    pub ch: f32,
    pub w: f32,
    pub h: f32,
}

impl Grid {
    pub fn cell(&self, x: f32, y: f32) -> (f32, f32) {
        (x / self.cw, (y - self.y0) / self.ch)
    }
    /// A box in pixels; one at the window's side or end takes the rest there too.
    fn px(&self, r: Rect, cols: f32, rows: f32) -> [f32; 4] {
        let x = (r[0] * self.cw).round();
        let y = if r[1] <= 0.0 { 0.0 } else { (self.y0 + r[1] * self.ch).round() };
        let x1 = if r[0] + r[2] >= cols { self.w } else { ((r[0] + r[2]) * self.cw).round() };
        let y1 = if r[1] + r[3] >= rows { self.h } else { (self.y0 + (r[1] + r[3]) * self.ch).round() };
        [x, y, x1 - x, y1 - y]
    }
}

/// The field that has the keys.
pub struct Focus {
    pub pane: String,
    pub id: u32,
    pub input: Input,
    /// The first character in view.
    first: usize,
}

#[derive(Default)]
pub struct Panes {
    pub layout: Layout,
    scenes: HashMap<String, Vec<Op>>,
    pub fields: HashMap<String, Vec<Field>>,
    pub focus: Option<Focus>,
    /// The field that a menu took the keys from, and the window they were in: it has them again when the menu is closed.
    pub held: Option<(String, Focus)>,
    /// The last word to the core about a field.
    pub seq: u32,
    /// The last word that it had heard when it told of the fields.
    heard: u32,
    pub tip: (String, f32, f32, String),
}

impl Panes {
    /// Takes what the core says.
    pub fn take(&mut self, p: Panel) {
        match p {
            Panel::Layout(l) => {
                self.scenes.retain(|id, _| l.boxes.iter().any(|b| b.id == *id));
                self.layout = l;
            }
            Panel::Pane(id, ops) => _ = self.scenes.insert(id, ops),
            Panel::Fields(id, seq, list) => {
                self.heard = seq;
                let seq = seq == self.seq;
                let stays = |f: &mut Focus| {
                    let Some(x) = (if f.pane == id { list.iter().find(|x| x.0 == f.id) } else { return true }) else { return false };
                    // An answer to an older word would undo what was typed since.
                    if seq && x.4 != f.input.text() {
                        f.input.set(&x.4);
                    }
                    true
                };
                self.focus.take_if(|f| !stays(f));
                self.held.take_if(|h| !stays(&mut h.1));
                self.fields.insert(id, list);
            }
            Panel::Tip(win, x, y, s) => self.tip = (win, x, y, s),
            Panel::Cursor(_) => {}
            Panel::Focus(pane, id, select) => {
                self.held = None;
                // (It has the keys already, and the core has not heard all that was typed: that would go.)
                if !select && self.heard != self.seq && self.focus.as_ref().is_some_and(|f| f.pane == pane && f.id == id) {
                    return;
                }
                self.focus = self.fields.get(&pane).and_then(|l| l.iter().find(|f| f.0 == id)).map(|f| {
                    let mut input = Input::default();
                    input.set(&f.4);
                    if select {
                        input.select_all();
                    }
                    Focus { pane, id, input, first: 0 }
                });
            }
        }
    }

    /// A menu takes the keys from the field that has them; `win`: the window they were in.
    pub fn hold(&mut self, win: &str) {
        if let Some(f) = self.focus.take() {
            self.held = Some((win.into(), f));
        }
    }

    pub fn own(&self) -> impl Iterator<Item = &PaneBox> {
        self.layout.boxes.iter().filter(|b| b.win)
    }

    pub fn focused(&self) -> Option<&Field> {
        let f = self.focus.as_ref()?;
        self.fields.get(&f.pane)?.iter().find(|x| x.0 == f.id)
    }

    /// The window a pane is in: '' the client's, else its own.
    pub fn window_of(&self, pane: &str) -> String {
        if self.own().any(|b| b.id == pane) { pane.into() } else { String::new() }
    }

    /// The pane at a place in window `win`: the topmost box.
    pub fn at(&self, win: &str, x: f32, y: f32) -> Option<&PaneBox> {
        let inside = |b: &&PaneBox| x >= b.rect[0] && x < b.rect[0] + b.rect[2] && y >= b.rect[1] && y < b.rect[1] + b.rect[3];
        if win.is_empty() { self.layout.boxes.iter().rev().filter(|b| !b.win).find(inside) } else { self.own().find(|b| b.id == win) }
    }

    /// A press in a text field gives it the keys. The place in the text.
    pub fn press(&mut self, win: &str, x: f32, y: f32) -> bool {
        let Some(b) = self.at(win, x, y) else { return false };
        let (id, cx, cy) = (b.id.clone(), x - b.content[0], y - b.content[1]);
        let Some(f) = self.fields.get(&id).and_then(|l| l.iter().find(|f| cx >= f.1 && cx < f.1 + f.3 && cy >= f.2 && cy < f.2 + 1.0)) else { return false };
        if !self.focus.as_ref().is_some_and(|o| o.pane == id && o.id == f.0) {
            let mut input = Input::default();
            input.set(&f.4);
            self.focus = Some(Focus { pane: id, id: f.0, input, first: 0 });
        }
        let at = (cx - f.1).round().max(0.0) as usize;
        let o = self.focus.as_mut().expect("just set");
        o.input.point(o.first + at, false);
        true
    }

    /// Draws the boxes of the client's window, or the one of `win`.
    pub fn draw(&mut self, g: &mut Gfx, win: &str, grid: Grid) {
        let (cols, rows) = if win.is_empty() {
            let r = self.layout.input;
            ((grid.w / grid.cw).floor(), self.layout.boxes.iter().map(|b| b.rect[1] + b.rect[3]).fold(r[1] + r[3], f32::max))
        } else {
            (0.0, 0.0) // its one box fills it
        };
        if win.is_empty() {
            g.lay(|p| p.id.starts_with("dock/") && !p.id.contains("/pin"));
            draw_ops(g, &self.layout.under, 0.0, 0.0, grid);
            g.lay(|p| p.id.starts_with("dock/pin"));
        }
        for i in 0..self.layout.boxes.len() {
            let b = &self.layout.boxes[i];
            if b.win == win.is_empty() || (b.win && b.id != win) {
                continue;
            }
            let bg = grid.px(b.rect, cols, rows);
            if let Some(c) = b.bg {
                g.rect(bg[0], bg[1], bg[2], bg[3], color(c));
            }
            draw_ops(g, &b.cuts, 0.0, 0.0, grid);
            if let Some([x, y, w, h]) = b.blur {
                g.blur([x * grid.cw, grid.y0 + y * grid.ch, w * grid.cw, h * grid.ch]);
            }
            g.awaited.clone_from(&b.frames);
            let mine = if b.win { "own/" } else { "pane/" };
            // (`over-…`: pictures over the pane's drawing, as the search on the map.)
            let part = |id: &str| id.strip_prefix(mine).and_then(|r| r.strip_prefix(b.id.as_str())).and_then(|r| r.strip_prefix('/')).map(|r| r.starts_with("over-"));
            g.lay(|p| part(&p.id) == Some(false));
            if !b.win {
                draw_ops(g, &b.ops, 0.0, 0.0, grid);
            }
            let c = b.content;
            let edge = [(c[0] * grid.cw).round(), (grid.y0 + c[1] * grid.ch).round(), ((c[0] + c[2]) * grid.cw).round(), (grid.y0 + (c[1] + c[3]) * grid.ch).round()];
            g.clip = Some(edge);
            if let Some(ops) = self.scenes.get(&b.id) {
                draw_ops(g, ops, c[0], c[1], grid);
            }
            g.lay(|p| part(&p.id) == Some(true));
            let id = b.id.clone();
            let drift = g.drift(&b.frames);
            self.draw_fields(g, &id, c, grid, drift);
            g.clip = None;
            let b = &self.layout.boxes[i];
            draw_ops(g, if b.win { &b.ops } else { &b.top }, 0.0, 0.0, grid);
            if !b.win {
                g.lay(|p| p.id.strip_prefix("top/").and_then(|r| r.strip_prefix(b.id.as_str())).is_some_and(|r| r.starts_with('/')));
            }
        }
        g.awaited.clear();
        if win.is_empty() {
            draw_ops(g, &self.layout.over, 0.0, 0.0, grid);
        }
        self.draw_tip(g, win, grid);
    }

    fn draw_fields(&mut self, g: &mut Gfx, id: &str, c: Rect, grid: Grid, drift: Option<[f32; 2]>) {
        let Some([dx, dy]) = drift else { return };
        for f in self.fields.get(id).into_iter().flatten() {
            let Field(n, x, y, w, value, placeholder, _, fg, bg, _, ink) = f;
            let (px, py) = (((c[0] + x) * grid.cw + dx).round(), (grid.y0 + (c[1] + y) * grid.ch + dy).round());
            g.rect(px, py, (w * grid.cw).round(), grid.ch, shaded(*bg));
            let focus = self.focus.as_mut().filter(|o| o.pane == id && o.id == *n);
            let mut put = |s: &[char], col: [f32; 4]| {
                for (i, ch) in s.iter().take(*w as usize).enumerate() {
                    g.char(px + i as f32 * grid.cw, py, *ch, 0, col);
                }
            };
            let dim = ink.map_or_else(
                || {
                    let [r, gg, b, _] = color(*fg);
                    [r, gg, b, 0.55]
                },
                |i| color(i.0),
            );
            let Some(o) = focus else {
                if value.is_empty() { put(&placeholder.chars().collect::<Vec<_>>(), dim) } else { put(&value.chars().collect::<Vec<_>>(), color(*fg)) }
                continue;
            };
            let text = o.input.shown();
            let room = (*w as usize).max(1);
            let caret = o.input.caret();
            o.first = o.first.min(caret).max((caret + 1).saturating_sub(room));
            if text.is_empty() {
                put(&placeholder.chars().collect::<Vec<_>>(), dim);
            }
            if let Some((a, b)) = o.input.selection() {
                let (a, b) = (a.max(o.first) - o.first, b.clamp(o.first, o.first + room) - o.first);
                g.rect(px + a as f32 * grid.cw, py, b.saturating_sub(a) as f32 * grid.cw, grid.ch, color(0x30507a));
            }
            for (i, ch) in text.iter().skip(o.first).take(room).enumerate() {
                g.char(px + i as f32 * grid.cw, py, *ch, 0, color(*fg));
            }
            g.rect(px + (caret - o.first) as f32 * grid.cw, py, g.cell.caret(), grid.ch, color(ink.map_or(*fg, |i| i.1)));
        }
    }

    fn draw_tip(&self, g: &mut Gfx, win: &str, grid: Grid) {
        let (w, x, y, text) = &self.tip;
        if w != win || text.is_empty() {
            return;
        }
        let most = ((grid.w / grid.cw) as usize).saturating_sub(4).clamp(10, 60);
        let mut rows: Vec<Vec<char>> = vec![];
        for l in text.lines() {
            let l: Vec<char> = l.chars().collect();
            rows.extend(crate::output::wrap(&l, most).into_iter().map(|(a, b)| l[a..b].to_vec()));
        }
        let width = (rows.iter().map(Vec::len).max().unwrap_or(0) as f32 + 2.0) * grid.cw;
        let height = (rows.len() as f32 + 0.5) * grid.ch;
        let left = (x * grid.cw + grid.cw).min(grid.w - width - 2.0).max(1.0).round();
        let below = grid.y0 + (y.floor() + 1.3) * grid.ch;
        let top = if below + height < grid.h { below } else { grid.y0 + (y.floor() - 0.3) * grid.ch - height }.max(1.0).round();
        g.rect(left - 1.0, top - 1.0, width + 2.0, height + 2.0, color(0x6a5f50));
        g.rect(left, top, width, height, color(0x1c1814));
        for (i, r) in rows.iter().enumerate() {
            for (n, c) in r.iter().enumerate() {
                g.char(left + (n as f32 + 1.0) * grid.cw, (top + (i as f32 + 0.25) * grid.ch).round(), *c, 0, color(0xe6d9c4));
            }
        }
    }
}

fn color(v: u32) -> [f32; 4] {
    rgb(TRUECOLOR | v, 0)
}

fn shaded(v: u32) -> [f32; 4] {
    let [r, g, b, _] = color(v & 0xffffff);
    [r, g, b, 1.0 - (v >> 24) as f32 / 255.0]
}

/// The menus of a window from the bottom: its sheets, and between them the texts in cells. The sheets nearest are left for `Gfx::flush`.
pub fn draw_menus(g: &mut Gfx, w: f32, h: f32) {
    let grid = Grid { y0: 0.0, cw: g.cell.w, ch: g.cell.h, w, h };
    let list = std::mem::take(&mut g.cells);
    // They count from the window's corner, outside the padding (`w` and `h` are inside it).
    let pad = std::mem::take(&mut g.origin);
    let grid = Grid { w: w + 2.0 * pad.0, h: h + 2.0 * pad.1, ..grid };
    for (_, c) in &list {
        g.lay_menus(c.z);
        g.clip = Some(c.clip);
        draw_ops(g, &c.ops, 0.0, 0.0, grid);
        g.clip = None;
    }
    g.cells = list;
    g.origin = pad;
}

fn draw_ops(g: &mut Gfx, ops: &[Op], dx: f32, dy: f32, grid: Grid) {
    let px = |x: f32| ((dx + x) * grid.cw).round();
    let py = |y: f32| (grid.y0 + (dy + y) * grid.ch).round();
    for op in ops {
        match op {
            Op::Rect(_, x, y, w, h, c) => {
                let (x0, y0) = (px(*x), py(*y));
                g.rect(x0, y0, (px(x + w) - x0).max(1.0), (py(y + h) - y0).max(1.0), shaded(*c));
            }
            Op::Icon(_, x, y, size, path, c) => g.icon(px(*x), py(*y), (size * grid.ch).round(), path, color(*c)),
            Op::Map(_, x, y) => g.picture(px(*x), py(*y)),
            Op::Sky(_, x, y, w, h) => {
                let r = [px(*x), py(*y), px(x + w) - px(*x), py(y + h) - py(*y)];
                g.rect(r[0], r[1], r[2], r[3], rgb(crate::look::BG, 0));
                g.sky(Some(r));
            }
            Op::Text(_, x, y, s, c, flags) => {
                let (y, c) = (py(*y), color(*c));
                let mut n = 0;
                for ch in s.chars() {
                    g.char(px(x + n as f32), y, ch, *flags, c);
                    n += ch.len_utf16();
                }
                if flags & UNDERLINE != 0 {
                    g.rect(px(*x), y + grid.ch - (grid.ch / 12.0).ceil(), n as f32 * grid.cw, (grid.ch / 20.0).ceil(), c);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pane() -> Panes {
        let mut p = Panes::default();
        let b = |id: &str, rect: Rect| PaneBox { id: id.into(), title: String::new(), win: false, rect, content: [rect[0] + 1.0, rect[1] + 1.0, rect[2] - 2.0, rect[3] - 2.0], bg: None, cuts: vec![], blur: None, frames: vec![], ops: vec![], top: vec![] };
        p.take(Panel::Layout(Layout { boxes: vec![b("a", [0.0, 0.0, 20.0, 5.0]), b("b", [5.0, 0.0, 20.0, 5.0])], ..Layout::default() }));
        p.take(Panel::Fields("b".into(), 0, vec![Field(7, 2.0, 1.0, 5.0, "orc".into(), "".into(), 9, 0, 0, vec![], None)]));
        p
    }

    #[test]
    fn the_topmost_box_and_its_field_get_the_press() {
        let mut p = pane();
        assert_eq!(p.at("", 6.0, 2.0).unwrap().id, "b");
        assert_eq!(p.at("", 4.0, 2.0).unwrap().id, "a");
        assert!(!p.press("", 7.5, 2.5));
        assert!(p.press("", 9.0, 2.5));
        let f = p.focus.as_ref().unwrap();
        assert_eq!((f.id, f.input.caret()), (7, 1));
    }

    #[test]
    fn a_menu_holds_the_field_as_long_as_it_is_there() {
        let mut p = pane();
        let fields = |l: &[(u16, &str)]| Panel::Fields("b".into(), 0, l.iter().map(|&(id, s)| Field(id.into(), 2.0, 1.0, 5.0, s.into(), "".into(), 9, 0, 0, vec![], None)).collect());
        p.press("", 9.0, 2.5);
        p.hold("");
        assert!(p.focus.is_none());
        p.take(fields(&[(7, "orcs")]));
        assert_eq!(p.held.as_ref().unwrap().1.input.text(), "orcs");
        p.take(fields(&[]));
        assert!(p.held.is_none());
    }

    #[test]
    fn the_keys_given_again_take_no_letter() {
        let mut p = pane();
        p.press("", 12.0, 2.5);
        p.focus.as_mut().unwrap().input.set("orcs");
        p.seq = 1;
        p.take(Panel::Focus("b".into(), 7, false));
        assert_eq!(p.focus.as_ref().unwrap().input.text(), "orcs");
        p.heard = 1;
        p.take(Panel::Focus("b".into(), 7, false));
        assert_eq!(p.focus.as_ref().unwrap().input.text(), "orc");
    }

    #[test]
    fn a_late_answer_does_not_undo_typing() {
        let mut p = pane();
        p.press("", 12.0, 2.5);
        p.focus.as_mut().unwrap().input.insert("s");
        p.seq = 2;
        let said = |v: &str| vec![Field(7, 2.0, 1.0, 5.0, v.into(), "".into(), 9, 0, 0, vec![], None)];
        p.take(Panel::Fields("b".into(), 1, said("orc")));
        assert_eq!(p.focus.as_ref().unwrap().input.text(), "orcs");
        p.take(Panel::Fields("b".into(), 2, said("")));
        assert_eq!(p.focus.as_ref().unwrap().input.text(), "");
        p.take(Panel::Fields("b".into(), 2, vec![]));
        assert!(p.focus.is_none());
    }
}
