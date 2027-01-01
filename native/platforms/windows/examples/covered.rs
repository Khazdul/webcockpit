//! Says each second, `covered <seconds>` long, whether anybody sees the window of a title: covered <title> <seconds>
//! With `beat` for a title: how long lies between the screen's pictures.
//! (It links without ANGLE, so it is built here for the virtual machine: ../CLAUDE.md.)
#[cfg(windows)]
#[path = "../src/beat.rs"]
#[allow(dead_code)]
mod beat;
#[cfg(windows)]
#[path = "../src/covered.rs"]
#[allow(dead_code)]
mod covered;

#[cfg(windows)]
fn main() {
    use windows::{Win32::UI::WindowsAndMessaging::FindWindowW, core::HSTRING};
    let a: Vec<String> = std::env::args().collect();
    if a[1] == "beat" {
        let (mut wait, mut last) = (beat::beat().unwrap(), std::time::Instant::now());
        for _ in 0..a[2].parse().unwrap() {
            wait(true);
            println!("{:.2} ms", last.elapsed().as_secs_f64() * 1000.0);
            last = std::time::Instant::now();
        }
        return;
    }
    for n in 0..a[2].parse().unwrap() {
        // SAFETY: a text that ends as it should.
        let w = unsafe { FindWindowW(None, &HSTRING::from(&a[1])) };
        let at = std::time::Instant::now();
        println!("{n} {:?} {} us", w.map(covered::is_covered), at.elapsed().as_micros());
        std::thread::sleep(std::time::Duration::from_secs(1));
    }
}
#[cfg(not(windows))]
fn main() {}
