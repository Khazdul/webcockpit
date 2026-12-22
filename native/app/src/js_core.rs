//! The shared TypeScript core in V8, on a thread of its own. The thread
//! sleeps until the socket, the window or a JavaScript timer wakes it.

use crate::model::*;
use crate::net::{Address, Conn, NetEvent};
use serde::Deserialize;
use std::cell::RefCell;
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
            let h = Host { start: Instant::now(), origin: now.as_secs_f64() * 1000.0, dir, addr, conn: Conn::default(), conn_no: 0, inbox: me, emit: Box::new(emit) };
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
}
mod tag {
    macro_rules! tags { ($($n:ident $s:literal)*) => { $(#[derive(serde::Deserialize)] pub enum $n { #[serde(rename = $s)] Is })* } }
    tags!(Line "line" Partial "partial" Echo "echo" Mask "mask" Macros "macros" State "state" Quit "quit");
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
        "connect" connect "send" send "close" close "read" read "write" write "list" list);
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
    let quit = function(scope, "coreQuit");
    let tick = function(scope, "coreTick");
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
        let wait = call(scope, &tick, &[]);
        call(scope, &flush, &[]);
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
                    UiEvent::Quit(done) => {
                        call(scope, &quit, &[]);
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
