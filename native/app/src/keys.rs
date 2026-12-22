//! The web client's names for keys (src/script/keys.ts `keyNameFromEvent`),
//! from the physical key: `Ctrl+Shift+F1`, `Numpad0`, `A`.

use winit::keyboard::{KeyCode, ModifiersState, PhysicalKey};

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

#[cfg(test)]
mod tests {
    use super::*;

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
}
