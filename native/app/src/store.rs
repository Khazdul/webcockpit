//! Storage for the core: one SQLite file with IndexedDB's records
//! (../core/idb.ts), on a thread of its own. A write returns at once;
//! a read waits its turn behind the writes before it.

use rusqlite::{Connection, OptionalExtension, params};
use std::path::PathBuf;
use std::sync::mpsc::{Sender, channel};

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
    Sync(Sender<()>),
}

pub struct Store(Sender<Ask>);

fn open(path: &PathBuf) -> rusqlite::Result<Connection> {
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

fn write(c: &mut Connection, ops: Vec<Op>) -> rusqlite::Result<()> {
    let tx = c.transaction()?;
    for op in ops {
        match op {
            Op::Put(d, s, k, v) => tx.prepare_cached("INSERT OR REPLACE INTO records VALUES (?, ?, ?, ?)")?.execute(params![d, s, k, v])?,
            Op::Del(d, s, k) => tx.prepare_cached("DELETE FROM records WHERE db = ? AND store = ? AND key = ?")?.execute([d, s, k])?,
            Op::Clear(d, s) => tx.execute("DELETE FROM records WHERE db = ? AND store = ?", [d, s])?,
            Op::Keep(d, stores) => {
                let have: Vec<String> = tx.prepare("SELECT DISTINCT store FROM records WHERE db = ?")?.query_map([&d], |r| r.get(0))?.collect::<Result<_, _>>()?;
                for s in have.iter().filter(|s| !stores.contains(s)) {
                    tx.execute("DELETE FROM records WHERE db = ? AND store = ?", [&d, s])?;
                }
                0
            }
            Op::Meta(d, v) => tx.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", params![d, v])?,
            Op::Drop(d) => tx.execute("DELETE FROM records WHERE db = ?", [&d])? + tx.execute("DELETE FROM meta WHERE db = ?", [&d])?,
        };
    }
    tx.commit()
}

impl Store {
    pub fn open(path: PathBuf) -> rusqlite::Result<Store> {
        let mut c = open(&path)?;
        let (tx, rx) = channel();
        std::thread::Builder::new()
            .name("store".into())
            .spawn(move || {
                for ask in rx {
                    match ask {
                        Ask::Write(ops) => {
                            if let Err(e) = crate::trace::took("store", || write(&mut c, ops)) {
                                eprintln!("store: not saved: {e}");
                            }
                        }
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
                            let r = c.query_row("SELECT v FROM records WHERE db = ? AND store = ? AND key = ?", [d, s, k], |r| r.get(0)).optional();
                            let _ = to.send(r.expect("reading the store"));
                        }
                        Ask::Sync(to) => _ = to.send(()),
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
    /// Returns when everything before it is written.
    pub fn sync(&self) {
        let (tx, rx) = channel();
        let _ = self.0.send(Ask::Sync(tx));
        let _ = rx.recv();
    }
}
