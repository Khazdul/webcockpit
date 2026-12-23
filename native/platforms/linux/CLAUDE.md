# Linux: notes for Claude

The app's part for Linux, every desktop: Hyprland is only where the owner sits.
`../../CLAUDE.md` holds here too; where it is said how to work beside the owner,
always. Read this, `progress.md` and `../../notes/platforms.md`, then what the task needs.

Linux is the reference: what the app looks like here is what it is to look like
on the others (`../../reference`).

- `src/`: the app's list (`../../app/src/system.rs`) for Linux. This folder is
  yours to change. A change in `app/` or `core/` is a commit of its own, goes to
  `main` first, and leaves `tools/scenes.mjs` green here. A new row in the list
  is added to all three systems in the same commit (a stub in the others).
- `package/`: the AppImage and how it is built. `tools/`: checks that need Hyprland, Wayland or X11.

## Checks

From `native/`, with `APP=~/.cache/webcockpit-native-target/release/mumecockpit`:

- `node tools/scenes.mjs --app $APP --via platforms/linux/tools/hidden.sh --jobs 6`:
  the scenes, in 10 s, on hidden workspace 8. Here they are equal to the last bit.
  `--update` makes new reference pictures: only when the look was meant to change.
- `cargo test` in `app/` and here.
- `platforms/linux/tools/*.sh`: windows, keys, clicks, ends (`../../spec.md` 7).
  They run side by side. `pace.sh` runs alone: old and new build in turns.
- `platforms/linux/tools/headless.sh <command>`: in a Weston that shows nothing, as at GitHub.
- Whole GNOME and KDE: `platforms/linux/tools/desktop-vm.py` (its head says how), Fedora's live images in
  `~/.cache/webcockpit-native-linux/vm/{gnome,kde}/live.iso`, QEMU unpacked by the Windows session
  (`WC_QEMU=~/.cache/webcockpit-native-windows/qemu/root`). One at a time: 5 GB of memory. The ignored tests of `src/` run there
  for dialogs and keyrings (`cargo test --no-run`, the program in `FILES`).
- X11: `platforms/linux/tools/x11.sh <command>`, an Xwayland of its own. Never `Xwayland -displayfd`
  by hand: it once took away the socket of the owner's own (2026-12-23).
- GitHub: `.github/workflows/native.yml`, at each push of `main` and `native/**`; `native-linux.yml` builds
  the package and tries it on other systems (15 min).
