//! What the map has reckoned out of its file, kept from one start to the next
//! (core/map3d/kept.ts): `cache/` in the app's folder. Copies only: what is not
//! there is made again, so nothing that goes wrong here is more than time lost.

use crate::folder;
use crate::js::{Args, Ret, Scope, read_packed, s, write_packed};
use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Sender, channel};

struct Shelf {
    dir: PathBuf,
    /// The program that made it: what another version has made is not read.
    by: String,
    /// The disk has a thread of its own, from the first that is kept.
    to: Option<Sender<(String, Vec<u8>)>>,
}
thread_local!(static SHELF: RefCell<Option<Shelf>> = const { RefCell::new(None) });

/// `program`: all that has a say in what comes out.
pub fn open(app: &Path, program: &str) {
    let sum = ring::digest::digest(&ring::digest::SHA256, format!("{} {program}", env!("CARGO_PKG_VERSION")).as_bytes());
    let by = sum.as_ref()[..8].iter().map(|b| format!("{b:02x}")).collect();
    SHELF.set(Some(Shelf { dir: app.join("cache"), by, to: None }));
}
/// A name is `<map>-<what>`; nothing in it leads out of the folder.
fn named(by: &str, name: &str) -> Option<String> {
    name.chars().all(|c| c.is_ascii_alphanumeric() || "-.".contains(c)).then(|| format!("{by}-{name}"))
}
/// Of other versions and other maps nothing stays.
fn clear(dir: &Path, name: &str) {
    let mine = name.splitn(3, '-').take(2).collect::<Vec<_>>().join("-") + "-";
    for f in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if !f.file_name().to_string_lossy().starts_with(&mine) {
            _ = std::fs::remove_file(f.path());
        }
    }
}

/// `kept(name)`: a copy of it, or undefined.
pub fn kept(scope: &mut Scope, a: Args, mut r: Ret) {
    let name = s(scope, &a, 0);
    let path = SHELF.with_borrow(|h| h.as_ref().and_then(|h| Some(h.dir.join(named(&h.by, &name)?))));
    if let Some(v) = path.and_then(|p| std::fs::read(p).ok()).and_then(|b| read_packed(scope, &b)) {
        r.set(v);
    }
}
/// `keep(name, value)`: copied now, written by and by, in the order they came.
pub fn keep(scope: &mut Scope, a: Args, _: Ret) {
    let name = s(scope, &a, 0);
    let Some(b) = write_packed(scope, a.get(1)) else { return };
    SHELF.with_borrow_mut(|h| {
        let Some(h) = h else { return };
        let Some(name) = named(&h.by, &name) else { return };
        if h.to.is_none() {
            let (tx, rx) = channel::<(String, Vec<u8>)>();
            let dir = h.dir.clone();
            let go = move || {
                let mut last = String::new();
                for (name, b) in rx {
                    let of = name.rsplit_once('-').map_or("", |n| n.0);
                    if of != last {
                        last = of.into();
                        clear(&dir, &name);
                    }
                    if let Err(e) = folder::make(&dir).and_then(|()| folder::write(&dir.join(&name), &b, true)) {
                        // (A full disk: the next start makes it again.)
                        return crate::log::note(&format!("the map's cache is not written: {e}"));
                    }
                }
            };
            _ = std::thread::Builder::new().name("shelf".into()).spawn(go);
            h.to = Some(tx);
        }
        _ = h.to.as_ref().expect("the shelf's thread").send((name, b));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_stay_in_the_folder() {
        assert_eq!(named("ab", "0f-land.houses").as_deref(), Some("ab-0f-land.houses"));
        assert!(named("ab", "../x").is_none());
        assert!(named("ab", "a/b").is_none());
    }

    #[test]
    fn only_this_version_and_this_map_stay() {
        let dir = std::env::temp_dir().join(format!("mumecockpit-shelf-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for f in ["v1-m1-world", "v2-m1-world", "v2-m2-world", "v2-m2-land.houses"] {
            std::fs::write(dir.join(f), "x").unwrap();
        }
        clear(&dir, "v2-m2-land");
        let mut left: Vec<_> = std::fs::read_dir(&dir).unwrap().map(|f| f.unwrap().file_name().into_string().unwrap()).collect();
        left.sort();
        assert_eq!(left, ["v2-m2-land.houses", "v2-m2-world"]);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
