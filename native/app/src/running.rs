//! Which script is running (src/scripts/guard.ts): a start that finds a name
//! here knows that the app went away in the middle of that script's call, and
//! turns it off. Written before each call and after, so it is one write to a
//! file that stands open: what the system has taken is there however the
//! program ends.

use std::fs::{File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;

/// `running` in the app's folder: the name's length (4 bytes) and the name.
pub struct Running(Option<File>);

impl Running {
    /// The file, and the name an earlier start left in it.
    pub fn open(dir: &Path) -> (Running, Option<String>) {
        Running::named(dir, "running")
    }
    /// The same for something else that may take the app with it: a file of its own.
    pub fn named(dir: &Path, file: &str) -> (Running, Option<String>) {
        let f = crate::system::private(OpenOptions::new().read(true).write(true).create(true).truncate(false)).open(dir.join(file));
        if let Err(e) = &f {
            crate::log::say(&format!("{file}: {e}"));
        }
        let left = f.as_ref().ok().and_then(|mut f| {
            let mut n = [0; 4];
            f.read_exact(&mut n).ok()?;
            let n = u32::from_le_bytes(n) as u64;
            if n == 0 || n > f.metadata().ok()?.len().saturating_sub(4) {
                return None;
            }
            let mut name = vec![0; n as usize];
            f.read_exact(&mut name).ok()?;
            String::from_utf8(name).ok()
        });
        (Running(f.ok()), left)
    }

    /// '': none runs. False: the file did not take it.
    pub fn set(&self, name: &str) -> bool {
        let Some(mut f) = self.0.as_ref() else { return false };
        let mut b = Vec::with_capacity(4 + name.len());
        b.extend((name.len() as u32).to_le_bytes());
        b.extend(name.as_bytes());
        f.seek(SeekFrom::Start(0)).and_then(|_| f.write_all(&b)).is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_name_is_there_for_the_next_start_until_the_call_ends() {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-running", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        let (r, left) = Running::open(&d);
        assert_eq!(left, None);
        assert!(r.set("a long name, å"));
        assert_eq!(Running::open(&d).1.as_deref(), Some("a long name, å"));
        assert!(r.set("b"));
        assert_eq!(Running::open(&d).1.as_deref(), Some("b"));
        assert!(r.set(""));
        assert_eq!(Running::open(&d).1, None);
        std::fs::write(d.join("running"), b"\xff\xff\xff\xffx").unwrap();
        assert_eq!(Running::open(&d).1, None);
        std::fs::remove_dir_all(&d).unwrap();
        let (none, left) = Running::open(&d);
        assert!(left.is_none() && !none.set("x"));
    }
}
