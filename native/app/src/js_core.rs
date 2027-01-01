//! The shared TypeScript core in V8, on a thread of its own. The thread
//! sleeps until the socket, the window or a JavaScript timer wakes it.

use crate::cloud::{self, Done, Keyring};
use crate::files::{Files, What};
use crate::{folder, log, update};
use crate::js::*;
use crate::map::MapIn;
use crate::sky::SkyIn;
use crate::model::*;
use crate::net::{Address, Conn, NetEvent};
use crate::paint::{PaintIn, Place, measure};
use crate::scene::{Cells, Field, Layout, Op, Panel};
use crate::running::Running;
use crate::store::{Op as Write, Store};
use serde::Deserialize;
use std::cell::RefCell;
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::time::{Duration, Instant};

/// How long the closing app gives the account's last changes.
const LEAVE: Duration = Duration::from_secs(3);

static CORE_JS: &str = include_str!(concat!(env!("OUT_DIR"), "/core.js"));

pub enum CoreIn {
    /// And when the hand moved (checks only).
    Ui(UiEvent, Option<Instant>),
    /// With the connection's number: a late word from an old one is dropped.
    Net(u32, NetEvent),
    /// What the core asked another thread for.
    Done(Done),
    /// The disk did not take what was stored, and why; '' when it has.
    Saved(String),
    /// From the map's thread (core/map.ts), packed.
    Map(Vec<u8>),
}

/// The account service: its address, and the kinds that may be written there.
pub struct Cloud {
    pub address: String,
    pub writes: Vec<String>,
    /// The heartbeat (core/beat.ts).
    pub beats: bool,
}

struct Host {
    dir: PathBuf,
    cloud: Option<Cloud>,
    store: Store,
    files: Files,
    running: Running,
    /// The script an earlier start went away in.
    left_running: Option<String>,
    addr: Address,
    /// The link's time may be asked for (link.rs).
    timed: bool,
    conn: Conn,
    conn_no: u32,
    inbox: Sender<CoreIn>,
    map: Sender<MapIn>,
    /// Of the event that is being handled (checks only).
    moved: Option<Instant>,
    sky: Sender<SkyIn>,
    paint: Sender<PaintIn>,
    emit: Box<dyn Fn(Vec<CoreEvent>)>,
}

thread_local!(static HOST: RefCell<Option<Host>> = const { RefCell::new(None) });
fn host<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with_borrow_mut(|h| f(h.as_mut().expect("the core's thread")))
}

/// Starts the core. `dir` holds its files; `emit` gets one batch per event.
pub fn start(addr: Address, dir: PathBuf, cloud: Option<Cloud>, speed: f64, timed: bool, enter: bool, map: Sender<MapIn>, sky: Sender<SkyIn>, paint: Sender<PaintIn>, emit: impl Fn(Vec<CoreEvent>) + Send + 'static) -> Sender<CoreIn> {
    let (inbox, rx) = channel();
    let me = inbox.clone();
    std::thread::Builder::new()
        .name("core".into())
        .stack_size(8 << 20)
        .spawn(move || {
            let store = Store::open(dir.join("data.sqlite"), {
                let me = me.clone();
                move |why| _ = me.send(CoreIn::Saved(why))
            }).expect("the app's data file");
            let (running, left_running) = Running::open(&dir);
            let h = Host { dir, cloud, store, files: Files::start(), running, left_running, addr, timed, conn: Conn::default(), conn_no: 0, inbox: me, map, moved: None, sky, paint, emit: Box::new(emit) };
            HOST.set(Some(h));
            set_speed(speed);
            run(rx, enter);
        })
        .expect("core thread");
    inbox
}

fn emit(scope: &mut Scope, a: Args, _: Ret) {
    let json = s(scope, &a, 0);
    match serde_json::from_str::<Vec<Wire>>(&json) {
        Ok(w) => host(|h| (h.emit)(w.into_iter().map(CoreEvent::from).collect())),
        // (The event itself may be a line of the game: never in the file.)
        Err(e) => {
            log::err(&json);
            log::say(&format!("core: an event the window cannot read: {e}"));
        }
    }
}
/// A message for the map, packed.
fn post(_: &mut Scope, a: Args, _: Ret) {
    host(|h| _ = h.map.send(MapIn::Say(ab(a.get(0)), h.moved)));
}
/// A message for the weather, packed.
fn sky(_: &mut Scope, a: Args, _: Ret) {
    host(|h| _ = h.sky.send(SkyIn::Say(ab(a.get(0)))));
}
/// `sheet(id, z, takes the mouse, x, y, w, h, scale, opacity, svg, [left, top, right, bottom] of what shows, or none)`
fn sheet(scope: &mut Scope, a: Args, _: Ret) {
    let (id, svg) = (s(scope, &a, 0), s(scope, &a, 9));
    let hit = a.get(2).boolean_value(scope);
    let cut = v8::Local::<v8::Array>::try_from(a.get(10)).ok().map(|c| std::array::from_fn(|i| c.get_index(scope, i as u32).and_then(|v| v.number_value(scope)).unwrap_or(0.0) as f32));
    let n = |i| a.get(i).number_value(scope).unwrap_or(0.0) as f32;
    let place = Place { id, z: n(1) as i32, hit, rect: [n(3), n(4), n(5), n(6)], opacity: n(8), cut };
    let scale = n(7);
    host(|h| _ = h.paint.send(PaintIn::Sheet { place, scale, svg }));
}
fn unsheet(scope: &mut Scope, a: Args, _: Ret) {
    let id = s(scope, &a, 0);
    host(|h| _ = h.paint.send(PaintIn::Drop(id)));
}
fn canvas(scope: &mut Scope, a: Args, _: Ret) {
    let ops = s(scope, &a, 0);
    host(|h| _ = h.paint.send(PaintIn::Canvas(ops)));
}
/// `picture(number, name, bytes)`: whether the painter took it comes as an answer (200, or 415). Without bytes it lets go of it.
fn picture(scope: &mut Scope, a: Args, _: Ret) {
    let (id, name) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1));
    let msg = if a.get(2).is_array_buffer_view() {
        let done = done();
        PaintIn::Picture { name, file: bytes(&a, 2), taken: Box::new(move |good| done(Done(id, if good { 200 } else { 415 }, String::new(), vec![]))) }
    } else {
        PaintIn::Forget(name)
    };
    host(|h| _ = h.paint.send(msg));
}
/// `pickImage(number)`, `openImage(number, path)`, `cutImage(number, file or null, x, y, side, px, most bytes)`: app/src/image.rs.
fn pick_image(scope: &mut Scope, a: Args, _: Ret) {
    crate::image::pick(a.get(0).number_value(scope).unwrap_or(0.0), done());
}
/// The painter has the open picture as `held:crop` until `openImage(0)`.
fn open_image(scope: &mut Scope, a: Args, _: Ret) {
    let paint = host(|h| h.paint.clone());
    if !a.get(1).is_string() {
        crate::image::shut();
        _ = paint.send(PaintIn::Forget("crop".into()));
        return;
    }
    let path = user_path(&s(scope, &a, 1));
    let show = move |file| _ = paint.send(PaintIn::Own { name: "crop".into(), jpeg: file });
    crate::image::open(a.get(0).number_value(scope).unwrap_or(0.0), &path, show, done());
}
fn cut_image(scope: &mut Scope, a: Args, _: Ret) {
    let file = a.get(1).is_array_buffer_view().then(|| bytes(&a, 1));
    let n = |i| a.get(i).number_value(scope).unwrap_or(0.0);
    crate::image::cut(n(0), file, [n(2), n(3), n(4)], n(5) as u32, n(6) as usize, done());
}
fn painted(scope: &mut Scope, a: Args, _: Ret) {
    let id = a.get(0).number_value(scope).unwrap_or(0.0);
    let done = done();
    host(|h| _ = h.paint.send(PaintIn::Then(Box::new(move || done(Done(id, 200, String::new(), vec![]))))));
}
/// `measure(family, bold, italic, size, letter spacing, text)`
pub fn text_width(scope: &mut Scope, a: Args, mut r: Ret) {
    let (family, text) = (s(scope, &a, 0), s(scope, &a, 5));
    let (bold, italic) = (a.get(1).boolean_value(scope), a.get(2).boolean_value(scope));
    let n = |i| a.get(i).number_value(scope).unwrap_or(0.0) as f32;
    r.set_double(measure(&family, bold, italic, n(3), n(4), &text).into());
}
fn connect(_: &mut Scope, _: Args, _: Ret) {
    host(|h| {
        h.conn.close();
        h.conn_no += 1;
        let (no, inbox) = (h.conn_no, h.inbox.clone());
        h.conn = Conn::open(h.addr.clone(), move |e| {
            let _ = inbox.send(CoreIn::Net(no, e));
        });
    });
}
fn send(_: &mut Scope, a: Args, _: Ret) {
    let b = bytes(&a, 0);
    host(|h| h.conn.send(&b));
}
fn close(_: &mut Scope, _: Args, _: Ret) {
    host(|h| {
        h.conn.close();
        h.conn_no += 1; // nothing more is heard of it
    });
}

/// A path of the core's inside the app's folder, never outside it.
fn inside(dir: &Path, p: &str) -> Option<PathBuf> {
    let p = Path::new(p);
    p.components().all(|c| matches!(c, Component::Normal(_))).then(|| dir.join(p))
}
fn read(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = s(scope, &a, 0);
    match host(|h| inside(&h.dir, &p)).map(std::fs::read_to_string) {
        Some(Ok(t)) => {
            if let Some(t) = v8::String::new(scope, &t) {
                r.set(t.into());
            }
        }
        Some(Err(e)) if e.kind() == std::io::ErrorKind::NotFound => r.set_null(),
        Some(Err(e)) => throw(scope, &format!("{p}: {e}")),
        None => throw(scope, "a path outside the app's folder"),
    }
}
/// How a file went, by the number it was asked with.
fn filed(id: f64, p: String) -> impl FnOnce(&std::io::Result<()>) + Send + 'static {
    let done = done();
    move |r| {
        done(match r {
            Ok(()) => Done(id, 200, String::new(), vec![]),
            Err(e) => Done(id, 0, String::new(), format!("{p}: {e}").into_bytes()),
        })
    }
}
/// `write(number, path, text, soon)`
fn write(scope: &mut Scope, a: Args, _: Ret) {
    let (id, p, text) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1), s(scope, &a, 2));
    let soon = a.get(3).is_true();
    match host(|h| inside(&h.dir, &p)) {
        Some(to) => {
            let then = filed(id, p);
            host(|h| h.files.ask(to, What::Write { text, soon }, then));
        }
        None => throw(scope, "a path outside the app's folder"),
    }
}
fn list(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = s(scope, &a, 0);
    let mut names = vec![];
    if let Some(d) = host(|h| inside(&h.dir, &p)).and_then(|p| std::fs::read_dir(p).ok()) {
        names.extend(d.flatten().filter_map(|e| e.file_name().into_string().ok()));
    }
    let v: Vec<v8::Local<v8::Value>> = names.iter().filter_map(|n| v8::String::new(scope, n)).map(|n| n.into()).collect();
    r.set(v8::Array::new_with_elements(scope, &v).into());
}

/// `remove(number, path)`
fn remove(scope: &mut Scope, a: Args, _: Ret) {
    let (id, p) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1));
    match host(|h| inside(&h.dir, &p)) {
        Some(at) => {
            let then = filed(id, p);
            host(|h| h.files.ask(at, What::Remove, then));
        }
        None => throw(scope, "a path outside the app's folder"),
    }
}
/// `tidyCopies("2026-12-27-ole")`: that copy of the account is whole; older ones than the last days' go, on a thread of their own.
fn tidy_copies(scope: &mut Scope, a: Args, _: Ret) {
    let name = s(scope, &a, 0);
    let backup = host(|h| h.dir.join("backup"));
    std::thread::spawn(move || {
        if let Err(e) = folder::tidy_copies(&backup, &name) {
            log::say(&format!("backup: {e}"));
        }
    });
}
/// A path the player wrote (`~/...`), anywhere: for import and export only.
fn user_path(p: &str) -> PathBuf {
    let home = crate::system::home();
    match p.strip_prefix("~/") {
        Some(rest) => home.join(rest),
        None if p == "~" => home,
        None => home.join(p),
    }
}
/// A file of the player's, or null when there is none.
fn user_read(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = s(scope, &a, 0);
    let path = user_path(&p);
    // (A profile is text: nothing near this big is one.)
    if std::fs::metadata(&path).is_ok_and(|m| m.len() > 32 << 20) {
        return throw(scope, &format!("{p} is too big for a profile"));
    }
    match std::fs::read(path) {
        Ok(b) => r.set(buffer(scope, b).into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => r.set_null(),
        Err(e) => throw(scope, &format!("{p}: {e}")),
    }
}
/// `userWrite(number, path, text)`
fn user_write(scope: &mut Scope, a: Args, _: Ret) {
    let (id, p, text) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1), s(scope, &a, 2));
    let to = user_path(&p);
    let then = filed(id, p);
    host(|h| h.files.ask(to, What::Export { text }, then));
}
/// `userOpen(number, path)`: its bytes, or 404 without such a file.
fn user_open(scope: &mut Scope, a: Args, _: Ret) {
    let (id, p, done) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1), done());
    std::thread::spawn(move || {
        done(match std::fs::read(user_path(&p)) {
            Ok(b) => Done(id, 200, String::new(), b),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Done(id, 404, String::new(), vec![]),
            Err(e) => Done(id, 0, String::new(), format!("{p}: {e}").into_bytes()),
        });
    });
}
/// `userSave(number, path, bytes)`: a backup of runs, with what was said in them: the player's alone.
fn user_save(scope: &mut Scope, a: Args, _: Ret) {
    let (id, p, b, done) = (a.get(0).number_value(scope).unwrap_or(0.0), s(scope, &a, 1), bytes(&a, 2), done());
    std::thread::spawn(move || {
        let path = user_path(&p);
        // (The folder is the player's choice and stays as it is.)
        let made = path.parent().map_or(Ok(()), std::fs::create_dir_all).and_then(|()| folder::write(&path, &b, true));
        done(match made {
            Ok(()) => Done(id, 200, String::new(), vec![]),
            Err(e) => Done(id, 0, String::new(), format!("{p}: {e}").into_bytes()),
        });
    });
}
/// `gzip(number, [bytes, ...])` and `gunzip`: seconds of work for an evening's runs.
fn pieces(scope: &mut Scope, a: &Args) -> Vec<u8> {
    let Ok(l) = v8::Local::<v8::Array>::try_from(a.get(1)) else { return vec![] };
    let mut all = vec![];
    for i in 0..l.length() {
        if let Some(Ok(v)) = l.get_index(scope, i).map(v8::Local::<v8::ArrayBufferView>::try_from) {
            let at = all.len();
            all.resize(at + v.byte_length(), 0);
            v.copy_contents(&mut all[at..]);
        }
    }
    all
}
fn gzip(scope: &mut Scope, a: Args, _: Ret) {
    let (id, b, done) = (a.get(0).number_value(scope).unwrap_or(0.0), pieces(scope, &a), done());
    std::thread::spawn(move || done(Done(id, 200, String::new(), cloud::pack_gzip(&b))));
}
fn gunzip(scope: &mut Scope, a: Args, _: Ret) {
    let (id, b, done) = (a.get(0).number_value(scope).unwrap_or(0.0), pieces(scope, &a), done());
    std::thread::spawn(move || {
        done(match cloud::unpack_gzip(&b) {
            Some(b) => Done(id, 200, String::new(), b),
            None => Done(id, 0, String::new(), b"not gzip".to_vec()),
        })
    });
}
/// The names in a folder of the player's, folders with a slash after them.
fn user_list(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = s(scope, &a, 0);
    let found = std::fs::read_dir(user_path(&p)).map(|d| {
        d.flatten()
            .filter_map(|e| Some(e.file_name().into_string().ok()? + if e.path().is_dir() { "/" } else { "" }))
            .collect::<Vec<_>>()
    });
    let mut names = found.unwrap_or_default();
    names.sort();
    let names: Vec<v8::Local<v8::Value>> = names.iter().filter_map(|n| v8::String::new(scope, n)).map(Into::into).collect();
    r.set(v8::Array::new_with_elements(scope, &names).into());
}
/// When a file was last written, ms since 1970; 0 when that is not known.
fn changed(scope: &mut Scope, a: Args, mut r: Ret) {
    let p = s(scope, &a, 0);
    let at = host(|h| inside(&h.dir, &p)).and_then(|p| std::fs::metadata(p).ok()?.modified().ok());
    r.set_double(at.and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0.0, |d| d.as_millis() as f64));
}

fn lua_wasm(scope: &mut Scope, _: Args, mut r: Ret) {
    static WASM: &[u8] = include_bytes!("../../../node_modules/wasmoon/dist/glue.wasm");
    r.set(buffer(scope, WASM.to_vec()).into());
}

fn db_meta(scope: &mut Scope, a: Args, mut r: Ret) {
    let db = s(scope, &a, 0);
    match host(|h| h.store.meta(db)) {
        Some(b) => r.set(buffer(scope, b).into()),
        None => r.set_null(),
    }
}
fn db_records(scope: &mut Scope, a: Args, mut r: Ret) {
    let (db, store) = (s(scope, &a, 0), s(scope, &a, 1));
    let v: Vec<v8::Local<v8::Value>> = host(|h| h.store.records(db, store)).into_iter().map(|b| buffer(scope, b).into()).collect();
    r.set(v8::Array::new_with_elements(scope, &v).into());
}
fn db_keys(scope: &mut Scope, a: Args, mut r: Ret) {
    let (db, store) = (s(scope, &a, 0), s(scope, &a, 1));
    let v: Vec<v8::Local<v8::Value>> = host(|h| h.store.keys(db, store)).iter().filter_map(|k| v8::String::new(scope, k)).map(|k| k.into()).collect();
    r.set(v8::Array::new_with_elements(scope, &v).into());
}
fn db_record(scope: &mut Scope, a: Args, mut r: Ret) {
    let (db, store, key) = (s(scope, &a, 0), s(scope, &a, 1), s(scope, &a, 2));
    match host(|h| h.store.record(db, store, key)) {
        Some(b) => r.set(buffer(scope, b).into()),
        None => r.set_null(),
    }
}
/// `dbRun(db, store, from)`: [key, record, ...] of the keys that begin so.
fn db_run(scope: &mut Scope, a: Args, mut r: Ret) {
    let (db, store, from) = (s(scope, &a, 0), s(scope, &a, 1), s(scope, &a, 2));
    let mut v: Vec<v8::Local<v8::Value>> = vec![];
    for (k, b) in host(|h| h.store.run(db, store, from)) {
        let Some(k) = v8::String::new(scope, &k) else { continue };
        v.push(k.into());
        v.push(buffer(scope, b).into());
    }
    r.set(v8::Array::new_with_elements(scope, &v).into());
}
fn fatal(scope: &mut Scope, a: Args, _: Ret) {
    log::last(&s(scope, &a, 0));
    std::process::exit(1);
}
fn db_write(scope: &mut Scope, a: Args, _: Ret) {
    let Ok(list) = v8::Local::<v8::Array>::try_from(a.get(0)) else { return };
    let mut ops = vec![];
    for i in 0..list.length() {
        let op = v8::Local::<v8::Array>::try_from(list.get_index(scope, i).expect("an op")).expect("an op");
        let text = |scope: &mut Scope, i| op.get_index(scope, i).expect("an op's part").to_rust_string_lossy(scope);
        let db = text(scope, 1);
        ops.push(match text(scope, 0).as_str() {
            "put" => Write::Put(db, text(scope, 2), text(scope, 3), ab(op.get_index(scope, 4).expect("a value"))),
            "del" => Write::Del(db, text(scope, 2), text(scope, 3)),
            "clear" => Write::Clear(db, text(scope, 2)),
            "keep" => {
                let names = v8::Local::<v8::Array>::try_from(op.get_index(scope, 2).expect("names")).expect("names");
                Write::Keep(db, (0..names.length()).map(|i| names.get_index(scope, i).expect("a name").to_rust_string_lossy(scope)).collect())
            }
            "meta" => Write::Meta(db, ab(op.get_index(scope, 2).expect("a value"))),
            "drop" => Write::Drop(db),
            what => return throw(scope, &format!("dbWrite: {what}")),
        });
    }
    host(|h| h.store.write(ops));
}

fn cloud_address(scope: &mut Scope, _: Args, mut r: Ret) {
    match host(|h| h.cloud.as_ref().map(|c| c.address.clone())).and_then(|a| v8::String::new(scope, &a)) {
        Some(a) => r.set(a.into()),
        None => r.set_null(),
    }
}
fn system_name(scope: &mut Scope, _: Args, mut r: Ret) {
    if let Some(n) = v8::String::new(scope, crate::system::NAME) {
        r.set(n.into());
    }
}
fn cloud_writes(scope: &mut Scope, _: Args, mut r: Ret) {
    let kinds = host(|h| h.cloud.as_ref().map(|c| c.writes.clone()).unwrap_or_default());
    let v: Vec<v8::Local<v8::Value>> = kinds.iter().filter_map(|k| v8::String::new(scope, k)).map(|k| k.into()).collect();
    r.set(v8::Array::new_with_elements(scope, &v).into());
}
fn cloud_beats(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_bool(host(|h| h.cloud.as_ref().is_some_and(|c| c.beats)));
}
fn keyring() -> Option<Keyring> {
    host(|h| h.cloud.as_ref().map(|c| Keyring { service: c.address.clone(), dir: h.dir.display().to_string() }))
}
fn secret(scope: &mut Scope, _: Args, mut r: Ret) {
    match keyring().and_then(|k| k.read()).and_then(|t| v8::String::new(scope, &t)) {
        Some(t) => r.set(t.into()),
        None => r.set_null(),
    }
}
fn set_secret(scope: &mut Scope, a: Args, mut r: Ret) {
    let t = s(scope, &a, 0);
    r.set_bool(keyring().is_some_and(|k| k.write(&t)));
}
fn updates(scope: &mut Scope, _: Args, mut r: Ret) {
    match update::told().and_then(|t| v8::String::new(scope, &t)) {
        Some(t) => r.set(t.into()),
        None => r.set_null(),
    }
}
fn update_look(scope: &mut Scope, a: Args, _: Ret) {
    update::look(a.get(0).number_value(scope).unwrap_or(0.0), done());
}
fn update_fetch(scope: &mut Scope, a: Args, _: Ret) {
    update::fetch(a.get(0).number_value(scope).unwrap_or(0.0), done());
}
fn update_stop(_: &mut Scope, _: Args, _: Ret) {
    update::stop();
}
fn update_so_far(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(update::so_far());
}
fn left_running(scope: &mut Scope, _: Args, mut r: Ret) {
    match host(|h| h.left_running.clone()).and_then(|t| v8::String::new(scope, &t)) {
        Some(t) => r.set(t.into()),
        None => r.set_null(),
    }
}
fn set_running(scope: &mut Scope, a: Args, mut r: Ret) {
    let t = s(scope, &a, 0);
    r.set_bool(host(|h| h.running.set(&t)));
}
fn done() -> impl FnOnce(Done) + Send + 'static {
    let inbox = host(|h| h.inbox.clone());
    move |d| _ = inbox.send(CoreIn::Done(d))
}
/// `http(id, method, url, [name, value, ...], body?)`
fn http(scope: &mut Scope, a: Args, _: Ret) {
    let id = a.get(0).number_value(scope).unwrap_or(0.0);
    let (method, url) = (s(scope, &a, 1), s(scope, &a, 2));
    let mut parts = vec![];
    if let Ok(l) = v8::Local::<v8::Array>::try_from(a.get(3)) {
        parts.extend((0..l.length()).filter_map(|i| l.get_index(scope, i)).map(|v| v.to_rust_string_lossy(scope)));
    }
    let headers: Vec<(String, String)> = parts.chunks_exact(2).map(|p| (p[0].clone(), p[1].clone())).collect();
    let cookie = headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("cookie"));
    if !host(|h| h.cloud.as_ref().is_some_and(|c| cloud::allowed(&c.address, &c.writes, c.beats, &method, &url, cookie))) {
        return throw(scope, "a request that may not leave");
    }
    let body = (!a.get(4).is_undefined()).then(|| bytes(&a, 4));
    cloud::http(id, method, url, headers, body, done());
}
fn link_timed(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_bool(host(|h| h.timed));
}
/// `linkAsk(id, tag)`
fn link_ask(scope: &mut Scope, a: Args, _: Ret) {
    if host(|h| h.timed) {
        let id = a.get(0).number_value(scope).unwrap_or(0.0);
        crate::link::ask(id, s(scope, &a, 1), done());
    }
}
/// `pbkdf2(id, password, salt, rounds, length)`
fn pbkdf2(scope: &mut Scope, a: Args, _: Ret) {
    let n = |i| a.get(i).number_value(scope).unwrap_or(0.0);
    cloud::derive(n(0), bytes(&a, 1), bytes(&a, 2), n(3) as u32, n(4) as usize, done());
}

/// core/main.ts `Wire`.
#[derive(Deserialize)]
#[serde(untagged)]
enum Wire {
    Line(tag::Line, String, Vec<(u32, u32, i64, i64, u8)>, u8),
    Partial(tag::Partial, String, Vec<(u32, u32, i64, i64, u8)>),
    Echo(tag::Echo, String),
    Mask(tag::Mask, bool, bool),
    Macros(tag::Macros, Vec<String>),
    State(tag::State, String, String),
    Quit((tag::Quit,)),
    Closing(tag::Closing, bool),
    Modal(tag::Modal, bool),
    OwnModal(tag::OwnModal, String),
    Pick((tag::Pick,)),
    Cells(tag::Cells, String, String, Option<Cells>),
    Tool(tag::Tool, String, Option<String>, f32, f32),
    Copy(tag::Copy, String, bool),
    Fill(tag::Fill, String),
    ResetDead((tag::ResetDead,)),
    Fullscreen((tag::Fullscreen,)),
    FillOwn(tag::FillOwn, String),
    Browse(tag::Browse, String),
    Restart((tag::Restart,)),
    Ready((tag::Ready,)),
    Settled((tag::Settled, bool)),
    Unsaved(tag::Unsaved, String),
    Links(tag::Links, Vec<(u32, u32, String)>),
    Look(tag::Look, Box<crate::look::Look>),
    Layout(tag::Layout, Layout),
    Pane(tag::Pane, String, Vec<Op>),
    Fields(tag::Fields, String, u32, Vec<Field>),
    Tip(tag::Tip, String, f32, f32, String),
    Cursor(tag::Cursor, String),
    Focus(tag::Focus, String, u32, bool),
    Split(tag::Split, f32),
    Edit(tag::Edit, String, String, String, bool, Option<f64>),
    EditState(tag::EditState, String, String, String),
    Anchor(tag::Anchor, u32),
    Append(tag::Append, u32, String, Vec<(u32, u32, i64, i64, u8)>, Vec<(u32, u32, String)>),
    After(tag::After, u32, String, Vec<(u32, u32, i64, i64, u8)>),
    Player(tag::Player, Option<([f32; 4], u32)>),
    At(tag::At, f64),
    Clear((tag::Clear,)),
    Mark(tag::Mark, Mark),
    Behind(tag::Behind, bool),
}
mod tag {
    macro_rules! tags { ($($n:ident $s:literal)*) => { $(#[derive(serde::Deserialize)] pub enum $n { #[serde(rename = $s)] Is })* } }
    tags!(Line "line" Partial "partial" Echo "echo" Mask "mask" Macros "macros" State "state" Quit "quit" Closing "closing" Restart "restart" Ready "ready" Settled "settled" Unsaved "unsaved" Links "links" Modal "modal" OwnModal "ownModal" Pick "pick" Cells "cells" Tool "tool" Copy "copy" Fill "fill" ResetDead "resetDead" Fullscreen "fullscreen" FillOwn "fillOwn" Browse "browse" Look "look"
        Layout "layout" Pane "pane" Fields "fields" Tip "tip" Cursor "cursor" Focus "focus" Split "split" Edit "edit" EditState "editState" Anchor "anchor" After "after" Append "append"
        Player "player" At "at" Clear "clear" Mark "mark" Behind "behind");
}

fn line(text: String, runs: Vec<(u32, u32, i64, i64, u8)>) -> Line {
    let chars: Vec<char> = text.chars().collect();
    // The core counts UTF-16 units; they differ only past the first plane.
    let wide = chars.iter().any(|c| *c as u32 > 0xffff);
    let at = |u: u32| {
        if !wide {
            return u;
        }
        let mut n = 0;
        chars.iter().take_while(|c| { n += c.len_utf16() as u32; n <= u }).count() as u32
    };
    let col = |c: i64| u32::try_from(c).unwrap_or(NONE);
    let runs = runs.into_iter().map(|(a, b, fg, bg, flags)| Run { start: at(a), end: at(b), fg: col(fg), bg: col(bg), flags }).collect();
    Line { text: chars, runs, ..Line::default() }
}

impl From<Wire> for CoreEvent {
    fn from(w: Wire) -> CoreEvent {
        match w {
            Wire::Line(_, t, r, kind) => CoreEvent::Line { line: Line { prompt: kind == 1, ..line(t, r) }, local: kind == 2 },
            Wire::Partial(_, t, r) => CoreEvent::Partial(line(t, r)),
            Wire::Echo(_, t) => CoreEvent::Echo(t),
            Wire::Mask(_, on, answered) => CoreEvent::ServerEcho(on, answered),
            Wire::Macros(_, m) => CoreEvent::Macros(m),
            Wire::State(_, s, why) => CoreEvent::State(s, why),
            Wire::Split(_, s) => CoreEvent::Split(s),
            Wire::Edit(_, key, title, text, ro, most) => CoreEvent::Edit { key, title, text, read_only: ro, most: most.map(|m| m as usize) },
            Wire::EditState(_, key, state, note) => CoreEvent::EditState { key, state, note },
            Wire::Anchor(_, id) => CoreEvent::Anchor(id),
            Wire::Append(_, id, t, r, l) => CoreEvent::Append(id, line(t, r), l),
            Wire::After(_, id, t, r) => CoreEvent::After(id, line(t, r)),
            Wire::Player(_, p) => CoreEvent::Player(p),
            Wire::At(_, us) => CoreEvent::At(us),
            Wire::Clear(_) => CoreEvent::Clear,
            Wire::Mark(_, m) => CoreEvent::Mark(m),
            Wire::Behind(_, on) => CoreEvent::Behind(on),
            Wire::Modal(_, on) => CoreEvent::Modal(on),
            Wire::OwnModal(_, pane) => CoreEvent::OwnModal(pane),
            Wire::Pick(_) => CoreEvent::Pick,
            Wire::Cells(_, win, id, cells) => CoreEvent::Cells { win, id, cells },
            Wire::Tool(_, id, title, w, h) => CoreEvent::Tool { id, title, size: [w, h] },
            Wire::Copy(_, text, primary) => CoreEvent::Copy { text, primary },
            Wire::Fill(_, s) => CoreEvent::Fill(s),
            Wire::ResetDead(_) => CoreEvent::ResetDead,
            Wire::Fullscreen(_) => CoreEvent::Fullscreen,
            Wire::FillOwn(_, pane) => CoreEvent::FillOwn(pane),
            Wire::Browse(_, address) => CoreEvent::Browse(address),
            Wire::Quit(_) => CoreEvent::Quit,
            Wire::Closing(_, on) => CoreEvent::Closing(on),
            Wire::Look(_, l) => CoreEvent::Look(l),
            Wire::Restart(_) => CoreEvent::Restart,
            Wire::Ready(_) => CoreEvent::Ready,
            Wire::Settled((_, late)) => CoreEvent::Settled(late),
            Wire::Links(_, l) => CoreEvent::Links(l),
            Wire::Unsaved(_, why) => CoreEvent::Unsaved(!why.is_empty()),
            Wire::Layout(_, l) => CoreEvent::Panel(Panel::Layout(l)),
            Wire::Pane(_, id, ops) => CoreEvent::Panel(Panel::Pane(id, ops)),
            Wire::Fields(_, id, seq, l) => CoreEvent::Panel(Panel::Fields(id, seq, l)),
            Wire::Tip(_, win, x, y, s) => CoreEvent::Panel(Panel::Tip(win, x, y, s)),
            Wire::Cursor(_, c) => CoreEvent::Panel(Panel::Cursor(c)),
            Wire::Focus(_, pane, id, select) => CoreEvent::Panel(Panel::Focus(pane, id, select)),
        }
    }
}

fn run(rx: Receiver<CoreIn>, enter: bool) {
    boot();
    let isolate = &mut v8::Isolate::new(v8::CreateParams::default());
    v8::scope!(let hs, isolate);
    let context = v8::Context::new(hs, Default::default());
    let scope = &mut v8::ContextScope::new(hs, context);
    let global = context.global(scope);

    let obj = v8::Object::new(scope);
    basics(scope, obj);
    macro_rules! give { ($($name:literal $f:ident)*) => { $({
        let k = v8::String::new(scope, $name).unwrap();
        let f = v8::Function::new(scope, $f).unwrap();
        obj.set(scope, k.into(), f.into());
    })* } }
    give!("emit" emit
        "connect" connect "send" send "close" close "read" read "write" write "list" list "remove" remove "changed" changed "tidyCopies" tidy_copies "userRead" user_read "userWrite" user_write "userList" user_list
        "sheet" sheet "unsheet" unsheet "canvas" canvas "picture" picture "pickImage" pick_image "openImage" open_image "cutImage" cut_image "painted" painted "measure" text_width "luaWasm" lua_wasm "post" post "sky" sky "dbMeta" db_meta "dbRecords" db_records "dbKeys" db_keys "dbRecord" db_record "dbRun" db_run "dbWrite" db_write "fatal" fatal
        "updates" updates "updateLook" update_look "updateFetch" update_fetch "updateStop" update_stop "updateSoFar" update_so_far
        "system" system_name "cloud" cloud_address "cloudWrites" cloud_writes "cloudBeats" cloud_beats "secret" secret "setSecret" set_secret "leftRunning" left_running "setRunning" set_running "http" http "linkTimed" link_timed "linkAsk" link_ask "pbkdf2" pbkdf2 "gzip" gzip "gunzip" gunzip "userOpen" user_open "userSave" user_save);
    {
        use cloud::*;
        give!("hkdf" hkdf "aes" aes "hmac" hmac "sha256" sha256);
    }
    let k = v8::String::new(scope, "host").unwrap();
    global.set(scope, k.into(), obj.into());

    load(scope, CORE_JS);

    let start = function(scope, "coreStart");
    let net = function(scope, "coreNet");
    let submit = function(scope, "coreSubmit");
    let key = function(scope, "coreKey");
    let size = function(scope, "coreSize");
    let mouse = function(scope, "coreMouse");
    let wheel = function(scope, "coreWheel");
    let field = function(scope, "coreField");
    let menu_mouse = function(scope, "coreMenuMouse");
    let menu_key = function(scope, "coreMenuKey");
    let own = function(scope, "coreOwn");
    let picked = function(scope, "corePicked");
    let tool = function(scope, "coreTool");
    let map = function(scope, "coreMap");
    let answer = function(scope, "coreDone");
    let seen = function(scope, "coreSeen");
    let split = function(scope, "coreSplit");
    let marked = function(scope, "coreMarked");
    let stir = function(scope, "coreStir");
    let edited = function(scope, "coreEdit");
    let saved = function(scope, "coreSaved");
    let quit = function(scope, "coreQuit");
    let left = function(scope, "coreLeft");
    let tick = function(scope, "coreTick");
    let next = function(scope, "coreNext");
    let flush = function(scope, "coreFlush");
    let settled = function(scope, "coreSettled");

    call(scope, &start, &[Arg::Bool(enter)]);
    let mut heap = crate::trace::Heap::default();
    loop {
        heap.look(scope, "coreHeap", "coreOutside");
        crate::trace::took("tick", || {
            call(scope, &tick, &[]);
            call(scope, &flush, &[]);
        });
        let wait = call(scope, &next, &[]);
        let got = if wait < 0.0 {
            rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
        } else {
            rx.recv_timeout(real(wait))
        };
        crate::play::hold_core();
        match got {
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
            Ok(CoreIn::Net(no, e)) => {
                if no != host(|h| h.conn_no) {
                    continue;
                }
                let args = match e {
                    NetEvent::Open => vec![Arg::Str("open".into()), Arg::Str(String::new())],
                    NetEvent::Woke => vec![Arg::Str("woke".into()), Arg::Str(String::new())],
                    NetEvent::Data(b) => vec![Arg::Str("data".into()), Arg::Bytes(b)],
                    NetEvent::Closed(why) => vec![Arg::Str("close".into()), Arg::Str(why)],
                };
                crate::trace::took("net", || {
                    call(scope, &net, &args);
                    call(scope, &flush, &[]);
                });
            }
            Ok(CoreIn::Done(Done(id, status, cookie, body))) => {
                call(scope, &answer, &[Arg::Num(id), Arg::Num(status.into()), Arg::Str(cookie), Arg::Buffer(body)]);
                call(scope, &flush, &[]);
            }
            Ok(CoreIn::Saved(why)) => {
                call(scope, &saved, &[Arg::Str(why)]);
                call(scope, &flush, &[]);
            }
            Ok(CoreIn::Map(b)) => {
                call(scope, &map, &[Arg::Buffer(b)]);
                call(scope, &flush, &[]);
            }
            Ok(CoreIn::Ui(e, moved)) => {
                host(|h| h.moved = moved);
                match e {
                    UiEvent::Submit { text, secret } => call(scope, &submit, &[Arg::Str(text), Arg::Bool(secret)]),
                    UiEvent::Key(name) => call(scope, &key, &[Arg::Str(name)]),
                    UiEvent::Settle => call(scope, &settled, &[]),
                    UiEvent::Size { cols, rows, cell, px, whole, full } => call(scope, &size, &[Arg::Num(cols.into()), Arg::Num(rows.into()), Arg::Num(cell[0].into()), Arg::Num(cell[1].into()), Arg::Num(cell[2].into()), Arg::Num(px[0].into()), Arg::Num(px[1].into()), Arg::Bool(full), Arg::Num(whole[0].into()), Arg::Num(whole[1].into())]),
                    UiEvent::MenuMouse { win, what, x, y, n, shift } => call(scope, &menu_mouse, &[Arg::Str(win), Arg::Str(what.into()), Arg::Num(x.into()), Arg::Num(y.into()), Arg::Num(n.into()), Arg::Bool(shift)]),
                    UiEvent::MenuKey { win, name, text, letter } => call(scope, &menu_key, &[Arg::Str(win), Arg::Str(name), Arg::Str(text), Arg::Str(letter)]),
                    UiEvent::Tool { id, what, px, cell } => call(scope, &tool, &[Arg::Str(id), Arg::Str(what.into()), Arg::Num(px[0].into()), Arg::Num(px[1].into()), Arg::Num(cell[0].into()), Arg::Num(cell[1].into()), Arg::Num(cell[2].into())]),
                    UiEvent::Mouse { win, what, x, y, shift } => call(scope, &mouse, &[Arg::Str(win), Arg::Str(what.into()), Arg::Num(x.into()), Arg::Num(y.into()), Arg::Bool(shift)]),
                    UiEvent::Wheel { win, x, y, dx, dy, shift } => call(scope, &wheel, &[Arg::Str(win), Arg::Num(x.into()), Arg::Num(y.into()), Arg::Num(dx.into()), Arg::Num(dy.into()), Arg::Bool(shift)]),
                    UiEvent::Field { pane, id, what, text, seq } => call(scope, &field, &[Arg::Str(pane), Arg::Num(id.into()), Arg::Str(what.into()), Arg::Str(text), Arg::Num(seq.into())]),
                    UiEvent::Own { pane, cols, rows, cell, px, full } => call(scope, &own, &[Arg::Str(pane), Arg::Num(cols.into()), Arg::Num(rows.into()), Arg::Num(cell[0].into()), Arg::Num(cell[1].into()), Arg::Num(cell[2].into()), Arg::Num(px[0].into()), Arg::Num(px[1].into()), Arg::Bool(full)]),
                    UiEvent::Picked { name, bytes, why } => call(scope, &picked, &[Arg::Str(name), Arg::Buffer(bytes), Arg::Str(why)]),
                    UiEvent::Woke => call(scope, &net, &[Arg::Str("woke".into()), Arg::Str(String::new())]),
                    UiEvent::Seen(on) => call(scope, &seen, &[Arg::Bool(on)]),
                    UiEvent::Marked(at) => call(scope, &marked, &[Arg::Num(at.unwrap_or(-1.0))]),
                    UiEvent::Stir(n) => call(scope, &stir, &[Arg::Num(n.into())]),
                    UiEvent::Split(share) => call(scope, &split, &[Arg::Num(share.into())]),
                    UiEvent::Edited { key, does, text } => call(scope, &edited, &[Arg::Str(key), Arg::Str(does.into()), Arg::Str(text)]),
                    UiEvent::Quit(done) => {
                        call(scope, &quit, &[]);
                        // Saving goes through a few timers of the core's, and the
                        // last changes to the account; a slow service is not waited for.
                        let end = Instant::now() + LEAVE;
                        loop {
                            while (0.0..5.0).contains(&call(scope, &next, &[])) {
                                call(scope, &tick, &[]);
                            }
                            if call(scope, &left, &[]) == 1.0 || Instant::now() >= end {
                                break;
                            }
                            if let Ok(CoreIn::Done(Done(id, status, cookie, body))) = rx.recv_timeout(Duration::from_millis(20)) {
                                call(scope, &answer, &[Arg::Num(id), Arg::Num(status.into()), Arg::Str(cookie), Arg::Buffer(body)]);
                            }
                            call(scope, &tick, &[]);
                        }
                        host(|h| h.files.sync());
                        let lost = host(|h| h.store.sync());
                        if lost > 0 {
                            log::last(&format!("store: closed with {lost} changes that could not be saved"));
                        }
                        host(|h| folder::end(&h.dir));
                        let _ = done.send(());
                        return;
                    }
                };
                call(scope, &flush, &[]);
                host(|h| h.moved = None);
            }
        }
    }
}

