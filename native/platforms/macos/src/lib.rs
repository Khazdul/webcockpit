//! What the app asks of macOS: `app/src/system.rs` is the list, and says what
//! each of these is for. Nothing here knows the app.

pub const NAME: &str = "macOS";

mod alert;
mod beat;
mod choose;
mod clipboard;
mod egl;
mod ending;
mod files;
mod graphics;
mod handed;
mod keyring;
mod link;
mod package;
mod wake;

pub use alert::{GRAPHICS_HELP, alert};
pub use beat::beat;
pub use choose::{pick_map, pick_picture};
pub use clipboard::Clipboard;
pub use ending::{asked_to_end, exit_now, instead};
pub use files::{cache_folder, close_to_others, font_with, home, make_private, players_folder, private};
pub use graphics::{Aside, Screen, WindowGl, covered, fill_again, first, held, named, start};
pub use handed::{room, seen};
pub use keyring::{secret_read, secret_write};
pub use link::{on_mains, open_link, slept, watch};
pub use package::{myself, update_back, update_put, update_to};
pub use wake::wake_in;
