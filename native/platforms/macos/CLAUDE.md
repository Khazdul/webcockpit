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
- `package/`: the app, its `.dmg` and the `.zip` it updates itself from; `README.md` there. `angle/`: ANGLE's build.
- `tools/`: checks only for macOS. `try-on-a-mac.md`: what only a real Mac can show.

## Checks

- Here, in seconds, does the part compile: `cargo check --tests --target
  aarch64-apple-darwin --target-dir ~/.cache/webcockpit-native-macos`
  in this folder (the target is installed). The app itself is built at GitHub.
- GitHub: `.github/workflows/native.yml`, job `macos`, at each push of `native/**`: the tests, the scenes, the
  package (`package/check.sh`: the ways it ends, two starts) and the update (`tools/update.mjs`). Pictures, the
  desktop's too, are in the artifact `scenes-macos`. `native-macos.yml`: ANGLE measured, the keychain.
- **Macs are few there**: a job may wait 15 min and end as `cancelled` ("not acquired"); `gh run rerun <id> --failed`.
  A new push stops the job before it, and waits anew: gather what is to be tried.
- Reference pictures are made on Linux only. 2026-12-23: under 0.01 of 1000 pixels differ in each of the six
  scenes, by more than 12 of 255; the limit is everybody's 0.2. The screen there is 1024x768 (`tools/big-screen.swift`).

## ANGLE

- `angle/build.sh` builds it from Google's source at a stable Chromium's revision (12 min on
  GitHub's Mac; kept there by the script's sum). No trusted build is given out: Electron and Chrome have it
  inside their one library. Two files, some 2 MB packed; licence BSD, in the package.
- glutin has no EGL on Apple's systems: `src/egl.rs` talks to ANGLE's `libEGL` itself.
- `tools/angle` measures it (`native-macos.yml`). 2026-12-23, GitHub's virtual M1, 60 Hz, a map that never
  rests (9 ms a picture), 150 texts a row, ms, median / p90 / most, from the start of the drawing to after the swap:

  | the map's thread | the text's picture |
  |---|---|
  | rests | 0.21 / 0.39 / 0.59 |
  | ends with `glFinish` | 16.8 / 71 / 222, and 32 / 112 / 453 |
  | asks a fence every 0.2 ms | 0.20 / 0.38 / 1.94, and 0.22 / 0.38 / 1.65 |

  So ANGLE keeps the share group's lock while `glFinish` waits, and `src/egl.rs` gives the app a
  `glFinish` of its own that asks a fence. `app/` knows nothing of it. The map loses some 10 % of its pace.
- Shared pictures were right in 150 of 150 read back.
- **Our changes in ANGLE** (one patch, in `angle/build.sh`). ANGLE kept one number for how far all contexts together had come, though each
  context sends its work off by itself; now each piece of work speaks for itself. Two faults came of it:
  - *No picture*: to read a picture back (`glReadPixels`) it waited for every context's work, also what the map's or the sky's thread had
    begun and could not send off, for the reader held the lock: all three stood for good. 5 of 169 with 0.1.0, 0 of 612 mended
    (run 51458683055, 2026-12-23). A `glFinish` before it did not help. Only `--shot` reads back.
  - *A tile lost*: the map scales its small tiles by drawing, then asks for their smaller pictures (`generateMipmap`). When the text's thread
    had sent off later work in between, ANGLE took the drawing for sent too, and made the smaller pictures of an empty tile. It meets the last tile
    scaled, `wall-west.png`: no west walls until the tiles are loaded again. Players of 0.1.0 can meet it. 11 of 136 pictures of `play` with
    0.1.0, 0 of 135 mended (run 51578247884, 2026-12-24). `tools/angle` forces that order
    (`angle-trial lost`; `native-macos.yml`): 20 of 20 lost with 0.1.0's ANGLE, 0 of 20 with ours (run 51596999251).
  A new revision of ANGLE: the patch must still apply, or Google have mended it.
- **On a real Mac** (M2, macOS 27.2.1, scale 2, 60 Hz; `tools/angle/2026-12-23-m2.txt`), the same figures: the map at
  rest 0.40 / 0.48 / 0.61; `glFinish` 67 / 282 / 1006 and 75 / 299 / 907; the fence 0.03 / 0.03 / 0.09. The map loses 2 %.
- The window has three pictures' places. Pictures 8 ms apart or more never wait for the screen (0.26 / 0.35 / 0.43); at one each
  3 ms, the app's least, some do on the real screen (0.31 / 7.6 / 9.6; GitHub's showed nothing): the third or later within one
  of the screen's. To ask for the next place ahead moves that wait to after the swap (0.20 / 0.28 / 0.37; the asking itself is not
  in the figure). Not done in `next_buffer`: a place asked for ahead keeps its old size through a resize, so the first picture after it
  would be wrong, and three pictures in 16 ms are rare in play. If text is felt to stick in a flood, begin here.
- Text and map share one queue to the card: with a busy map a picture is done 5 ms after its start, not 2.

## The keychain

An entry is for the program that made it, and with a plain local signature each version is another program:
the next one's read waits for the player's password. `package/build.sh` signs with a requirement that is the app's name
alone, and then the next version reads without a question (`tools/keychain.sh`, 2026-12-23). Any program that
gives itself that name could too; on Linux any of the player's programs can.
