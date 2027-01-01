//! New versions of the app. A small file at GitHub says what is newest for
//! each system; it is signed as a whole, so nobody else can say it, and it
//! holds the program's own sum. `tools/release.mjs` writes it. What is fetched is
//! put in place by the system (`system::update_put`), and the version before is kept.
//!
//! `update.json` in the player's folder follows a new version until it has
//! reached its start page. One that does not is taken back: at once by the version before, which waits
//! for it (`hand_over`), or at the next start by itself (`begin`).

use crate::cloud::Done;
use crate::{folder, log, store, system};
use ring::{digest, signature};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::OpenOptions;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

/// (`MUMECOCKPIT_VERSION` at the build: another number, for a check of the update itself.)
pub const VERSION: &str = match option_env!("MUMECOCKPIT_VERSION") {
    Some(v) => v,
    None => env!("CARGO_PKG_VERSION"),
};
/// This program's place in the list: `linux-x86_64`, `windows-x86_64`, `macos-aarch64`.
fn system_name() -> String {
    format!("{}-{}", std::env::consts::OS, std::env::consts::ARCH)
}

/// The list, always at the same place (a release of its own, whose file is replaced).
const LIST: &str = "https://github.com/Khazdul/webcockpit/releases/download/native-latest/latest.json";
/// Whose signature is good: Ed25519, in hex. The secret half is `RELEASE_KEY` at GitHub, and the owner has it.
const KEYS: &[&str] = &["2f5f34f0112c5bf07203c2c3609c8b09d22b3a3522d18c4731fbc9964d65f6d0"];

/// The list is some hundred bytes a system.
const LIST_MOST: u64 = 64 << 10;
/// Far more than the app; nothing bigger is begun on.
const FILE_MOST: u64 = 1 << 30;
/// So long the version before waits for the new one's start page.
const WATCH: Duration = Duration::from_secs(60);

/// Where the list is, and what it is checked with.
struct Source {
    list: String,
    keys: Vec<Vec<u8>>,
    /// A server on this machine, for checks: http is good enough.
    local: bool,
}
struct Me {
    source: Source,
    dir: PathBuf,
    /// Where the new file is written first, or why this app does not replace itself where it lies.
    to: Result<PathBuf, String>,
    begun: Begun,
    found: Mutex<Option<One>>,
    so_far: AtomicU64,
    stop: AtomicBool,
}
static ME: OnceLock<Me> = OnceLock::new();

// --------------------------------------------------------------- the list

#[derive(Deserialize)]
struct Letter {
    /// The list as text: these very bytes are signed.
    signed: String,
    signature: String,
}
#[derive(Deserialize)]
struct List {
    /// For an app that does not replace itself.
    page: String,
    systems: HashMap<String, One>,
}
#[derive(Deserialize, Clone, Debug, PartialEq)]
struct One {
    version: String,
    url: String,
    size: u64,
    sha256: String,
}

fn from_hex(s: &str) -> Option<Vec<u8>> {
    let s = s.trim().as_bytes();
    s.chunks(2).map(|c| u8::from_str_radix(std::str::from_utf8(c).ok().filter(|c| c.len() == 2 && !c.starts_with('+'))?, 16).ok()).collect()
}
/// `1.2.3` for comparing; nothing else is a version.
fn number(v: &str) -> Option<[u64; 3]> {
    let n: Vec<u64> = v.split('.').map(|p| p.parse().ok()).collect::<Option<_>>()?;
    n.try_into().ok()
}
/// What the list has for `system`, when one of `keys` signed it.
fn read_list(letter: &[u8], keys: &[Vec<u8>], system: &str) -> Result<(String, Option<One>), String> {
    let letter: Letter = serde_json::from_slice(letter).map_err(|_| "the list of versions does not read")?;
    let sign = from_hex(&letter.signature).ok_or("the list's signature does not read")?;
    let good = |k: &Vec<u8>| signature::UnparsedPublicKey::new(&signature::ED25519, k).verify(letter.signed.as_bytes(), &sign).is_ok();
    if !keys.iter().any(good) {
        return Err("the list of versions is not signed by us".into());
    }
    let mut list: List = serde_json::from_str(&letter.signed).map_err(|_| "the list of versions does not read")?;
    Ok((list.page, list.systems.remove(system)))
}
fn is_news(one: &One, failed: &str) -> bool {
    let new = number(&one.version);
    new.is_some() && new > number(VERSION) && new > number(failed)
}

// ------------------------------------------------------------- the network

/// The body of `url`; GitHub leads on to where its files lie, and only over https.
fn ask(url: &str, local: bool, most: Duration) -> Result<ureq::Body, String> {
    use ureq::config::IpFamily::{Any, Ipv4Only};
    let ask = |family| {
        let agent = ureq::Agent::config_builder()
            .https_only(!local)
            .ip_family(family)
            .timeout_connect(Some(Duration::from_secs(20)))
            .timeout_recv_response(Some(Duration::from_secs(30)))
            .timeout_global(Some(most))
            .user_agent(concat!("MumeCockpitDesktop/", env!("CARGO_PKG_VERSION")))
            .build()
            .new_agent();
        agent.get(url).call()
    };
    // (IPv4 first: cloud.rs `http`.)
    let got = ask(Ipv4Only).or_else(|e| if matches!(e, ureq::Error::HostNotFound | ureq::Error::ConnectionFailed) { ask(Any) } else { Err(e) });
    got.map(|r| r.into_body()).map_err(|e| e.to_string())
}

/// Asks for the list. A newer version for this system comes as JSON (core/update.ts `News`).
pub fn look(id: f64, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let asked = || -> Result<Option<Vec<u8>>, String> {
            let me = ME.get().ok_or("no updates here")?;
            let mut body = ask(&me.source.list, me.source.local, Duration::from_secs(60))?;
            let letter = body.with_config().limit(LIST_MOST).read_to_vec().map_err(|e| e.to_string())?;
            let (page, one) = read_list(&letter, &me.source.keys, &system_name())?;
            let one = one.filter(|o| is_news(o, &me.begun.failed));
            let news = one.as_ref().map(|o| serde_json::json!({ "version": o.version, "own": me.to.is_ok(), "page": page }).to_string().into_bytes());
            *me.found.lock().unwrap() = one;
            Ok(news)
        };
        done(match asked() {
            Ok(Some(news)) => Done(id, 200, String::new(), news),
            Ok(None) => Done(id, 204, String::new(), vec![]),
            Err(e) => {
                log::note(&format!("update: {e}"));
                Done(id, 0, String::new(), e.into_bytes())
            }
        });
    });
}

/// Writes what `from` gives to `to` and checks it against the list. False: it was stopped.
fn take(mut from: impl Read, one: &One, to: &Path, so_far: &AtomicU64, stop: &AtomicBool) -> Result<bool, String> {
    let disk = |e: std::io::Error| format!("the disk did not take it: {e}");
    let mut f = system::private(OpenOptions::new().write(true).create(true).truncate(true)).open(to).map_err(disk)?;
    let mut sum = digest::Context::new(&digest::SHA256);
    let mut b = vec![0; 128 << 10];
    let mut n = 0;
    loop {
        if stop.load(Ordering::Relaxed) {
            return Ok(false);
        }
        let got = from.read(&mut b).map_err(|e| format!("the connection was lost: {e}"))?;
        if got == 0 {
            break;
        }
        n += got as u64;
        if n > one.size {
            break;
        }
        sum.update(&b[..got]);
        f.write_all(&b[..got]).map_err(disk)?;
        so_far.store(n, Ordering::Relaxed);
    }
    if n != one.size || from_hex(&one.sha256).as_deref() != Some(sum.finish().as_ref()) {
        return Err("what came is not what we signed".into());
    }
    f.sync_all().map_err(disk)?;
    Ok(true)
}

/// Fetches what `look` found, checks it and puts it in place. This version runs on.
pub fn fetch(id: f64, done: impl FnOnce(Done) + Send + 'static) {
    std::thread::spawn(move || {
        let work = || -> Result<bool, String> {
            let me = ME.get().ok_or("no updates here")?;
            let one = me.found.lock().unwrap().clone().ok_or("there is no new version")?;
            let to = me.to.as_ref().map_err(Clone::clone)?;
            if one.size > FILE_MOST {
                return Err("it is too big".into());
            }
            me.stop.store(false, Ordering::Relaxed);
            me.so_far.store(0, Ordering::Relaxed);
            let got = ask(&one.url, me.source.local, Duration::from_secs(3600)).and_then(|b| take(b.into_reader(), &one, to, &me.so_far, &me.stop));
            if got != Ok(true) {
                let _ = std::fs::remove_file(to);
                return got;
            }
            // (Said first: the new one is never in place without somebody watching over it.)
            Mark { version: one.version.clone(), state: State::Placed }.write(&me.dir).map_err(|e| e.to_string())?;
            if let Err(e) = system::update_put(to) {
                Mark::forget(&me.dir);
                let _ = std::fs::remove_file(to);
                return Err(format!("it could not be put in place: {e}"));
            }
            log::note(&format!("update: version {} is in place", one.version));
            Ok(true)
        };
        done(match work() {
            Ok(true) => Done(id, 200, String::new(), vec![]),
            Ok(false) => Done(id, 204, String::new(), vec![]),
            Err(e) => {
                log::note(&format!("update: {e}"));
                Done(id, 0, String::new(), e.into_bytes())
            }
        });
    });
}
pub fn stop() {
    if let Some(me) = ME.get() {
        me.stop.store(true, Ordering::Relaxed);
    }
}
/// The share of it that has come.
pub fn so_far() -> f64 {
    let Some(me) = ME.get() else { return 0.0 };
    let size = me.found.lock().unwrap().as_ref().map_or(1, |o| o.size.max(1));
    me.so_far.load(Ordering::Relaxed) as f64 / size as f64
}
/// core/host.d.ts `updates`.
pub fn told() -> Option<String> {
    ME.get().map(|me| serde_json::json!({ "version": VERSION, "failed": me.begun.failed, "say": me.begun.say }).to_string())
}

// ------------------------------------------------- a new one's first start

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum State {
    /// In place, not started yet.
    Placed,
    /// Started, and its start page has not come.
    Tried,
    /// Taken back; `Told`: the player knows.
    Failed,
    Told,
}
#[derive(Serialize, Deserialize, PartialEq, Debug)]
struct Mark {
    version: String,
    state: State,
}
impl Mark {
    fn read(dir: &Path) -> Option<Mark> {
        serde_json::from_slice(&std::fs::read(dir.join("update.json")).ok()?).ok()
    }
    fn write(&self, dir: &Path) -> std::io::Result<()> {
        folder::write(&dir.join("update.json"), &serde_json::to_vec(self)?, true)
    }
    fn forget(dir: &Path) {
        let _ = std::fs::remove_file(dir.join("update.json"));
    }
}

/// The player's data as the version before left it, while a new one makes its first start: a new one may
/// write it in a way the old cannot read.
fn copy_of(dir: &Path) -> PathBuf {
    dir.join("data-before-update.sqlite")
}
fn keep_data(dir: &Path) -> Result<(), String> {
    let (data, copy) = (dir.join("data.sqlite"), copy_of(dir));
    let _ = std::fs::remove_file(&copy);
    if !data.exists() {
        return Ok(());
    }
    store::whole(&data)?;
    // (Never half a copy under that name.)
    let half = copy.with_extension("new~");
    // (Opened to be written to: Windows lets nobody else wait for the disk.)
    let made = std::fs::copy(&data, &half).and_then(|_| OpenOptions::new().write(true).open(&half)?.sync_all()).and_then(|()| std::fs::rename(&half, &copy));
    if made.is_err() {
        let _ = std::fs::remove_file(&half);
    }
    made.map_err(|e| e.to_string())
}
/// Takes back the version before and the data as it was: nothing has been played in the new one.
fn take_back(dir: &Path, version: &str) -> Result<(), String> {
    let copy = copy_of(dir);
    if copy.exists() {
        for rest in ["data.sqlite-wal", "data.sqlite-shm"] {
            let _ = std::fs::remove_file(dir.join(rest));
        }
        std::fs::rename(copy, dir.join("data.sqlite")).map_err(|e| e.to_string())?;
    }
    system::update_back().map_err(|e| e.to_string())?;
    log::last(&format!("update: version {version} did not reach its start page; the one before is back"));
    Mark { version: version.into(), state: State::Failed }.write(dir).map_err(|e| e.to_string())
}

/// This start is a new version's first, and it has not reached its start page.
static FIRST: AtomicBool = AtomicBool::new(false);

#[derive(Default, PartialEq, Debug)]
pub struct Begun {
    /// The version before is back in place, and is to be started instead of this one.
    pub back: bool,
    /// The version that did not start here (it is no news again), and whether the player is to hear it.
    failed: String,
    say: bool,
}
/// At a start, when the folder is this one's and before its data is opened.
pub fn begin(dir: &Path) -> Begun {
    let Some(mark) = Mark::read(dir) else { return Begun::default() };
    let mine = mark.version == VERSION;
    let write = |state| {
        if let Err(e) = (Mark { version: mark.version.clone(), state }).write(dir) {
            log::say(&format!("update: {e}"));
        }
    };
    match mark.state {
        State::Tried if mine => match take_back(dir, VERSION) {
            Ok(()) => return Begun { back: true, ..Begun::default() },
            Err(e) => {
                log::say(&format!("update: the version before could not be taken back: {e}"));
                FIRST.store(true, Ordering::SeqCst);
            }
        },
        State::Placed if mine => {
            if let Err(e) = keep_data(dir) {
                log::say(&format!("update: no copy of the data: {e}"));
            }
            write(State::Tried);
            FIRST.store(true, Ordering::SeqCst);
        }
        // (Put there again by hand: the player wants it.)
        State::Failed | State::Told if mine => Mark::forget(dir),
        State::Failed => {
            write(State::Told);
            return Begun { failed: mark.version, say: true, back: false };
        }
        State::Told => return Begun { failed: mark.version, ..Begun::default() },
        // Another program in the same folder: not its business.
        _ => {}
    }
    Begun::default()
}
/// The start page is there, or the player has ended the app in order before it was.
pub fn reached(dir: &Path, page: bool) {
    if !FIRST.swap(false, Ordering::SeqCst) {
        return;
    }
    if page {
        Mark::forget(dir);
        let _ = std::fs::remove_file(copy_of(dir));
        log::note(&format!("update: version {VERSION} has reached its start page"));
    } else if let Err(e) = (Mark { version: VERSION.into(), state: State::Placed }).write(dir) {
        log::say(&format!("update: {e}"));
    }
}

/// `list`, `key`: of a server on this machine, for checks. `check`: a start that asks nobody else.
pub fn start(dir: &Path, begun: Begun, list: Option<String>, key: Option<String>, check: bool) -> Result<(), String> {
    let source = match (list, key) {
        (None, None) if check || KEYS.is_empty() => return Ok(()),
        (None, None) => Source { list: LIST.into(), keys: KEYS.iter().filter_map(|k| from_hex(k)).collect(), local: false },
        (Some(l), Some(k)) if crate::cloud::on_this_machine(&l) => Source { list: l, keys: vec![from_hex(&k).ok_or("--update-key is in hex")?], local: true },
        _ => return Err("--update takes the list of a server on this machine, with its --update-key".into()),
    };
    if let Some(to) = system::update_to() {
        let _ = ME.set(Me { source, dir: dir.into(), to, begun, found: Mutex::new(None), so_far: AtomicU64::new(0), stop: AtomicBool::new(false) });
    }
    Ok(())
}

/// This is a new version's first start, and it has not come to its start page.
pub fn first() -> bool {
    FIRST.load(Ordering::SeqCst)
}
/// A new version waits for its first start.
pub fn waits(dir: &Path) -> bool {
    Mark::read(dir).is_some_and(|m| m.state == State::Placed && m.version != VERSION)
}
/// Starts it beside this one, which has let go of everything, and waits for its start page. True: it did
/// not come, and the version before (this one) is in place again and is to be started.
pub fn hand_over(dir: &Path, mut next: std::process::Command) -> bool {
    let began = Instant::now();
    let mut child = match next.spawn() {
        Ok(c) => Some(c),
        Err(e) => {
            log::last(&format!("update: the new version does not start: {e}"));
            None
        }
    };
    while let Some(c) = &mut child {
        if Mark::read(dir).is_none() || began.elapsed() > WATCH {
            return false;
        }
        match c.try_wait() {
            Ok(Some(s)) if s.success() => return false,
            Ok(None) => std::thread::sleep(Duration::from_millis(100)),
            Ok(Some(s)) => {
                log::last(&format!("update: the new version ended with {s}"));
                break;
            }
            Err(_) => return false,
        }
    }
    let Some(mark) = Mark::read(dir).filter(|m| matches!(m.state, State::Placed | State::Tried)) else { return false };
    // (Another start may have the folder by now: then it is that one's.)
    let Ok(Some(_lock)) = folder::lock(dir) else { return false };
    match take_back(dir, &mark.version) {
        Ok(()) => true,
        Err(e) => {
            log::last(&format!("update: the version before could not be taken back: {e}"));
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    fn hex(b: &[u8]) -> String {
        b.iter().map(|b| format!("{b:02x}")).collect()
    }
    fn trial(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("mumecockpit-test-{}-update-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }
    fn one(version: &str, of: &[u8]) -> One {
        One { version: version.into(), url: "https://example.org/x".into(), size: of.len() as u64, sha256: hex(digest::digest(&digest::SHA256, of).as_ref()) }
    }

    #[test]
    fn only_a_list_we_signed_is_read() {
        let key = Ed25519KeyPair::from_seed_unchecked(&[7; 32]).unwrap();
        let ours = vec![vec![1; 32], key.public_key().as_ref().to_vec()];
        let signed = r#"{"page":"https://example.org","systems":{"linux-x86_64":{"version":"0.2.0","url":"https://example.org/a","size":3,"sha256":"00"}},"later":1}"#;
        let letter = |text: &str, sign: &str| serde_json::json!({ "signed": text, "signature": sign }).to_string().into_bytes();
        let sign = hex(key.sign(signed.as_bytes()).as_ref());
        let (page, found) = read_list(&letter(signed, &sign), &ours, "linux-x86_64").unwrap();
        assert_eq!((page.as_str(), found.unwrap().version.as_str()), ("https://example.org", "0.2.0"));
        assert_eq!(read_list(&letter(signed, &sign), &ours, "macos-aarch64").unwrap().1, None);
        let bad = |l: &[u8], k: &[Vec<u8>]| read_list(l, k, "linux-x86_64").is_err();
        assert!(bad(&letter(&signed.replace("0.2.0", "0.3.0"), &sign), &ours));
        assert!(bad(&letter(signed, &sign), &ours[..1]) && bad(&letter(signed, &sign), &[]));
        assert!(bad(&letter(signed, ""), &ours) && bad(&letter(signed, "é"), &ours) && bad(b"<html>", &ours));
    }

    #[test]
    fn only_a_newer_version_is_news() {
        let news = |v: &str, failed: &str| is_news(&one(v, b""), failed);
        let [a, b, c] = number(VERSION).unwrap();
        let next = format!("{a}.{b}.{}", c + 1);
        assert!(news(&next, "") && news(&format!("{}.0.0", a + 1), &next));
        assert!(!news(VERSION, "") && !news("0.0.1", "") && !news(&next, &next) && !news("9.9", "") && !news("9.9.9-x", ""));
        assert!(number("0.10.0") > number("0.9.9"));
    }

    #[test]
    fn what_is_not_what_was_signed_is_refused() {
        let d = trial("take");
        let (n, go) = (AtomicU64::new(0), AtomicBool::new(false));
        let good = b"a program".to_vec();
        let o = one("9.0.0", &good);
        let get = |b: &[u8]| take(b, &o, &d.join("x"), &n, &go);
        assert_eq!(get(&good), Ok(true));
        assert_eq!(std::fs::read(d.join("x")).unwrap(), good);
        assert!(get(b"a prograM").is_err() && get(b"a prog").is_err() && get(b"a program and more").is_err() && get(b"").is_err());
        go.store(true, Ordering::Relaxed);
        assert_eq!(get(&good), Ok(false));
        std::fs::remove_dir_all(d).unwrap();
    }

    /// (One that cannot be read would be left out in silence, and no update taken again.)
    #[test]
    fn every_key_can_be_read() {
        assert!(!KEYS.is_empty() && KEYS.iter().all(|k| from_hex(k).is_some_and(|k| k.len() == 32)));
    }

    /// (One test: `FIRST` is the program's.)
    #[test]
    fn a_new_version_is_followed_until_its_start_page() {
        let d = trial("first");
        let state = || Mark::read(&d).map(|m| m.state);
        let put = |version: &str, state| Mark { version: version.into(), state }.write(&d).unwrap();
        assert_eq!(begin(&d), Begun::default());
        rusqlite::Connection::open(d.join("data.sqlite")).unwrap().execute_batch("CREATE TABLE a (b)").unwrap();
        put(VERSION, State::Placed);
        assert!(!waits(&d));
        assert_eq!(begin(&d), Begun::default());
        assert!(state() == Some(State::Tried) && copy_of(&d).exists());
        // Ended in order before its page came: it gets its first start again.
        reached(&d, false);
        assert_eq!(state(), Some(State::Placed));
        begin(&d);
        reached(&d, true);
        assert!(state().is_none() && !copy_of(&d).exists());
        // Another's.
        put("99.0.0", State::Placed);
        assert!(waits(&d));
        assert_eq!(begin(&d), Begun::default());
        assert_eq!(state(), Some(State::Placed));
        put("99.0.0", State::Failed);
        assert_eq!(begin(&d), Begun { failed: "99.0.0".into(), say: true, back: false });
        assert_eq!(begin(&d), Begun { failed: "99.0.0".into(), ..Begun::default() });
        std::fs::remove_dir_all(d).unwrap();
    }
}
