//! The desktop's keyring, through libsecret's own program: the secret goes
//! by a pipe, never on a command line. Where that is not installed (Debian's and
//! Ubuntu's desktops) the keyring is spoken to over D-Bus, with the same entry.

#[path = "keyring_bus.rs"]
mod bus;

use std::io::Write;
use std::process::{Command, Stdio};
use std::sync::OnceLock;

fn has_tool() -> bool {
    static HAS: OnceLock<bool> = OnceLock::new();
    *HAS.get_or_init(|| std::env::var_os("PATH").is_some_and(|p| std::env::split_paths(&p).any(|d| d.join("secret-tool").is_file())))
}

fn said<T: Default>(e: zbus::Error) -> T {
    { use std::io::Write; let _ = writeln!(std::io::stderr(), "the keyring: {e}"); }
    T::default()
}
fn run(what: &[&str], (service, folder): (&str, &str), secret: Option<&str>) -> Option<String> {
    let mut c = Command::new("secret-tool");
    c.args(what).args(["application", "mumecockpit", "service", service, "folder", folder]);
    c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    let mut child = c.spawn().ok()?;
    let mut pipe = child.stdin.take()?;
    if let Some(s) = secret {
        pipe.write_all(s.as_bytes()).ok()?;
    }
    drop(pipe);
    let out = child.wait_with_output().ok()?;
    out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
}

pub fn secret_read(service: &str, folder: &str) -> Option<String> {
    if !has_tool() {
        return bus::read(service, folder).unwrap_or_else(said);
    }
    run(&["lookup"], (service, folder), None).filter(|s| !s.is_empty())
}

pub fn secret_write(service: &str, folder: &str, secret: &str) -> bool {
    if !has_tool() {
        return bus::write(service, folder, secret).map(|()| true).unwrap_or_else(said);
    }
    if secret.is_empty() {
        // (It refuses when there was none.)
        return run(&["clear"], (service, folder), None).is_some() || secret_read(service, folder).is_none();
    }
    run(&["store", "--label=MUME Cockpit for the desktop"], (service, folder), Some(secret)).is_some()
}
