//! What the app asks of Linux, whatever the desktop: `app/src/system.rs` is
//! the list, and says what each of these is for. Nothing here knows the app.

pub const NAME: &str = "Linux";

mod alert;
mod choose;
mod clipboard;
mod ending;
mod files;
mod graphics;
mod keyring;
mod link;
mod package;

pub use alert::{GRAPHICS_HELP, alert};
pub use choose::{pick_map, pick_picture};
pub use clipboard::Clipboard;
pub use ending::{asked_to_end, exit_now, instead};
pub use files::{cache_folder, close_to_others, font_with, home, make_private, players_folder, private};
pub use graphics::{Aside, Screen, WindowGl, beat, covered, fill_again, first, held, named, room, seen, start};
pub use keyring::{secret_read, secret_write};
pub use link::{on_mains, open_link, slept, watch, wake_in};
pub use package::{myself, update_back, update_put, update_to};
