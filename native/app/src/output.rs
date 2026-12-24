//! The game output: scrollback, word wrap, what is in view. Pure.

use crate::model::{Line, NONE, Run};
use std::collections::VecDeque;

/// The input colour of the settings.
pub const ECHO: u32 = crate::look::INPUT;

#[derive(Default)]
pub struct Output {
    lines: VecDeque<Line>,
    partial: Line,
    /// A command typed at the open prompt; it goes onto the finished line.
    partial_echo: Option<String>,
    /// Lines dropped at the top since the start, so a line keeps its number.
    dropped: u64,
    /// Lines that may get others after them: the core's number, the line's.
    anchors: Vec<(u32, u64)>,
    /// The time of the lines that come now, in a played run.
    pub now: f64,
}

/// One row on the screen: characters `[start, end)` of line number `line`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Row {
    pub line: u64,
    pub start: usize,
    pub end: usize,
}

/// Breaks at the last space that fits (`pre-wrap`), a longer word anywhere.
pub fn wrap(text: &[char], cols: usize) -> Vec<(usize, usize)> {
    let cols = cols.max(1);
    let mut rows = vec![];
    let mut at = 0;
    while text.len() - at > cols {
        // A space right after the last column hangs at the row's end.
        let cut = (at + 1..=at + cols).rev().find(|&i| text[i] == ' ' && text[at..i].iter().any(|c| *c != ' '));
        match cut {
            Some(i) => {
                rows.push((at, i));
                at = i + 1;
            }
            None => {
                rows.push((at, at + cols));
                at += cols;
            }
        }
    }
    rows.push((at, text.len()));
    rows
}

/// The core has looked at it already (core/links.ts); this is what stands
/// between a line of the game and a program that is started.
pub fn may_open(address: &str) -> bool {
    let low = address.to_ascii_lowercase();
    (low.starts_with("http://") || low.starts_with("https://")) && address.len() <= 2000 && address.bytes().all(|b| (0x21..0x7f).contains(&b) && !b"\"<>\\^`{|}".contains(&b))
}

/// Before what a click puts in the input line. Only `append` gives such: `may_open` takes none from the game.
pub const INPUT: &str = "input:";

fn attach(line: &mut Line, text: &str) {
    if line.text.last().is_some_and(|c| !c.is_whitespace()) {
        line.text.push(' ');
    }
    let start = line.text.len() as u32;
    line.text.extend(text.chars());
    line.runs.push(Run { start, end: line.text.len() as u32, fg: ECHO, bg: NONE, flags: 0 });
    line.prompt = false;
}

impl Output {
    pub fn push(&mut self, line: Line, local: bool) {
        let mut line = line;
        if !local {
            self.partial = Line::default();
            if let Some(e) = self.partial_echo.take() {
                attach(&mut line, &e);
            }
        }
        self.add(line);
    }

    /// Its last `n` lines and what is not finished.
    pub fn last(&self, n: usize) -> Output {
        Output { lines: self.lines.iter().skip(self.lines.len().saturating_sub(n)).cloned().collect(), partial: self.partial.clone(), dropped: self.dropped + self.lines.len().saturating_sub(n) as u64, ..Output::default() }
    }

    fn add(&mut self, mut line: Line) {
        line.at = self.now;
        self.lines.push_back(line);
        while self.lines.len() > crate::look::scrollback() {
            self.lines.pop_front();
            self.dropped += 1;
        }
    }

    /// The last finished line's links, in the core's UTF-16 units.
    pub fn links(&mut self, links: Vec<(u32, u32, String)>) {
        let Some(l) = self.lines.back_mut() else { return };
        let at = |u: u32| {
            let mut n = 0;
            l.text.iter().take_while(|c| { n += c.len_utf16() as u32; n <= u }).count() as u32
        };
        l.links = links.into_iter().filter(|k| may_open(&k.2)).map(|(a, b, to)| (at(a), at(b), to)).collect();
    }

    /// The last finished line may get lines after it.
    pub fn anchor(&mut self, id: u32) {
        self.anchors.push((id, self.end().saturating_sub(1)));
        if self.anchors.len() > 8 {
            self.anchors.remove(0);
        }
    }

    /// Puts `more` at the end of an anchor's line, before anything came after it.
    pub fn append(&mut self, id: u32, more: Line, links: Vec<(u32, u32, String)>) {
        let Some(i) = self.anchors.iter().find(|a| a.0 == id).and_then(|a| a.1.checked_sub(self.dropped)) else { return };
        let Some(l) = self.lines.get_mut(i as usize) else { return };
        let n = l.text.len() as u32;
        l.runs.extend(more.runs.into_iter().map(|r| Run { start: r.start + n, end: r.end + n, ..r }));
        // (Plain ASCII, by core/exits-line.ts: its units are characters.)
        l.links.extend(links.into_iter().filter(|k| k.2.starts_with(INPUT)).map(|(a, b, to)| (a + n, b + n, to)));
        l.text.extend(more.text);
    }

    /// Puts `line` after an anchor's; the number it got.
    pub fn after(&mut self, id: u32, mut line: Line) -> Option<u64> {
        line.at = self.now;
        let a = self.anchors.iter_mut().find(|a| a.0 == id)?;
        a.1 += 1; // the next one goes after this
        let n = a.1;
        let i = n.checked_sub(self.dropped).filter(|i| *i <= self.lines.len() as u64)?;
        self.lines.insert(i as usize, line);
        for a in self.anchors.iter_mut().filter(|a| a.0 != id && a.1 >= n) {
            a.1 += 1;
        }
        Some(n)
    }

    pub fn set_partial(&mut self, line: Line) {
        self.partial = line;
        if let Some(e) = &self.partial_echo {
            if self.partial.text.is_empty() {
                let e = self.partial_echo.take().unwrap();
                self.echo(&e);
            } else {
                attach(&mut self.partial, e);
            }
        }
    }

    /// A sent command: on the prompt it answers, else a line of its own
    /// (src/ui/output-pane.ts `onCmdSent`).
    pub fn echo(&mut self, text: &str) {
        if !self.partial.text.is_empty() && self.partial_echo.is_none() {
            attach(&mut self.partial, text);
            self.partial_echo = Some(text.to_string());
        } else if let Some(l) = self.lines.back_mut().filter(|l| l.prompt) {
            attach(l, text);
        } else {
            self.add(Line::plain(text, ECHO));
        }
    }

    /// The number after the last finished line: the partial's own number.
    pub fn end(&self) -> u64 {
        self.dropped + self.lines.len() as u64
    }

    pub fn first(&self) -> u64 {
        self.dropped
    }

    pub fn get(&self, n: u64) -> Option<&Line> {
        if n == self.end() {
            return Some(&self.partial);
        }
        self.lines.get(n.checked_sub(self.dropped)? as usize)
    }

    /// The last `rows` rows above and with line `last` (its rows from
    /// `skip` up are left out), oldest first.
    pub fn view(&self, last: u64, skip: usize, cols: usize, rows: usize) -> Vec<Row> {
        let mut out = vec![];
        let mut n = last.min(self.end());
        let mut skip = skip;
        // An empty partial takes no row.
        if n == self.end() && self.partial.text.is_empty() {
            if n == self.dropped {
                return out;
            }
            n -= 1;
        }
        loop {
            let Some(line) = self.get(n) else { break };
            for (start, end) in wrap(&line.text, cols).into_iter().rev().skip(std::mem::take(&mut skip)) {
                if out.len() == rows {
                    break;
                }
                out.push(Row { line: n, start, end });
            }
            if out.len() == rows || n == self.dropped {
                break;
            }
            n -= 1;
        }
        out.reverse();
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::NONE;

    fn w(s: &str, cols: usize) -> Vec<String> {
        let t: Vec<char> = s.chars().collect();
        wrap(&t, cols).into_iter().map(|(a, b)| t[a..b].iter().collect()).collect()
    }

    #[test]
    fn links_count_characters_and_are_looked_at() {
        let mut o = Output::default();
        o.push(Line::plain("\u{1f409} see here", NONE), false);
        o.links(vec![(3, 6, "https://mume.org/x".into()), (7, 11, "file:///etc/passwd".into())]);
        assert_eq!(o.get(0).unwrap().links, [(2, 5, "https://mume.org/x".into())]);
        for no in ["https://a b", "https://a\n", "-x", "ftp://a", "https://\u{e5}", "https://a/\""] {
            assert!(!may_open(no), "{no}");
        }
    }

    #[test]
    fn more_comes_at_the_end_of_an_older_line() {
        let mut o = Output::default();
        o.push(Line::plain("Exits: north.", 2), false);
        o.anchor(1);
        o.push(Line::plain("HP>", NONE), false);
        o.append(1, Line::plain(" - W:trapdoor.", 3), vec![(5, 13, "input:open trapdoor west".into()), (0, 1, "https://mume.org".into())]);
        o.append(9, Line::plain("no such line", 3), vec![]);
        let l = o.get(0).unwrap();
        assert_eq!(l.text.iter().collect::<String>(), "Exits: north. - W:trapdoor.");
        assert_eq!(l.runs.iter().map(|r| (r.start, r.end, r.fg)).collect::<Vec<_>>(), [(0, 13, 2), (13, 27, 3)]);
        assert_eq!(l.links, [(18, 26, "input:open trapdoor west".into())]);
        // The note goes after it all the same.
        assert_eq!(o.after(1, Line::plain("Note:", NONE)), Some(1));
        assert!(!may_open("input:quit"));
    }

    #[test]
    fn wraps_at_words_and_cuts_long_ones() {
        assert_eq!(w("", 5), [""]);
        assert_eq!(w("abcde", 5), ["abcde"]);
        assert_eq!(w("abcde fgh", 5), ["abcde", "fgh"]);
        assert_eq!(w("ab cd ef", 5), ["ab cd", "ef"]);
        assert_eq!(w("abcdefgh", 5), ["abcde", "fgh"]);
        assert_eq!(w("    abcdefgh", 5), ["    a", "bcdef", "gh"]);
    }

    #[test]
    fn the_view_ends_with_the_open_prompt() {
        let mut o = Output::default();
        assert!(o.view(0, 0, 10, 5).is_empty());
        for i in 0..4 {
            o.push(Line::plain(&format!("line {i}"), NONE), false);
        }
        assert_eq!(o.view(o.end(), 0, 10, 2).iter().map(|r| r.line).collect::<Vec<_>>(), [2, 3]);
        o.set_partial(Line::plain("HP>", NONE));
        assert_eq!(o.view(o.end(), 0, 10, 2).iter().map(|r| r.line).collect::<Vec<_>>(), [3, 4]);
        o.push(Line::plain("local", NONE), true);
        assert_eq!(o.partial.text.len(), 3);
    }

    #[test]
    fn a_command_is_echoed_on_the_prompt_it_answers() {
        let text = |o: &Output, n| o.get(n).unwrap().text.iter().collect::<String>();
        let mut o = Output::default();
        o.push(Line { prompt: true, ..Line::plain("HP>", NONE) }, false);
        o.echo("look");
        o.echo("north");
        assert_eq!((text(&o, 0), text(&o, 1)), ("HP> look".into(), "north".into()));
        // An open prompt: the echo moves onto the line that finishes it.
        o.set_partial(Line::plain("Name: ", NONE));
        o.echo("Rasta");
        assert_eq!(text(&o, 2), "Name: Rasta");
        o.push(Line::plain("Name: ", NONE), false);
        assert_eq!(text(&o, 2), "Name: Rasta");
        assert_eq!(o.end(), 3);
    }

    #[test]
    fn scrollback_is_bounded_and_numbers_stay() {
        let mut o = Output::default();
        for i in 0..crate::look::scrollback() + 3 {
            o.push(Line::plain(&i.to_string(), NONE), false);
        }
        assert!(o.get(2).is_none());
        assert_eq!(o.get(3).unwrap().text, ['3']);
    }
}
