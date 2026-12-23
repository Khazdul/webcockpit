# macOS: progress

## Start here

2026-12-23: the app runs on a Mac at GitHub (Apple's processors, macOS 15), from its own `.dmg`, with every row of
`../../app/src/system.rs` filled in, the update too. All of it is green there. No person has tried it yet. Next:

1. **A borrowed Mac**: `try-on-a-mac.md`. Not checked anywhere: real keys (Cmd, Option), the file dialog, a link, a sharp
   (Retina) screen, resizing, the pace on a real screen, Gatekeeper, and the update in Applications (macOS may
   ask the player whether the app may change apps).
2. Intel Macs: ANGLE builds for x64 (tried once); the app has not been built, nor is there a Mac with a graphics card to try it on.
   `update.rs` has no name for it in `tools/release.mjs`.
3. A release: the `.dmg` for the site, the `.zip` as `macos-aarch64` in the list of versions. On the owner's word.

The package is 61 MB; 43 MB are the web's fonts, map and pictures.

## Log

### 2026-12-23

- ANGLE built from Google's source at GitHub; measured in a program of its own. `glFinish` holds the lock that contexts
  with shared textures have in common: the text waited 17-32 ms (median) for the map. `src/egl.rs` gives the app
  one that asks a fence: 0.2 ms, as with no map. `app/` is unchanged for it. Figures: `CLAUDE.md`.
- The window (a CAMetalLayer of its own, sRGB), the scenes, all the rest of the list, the `.dmg`, the update.
- The keychain knows the next version by the app's name in its signature (`tools/keychain.sh`).
- Quit in the menu and in the Dock are the window's close button; a logout saves and ends.
- In `app/`: `system::held`, Cmd is Ctrl on a Mac. Linux's scenes equal to the last bit.
- For the borrowed Mac: the artifact `try-on-a-mac` of run 51374726191 (on the owner's word, gone 2026-12-26 16:49 UTC).
- GitHub had no Mac to give several times (15 min each), and ANGLE was built anew in the last run: the repository's caches (some
  1 GB a system and lock file) push each other out. If it goes on, keep ANGLE's two files another way.
