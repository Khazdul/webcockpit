//! What is said without a window of the app's: by zenity, kdialog or xmessage, whichever there is, or else as a
//! notice from the desktop. On stderr always.

use std::collections::HashMap;
use std::io::Write;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};
use zbus::{Connection, Proxy, Variant};

pub const GRAPHICS_HELP: &str = "Update the system, so that Mesa or the graphics card's own driver is new, and start the computer again.";

pub fn alert(title: &str, text: &str) {
    let _ = writeln!(std::io::stderr(), "{title}\n\n{text}");
    if !by_a_program(title, text, run) {
        notice(title, text);
    }
}

/// One that stands until it is taken away: the desktop's own notice, over D-Bus.
fn notice(title: &str, body: &str) {
    let told = pollster::block_on(async {
        let c = Connection::session().await?;
        let at = Proxy::new(&c, "org.freedesktop.Notifications", "/org/freedesktop/Notifications", "org.freedesktop.Notifications").await?;
        let body = body.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
        let hints = HashMap::from([("urgency", Variant::from(2u8))]);
        at.call_method("Notify", &("MUME Cockpit", 0u32, "dialog-error", title, body.as_str(), &[] as &[&str], hints, 0i32)).await
    });
    let _: zbus::Result<_> = told;
}

/// One that shows a box and waits until it has been read.
fn by_a_program(title: &str, text: &str, run: impl Fn(&str, &[&str]) -> bool) -> bool {
    let named = format!("--title={title}");
    let words = format!("--text={text}");
    let plain = format!("{title}\n\n{text}");
    run("zenity", &["--error", "--no-markup", "--width=520", &named, &words]) || run("kdialog", &["--title", title, "--error", text]) || run("xmessage", &["-center", &plain])
}

/// Whether it showed something: not one that is missing, or that failed before anybody could have read it.
fn run(program: &str, args: &[&str]) -> bool {
    let begun = Instant::now();
    let done = Command::new(program).args(args).env_remove(crate::graphics::NO_THROTTLE).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).status();
    done.is_ok_and(|s| s.success() || begun.elapsed() > Duration::from_millis(400))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[test]
    fn the_first_program_there_is_shows_it_and_no_other() {
        let asked = RefCell::new(vec![]);
        let with = |there: &'static str| {
            asked.borrow_mut().clear();
            by_a_program("T", "a <b> & c", |p, a| {
                assert!(a.iter().any(|a| a.contains("a <b> & c")));
                asked.borrow_mut().push(p.to_string());
                p == there
            })
        };
        assert!(with("zenity") && *asked.borrow() == ["zenity"]);
        assert!(with("kdialog") && *asked.borrow() == ["zenity", "kdialog"]);
        assert!(!with("none") && asked.borrow().len() == 3);
        assert!(!run("mumecockpit-no-such-program", &[]) && !run("false", &[]) && run("true", &[]));
    }
}
