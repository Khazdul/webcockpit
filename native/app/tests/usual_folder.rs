//! The program itself: a check without a folder of its own stops before
//! anything is made or opened in the player's.

#![cfg(target_os = "linux")] // (its folder, its symlinks)

use std::path::Path;
use std::process::Command;

fn refused(home: &Path, args: &[&str]) {
    let out = Command::new(env!("CARGO_BIN_EXE_mumecockpit"))
        .args(args)
        .env("HOME", home)
        .env("XDG_CONFIG_HOME", home.join(".config"))
        // (No window can come of it, should it go on.)
        .env_remove("WAYLAND_DISPLAY")
        .env_remove("DISPLAY")
        .output()
        .expect("the app starts");
    let said = String::from_utf8_lossy(&out.stderr);
    assert_eq!(out.status.code(), Some(2), "{args:?}: {said}");
    assert!(said.contains("--dir"), "{args:?}: {said}");
}

#[test]
fn a_check_never_has_the_players_folder() {
    let home = std::env::temp_dir().join(format!("mc-usual-{}", std::process::id()));
    let own = home.join(".config/mumecockpit");
    std::fs::create_dir_all(&home).unwrap();
    let checks: [&[&str]; 6] = [&["--play", "none"], &["--shot", "p.ppm"], &["--trace", "t"], &["--speed", "2"], &["--marks"], &["--tcp", "127.0.0.1:1", "--enter"]];
    for args in checks {
        refused(&home, args);
    }
    refused(&home, &["--tcp", "127.0.0.1:1", "--dir"]);
    refused(&home, &["--dir", "--marks"]);
    refused(&home, &["--tcp", "127.0.0.1:1", "--dir", own.to_str().unwrap()]);
    assert_eq!(std::fs::read_dir(&home).unwrap().count(), 0, "nothing was made");

    // One that is there stays as it was, whichever way it is named.
    std::fs::create_dir_all(&own).unwrap();
    std::fs::write(own.join("settings.json"), "{}").unwrap();
    std::os::unix::fs::symlink(&own, home.join("other")).unwrap();
    refused(&home, &["--marks"]);
    refused(&home, &["--marks", "--dir", home.join("other").to_str().unwrap()]);
    let names: Vec<_> = std::fs::read_dir(&own).unwrap().map(|f| f.unwrap().file_name()).collect();
    assert_eq!(names, ["settings.json"]);
    std::fs::remove_dir_all(&home).unwrap();
}
