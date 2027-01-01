//! The web client's names for keys (src/script/keys.ts `keyNameFromEvent`),
//! from the physical key: `Ctrl+Shift+F1`, `Numpad0`, `A`.

use winit::keyboard::{Key, KeyCode, ModifiersState, NamedKey, PhysicalKey};

pub fn name(key: PhysicalKey, m: ModifiersState) -> Option<String> {
    use KeyCode::*;
    let PhysicalKey::Code(code) = key else { return None };
    if matches!(code, ShiftLeft | ShiftRight | ControlLeft | ControlRight | AltLeft | AltRight | SuperLeft | SuperRight | CapsLock | NumLock | Fn | FnLock) {
        return None;
    }
    // winit's names are the browsers' (`KeyboardEvent.code`).
    let raw = format!("{code:?}");
    let part = raw.strip_prefix("Key").or(raw.strip_prefix("Digit")).unwrap_or(&raw);
    let mut s = String::new();
    for (on, n) in [(m.control_key(), "Ctrl+"), (m.alt_key(), "Alt+"), (m.shift_key(), "Shift+"), (m.super_key(), "Meta+")] {
        if on {
            s += n;
        }
    }
    Some(s + part)
}

/// AltGr is no modifier to winit: only the key itself is seen to go down
/// (`AltGraph`) and up, which may name another key by then.
#[derive(Default)]
pub struct AltGr(Option<PhysicalKey>);

impl AltGr {
    pub fn key(&mut self, place: PhysicalKey, key: &Key, down: bool) {
        if down && *key == Key::Named(NamedKey::AltGraph) {
            self.0 = Some(place);
        } else if !down && self.0 == Some(place) {
            self.0 = None;
        }
    }
    /// The window lost the keys: what is let go now is not seen.
    pub fn lost(&mut self) {
        self.0 = None;
    }
    pub fn held(&self) -> bool {
        self.0.is_some()
    }
}

/// The key pressed right after a dead key that ran a macro, as if that one had
/// not been: winit forgets a dead key at the next key it reads, and has read
/// that already when both came at once (the app was busy for a moment). `bare`
/// is the key without modifiers. None: it is as it should be.
pub fn unaccented(bare: &Key, key: &Key, text: Option<&str>) -> Option<Key> {
    let (Key::Character(b), false) = (bare, matches!(key, Key::Dead(_))) else {
        return (*bare == Key::Named(NamedKey::Space) && text != Some(" ")).then(|| bare.clone());
    };
    match text {
        Some(t) if t.to_lowercase() == b.to_lowercase() => None,
        // Accented: a letter, in the case it came in.
        Some(t) if b.chars().all(char::is_alphabetic) && t.chars().all(char::is_alphabetic) => {
            Some(Key::Character(if t.chars().any(char::is_uppercase) { b.to_uppercase().into() } else { b.clone() }))
        }
        // No such accented sign: neither came.
        None => Some(bare.clone()),
        _ => None,
    }
}

/// Whether a bound key may run its macro (src/ui/input-pane.ts `runMacro`):
/// not under a mask (it would be the password), not with AltGr (it writes a
/// sign), and in a pane's text field not when the field has a use for it.
pub fn may_run(masked: bool, altgr: bool, field: bool, m: ModifiersState, key: &Key, text: Option<&str>) -> bool {
    !masked && !altgr && !(field && writes(m, key, text))
}

/// A text field's own keys: what writes, moves in it, or ends it.
fn writes(m: ModifiersState, key: &Key, text: Option<&str>) -> bool {
    use NamedKey::*;
    if m.alt_key() || m.super_key() {
        return false;
    }
    match key {
        Key::Named(Backspace | Delete | ArrowLeft | ArrowRight | Home | End) => true,
        Key::Named(Space | Enter | Escape | Tab | ArrowUp | ArrowDown | PageUp | PageDown) => !m.control_key(),
        Key::Character(c) if m.control_key() => matches!(c.as_str(), "a" | "c" | "v" | "x"),
        Key::Dead(_) => !m.control_key(),
        _ => !m.control_key() && text.is_some_and(|t| t.chars().any(|c| !c.is_control())),
    }
}

/// An alias's pattern of plain text and `%1`: told by the core among the macros' names (core/openers.ts).
pub struct Shape {
    end: bool,
    parts: Vec<String>,
}
impl Shape {
    pub fn read(name: &str) -> Option<Self> {
        let (end, parts) = name.strip_prefix('~')?.split_once('\0')?;
        Some(Self { end: end == "$", parts: parts.split('\0').map(String::from).collect() })
    }
    pub fn fits(&self, line: &str) -> bool {
        let (mut rest, last) = (line, self.parts.len() - 1);
        for (i, part) in self.parts.iter().enumerate() {
            if i == 0 && !rest.starts_with(&**part) || i == last && self.end && !rest.ends_with(&**part) {
                return false;
            }
            let Some(at) = rest.find(&**part) else { return false };
            rest = &rest[at + part.len()..];
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_accent_that_came_too_late_to_forget_is_taken_off() {
        let c = |s: &str| Key::Character(s.into());
        let un = |bare: &str, came: &str| unaccented(&c(bare), &c(came), Some(came));
        assert_eq!(un("o", "ó"), Some(c("o")));
        assert_eq!(un("o", "Ó"), Some(c("O")));
        assert_eq!(unaccented(&c("w"), &Key::Unidentified(winit::keyboard::NativeKey::Unidentified), None), Some(c("w")));
        // Nothing to take off: a plain key, a shifted one, the Swedish keys, a shifted sign.
        assert!([("o", "o"), ("o", "O"), ("ö", "ö"), ("ö", "Ö"), ("2", "\"")].iter().all(|(b, t)| un(b, t).is_none()));
        let space = Key::Named(NamedKey::Space);
        assert_eq!(unaccented(&space, &space, Some("´")), Some(space.clone()));
        assert_eq!(unaccented(&space, &space, Some(" ")), None);
    }

    #[test]
    fn a_macro_waits_for_the_password_the_field_and_altgr() {
        let none = ModifiersState::empty();
        let c = |s: &str| Key::Character(s.into());
        let run = |masked, altgr, field, m, key: Key| may_run(masked, altgr, field, m, &key, key.to_text());
        let f1 = || Key::Named(NamedKey::F1);
        assert!(run(false, false, false, none, c("j")) && run(false, false, false, none, f1()));
        assert!(!run(true, false, false, none, c("j")) && !run(true, false, false, none, f1()));
        assert!(!run(false, true, false, none, c("@")));
        // In a field: what writes there is the field's.
        for k in [c("j"), c("8"), Key::Named(NamedKey::Backspace), Key::Named(NamedKey::Enter), Key::Named(NamedKey::ArrowUp), Key::Dead(Some('´'))] {
            assert!(!run(false, false, true, none, k.clone()), "{k:?}");
            assert!(run(false, false, false, none, k));
        }
        assert!(!run(false, false, true, ModifiersState::SHIFT, c("J")));
        assert!(!run(false, false, true, ModifiersState::CONTROL, c("v")));
        assert!(run(false, false, true, none, f1()));
        assert!(run(false, false, true, ModifiersState::ALT, c("j")));
        assert!(run(false, false, true, ModifiersState::CONTROL, c("j")));
    }

    #[test]
    fn altgr_is_held_until_its_own_key_comes_up() {
        let (right, two) = (PhysicalKey::Code(KeyCode::AltRight), PhysicalKey::Code(KeyCode::Digit2));
        let mut a = AltGr::default();
        a.key(right, &Key::Named(NamedKey::Alt), true); // a layout without AltGr
        assert!(!a.held());
        a.key(right, &Key::Named(NamedKey::AltGraph), true);
        a.key(two, &Key::Character("@".into()), true);
        a.key(two, &Key::Character("@".into()), false);
        assert!(a.held());
        a.key(right, &Key::Named(NamedKey::Alt), false);
        assert!(!a.held());
        a.key(right, &Key::Named(NamedKey::AltGraph), true);
        a.lost();
        assert!(!a.held());
    }

    #[test]
    fn names() {
        let n = |c, m| name(PhysicalKey::Code(c), m);
        assert_eq!(n(KeyCode::KeyA, ModifiersState::ALT).as_deref(), Some("Alt+A"));
        assert_eq!(n(KeyCode::Digit1, ModifiersState::empty()).as_deref(), Some("1"));
        assert_eq!(n(KeyCode::F1, ModifiersState::SHIFT | ModifiersState::CONTROL).as_deref(), Some("Ctrl+Shift+F1"));
        assert_eq!(n(KeyCode::Numpad0, ModifiersState::empty()).as_deref(), Some("Numpad0"));
        assert_eq!(n(KeyCode::ArrowUp, ModifiersState::ALT).as_deref(), Some("Alt+ArrowUp"));
        assert_eq!(n(KeyCode::ShiftLeft, ModifiersState::SHIFT), None);
    }

    #[test]
    fn a_pattern_fits_as_the_core_has_it() {
        let fits = |shape: &str, line| Shape::read(shape).unwrap().fits(line);
        assert!(fits("~\0\0 inn", "find inn") && fits("~\0\0 inn", "the inns"));
        assert!(!fits("~\0\0 inn", "kill orc") && !fits("~\0\0 inn", "inn"));
        assert!(fits("~$\0go\0 far", "go very far") && !fits("~$\0go\0 far", "go far off") && !fits("~$\0go\0 far", "ago far"));
        assert!(Shape::read("F5").is_none());
    }
}
