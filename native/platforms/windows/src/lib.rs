//! What the app asks of Windows: `app/src/system.rs` is the list, and says what
//! each of these is for. Nothing here knows the app.
#![cfg(windows)]

pub const NAME: &str = "Windows";

mod choose;
mod clipboard;
mod egl;
mod ending;
mod files;
mod graphics;
mod keyring;
mod link;
mod notices;
mod package;

pub use {
    choose::{pick_map, pick_picture},
    clipboard::Clipboard,
    ending::{asked_to_end, exit_now, instead},
    files::{cache_folder, close_to_others, font_with, home, make_private, players_folder, private},
    graphics::{Aside, Screen, WindowGl, first, held, named, start},
    keyring::{secret_read, secret_write},
    link::{on_mains, open_link, slept, watch},
    notices::{Notices, bring_forward},
    package::{myself, update_back, update_put, update_to},
};
