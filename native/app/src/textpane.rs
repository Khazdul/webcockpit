//! The game window: the output with the web client's split scrollback
//! (ADR 0117: scrolled back, the live tail stays below a divider) and a mouse
//! selection that is copied when the button comes up.

use crate::full::Ages;
use crate::gfx::{Cell, Gfx, rgb};
use crate::look;
use crate::model::*;
use crate::output::{Output, Row, wrap};

/// What is selected is inverse.
const SELECTED: u32 = look::FG;
/// The live part's share of the rows, until the divider is dragged.
const SPLIT_SHARE: f32 = 0.3;

/// A place in the output: line number and character.
type At = (u64, usize);
/// From the pane's top, px, where a drag begins to scroll.
const EDGE: f32 = 3.0;

/// A line's number, and which of its links.
pub type Link = (u64, usize);

#[derive(Clone, Copy, PartialEq, Debug)]
enum Half {
    Main,
    Tail,
}

#[derive(Default)]
pub struct TextPane {
    pub out: Output,
    /// The top row while scrolled back.
    top: Option<At>,
    /// Lines that have come since.
    new: usize,
    sel: Option<(At, At)>,
    /// The half a drag began in; it stays there.
    drag: Option<Half>,
    /// What the press took, a word or a line of it: a drag goes on by such.
    grain: u32,
    first: (At, At),
    /// The mouse, over the game's text; the link it is on, and the one it pressed.
    mouse: Option<(f32, f32)>,
    pub hover: Option<Link>,
    pressed: Option<Link>,
    /// Some line has a link: only then is any of it looked for.
    linked: bool,
    /// Ctrl+F: what is looked for, in small letters, and the match that is shown.
    find: Vec<char>,
    hit: Option<At>,
    /// The live part, dragged.
    pub share: Option<f32>,
    /// The pane's top.
    y: f32,
    /// The divider's top and the pane's bottom, px, and whether it is held.
    rule: (f32, f32),
    pub rule_held: bool,
    /// The rows as last drawn, with their y.
    drawn: Vec<(f32, Row, Half)>,
    cols: usize,
    rows: usize,
    cell: (f32, f32),
    /// The text's left edge.
    pad: f32,
    /// Of a played run: it scrolls whole, and has a cursor line in this colour.
    pub band: Option<u32>,
    /// It lies over the map (full.rs): its lines are shaded, and go when they have been read.
    pub veil: Option<Ages>,
    /// So many of the drawn rows have gone.
    gone: usize,
    mark: Option<u64>,
}

impl TextPane {
    pub fn line(&mut self, line: Line, local: bool) {
        self.out.push(line, local);
        if self.top.is_some() {
            self.new += 1;
        }
    }

    /// Looks for `term` from the newest text up; '' ends it. Gives which match it is on, and of how many.
    pub fn look_for(&mut self, term: &str) -> (usize, usize) {
        self.find = term.chars().map(small).collect();
        self.hit = None;
        self.sel = None;
        self.look_on(true)
    }

    /// To the next match, older or newer, and round at the end.
    pub fn look_on(&mut self, older: bool) -> (usize, usize) {
        if self.find.is_empty() {
            return (0, 0);
        }
        let hits: Vec<At> = (self.out.first()..=self.out.end())
            .filter_map(|n| Some((n, self.out.get(n)?)))
            .flat_map(|(n, l)| matches(&l.text, &self.find).into_iter().map(move |i| (n, i)))
            .collect();
        let i = match self.hit {
            _ if hits.is_empty() => {
                self.hit = None;
                return (0, 0);
            }
            None => hits.len() - 1,
            Some(at) if older => hits.partition_point(|h| *h < at).checked_sub(1).unwrap_or(hits.len() - 1),
            Some(at) => hits.partition_point(|h| *h <= at) % hits.len(),
        };
        let at = hits[i];
        self.hit = Some(at);
        self.sel = Some((at, (at.0, at.1 + self.find.len())));
        if !self.drawn.iter().any(|(_, r, _)| r.line == at.0 && r.start <= at.1 && at.1 < r.end.max(r.start + 1)) {
            // In the middle of the part that scrolls.
            let above = self.split().0;
            self.top = Some(self.out.step(at, -(above as isize / 2), self.cols));
            if self.out.down(self.top.unwrap(), self.cols, above + 1).len() <= above {
                self.to_tail();
            }
        }
        // (Counted from the newest, as it is gone through.)
        (hits.len() - i, hits.len())
    }

    pub fn links(&mut self, links: Vec<(u32, u32, String)>) {
        self.linked = true;
        self.out.links(links);
    }

    fn link_at(&self, x: f32, y: f32) -> Option<Link> {
        if !self.linked || x < self.pad {
            return None;
        }
        let (_, row, _) = self.drawn.iter().find(|r| y >= r.0 && y < r.0 + self.cell.1)?;
        let i = row.start + ((x - self.pad) / self.cell.0) as usize;
        let links = &self.out.get(row.line)?.links;
        links.iter().position(|l| i < row.end && (l.0 as usize..l.1 as usize).contains(&i)).map(|n| (row.line, n))
    }
    pub fn address(&self, (line, n): Link) -> Option<&str> {
        self.out.get(line)?.links.get(n).map(|l| l.2.as_str())
    }
    /// The mouse is there, or not over the text; true when it is on another link than it was.
    pub fn point(&mut self, mouse: Option<(f32, f32)>) -> bool {
        self.mouse = mouse;
        let on = mouse.filter(|_| self.drag.is_none()).and_then(|(x, y)| self.link_at(x, y));
        std::mem::replace(&mut self.hover, on) != on
    }

    /// More at the end of an older line: its places stay what they were.
    pub fn append(&mut self, id: u32, more: Line, links: Vec<(u32, u32, String)>) {
        self.linked |= !links.is_empty();
        self.out.append(id, more, links);
    }

    /// A line of ours after an older one: what is in view keeps its place.
    pub fn after(&mut self, id: u32, line: Line) {
        let Some(n) = self.out.after(id, line) else { return };
        let move_on = |at: &mut At| {
            if at.0 >= n {
                at.0 += 1;
            }
        };
        self.top.iter_mut().for_each(move_on);
        for (a, b) in self.sel.iter_mut() {
            move_on(a);
            move_on(b);
        }
        move_on(&mut self.first.0);
        move_on(&mut self.first.1);
    }

    /// Rows above the divider, and the live rows below it.
    fn split(&self) -> (usize, usize) {
        if self.band.is_some() {
            return (self.rows, 0);
        }
        let want = (self.share.unwrap_or(SPLIT_SHARE) * self.rows as f32).round() as usize;
        let tail = want.max(2).min(self.rows.saturating_sub(3));
        (self.rows.saturating_sub(tail + 1), tail)
    }

    /// The mouse is on the divider.
    pub fn on_rule(&self, y: f32) -> bool {
        self.top.is_some() && y >= self.rule.0 && y < self.rule.0 + self.cell.1
    }
    /// The divider was dragged to `y`.
    pub fn drag_rule(&mut self, y: f32) {
        self.share = Some(((self.rule.1 - y) / self.cell.1 / self.rows as f32).clamp(0.02, 0.95));
    }

    pub fn scrolled(&self) -> bool {
        self.top.is_some()
    }

    pub fn to_tail(&mut self) {
        // (A drag goes on in what is there.)
        self.drag = self.drag.map(|_| Half::Tail);
        self.top = None;
        self.new = 0;
    }

    pub fn page(&mut self, up: bool) {
        // One row of context stays, as on the web.
        let n = self.split().0.saturating_sub(1).max(1) as isize;
        self.scroll(if up { -n } else { n });
    }

    /// Scrolls by rows, up when negative; at the end the split closes.
    pub fn scroll(&mut self, by: isize) {
        if by == 0 || (by > 0 && self.top.is_none()) {
            return;
        }
        let (above, _) = self.split();
        let from = match self.top {
            Some(t) => t,
            None => match self.out.view(self.out.end(), 0, self.cols, self.rows).first() {
                // Opening leaves the top row where it is.
                Some(r) => (r.line, r.start),
                None => return,
            },
        };
        let to = self.out.step(from, by, self.cols);
        if by > 0 && self.out.down(to, self.cols, above + 1).len() <= above {
            return self.to_tail();
        }
        if by < 0 && self.top.is_none() && to == from {
            return; // nothing above
        }
        if self.top.is_none() && self.drag.is_some() {
            self.drag = Some(Half::Main);
        }
        self.top = Some(to);
    }

    /// Over the map only the letters are the text's, and all of it while it is scrolled back.
    pub fn takes(&self, x: f32, y: f32) -> bool {
        if self.top.is_some() {
            return y >= self.y && x >= self.pad - self.cell.0 && x < self.pad + (self.cols + 1) as f32 * self.cell.0;
        }
        let row = self.drawn.iter().skip(self.gone).find(|r| y >= r.0 && y < r.0 + self.cell.1);
        row.is_some_and(|(_, r, _)| x >= self.pad && x < self.pad + (r.end - r.start) as f32 * self.cell.0)
    }

    /// The end of it, for a picture.
    pub fn last_of_it(&self) -> TextPane {
        self.last_rows(self.rows.max(1) + 1)
    }
    pub fn last_rows(&self, n: usize) -> TextPane {
        TextPane { out: self.out.last(n), band: self.band, ..TextPane::default() }
    }

    // ------------------------------------------ the cursor line of a played run

    fn last(&self) -> Option<u64> {
        let end = self.out.end();
        let open = self.out.get(end).is_some_and(|l| !l.text.is_empty());
        if open { Some(end) } else { end.checked_sub(1).filter(|n| *n >= self.out.first()) }
    }
    /// Moves it; what `UiEvent::Marked` tells of where it is now.
    pub fn set_mark(&mut self, m: Mark) -> Option<Option<f64>> {
        let last = self.last();
        self.mark = match m {
            Mark::Off => None,
            Mark::End => last,
            Mark::By(n) => {
                let from = self.mark.or(last)?.max(self.out.first());
                Some(from.saturating_add_signed(n.into()).clamp(self.out.first(), last?))
            }
        };
        if m == Mark::End || self.mark == last || m == Mark::Off {
            self.to_tail();
        } else if self.mark.is_some() {
            self.show_mark();
        }
        self.marked()
    }
    /// A click on a line puts it there, once there is one.
    pub fn mark_at(&mut self, y: f32) -> Option<Option<f64>> {
        self.mark?;
        self.mark = Some(self.at(0.0, y, None)?.0.0);
        self.marked()
    }
    fn marked(&self) -> Option<Option<f64>> {
        let n = self.mark?;
        Some(if Some(n) == self.last() { None } else { self.out.get(n).map(|l| l.at) })
    }
    /// Scrolls no more than it must for all of that line's rows to be seen.
    fn show_mark(&mut self) {
        let (Some(n), Some(first), Some(end)) = (self.mark, self.drawn.first(), self.drawn.last()) else { return };
        let rows = self.out.get(n).map_or(vec![], |l| wrap(&l.text, self.cols));
        let (Some(a), Some(b)) = (rows.first(), rows.last()) else { return };
        if (n, a.0) < (first.1.line, first.1.start) {
            self.top = Some((n, a.0));
        } else if (n, b.0) > (end.1.line, end.1.start) {
            self.top = Some(self.out.step((n, b.0), 1 - self.rows as isize, self.cols));
        }
    }

    /// Rows a drag scrolls now: it is held at the edge of its half, or past
    /// it, further when it is further out. (At the edge of the screen the mouse gets no further.)
    pub fn pull(&self) -> isize {
        let (Some((_, y)), Some(half)) = (self.mouse, self.drag) else { return 0 };
        let far = |px: f32| 1 + (px / self.cell.1).clamp(0.0, 9.0) as isize;
        match half {
            // The live part of an open split stands still.
            Half::Tail if self.top.is_some() => 0,
            _ if y < self.y + EDGE => -far(self.y - y),
            Half::Main if y >= self.rule.0 => far(y - self.rule.0),
            _ => 0,
        }
    }

    /// The row under `y`, and the character at `x`.
    fn at(&self, x: f32, y: f32, half: Option<Half>) -> Option<(At, Half)> {
        let mut rows = self.drawn.iter().filter(|r| half.is_none_or(|h| h == r.2));
        let first = rows.clone().next()?;
        let (_, row, h) = if y < first.0 { first } else { rows.rfind(|r| r.0 <= y)? };
        let col = ((x - self.pad) / self.cell.0).round().max(0.0) as usize;
        Some(((row.line, (row.start + col).min(row.end)), *h))
    }

    /// A press: `clicks` 2 takes the word, 3 the line.
    pub fn press(&mut self, x: f32, y: f32, clicks: u32) {
        self.sel = None;
        self.pressed = self.link_at(x, y).filter(|_| clicks == 1);
        let Some((at, half)) = self.at(x, y, None) else { return };
        self.drag = Some(half);
        self.grain = clicks;
        self.first = self.taken(at, x);
        self.sel = Some(self.first);
    }

    /// The character's place, or the word or the line it is in, as the press was.
    fn taken(&self, at: At, x: f32) -> (At, At) {
        let Some(line) = self.out.get(at.0) else { return (at, at) };
        match self.grain {
            1 => (at, at),
            2 => {
                let i = (((x - self.pad) / self.cell.0).max(0.0) as usize + at.1).saturating_sub(((x - self.pad) / self.cell.0).round().max(0.0) as usize);
                let word = |c: &char| c.is_alphanumeric() || *c == '_' || *c == '\'';
                let a = line.text[..i.min(line.text.len())].iter().rposition(|c| !word(c)).map_or(0, |p| p + 1);
                let b = line.text[a.max(i).min(line.text.len())..].iter().position(|c| !word(c)).map_or(line.text.len(), |p| p + i);
                ((at.0, a), (at.0, b.max(a)))
            }
            _ => ((at.0, 0), (at.0, line.text.len())),
        }
    }

    pub fn dragging(&self) -> bool {
        self.drag.is_some()
    }

    /// True when something changed.
    pub fn drag(&mut self, x: f32, y: f32) -> bool {
        self.mouse = Some((x, y));
        let (Some(half), Some(was)) = (self.drag, self.sel) else { return false };
        let Some((to, _)) = self.at(x, y, Some(half)) else { return false };
        let sel = if self.grain == 1 {
            (was.0, to)
        } else {
            let (a, b) = self.taken(to, x);
            (self.first.0.min(a), self.first.1.max(b))
        };
        self.sel = Some(sel);
        sel != was
    }

    /// The button came up: the selected text, if any.
    pub fn release(&mut self) -> Option<String> {
        self.drag.take()?;
        let (a, b) = self.range()?;
        let mut s = String::new();
        for n in a.0..=b.0 {
            let Some(l) = self.out.get(n) else { continue };
            let from = if n == a.0 { a.1 } else { 0 };
            let to = if n == b.0 { b.1 } else { l.text.len() };
            if n > a.0 {
                s.push('\n');
            }
            s.extend(l.text.get(from..to.min(l.text.len())).unwrap_or(&[]));
        }
        Some(s)
    }

    /// After `release` gave nothing: the address of the link that was clicked.
    pub fn clicked(&mut self, x: f32, y: f32) -> Option<String> {
        let on = self.pressed.take().filter(|p| self.range().is_none() && self.link_at(x, y) == Some(*p))?;
        self.address(on).map(str::to_string)
    }

    fn range(&self) -> Option<(At, At)> {
        let (a, b) = self.sel?;
        (a != b).then(|| (a.min(b), a.max(b)))
    }

    /// The divider of a split.
    fn draw_rule(&self, g: &mut Gfx, y: f32) {
        let n = match self.new {
            0 => "scrolled".into(),
            1 => "1 new line".into(),
            n => format!("{n} new lines"),
        };
        let (rule, text) = (TRUECOLOR | 0xa8a8a8, TRUECOLOR | 0xbcbcbc);
        let mut col = 0;
        for (s, c) in [("━━ ", rule), (&n, text), (" ━━ ", rule), ("PgDn / Esc to return", text), (" ", rule), (&"━".repeat(self.cols), rule)] {
            for ch in s.chars().take(self.cols.saturating_sub(col)) {
                g.char(self.pad + col as f32 * self.cell.0, y, ch, 0, rgb(c, 0));
                col += 1;
            }
        }
    }

    /// Each row that was drawn last: the y of its middle and where its text ends, px.
    pub fn reach(&self) -> impl Iterator<Item = [f32; 2]> {
        self.drawn.iter().filter_map(|(y, r, _)| {
            let text = &self.out.get(r.line)?.text[r.start..r.end];
            let n = text.iter().rposition(|c| *c != ' ').map_or(0, |i| i + 1);
            Some([y + self.cell.1 / 2.0, self.pad + n as f32 * self.cell.0])
        })
    }

    /// Draws into the rectangle; text grows from the bottom.
    pub fn draw(&mut self, g: &mut Gfx, x: f32, y: f32, w: f32, h: f32) {
        let Cell { w: cw, h: ch, .. } = g.cell;
        self.pad = x;
        self.y = y;
        self.cell = (cw, ch);
        self.cols = (w / cw).max(1.0) as usize;
        self.rows = (h / ch).max(1.0) as usize;
        self.drawn.clear();
        let mut live = self.rows;
        if let Some(top) = self.top {
            if self.veil.is_some() {
                let [red, green, blue, _] = rgb(look::BG, 0);
                g.rect(x - cw, y - ch * 0.4, w + 2.0 * cw, h + ch * 0.8, [red, green, blue, 0.86]);
            }
            let (above, tail) = self.split();
            live = tail;
            let top = self.out.clamp(top);
            self.top = Some(top);
            let y0 = y + h - self.rows as f32 * ch;
            for (i, r) in self.out.down(top, self.cols, above).into_iter().enumerate() {
                self.drawn.push(((y0 + i as f32 * ch).round(), r, Half::Main));
            }
            let rule_y = (y0 + above as f32 * ch).round();
            self.rule = (rule_y, y + h);
            if self.band.is_none() {
                self.draw_rule(g, rule_y);
            }
        }
        let view = self.out.view(self.out.end(), 0, self.cols, live);
        let y0 = y + h - view.len() as f32 * ch;
        for (i, r) in view.into_iter().enumerate() {
            self.drawn.push(((y0 + i as f32 * ch).round(), r, Half::Tail));
        }
        if self.linked {
            self.point(self.mouse); // the text moves under it
        }
        let sel = self.range();
        let whole = g.fade;
        let shares = self.veil.as_mut().map(|v| {
            let lines: Vec<u64> = self.drawn.iter().map(|r| r.1.line).collect();
            v.of(&lines, 4, self.top.is_some() || self.drag.is_some())
        });
        self.gone = shares.as_ref().map_or(0, |s| s.iter().take_while(|s| **s <= 0.01).count());
        for (i, (y, r, _)) in self.drawn.iter().enumerate() {
            if let Some(s) = &shares {
                // (The upper ones are dimmer.)
                let up = if self.top.is_some() { 0.0 } else { (self.drawn.len() - 1 - i) as f32 / self.rows as f32 };
                g.fade = whole * s[i] * (1.0 - 0.55 * up * up);
                if g.fade <= 0.01 {
                    continue;
                }
                if let Some(line) = self.out.get(r.line).filter(|_| self.top.is_none()) {
                    shadow(g, line, r, self.pad, *y);
                }
            }
            if let Some(c) = self.band.filter(|_| self.mark == Some(r.line)) {
                g.rect(x, *y, w, ch, rgb(TRUECOLOR | c, 0));
            }
            if let Some((a, b)) = sel
                && let Some(line) = self.out.get(r.line)
            {
                let from = if r.line < a.0 { usize::MAX } else if r.line == a.0 { a.1 } else { 0 }.max(r.start);
                let to = if r.line > b.0 { 0 } else if r.line == b.0 { b.1 } else { line.text.len() }.min(r.end);
                draw_row(g, line, r, self.pad, *y);
                if from < to {
                    g.rect(self.pad + (from - r.start) as f32 * cw, *y, (to - from) as f32 * cw, ch, rgb(SELECTED, 0));
                    draw_part(g, line, r, from, to, self.pad, *y, false);
                }
            } else if let Some(line) = self.out.get(r.line) {
                draw_row(g, line, r, self.pad, *y);
            }
            if !self.find.is_empty()
                && let Some(line) = self.out.get(r.line)
            {
                for i in matches(&line.text, &self.find).into_iter().filter(|i| self.hit != Some((r.line, *i))) {
                    let (a, b) = (i.max(r.start), (i + self.find.len()).min(r.end));
                    if a < b {
                        g.rect(self.pad + (a - r.start) as f32 * cw, *y, (b - a) as f32 * cw, ch, [1.0, 0.7, 0.25, 0.35]);
                    }
                }
            }
            for (n, l) in self.out.get(r.line).map_or(&[][..], |l| &l.links).iter().enumerate() {
                let (a, b) = ((l.0 as usize).max(r.start), (l.1 as usize).min(r.end));
                let (from, line) = (self.pad + a.saturating_sub(r.start) as f32 * cw, (ch / 20.0).ceil());
                let (at, w) = (*y + ch - (ch / 12.0).ceil(), b.saturating_sub(a) as f32 * cw);
                if self.hover == Some((r.line, n)) {
                    g.rect(from, at, w, line, rgb(look::FG, 0));
                } else {
                    let [red, green, blue, _] = rgb(look::FG, 0);
                    let dots = (w / (3.0 * line)) as usize;
                    (0..dots).for_each(|i| g.rect(from + i as f32 * 3.0 * line, at, line, line, [red, green, blue, 0.6]));
                }
            }
        }
        g.fade = whole;
    }
}

fn small(c: char) -> char {
    if c.is_ascii() { c.to_ascii_lowercase() } else { c.to_lowercase().next().unwrap_or(c) }
}
/// Where `find` (small letters) begins in a text; matches do not overlap.
fn matches(text: &[char], find: &[char]) -> Vec<usize> {
    let mut out = vec![];
    let mut i = 0;
    while !find.is_empty() && i + find.len() <= text.len() {
        if text[i..].iter().zip(find).all(|(c, f)| small(*c) == *f) {
            out.push(i);
            i += find.len();
        } else {
            i += 1;
        }
    }
    out
}

/// The dark round a row's letters, so that they are read on any map.
fn shadow(g: &mut Gfx, line: &Line, r: &Row, x: f32, y: f32) {
    let page = rgb(look::BG, 0);
    // (Dark letters, on a light page, stand on its light.)
    let color = if page[0] + page[1] + page[2] > 1.5 { [page[0], page[1], page[2], 0.5] } else { [0.02, 0.015, 0.01, 0.5] };
    let (cw, d) = (g.cell.w, (g.cell.scale * 1.1).round().max(1.0));
    for i in r.start..r.end {
        let (px, bold) = (x + (i - r.start) as f32 * cw, line.runs.iter().find(|q| i >= q.start as usize && i < q.end as usize).map_or(0, |q| q.flags));
        for (dx, dy) in [(-d, 0.0), (d, 0.0), (0.0, -d), (0.0, d), (d, d)] {
            g.char(px + dx, y + dy, line.text[i], bold, color);
        }
    }
}

fn draw_row(g: &mut Gfx, line: &Line, r: &Row, x: f32, y: f32) {
    draw_part(g, line, r, r.start, r.end, x, y, true);
}

/// Characters `[from, to)` of a row; without `fill` they are selected: in the background's colour.
#[allow(clippy::too_many_arguments)]
fn draw_part(g: &mut Gfx, line: &Line, r: &Row, from: usize, to: usize, x: f32, y: f32, fill: bool) {
    let Cell { w: cw, h: ch, .. } = g.cell;
    let mut run = 0;
    for i in from..to {
        while line.runs.get(run).is_some_and(|q| q.end as usize <= i) {
            run += 1;
        }
        let q = line.runs.get(run).filter(|q| q.start as usize <= i);
        let px = x + (i - r.start) as f32 * cw;
        let (mut fg, mut bg, flags) = q.map_or((NONE, NONE, 0), |q| (q.fg, q.bg, q.flags));
        fg = look::bold(fg, flags);
        if flags & INVERSE != 0 {
            (fg, bg) = (if bg == NONE { look::BG } else { bg }, if fg == NONE { look::FG } else { fg });
        }
        if fill && bg != NONE {
            g.rect(px, y, cw, ch, rgb(bg, 0));
        }
        let col = rgb(if !fill { look::BG } else if fg == NONE { look::FG } else { fg }, 0);
        g.char(px, y, line.text[i], flags, col);
        if flags & UNDERLINE != 0 {
            g.rect(px, y + ch - (ch / 12.0).ceil(), cw, (ch / 20.0).ceil(), col);
        }
    }
}

impl Output {
    /// A place that has been trimmed away becomes the oldest line.
    fn clamp(&self, at: At) -> At {
        if at.0 < self.first() { (self.first(), 0) } else { at }
    }

    /// The place `by` rows from the row that holds `at`.
    fn step(&self, at: At, by: isize, cols: usize) -> At {
        let (mut line, ch) = self.clamp(at);
        let starts = |n: u64| self.get(n).map(|l| wrap(&l.text, cols)).unwrap_or(vec![(0, 0)]);
        let mut rows = starts(line);
        let mut i = rows.iter().rposition(|r| r.0 <= ch).unwrap_or(0) as isize + by;
        while i < 0 && line > self.first() {
            line -= 1;
            rows = starts(line);
            i += rows.len() as isize;
        }
        while i >= rows.len() as isize && line < self.end() {
            i -= rows.len() as isize;
            line += 1;
            rows = starts(line);
        }
        (line, rows[(i.max(0) as usize).min(rows.len() - 1)].0)
    }

    /// Up to `rows` rows from the row that holds `at`, downward.
    fn down(&self, at: At, cols: usize, rows: usize) -> Vec<Row> {
        let mut out = vec![];
        for n in at.0..=self.end() {
            let Some(l) = self.get(n) else { continue };
            if n == self.end() && l.text.is_empty() {
                break;
            }
            let all = wrap(&l.text, cols);
            let skip = if n == at.0 { all.iter().rposition(|r| r.0 <= at.1).unwrap_or(0) } else { 0 };
            for (start, end) in all.into_iter().skip(skip) {
                if out.len() == rows {
                    return out;
                }
                out.push(Row { line: n, start, end });
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 10 columns, 10 rows: 3 live, 6 above the divider when split.
    fn pane(lines: usize) -> TextPane {
        let mut p = TextPane { cols: 10, rows: 10, cell: (1.0, 1.0), ..TextPane::default() };
        for i in 0..lines {
            p.line(Line::plain(&format!("l{i} word"), NONE), false);
        }
        p
    }

    #[test]
    fn finds_from_the_newest_up_and_round() {
        let mut t = pane(100);
        t.line(Line::plain("An Orc hits you. The orc laughs.", NONE), false);
        for _ in 0..50 {
            t.line(Line::plain("rain", NONE), false);
        }
        assert_eq!(t.look_for("ORC"), (1, 2));
        assert_eq!(t.sel, Some(((100, 21), (100, 24))));
        assert!(t.scrolled());
        assert_eq!(t.look_on(true), (2, 2));
        assert_eq!(t.hit, Some((100, 3)));
        assert_eq!(t.look_on(true), (1, 2));
        assert_eq!(t.look_on(false), (2, 2));
        assert_eq!(t.look_for("nothing like it"), (0, 0));
        assert_eq!(t.look_for(""), (0, 0));
    }

    #[test]
    fn paging_up_opens_the_split_and_down_closes_it() {
        let mut p = pane(100);
        assert_eq!(p.split(), (6, 3));
        p.page(true);
        assert_eq!(p.top, Some((85, 0)));
        p.line(Line::plain("more", NONE), false);
        assert_eq!((p.top, p.new), (Some((85, 0)), 1));
        p.page(false);
        assert_eq!(p.top, Some((90, 0)));
        p.page(false);
        assert_eq!((p.top, p.new), (None, 0));
        // The top is the end of it, and a short text has nothing above.
        p.scroll(-1000);
        assert_eq!(p.top, Some((0, 0)));
        let mut p = pane(5);
        p.page(true);
        assert!(!p.scrolled());
    }

    #[test]
    fn a_played_run_has_a_cursor_line_and_no_split() {
        let mut p = pane(0);
        p.band = Some(0x303030);
        for i in 0..100 {
            p.out.now = f64::from(i);
            p.line(Line::plain(&format!("l{i} word"), NONE), false);
        }
        assert_eq!(p.split(), (10, 0));
        assert_eq!(p.mark_at(3.0), None); // none yet: a click sets none
        let drawn = |p: &mut TextPane| p.drawn = p.out.view(p.top.map_or(p.out.end(), |t| t.0 + 9), 0, 10, 10).into_iter().enumerate().map(|(i, r)| (i as f32, r, Half::Tail)).collect();
        drawn(&mut p);
        assert_eq!(p.set_mark(Mark::End), Some(None));
        assert_eq!((p.mark, p.top), (Some(99), None));
        assert_eq!(p.set_mark(Mark::By(-1)), Some(Some(98.0)));
        assert_eq!(p.top, None); // it is seen already
        assert_eq!(p.set_mark(Mark::By(-30)), Some(Some(68.0)));
        assert_eq!(p.top, Some((68, 0)));
        // Past the end is the last, in view again.
        assert_eq!(p.set_mark(Mark::By(500)), Some(None));
        assert_eq!((p.mark, p.top), (Some(99), None));
        assert_eq!(p.set_mark(Mark::Off), None);
        assert_eq!(p.mark, None);
    }

    #[test]
    fn a_drag_held_at_the_edge_scrolls() {
        let mut p = pane(100);
        p.cell = (10.0, 10.0);
        // As drawn: the last ten lines.
        p.drawn = p.out.view(p.out.end(), 0, 10, 10).into_iter().enumerate().map(|(i, r)| (i as f32 * 10.0, r, Half::Tail)).collect();
        p.press(20.0, 55.0, 1);
        assert_eq!(p.pull(), 0);
        p.drag(0.0, 25.0);
        assert_eq!(p.pull(), 0);
        p.drag(0.0, -15.0);
        assert_eq!(p.pull(), -2);
        p.scroll(p.pull());
        assert_eq!((p.top, p.drag), (Some((88, 0)), Some(Half::Main)));
        // As drawn then: six rows, the divider, three live.
        p.rule = (60.0, 100.0);
        p.drawn = p.out.down((88, 0), 10, 6).into_iter().enumerate().map(|(i, r)| (i as f32 * 10.0, r, Half::Main)).collect();
        assert!(p.drag(0.0, -15.0));
        assert_eq!(p.release().unwrap().lines().next(), Some("l88 word"));
        assert_eq!(p.pull(), 0);
        // Down again past the divider: the split closes, the drag goes on.
        p.press(0.0, 5.0, 1);
        p.drag(0.0, 75.0);
        assert_eq!(p.pull(), 2);
        p.scroll(6);
        assert_eq!((p.top, p.drag, p.pull()), (None, Some(Half::Tail), 0));
        // One that begins in the live part of an open split stays there.
        p.top = Some((50, 0));
        p.drag = Some(Half::Tail);
        p.mouse = Some((0.0, -50.0));
        assert_eq!(p.pull(), 0);
    }

    #[test]
    fn a_click_opens_a_link_and_a_drag_over_it_copies() {
        let mut p = pane(0);
        p.line(Line::plain("see here", NONE), false);
        p.links(vec![(4, 8, "https://mume.org".into())]);
        p.drawn = vec![(0.0, Row { line: 0, start: 0, end: 8 }, Half::Tail)];
        let mut click = |from: f32, to: f32, clicks| {
            p.press(from, 0.5, clicks);
            p.drag(to, 0.5);
            (p.release(), p.clicked(to, 0.5))
        };
        assert_eq!(click(5.2, 5.2, 1), (None, Some("https://mume.org".into())));
        assert_eq!(click(1.0, 1.0, 1), (None, None));
        assert_eq!(click(4.0, 8.0, 1), (Some("here".into()), None));
        assert_eq!(click(1.0, 5.0, 1).1, None);
        assert_eq!(click(5.2, 5.2, 2), (Some("here".into()), None));
        // A word stays whole when the mouse moves before the button is up, and a drag goes on by words.
        assert_eq!(click(5.2, 5.9, 2), (Some("here".into()), None));
        assert_eq!(click(5.2, 1.0, 2), (Some("see here".into()), None));
        assert_eq!(click(1.0, 6.0, 2), (Some("see here".into()), None));
        assert_eq!(click(1.0, 6.0, 3), (Some("see here".into()), None));
        assert!(p.point(Some((5.0, 0.5))) && p.hover == Some((0, 0)));
        assert!(!p.point(Some((6.0, 0.5))));
        assert!(p.point(None) && p.hover.is_none());
    }

    #[test]
    fn a_drag_stays_in_its_half_and_gives_the_text() {
        let mut p = pane(3);
        let row = |line, y, half| (y, Row { line, start: 0, end: 7 }, half);
        p.drawn = vec![row(0, 0.0, Half::Main), row(1, 1.0, Half::Main), row(2, 3.0, Half::Tail)];
        p.press(3.0, 0.5, 1);
        assert!(p.drag(2.0, 3.5));
        assert_eq!(p.release().as_deref(), Some("word\nl1"));
        p.press(1.0, 3.5, 1);
        p.drag(0.0, 0.5);
        assert_eq!(p.release().as_deref(), Some("l"));
        p.press(4.6, 0.5, 2);
        assert_eq!(p.release().as_deref(), Some("word"));
        p.press(4.6, 0.5, 3);
        assert_eq!(p.release().as_deref(), Some("l0 word"));
        p.press(4.0, 0.5, 1);
        assert_eq!(p.release(), None);
    }
}
