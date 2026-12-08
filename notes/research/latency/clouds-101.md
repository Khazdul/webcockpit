# Stage 101, goal 1: the cloud flicker in Firefox (trial, 2026-12-08)

Result: **not reproduced**. In every condition tried, Firefox's cloud frames are as steady as Chromium's, on the
page's own canvas and on the glass. No fix was made (evidence before a fix).

## Tools (trial/101-clouds)

- Trial hook (src, this branch only): the worker answers a `wc-tap` BroadcastChannel (`weather.worker.ts`) with
  each frame's facts (loop and content rate, path, deck phase `bPh`, key count) and, in mode `post`/`pre`, the mean
  luma of regions of its own back canvas after/before `present`; `__wcForcePath` forces the path ('page' | 'ph').
- `cloud-tap-101.mjs`: Playwright Firefox / Firefox `frame_rate` 0 / Chromium, `?replay` (or `WC_QUERY`), weather on,
  `__weather.jump` day or night with `WC_SKY` (default `~`); the page tap wraps `drawImage` on the page's back canvas.
- `cloud-glass-101.mjs`: the system Firefox (fresh profile, Marionette) and Chromium on workspace 8, one
  `glass-cap serve --sky` process with one fixed box, frames kept (`glass-cap.c`: `--sky` now writes frames too);
  `WC_PHASES` forces the path in turn. `cloud-game-glass-101.sh`: the same with `commit-bench.mjs` (a loopback MUME,
  GMCP, `WC_WEATHER=clouds`). Reduction: `cloud-glass-luma-101.mjs`, `cloud-aba-101.mjs`, `cloud-spike-101.mjs`;
  pictures `cloud-png-101.py`. Raw data: `~/.cache/webcockpit-latency/s101/goal1/` (t* headless, g1–g6 glass).

## Numbers (mains, `balanced`, unlocked; box mean luma, 0–255)

| run | where | frames/s | \|dL\| p95 | \|dL\| max |
|---|---|---|---|---|
| Firefox day `~` | page canvas, headless | 15.0 | 0.08 | 0.57 |
| Chromium day `~` | worker canvas, headless | 19.3 | 0.08 | 0.56 |
| Firefox day / fr0 day | glass, 860×330 box | 15.3 / 15.3 | 0.03 / 0.04 | 0.16 / 0.17 |
| Chromium day | glass | 19.7 | 0.01 | 0.02 |
| Firefox night / fr0 night | glass | 22.6 / 15.4 | 0.05 / 0.05 | 0.06 / 0.06 |
| Chromium night | glass | 27.8 | 0.00 | 0.01 |
| Firefox / fr0, game bench (GMCP, text, map) | glass | 24.7 / 17.2 | 0.02 / 0.03 | 0.21 / 0.23 |

- Per pixel (glass, logical px): about 14 of 284 000 pixels move by 2 levels or more per picture by day, none by 6;
  no reversals (up then down); no picture ever comes back after another (A B A: 0 in every run).
- Forcing Firefox between the page path and the placeholders every 3 s: the box's mean differs by ≤ 0.13
  (72.18 / 72.05 / 72.10 / 72.15); Chromium forced the same way 75.87–75.89.
- Rain `'` and heavy rain `"` (placeholders in both engines): content as steady (\|dL\| p95 0.26–0.30 with the rain).
- The largest steps, in both engines' content: the cached sky gradient (`skyCache`) redrawn when its colours have
  moved enough, a step of about one 8-bit level over the sky (cloud colours with it), every few seconds, and back.
- Constant, not a blink: the system Firefox's picture is about 7 % darker than Chromium's on the glass (day 56.6
  against 61.1, night 12.9 against 13.6; content identical), likely colour handling on this HDR-configured output.
- Firefox holds its 15 Hz pictures 3, 4 or 5 refreshes (day: 29 / 103 / 17), Chromium its 20 Hz ones 3: cadence, not
  brightness.

Pictures: `docs/stages/img/101-clouds-glass-strip.png`, `101-clouds-glass-luma.png` (trial branch).

## Round 2 (closer to the owner's conditions, 19:03–19:25)

All on the Vite dev server (as the owner's 5173: unbundled module worker; round 1 was on dev too), the system
browsers full size on workspace 8 (1728 × 1057 CSS px at scale 2), the 860 × 330 box unless noted.

- **His Firefox profile, copied** (`uo36skcd.default-release`, Firefox not running; the original untouched). The
  origin `http://localhost:5173` moved to `:5601` (directory, `.metadata-v2`, the `database` tables of its
  IndexedDB and localStorage; same-length strings); session restore off; his `layout.frame_rate` 0 (`own`) and the
  default put back in `user.js` (`own-default`). His settings came across: Hack 15, black background, the
  Character, Group, Comm and Map panes docked right, none glass, no borders; weather on with every category,
  balloons on. **His page zoom is 120 %: devicePixelRatio 2.4** (round 1: 2), CSS viewport 1440 × 810.
- **Changing weather** (`g7`, 32 s, text replaying, `set` not pinned): `~` → `'` → `"` → a storm strike → `~` →
  clear → `~`. Largest step of an 8 × 4 cell between pictures, per second: Firefox (both modes) 0.2–2.4 outside the
  strike except one step each of 3.7 and 3.3 in the 2–3 s after it, Chromium 0.1–1.7; the strike (12 s) 27–69 in Firefox, 35–40 in Chromium. Day and night.
- **The weather demo** (`g8`, 190 s, box 430 × 165 at 1000,100): steps above 3 only in the thunderstorm
  (96–103 s) and the body effects (163–170 s), in all three browsers; elsewhere Firefox ≤ 4.8 (one second each at
  5 s and 125 s), Chromium ≤ 3.8.
- **Text and focus** (`g9`, 20 s, the replay at speed 2, the window's focus flipped every 2 s): Firefox at 12–13
  pictures a second unfocused, steps ≤ 2.1 except one second (11 s) with 5.9–7.4 that Chromium has too (4.8–5.7);
  glass \|dL\| p95 0.03–0.05 against Chromium's 0.00–0.01.
- Hyprland idle 0.1–1.4 % before and after the blocks; cured at 19:25 (0.2 % after).

Still **not reproduced**: no Firefox-only step above 3 levels in the cloud box, nothing that blinks.

## Round 3: resting and sleeping (20:38–20:54)

Stage 100's test guide had the owner `rest` in Firefox to look at the vignette. Builds: main (as trial/101-clouds,
main plus the trial hooks) and `feat/101-no-vignette` (ac14b04a, a detached worktree of ours) as the "after"; dev
server; his profile copy (settings, dpr 2.4), `frame_rate` 0 and default; Chromium (default settings). Per run 60 s,
box 430 × 165 at 1000,100 (the top edge, where the vignette darkens), clouds `~`, day and night, `set` as the game
does: stand 0–3 s, sit down at 3, resting settled 10–24, the clouds clear at 24 and come back at 32 (a cover
transition while resting), lie down at 42, stand up at 54. Reduced with `cloud-steps-101.mjs` and
`cloud-period-101.mjs` (segment amplitudes at 5.5 s, 3, 12, 15 Hz; strongest 0.1–20 Hz).

- Cell steps above 3 levels: main Firefox default night 5 (one second, while sitting down, 5.4), all other main
  runs 0; after: Chromium night 1 (3.4), the rest 0. Largest otherwise 0.5–1.9 in every browser.
- Settled resting (10–24 s, by day): cell steps Firefox 0.46 (its 3 Hz steps, ADR 0201), Chromium 0.13; no 3 Hz
  component (≤ 0.009 levels) in either; breathing (5.5 s) 0.21–0.24 against Chromium's 0.20.
- Sleeping (42–54 s, by day): breathing 0.98–0.99 Firefox, 0.78 Chromium (Firefox's picture is brighter here: the
  same relative depth); 3 / 12 / 15 Hz ≤ 0.05.
- The curves of the box's mean have the same shape in both engines (`docs/stages/img/101-clouds-rest-luma.png`);
  on the after build the resting and sleeping dips and the breathing are gone in both.

Still **not reproduced**: nothing Firefox-only while resting or sleeping either.

## Round 4: the canvas backend, the untapped page path, a sun turn (r30 F1, F2, F3; 22:26–22:48)

Mains (`Full`), `balanced`, `LockedHint=no`, Hyprland idle 0.0–0.3 % before and after every block, the cure after
each glass block. System Firefox 161.0.1 (Wayland, WebRender on OpenGL, Mesa Iris Xe ADL GT2), system Chromium 158.

**(c) The cross-fade, headed** (`cloud-xfade-101.mjs`, page `xfade-101/`, reduction `cloud-xfade-reduce-101.mjs`;
raw `s101/goal1/r4/xfade/`). `drawDeck`'s sequence (`copy` at 1 − k of dP, `lighter` at k of dN, into a dC that
keeps the frame before; 12 steps a key, swap, `putImageData` into the new dN) on a worker `OffscreenCanvas` (as the
weather), a main-thread `OffscreenCanvas` and a page `<canvas>`, at 360 × 73 (the owner's deck) and 1440 × 292;
nine regions (dP = dN semi-transparent, opaque, faint, noise; different; to and from transparent); read back after
every step, or once per fresh set of canvases (no earlier read-back); dC also filled with opaque magenta before
each step ("dirty"); `copy` against `clearRect` + `source-over` (r30 F8's fix).

| arm | about:support / chrome://gpu | largest error against the spec (A / colour, levels) |
|---|---|---|
| Firefox fresh profile, default | ACCELERATED_CANVAS2D available, Azure canvas skia | 1.67 / 2.33 |
| … `gfx.canvas.accelerated` + `force-enabled` true | force_enabled | 1.67 / 2.33 |
| … `gfx.canvas.accelerated` false | disabled | 1.67 / 2.33 |
| … `gfx.canvas.remote` false (the pref does not exist in 161) | available | 1.67 / 2.33 |
| owner's profile copy, default / acc on / acc off (`frame_rate` 0) | as above | 1.67 / 2.33 |
| Chromium, GPU | 2d_canvas enabled | 1.00 / 1.37 |
| Chromium `--disable-gpu` | 2d_canvas disabled_software | 1.67 / 2.33 |

- **The hypothesis is wrong for the deck.** Firefox's `OffscreenCanvas`, in the worker and on the main thread, gives
  **bit-identical** bytes with accelerated canvas default, forced on or off (0 differing values), and within
  0.66 of Chromium's software backend. Only the page's `<canvas>` changes with acceleration (≤ 2.45 levels). The
  deck's three canvases are worker `OffscreenCanvas`es: in Firefox they are drawn by Skia on the CPU in every arm.
- `copy` with alpha replaces the destination in every arm: the magenta under it never shows (dirty = clean), the
  regions with dP = dN stay at one value ±1 level across k and across the swap, read-back every step or once.
- The only periodic trace: the noise region's mean alpha is 0.6 levels lower at k = 0 (the swap) than in between
  (two rounded terms against one), in both engines; × `DECK_A` 0.62, under half a level. Not visible.

**(a) The glass, the page path left alone** (`WC_NOTAP=1`: no `drawImage` wrapper, no read-back, nothing sent to the
worker; the dev server of `main` 4d60f27c on 5612; his profile copy, origin moved to 5612; clouds `~` by day; 30 s).
His layout: the dock from CSS x 1137, the Comm pane 614–1072 × 490–805, the sky rows 0–292. The box over open sky
above the game text, left of the dock and right of the band's solid part: CSS 700–1117 × 21–263 = logical
`840,110,500,290`.

| run | path | pictures/s | \|dL\| p95 / max | box mean at 1.2 s / 0.7 s | largest cell (25 × 15) at 1.2 s |
|---|---|---|---|---|---|
| Firefox default | page | 15.3 | 0.04 / 0.33 | 0.002 / 0.006 | 0.20 |
| Firefox `frame_rate` 0 | page, then placeholders | 24.7 | 0.04 / 0.33 | 0.006 / 0.005 | 0.21 |
| Chromium (fresh profile) | placeholders | 19.7 | 0.01 / 0.04 | 0.003 / 0.005 | 0.23 |

No 1.2 s or 0.7 s component, in the mean or in any cell (`cloud-cells-101.mjs`); the strongest cell is the same
cell in all three, the clouds' drift (broadband, peak 0.3 Hz).

**(d) A sun turn with clouds** (`WC_SEQ` jump to `nightAt` / `dayAt` = now + 75 s, so the turn starts 15 s into a
45 s recording; the same box). Firefox goes to the placeholders for the turn (30 Hz), as designed.
- Sunset, by day: Firefox (both modes) \|dL\| p95 0.12, max 0.77, cell step 1.0–1.1; Chromium 0.07 / 0.28 / 0.61.
  Sunrise, by night: Firefox 0.08 / 0.77 / 1.0; Chromium 0.04 / 0.11 / 0.38. At 1.2 s ≤ 0.033 in both.
- At the turn's first frames, in every Firefox run: the box darkens 0.22–0.30 for two pictures (65 ms), then rises
  0.77 and stays; Chromium (blurred) shows no step. Per pixel this is **one 8-bit level** over the whole sky
  (p50 0.9–1.0, p99 ≤ 1.6, max 2.9; no pixel up or down by 2 levels or more in more than 0.2 %): the quarter-resolution
  turn cache replacing the full one (`SKY_TURN_SCALE`), sharp in Firefox's flat sky. Later in the turn, steps of
  0.3–0.5 every few seconds, the same one-level cache redraws. Not a blink anyone sees "clearly".

Still **not reproduced**. The cause r30 F2 proposed is ruled out by the backend itself (the deck's canvases are never
accelerated in Firefox 161 here), so r30 F8's `clearRect` change removes nothing and was not built. Left open:
r30 F3's game cadence (`moonU` / `sunU` every game minute, room moves), a real MUME session. Next, as r30 says: the
owner's exact state (time of day in the game, a sunrise or sunset on or not, where on the screen, whether Chromium was
seen in the same state) or a short phone video.

## Not covered

A real MUME session (a live connection, his character's real GMCP), the owner's window and Firefox session, and
the moment the owner saw it. Next: the owner's exact steps (state, layout, where on the screen), or a short phone
video of the flicker, then the same tools on that state.
