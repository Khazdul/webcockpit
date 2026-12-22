//! The shared TypeScript core in V8, on a thread of its own. The thread
//! sleeps until the socket, the window or a JavaScript timer wakes it.

use crate::model::*;
use crate::net::{Address, Conn, NetEvent};
use crate::scene::{Field, Layout, Op, Panel};
use crate::store::{Op as Write, Store};
use serde::Deserialize;
use std::cell::RefCell;
use v8::{ValueDeserializerHelper, ValueSerializerHelper};
use std::path::{Component, Path, PathBuf};
use std::sync::mpsc::{Receiver, RecvTimeoutError, Sender, channel};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

static CORE_JS: &str = include_str!(concat!(env!("OUT_DIR"), "/core.js"));

pub enum CoreIn {
    Ui(UiEvent),
    /// With the connection's number: a late word from an old one is dropped.
    Net(u32, NetEvent),
}

struct Host {
    start: Instant,
    origin: f64,
    dir: PathBuf,
    store: Store,
    addr: Address,
    conn: Conn,
    conn_no: u32,
    inbox: Sender<CoreIn>,
    emit: Box<dyn Fn(Vec<CoreEvent>)>,
}

thread_local!(static HOST: RefCell<Option<Host>> = const { RefCell::new(None) });
fn host<R>(f: impl FnOnce(&mut Host) -> R) -> R {
    HOST.with_borrow_mut(|h| f(h.as_mut().expect("the core's thread")))
}

/// Starts the core. `dir` holds its files; `emit` gets one batch per event.
pub fn start(addr: Address, dir: PathBuf, emit: impl Fn(Vec<CoreEvent>) + Send + 'static) -> Sender<CoreIn> {
    let (inbox, rx) = channel();
    let me = inbox.clone();
    std::thread::Builder::new()
        .name("core".into())
        .stack_size(8 << 20)
        .spawn(move || {
            let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
            let store = Store::open(dir.join("data.sqlite")).expect("the app's data file");
            let h = Host { start: Instant::now(), origin: now.as_secs_f64() * 1000.0, dir, store, addr, conn: Conn::default(), conn_no: 0, inbox: me, emit: Box::new(emit) };
            HOST.set(Some(h));
            run(rx);
        })
        .expect("core thread");
    inbox
}

type Scope<'s, 'i> = v8::PinScope<'s, 'i>;
type Args<'s> = v8::FunctionCallbackArguments<'s>;
type Ret<'s> = v8::ReturnValue<'s>;

fn s(scope: &mut Scope, args: &Args, i: i32) -> String {
    args.get(i).to_rust_string_lossy(scope)
}
fn bytes(args: &Args, i: i32) -> Vec<u8> {
    let Ok(v) = v8::Local::<v8::ArrayBufferView>::try_from(args.get(i)) else { return vec![] };
    let mut b = vec![0; v.byte_length()];
    v.copy_contents(&mut b);
    b
}
fn buffer<'s>(scope: &mut Scope<'s, '_>, b: Vec<u8>) -> v8::Local<'s, v8::ArrayBuffer> {
    let store = v8::ArrayBuffer::new_backing_store_from_vec(b).make_shared();
    v8::ArrayBuffer::with_backing_store(scope, &store)
}

fn now(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(host(|h| h.start.elapsed().as_secs_f64() * 1000.0));
}
fn time_origin(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(host(|h| h.origin));
}
fn log(scope: &mut Scope, a: Args, _: Ret) {
    eprintln!("core: {}", s(scope, &a, 0));
}
fn encode(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = s(scope, &a, 0).into_bytes();
    r.set(buffer(scope, b).into());
}
fn decode(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = bytes(&a, 0);
    if let Some(t) = v8::String::new(scope, &String::from_utf8_lossy(&b)) {
        r.set(t.into());
    }
}
fn decode16(scope: &mut Scope, a: Args, mut r: Ret) {
    let w: Vec<u16> = bytes(&a, 0).chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    if let Some(t) = v8::String::new_from_two_byte(scope, &w, v8::NewStringType::Normal) {
        r.set(t.into());
    }
}
fn emit(scope: &mut Scope, a: Args, _: Ret) {
    let json = s(scope, &a, 0);
    match serde_json::from_str::<Vec<Wire>>(&json) {
        Ok(w) => host(|h| (h.emit)(w.into_iter().map(CoreEvent::from).collect())),
        Err(e) => eprintln!("core: an event the window cannot read: {e}: {json}"),
    }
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
fn throw(scope: &mut Scope, msg: &str) {
    if let Some(m) = v8::String::new(scope, msg) {
        let e = v8::Exception::error(scope, m);
        scope.throw_exception(e);
    }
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
/// Beside the file first, then moved over it: a crash never leaves half.
fn replace(path: &Path, text: &str) -> std::io::Result<()> {
    use std::io::Write;
    std::fs::create_dir_all(path.parent().expect("a folder"))?;
    let tmp = path.with_extension("new~");
    let mut f = std::fs::File::create(&tmp)?;
    f.write_all(text.as_bytes())?;
    f.sync_all()?;
    std::fs::rename(tmp, path)
}
fn write(scope: &mut Scope, a: Args, _: Ret) {
    let (p, t) = (s(scope, &a, 0), s(scope, &a, 1));
    match host(|h| inside(&h.dir, &p)).map(|p| replace(&p, &t)) {
        Some(Ok(())) => {}
        Some(Err(e)) => throw(scope, &format!("{p}: {e}")),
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

fn random(scope: &mut Scope, a: Args, mut r: Ret) {
    let mut b = vec![0u8; a.get(0).uint32_value(scope).unwrap_or(0) as usize];
    getrandom::fill(&mut b).expect("random numbers");
    r.set(buffer(scope, b).into());
}
fn lua_wasm(scope: &mut Scope, _: Args, mut r: Ret) {
    static WASM: &[u8] = include_bytes!("../../../node_modules/wasmoon/dist/glue.wasm");
    r.set(buffer(scope, WASM.to_vec()).into());
}

/// Structured clone, for what the core stores: no transfer, no host objects.
struct Clone_;
impl v8::ValueSerializerImpl for Clone_ {
    fn throw_data_clone_error<'s>(&self, scope: &mut Scope<'s, '_>, message: v8::Local<'s, v8::String>) {
        let e = v8::Exception::type_error(scope, message);
        scope.throw_exception(e);
    }
}
impl v8::ValueDeserializerImpl for Clone_ {}

fn pack(scope: &mut Scope, a: Args, mut r: Ret) {
    let w = v8::ValueSerializer::new(scope, Box::new(Clone_));
    w.write_header();
    let context = scope.get_current_context();
    if w.write_value(context, a.get(0)) == Some(true) {
        let b = w.release();
        r.set(buffer(scope, b).into());
    }
}
fn ab(v: v8::Local<v8::Value>) -> Vec<u8> {
    let Ok(b) = v8::Local::<v8::ArrayBuffer>::try_from(v) else { return vec![] };
    let store = b.get_backing_store();
    store.iter().map(|c| c.get()).collect()
}
fn unpack(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = ab(a.get(0));
    let d = v8::ValueDeserializer::new(scope, Box::new(Clone_), &b);
    let context = scope.get_current_context();
    if d.read_header(context) == Some(true)
        && let Some(v) = d.read_value(context)
    {
        r.set(v);
    }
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

/// core/main.ts `Wire`.
#[derive(Deserialize)]
#[serde(untagged)]
enum Wire {
    Line(tag::Line, String, Vec<(u32, u32, i64, i64, u8)>, u8),
    Partial(tag::Partial, String, Vec<(u32, u32, i64, i64, u8)>),
    Echo(tag::Echo, String),
    Mask(tag::Mask, bool),
    Macros(tag::Macros, Vec<String>),
    State(tag::State, String, String),
    Quit((tag::Quit,)),
    Layout(tag::Layout, Layout),
    Pane(tag::Pane, String, Vec<Op>),
    Fields(tag::Fields, String, u32, Vec<Field>),
    Tip(tag::Tip, String, f32, f32, String),
    Cursor(tag::Cursor, String),
    Focus(tag::Focus, String, u32, bool),
}
mod tag {
    macro_rules! tags { ($($n:ident $s:literal)*) => { $(#[derive(serde::Deserialize)] pub enum $n { #[serde(rename = $s)] Is })* } }
    tags!(Line "line" Partial "partial" Echo "echo" Mask "mask" Macros "macros" State "state" Quit "quit"
        Layout "layout" Pane "pane" Fields "fields" Tip "tip" Cursor "cursor" Focus "focus");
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
            Wire::Mask(_, on) => CoreEvent::ServerEcho(on),
            Wire::Macros(_, m) => CoreEvent::Macros(m),
            Wire::State(_, s, why) => CoreEvent::State(s, why),
            Wire::Quit(_) => CoreEvent::Quit,
            Wire::Layout(_, l) => CoreEvent::Panel(Panel::Layout(l)),
            Wire::Pane(_, id, ops) => CoreEvent::Panel(Panel::Pane(id, ops)),
            Wire::Fields(_, id, seq, l) => CoreEvent::Panel(Panel::Fields(id, seq, l)),
            Wire::Tip(_, win, x, y, s) => CoreEvent::Panel(Panel::Tip(win, x, y, s)),
            Wire::Cursor(_, c) => CoreEvent::Panel(Panel::Cursor(c)),
            Wire::Focus(_, pane, id, select) => CoreEvent::Panel(Panel::Focus(pane, id, select)),
        }
    }
}

fn run(rx: Receiver<CoreIn>) {
    static V8: std::sync::Once = std::sync::Once::new();
    V8.call_once(|| {
        v8::V8::initialize_platform(v8::new_default_platform(0, false).make_shared());
        v8::V8::initialize();
    });
    let isolate = &mut v8::Isolate::new(v8::CreateParams::default());
    v8::scope!(let hs, isolate);
    let context = v8::Context::new(hs, Default::default());
    let scope = &mut v8::ContextScope::new(hs, context);
    let global = context.global(scope);

    let obj = v8::Object::new(scope);
    macro_rules! give { ($($name:literal $f:ident)*) => { $({
        let k = v8::String::new(scope, $name).unwrap();
        let f = v8::Function::new(scope, $f).unwrap();
        obj.set(scope, k.into(), f.into());
    })* } }
    give!("now" now "timeOrigin" time_origin "log" log "encode" encode "decode" decode "decode16" decode16 "emit" emit
        "connect" connect "send" send "close" close "read" read "write" write "list" list
        "random" random "luaWasm" lua_wasm "pack" pack "unpack" unpack "dbMeta" db_meta "dbRecords" db_records "dbWrite" db_write);
    let k = v8::String::new(scope, "host").unwrap();
    global.set(scope, k.into(), obj.into());

    let code = v8::String::new(scope, CORE_JS).unwrap();
    guarded(scope, |scope| v8::Script::compile(scope, code, None)?.run(scope));

    let function = |scope: &mut Scope, name: &str| {
        let k = v8::String::new(scope, name).unwrap();
        let f = global.get(scope, k.into()).expect(name);
        v8::Global::new(scope, v8::Local::<v8::Function>::try_from(f).expect(name))
    };
    let start = function(scope, "coreStart");
    let net = function(scope, "coreNet");
    let submit = function(scope, "coreSubmit");
    let key = function(scope, "coreKey");
    let size = function(scope, "coreSize");
    let mouse = function(scope, "coreMouse");
    let wheel = function(scope, "coreWheel");
    let field = function(scope, "coreField");
    let own = function(scope, "coreOwn");
    let quit = function(scope, "coreQuit");
    let tick = function(scope, "coreTick");
    let next = function(scope, "coreNext");
    let flush = function(scope, "coreFlush");

    // Each call's microtasks run when it returns, so `flush` sees their work.
    fn call(scope: &mut Scope, f: &v8::Global<v8::Function>, args: &[Arg]) -> f64 {
        v8::scope!(let hs, scope);
        let f = v8::Local::new(hs, f);
        let args: Vec<v8::Local<v8::Value>> = args
            .iter()
            .map(|a| match a {
                Arg::Str(s) => v8::String::new(hs, s).unwrap().into(),
                Arg::Num(n) => v8::Number::new(hs, *n).into(),
                Arg::Bool(b) => v8::Boolean::new(hs, *b).into(),
                Arg::Bytes(b) => {
                    let n = b.len();
                    let buf = buffer(hs, b.clone());
                    v8::Uint8Array::new(hs, buf, 0, n).unwrap().into()
                }
            })
            .collect();
        let this = v8::undefined(hs).into();
        guarded(hs, |s| f.call(s, this, &args)).and_then(|v| v.number_value(hs)).unwrap_or(-1.0)
    }

    call(scope, &start, &[]);
    loop {
        call(scope, &tick, &[]);
        call(scope, &flush, &[]);
        let wait = call(scope, &next, &[]);
        let got = if wait < 0.0 {
            rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
        } else {
            rx.recv_timeout(Duration::from_secs_f64(wait / 1000.0))
        };
        match got {
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => return,
            Ok(CoreIn::Net(no, e)) => {
                if no != host(|h| h.conn_no) {
                    continue;
                }
                let args = match e {
                    NetEvent::Open => vec![Arg::Str("open".into()), Arg::Str(String::new())],
                    NetEvent::Data(b) => vec![Arg::Str("data".into()), Arg::Bytes(b)],
                    NetEvent::Closed(why) => vec![Arg::Str("close".into()), Arg::Str(why)],
                };
                call(scope, &net, &args);
                call(scope, &flush, &[]);
            }
            Ok(CoreIn::Ui(e)) => {
                match e {
                    UiEvent::Submit { text, secret } => call(scope, &submit, &[Arg::Str(text), Arg::Bool(secret)]),
                    UiEvent::Key(name) => call(scope, &key, &[Arg::Str(name)]),
                    UiEvent::Size { cols, rows } => call(scope, &size, &[Arg::Num(cols.into()), Arg::Num(rows.into())]),
                    UiEvent::Mouse { win, what, x, y } => call(scope, &mouse, &[Arg::Str(win), Arg::Str(what.into()), Arg::Num(x.into()), Arg::Num(y.into())]),
                    UiEvent::Wheel { win, x, y, dx, dy } => call(scope, &wheel, &[Arg::Str(win), Arg::Num(x.into()), Arg::Num(y.into()), Arg::Num(dx.into()), Arg::Num(dy.into())]),
                    UiEvent::Field { pane, id, what, text, seq } => call(scope, &field, &[Arg::Str(pane), Arg::Num(id.into()), Arg::Str(what.into()), Arg::Str(text), Arg::Num(seq.into())]),
                    UiEvent::Own { pane, cols, rows } => call(scope, &own, &[Arg::Str(pane), Arg::Num(cols.into()), Arg::Num(rows.into())]),
                    UiEvent::Quit(done) => {
                        call(scope, &quit, &[]);
                        // Saving goes through a few timers of the core's.
                        while (0.0..5.0).contains(&call(scope, &next, &[])) {
                            call(scope, &tick, &[]);
                        }
                        host(|h| h.store.sync());
                        let _ = done.send(());
                        return;
                    }
                };
                call(scope, &flush, &[]);
            }
        }
    }
}

enum Arg {
    Str(String),
    Num(f64),
    Bool(bool),
    Bytes(Vec<u8>),
}

/// Runs `f`; an exception is printed with its stack and gives `None`.
fn guarded<'s, 'i>(scope: &mut Scope<'s, 'i>, f: impl FnOnce(&mut Scope<'s, 'i>) -> Option<v8::Local<'s, v8::Value>>) -> Option<v8::Local<'s, v8::Value>> {
    v8::tc_scope!(let tc, scope);
    let r = f(tc);
    if let Some(e) = tc.exception() {
        let what = tc.stack_trace().unwrap_or(e).to_rust_string_lossy(tc);
        eprintln!("core: {what}");
    }
    r
}
