# Windows: progress

## Start here

A stub (2026-12-23): it compiles, its folder functions are written and never
run, and the app ends at its first window with "not built for Windows yet". `later(…)`
in `src/` marks what is missing. Next is step 2 of `../../notes/platforms.md`:

1. A window: `src/graphics.rs`. The app needs OpenGL ES **3**, contexts that share
   textures, one of them current without a window (`Aside::begin`), and a swap that
   does not wait. Glutin has two ways: WGL (the driver's own ES profile, and no context without a
   surface) and EGL (ANGLE, which must be shipped along). To be tried first.
2. Its scenes at GitHub, then a virtual machine here.
3. The rest of the list: Credential Manager, the file dialog, the clipboard, links,
   fonts, `slept` and `watch`, being asked to end. `instead` starts the next one and
   ends: whether the wait for the folder's lock is seen is not known.
4. The installer, for the player alone. The update comes from `main` (Linux builds it).

The update is in `main` (`../../spec.md` 6b). Left for this system: `myself`, `update_to`, `update_put`, `update_back`
in `src/lib.rs` (`../../app/src/system.rs` says what each promises; `../linux/src/package.rs` is Linux's). A running `.exe` may be renamed but not written over. `hand_over` starts the new one with `spawn` and waits for it.
Try it with `node tools/release.mjs serve`.

## Log
