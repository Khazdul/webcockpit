//! Windows's Credential Manager: an entry for each service and app folder.

use windows::Win32::Foundation::{ERROR_NOT_FOUND, FILETIME};
use windows::Win32::Security::Credentials::{CRED_FLAGS, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC, CREDENTIALW, CredDeleteW, CredFree, CredReadW, CredWriteW};
use windows::core::{HSTRING, PWSTR};

fn name(service: &str, folder: &str) -> HSTRING {
    format!("mumecockpit {service} {folder}").into()
}

pub fn secret_read(service: &str, folder: &str) -> Option<String> {
    let mut got = std::ptr::null_mut();
    // SAFETY: what comes is read before it is given back.
    unsafe {
        CredReadW(&name(service, folder), CRED_TYPE_GENERIC, None, &mut got).ok()?;
        let c = &*got;
        let secret = if c.CredentialBlobSize == 0 { vec![] } else { std::slice::from_raw_parts(c.CredentialBlob, c.CredentialBlobSize as usize).to_vec() };
        CredFree(got.cast());
        String::from_utf8(secret).ok().filter(|s| !s.is_empty())
    }
}

/// (It takes 2560 bytes; the app's are some 500.)
pub fn secret_write(service: &str, folder: &str, secret: &str) -> bool {
    let name = name(service, folder);
    if secret.is_empty() {
        // SAFETY: a name that ends as it should.
        return match unsafe { CredDeleteW(&name, CRED_TYPE_GENERIC, None) } {
            Ok(()) => true,
            Err(e) => e.code() == ERROR_NOT_FOUND.to_hresult(),
        };
    }
    let mut bytes = secret.as_bytes().to_vec();
    let c = CREDENTIALW {
        Flags: CRED_FLAGS(0),
        Type: CRED_TYPE_GENERIC,
        TargetName: PWSTR(name.as_ptr().cast_mut()),
        LastWritten: FILETIME::default(),
        CredentialBlobSize: bytes.len() as u32,
        CredentialBlob: bytes.as_mut_ptr(),
        Persist: CRED_PERSIST_LOCAL_MACHINE,
        ..Default::default()
    };
    // SAFETY: all that `c` points at lives until it has been copied; none of it is written.
    let done = unsafe { CredWriteW(&c, 0) };
    if let Err(e) = &done {
        eprintln!("the keyring: {e}");
    }
    done.is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_secret_is_kept_changed_and_taken_away() {
        let (s, f) = ("http://127.0.0.1:1", format!("C:\\test å {}", std::process::id()));
        assert_eq!(secret_read(s, &f), None);
        assert!(secret_write(s, &f, "") && secret_write(s, &f, "a \u{1f511}") && secret_write(s, &f, &"b".repeat(2500)));
        assert_eq!(secret_read(s, &f), Some("b".repeat(2500)));
        assert!(secret_write(s, &f, ""));
        assert_eq!(secret_read(s, &f), None);
    }
}
