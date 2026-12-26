//! What the two V8 threads (js_core.rs, map.rs) share: the calls in and out
//! of JavaScript, and the plain things core/shim.js builds on.

use std::sync::{Once, OnceLock};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use v8::{ValueDeserializerHelper, ValueSerializerHelper};

pub type Scope<'s, 'i> = v8::PinScope<'s, 'i>;
pub type Args<'s> = v8::FunctionCallbackArguments<'s>;
pub type Ret<'s> = v8::ReturnValue<'s>;

pub fn s(scope: &mut Scope, args: &Args, i: i32) -> String {
    args.get(i).to_rust_string_lossy(scope)
}
pub fn bytes(args: &Args, i: i32) -> Vec<u8> {
    let Ok(v) = v8::Local::<v8::ArrayBufferView>::try_from(args.get(i)) else { return vec![] };
    let mut b = vec![0; v.byte_length()];
    v.copy_contents(&mut b);
    b
}
pub fn buffer<'s>(scope: &mut Scope<'s, '_>, b: Vec<u8>) -> v8::Local<'s, v8::ArrayBuffer> {
    let store = v8::ArrayBuffer::new_backing_store_from_vec(b).make_shared();
    v8::ArrayBuffer::with_backing_store(scope, &store)
}

pub fn clock() -> &'static (Instant, f64) {
    static CLOCK: OnceLock<(Instant, f64)> = OnceLock::new();
    CLOCK.get_or_init(|| (Instant::now(), SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs_f64() * 1000.0))
}
thread_local!(static SPEED: std::cell::Cell<f64> = const { std::cell::Cell::new(1.0) });
/// `--speed`, for checks: this thread's JavaScript lives so many times faster.
pub fn set_speed(n: f64) {
    SPEED.set(n);
}
pub fn speed_now() -> f64 {
    SPEED.get()
}
/// `ms` of the thread's JavaScript as time to wait.
pub fn real(ms: f64) -> std::time::Duration {
    std::time::Duration::from_secs_f64(ms / 1000.0 / SPEED.get())
}
fn speed(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(SPEED.get());
}
pub fn now(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(clock().0.elapsed().as_secs_f64() * 1000.0 * SPEED.get());
}
pub fn time_origin(_: &mut Scope, _: Args, mut r: Ret) {
    r.set_double(clock().1);
}
pub fn log(scope: &mut Scope, a: Args, _: Ret) {
    crate::log::say(&format!("core: {}", s(scope, &a, 0)));
}
pub fn encode(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = s(scope, &a, 0).into_bytes();
    r.set(buffer(scope, b).into());
}
pub fn decode(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = bytes(&a, 0);
    if let Some(t) = v8::String::new(scope, &String::from_utf8_lossy(&b)) {
        r.set(t.into());
    }
}
pub fn decode16(scope: &mut Scope, a: Args, mut r: Ret) {
    let w: Vec<u16> = bytes(&a, 0).chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
    if let Some(t) = v8::String::new_from_two_byte(scope, &w, v8::NewStringType::Normal) {
        r.set(t.into());
    }
}
pub fn throw(scope: &mut Scope, msg: &str) {
    if let Some(m) = v8::String::new(scope, msg) {
        let e = v8::Exception::error(scope, m);
        scope.throw_exception(e);
    }
}
pub fn random(scope: &mut Scope, a: Args, mut r: Ret) {
    let mut b = vec![0u8; a.get(0).uint32_value(scope).unwrap_or(0) as usize];
    getrandom::fill(&mut b).expect("random numbers");
    r.set(buffer(scope, b).into());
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

pub fn write_packed(scope: &mut Scope, v: v8::Local<v8::Value>) -> Option<Vec<u8>> {
    let w = v8::ValueSerializer::new(scope, Box::new(Clone_));
    w.write_header();
    let context = scope.get_current_context();
    (w.write_value(context, v) == Some(true)).then(|| w.release())
}
/// Nothing when it does not read: what V8 throws then stays here.
pub fn read_packed<'s>(scope: &mut Scope<'s, '_>, b: &[u8]) -> Option<v8::Local<'s, v8::Value>> {
    v8::tc_scope!(let scope, scope);
    let d = v8::ValueDeserializer::new(scope, Box::new(Clone_), b);
    let context = scope.get_current_context();
    if d.read_header(context) != Some(true) {
        return None;
    }
    d.read_value(context)
}
pub fn pack(scope: &mut Scope, a: Args, mut r: Ret) {
    if let Some(b) = write_packed(scope, a.get(0)) {
        r.set(buffer(scope, b).into());
    }
}
pub fn ab(v: v8::Local<v8::Value>) -> Vec<u8> {
    let Ok(b) = v8::Local::<v8::ArrayBuffer>::try_from(v) else { return vec![] };
    let store = b.get_backing_store();
    store.iter().map(|c| c.get()).collect()
}
pub fn unpack(scope: &mut Scope, a: Args, mut r: Ret) {
    let b = ab(a.get(0));
    match read_packed(scope, &b) {
        Some(v) => r.set(v),
        // (The core has always been told of a record that is spoilt.)
        None => {
            let why = v8::String::new(scope, "Unable to deserialize cloned data.").expect("a short text");
            let e = v8::Exception::error(scope, why);
            scope.throw_exception(e);
        }
    }
}

// Each call's microtasks run when it returns, so `flush` sees their work.
pub fn call(scope: &mut Scope, f: &v8::Global<v8::Function>, args: &[Arg]) -> f64 {
    v8::scope!(let hs, scope);
    let f = v8::Local::new(hs, f);
    let args: Vec<v8::Local<v8::Value>> = args
        .iter()
        .map(|a| match a {
            Arg::Str(s) => v8::String::new(hs, s).unwrap().into(),
            Arg::Num(n) => v8::Number::new(hs, *n).into(),
            Arg::Bool(b) => v8::Boolean::new(hs, *b).into(),
            Arg::Buffer(b) => buffer(hs, b.clone()).into(),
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

pub enum Arg {
    Str(String),
    Num(f64),
    Bool(bool),
    /// A Uint8Array.
    Bytes(Vec<u8>),
    /// An ArrayBuffer.
    Buffer(Vec<u8>),
}

/// Runs `f`; an exception is printed with its stack and gives `None`.
pub fn guarded<'s, 'i>(scope: &mut Scope<'s, 'i>, f: impl FnOnce(&mut Scope<'s, 'i>) -> Option<v8::Local<'s, v8::Value>>) -> Option<v8::Local<'s, v8::Value>> {
    v8::tc_scope!(let tc, scope);
    let r = f(tc);
    if let Some(e) = tc.exception() {
        let what = tc.stack_trace().unwrap_or(e).to_rust_string_lossy(tc);
        crate::log::say(&format!("core: {what}"));
    }
    r
}

/// Starts V8, once for all threads.
pub fn boot() {
    static V8: Once = Once::new();
    V8.call_once(|| {
        v8::V8::initialize_platform(v8::new_default_platform(0, false).make_shared());
        v8::V8::initialize();
    });
    clock();
}

/// What core/shim.js needs of `host`.
pub fn basics(scope: &mut Scope, obj: v8::Local<v8::Object>) {
    macro_rules! give { ($($name:literal $f:ident)*) => { $({
        let k = v8::String::new(scope, $name).unwrap();
        let f = v8::Function::new(scope, $f).unwrap();
        obj.set(scope, k.into(), f.into());
    })* } }
    give!("now" now "speed" speed "timeOrigin" time_origin "log" log "encode" encode "decode" decode "decode16" decode16 "random" random "pack" pack "unpack" unpack);
}

pub fn load(scope: &mut Scope, code: &str) {
    let code = v8::String::new(scope, code).unwrap();
    guarded(scope, |scope| v8::Script::compile(scope, code, None)?.run(scope));
}

/// A function the script left on the global object.
pub fn function(scope: &mut Scope, name: &str) -> v8::Global<v8::Function> {
    let k = v8::String::new(scope, name).unwrap();
    let global = scope.get_current_context().global(scope);
    let f = global.get(scope, k.into()).expect(name);
    v8::Global::new(scope, v8::Local::<v8::Function>::try_from(f).expect(name))
}
