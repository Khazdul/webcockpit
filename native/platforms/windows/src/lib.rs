//! What the app asks of Windows: `app/src/system.rs` is the list, and says what
//! each of these is for. Nothing here knows the app.
#![cfg(windows)]

pub const NAME: &str = "Windows";

mod alert;
mod beat;
mod choose;
mod clipboard;
mod egl;
mod ending;
mod files;
mod covered;
mod graphics;
mod handed;
mod keyring;
mod link;
mod package;

pub use {
    beat::beat,
    alert::{GRAPHICS_HELP, alert},
    choose::{pick_map, pick_picture},
    clipboard::Clipboard,
    covered::covered,
    ending::{asked_to_end, exit_now, instead},
    files::{cache_folder, close_to_others, font_with, home, make_private, players_folder, private},
    graphics::{Aside, Screen, WindowGl, fill_again, first, held, named, start},
    handed::{room, seen},
    keyring::{secret_read, secret_write},
    link::{on_mains, open_link, slept, wake_in, watch},
    package::{myself, update_back, update_put, update_to},
};
