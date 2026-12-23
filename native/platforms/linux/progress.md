# Linux: progress

## Start here

The ground is laid (2026-12-23, `../../progress.md`): `src/` holds all that is
Linux's, and the app is as it was. Next is step 2 of `../../notes/platforms.md`:

1. **The update**, shared code in `app/`, as the others wait for it: the small
   file at GitHub, the signature, the version before kept. What the system does
   (put the new one in place) is a new row in `app/src/system.rs`; it was left out in
   step 1, for its shape is decided with the update.
2. The package: an AppImage built on an old system (a build here needs glibc 2.43).
   The assets (`public/`) are looked for beside the program (`paint::assets`).
3. X11 and other desktops. `src/clipboard.rs` knows Wayland only (no clipboard on X11),
   and `named` sets Wayland's names. Never tried outside Hyprland and Weston.
4. The owner's launcher (`~/.local/share/applications/mumecockpit.desktop`) starts the installed app: with
   their word, when they are not playing.

## Log
