# Windows: progress

## Start here

Step 2 of `../../notes/platforms.md` is built (2026-12-23): the app draws, looks as on Linux, does all of the list in
`../../app/src/system.rs`, has an installer for the player alone and updates itself. Nothing is published, nothing is signed.

Left:

1. **A real computer with a graphics card.** All that is measured and seen is software drawing (GitHub, the virtual machine).
   The first questions: is the text quick beside the map (`CLAUDE.md`, one queue to the card: `cargo run --release --example probe`),
   several screens with different scales, sleep and waking in a game.
2. A strip of 5 px at the lower edge of the start page in a maximised window, where the sky fades and the game under it is seen.
   Seen in the virtual machine only (1920x1009 inside); not in the small window there, and not on Linux at 1920x1008, software drawing too. Cause not found; the
   sky is shared code (`../../core/sky.ts`, `../../app/src/sky.rs`).
3. The core waits for the disk when it saves settings (`folder::replace` in `../../app/src/js_core.rs` `write`, with `sync_all`), and the game's
   text with it. With a disk kept busy the scene `settings` stood still for over 1.5 s once in 21 runs (none in 30 without). Shared code: Linux and macOS do the same, not measured there.
4. Never tried here: `slept` in a real sleep, the picture dialog (the map's is the same code), logging in to an account, a log-out of Windows with the app open.
5. On the owner's word: SignPath (until then Windows warns at the installer), a release. For a release: `package/build.sh`, and
   `windows-x86_64=<the zip>` to `../../tools/release.mjs list`.

## Log

### 2026-12-23 (step 2)

- ANGLE, not WGL: `CLAUDE.md` says why. Its Direct3D part mixes up threads that draw at once unless it is compiled to look every time.
- The six scenes at GitHub: 0.00 of 1000 pixels over the limit, so the common limit (0.2) stands. Differences at all: at most 25 steps of 255 (`play`).
- The keyring (Credential Manager), the file dialog, the clipboard, links, fonts, the connection's limits, being asked to end, starting again.
- `tools/vm`: Windows 11 Enterprise Evaluation in QEMU, on this machine without being installed.
- There, as a user who is no administrator: installed, started from the menu, a game against the stand-in, the map in its own window, a map file
  chosen, closed (it asks in a game), installed over an app in a game, taken away in a game. The last left the app running at first: `taskkill` asks
  only windows that are seen. Now the uninstaller asks the hidden one.
- The update: two versions side by side (`src/package.rs`), tried at GitHub with the packages themselves (`tools/update.mjs`).
- What fell on the way at GitHub, and why: a scene while the runner wrote 1.4 GB (the build is now kept last in the run), and one whose
  window opened under the pointer. Run 51403140923 is the first with all of it green.
- In shared files: `app/src/main.rs` (no console window), `app/src/paint.rs` (`assets-<version>`), `../../.cargo/config.toml`, `native.yml`.
- Merged to local `main`, not pushed. The macOS session prepares the first release (`native-release.yml` on its branch).
