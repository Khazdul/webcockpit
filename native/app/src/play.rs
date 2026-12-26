//! `--play file`: keys and mouse from a file, for checks in a window nobody
//! looks at. One step per line; places are shares of the window (0..1):
//! `type text`, `key Ctrl+PageUp`, `drag x y x y`, `turn x y x y` (the right button's), `menu x y` (a click of it), `hold x y x y` (and `drop`), `shift on`, `move x y`, `click x y`,
//! `over pane` (its own window has the mouse and keys; none: the client's), `wheel rows`, `pull left|right seconds rate [x y dx dy]` (from the middle of the window, round about, or out from a place and back, so many moves a second), `notches n ms` (of the wheel in, and as many out, so far apart; `lag …` of trace.rs is told from either on), `to window` (the menus' own: `profile`; none: the client's), `wait ms`, `until words` (stand in the text), `slow ms` (the map's thread answers nothing for so long), `hang ms` (the core does nothing), `keys off` (another program has them), `close`, `held on` (the keys after it repeat), `unsaved` (it leaves with something not on the disk), `dump` (the text so far to stdout), `snap picture.ppm`, `shot picture.ppm` (and leave). 30 ms between steps.

use std::sync::{
    Mutex,
    atomic::{AtomicBool, Ordering::Relaxed},
};
use std::time::{Duration, Instant};
use winit::keyboard::{Key, ModifiersState, NamedKey};

#[derive(Debug, Clone)]
pub enum Step {
    Type(char),
    Press { name: String, mods: ModifiersState, key: Key },
    Move(f32, f32),
    Button(bool),
    Right(bool),
    Wheel(f32),
    Shift(bool),
    /// The next keys and mouse go to this window of the menus' ('': the client's).
    To(String),
    Wait(u64),
    /// Until the text has this, 20 s at most.
    Until(String),
    /// So long between the steps after it, µs; 0: as usual.
    Pace(u64),
    /// The app has the keys, or another program (a check's window never gets them).
    Keys(bool),
    Shot(String),
    /// The same, and stay.
    Snap(String),
    Dump,
    /// The mouse and keys are in that pane's own window from here on.
    Over(String),
    /// The map's thread answers nothing for so long, ms.
    Slow(u64),
    /// The core does nothing for so long, ms.
    Hang(u64),
    /// The computer has slept, as the app sees it.
    Woke,
    /// The window is asked to close.
    Close,
    /// The keys after it repeat, as of one held down.
    Held(bool),
    /// The app leaves with something that is not on the disk.
    Unsaved,
}

/// Where a `pull` begins, and the wheel turns.
const PULL: [f32; 2] = [0.5, 0.45];

pub fn parse(text: &str) -> Vec<Step> {
    let mut out = vec![];
    for l in text.lines().filter(|l| !l.trim().is_empty() && !l.starts_with('#')) {
        let (what, rest) = l.split_once(' ').unwrap_or((l, ""));
        let n: Vec<f32> = rest.split(' ').filter_map(|x| x.parse().ok()).collect();
        match what {
            "type" => out.extend(rest.chars().map(Step::Type)),
            "key" => out.push(press(rest)),
            "move" => out.push(Step::Move(n[0], n[1])),
            "click" => out.extend([Step::Move(n[0], n[1]), Step::Button(true), Step::Button(false)]),
            "menu" => out.extend([Step::Move(n[0], n[1]), Step::Right(true), Step::Right(false)]),
            "drag" => out.extend([Step::Move(n[0], n[1]), Step::Button(true), Step::Move(n[2], n[3]), Step::Button(false)]),
            "turn" => out.extend([Step::Move(n[0], n[1]), Step::Right(true), Step::Move(n[2], n[3]), Step::Right(false)]),
            // A drag that is not let go of.
            "hold" => out.extend([Step::Move(n[0], n[1]), Step::Button(true), Step::Move(n[2], n[3])]),
            "drop" => out.push(Step::Button(false)),
            "shift" => out.push(Step::Shift(rest == "on")),
            "wheel" => out.push(Step::Wheel(n[0])),
            "pull" => {
                crate::trace::watch_lag();
                let right = rest.starts_with("right");
                let button = |d| if right { Step::Right(d) } else { Step::Button(d) };
                let (rate, all) = (n[1], (n[0] * n[1]) as u32);
                let line = (n.len() == 6).then(|| [n[2], n[3], n[4], n[5]]);
                let [x, y] = line.map_or(PULL, |l| [l[0], l[1]]);
                out.extend([Step::Move(x, y), button(true), Step::Pace((1e6 / rate) as u64)]);
                out.extend((1..=all).map(|i| {
                    let t = i as f32 / rate;
                    match line {
                        Some([_, _, dx, dy]) => {
                            let far = (t * std::f32::consts::PI / 2.0).sin().abs();
                            Step::Move(x + dx * far, y + dy * far)
                        }
                        None => Step::Move(x + 0.16 * (t * 2.1).sin(), y + 0.1 * (t * 1.3).sin()),
                    }
                }));
                out.extend([Step::Pace(0), button(false)]);
            }
            "notches" => {
                crate::trace::watch_lag();
                let half = n[0] as usize;
                out.extend([Step::Move(PULL[0], PULL[1]), Step::Pace((n[1] * 1000.0) as u64)]);
                out.extend((0..2 * half).map(|i| Step::Wheel(if i < half { 3.0 } else { -3.0 })));
                out.push(Step::Pace(0));
            }
            // All that follows in one breath, the core still busy with the first (`off`: a step at a time again).
            "burst" => out.push(Step::Pace(if rest == "off" { 0 } else { 100 })),
            "to" => out.push(Step::To(rest.into())),
            "until" => out.push(Step::Until(rest.into())),
            "hang" => out.push(Step::Hang(n[0] as u64)),
            "slow" => out.push(Step::Slow(n[0] as u64)),
            "wait" => out.push(Step::Wait(n[0] as u64)),
            "keys" => out.push(Step::Keys(rest == "on")),
            "over" => out.push(Step::Over(rest.into())),
            "close" => out.push(Step::Close),
            "held" => out.push(Step::Held(rest == "on")),
            "unsaved" => out.push(Step::Unsaved),
            "woke" => out.push(Step::Woke),
            "dump" => out.push(Step::Dump),
            "snap" => out.push(Step::Snap(rest.into())),
            "shot" => out.push(Step::Shot(rest.into())),
            _ => panic!("--play: {l}"),
        }
    }
    out
}

fn press(name: &str) -> Step {
    let mut mods = ModifiersState::empty();
    let mut part = name;
    while let Some((m, rest)) = part.split_once('+') {
        mods |= match m {
            "Ctrl" => ModifiersState::CONTROL,
            "Alt" => ModifiersState::ALT,
            "Shift" => ModifiersState::SHIFT,
            _ => panic!("--play: {name}"),
        };
        part = rest;
    }
    use NamedKey::*;
    let named = [Enter, Escape, Space, Backspace, Delete, Tab, PageUp, PageDown, Home, End, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, F1, F2, F5, F11, F12];
    let key = match named.iter().find(|k| format!("{k:?}") == part) {
        Some(k) => Key::Named(*k),
        None => Key::Character(part.to_lowercase().into()),
    };
    Step::Press { name: name.into(), mods, key }
}

/// `until`: its words are there.
pub static FOUND: AtomicBool = AtomicBool::new(false);
static SLOW: Mutex<Option<Instant>> = Mutex::new(None);
static HUNG: Mutex<Option<Instant>> = Mutex::new(None);
/// The map's thread waits here before it answers (`slow`, in checks only).
pub fn hold_answer() {
    sleep_out(&SLOW);
}
/// And the core's before it takes what came (`hang`).
pub fn hold_core() {
    sleep_out(&HUNG);
}
fn sleep_out(until: &Mutex<Option<Instant>>) {
    // (Not with the lock held: the steps go on.)
    let end = *until.lock().unwrap();
    if let Some(end) = end {
        std::thread::sleep(end.saturating_duration_since(Instant::now()));
    }
}

pub fn run(steps: Vec<Step>, send: impl Fn(Step, Instant) + Send + 'static) {
    // (As the first step it is there before the map is read.)
    if let Some(Step::Slow(ms)) = steps.first() {
        *SLOW.lock().unwrap() = Some(Instant::now() + Duration::from_millis(*ms));
    }
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(700));
        let (mut pace, mut next) = (Duration::ZERO, Instant::now());
        for s in steps {
            if let Step::Pace(us) = s {
                (pace, next) = (Duration::from_micros(us), Instant::now());
                crate::trace::hand(us > 0);
                continue;
            }
            if let Step::Until(_) = s {
                let end = Instant::now() + Duration::from_secs(20);
                FOUND.store(false, Relaxed);
                while !FOUND.load(Relaxed) && Instant::now() < end {
                    send(s.clone(), Instant::now());
                    std::thread::sleep(Duration::from_millis(100));
                }
                continue;
            }
            if let Step::Hang(ms) = s {
                *HUNG.lock().unwrap() = Some(Instant::now() + Duration::from_millis(ms));
                continue;
            }
            if let Step::Slow(ms) = s {
                *SLOW.lock().unwrap() = Some(Instant::now() + Duration::from_millis(ms));
                continue;
            }
            // (A hand does not wait for the app: a step that is late comes with those after it.)
            if !pace.is_zero() {
                next += pace;
                std::thread::sleep(next.saturating_duration_since(Instant::now()));
                send(s, next.min(Instant::now()));
                continue;
            }
            let gap = match &s {
                Step::Wait(ms) => *ms,
                Step::Type(_) => 5,
                _ => 30,
            };
            send(s, Instant::now());
            std::thread::sleep(Duration::from_millis(gap));
        }
    });
}
