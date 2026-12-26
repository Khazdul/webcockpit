# Windows: notes for Claude

The app's part for Windows. `../../CLAUDE.md` holds here too; where it is said how
to work beside the owner, always. Read this, `progress.md` and
`../../notes/platforms.md`, then what the task needs. You work on the owner's Linux
machine: Windows is at GitHub and in a virtual machine.

- `src/`: the app's list (`../../app/src/system.rs`, which says what each is for)
  for Windows. `../linux/src` is a filled-in one to compare with. This folder is
  yours to change. A change in `app/` or `core/` is a commit of its own, goes to
  `main` first, and leaves the scenes and checks on Linux as they were
  (`../linux/CLAUDE.md`). A new row in the list is added to all three systems in
  the same commit.
- `package/`: the installer. `tools/`: checks only for Windows.

## Checks

- Here, in seconds, does the part compile: `cargo check --target
  x86_64-pc-windows-msvc --target-dir ~/.cache/webcockpit-native-target/stubs-windows`
  in this folder with `--no-default-features --all-targets` (the target is installed; without
  the feature `angle` nothing of C++ is compiled). The app itself is built at GitHub.
- GitHub: `.github/workflows/native.yml`, job `windows`, at each push of
  `native/**`; `gh run view --log-failed`. `tools/scenes.mjs` compares with `../../reference`, and its pictures are kept as an artifact;
  then `package/check.sh` and `tools/update.mjs`. A push stops the run before it.
  GitHub's screen is small (1024x768, `Set-DisplayResolution`), its graphics are software.
- A Windows 11 on this machine, without a window: `tools/vm/vm.mjs` (start: `start`, in the background; `run <file.ps1>` as a player
  who is no administrator, `shot`, `key`). Everything lies in `~/.cache/webcockpit-native-windows`: QEMU too, which is not
  installed. The evaluation runs out after 90 days (2027-03): then `make` again. `run` files are ASCII. From in there the fake game
  (`tools/fake-login.mjs`) is `10.0.2.2:<port>`; with `--tcp` the app is a check and opens no file dialog.
  The programs come from GitHub's artifact `setup-windows`.
- Reference pictures are made on Linux only. What the paint thread makes should be
  equal; a limit for the rest is set from what is measured, in the scene (`# limit`).

## The graphics: ANGLE, not the driver's own OpenGL

ANGLE turns OpenGL ES 3 into Direct3D 11 (`src/graphics.rs`, `src/egl.rs`). It comes from
Firefox's source (the crate `mozangle`) and is linked into the program: no files beside it. WGL was
the other way, and was left because:

- it needs a driver with OpenGL, and one that offers ES 3 there. Without (seen at GitHub; a virtual
  machine and remote desktop are often so) Windows has OpenGL 1.1. Direct3D 11 is always there, in software if nothing else.
- a context without a window, which the map and the weather have, is not promised.

What to know of it:

- Every call takes one lock for all contexts. ANGLE's `glFinish` keeps it while the card works, so the
  text would wait for the map: threads beside the window's get a `glFinish` of our own, which asks a fence.
  Measured at GitHub (software drawing, 2026-12-23; ms, median / nine of ten / worst for a picture and its
  swap): alone 0.29 / 0.95 / 2.43, beside a thread with light pictures 0.30 / 0.59 / 9.12 (with ANGLE's 10 / 44 / 8534).
- All contexts have one queue to the card. Beside pictures that take the card some 300 ms each (`heavy` in
  the probe) one in ten of the window's waited as long, whichever `glFinish`. A real card draws a map in far
  less, but nobody has measured the text's wait on one.
- Its Direct3D 11 part keeps one memory of what is set for all contexts, and by itself notices another
  context only at `eglMakeCurrent`. With threads that draw at once it draws with the other's program, or fails. It is
  therefore compiled with `ANGLE_FORCE_CONTEXT_CHECK_EVERY_CALL` (`../../.cargo/config.toml`; `build.rs` asks for it).
- It and V8 both hold `std::exception_ptr`; ANGLE's has another name (same file), else nothing links.
- The window's size is seen at a swap, or when `eglWaitNative` is called (`resize`).
- Microsoft's shader compiler (fxc) writes out every turn of a loop whose number of turns it knows, and then works on the whole. The
  Landscape's programs took it 10 to 40 s so, and one ended the graphics process (seen in Edge, on ANGLE, 2026-12-26). On Windows
  `../../core/map3d/loops.ts` therefore multiplies the number by a uniform that is always 1. It knows only
  `for (int i = 0; i < N; i++)` in fragment shaders of `core/map3d/`: write loops like that, call a large function at one place
  (in a small loop) and not at three, and do not lean on a texture's own level of detail (`texture()`) in a loop with `break`.
  The same picture both ways: `tools/map3d/look.mjs`, with and without `LOOSE=1`.
- Built programs are kept by `app/src/map.rs` (`Kept`) in `cache/programs`: ANGLE keeps none by itself. One that takes over a
  minute is given up, and the map is flat. What a program took, when over 3 s, is in `log.txt`.
- `examples/probe.rs` tells what a machine can do and measures the wait: `cargo run --release --example probe`.
