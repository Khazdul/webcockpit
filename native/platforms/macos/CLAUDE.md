# macOS: notes for Claude

The app's part for macOS. `../../CLAUDE.md` holds here too; where it is said how
to work beside the owner, always. Read this, `progress.md` and
`../../notes/platforms.md`, then what the task needs. You work on the owner's Linux
machine: a Mac is at GitHub, and now and then one the owner can borrow.

- `src/`: the app's list (`../../app/src/system.rs`, which says what each is for)
  for macOS. `../linux/src` is a filled-in one to compare with. This folder is
  yours to change. A change in `app/` or `core/` is a commit of its own, goes to
  `main` first, and leaves the scenes and checks on Linux as they were
  (`../linux/CLAUDE.md`). A new row in the list is added to all three systems in
  the same commit.
- `package/`: the `.dmg`. `tools/`: checks only for macOS.

## Checks

- Here, in seconds, does the part compile: `cargo check --target
  aarch64-apple-darwin --target-dir ~/.cache/webcockpit-native-target/stubs-macos`
  in this folder (the target is installed). The app itself is built at GitHub.
- GitHub: `.github/workflows/native.yml`, job `macos`, at each push of
  `native/**`; `gh run view --log-failed`. When the app draws, set `scenes: true` for it:
  `tools/scenes.mjs` compares with `../../reference`, and its pictures are kept as an artifact.
- Reference pictures are made on Linux only. What the paint thread makes should be
  equal; a limit for the rest is set from what is measured, in the scene (`# limit`).

## ANGLE, as read in its source 2026-12-23 (nothing run)

- glutin has no EGL on Apple's systems (its `build.rs`): `src/graphics.rs` talks to
  ANGLE's `libEGL` itself. The app's list names no glutin type, so `app/` does not mind.
- The Metal backend says it has contexts without a surface and without a config
  (`DisplayMtl.mm`), which `Aside::begin` needs; the window it takes is a `CALayer`;
  swap interval 0 sets `displaySyncEnabled` to false (`SurfaceMtl.mm`). No buffer
  age was found there: `next_buffer` does nothing.
- **The open question.** Contexts of one share group share one lock
  (`ContextMutex.h`), and the map's thread ends each picture with `glFinish`
  (`app/src/map.rs`). If that holds the lock while the card works, the text
  waits for the map. Also reported, 2022: `nextDrawable` can wait up to 16 ms with the
  interval at 0. Measure both before anything else is built on it.
