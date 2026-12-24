//! The map in all of a window (core/full-map.ts): it grows out of its pane and
//! goes back into it, with the game's last lines and the input line over it.
//! The map is only a picture here, however it was drawn. While it is on its
//! way the picture is as big as the window already, and shows through a box
//! that grows round its middle: nothing in it moves or is stretched.

use crate::gfx::{Gfx, rgb};
use crate::look;
use serde::Deserialize;
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};

/// In and out.
const WAY: Duration = Duration::from_millis(280);
/// So long the bigger picture, or the smaller one after it, is waited for.
const PATIENCE: Duration = Duration::from_millis(300);
/// Between two steps of what moves.
const STEP: Duration = Duration::from_millis(8);
/// A line over the map goes after so long, in such steps.
const STAYS: Duration = Duration::from_secs(40);
const GOES: Duration = Duration::from_millis(2500);
const GOES_STEP: Duration = Duration::from_millis(50);

/// In logical px from inside the window's padding.
#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct Spec {
    /// '' the client's window, else a pane's own.
    pub win: String,
    /// The pane's hole; none: the map was not shown.
    pub from: Option<[f32; 4]>,
    pub text: [f32; 4],
    pub line: [f32; 4],
    /// The text's top while it is scrolled back.
    pub tall: f32,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Phase {
    /// The bigger picture is not there yet.
    Asked,
    In,
    Open,
    Out,
    /// The pane has it again, but not its smaller picture.
    Back,
}

pub struct Full {
    pub spec: Spec,
    phase: Phase,
    since: Instant,
    /// The window was in full screen before (an own window's is put there for the map).
    pub was_full: bool,
    pub ages: Ages,
}

/// What a step of time brings.
#[derive(PartialEq, Debug)]
pub enum Turn {
    Stays,
    /// It covers the window now.
    Covers,
    /// It is in its pane: the core gives the pane its size.
    InPane,
    /// Nothing is left of it.
    Over,
}

impl Full {
    pub fn new(spec: Spec, was_full: bool) -> Full {
        Full { spec, phase: Phase::Asked, since: Instant::now(), was_full, ages: Ages::default() }
    }
    /// Asked for again, or let go; on its way it turns where it is.
    pub fn turn(&mut self, on: bool) {
        let (now, share) = (Instant::now(), self.way(Instant::now()));
        let at = |left: f32| now.checked_sub(WAY.mul_f32(left)).unwrap_or(now);
        (self.phase, self.since) = match (on, self.phase) {
            (true, Phase::Out) => (Phase::In, at(share)),
            (true, Phase::Back) => (Phase::Asked, now),
            (false, Phase::Asked | Phase::In | Phase::Open) => (Phase::Out, at(1.0 - share)),
            _ => return,
        };
    }
    /// How far it has come, evenly.
    fn way(&self, now: Instant) -> f32 {
        let gone = (now - self.since).as_secs_f32() / WAY.as_secs_f32();
        match self.phase {
            Phase::Asked | Phase::Back => 0.0,
            Phase::Open => 1.0,
            Phase::In => gone.min(1.0),
            Phase::Out => (1.0 - gone).max(0.0),
        }
    }
    /// The same, as it looks: quick off, soft to a stand.
    pub fn shown(&self) -> f32 {
        let t = self.way(Instant::now());
        t * t * (3.0 - 2.0 * t) * 0.35 + (1.0 - (1.0 - t).powi(3)) * 0.65
    }
    /// It covers what is under it.
    pub fn covers(&self) -> bool {
        self.phase == Phase::Open
    }
    /// It takes the mouse, and the text and the line are in their places over it.
    pub fn on(&self) -> bool {
        matches!(self.phase, Phase::Asked | Phase::In | Phase::Open)
    }
    /// Its pane shows the big picture's middle.
    pub fn in_pane(&self) -> bool {
        matches!(self.phase, Phase::Asked | Phase::Back)
    }
    /// `map`: the picture's size, `win`: what it is to fill, px.
    pub fn step(&mut self, map: Option<(f32, f32)>, win: (f32, f32)) -> Turn {
        let now = Instant::now();
        let gone = now - self.since;
        let big = map.is_some_and(|m| m.0 >= win.0 - 2.0 && m.1 >= win.1 - 2.0);
        match self.phase {
            Phase::Asked if big || gone > PATIENCE => (self.phase, self.since) = (Phase::In, now),
            Phase::In if gone >= WAY => {
                self.phase = Phase::Open;
                return Turn::Covers;
            }
            Phase::Out if gone >= WAY => {
                (self.phase, self.since) = (Phase::Back, now);
                return Turn::InPane;
            }
            Phase::Back if !big || gone > PATIENCE => return Turn::Over,
            _ => {}
        }
        Turn::Stays
    }
    /// When it is to be drawn again although nothing comes.
    pub fn next(&self, last: Instant) -> Option<Instant> {
        match self.phase {
            Phase::In | Phase::Out => Some(last + STEP),
            Phase::Asked | Phase::Back => Some(self.since + PATIENCE + STEP),
            Phase::Open => self.ages.next.map(|n| n.max(last + GOES_STEP)),
        }
    }

    /// The box it shows in, px, `t` of the way from the pane to all of the window.
    pub fn place(&self, t: f32, k: f32, all: [f32; 4]) -> [f32; 4] {
        let [x, y, w, h] = all;
        // (Not shown before: out of the window's middle.)
        let from = self.spec.from.map_or([x + w * 0.2, y + h * 0.2, w * 0.6, h * 0.6], |f| edges(f.map(|v| v * k)));
        let to = [x, y, x + w, y + h];
        let a = [from[0], from[1], from[0] + from[2], from[1] + from[3]];
        let at: Vec<f32> = a.iter().zip(to).map(|(a, b)| (a + (b - a) * t).round()).collect();
        [at[0], at[1], at[2] - at[0], at[3] - at[1]]
    }
}

/// On whole px, its far sides too.
pub fn edges([x, y, w, h]: [f32; 4]) -> [f32; 4] {
    [x.round(), y.round(), (x + w).round() - x.round(), (y + h).round() - y.round()]
}

/// The map's picture in a box, their middles together, and nothing outside.
pub fn picture(g: &mut Gfx, [x, y, w, h]: [f32; 4], sky: bool) {
    g.rect(x, y, w, h, rgb(look::BG, 0));
    if sky {
        g.sky(Some([x, y, w, h]));
    }
    let Some((mw, mh)) = g.map.map(|m| (m.w as f32, m.h as f32)) else { return };
    let was = g.clip.replace([x, y, x + w, y + h]);
    g.picture((x + (w - mw) / 2.0).round(), (y + (h - mh) / 2.0).round());
    g.clip = was;
}

/// Since when each line has been seen over the map: it goes when it has been read.
#[derive(Default)]
pub struct Ages {
    seen: HashMap<u64, Instant>,
    /// When one of them looks otherwise.
    next: Option<Instant>,
}
impl Ages {
    /// How much is left of lines `from..` , the newest last; `stay`: so many of them never go.
    pub fn of(&mut self, lines: &[u64], stay: usize, held: bool) -> Vec<f32> {
        let now = Instant::now();
        self.seen.retain(|n, _| lines.contains(n));
        self.next = None;
        let keep = lines.len().saturating_sub(stay);
        lines
            .iter()
            .enumerate()
            .map(|(i, n)| {
                let at = self.seen.entry(*n).or_insert(now);
                if held {
                    *at = now;
                }
                if i >= keep || held {
                    return 1.0;
                }
                let age = now - *at;
                if age < STAYS + GOES {
                    let then = if age < STAYS { *at + STAYS } else { now };
                    self.next = Some(self.next.map_or(then, |n| n.min(then)));
                }
                1.0 - (age.saturating_sub(STAYS).as_secs_f32() / GOES.as_secs_f32()).min(1.0)
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn full() -> Full {
        Full::new(Spec { win: String::new(), from: Some([10.0, 20.0, 100.0, 50.0]), text: [0.0; 4], line: [0.0; 4], tall: 0.0 }, false)
    }
    const WIN: (f32, f32) = (800.0, 600.0);

    #[test]
    fn it_waits_for_its_picture_and_goes_in_and_out() {
        let mut f = full();
        assert_eq!(f.step(Some((200.0, 100.0)), WIN), Turn::Stays);
        assert_eq!((f.phase, f.shown()), (Phase::Asked, 0.0));
        assert_eq!(f.step(Some(WIN), WIN), Turn::Stays);
        assert_eq!(f.phase, Phase::In);
        f.since -= WAY;
        assert_eq!(f.step(Some(WIN), WIN), Turn::Covers);
        assert!(f.covers() && f.shown() > 0.999);
        f.turn(false);
        f.since -= WAY;
        assert_eq!(f.step(Some(WIN), WIN), Turn::InPane);
        assert_eq!(f.step(Some(WIN), WIN), Turn::Stays); // the small one is not there yet
        assert_eq!(f.step(Some((200.0, 100.0)), WIN), Turn::Over);
    }

    #[test]
    fn turned_on_its_way_it_goes_back_from_where_it_is() {
        let mut f = full();
        f.step(Some(WIN), WIN);
        f.since -= WAY / 4;
        let was = f.shown();
        f.turn(false);
        assert!((f.shown() - was).abs() < 0.02);
        assert!(!f.on());
        f.turn(true);
        assert!((f.shown() - was).abs() < 0.02 && f.on());
    }

    #[test]
    fn its_box_goes_from_the_pane_to_the_window() {
        let f = full();
        let all = [-5.0, -5.0, 810.0, 610.0];
        assert_eq!(f.place(0.0, 2.0, all), [20.0, 40.0, 200.0, 100.0]);
        assert_eq!(f.place(1.0, 2.0, all), all);
    }

    #[test]
    fn lines_go_when_they_have_been_read_but_not_the_last() {
        let mut a = Ages::default();
        assert_eq!(a.of(&[1, 2, 3], 1, false), [1.0, 1.0, 1.0]);
        assert!(a.next.is_some());
        for at in a.seen.values_mut() {
            *at -= STAYS + GOES;
        }
        assert_eq!(a.of(&[2, 3, 4], 1, false), [0.0, 0.0, 1.0]);
        assert!(a.next.is_none());
        assert_eq!(a.of(&[2, 3, 4], 1, true), [1.0, 1.0, 1.0]);
    }
}
