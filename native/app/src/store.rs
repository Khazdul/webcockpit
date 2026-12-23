//! Storage for the core: one SQLite file with IndexedDB's records
//! (../core/idb.ts), on a thread of its own. A write returns at once;
//! a read waits its turn behind the writes before it.

use rusqlite::{Connection, OptionalExtension, params};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::{RecvTimeoutError, Sender, channel};
use std::time::{Duration, Instant};

/// Between two tries to write what could not be written.
const AGAIN: Duration = Duration::from_secs(5);

pub enum Op {
    Put(String, String, String, Vec<u8>),
    Del(String, String, String),
    Clear(String, String),
    /// The stores the database has; the records of others go.
    Keep(String, Vec<String>),
    Meta(String, Vec<u8>),
    Drop(String),
}

enum Ask {
    Write(Vec<Op>),
    Meta(String, Sender<Option<Vec<u8>>>),
    Records(String, String, Sender<Vec<Vec<u8>>>),
    Keys(String, String, Sender<Vec<String>>),
    Record(String, String, String, Sender<Option<Vec<u8>>>),
    /// Those whose key begins so, with their keys.
    Run(String, String, String, Sender<Vec<(String, Vec<u8>)>>),
    Sync(Sender<usize>),
}

pub struct Store(Sender<Ask>);

fn open(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(d) = path.parent() {
        let _ = crate::folder::make(d);
    }
    // (Its helpers get the rights of the file itself.)
    if !path.exists() {
        let _ = crate::folder::private_file(path);
    }
    let c = Connection::open(path)?;
    c.execute_batch(
        "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
         CREATE TABLE IF NOT EXISTS meta (db TEXT PRIMARY KEY, v BLOB NOT NULL) WITHOUT ROWID;
         CREATE TABLE IF NOT EXISTS records (db TEXT, store TEXT, key TEXT, v BLOB NOT NULL, PRIMARY KEY (db, store, key));",
    )?;
    Ok(c)
}

/// Whether the file can be used at all, before the window and the core count on it.
pub fn opens(path: &Path) -> Result<(), String> {
    open(path).map(drop).map_err(|e| match e {
        rusqlite::Error::SqliteFailure(_, Some(why)) => why,
        e => e.to_string(),
    })
}

/// Puts all that is written into the file itself, which can then be copied. Nobody else has it open.
pub fn whole(path: &Path) -> Result<(), String> {
    open(path).and_then(|c| c.query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |_| Ok(()))).map_err(|e| e.to_string())
}

/// Looks through the whole file: some tenths of a second for a hundred megabytes, so only when there is cause.
pub fn sound(path: &Path) -> Result<(), String> {
    let said = open(path).and_then(|c| c.query_row("PRAGMA quick_check(1)", [], |r| r.get::<_, String>(0)));
    match said {
        Ok(s) if s == "ok" => Ok(()),
        Ok(s) => Err(s),
        Err(e) => Err(e.to_string()),
    }
}

/// What the disk did not take (it is full, say): kept in order, the newest
/// word about a record only, and read before the file is.
#[derive(Default)]
struct Late {
    ops: Vec<Op>,
    /// Where a record's or a meta's word is, since the last that touches more than one.
    at: HashMap<[String; 3], usize>,
}

impl Late {
    fn add(&mut self, ops: Vec<Op>) {
        for op in ops {
            let key = match &op {
                Op::Put(d, s, k, _) | Op::Del(d, s, k) => [d.clone(), s.clone(), k.clone()],
                Op::Meta(d, _) => [d.clone(), String::new(), String::new()],
                Op::Clear(..) | Op::Keep(..) | Op::Drop(_) => {
                    self.at.clear();
                    self.ops.push(op);
                    continue;
                }
            };
            match self.at.get(&key) {
                Some(i) => self.ops[*i] = op,
                None => {
                    self.at.insert(key, self.ops.len());
                    self.ops.push(op);
                }
            }
        }
    }
    /// The record as it will be; None: nothing here says.
    fn record(&self, d: &str, s: &str, k: &str) -> Option<Option<Vec<u8>>> {
        self.ops.iter().rev().find_map(|op| match op {
            Op::Put(a, b, c, v) if a == d && b == s && c == k => Some(Some(v.clone())),
            Op::Del(a, b, c) if a == d && b == s && c == k => Some(None),
            Op::Clear(a, b) if a == d && b == s => Some(None),
            Op::Keep(a, stores) if a == d && !stores.iter().any(|x| x == s) => Some(None),
            Op::Drop(a) if a == d => Some(None),
            _ => None,
        })
    }
}

fn write(c: &mut Connection, ops: &[Op]) -> rusqlite::Result<()> {
    let tx = c.transaction()?;
    for op in ops {
        match op {
            Op::Put(d, s, k, v) => tx.prepare_cached("INSERT OR REPLACE INTO records VALUES (?, ?, ?, ?)")?.execute(params![d, s, k, v])?,
            Op::Del(d, s, k) => tx.prepare_cached("DELETE FROM records WHERE db = ? AND store = ? AND key = ?")?.execute([d, s, k])?,
            Op::Clear(d, s) => tx.execute("DELETE FROM records WHERE db = ? AND store = ?", [d, s])?,
            Op::Keep(d, stores) => {
                let have: Vec<String> = tx.prepare("SELECT DISTINCT store FROM records WHERE db = ?")?.query_map([d], |r| r.get(0))?.collect::<Result<_, _>>()?;
                for s in have.iter().filter(|s| !stores.contains(s)) {
                    tx.execute("DELETE FROM records WHERE db = ? AND store = ?", [d, s])?;
                }
                0
            }
            Op::Meta(d, v) => tx.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", params![d, v])?,
            Op::Drop(d) => tx.execute("DELETE FROM records WHERE db = ?", [d])? + tx.execute("DELETE FROM meta WHERE db = ?", [d])?,
        };
    }
    tx.commit()
}

impl Store {
    /// `told` hears why a write failed, and '' when all is written after that.
    pub fn open(path: PathBuf, told: impl Fn(String) + Send + 'static) -> rusqlite::Result<Store> {
        let mut c = open(&path)?;
        let (tx, rx) = channel();
        std::thread::Builder::new()
            .name("store".into())
            .spawn(move || {
                let mut late = Late::default();
                // When what is late is tried again, and what was said of it.
                let mut again = Instant::now();
                let mut said = String::new();
                loop {
                    let ask = if late.ops.is_empty() { rx.recv().map_err(|_| RecvTimeoutError::Disconnected) } else { rx.recv_timeout(again.saturating_duration_since(Instant::now())) };
                    let ask = match ask {
                        Ok(a) => Some(a),
                        Err(RecvTimeoutError::Timeout) => None,
                        Err(RecvTimeoutError::Disconnected) => return,
                    };
                    let (ask, ops, now) = match ask {
                        Some(Ask::Write(ops)) => (None, ops, late.ops.is_empty()),
                        Some(Ask::Sync(to)) => (Some(Ask::Sync(to)), vec![], !late.ops.is_empty()),
                        None => (None, vec![], true),
                        ask => (ask, vec![], false),
                    };
                    late.add(ops);
                    if now || Instant::now() >= again && !late.ops.is_empty() {
                        let why = match crate::trace::took("store", || write(&mut c, &late.ops)) {
                            Ok(()) => {
                                late = Late::default();
                                String::new()
                            }
                            Err(e) => {
                                again = Instant::now() + AGAIN;
                                e.to_string()
                            }
                        };
                        if why != said {
                            crate::log::say(&if why.is_empty() { "store: saved again".into() } else { format!("store: not saved: {why}") });
                            told(why.clone());
                            said = why;
                        }
                    }
                    let Some(ask) = ask else { continue };
                    match ask {
                        Ask::Write(_) => unreachable!(),
                        Ask::Meta(d, to) => {
                            let r = c.query_row("SELECT v FROM meta WHERE db = ?", [d], |r| r.get(0)).optional();
                            let _ = to.send(r.expect("reading the store"));
                        }
                        Ask::Records(d, s, to) => {
                            let mut q = c.prepare("SELECT v FROM records WHERE db = ? AND store = ?").expect("reading the store");
                            let r = q.query_map([d, s], |r| r.get(0)).and_then(|r| r.collect()).expect("reading the store");
                            let _ = to.send(r);
                        }
                        Ask::Keys(d, s, to) => {
                            let mut q = c.prepare("SELECT key FROM records WHERE db = ? AND store = ?").expect("reading the store");
                            let r = q.query_map([d, s], |r| r.get(0)).and_then(|r| r.collect()).expect("reading the store");
                            let _ = to.send(r);
                        }
                        Ask::Record(d, s, k, to) => {
                            if let Some(r) = late.record(&d, &s, &k) {
                                let _ = to.send(r);
                                continue;
                            }
                            let r = c.query_row("SELECT v FROM records WHERE db = ? AND store = ? AND key = ?", [d, s, k], |r| r.get(0)).optional();
                            let _ = to.send(r.expect("reading the store"));
                        }
                        Ask::Run(d, s, from, to) => {
                            // (What is late is asked for one by one.)
                            if !late.ops.is_empty() {
                                let _ = to.send(vec![]);
                                continue;
                            }
                            let end = format!("{from}\u{10ffff}");
                            let mut q = c.prepare_cached("SELECT key, v FROM records WHERE db = ? AND store = ? AND key >= ? AND key < ?").expect("reading the store");
                            let r = q.query_map([d, s, from, end], |r| Ok((r.get(0)?, r.get(1)?))).and_then(|r| r.collect()).expect("reading the store");
                            let _ = to.send(r);
                        }
                        Ask::Sync(to) => _ = to.send(late.ops.len()),
                    }
                }
            })
            .expect("store thread");
        Ok(Store(tx))
    }

    pub fn write(&self, ops: Vec<Op>) {
        let _ = self.0.send(Ask::Write(ops));
    }
    pub fn meta(&self, db: String) -> Option<Vec<u8>> {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Meta(db, tx));
        rx.recv().ok().flatten()
    }
    pub fn records(&self, db: String, store: String) -> Vec<Vec<u8>> {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Records(db, store, tx));
        rx.recv().unwrap_or_default()
    }
    pub fn keys(&self, db: String, store: String) -> Vec<String> {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Keys(db, store, tx));
        rx.recv().unwrap_or_default()
    }
    pub fn record(&self, db: String, store: String, key: String) -> Option<Vec<u8>> {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Record(db, store, key, tx));
        rx.recv().ok().flatten()
    }
    pub fn run(&self, db: String, store: String, from: String) -> Vec<(String, Vec<u8>)> {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Run(db, store, from, tx));
        rx.recv().unwrap_or_default()
    }
    /// Returns when everything before it is written, or tried: how much could not be.
    pub fn sync(&self) -> usize {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Sync(tx));
        rx.recv().unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    fn put(k: &str, v: &[u8]) -> Op {
        Op::Put("d".into(), "s".into(), k.into(), v.into())
    }

    #[test]
    fn the_newest_word_is_kept_and_read() {
        let mut l = Late::default();
        l.add(vec![put("a", b"1"), put("b", b"1"), put("a", b"2"), Op::Del("d".into(), "s".into(), "b".into())]);
        assert_eq!(l.ops.len(), 2);
        assert_eq!((l.record("d", "s", "a"), l.record("d", "s", "b"), l.record("d", "s", "c")), (Some(Some(b"2".to_vec())), Some(None), None));
        l.add(vec![Op::Clear("d".into(), "s".into()), put("a", b"3")]);
        assert_eq!((l.ops.len(), l.record("d", "s", "a"), l.record("d", "s", "c")), (4, Some(Some(b"3".to_vec())), Some(None)));
    }

    #[test]
    fn what_a_full_file_does_not_take_is_told_kept_and_saved_later() {
        let dir = std::env::temp_dir().join(format!("mumecockpit-store-{}", std::process::id()));
        let path = dir.join("data.sqlite");
        let said = Arc::new(Mutex::new(vec![]));
        let hears = said.clone();
        let st = Store::open(path.clone(), move |why| hears.lock().unwrap().push(why)).unwrap();
        st.write(vec![put("a", b"old")]);
        assert_eq!(st.sync(), 0);
        let run = |from: &str| st.run("d".into(), "s".into(), from.into());
        assert_eq!((run("a"), run("b").len()), (vec![("a".into(), b"old".to_vec())], 0));
        // Another program holds the file: nothing can be written.
        let other = Connection::open(&path).unwrap();
        other.execute_batch("BEGIN IMMEDIATE").unwrap();
        st.write(vec![put("a", b"new"), put("b", b"new")]);
        assert_eq!(st.sync(), 2);
        assert_eq!(st.record("d".into(), "s".into(), "a".into()).unwrap(), b"new");
        assert!(run("a").is_empty());
        assert!(said.lock().unwrap()[0].contains("locked"));
        other.execute_batch("ROLLBACK").unwrap();
        st.write(vec![put("c", b"new")]);
        assert_eq!(st.sync(), 0);
        assert_eq!(said.lock().unwrap().last().unwrap(), "");
        let n: i64 = other.query_row("SELECT count(*) FROM records", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 3);
        drop((st, other));
        // (Windows gives up no file that is open, and the store's thread closes its own a little later.)
        let gone = (0..50).any(|_| std::fs::remove_dir_all(&dir).is_ok() || { std::thread::sleep(Duration::from_millis(20)); false });
        assert!(gone);
    }

    #[test]
    fn a_file_that_is_no_data_file_is_told_and_left() {
        let dir = std::env::temp_dir().join(format!("mumecockpit-store-bad-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("data.sqlite");
        assert_eq!(opens(&path), Ok(()));
        std::fs::write(&path, "no database at all, but text. ".repeat(50)).unwrap();
        assert!(opens(&path).unwrap_err().contains("not a database"));
        assert!(std::fs::read_to_string(&path).unwrap().starts_with("no database"));
        // One that opens, with noise further in.
        std::fs::remove_file(&path).unwrap();
        let st = Store::open(path.clone(), |_| ()).unwrap();
        st.write((0..400).map(|i| put(&format!("{i}"), &[7; 900])).collect());
        assert_eq!(st.sync(), 0);
        drop(st);
        std::thread::sleep(Duration::from_millis(100));
        drop(Connection::open(&path).unwrap().execute_batch("PRAGMA wal_checkpoint(TRUNCATE)"));
        assert_eq!(sound(&path), Ok(()));
        let mut all = std::fs::read(&path).unwrap();
        all[8192..49152].iter_mut().enumerate().for_each(|(i, b)| *b = (i * 31 % 251) as u8);
        std::fs::write(&path, &all).unwrap();
        assert_eq!(opens(&path), Ok(()));
        assert!(sound(&path).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), all);
        std::fs::remove_dir_all(dir).unwrap();
    }
}
