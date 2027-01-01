//! What the graphics can do here: the driver's own OpenGL (WGL) beside ANGLE, two
//! threads that share pictures, and what the window's thread waits for the other.
//!   cargo run --release --example probe

#[cfg(windows)]
#[path = "probe/windows.rs"]
mod probe;

fn main() {
    #[cfg(windows)]
    probe::main();
}
