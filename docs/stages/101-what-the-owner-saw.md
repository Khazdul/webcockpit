# Stage 101: what the owner saw

Status: Done (2026-12-09), tested by the owner. Follows stage 100
(`100-the-last-latency-pass.md`), whose Feedback section is this stage's
brief. Stage 97's decision rules (M38 onwards), stage 99–100's method and
bench, and reviews r13–r27 apply.

## Why (the owner, 2026-12-08)

Testing stage 100 the owner saw three things to change and decided the
open proposals:

- The resting and sleeping vignette makes the weather fade a little at the
  screen's edges. Unnecessary: remove it. Stun, blood and the heartbeat
  wash near death stay.
- In Firefox, with and without instant paint, clouds in the cockpit's sky
  flicker clearly: their brightness blinks (it is not the drift that
  jerks). Chromium looks fine.
- The six endless animations outside play (stage 100 proposal 5): step
  them.
- The small leftovers (proposal 6): as recommended.

## Goal, in order

1. **The cloud flicker in Firefox** (both modes; Chromium fine). Reproduce
   it in the cockpit with the weather on and clouds (`~`, `'`, `"`; day
   and night), find the cause and fix it. A bug, not a taste question: the
   fix is whatever makes Firefox look as Chromium does. Where to look
   first: the difference between the engines is the path (ADR 0194/0195:
   in Gecko, `Env.cpu`, content up to `PAGE_MAX_FPS` goes on the page path,
   its frames copied; Chromium keeps the placeholders), so suspect the page
   path: a frame shown before it is fully drawn, alternate buffers with
   different content, a layer missing from some frames, alpha
   premultiplied twice, or the 3 Hz / 12 Hz rate switch (FPS_STILL ↔
   FPS_SLOW) changing what is drawn. Evidence before a fix: frame-by-frame
   brightness of the cloud region from the page's own frames (no screen
   recorder with moving regions; if a recorder is needed, one fixed box,
   Hyprland's idle checked before and after, stage 99's cure after),
   Firefox against Chromium, both Firefox modes. The fix measured by
   stage 97's rules (no browser's text 1 ms or more worse; watts) and
   pictures in this file.
2. **Remove the resting and sleeping vignette.** The body module's
   resting and sleeping part goes (`src/weather/worker/body.ts`: the
   `S.rest` / `S.sleep` vignette and its breathing; the director's
   `resting` / `sleeping` mix keys, `src/weather/director.ts`, if nothing
   else reads them; ADR 0201's 3 Hz rate and `realStep` if nothing else
   needs them, and the demo script's sleeping step). Stun, flash, blood and
   the heartbeat wash (`down`, `dying`) stay exactly as they are (tests
   prove it). A new ADR supersedes ADR 0201's vignette (the engine's
   `realStep` stays or goes on its own merits: the day sky keeps its
   present tempo, the owner's word). Measure: a resting and a sleeping
   character in default Firefox and Chromium should now match `stand`
   (M56b: 18.2 resting, 11.8 standing); one short series on two builds.
   The report's resting-character bullet and anything else that names the
   vignette rewritten.
3. **Step the six endless animations** (`notes/research/latency/movers-100.md`):
   the import bar (`chrome/frames/import.css`), the account "working" pulse
   (`chrome/start.css` `wc-so-mark.is-pulse`), the key-capture dot
   (`editor/profile.css`), the replay poster's ring (`replay/poster.css`,
   an SVG `fill`), the Spotlights reel's rAF loop
   (`chrome/frames/spotlights-viewer.tsx`) and `#perf`
   (`app/perf-overlay.ts`). In every browser, as the pulse and the bars
   (ADR 0198): CSS and Web Animations handed to the quiet page's 20 Hz
   steps (`quietStep`, `QuietPage.take`), the rAF loops capped at 20 Hz.
   Steps of 20 Hz are within the approved look. Check each one by eye
   (pictures) and by watts under `frame_rate` 0 (one short series:
   before and after, each shown alone). An ADR.
4. **Leftovers** (stage 100 proposal 6, r22 F13 and F16):
   `__wcQuiet.tests()` / `mode()` and the constant `data-wc-quiet-clock`
   dropped (and the bench scripts that read them adjusted); the
   balloons' power sentence in the report set against its own series'
   baseline (about 12–14 W more than with none, not "18–20 against 4.7").
5. **Report and About** regenerated where goals 1–4 change them, reviewed
   independently; screenshots here.

## Decided by the owner, not to be reopened

- Stage 100's: the Statistics slide steps in Blink stay (ADR 0200); the
  Statistics list's scrollbar is not hidden; fog keeps 12 Hz; the day
  sky's tempo at 3 Hz is not changed (nothing looks wrong).
- The resting and sleeping vignette goes; stun, blood and the heartbeat
  wash stay.
- The six endless animations are stepped.
- Everything stages 99 and 100 list under "Decided by the owner": text
  first, animations are ornaments; steps of 20 Hz or more are within the
  approved look; balloons keep the 60 Hz timer (ADR 0196); stepping in
  every browser stays (ADR 0198). No release, push or publishing.

## Method

As stage 100. A prediction file before the first run of each series;
ABBA by arm; r9's verdict rule; watts at rest and client CPU in every run;
an independent method review before each build and before anything goes
into the report; final series on two builds that differ only by the
change (`git diff -- src`, patch-id). One thing at a time on the machine
while it measures (`MEASURING` lock under `~/.cache/webcockpit-latency/s101/`;
agents check it before any build, test or browser, and light reading only
beside a series: stage 100 r26 F4). Never port 5173. Profile restored to
`balanced`. Every block notes `BAT*/status`, `LockedHint`, the profile and
Hyprland's idle CPU. Never touch `/home/ole/MUME`. Stage 100's tools are
on `main`; its trial and bench tips are the `archive/*-100*` tags.

## Tasks

- [x] Session plan written in the trial log
- [~] Goal 1: the cloud flicker: four rounds, measured frame by frame (page and glass), reviewed (r30); not reproduced, nothing built
- [x] Goal 2: the resting and sleeping vignette removed (ADR, tests that stun, blood and the heartbeat stay), short series, merged
- [x] Goal 3: the six endless animations stepped (ADR, pictures, watts under `frame_rate` 0), merged
- [x] Goal 4: `__wcQuiet` leftovers dropped (merged 5fa92b92); the balloons' power sentence
- [x] Goal 5: report and About regenerated, reviewed (r34), screenshots
- [x] The owner's addition: the start page's needless painting (the sheen, M62, ADR 0204; the sky clock, M63, ADR 0199 addendum), merged
- [x] Full e2e at 5 workers alone, failures rerun alone, screenshots restored
- [x] Test guide, session log, stage 101 branches cleaned up (reviewed first, tools to `main`, unmerged tips tagged)

## Trial log

### Session plan, 2026-12-08 (unattended)

Machine at start: mains (`Full`), profile `balanced`, `LockedHint=no`, no
Firefox or Chromium running, `/tmp` 53 %, the owner's 5173 untouched.
Stage 99's kept branches and worktrees stay as they are. A first probe
(headless, nothing measuring): the deck's cross-fade (`copy` at `1 − k`,
then `lighter` at `k`) gives the same 8-bit values in Gecko and Blink, on
a page canvas and an `OffscreenCanvas`; not the cause by itself.

1. **Preparation, in parallel, nothing measuring** (worktrees from `main`
   by name, own ports, `node_modules` linked and never added; every agent
   checks `~/.cache/webcockpit-latency/s101/MEASURING` before a build, a
   test or a browser):
   (a) goal 1 on `trial/101-clouds`: a bench state with clouds (`~`, `'`,
   `"`, day and night), a frame tap that records the cloud region's mean
   brightness of every frame the page shows (page path: the page canvas
   after each draw; placeholders: the worker's canvas after `present`),
   Firefox (both modes) against Chromium; the cause from the numbers, then
   the fix on `feat/101-clouds` with a unit test that fails on `main`;
   (b) goal 2 on `feat/101-no-vignette`: the resting and sleeping vignette
   out, stun / flash / blood / `down` / `dying` byte-identical (tests that
   draw them on `main` and on the branch and compare), ADR 0202
   superseding ADR 0201's vignette;
   (c) goal 3 on `feat/101-step-endless`: the six endless animations on
   the quiet page's 20 Hz steps (rAF loops capped at 20 Hz), ADR 0203,
   pictures;
   (d) goal 4 on `feat/101-leftovers`: `__wcQuiet.tests()` / `mode()` and
   `data-wc-quiet-clock` out, the bench scripts adjusted.
2. **Code review** of each branch (independent), then the **series, one at
   a time** under the lock, each with a prediction file in `s101/` first
   and a method review before the merge: M59 the cloud fix (two builds;
   default Firefox, `frame_rate` 0, Chromium; cloudy and night; text and
   watts by stage 97's rules, plus the brightness tap on both builds);
   M60 the vignette gone (two builds; rest, sleep, stand; default Firefox
   and Chromium; short); M61 the six animations (two builds; each shown
   alone under `frame_rate` 0, watts and CPU; one Chromium check).
   ABBA by build, r9's verdict rule, `BAT*/status`, `LockedHint`, profile
   and Hyprland's idle CPU before and after every block; no screen
   recorder (if one is needed: one fixed box, idle checked, stage 99's
   cure after).
3. **Merge** what passes, in order goal 1, 2, 3, 4 (each rebased on
   `main`, its `src` patch-id equal to the measured build's).
4. **Report and About** regenerated where the goals change them (the
   resting-character bullet, the cloud flicker, the six animations, the
   balloons' power sentence against its own series' baseline), reviewed
   independently, screenshots here.
5. Full e2e at 5 workers alone (own port), failures rerun alone,
   screenshots restored; test guide; session log; stage 101 branches
   cleaned up (reviewed first, tools to `main`, unmerged tips tagged
   `archive/*-101*`).


### Code review r28, 2026-12-08 18:40

`review/r28-code-101.md` over `feat/101-no-vignette`, `feat/101-step-endless`
and `feat/101-leftovers`: no blockers. Fixed on the branches: F1 (the
Spotlights reel's `kick()` on every player tick defeated the 20 Hz cap),
F2 (`data-wc-quiet-clock` still written and asserted on the step branch),
F3 (the Body category's help still named sleeping), F7 (`#perf`'s blind
window between the timer and the first frame), F11 (e2e probes for the
poster ring and the import bar). The rest are notes.

### M60, 2026-12-08 19:26–20:24: the vignette gone, the final series (goal 2)

**Builds.** A `s101/dist-mv101` = `bench/101-vmain` 057c736d (main d100c99f +
stage 100's bench counters + the M60 tools); B `s101/dist-fv101` =
`bench/101-vfeat` c95d2052 (`feat/101-no-vignette` ac14b04a + the same
commits). `git diff A B -- src` has the change's patch-id (8bb6de6e).
Port 5520, `balanced`, mains, `LockedHint=no`, Hyprland idle 0.0–0.2 %
before and after every block. ABBA by build, runs shuffled; default
Firefox rest 4 a side, sleep and stand 2; Chromium rest, sleep, stand 2.
80 sends + 60 s at rest. Prediction `s101/notes-m60.txt` (19:08) before
the first run. Every verify as its build: main Firefox rest 3 Hz on the
page path, sleep 12 Hz; Chromium 12 Hz on the placeholders; feat body
0 Hz and the loop idle at rest and sleep, as at `stand`.
**Contamination (r29 F2, F3):** the first run (`main-r1` Chromium sleep)
ran beside another agent's Firefox at 180 % of a core (a goal 1 recording
started against the lock): 9.6 ms and a 42.7 W sends phase; excluded. The
rest of `main-r1` ran on a busier machine (load 1.2–1.95), which shortens
main's text: it favours main, not the change.

| client, state | main | feat | feat − main | W at rest |
|---|---|---|---|---|
| default Firefox rest (4) | 14.4 (13.0–15.9) | **11.8** (11.6–12.1) | −2.5, level by r9 (main's spread 2.8) | 4.42 → 2.25 (−2.2), CPU −10 |
| default Firefox sleep (2) | 18.4 | **12.0** | **−6.5, different**; slow tenth −13 | 8.66 → 2.68 (**−6.0**), CPU −37 |
| default Firefox stand (2) | 12.1 | 12.1 | 0.0, level | −0.2 |
| Chromium rest (2) | 15.6 | **13.4** | **−2.2, different**; slow tenth −4.3 | 4.75 → 2.50 (−2.2), CPU −22 |
| Chromium sleep (1 clean / 2) | 16.4 | 13.6 | −2.8; slow tenth −3.1 | 4.70 → 2.79 (−1.9) |
| Chromium stand (2) | 13.7 | 13.4 | −0.3, level | −0.25 |

**Prediction against the result.** Held in sign everywhere and in size for
sleep, Chromium and the watts; feat's rest and sleep within 1 ms of its
stand (−0.2, −0.1; Chromium 0.0, +0.2), as predicted. Missed: Firefox rest
−2.5 against the predicted −4 to −6.5, because the prediction took M56b's
main (18.2, before ADR 0201) where M60's main already had ADR 0201's 3 Hz
(14.2 in M56b; 14.4 here): the right baseline gives −1.2 to −2.7 (r29 F4).

**By the rules.** No browser's median worse (worst +0.6, the excluded run's
cell; −2.8 clean), Chromium's slow tenth better, every watt figure lower
or level; stun, blood and the heartbeat byte-identical (goldens). Resting
and sleeping now read as standing in both browsers. Method review r29
(`review/r29-method-m60.md`): PASS with notes. **Merged** (7c27b484, the
`src` patch-id equal to the measured build's); ADR 0202 Accepted.
Lesson (r29 F3): the runners check Hyprland's idle, not other processes;
a later runner should stop on a foreign process over 20 % of a core.

### M61, 2026-12-08 21:26–22:25: the six endless animations, the final series (goal 3)

**Builds.** A `s101/dist-me101` = `bench/101-emain` (main d100c99f + the
harness `endless-101.mjs` and the M61 tools); B `s101/dist-fe101` =
`bench/101-efeat` (`feat/101-step-endless` 0712db07 + the same tools).
`git diff A B -- src` has the change's patch-id (85692023); the tools
moved on after the build without touching `src` (r31 F1). Port 5521,
`balanced`, mains, `LockedHint=no`, Hyprland idle 0.0–0.2 % before and
after every block; a foreign-load guard before each state (r29 F3; it
waited once, 60 s, for `snapperd` at 22 %). ABBA by build, states
shuffled; under `layout.frame_rate` 0 every state 40 s after 5 s settle,
two runs a side; default Firefox and Chromium one run a side. **The
browser is Playwright's Firefox 155** (the harness drives it through
Playwright; the system Firefox 161 cannot be), and the system Chromium
158. Each animation alone: on the start page's states the start sky
frozen and hidden, and its opacity nudged once after load on both builds
(a Gecko state after load that painted 20–50 W with nothing moving,
cleared by any restyle of a sky layer; see M62). Prediction
`s101/notes-m61.txt` (20:27) before the first run.

| state, `frame_rate` 0 (2) | main W, CPU | feat W, CPU | feat − main | verify main → feat |
|---|---|---|---|---|
| import bar | 54.9, 217 % | **6.1**, 28 % | −48.9, different | 255–264 moves/s running → 20/s paused |
| account mark | 46.9, 300 % | **9.6**, 47 % | −37.3, different | the same |
| key-capture dot | 43.2, 305 % | **3.7**, 20 % | −39.5, different | the same |
| Spotlights reel | 33.9, 171 % | **14.8**, 80 % | −19.1, different | rAF ≈ 96 000/s → 25/s |
| replay poster | 36.0, 131 % | **6.2**, 25 % | −29.8, different | 255–264 → 20/s paused |
| `#perf` | 29.2, 131 % | **3.3**, 6 % | −25.9, different | rAF ≈ 190 000/s → 20/s |
| cockpit (control) | 2.3 | 2.5 | +0.2, level | – |
| start, sky frozen | 6.4 (4.6–8.3) | 3.2 | baseline noise (r31 F3) | nothing endless on either |
| start, sky as is | 51.3 | 52.7 | +1.4, noise | rAF 115–121/s on both |

Default Firefox (Playwright 155) and Chromium: every loop 60 → 20 moves a
second; savings 0.5–1.7 W, the poster −6.0 / −2.8 W; default Firefox
`#perf` **+0.6 W** (CPU 4.9 → 9.1 %: its 100 ms sampling grid wakes the
refresh driver more than a vsync rAF); the rest within ±0.7 W.

**Prediction against the result.** Held in sign and in every verify;
missed in size (main's loops cost 2–4 times the predicted 10–25 W: Gecko
repaints a free loop ≈ 260 times a second under `frame_rate` 0, a rAF
loop ≈ 100 000 times); failed by its own letter in one cell, default
Firefox `#perf` (+0.6 W; a diagnostic, off by default).

**By the rules** (r31: PASS with notes). A change that saves watts and
costs the text nothing measurable: none of the six runs in play except on
demand (the key-capture dot in the Profile window, `#perf`), on ADR 0198's
mechanism; the look is the approved 20 Hz steps. Not claimed (r31): the
owner's Firefox 161 watts, the saving with the start sky running (that
sky costs ≈ 50 W under `frame_rate` 0 in Playwright's Firefox on both
builds: an open finding, M62), the stepped account mark as free.
**Merged** (cd717906: `src` = main + the measured change, differing only
by goal 4's overlap in `quiet-page.ts`, checked by a diff of the diffs,
r31 F11); ADR 0203 Accepted. Pictures: `img/101-step-*-{main,feat}.png`.

### Goal 1, 2026-12-08 17:30–22:48: the cloud flicker, four rounds, not reproduced

Write-up with every number: `notes/research/latency/clouds-101.md`; tools
`cloud-*-101.*` and `xfade-101/` (on `main`); the trial hooks in `src` (a
per-frame tap answered on a `BroadcastChannel`, a forced path) stay on
`trial/101-clouds`. Measure: the mean luma (0–255; 1 = one 8-bit level)
of a box over the clouds, frame to frame, from the page's own frames and
from the screen (glass-cap, one fixed box, Hyprland's idle checked before
and after, stage 99's cure after every recorded block: 0.0–1.4 %
throughout).

- **Round 1** (Playwright and system browsers, `vite` dev, full window,
  clouds `~` day and night, rain, the game bench with GMCP, text and
  map): Firefox's frame-to-frame change p95 0.02–0.08, max 0.16–0.57
  levels, Chromium 0.00–0.08 / 0.01–0.56; no picture ever returns after
  another; forcing Firefox between the page path and the placeholders
  every 3 s moves the box ≤ 0.13. The largest steps (≈ 1 level, every
  few seconds) are the sky cache's redraw, in both engines. Firefox's
  picture is a constant ≈ 7 % darker than Chromium's on the glass, with
  identical canvas content (colour handling); it holds its 15 Hz pictures
  3, 4 or 5 refreshes (cadence, not brightness).
- **Round 2** (the owner's Firefox profile copied, his WebCockpit
  settings moved to the bench's origin: Hack 15 on black, four panes
  docked right, every weather category, **page zoom 120 %: dpr 2.4**;
  changing weather `~` → `'` → `"` → a strike → clear, the weather demo,
  text and focus flipped every 2 s): steps > 3 levels only at the strike
  and the body effects, in all three browsers.
- **Round 3** (resting and sleeping, the condition stage 100's test guide
  asked him to look at, on main and on `feat/101-no-vignette`; sitting
  down, a cover change while resting, lying down, standing up): no step
  > 3 that Chromium lacks; the 3, 12 and 15 Hz components ≤ 0.05 levels
  in both engines; the breathing's 5.5 s at 0.2–1.0 levels in both (gone
  on the no-vignette build). Picture: `img/101-clouds-rest-luma.png`.
- **Review r30** (`review/r30-method-clouds.md`): the investigation not
  adequate yet: the tap read the page canvas back 15 times a second,
  which can move a Gecko canvas off its accelerated backend (F1); the
  first cross-fade probe was headless, the software backend only (F2);
  the strongest Gecko-only hypothesis in the code, the deck's `copy` at
  `globalAlpha` 1 − k (a blink every 1.2 s if a backend blended it), had
  not been tested where it could show.
- **Round 4** (r30's brief): `about:support` per arm (WebRender on
  OpenGL, Skia canvases; acceleration default "available", forced on,
  off). The exact `drawDeck` sequence headed on a worker
  `OffscreenCanvas`, a main-thread one and a page canvas: within
  1.7 levels of the spec in every Firefox arm (Chromium 1.4), and **the
  worker's OffscreenCanvas bit-identical whatever the acceleration**: the
  deck is always drawn by Skia on the CPU in Gecko, so the hypothesis is
  ruled out and r30's safe rewrite would remove no cause (not built).
  The glass with no tap, the owner's profile, a box over open sky left
  of his dock: p95 0.04 / max 0.33 in both Firefox modes, Chromium 0.01 /
  0.04; the 1.2 s component 0.002–0.006 in all three. A sun turn with
  clouds: Firefox darkens 0.2–0.3 for two pictures at the turn's start,
  then rises 0.8 (one 8-bit level over the whole sky: the turn's
  lower-resolution sky cache, seen sharp because Firefox's glass has no
  blur); Chromium shows no step. Too small to be "clearly blinks".

![Round 1: the cloud box on the glass, Firefox both modes and Chromium, day and night](img/101-clouds-glass-luma.png)
![Round 1: consecutive glass frames of the cloud box](img/101-clouds-glass-strip.png)

**Verdict.** Not reproduced in four rounds; no cause found in the code
(r30 F7: nothing alternates between two pictures; the one Gecko-only
operation that could depend on the frame before is ruled out). By stage
97's rules ("when unsure: don't build; explain why"): **nothing built**.
Not covered: a real MUME session (the game's own GMCP cadence, his
character, the hour he saw it). What would settle it: his exact state
(the game's time of day, whether a sunrise or sunset was on, the weather
symbol, where on the screen, whether Chromium was looked at in the same
state), or a short phone video; the tools are ready to run on that state.

### M62, 2026-12-08 22:48–23:22: what still painted on the start page (the owner's addition)

The owner, during the session: what still moves on the start page with
its sky frozen may be fixed in this stage too. **The cause:** the
wordmark's sheen, a 5 s light sweep (a Web Animation, `translateX`, on
`[data-wcw="sheen-band"]`; M61's unnamed `@DIV`), first 4 s after the
page shows, then every 25–50 s. Under `frame_rate` 0 a pass painted
1 300–28 000 times a second (47–62 W, 2.3–3 cores; between passes 2–4 W),
in the system Firefox 161 as in Playwright's (probe output, written out
afterwards: `s101/m62-probe/`). M61's "cleared by any restyle" did not
reproduce: the passes' timing explains its spread (corrects M61).
**The fix** (ADR 0204): each pass handed to the quiet page's 20 Hz steps
in every browser (the start page shows no game text); a pass paused
between steps is not started twice. Steps of about 5.6 % of the band's
width (9 % at the ease's peak, ≈ 20 px on a ~700 px mark): within the
approved 20 Hz look (r32 F4).

**Series.** Two production builds (`s101/dist-st101` main 6af553fc,
`s101/dist-ss101` = the fix 1fc69254; `src` patch-id d9532123), the
system Firefox 161 over Marionette with a fresh profile each run, 40 s
after 5 s settle, ABBA under `frame_rate` 0 (2 a side), default Firefox
and Chromium one a side; `balanced`, mains, unlocked, Hyprland idle
0.0–0.2 %, the load guard before every run. Prediction
`s101/notes-m62.txt` (23:04:54) before the first run (23:05:58).

| Firefox 161 / Chromium, start page | main W (CPU) | fix W (CPU) | fix − main |
|---|---|---|---|
| `frame_rate` 0, sky frozen (2) | 5.64 (20 %) | **2.84** (7 %) | **−2.80, different** |
| `frame_rate` 0, sky as is (2) | 53.27 (200 %) | 53.45 (205 %) | +0.19, level |
| default Firefox, frozen / as is (1) | 3.08 / 15.84 | 3.33 / 16.39 | +0.25 / +0.55, check |
| Chromium, frozen / as is (1) | 2.28 / 8.10 | 2.33 / 7.29 | +0.05 / −0.81, check |

**What it measures (r32 F9).** The window from ≈ 6.4 s always held the
last ≈ 2.9 s of the first pass and no second one: −2.80 W is that window.
Over a long stay the saving is **estimated** at about 4–12 W of the mean
under `frame_rate` 0 (≈ 50 W for 5 s every 25–50 s), not measured.
Prediction: the fix's floor and every other cell held; main's frozen page
(predicted 8–25 W) and the gain (−4 W or more) missed, for that reason.
A stray idle probe Firefox from earlier probing cannot be ruled out from
the record (r32 F8; the indirect evidence says no effect).
Review r32 (`review/r32-sheen-m62.md`): PASS with notes, applied.
**Merged** (be3a838a); ADR 0204 Accepted.

**Found on the way: the start sky's timer (ADR 0199) does not engage.**
Under `frame_rate` 0 the start sky still runs on `requestAnimationFrame`
(`data-sky-clock=raf`) at 100–210 frames a second, 53 W in the system
Firefox 161, against ADR 0199's measured 13–19 W: its test needs 16
frames within 8 ms, and the sky's own frames now come 5–10 ms apart.
Being fixed (below, M63).

### M63, 2026-12-08 23:39–23:53: the start sky's clock under `frame_rate` 0 (ADR 0199's addendum)

**Cause.** High-tier rain and snow repaint the front canvas on every
frame; under `frame_rate` 0 each frame then waits for that paint (gaps
7.5–10 ms), so the sky's own test (16 frames within 8 ms) never passed
and it stayed on frames. Not a regression: M48–M48c measured pinned clear
and fair skies only; the sky's code is unchanged since ADR 0199, and the
start clock's weather was snow all evening. A clear night on the same
build reached `timer` within a second (probe 23:29).
**Fix** (`feat/101-sky-clock`, not merged): the probe (`SKY_PROBE`) holds
the picture for 8 ms at 0.5 s, then twice as late each time (at most
60 s), while on frames; the test is unchanged. Unit tests (a Gecko-like
paint-bound frame model; 60/120/144/240 Hz never asap, one or two held
frames a hold) and the e2e snow cases fail on main and pass.
**Series** (two builds, `src` differing only by the probe, patch-id
96e63d49; prediction `s101/notes-m63.txt`; reduced `s101/m63-reduced.txt`):
Firefox 161 `frame_rate` 0 **53.7 → 18.1 W** (200 → 93 % CPU), `timer`
from the first verify, 61 steps a second on the high tier; default
Firefox and Chromium on frames on both (no false positive; −3.0 W is a
tier step to medium in that run, seen on main too in a 12-run check whose
figures were console output only, a copy saved afterwards in
`s101/m63-tier/`, not reduced; +0.2 W). Like for like on the high tier
the fix is about 19.1 W, +2.4 W over default Firefox. **A browser left
over** from the 23:29 probe cannot be ruled out from the record (no
`# running` line; `run-m63.sh` logs one now, r33 F7). Indirect evidence
that none was: the probe's harness closes its browser and waits for every
process of its profile, the Marionette port was free at each run (the
harness refuses a taken port), main read 52–55 W and the fix 17–19 W, and
Chromium was level. Reviewed r33 (PASS with notes); the test guide
should ask the owner to watch high-tier snow in the first seconds for a
hitch (r33 F4). Figures and the
fast-screen reasoning in ADR 0199's addendum. Screenshots
`s101/m63/m63-{A,B}-sys0.png`.
**Merged** (dd2b8448: `src` = main + the measured change, patch-id
96e63d49).

### M64, 2026-12-09 10:01–12:13: the demos (the owner's addition of 2026-12-09)

**Inventory** (`notes/research/latency/demos-101.md`, from the source):
the only user demos are `#weather demo` and its scenes (sunrise, sunset,
snow, birds, rain); the kit gallery, `?replayhtml` and `?weather` are dev
only. Every scene drives the same engine with the game's own inputs
(pins, events; `setSpeed` 3× only in the whole demo's turns, a tempo, not
a rate), on the same paths and rates; its balloons are ADR 0196's. One
thing breaks the rules: **the caption's progress bar**, a CSS transform
transition per step, back to back for the demo's whole length (39–181 s),
on the browser's clock. The fades (0.22 s out and in at each step change,
the box's 0.4 s) are one-shots, left as they are.
**Before the fix** (main + the bench, one run each, the scene's own
length; nocap = the caption hidden, the same weather and events;
`s101/demos-pre-reduced.txt`): Firefox 161 `frame_rate` 0 demo 52.9–57.2
W against nocap 9.0–14.5 W in every scene (rain 57.2/9.0, snow 52.9/14.5,
birds 57.1/11.6, sunrise 54.2/10.1, sunset 53.6/10.3, the whole demo
53.8/12.5; the same weather by GMCP: heavy rain 7.6, snow 11.6, clear
night 5.5); default Firefox +1.0–1.4 W, Chromium +0.8–1.7 W. The demo
drew the weather as designed; the warmth was the bar.
**Fix** (`feat/101-demos`, b214f279; ADR 0205): each step's bar a Web
Animation handed to the quiet page's 20 Hz steps (`quietStep`), cancelled
with the box. Unit test fails on main, passes; tsc, the unit suite and
`weather.spec` clean.
**Series** (two builds, `src` differing only by the fix, patch-id
62ab73be; ABBA, prediction `s101/notes-m64.txt`, reduced
`s101/m64-reduced.txt`): `frame_rate` 0 rain **54.7 → 13.5 W**, sunrise
54.0 → 15.2 W, the whole demo 52.5 → 18.6 W (CPU 243–261 % → 63–85 %);
default Firefox +0.1/+0.7 W and Chromium −0.9/−0.3 W (n = 1: no harm
seen). B stays 4.5–6.0 W over nocap (another series); the 20 Hz steps and
the fades' spins (estimated 1–2.3 W) are not separated. **Prediction**:
`frame_rate` 0 rain, the whole demo, CPU and verify hit; three misses
(sunrise "under 15 W": 15.03/15.33; default Firefox "0–3 W below": +0.1/
+0.7; Chromium rain "±0.5 W": −0.88). Reviewed r36 (PASS with notes; F2,
F4–F8, F10–F12 taken in). Not merged.

### Report and About, and the final checks, 2026-12-09 00:00–01:15

The report regenerated (`facts-101.json`; `--check --final` clean, 195
keys, 16 verdicts): the resting item rewritten (M60: resting and sleeping
read as standing), a new item "Six things that moved without end" (M61,
within r31's limits), the balloons' power sentence against its own
baseline (≈ 6 W without one, measured the same day: about 12–14 W more;
M35 against M37h, stage 96), the start page under instant paint (M62's
sheen, M63's sky clock, as r32 F9 and r33 F10 allow). Nothing on the
cloud flicker (nothing built). **About unchanged**: none of its claims
rests on stage 101's figures (the build checks About against the facts).
Review r34 (`review/r34-report-about.md`): PASS with notes; F1–F9 and F11
applied, F10 by a picture of the balloons' paragraph. Merged 19dbf66b.
Then on `main`, alone: `tsc` (app and worker) clean; unit 6970 passed;
full e2e at 5 workers (port 5541) 2421 passed, 6 failed, all six passed
rerun alone (`dock-grip`, `menu-sub-morph`, `start-sky-clock`,
`quiet-page`, `phone-round-53k` ×2: load, not regressions); screenshots
restored.

### Screenshots (goal 5)

The report's changed parts (Chromium, from the built page); About, the
report's top and the phone view are unchanged from stage 100
(`img/100-about.png`, `100-report-top.png`, `100-report-phone.png`):

![The report: text while things move and everything else that moves](img/101-report-moving.png)
![The report: instant paint and the start page](img/101-report-tips.png)
![The report: the balloons' power sentence](img/101-report-balloons.png)

The six animations, four frames 60 ms apart, before and after (goal 3):
`img/101-step-{import,account,keycap,reel,poster,perf}-{main,feat}.png`
(the poster's pair is identical: its glow changes less than one level in
180 ms).

### Cleanup, 2026-12-09 01:20

Reviewed first: every stage 101 worktree clean (only `test-results/`
and the `node_modules` link). Tools moved to `main` before: goal 1's
cloud tools and write-up (the trial hooks in `src` not), M60's and M61's
runners and reducers, the harness as M61 ran it; M62's and M63's came
with their merges. Unmerged tips kept as local tags (not pushed):
`archive/trial-101-clouds`, `archive/bench-101-vmain` (= `bench/101-vtools`),
`archive/bench-101-vfeat`, `archive/bench-101-emain` (= `bench/101-etools`),
`archive/bench-101-efeat`. Removed (worktree and branch): those, and the
merged `feat/101-no-vignette`, `-step-endless`, `-leftovers`,
`-start-still`, `-sky-clock`, `-report` and `trial/101-start`. Stage 99's
branches stay as stage 99 left them. Outside the repo:
`~/.cache/webcockpit-latency/s101/` (dists, series data; goal 1's round 1
frames `goal1/g4`, 2.9 GB, cited by its pictures).

## Test guide (owner)

What changed on `main` (nothing released, pushed or published). **Restart
the 5173 dev server first**: it keeps the version it was started with.

1. **Resting and sleeping** (ADR 0202; M60). The darkening at the
   screen's edges while you rest or sleep is gone; stun, blood and the
   heartbeat wash near death are exactly as before. Firefox as installed:
   text while sleeping 18.4 → 12.0 ms, 6 W less; resting 14.4 → 11.8
   (standing 12.1), 2 W less; Chromium resting 15.6 → 13.4. Look: `rest`
   and `sleep` outdoors in Firefox and Chromium: nothing fades; a fight's
   stun and blood still show.
2. **The six endless animations** (ADR 0203; M61) now move twenty steps
   a second in every browser: the import bar (Profiles → import), the
   account "working" mark (logging in or syncing), the key-capture dot
   (Profile → bind a key), the replay poster's ring (an HTML replay before
   play), the Spotlights reel (History) and `#perf`. With instant paint
   each used 29–55 W while shown; now 3–15 W. Look: do they still look
   right?
3. **The start page** (your addition; ADR 0204, ADR 0199's addendum;
   M62, M63). The light that sweeps across the MUME Cockpit name now
   moves in twenty steps a second (with instant paint it made Firefox draw
   about 50 W while it swept). And with instant paint, under rain or snow,
   the start sky now really goes on its 60 Hz clock: 53.7 → 18.1 W. Look,
   in Firefox with instant paint: one sweep of the name (smooth enough?),
   and a snowy start sky in its first seconds: any hitch (a held picture)?
4. **The clouds** (goal 1): **not reproduced** in four rounds (your
   Firefox profile and settings with its 120 % zoom, the dev server,
   changing weather, resting and sleeping, the canvas backends, a sun
   turn): Firefox's cloud pictures were as steady as Chromium's, on the
   page and on the screen. Nothing was changed. If you see it again,
   please note: the game's time of day, the weather, whether a sunrise or
   sunset was on, where on the screen, and whether Chromium was looked at
   in the same state; a short phone video settles it.
5. **The report** (`latency.html`): the resting item, "Six things that
   moved without end", the start page under instant paint and the
   balloons' sentence (screenshots above). About is unchanged.

Feedback wanted: points 1–3 by eye, point 4 if it happens again, and a
yes or no on each proposal.

## Proposals for the owner (not built)

1. **`#perf` in Firefox as installed** (M61, r31 F8): its new 20 Hz
   sampling costs 0.6 W more there than before (it saves 26 W with instant
   paint). A diagnostic, off by default. Recommended: leave it.
2. **The account "working" mark** (M61, r31 F6): stepped, it still costs
   about 6 W over the start page with instant paint, unexplained for a
   small dot. Recommended: look at it when the start page is next worked
   on. **Done** (the owner's addition, M65, ADR 0206).
3. **The start sky with instant paint** (M63): now about 2.4 W over Firefox
   as installed under snow, as ADR 0199 accepted for clear skies.
   Nothing to do unless you want the start sky slower.

## The owner's additions, 2026-12-09

Asked after reading the summary (the owner, 2026-12-09 morning):

- **The demos.** `#weather demo` made the laptop warm. Does the demo draw
  the weather with the improvements of stages 93–101 (the page path, the
  quiet page's steps, the timers under `frame_rate` 0), or do all the
  demos (`#weather demo` and its scenes, the balloons' demo, others) need
  a look? Look and fix what does not follow the rules.
- **The account "working" mark** (proposal 2): stepped, it still cost
  about 6 W over the start page under `frame_rate` 0 (M61, r31 F6). Find
  out why and fix it.
- Proposals 1 (`#perf` in default Firefox) and 3 (the start sky with
  instant paint): **not done**, the owner's word.
- **About's tone** (the owner's question on `#perf` and the
  recommendation; his view: the game feels very responsive without
  instant paint in Firefox and in Chromium; the difference depends on the
  connection and most players will not notice it). **Yes** to the
  proposed opening, the owner's word (2026-12-09):
  > MUME Cockpit answers quickly in both Firefox and Chromium: the
  > differences we measured are a few milliseconds, a fraction of one
  > screen picture, and small next to the time your connection to MUME
  > takes. Most players will not notice them. If you want every
  > millisecond, for instance in fast PK on a fast connection, use Firefox
  > with instant paint and set the computer's power mode to performance:
  > it is then on a par with tt++ and Mudlet.
  The Firefox and Chromium headings in the same calmer tone; the report
  kept consistent with it. Not "Firefox is a little faster than
  Chromium": the measurements do not carry that for Firefox as installed
  (faster on a still page, slower for a reply to a command and while
  things move). `#perf`'s `shown` ends at the page's paint, before
  Firefox's compositor waits for the screen, so it flatters Firefox as
  installed against Chromium (answered to the owner).
- The owner is away about 8 hours (from 2026-12-09 morning) and wants it
  all finished on his return: decisions are the session's.

### Session plan, 2026-12-09 (unattended)

The laptop was on battery when asked (the owner plugging it in): nothing
measures until `BAT*/status` is not `Discharging`. Same method and rules
as above (lock, ABBA, prediction before the first run, method review
before a merge, the load guard, never 5173).

1. **The demos** (`trial/101-demos`, then `feat/101-demos`): an inventory
   from the source of every demo (`src/weather/demo.ts`,
   `demo-script.ts`, `demo.css`, the balloons' demo, `src/chrome/kit/gallery`,
   `src/replay/dev.ts`, anything `#…demo`): what each draws, at what rate,
   on which path, what CSS or timers it adds, and whether it bypasses the
   stages' rules (the caption box's transitions; `setSpeed`; forced rates;
   loops not on the quiet page; the balloons' timer). Then watts per demo
   scene in system Firefox 161 (default and `frame_rate` 0) and Chromium,
   each scene against the same weather set by GMCP without the demo, so
   what the demo adds is told apart from what that weather costs anyway.
   A fix for whatever the demo adds beyond its weather; a final series on
   two builds (M64), review, merge.
2. **The account mark** (`feat/101-account-mark`): the real Log out /
   sync dialog, not M61's injected markup; what repaints on each 20 Hz step
   (paint flashing, the area, a backdrop filter or blur under it), a fix,
   a short series (M65), review, merge.
3. **About** rewritten to the owner's yes (`feat/101-about`), the report
   consistent, reviewed. Report and About where the facts change, full e2e, test guide, session
   log, cleanup.

### M65, 2026-12-09 09:50–15:50: the account mark in the real UI (the owner's addition; ADR 0206)

**The real UI** for the first time in a bench (`notes/research/latency/account-mark-101/`): a bench production
build whose `automated()` answers false, served with the e2e fake account API; each run logs in for real, opens the
Account page and presses Log out; the dialog's first phase (the mark pulsing) is held by a `navigator.locks.query`
that never answers; the baseline is the same dialog with the mark's `is-pulse` off. (The morning went to waiting for
the lock: the demos series held it 10:01–11:07.)

**The cause** (`s101/m65-diag/`). The step works: 20 restyles, display lists and composites a second (a Gecko profile
of the system Firefox 161). But each step is a whole Firefox frame (≈ 4.5 ms main thread + ≈ 6 ms WebRender), and
its cost does not depend on the mark: a 7 px canvas mark with no display list cost the same; `will-change`, `contain`
did nothing. What it depends on is the page: the backdrop filters on the screen are drawn again in every frame. Under
the Log out dialog the Account page keeps seven (its 584 × 684 window, six glass buttons): without them a step costs a
third less. The key-capture dot (+0.5 W in M61) moves over a page with none; M61's injected line lay on the start
menu's blurred window (its +6.4 W).

**The fix** (ADR 0206, `feat/101-account-mark` 5281c506): a frame under an overlay loses its backdrop filters
(`look-overlay.css`). Under the veil the change is at most 3/255 settled and 7/255 at the first frame of the veil's fade (Playwright's Chromium, review r37; its top-frame control differs by 168/255). Playwright's Firefox screenshots do not show the blur (control 2/255), so they prove nothing here. Test
`tests/e2e/overlay-blur.spec.ts` (Firefox, Chromium); tsc, unit suite (6975), `quiet-page.spec` pass.

**M65** (ABBA, 40 s after 5 s; prediction `s101/notes-m65.txt` 15:30 before the first run; `s101/m65-reduced.txt`):
Firefox 161 `frame_rate` 0, dialog 6.20 → **4.96 W** (CPU 31 → 21 %, −1.24, different), no mark 3.24 → 3.25
(level); as installed −1.94, Chromium −0.84 (n = 1). The mark's remaining cost +1.7 W under `frame_rate` 0 (the
fixed cost of a Firefox frame 20 times a second). Prediction held at `frame_rate` 0, missed in size elsewhere. Not
clean: the fake server kept every run's session (more devices listed run by run); a foreign Chromium (the owner's) ran through the series; B's 4.35/5.57 W runs had the same page CPU (21 %), so the spread is outside the page; two no-mark runs painted (20/s, 13/s), unexplained. The CPU figure (31 → 21 %) is the robust one. M65's main `frame_rate` 0 dialog runs had 13–14 backdrop filters under the veil, not 7 (the fake server's sessions). The −1.24 W is for that page; for one device the diagnostic's −1.6 W (`diag5`, Playwright's Firefox) is the closer figure, with no series behind it. Review r37: PASS with notes (F3, F7, F8 applied); ADR 0206 Accepted; merged 2af6c311.
Not changed: the owner row (on the menu's own blurred glass, +2.6 W while a sync runs) and the Account page's sync
section. **For the owner:** fewer steps for this mark (10 a second, or a still dot while syncing) is the only way
to the rest; a look decision.

### M66, 2026-12-09 18:05–18:22: the account mark still (proposal 4 built; ADR 0203's addendum)

**The owner's word** ("Bygg förslaget", 2026-12-09): the "working" mark (`.wc-so-mark.is-pulse`) is a still dot in
every browser (`feat/101-mark-still` 2d564b5d): `wc-so-breathe` gone from `start.css` and from `ENDLESS`. The dot is
the 7 px gold (`--lk-gold` #e9c47c, full opacity) reduced motion showed; synced stays the green `--lk-ok` #a9c98e at
0.85, offline the dim ring (`img/101-mark-still.png`). The class name `is-pulse` is kept. Tests: tsc, unit suite
(6978), e2e `quiet-page`, `start-menu`, `overlay-blur`, `account-page(s)`, `sync-flows` (123 passed, 1 skipped;
2 workers, port 5711); `quiet-page.spec` checks the mark has no animation and its two colours.

**M66** (`run-m66.sh`, a copy of `run-m65.sh` with sys0 only; bench builds A main c14982f0, B 2d564b5d, `git diff A B --
src` = the change; ports 5683/5684; system Firefox 161 `frame_rate` 0, ABBA, 2 a side, 40 s after 5 s; prediction
`s101/notes-m66.txt` before the first run; `s101/m66-reduced.txt`; mains, `balanced`, `LockedHint=no`, Hyprland idle
0.0–0.1 % around every block, the guard OK before every run; the owner's Chromium open, idle, throughout):

| `frame_rate` 0, Log out dialog | main W, CPU | feat W, CPU | feat − main | paints/s main / feat |
|---|---|---|---|---|
| dialog (the mark shown) | 4.57 (4.51–4.63), 20.8 % | **3.24** (3.12–3.36), 4.8 % | −1.33, different | 20, 20 / 0, 0 |
| dialog-nomark | 3.20 (3.20–3.20), 5.4 % | 3.11 (3.09–3.13), 5.0 % | −0.09, same | 20, 20 / 0, 0 |

The mark's own cost: main +1.37 W, feat **+0.13 W** (within noise): the dialog now equals the no-mark baseline
(≈ 3.2 W), as predicted (prediction held in every line: B − A −1.33 in −1.2 to −2.2; nomark level; B dialog within
0.4 W of B nomark; B paints 0/s, `quiet` stepping nothing). Main's no-mark runs painted 20/s (the quiet page kept one
paused animation after the class went, `others Animation:paused`; as M65's, unexplained; no measurable cost). The start
menu's owner row (+2.6 W in M65) was not measured; it is the same mark with the same rule, so its steps are gone too.

### The additions' outcome, 2026-12-09

- **About** in the owner's words (merged 1a333f5b; review r35, PASS
  with notes, F1–F3, F5, F6 applied): the opening verbatim; Firefox's row
  "a few milliseconds before Chromium on a still page; … up to half a
  screen picture after Chromium" for the reply to a command and while
  things move (built from the data and checked); Chromium "answers
  quickly as it is". The report's short answer, What you can do and the
  Chromium tip in the same tone; "nearly one screen picture" where the
  gap stays under one. Screenshots: `img/101-about.png`,
  `101-report-top.png`, `101-report-do.png`, `101-report-chromium.png`,
  `101-report-moving.png`. r35 F4, for the owner: the "differences are a
  few milliseconds" holds for typical times (the largest gap 15.6 ms of a
  16.7 ms picture); in the slowest tenth a gap reaches 24.8 ms.
- **The demos** (merged ff42dea1; ADR 0205; M64; r36): the weather in
  every demo already drew with stages 93–101's rules; the caption's
  progress bar did not (a CSS transition back to back for the whole demo,
  +38–48 W under `frame_rate` 0). Now on the 20 Hz steps: the whole demo
  52.5 → 18.6 W, rain 54.7 → 13.5, sunrise 54.0 → 15.2 (`frame_rate` 0);
  default Firefox and Chromium within a watt. Inventory
  `notes/research/latency/demos-101.md`.
- **The account mark** (merged 2af6c311; ADR 0206; M65; r37): the dot was
  never the cost; each 20 Hz step makes Firefox redraw every glass blur on
  screen, and the Account page under the Log out dialog kept its blurs
  behind the veil. A page under a dialog now loses its blur (at most
  3/255 different behind the veil, r37): 6.20 → 4.96 W under `frame_rate`
  0 (CPU 31 → 21 %), default Firefox −1.9 W, Chromium −0.8 W.

## Test guide, the additions (owner)

Restart 5173 first.

1. **About** → Response time: your opening; is the Firefox row's "up to
   half a screen picture after Chromium" fair to say? The report's top
   and "What you can do".
2. **`#weather demo`**: the caption's bar under the steps: still smooth
   enough? (With instant paint the laptop should stay cool now.)
3. **Log out** on the Account page (or any dialog over the start page's
   pages): the page behind the veil should look the same as before.

## Proposals, the additions (not built)

4. **Built** (the owner's word 2026-12-09, M66, ADR 0203's addendum: a still gold dot; the dialog 4.57 → 3.24 W
   under `frame_rate` 0, level with no mark). **The account mark's remainder** (M65): still about +1.7 W under
   instant paint, and about +2.6 W on the start menu's owner row while a
   sync runs (the mark sits on the menu's own glass). Only fewer steps
   remove it: 10 a second, or a still dot while syncing. A look decision:
   recommended, a still dot while syncing (a sync is short).

## Owner feedback, 2026-12-09

Played briefly in Chrome, Firefox and Firefox with instant paint after
all of the above was merged: "most of it looks okay". Proposal 4 built on
his word ("Bygg förslaget"). Proposals 1 and 3 not done (his word). The
cloud flicker: not seen again; taken as a one-off, closed (he will raise
it if it returns). No further full e2e run after the still mark (the
touched specs passed), his word. No release yet: a new session of review
and improvement comes first.

