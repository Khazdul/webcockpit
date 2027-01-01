//! What the map has reckoned out of its file, kept from one start to the next
//! (core/map3d/kept.ts), in `map/` of the system's folder for such (`folder::cache`). Copies only. Each has the
//! app's version, its own full name (program, map, what), its length and its sum
//! in front: one that is not whole or not what it says is removed and made again.
//! Read on the map's own thread, written on another: the text waits for neither.

use crate::folder;
use crate::js::{Args, Ret, Scope, read_packed, s, write_packed};
use ring::digest::{Context, SHA256, digest};
use std::cell::RefCell;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::mpsc::{Sender, channel};
use std::time::Duration;

/// All of it on the disk is never more, bytes (the Landscape's is some 43 MB).
const MOST: u64 = 160 << 20;
/// One that is being written, by this app or another beside it; what a crash left of it goes after an hour.
const HALF: &str = ".part";
const LEFT: Duration = Duration::from_secs(3600);

struct Shelf {
    dir: PathBuf,
    /// The program that made it: what another version has made is not read.
    by: String,
    /// The disk has a thread of its own, from the first that is kept.
    to: Option<Sender<(String, Vec<u8>)>>,
}
thread_local!(static SHELF: RefCell<Option<Shelf>> = const { RefCell::new(None) });

/// `dir`: nobody else's, what is not known in it is removed. `program`: all that has a say in what comes out.
pub fn open(dir: &Path, program: &str) {
    let by = short(format!("{} {program}", env!("CARGO_PKG_VERSION")).as_bytes());
    SHELF.set(Some(Shelf { dir: dir.into(), by, to: None }));
}
pub fn short(of: &[u8]) -> String {
    digest(&SHA256, of).as_ref()[..8].iter().map(|b| format!("{b:02x}")).collect()
}
/// A name is `<map>-<what>`; nothing in it leads out of the folder.
fn named(by: &str, name: &str) -> Option<String> {
    name.chars().all(|c| c.is_ascii_alphanumeric() || "-.".contains(c)).then(|| format!("{by}-{name}"))
}
fn files(dir: &Path) -> impl Iterator<Item = (String, PathBuf, std::fs::Metadata)> {
    let all = std::fs::read_dir(dir).into_iter().flatten().flatten();
    all.filter_map(|f| Some((f.file_name().into_string().ok()?, f.path(), f.metadata().ok()?)))
}
/// Of other versions and other maps nothing stays.
pub fn clear(dir: &Path, name: &str) {
    let mine = name.splitn(3, '-').take(2).collect::<Vec<_>>().join("-") + "-";
    for (name, path, m) in files(dir) {
        let gone = if name.ends_with(HALF) { m.modified().ok().and_then(|t| t.elapsed().ok()).is_some_and(|t| t > LEFT) } else { !name.starts_with(&mine) };
        if gone {
            _ = std::fs::remove_file(path);
        }
    }
}

/// What stands in front: what it is, how long, its sum.
fn head(name: &str, body: &[u8]) -> Vec<u8> {
    let mut h = format!("mumecockpit {}\n{name}\n", env!("CARGO_PKG_VERSION")).into_bytes();
    h.extend((body.len() as u64).to_le_bytes());
    let mut sum = Context::new(&SHA256);
    sum.update(&h);
    sum.update(body);
    h.extend(sum.finish().as_ref());
    h
}
/// Written beside it first, then moved over it: two apps at once each move a whole one. (Not waited for on the disk: the sum tells of what a crash left.)
pub fn write(dir: &Path, name: &str, body: &[u8]) -> io::Result<()> {
    folder::make(dir)?;
    let there: u64 = files(dir).filter(|f| f.0 != name).map(|f| f.2.len()).sum();
    if there + body.len() as u64 > MOST {
        return Err(io::Error::other("it would be too large"));
    }
    let half = dir.join(format!("{name}.{}{HALF}", std::process::id()));
    let done = (|| {
        let mut f = folder::private_file(&half)?;
        f.write_all(&head(name, body))?;
        f.write_all(body)?;
        drop(f);
        std::fs::rename(&half, dir.join(name))
    })();
    if done.is_err() {
        _ = std::fs::remove_file(half);
    }
    done
}
/// The whole file and where its body begins; one that is not as it was written is removed.
pub fn read(dir: &Path, name: &str) -> Option<(Vec<u8>, usize)> {
    let path = dir.join(name);
    let long = std::fs::metadata(&path).ok()?.len();
    let b = if long > MOST { vec![] } else { std::fs::read(&path).ok()? };
    let at = head(name, &[]).len();
    if b.len() >= at && head(name, &b[at..]) == b[..at] {
        return Some((b, at));
    }
    spoilt(&path);
    None
}
fn spoilt(path: &Path) {
    crate::log::note(&format!("the map's cache: {} is spoilt and is made again", path.display()));
    _ = std::fs::remove_file(path);
}

/// `kept(name)`: a copy of it, or undefined.
pub fn kept(scope: &mut Scope, a: Args, mut r: Ret) {
    let name = s(scope, &a, 0);
    let Some((dir, name)) = SHELF.with_borrow(|h| h.as_ref().and_then(|h| Some((h.dir.clone(), named(&h.by, &name)?)))) else { return };
    let Some((b, at)) = read(&dir, &name) else { return };
    match read_packed(scope, &b[at..]) {
        Some(v) => r.set(v),
        None => spoilt(&dir.join(name)),
    }
}
/// `unkeep(map)`: all that is kept of it goes, now.
pub fn unkeep(scope: &mut Scope, a: Args, _: Ret) {
    let map = s(scope, &a, 0);
    SHELF.with_borrow(|h| {
        let Some(h) = h else { return };
        let Some(mine) = named(&h.by, &format!("{map}-")) else { return };
        for (_, path, _) in files(&h.dir).filter(|f| f.0.starts_with(&mine) && !f.0.ends_with(HALF)) {
            _ = std::fs::remove_file(path);
        }
    });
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
                    if let Err(e) = write(&dir, &name, &b) {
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

    fn folder_of(test: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("mumecockpit-shelf-{test}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn only_what_is_whole_is_read() {
        let dir = folder_of("whole");
        let (name, body) = ("v1-m1-world", vec![7u8; 5000]);
        let path = dir.join(name);
        let good = || {
            write(&dir, name, &body).unwrap();
            std::fs::read(&path).unwrap()
        };
        let all = good();
        let (b, at) = read(&dir, name).unwrap();
        assert_eq!(b[at..], body);
        assert_eq!(files(&dir).count(), 1, "nothing half stays");
        let flipped = |i: usize| {
            let mut b = all.clone();
            b[i] ^= 1;
            b
        };
        let other = String::from_utf8_lossy(&all[..12]).into_owned() + "0.0.0";
        let mut version = other.into_bytes();
        version.extend(&all[12 + env!("CARGO_PKG_VERSION").len()..]);
        let mut longer = all.clone();
        longer.push(0);
        for (what, bad) in [("empty", vec![]), ("cut", all[..all.len() / 2].to_vec()), ("cut in its head", all[..20].to_vec()), ("longer", longer), ("flipped", flipped(at + 99)), ("sum flipped", flipped(at - 1)), ("another version's", version)] {
            std::fs::write(&path, bad).unwrap();
            assert!(read(&dir, name).is_none(), "{what}");
            assert!(!path.exists(), "{what}: it is gone");
            good();
            assert!(read(&dir, name).is_some(), "{what}: written again");
        }
        std::fs::rename(&path, dir.join("v1-m2-world")).unwrap();
        assert!(read(&dir, "v1-m2-world").is_none(), "another map's");
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn two_at_once_never_leave_half() {
        let dir = folder_of("two");
        std::thread::scope(|t| {
            for k in 0..2u8 {
                let dir = &dir;
                // (Two apps have two process numbers: here two names stand for them.)
                t.spawn(move || for i in 0..40 { write(dir, if k == 0 { "v-m-a" } else { "v-m-b" }, &vec![i; 90_000]).unwrap() });
            }
            for _ in 0..200 {
                for n in ["v-m-a", "v-m-b"] {
                    let there = dir.join(n).exists();
                    assert!(read(&dir, n).is_some() || !there);
                }
            }
        });
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn only_this_version_and_this_map_stay() {
        let dir = folder_of("stay");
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
