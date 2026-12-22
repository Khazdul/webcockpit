//! The game output: scrollback, word wrap, what is in view. Pure.

use crate::model::{Line, NONE, Run, TRUECOLOR};
use std::collections::VecDeque;

pub const SCROLLBACK: usize = 20_000;
/// The web client's default input colour (Amber, src/theme/presets.ts).
pub const ECHO: u32 = TRUECOLOR | 0xf6b345;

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

    fn add(&mut self, line: Line) {
        self.lines.push_back(line);
        if self.lines.len() > SCROLLBACK {
            self.lines.pop_front();
            self.dropped += 1;
        }
    }

    /// The last finished line may get lines after it.
    pub fn anchor(&mut self, id: u32) {
        self.anchors.push((id, self.end().saturating_sub(1)));
        if self.anchors.len() > 8 {
            self.anchors.remove(0);
        }
    }

    /// Puts `line` after an anchor's; the number it got.
    pub fn after(&mut self, id: u32, line: Line) -> Option<u64> {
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
        for i in 0..SCROLLBACK + 3 {
            o.push(Line::plain(&i.to_string(), NONE), false);
        }
        assert!(o.get(2).is_none());
        assert_eq!(o.get(3).unwrap().text, ['3']);
    }
}
