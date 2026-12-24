# macOS: progress

## Start here

2026-12-23: the app runs on Apple's processors, from its own `.dmg`, with every row of `../../app/src/system.rs` filled in,
the update too. Green at GitHub, and tried by the owner on a borrowed M2 (macOS 27.2.1, a sharp screen): it felt fast and
looked right. Next:

1. Not tried by a person: the file dialog, an own picture, a link (step 6 of `try-on-a-mac.md`; the owner takes them as good), and the update
   of an app that lies in Applications (macOS may ask whether the app may change apps). At the next loan, or by the first players.
2. Intel Macs: ANGLE builds for x64 (tried once); the app has not been built, nor is there a Mac with a graphics card to try it on.
   `update.rs` has no name for it in `tools/release.mjs`.
3. Released: 0.1.1 (2026-12-24). The next: the version in `../../app/Cargo.toml`, a rehearsal, the tag, on the owner's word.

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
- The borrowed M2, by the owner: installing, the look, a game, keys and quitting (1-5) and the account's login kept (7) ok; 6 not tried;
  8 (sleep) first left out, then said to be ok; the pace measured: the text never waits for the map (0.03 ms against 67-75).
- A release: `.github/workflows/native-release.yml`, by a tag `native-vX.Y.Z`; a push of `native/macos` that changes it is a rehearsal
  without publishing.
- **0.1.0 is published** (20:34, on the owner's word), all three systems, after a green rehearsal. The files were fetched again from
  their public addresses: sums and the list's signature are right. No app has updated itself from the real list yet: that takes a 0.1.1.
- GitHub's Macs that day: got one in 0-12 min in 14 tries, none within 15 min in 23.

### 2026-12-24

- "No picture" in the update's checks (runs 51388584451, 51403440730, 51420497929) was neither the check's waiting time nor the update: the
  app stood still in ANGLE while it read its picture back. Mended in ANGLE's build and proved beside the released app (`CLAUDE.md`,
  ANGLE). The text's pace is the same (0.17-0.19 ms with a busy map). It comes with the next version; 0.1.0's players do not meet it, as far as the source shows.
- The scene `play` red now and then (0.65 of 1000 pixels) was a fault in ANGLE, not the check: the map's west walls were missing, and a player of 0.1.0
  can meet it. Mended in ANGLE's build, `CLAUDE.md` has how. `play` 24 times on each of six Macs with each ANGLE, four apps at a time: the walls
  missing in 11 of 136 before, 0 of 135 after; 8 and 9 more were taken before the map had come, under that load, and say nothing.
  Forced in a small program: 20 of 20 before, 0 of 20 after. The text's pace is the same (0.16-0.17 ms with a busy map).
- **0.1.1 is published** (20:44, on the owner's word), all three systems, with what is above and four mends from the lab. Fetched again from the public
  addresses: sums, the list's signature and the site's fixed names are right. It is the first version an app can update itself to from the real list.
- Ruled out on the way, each tried on the Macs: room edges on pixel centres (a nudge in `src/map/render/webgl.ts`, taken back), and the pictures'
  memory written over on its way to the card.
- From about 12 UTC `play` (81 of 1000) and `settings` were red everywhere: MUME's autumn had come, and the map's tiles follow it. `tools/scenes.mjs` now
  gives the app a clock by which it is summer.
