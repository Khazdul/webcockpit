# Linux: progress

## Start here

Step 2 of `../../notes/platforms.md` is done (2026-12-23): the update, the AppImage, X11 and the other
desktops. 0.1.0 is published for all three systems (`.github/workflows/native-release.yml`). What is left:

1. The owner's launcher (`~/.local/share/applications/mumecockpit.desktop`) starts the released AppImage in
   `~/.local/opt/mumecockpit/` since 2026-12-23 20:45, on their word. It updates itself there: they get what is
   released, not what is on `main`. Not yet seen: an update from the real list.
2. An AppImage puts no entry in the desktop's menu: GNOME's dock shows a gear for an icon. KDE finds the icon.
   Not tried: several screens, a real graphics card on X11, an input method.
3. On GNOME a new window is 35 pixels lower than it asked for (the title bar): `../../spec.md` 8.

## Log

### 2026-12-23 (step 2)

- The update, shared: `../../spec.md` 6b. `tools/update.mjs` runs 13 ways it can go, with stand-ins for the
  package; at GitHub five of them with two real AppImages.
- The package: `package/README.md`. 51 MB, needs glibc 2.28.
- X11: EGL, both clipboards. The start page never came there, for X11 says nothing of a window that got the
  size it asked for (`sized` in `app/src/main.rs`). Without `secret-tool` the keyring is asked over D-Bus, without
  zenity and kdialog the portal is.
- The scenes at GitHub are within the limit on Debian 12, Ubuntu 22.04 and Fedora (X11), Fedora and Arch
  (Mutter, KWin). Here they are equal to the last bit, on Hyprland and on X11.
- Windows' tests found that the copy of the data was never made there: mended. GitHub had no Mac to give:
  the update was compiled there later the same day, by macOS's own session.
- A mishap: the first `tools/x11.sh` ran `Xwayland -displayfd`, which took the socket's file
  (`/tmp/.X11-unix/X1`) from the owner's desktop for about a minute. Put back with a link; the script now takes a number of its own.

### 2026-12-23 (whole desktops)

- The package in Fedora 45's GNOME 51 and KDE Plasma, in virtual machines without a network: it starts, a game against the
  stand-in, a pane in its own window, scales of 1.5 and 1.25 changed under it, the file dialogs for a map and a picture.
- Mended: the keyring without `secret-tool`. Fedora's (oo7) asks on the screen only one who has opened a session, and KDE has no
  keyring until the first who needs it makes one. Tried locked in GNOME and from nothing in KDE.
- A window that floats starts at 1280x800; winit's 800x600 had no room for the panes. Nothing changes where windows are tiled.
- The signing key is made (`../../spec.md` 6b).
- `x11-keys.sh` failed two times of four at GitHub: xdotool did not find a window that its own picture shows. It looks by name now.

### 2026-12-23 (the owner's test)

- The owner built `main` and played: it feels as before, and pasting, a pane in its own window and logging out and in work.
  Not tried by them: pasting with the middle button (no mouse at hand).
- `main` pushed on their word up to `375ea8b6`; Linux, its package and Windows green at GitHub. macOS's update check now and
  then got no picture there: handed to macOS's session.
