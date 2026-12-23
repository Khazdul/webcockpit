# Linux: progress

## Start here

Step 2 of `../../notes/platforms.md` is built (2026-12-23) and nothing is published: the update, the
AppImage, X11 and the other desktops. What is left:

1. Whole GNOME and KDE desktops in virtual machines here: the owner said yes to qemu (2026-12-23) and installs it
   themselves (it takes their password). Then what is named in 2.
   Waits for the owner's word: a first release (and a workflow that signs with `RELEASE_KEY`); their launcher
   (`~/.local/share/applications/mumecockpit.desktop`), which starts the program in the repository.
2. Tried in the window managers only, without their desktops: Mutter, KWin, openbox. Not tried: a file dialog
   through the portal, a keyring that asks to be unlocked (GNOME, KWallet), several screens, scaling
   by fractions, a real graphics card on X11, an input method.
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
  the update has not been compiled on macOS yet.
- A mishap: the first `tools/x11.sh` ran `Xwayland -displayfd`, which took the socket's file
  (`/tmp/.X11-unix/X1`) from the owner's desktop for about a minute. Put back with a link; the script now takes a number of its own.
