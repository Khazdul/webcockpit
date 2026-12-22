//! `--trace file`, for checks: every five seconds a line of JSON with what
//! the threads' work took (µs: median, p90, longest) and how much they hold.
//! Without it nothing is measured.

use std::collections::BTreeMap;
use std::fmt::Write as _;
use std::io::Write as _;
use std::sync::OnceLock;
use std::sync::mpsc::{RecvTimeoutError, Sender, channel};
use std::time::{Duration, Instant};

const EVERY: Duration = Duration::from_secs(5);
/// Between two full collections before a heap is read.
const COLLECT: Duration = Duration::from_secs(30);

enum Said {
    Took(&'static str, Duration),
    Size(&'static str, usize),
}
static OUT: OnceLock<Sender<Said>> = OnceLock::new();

pub fn start(path: &str) {
    let mut file = std::fs::File::create(path).expect("the --trace file");
    let (tx, rx) = channel();
    let _ = OUT.set(tx);
    let run = move || {
        let begun = Instant::now();
        let mut next = begun + EVERY;
        let mut took: BTreeMap<&str, Vec<u64>> = BTreeMap::new();
        let mut sizes: BTreeMap<&str, usize> = BTreeMap::new();
        loop {
            match rx.recv_timeout(next.saturating_duration_since(Instant::now())) {
                Ok(Said::Took(what, d)) => took.entry(what).or_default().push(d.as_micros() as u64),
                Ok(Said::Size(what, n)) => _ = sizes.insert(what, n),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            if Instant::now() < next {
                continue;
            }
            next += EVERY;
            let mut l = format!("{{\"s\":{}", begun.elapsed().as_secs());
            for (what, v) in &mut took {
                v.sort_unstable();
                let at = |p: usize| v[(v.len() * p / 100).min(v.len() - 1)];
                let _ = write!(l, ",\"{what}\":{{\"n\":{},\"med\":{},\"p90\":{},\"max\":{}}}", v.len(), at(50), at(90), at(100));
            }
            took.clear();
            for (what, n) in &sizes {
                let _ = write!(l, ",\"{what}\":{n}");
            }
            let _ = writeln!(file, "{l}}}");
        }
    };
    std::thread::Builder::new().name("trace".into()).spawn(run).expect("the trace's thread");
}

/// Runs `f` and tells what it took.
pub fn took<R>(what: &'static str, f: impl FnOnce() -> R) -> R {
    let Some(out) = OUT.get() else { return f() };
    let at = Instant::now();
    let r = f();
    let _ = out.send(Said::Took(what, at.elapsed()));
    r
}

/// Tells now and then what a V8 heap holds once its rubbish is gone.
#[derive(Default)]
pub struct Heap(Option<Instant>);

impl Heap {
    pub fn look(&mut self, isolate: &mut v8::Isolate, heap: &'static str, outside: &'static str) {
        let Some(out) = OUT.get() else { return };
        if self.0.is_some_and(|at| at.elapsed() < COLLECT) {
            return;
        }
        isolate.low_memory_notification();
        let s = isolate.get_heap_statistics();
        let _ = out.send(Said::Size(heap, s.used_heap_size()));
        let _ = out.send(Said::Size(outside, s.external_memory()));
        self.0 = Some(Instant::now());
    }
}
