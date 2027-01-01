//! How long lies between the screen's pictures as src/beat.rs hears them, and how late macOS wakes a thread that sleeps for 8 ms: as every
//! thread is, and with src/wake.rs.
#[cfg(target_os = "macos")]
#[path = "../src/beat.rs"]
#[allow(dead_code)]
mod beat;
#[cfg(target_os = "macos")]
#[path = "../src/wake.rs"]
#[allow(dead_code)]
mod wake;

#[cfg(target_os = "macos")]
fn main() {
    use std::time::{Duration, Instant};
    let say = |what: &str, mut v: Vec<f64>| {
        v.sort_by(f64::total_cmp);
        println!("{what}: {:.2} / {:.2} / {:.2} ms (half, nine of ten, most of {})", v[v.len() / 2], v[v.len() * 9 / 10], v[v.len() - 1], v.len());
    };
    let late = |soon: bool| {
        let (_keep, rx) = std::sync::mpsc::channel::<()>();
        (0..500).map(|_| { let t = Instant::now(); if soon { wake::wake_in(Duration::from_millis(8)) } let _ = rx.recv_timeout(Duration::from_millis(8)); t.elapsed().as_secs_f64() * 1000.0 - 8.0 }).collect::<Vec<_>>()
    };
    say("late, as every thread", std::thread::spawn(move || late(false)).join().unwrap());
    say("late, woken", std::thread::spawn(move || late(true)).join().unwrap());
    say("a fifth of a ms, late", (0..500).map(|_| { let t = Instant::now(); wake::sleep(Duration::from_micros(200)); t.elapsed().as_secs_f64() * 1000.0 - 0.2 }).collect());
    let apart = std::thread::spawn(|| {
        let mut wait = beat::beat().unwrap();
        wait(true);
        (0..300).map(|_| { let t = Instant::now(); wait(true); t.elapsed().as_secs_f64() * 1000.0 }).collect::<Vec<_>>()
    });
    say("the screen's pictures apart", apart.join().unwrap());
}
#[cfg(not(target_os = "macos"))]
fn main() {}
