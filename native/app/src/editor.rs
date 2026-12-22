//! A text MUME gives to edit or read: many lines, wrapped, with selection
//! and undo. `Editor` is pure but for `draw`.

use crate::gfx::{Gfx, rgb};
use crate::model::TRUECOLOR;
use crate::output::wrap;
use winit::keyboard::{Key, ModifiersState, NamedKey};

pub struct Editor {
    pub key: String,
    text: Vec<char>,
    caret: usize,
    anchor: Option<usize>,
    /// The column up and down keep to.
    col: Option<usize>,
    /// The first row in view; none: where the caret is.
    first: usize,
    follow: bool,
    undo: Vec<(Vec<char>, usize)>,
    redo: Vec<(Vec<char>, usize)>,
    /// The last change was typing: the next letter joins it.
    typing: bool,
    pub read_only: bool,
    changed: bool,
    /// Escape was pressed once with changes in the text.
    sure: bool,
    state: String,
    note: String,
    cols: usize,
    rows: usize,
}

#[derive(Debug, PartialEq)]
pub enum Does {
    Nothing,
    Send,
    Close,
    Copy(String),
    Paste,
}

impl Editor {
    pub fn new(key: String, text: &str, read_only: bool) -> Editor {
        let text = text.chars().map(|c| if c == '\t' { ' ' } else { c }).collect();
        Editor { key, text, caret: 0, anchor: None, col: None, first: 0, follow: true, undo: vec![], redo: vec![], typing: false, read_only, changed: false, sure: false, state: "open".into(), note: String::new(), cols: 80, rows: 24 }
    }
    pub fn text(&self) -> String {
        self.text.iter().collect()
    }
    pub fn set_state(&mut self, state: String, note: String) {
        (self.state, self.note) = (state, note);
    }

    /// Every row on the screen as `[start, end)` of the text.
    fn lay(&self) -> Vec<(usize, usize)> {
        let mut out = vec![];
        let mut at = 0;
        for l in self.text.split(|c| *c == '\n') {
            out.extend(wrap(l, self.cols).into_iter().map(|(a, b)| (at + a, at + b)));
            at += l.len() + 1;
        }
        out
    }
    fn row_of(lay: &[(usize, usize)], at: usize) -> usize {
        lay.iter().rposition(|r| r.0 <= at).unwrap_or(0)
    }

    fn selection(&self) -> Option<(usize, usize)> {
        let a = self.anchor?;
        (a != self.caret).then(|| (a.min(self.caret), a.max(self.caret)))
    }
    fn go(&mut self, to: usize, select: bool) {
        self.anchor = if select { self.anchor.or(Some(self.caret)) } else { None };
        self.caret = to.min(self.text.len());
        self.typing = false;
        self.follow = true;
        self.col = None;
    }
    fn vertical(&mut self, by: isize, select: bool) {
        let lay = self.lay();
        let row = Self::row_of(&lay, self.caret);
        let col = self.col.unwrap_or(self.caret - lay[row].0);
        let to = (row as isize + by).clamp(0, lay.len() as isize - 1) as usize;
        self.go((lay[to].0 + col).min(lay[to].1), select);
        self.col = Some(col);
    }
    fn word(&self, dir: i32) -> usize {
        let mut i = self.caret;
        let space = |c: char| c.is_whitespace();
        if dir < 0 {
            while i > 0 && space(self.text[i - 1]) { i -= 1 }
            while i > 0 && !space(self.text[i - 1]) { i -= 1 }
        } else {
            while i < self.text.len() && space(self.text[i]) { i += 1 }
            while i < self.text.len() && !space(self.text[i]) { i += 1 }
        }
        i
    }

    /// Replaces `[a, b)`; `typing` joins letters into one step of undo.
    fn change(&mut self, a: usize, b: usize, s: &str, typing: bool) {
        if self.read_only || self.state == "sending" {
            return;
        }
        if !(typing && self.typing) {
            self.undo.push((self.text.clone(), self.caret));
            if self.undo.len() > 200 {
                self.undo.remove(0);
            }
        }
        self.redo.clear();
        let new: Vec<char> = s.chars().filter(|c| *c == '\n' || !c.is_control()).collect();
        self.caret = a + new.len();
        self.text.splice(a..b, new);
        self.anchor = None;
        self.col = None;
        (self.typing, self.changed, self.sure, self.follow) = (typing, true, false, true);
        self.note.clear();
    }
    pub fn insert(&mut self, s: &str, typing: bool) {
        let (a, b) = self.selection().unwrap_or((self.caret, self.caret));
        self.change(a, b, s, typing);
    }
    fn erase(&mut self, to: usize) {
        let (a, b) = self.selection().unwrap_or((to.min(self.caret), to.max(self.caret)));
        if a < b {
            self.change(a, b, "", false);
        }
    }
    fn step(&mut self, back: bool) {
        let (from, to) = if back { (&mut self.undo, &mut self.redo) } else { (&mut self.redo, &mut self.undo) };
        if let Some((text, caret)) = from.pop() {
            to.push((std::mem::replace(&mut self.text, text), self.caret));
            (self.caret, self.anchor, self.typing, self.follow) = (caret, None, false, true);
        }
    }

    /// Escape, or the window's own cross: changes are thrown away only the second time.
    pub fn close(&mut self) -> Does {
        if self.changed && !self.sure && self.state != "disconnected" {
            self.sure = true;
            self.note = "The text is changed. Esc again throws it away, Ctrl+S sends it.".into();
            return Does::Nothing;
        }
        Does::Close
    }

    pub fn press(&mut self, mods: ModifiersState, key: &Key, text: Option<&str>) -> Does {
        let (ctrl, shift) = (mods.control_key(), mods.shift_key());
        match key {
            Key::Named(k) => match k {
                NamedKey::Escape => return self.close(),
                NamedKey::Enter if ctrl => return self.send(),
                NamedKey::Enter => self.insert("\n", false),
                NamedKey::Space => self.insert(" ", true),
                NamedKey::Tab => self.insert("  ", false),
                NamedKey::Backspace => self.erase(if ctrl { self.word(-1) } else { self.caret.saturating_sub(1) }),
                NamedKey::Delete => self.erase(if ctrl { self.word(1) } else { (self.caret + 1).min(self.text.len()) }),
                NamedKey::ArrowLeft => self.go(if ctrl { self.word(-1) } else { self.caret.saturating_sub(1) }, shift),
                NamedKey::ArrowRight => self.go(if ctrl { self.word(1) } else { self.caret + 1 }, shift),
                NamedKey::ArrowUp => self.vertical(-1, shift),
                NamedKey::ArrowDown => self.vertical(1, shift),
                NamedKey::PageUp => self.vertical(1 - self.rows as isize, shift),
                NamedKey::PageDown => self.vertical(self.rows as isize - 1, shift),
                NamedKey::Home | NamedKey::End => {
                    let lay = self.lay();
                    let (a, b) = lay[Self::row_of(&lay, self.caret)];
                    let to = match (k, ctrl) {
                        (NamedKey::Home, true) => 0,
                        (NamedKey::Home, _) => a,
                        (_, true) => self.text.len(),
                        _ => b,
                    };
                    self.go(to, shift);
                }
                _ => {}
            },
            Key::Character(c) if ctrl => match c.to_lowercase().as_str() {
                "s" => return self.send(),
                "a" => {
                    self.go(self.text.len(), false);
                    self.anchor = Some(0);
                }
                "z" => self.step(!shift),
                "y" => self.step(false),
                "v" => return Does::Paste,
                "c" | "x" => {
                    if let Some((a, b)) = self.selection() {
                        let s = self.text[a..b].iter().collect();
                        if c.eq_ignore_ascii_case("x") {
                            self.erase(a);
                        }
                        return Does::Copy(s);
                    }
                }
                _ => {}
            },
            _ => {
                if let Some(t) = text.filter(|_| !mods.alt_key()) {
                    self.insert(t, true);
                }
            }
        }
        Does::Nothing
    }
    fn send(&self) -> Does {
        if self.read_only || self.state != "open" { Does::Nothing } else { Does::Send }
    }

    pub fn wheel(&mut self, rows: isize) {
        let most = self.lay().len().saturating_sub(self.rows) as isize;
        self.first = (self.first as isize + rows).clamp(0, most) as usize;
        self.follow = false;
    }
    /// The mouse at a column and row of the window.
    pub fn point(&mut self, x: f32, y: f32, select: bool) {
        let lay = self.lay();
        let row = (self.first as f32 + y.floor()).max(0.0) as usize;
        let (a, b) = lay[row.min(lay.len() - 1)];
        self.go((a + (x - 1.0).round().max(0.0) as usize).min(b), select);
    }

    pub fn draw(&mut self, g: &mut Gfx, w: f32, h: f32) {
        let (cw, ch) = (g.cell.w, g.cell.h);
        self.cols = ((w / cw) as usize).saturating_sub(2).max(1);
        self.rows = ((h / ch) as usize).saturating_sub(2).max(1);
        let lay = self.lay();
        let row = Self::row_of(&lay, self.caret);
        if self.follow {
            self.first = self.first.min(row).max((row + 1).saturating_sub(self.rows));
        }
        let ink = |v: u32| rgb(TRUECOLOR | v, 0);
        for (i, (a, b)) in lay.iter().enumerate().skip(self.first).take(self.rows) {
            let y = (i - self.first) as f32 * ch;
            if let Some((s, e)) = self.selection() {
                let (s, e) = (s.clamp(*a, *b), e.clamp(*a, *b));
                g.rect((1 + s - a) as f32 * cw, y, (e - s) as f32 * cw, ch, ink(0x30507a));
            }
            for (n, c) in self.text[*a..*b].iter().enumerate() {
                g.char((1 + n) as f32 * cw, y, *c, false, ink(0xc0c0c0));
            }
            if i == row && !self.read_only {
                g.rect((1 + self.caret - a) as f32 * cw, y, (cw / 6.0).ceil(), ch, ink(0xf6b345));
            }
        }
        let y = h - (1.25 * ch).round();
        g.rect(0.0, y - (0.25 * ch).round(), w, 1.0, ink(0x606060));
        let (say, col) = match (self.state.as_str(), self.note.as_str()) {
            ("sending", _) => ("Sending to MUME…", 0x808080),
            ("disconnected", _) => ("Disconnected: MUME no longer waits for this text. Ctrl+A and Ctrl+C copy it.", 0xd4a04e),
            (_, "") if self.read_only => ("Esc closes", 0x808080),
            (_, "") => ("Ctrl+S sends · Esc cancels · Ctrl+Z undoes", 0x808080),
            (_, note) => (note, 0xd4a04e),
        };
        for (n, c) in say.chars().take(self.cols).enumerate() {
            g.char((1 + n) as f32 * cw, y, c, false, ink(col));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn key(e: &mut Editor, k: NamedKey, mods: ModifiersState) -> Does {
        e.press(mods, &Key::Named(k), None)
    }

    #[test]
    fn typing_is_undone_in_one_step_and_redone() {
        let mut e = Editor::new("e".into(), "one\ntwo", false);
        key(&mut e, NamedKey::ArrowDown, ModifiersState::empty());
        for c in ["a", "b"] {
            e.press(ModifiersState::empty(), &Key::Character(c.into()), Some(c));
        }
        assert_eq!(e.text(), "one\nabtwo");
        let z = |e: &mut Editor, m| e.press(m, &Key::Character("z".into()), None);
        z(&mut e, ModifiersState::CONTROL);
        assert_eq!(e.text(), "one\ntwo");
        z(&mut e, ModifiersState::CONTROL | ModifiersState::SHIFT);
        assert_eq!(e.text(), "one\nabtwo");
    }

    #[test]
    fn up_and_down_keep_the_column_through_wrapped_rows() {
        let mut e = Editor::new("e".into(), "aaaa bbbb\nc\ndddddd", false);
        e.cols = 5;
        e.go(3, false);
        let mut at = vec![];
        for _ in 0..3 {
            key(&mut e, NamedKey::ArrowDown, ModifiersState::empty());
            at.push(e.caret);
        }
        assert_eq!(at, [8, 11, 15]);
    }

    #[test]
    fn escape_asks_once_when_the_text_is_changed() {
        let mut e = Editor::new("e".into(), "x", false);
        assert_eq!(key(&mut e, NamedKey::Escape, ModifiersState::empty()), Does::Close);
        e.insert("y", true);
        assert_eq!(key(&mut e, NamedKey::Escape, ModifiersState::empty()), Does::Nothing);
        assert_eq!(key(&mut e, NamedKey::Escape, ModifiersState::empty()), Does::Close);
        let mut e = Editor::new("v".into(), "x", true);
        e.insert("y", true);
        assert_eq!(e.text(), "x");
    }
}
