//! P1a's stand-in core: a plain TCP socket, telnet stripped, SGR parsed.
//! It exists to measure the window alone; play uses the TypeScript core.

use crate::model::*;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::{Arc, mpsc::Receiver};

const IAC: u8 = 255;

/// Runs the core on two threads of its own. `emit` gets one batch per read.
pub fn start(addr: String, from_ui: Receiver<UiEvent>, emit: impl Fn(Vec<CoreEvent>) + Send + Sync + 'static) {
    let emit = Arc::new(emit);
    std::thread::Builder::new()
        .name("core".into())
        .spawn(move || {
            let mut sock = match TcpStream::connect(&addr) {
                Ok(s) => s,
                Err(e) => return emit(vec![CoreEvent::State(String::new(), format!("cannot connect to {addr}: {e}"))]),
            };
            let _ = sock.set_nodelay(true);
            emit(vec![CoreEvent::State(String::new(), format!("connected to {addr}"))]);
            let mut out = sock.try_clone().expect("socket clone");
            let echo = emit.clone();
            std::thread::spawn(move || {
                for ev in from_ui {
                    match ev {
                        UiEvent::Submit { text, .. } => {
                            let _ = out.write_all(format!("{text}\r\n").as_bytes());
                            echo(vec![CoreEvent::Echo(text)]);
                        }
                        UiEvent::Quit(done) => _ = done.send(()),
                        _ => {}
                    }
                }
            });
            let mut p = Parser::default();
            let mut buf = vec![0u8; 65536];
            loop {
                match sock.read(&mut buf) {
                    Ok(0) => return emit(vec![CoreEvent::State(String::new(), "closed by the server".into())]),
                    Err(e) => return emit(vec![CoreEvent::State(String::new(), format!("connection lost: {e}"))]),
                    Ok(n) => {
                        let evs = p.feed(&buf[..n]);
                        if !p.reply.is_empty() {
                            let _ = sock.write_all(&std::mem::take(&mut p.reply));
                        }
                        if !evs.is_empty() {
                            emit(evs);
                        }
                    }
                }
            }
        })
        .expect("core thread");
}

#[derive(Default)]
enum Tn {
    #[default]
    Data,
    Iac,
    Opt(u8),
    Sub,
    SubIac,
}

#[derive(Default)]
pub struct Parser {
    tn: Tn,
    esc: Option<Vec<u8>>,
    text: Vec<u8>,
    marks: Vec<(usize, Sgr)>,
    sgr: Sgr,
    pub reply: Vec<u8>,
}

#[derive(Clone, Copy, PartialEq)]
struct Sgr {
    fg: Color,
    bg: Color,
    flags: u8,
}
impl Default for Sgr {
    fn default() -> Self {
        Sgr { fg: NONE, bg: NONE, flags: 0 }
    }
}

impl Parser {
    pub fn feed(&mut self, bytes: &[u8]) -> Vec<CoreEvent> {
        let mut out = vec![];
        for &b in bytes {
            match self.tn {
                Tn::Data if b == IAC => self.tn = Tn::Iac,
                Tn::Data => self.byte(b, &mut out),
                Tn::Iac => {
                    self.tn = match b {
                        251..=254 => Tn::Opt(b),
                        250 => Tn::Sub,
                        _ => Tn::Data, // GA: the prompt stays the open tail
                    }
                }
                Tn::Opt(cmd) => {
                    self.tn = Tn::Data;
                    match cmd {
                        251 if b == 1 => out.push(CoreEvent::ServerEcho(true, false)),
                        252 if b == 1 => out.push(CoreEvent::ServerEcho(false, false)),
                        251 => self.reply.extend([IAC, 254, b]),
                        253 => self.reply.extend([IAC, 252, b]),
                        _ => {}
                    }
                }
                Tn::Sub if b == IAC => self.tn = Tn::SubIac,
                Tn::Sub => {}
                Tn::SubIac => self.tn = if b == 240 { Tn::Data } else { Tn::Sub },
            }
        }
        out.push(CoreEvent::Partial(self.line()));
        out
    }

    fn byte(&mut self, b: u8, out: &mut Vec<CoreEvent>) {
        if let Some(e) = &mut self.esc {
            e.push(b);
            if e.len() > 1 && (0x40..=0x7e).contains(&b) {
                let e = self.esc.take().unwrap();
                if b == b'm' {
                    self.set_sgr(&e[1..e.len() - 1]);
                }
            } else if e.len() > 64 {
                self.esc = None;
            }
            return;
        }
        match b {
            0x1b => self.esc = Some(vec![]),
            b'\n' => {
                out.push(CoreEvent::Line { line: self.line(), local: false });
                self.text.clear();
                self.marks.clear();
                self.marks.push((0, self.sgr));
            }
            0..=0x1f => {}
            _ => self.text.push(b),
        }
    }

    fn set_sgr(&mut self, params: &[u8]) {
        let p: Vec<u32> = params.split(|&c| c == b';').map(|s| std::str::from_utf8(s).ok().and_then(|s| s.parse().ok()).unwrap_or(0)).collect();
        let s = &mut self.sgr;
        let mut i = 0;
        while i < p.len() {
            match p[i] {
                0 => *s = Sgr::default(),
                1 => s.flags |= BOLD,
                3 => s.flags |= ITALIC,
                4 => s.flags |= UNDERLINE,
                7 => s.flags |= INVERSE,
                22 => s.flags &= !BOLD,
                n @ 30..=37 => s.fg = n - 30,
                39 => s.fg = NONE,
                n @ 40..=47 => s.bg = n - 40,
                49 => s.bg = NONE,
                n @ 90..=97 => s.fg = n - 82,
                n @ (38 | 48) => {
                    let c = match p.get(i + 1) {
                        Some(5) => p.get(i + 2).map(|c| (c & 255, 2)),
                        Some(2) if p.len() > i + 4 => Some((TRUECOLOR | (p[i + 2] & 255) << 16 | (p[i + 3] & 255) << 8 | (p[i + 4] & 255), 4)),
                        _ => None,
                    };
                    if let Some((c, skip)) = c {
                        if n == 38 { s.fg = c } else { s.bg = c }
                        i += skip;
                    }
                }
                _ => {}
            }
            i += 1;
        }
        self.marks.push((self.text.len(), self.sgr));
    }

    fn line(&self) -> Line {
        let s = String::from_utf8_lossy(&self.text);
        let mut runs = vec![];
        for (i, &(at, sgr)) in self.marks.iter().enumerate() {
            let to = self.marks.get(i + 1).map_or(self.text.len(), |m| m.0);
            if to > at && sgr != Sgr::default() {
                let c = |b: usize| String::from_utf8_lossy(&self.text[..b]).chars().count() as u32;
                runs.push(Run { start: c(at), end: c(to), fg: sgr.fg, bg: sgr.bg, flags: sgr.flags });
            }
        }
        Line { text: s.chars().collect(), runs, ..Line::default() }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn telnet_colours_and_the_open_prompt() {
        let mut p = Parser::default();
        let ev = p.feed(b"\xff\xfb\xc9a \x1b[31mred\x1b[0m b\r\nHP>\xff\xf9");
        assert_eq!(p.reply, vec![255, 254, 201]);
        let CoreEvent::Line { line, .. } = &ev[0] else { panic!("{ev:?}") };
        assert_eq!(line.text.iter().collect::<String>(), "a red b");
        assert_eq!(line.runs, vec![Run { start: 2, end: 5, fg: 1, bg: NONE, flags: 0 }]);
        assert_eq!(ev[1], CoreEvent::Partial(Line::plain("HP>", NONE)));
    }

    #[test]
    fn a_sequence_cut_in_two() {
        let mut p = Parser::default();
        p.feed(b"\x1b[3");
        let ev = p.feed(b"2mok\n");
        let CoreEvent::Line { line, .. } = &ev[0] else { panic!() };
        assert_eq!(line.runs[0].fg, 2);
    }
}
