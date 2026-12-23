# macOS: progress

## Start here

A stub (2026-12-23): it compiles, its folder functions are written and never
run, and the app ends at its first window with "not built for macOS yet". `later(…)`
in `src/` marks what is missing. Next is step 2 of `../../notes/platforms.md`:

1. **ANGLE and shared pictures**, in a small program of its own at GitHub before
   the app: two threads, a shared texture, a window's swap, and the open question
   in `CLAUDE.md`. Where ANGLE's libraries come from (built, or a trusted build) and
   their licence are part of it. If sharing does not hold the pace, say what does before
   `app/` is changed: it hands texture names between threads (`map::Picture`, `sky::Layers`).
2. A window: `src/graphics.rs`, then the scenes at GitHub.
3. The rest of the list: Keychain, the file dialog, the clipboard, links, fonts,
   `slept` and `watch` (macOS has other names for its timeouts), being asked to end.
4. The `.dmg` with the free local signature. The update comes from `main` (Linux builds it).

## Log
