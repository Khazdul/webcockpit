//! The login keychain.

use security_framework::passwords::{delete_generic_password, get_generic_password, set_generic_password};

/// What an entry is called there: the player may see it in Keychain Access.
fn name(service: &str) -> String {
    format!("MUME Cockpit {service}")
}
/// errSecItemNotFound
const NONE: i32 = -25300;

pub fn secret_read(service: &str, folder: &str) -> Option<String> {
    match get_generic_password(&name(service), folder) {
        Ok(b) => String::from_utf8(b).ok().filter(|s| !s.is_empty()),
        Err(e) => {
            if e.code() != NONE {
                eprintln!("the keychain: {e}");
            }
            None
        }
    }
}

pub fn secret_write(service: &str, folder: &str, secret: &str) -> bool {
    let done = if secret.is_empty() { delete_generic_password(&name(service), folder) } else { set_generic_password(&name(service), folder, secret.as_bytes()) };
    match done {
        Ok(()) => true,
        Err(e) if e.code() == NONE && secret.is_empty() => true,
        Err(e) => {
            eprintln!("the keychain: {e}");
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_is_kept_changed_and_taken_away() {
        let (service, folder) = ("http://test.invalid", &*format!("/test/{}", std::process::id()));
        assert_eq!(secret_read(service, folder), None);
        assert!(secret_write(service, folder, ""));
        for s in ["one", "två"] {
            assert!(secret_write(service, folder, s));
            assert_eq!(secret_read(service, folder).as_deref(), Some(s));
        }
        assert_eq!(secret_read(service, "/another"), None);
        assert!(secret_write(service, folder, ""));
        assert_eq!(secret_read(service, folder), None);
    }
}
