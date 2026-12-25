//! The input line (spec §2.2 of the web client): one line, kept and selected
//! after a send, with history. Pure.

/// What is pasted into one line (src/ui/input-pane.ts `normalizePaste`): the
/// lines go together with spaces between them.
pub fn one_line(t: &str) -> String {
    let t = t.replace(['\r', '\t'], "\n").trim_end_matches('\n').to_string();
    let mut out = String::with_capacity(t.len());
    for c in t.chars() {
        match c {
            '\n' if out.ends_with('\n') => {}
            c => out.push(c),
        }
    }
    out.replace('\n', " ")
}

#[derive(Default)]
pub struct Input {
    text: Vec<char>,
    caret: usize,
    /// The other end of a selection.
    anchor: Option<usize>,
    history: Vec<String>,
    /// The entry of the history that is shown.
    at: Option<usize>,
    /// What was being written when the history was opened; `back`: it was just given back.
    draft: String,
    back: bool,
    pub masked: bool,
}

impl Input {
    pub fn text(&self) -> String {
        self.text.iter().collect()
    }
    /// What is drawn: stars under a mask.
    pub fn shown(&self) -> Vec<char> {
        if self.masked { vec!['*'; self.text.len()] } else { self.text.clone() }
    }
    pub fn caret(&self) -> usize {
        self.caret
    }
    pub fn selection(&self) -> Option<(usize, usize)> {
        let a = self.anchor?;
        (a != self.caret).then(|| (a.min(self.caret), a.max(self.caret)))
    }
    pub fn selected(&self) -> Option<String> {
        if self.masked {
            return None;
        }
        self.selection().map(|(a, b)| self.text[a..b].iter().collect())
    }

    /// The line is the player's own again, not the history's.
    fn own(&mut self) {
        self.at = None;
        self.draft.clear();
        self.back = false;
    }

    fn cut(&mut self) -> bool {
        let Some((a, b)) = self.selection() else { return false };
        self.text.drain(a..b);
        self.caret = a;
        self.anchor = None;
        true
    }

    pub fn insert(&mut self, s: &str) {
        self.own();
        self.cut();
        self.anchor = None;
        for c in s.chars().filter(|c| !c.is_control()) {
            self.text.insert(self.caret, c);
            self.caret += 1;
        }
    }
    /// A word from a pane, as if it were typed: with a space before it where one is missing.
    /// Never in a password.
    pub fn put_word(&mut self, s: &str) {
        if self.masked {
            return;
        }
        self.insert("");
        let bare = self.caret == 0 || self.text[self.caret - 1].is_whitespace();
        self.insert(&if bare { s.to_owned() } else { format!(" {s}") });
    }
    /// Lines typed for something that never came: the next piece, `;` between two lines. Never in a password.
    pub fn put_unsent(&mut self, s: &str, new_line: bool) {
        if self.masked {
            return;
        }
        self.insert("");
        if new_line && self.caret > 0 {
            self.insert(";");
        }
        self.insert(s);
    }
    pub fn backspace(&mut self, word: bool) {
        self.own();
        if !self.cut() && self.caret > 0 {
            let to = if word { self.word(-1) } else { self.caret - 1 };
            self.text.drain(to..self.caret);
            self.caret = to;
        }
    }
    /// Ctrl+W: back to the space before.
    pub fn rub_out(&mut self) {
        self.own();
        if !self.cut() {
            let to = self.text[..self.caret].iter().rposition(|c| *c != ' ').map_or(0, |i| self.text[..i].iter().rposition(|c| *c == ' ').map_or(0, |i| i + 1));
            self.text.drain(to..self.caret);
            self.caret = to;
        }
    }
    pub fn delete(&mut self, word: bool) {
        self.own();
        if !self.cut() && self.caret < self.text.len() {
            let to = if word { self.word(1) } else { self.caret + 1 };
            self.text.drain(self.caret..to);
        }
    }
    /// To the start or the end of a word: it ends at signs too.
    fn word(&self, dir: i32) -> usize {
        let part = |c: char| c.is_ascii_alphanumeric() || c == '_' || !c.is_ascii();
        let mut i = self.caret;
        if dir < 0 {
            while i > 0 && !part(self.text[i - 1]) { i -= 1 }
            while i > 0 && part(self.text[i - 1]) { i -= 1 }
        } else {
            while i < self.text.len() && !part(self.text[i]) { i += 1 }
            while i < self.text.len() && part(self.text[i]) { i += 1 }
        }
        i
    }
    /// The rest of the newest line sent that begins as this one, once it has
    /// a word and a space (src/ui/input-pane.ts `suggestion`): only at the
    /// end of a line that is being written.
    pub fn suggestion(&self) -> &str {
        if self.masked || self.at.is_some() || self.selection().is_some() || self.caret < self.text.len() || !self.text.contains(&' ') {
            return "";
        }
        let now = self.text();
        self.history.iter().rev().find_map(|h| h.strip_prefix(&now).filter(|r| !r.is_empty())).unwrap_or("")
    }
    /// Takes the suggestion, or its next word; true when there was one.
    pub fn accept(&mut self, word: bool) -> bool {
        let rest = self.suggestion();
        let blank = rest.len() - rest.trim_start().len();
        let end = if word { rest[blank..].find(char::is_whitespace).map_or(rest.len(), |i| blank + i) } else { rest.len() };
        let take = rest[..end].to_string();
        self.insert(&take);
        !take.is_empty()
    }
    fn go(&mut self, to: usize, select: bool) {
        self.anchor = if select { self.anchor.or(Some(self.caret)) } else { None };
        self.caret = to;
    }
    pub fn left(&mut self, word: bool, select: bool) {
        let to = match self.selection() {
            Some((a, _)) if !select => a,
            _ if word => self.word(-1),
            _ => self.caret.saturating_sub(1),
        };
        self.go(to, select);
    }
    pub fn right(&mut self, word: bool, select: bool) {
        let to = match self.selection() {
            Some((_, b)) if !select => b,
            _ if word => self.word(1),
            _ => (self.caret + 1).min(self.text.len()),
        };
        self.go(to, select);
    }
    pub fn home(&mut self, select: bool) {
        self.go(0, select);
    }
    pub fn end(&mut self, select: bool) {
        self.go(self.text.len(), select);
    }
    pub fn word_left(&mut self) {
        self.go(self.word(-1), false);
    }
    pub fn word_right(&mut self) {
        self.go(self.word(1), false);
    }
    /// A click or a drag to character `i`.
    pub fn point(&mut self, i: usize, select: bool) {
        self.go(i.min(self.text.len()), select);
    }
    pub fn select_all(&mut self) {
        self.anchor = Some(0);
        self.caret = self.text.len();
    }
    pub fn clear(&mut self) {
        self.text.clear();
        self.caret = 0;
        self.anchor = None;
        self.own();
    }
    /// Another text, the caret at its end (a pane's field).
    pub fn set(&mut self, s: &str) {
        self.text = s.chars().collect();
        self.caret = self.text.len();
        self.anchor = None;
    }
    fn put(&mut self, s: &str) {
        self.text = s.chars().collect();
        self.select_all();
    }

    /// Enter: the text to send. A secret is cleared and never remembered.
    pub fn submit(&mut self) -> (String, bool) {
        let s = self.text();
        self.own();
        if self.masked {
            self.clear();
            return (s, true);
        }
        if !s.is_empty() && self.history.last() != Some(&s) {
            self.history.push(s.clone());
            if self.history.len() > 1000 {
                self.history.remove(0);
            }
        }
        if crate::look::auto_clear() {
            self.clear();
        } else {
            self.select_all();
        }
        (s, false)
    }
    pub fn set_masked(&mut self, on: bool) {
        if self.masked != on {
            self.masked = on;
            self.clear();
        }
    }
    /// Up: one entry back. What was being written is kept.
    pub fn older(&mut self) {
        let Some(last) = self.history.len().checked_sub(1).filter(|_| !self.masked) else { return };
        let to = match self.at {
            Some(i) => i.saturating_sub(1),
            // The line just sent still stands there: the first step goes past it.
            None if self.selection() == Some((0, self.text.len())) && self.history[last] == self.text() => {
                self.own();
                last.saturating_sub(1)
            }
            None => {
                self.own();
                self.draft = self.text();
                last
            }
        };
        self.at = Some(to);
        self.put(&self.history[to].clone());
    }
    /// Down: one entry on, then what was being written, then an empty line.
    pub fn newer(&mut self) {
        if self.masked { return }
        if self.back {
            return self.clear();
        }
        let Some(i) = self.at else { return };
        if i + 1 < self.history.len() {
            self.at = Some(i + 1);
            self.put(&self.history[i + 1].clone());
        } else {
            let draft = std::mem::take(&mut self.draft);
            self.own();
            self.set(&draft);
            self.back = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_sent_line_stays_selected_and_typing_replaces_it() {
        let mut i = Input::default();
        i.insert("look");
        assert_eq!(i.submit(), ("look".into(), false));
        assert_eq!(i.submit(), ("look".into(), false));
        i.insert("n");
        assert_eq!(i.text(), "n");
    }

    #[test]
    fn a_word_from_a_pane_stands_by_itself() {
        let mut i = Input::default();
        i.insert("kill");
        i.put_word("troll");
        assert_eq!(i.text(), "kill troll");
        i.submit();
        i.put_word("orc"); // (the line that was sent is marked)
        assert_eq!(i.text(), "orc");
        i.set_masked(true);
        let was = i.text();
        i.put_word("warg");
        assert_eq!(i.text(), was);
    }

    #[test]
    fn lines_that_were_not_sent_stand_side_by_side() {
        let mut i = Input::default();
        i.insert("#map inn");
        i.submit();
        i.put_unsent("a", true);
        i.put_unsent("b", false);
        i.put_unsent("c", true);
        assert_eq!(i.text(), "ab;c");
    }

    #[test]
    fn history() {
        let mut i = Input::default();
        for s in ["a", "b", "c"] {
            i.insert(s);
            i.submit();
        }
        i.older();
        assert_eq!(i.text(), "b");
        i.older();
        i.older();
        assert_eq!(i.text(), "a");
        i.newer();
        i.newer();
        assert_eq!(i.text(), "c");
        i.newer();
        assert_eq!(i.text(), "");
    }

    #[test]
    fn what_was_being_written_comes_back() {
        let mut i = Input::default();
        for s in ["a", "b"] {
            i.insert(s);
            i.submit();
        }
        i.insert("tell borin wait");
        i.older();
        i.older();
        assert_eq!(i.text(), "a");
        i.newer();
        i.newer();
        assert_eq!((i.text().as_str(), i.selection()), ("tell borin wait", None));
        i.newer();
        assert_eq!(i.text(), "");
        // An entry that is changed is a draft of its own.
        i.older();
        i.right(false, false);
        i.insert("c");
        i.older();
        i.newer();
        assert_eq!(i.text(), "bc");
        // Down does nothing to a line that is not the history's.
        i.insert("d");
        i.newer();
        assert_eq!(i.text(), "bcd");
    }

    #[test]
    fn a_paste_is_one_line() {
        assert_eq!(one_line("tell borin the key is\r\n  under the stone\n\n"), "tell borin the key is   under the stone");
        assert_eq!(one_line("a\n\n\nb\rc"), "a b c");
        assert_eq!(one_line("a\tb"), "a b");
        assert_eq!(one_line("\n"), "");
    }

    #[test]
    fn words_end_at_signs_but_for_ctrl_w() {
        let mut i = Input::default();
        i.insert("open east;kill *orc*  ");
        i.word_left();
        assert_eq!(i.caret(), 16);
        i.word_left();
        assert_eq!(i.caret(), 10);
        i.word_left();
        i.word_right();
        assert_eq!(i.caret(), 9);
        i.end(false);
        i.rub_out();
        assert_eq!(i.text(), "open east;kill ");
        i.backspace(true);
        assert_eq!(i.text(), "open east;");
        i.rub_out();
        i.rub_out();
        assert_eq!(i.text(), "");
    }

    #[test]
    fn suggestions() {
        let mut i = Input::default();
        for s in ["kill the old orc", "kill the orc", "look"] {
            i.insert(s);
            i.submit();
        }
        i.insert("kill");
        assert_eq!(i.suggestion(), "");
        i.insert(" ");
        assert_eq!(i.suggestion(), "the orc");
        assert!(i.accept(true));
        assert_eq!((i.text().as_str(), i.suggestion()), ("kill the", " orc"));
        i.insert(" ol");
        assert!(i.accept(false) && !i.accept(false));
        assert_eq!(i.text(), "kill the old orc");
        i.left(false, false);
        i.backspace(false);
        assert_eq!(i.suggestion(), "");
        // Not on a line fetched from the history, and not over a selection.
        i.clear();
        i.older();
        i.end(false);
        assert_eq!(i.suggestion(), "");
    }

    #[test]
    fn a_password_is_cleared_and_not_remembered() {
        let mut i = Input::default();
        i.set_masked(true);
        i.insert("hemligt");
        assert_eq!(i.shown(), vec!['*'; 7]);
        assert_eq!(i.submit(), ("hemligt".into(), true));
        assert_eq!(i.text(), "");
        i.set_masked(false);
        i.older();
        assert_eq!(i.text(), "");
    }

    #[test]
    fn words_and_selection() {
        let mut i = Input::default();
        i.insert("kill the orc");
        i.backspace(true);
        assert_eq!(i.text(), "kill the ");
        i.left(true, true);
        assert_eq!(i.selected().as_deref(), Some("the "));
        i.insert("an ");
        assert_eq!(i.text(), "kill an ");
    }
}
