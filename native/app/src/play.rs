//! `--play file`: keys and mouse from a file, for checks in a window nobody
//! looks at. One step per line; places are shares of the window (0..1):
//! `type text`, `key Ctrl+PageUp`, `drag x y x y`, `turn x y x y` (the right button's), `menu x y` (a click of it), `hold x y x y` (and `drop`), `shift on`, `move x y`, `click x y`,
//! `over pane` (its own window has the mouse and keys; none: the client's), `wheel rows`, `to window` (the menus' own: `profile`; none: the client's), `wait ms`, `keys off` (another program has them), `close`, `dump` (the text so far to stdout), `snap picture.ppm`, `shot picture.ppm` (and leave). 30 ms between steps.

use std::time::Duration;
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
    /// The app has the keys, or another program (a check's window never gets them).
    Keys(bool),
    Shot(String),
    /// The same, and stay.
    Snap(String),
    Dump,
    /// The mouse and keys are in that pane's own window from here on.
    Over(String),
    /// The computer has slept, as the app sees it.
    Woke,
    /// The window is asked to close.
    Close,
}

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
            "to" => out.push(Step::To(rest.into())),
            "wait" => out.push(Step::Wait(n[0] as u64)),
            "keys" => out.push(Step::Keys(rest == "on")),
            "over" => out.push(Step::Over(rest.into())),
            "close" => out.push(Step::Close),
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

pub fn run(steps: Vec<Step>, send: impl Fn(Step) + Send + 'static) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(700));
        for s in steps {
            let gap = match &s {
                Step::Wait(ms) => *ms,
                Step::Type(_) => 5,
                _ => 30,
            };
            send(s);
            std::thread::sleep(Duration::from_millis(gap));
        }
    });
}
