//! What goes wrong, on stderr as ever and in `log.txt` in the app's folder,
//! for a start from a menu whose stderr nobody sees. Nothing private goes in
//! the file: an error may quote a line of the game or what was typed, so
//! everything between quotes is cut. Written by a thread of its own.

use std::fs::{File, OpenOptions};
use std::io::{Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Sender, channel};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

/// The file's size; the one before is kept as `log-old.txt`.
const MOST: u64 = 256 * 1024;
/// Of one entry, and entries a minute: the rest are counted.
const LONG: usize = 1500;
const OFTEN: u32 = 60;

struct Log {
    path: PathBuf,
    file: Option<File>,
    size: u64,
    last: String,
    again: u32,
    /// The minute and how many entries it had.
    minute: (u64, u32),
}
static LOG: Mutex<Option<Log>> = Mutex::new(None);
static TO: OnceLock<Sender<String>> = OnceLock::new();

pub fn start(dir: &Path) {
    *LOG.lock().unwrap() = Some(Log { path: dir.join("log.txt"), file: None, size: 0, last: String::new(), again: 0, minute: (0, 0) });
    let (tx, rx) = channel::<String>();
    let _ = TO.set(tx);
    let run = move || {
        for t in rx {
            put(&t);
        }
    };
    let _ = std::thread::Builder::new().name("log".into()).spawn(run);
    let usual = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |p| {
        usual(p);
        let what = p.payload().downcast_ref::<&str>().map(|s| s.to_string()).or(p.payload().downcast_ref::<String>().cloned()).unwrap_or_default();
        let at = p.location().map(|l| format!("{}:{}", l.file(), l.line())).unwrap_or_default();
        put(&clean(&format!("ended by an error at {at}: {what}")));
        crate::ends_without_a_window(&what);
    }));
}

/// Where the file is.
pub fn path() -> Option<PathBuf> {
    LOG.try_lock().ok()?.as_ref().map(|l| l.path.clone())
}

/// On stderr as it is, in the file cleaned.
pub fn say(text: &str) {
    err(text);
    note(text);
}
/// Only on stderr. `eprintln!` ends the app when stderr cannot be written (a full disk under the file it goes to).
pub fn err(text: &str) {
    let _ = writeln!(std::io::stderr(), "{text}");
}
/// Only in the file.
pub fn note(text: &str) {
    if let Some(to) = TO.get() {
        let _ = to.send(clean(text));
    }
}
/// The app ends right after.
pub fn last(text: &str) {
    err(text);
    put(&clean(text));
}

/// Without what stands between quotes, and not without end.
fn clean(text: &str) -> String {
    let mut out = String::new();
    let (mut quoted, mut n) = (false, 0);
    for c in text.chars() {
        match c {
            '"' | '\u{201c}' | '\u{201d}' => {
                quoted = !quoted;
                out += if quoted { "\"…" } else { "\"" };
            }
            // (One without an end hides the row, not the stack under it.)
            '\n' if quoted => {
                quoted = false;
                out.push('\n');
            }
            c if !quoted => out.push(c),
            _ => {}
        }
        n += 1;
        if n > LONG {
            out += " …";
            break;
        }
    }
    out.trim_end().replace('\n', "\n    ")
}

fn put(text: &str) {
    // (A panic in here must not wait for itself.)
    let Ok(mut l) = LOG.try_lock().or_else(|_| {
        std::thread::sleep(std::time::Duration::from_millis(20));
        LOG.try_lock()
    }) else { return };
    if let Some(l) = l.as_mut() {
        l.put(text, SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_secs()));
    }
}

impl Log {
    fn put(&mut self, text: &str, now: u64) {
        if text == self.last {
            self.again += 1;
            return;
        }
        if self.minute.0 != now / 60 {
            self.minute = (now / 60, 0);
        }
        self.minute.1 += 1;
        if self.minute.1 > OFTEN {
            self.again += 1;
            return;
        }
        let mut s = String::new();
        if std::mem::take(&mut self.again) > 0 {
            s += "    (and the like, more than once)\n";
        }
        s += &format!("{} {text}\n", stamp(now));
        self.last = text.to_string();
        let _ = self.write(s.as_bytes());
    }
    fn write(&mut self, b: &[u8]) -> std::io::Result<()> {
        if self.file.is_none() {
            let mut f = crate::system::private(OpenOptions::new().append(true).create(true)).open(&self.path)?;
            self.size = f.seek(SeekFrom::End(0))?;
            self.file = Some(f);
        }
        if self.size > MOST {
            self.file = None;
            std::fs::rename(&self.path, self.path.with_file_name("log-old.txt"))?;
            self.size = 0;
            return self.write(b);
        }
        self.size += b.len() as u64;
        self.file.as_mut().expect("just opened").write_all(b)
    }
}

/// `2026-12-22 22:40:01Z`
fn stamp(s: u64) -> String {
    let (days, t) = (s / 86400, s % 86400);
    // (Howard Hinnant's civil_from_days, for years from 1970 on.)
    let z = days + 719_468;
    let e = z % 146_097;
    let y = (e - e / 1460 + e / 36524 - e / 146_096) / 365;
    let d = e - (365 * y + y / 4 - y / 100);
    let m = (5 * d + 2) / 153;
    let month = if m < 10 { m + 3 } else { m - 9 };
    let year = z / 146_097 * 400 + y + u64::from(month <= 2);
    format!("{year}-{month:02}-{:02} {:02}:{:02}:{:02}Z", d - (153 * m + 2) / 5 + 1, t / 3600, t / 60 % 60, t % 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_quoted_reaches_the_file() {
        let e = "SyntaxError: Unexpected token 'B', \"Borin tells you\"... is not valid JSON\n    at JSON.parse\n  {\"text\":\"secret";
        let c = clean(e);
        assert!(!c.contains("Borin") && !c.contains("secret") && !c.contains("text"), "{c}");
        assert!(c.contains("SyntaxError") && c.contains("at JSON.parse"));
        assert!(clean(&"x".repeat(9999)).chars().count() < LONG + 10);
    }

    #[test]
    fn times() {
        assert_eq!(stamp(0), "1970-01-01 00:00:00Z");
        assert_eq!(stamp(951_782_400), "2000-02-29 00:00:00Z");
        assert_eq!(stamp(1_798_065_601), "2026-12-23 22:40:01Z");
    }

    #[test]
    fn it_stays_small() {
        let d = std::env::temp_dir().join(format!("mumecockpit-log-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let mut l = Log { path: d.join("log.txt"), file: None, size: 0, last: String::new(), again: 0, minute: (0, 0) };
        for i in 0..3000u64 {
            l.put(&format!("{i} {}", "x".repeat(400)), i * 60);
            l.put(&format!("{i} {}", "x".repeat(400)), i * 60); // the same again
        }
        // A burst in a minute.
        for i in 0..1000 {
            l.put(&format!("burst {i}"), 9_999_999);
        }
        let read = |n: &str| std::fs::read_to_string(d.join(n)).unwrap();
        assert!(read("log.txt").len() as u64 + read("log-old.txt").len() as u64 <= 2 * MOST + 4000);
        assert!(read("log.txt").matches("burst").count() <= OFTEN as usize);
        std::fs::remove_dir_all(d).unwrap();
    }
}
