# Method review, stage 96 (M31–M36, leads 2 and 3), 2026-12-06

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s96/` (m31n, m31c, m32, m33, m34,
m34p, m35, m36; 190 block runs, kitty included, and the four Firefox
profiles) with scripts of my own, not taken from the stage file or from
`r6/cells.mjs`. No browser, bench, build or dev server was started.

Scripts (`review/scripts/r7/`): `lib.mjs` (r6's rules W, S2/S3, T~
re-implemented), `runs.mjs` (per run: state line, INVALID, flags, path,
frames by rate, page frames, balloons, sends without a commit, watts),
`cells.mjs`, `lag.mjs` and `hist.mjs` (rule W's lag after the output's
write), `dotchrome.mjs` (Chromium's commits by whether they touch the
pane), `since.mjs` (lead 3), `prof.mjs` (the Gecko profiles).

Every cell of the M31–M36 tables reproduces to 0.1–0.5 ms and 0.1 W
(Firefox by rule W, Chromium by S3). The problems are in what some cells
are, and in what a few sentences take from them.

## Verdicts

1. **The runs: valid.** All 190 runs' state lines `locked=no`, `bat=Full`,
   `profile=balanced`, `platform=balanced`, start and end; no INVALID
   line; no send without a commit in any run; flags the same at start
   and end in every run. The load line: load 0.5–4.3 (the high ones in
   M32/M33 follow `frame_rate` 0 balloon runs at 2.5–3 cores, the
   previous run's load), busiest other process 1–8 % but once 23.7 %
   (`claude`, at the start of M32 r1 default Firefox `bal:25`; an agent
   was the busiest process in 22 of 197 state lines). Harmless to the
   cells, but "the load line clean" means "no process above 8 % but one".
   **The path, though, is not what the stage says** (F1).
2. **M31/M36, `frame_rate` 0 on the page path level with the weather off:
   holds** — as "level", not "sooner" (F3). The watt differences hold and
   are many times the spread. **The gain from the placeholders is
   overstated** (F2): `frame_rate` 0's placeholder rows are rule W, which
   M29a's strip check showed to read 4–5 ms late.
3. **Chromium on a cloudy day was never on the page path** (F1): every
   "page path, cloudy" Chromium figure (M31's row, lead 3's column) is
   the placeholders a second time.
4. **M32–M34, "the text's delay is any animation's": holds for default
   Firefox** (dumps and profiles agree: the refresh driver on vsync, the
   write held a tick, the picture one frame later). **For Chromium it is
   not shown** (F4): with a moving dot the commits after the write do not
   touch the output pane; the text is at 23–26 ms at the earliest and at
   44–62 by S3, not "10+ ms, the same way". **"The watts are the rig's"
   holds as an inference** (dot 8 W, hidden balloons 15 W, profile
   Paint 2/3 of a 6–6.5 ms tick at 60 a second), but M32's own verdict
   contradicts it and was not corrected (F5).
5. **M35, 51 W → 20 W with `bal-tick:16`: holds** (50.3–51.4 → 19.4–20.4,
   two runs each, interleaved). **"Text 9 ms" holds as a reading but is
   not a gain to report** (F6): it is the busy processor's (write at
   1.7–2.4 ms), and rule W there may take a frame early. The detection
   argument is plausible but not reproducible (no script, no data kept);
   the smoothness simulation cannot see what it is used to clear (F6).
6. **Lead 3: the median bump holds, the slow-tenth sentence does not**
   (F7), and its cloudy column is the placeholders (F1).
7. **M36, the copy: the watts hold** (−0.5 to −1.1 W in every pair);
   **the mechanism ("a fresh buffer a frame was half the cost") is not
   shown** (F8).

## Must fix before anything is called an improvement

### F1. The page path's share of a run, and Chromium's cloudy sky at 20 fps

The stage says "every `wx-pmax:15` run ended on the page path, every
`none` run on the placeholders" (M31) and "every `wx-pmax` run on the page
path" (M36). The verify line's `x95.path` is the path *at the end*; read
with `x95.byRate` and `x95.pageFrames` (`runs.mjs`):

| block, client, `wx-pmax:15` | `path` at end | page frames / frames | rates seen |
|---|---|---|---|
| m31n Firefox, `frame_rate` 0 (u, c) | page 6, ph 2 (both `frame_rate` 0 c) | 407–507 / 816–1085 | 12: 444–542, 30: 138–338, 60: 208–303 |
| m31n Chromium | page 3, ph 1 (r2 u) | 524–574 / 769–923 | 12: 559–618, 60: 208–303 |
| m36 Firefox, Chromium | page 11, ph 1 (r2 default `copy`) | 436–545 / 757–843 | as m31n |
| **m31c Chromium (u and c)** | **ph 4 of 4** | **1 / 1,017–1,123** | **20: 1,015–1,120** |
| m31c Firefox (u and c) | page 8 of 8 | 535–768 / 784–962 | 15: 546–782 |

- At night the page path covers the 12 fps part of each run (most of the
  drawn time); the seeded shooting stars (60 fps, 208–303 frames, 3.5–5
  s a run) put every run on the placeholders for a while. The end path is
  a snapshot; the runs that "ended on ph" are not broken. The sentences
  should say "page frames 37–68 % of the frames: the 12 fps part
  of the run".
- **Chromium draws the cloudy sky at 20 fps, not 15.** With `wx-pmax:15`
  it never took the page path (`pageFrames` 1 in all four runs). So
  M31's row "cloudy, Chromium, page path 14.6–15.1 / 18–19, 5.2 W" is the
  placeholders (`none` reads 15.5–15.6 / 20–21, 5.2–5.3 W: a second
  sample of one state, 1 ms apart), the verdict "Chromium is worse only
  at night … on a cloudy day (15 fps) level" has no data behind its
  second half, and lead 3's "page path, cloudy (15 fps, `m31c`)" column
  and "on a cloudy day (67 ms apart) they are not" compare the night's
  page path with the placeholders at 20 fps (50 ms apart). M29e's real
  sky log was headless Firefox only, so Chromium's cloudy rate was never
  seen before.
- What it changes: Chromium on a cloudy day is unmeasured on the page
  path. If the built rule's top rate is 15, Chromium stays on the
  placeholders on a cloudy day anyway (fine, but say so); if the top is
  raised to cover it, it needs its own runs.
- The series should check the path *share*, not the end path: the
  verify rule "a weather-on run on the page path" should read
  `pageFrames / frames` against the frames below the top rate.

### F2. `frame_rate` 0's placeholder baseline is rule W, which M29a showed reads late

`frame_rate` 0 with the placeholders: rule W 19.8–20.4 / 24–26 unprompted
(night, cloudy, M36), S3 9.7–10.2, the two differing in 66–74 of 79
replies; typed W 16.3–17.7, S3 9.9–10.5 (`cells.mjs`). M29a's strip run
(quiet day, unprompted) put the text at 15.9–16.5 with the canvases off
the pane: neither rule, about 4.5 ms under W. Night and cloudy (12–15
fps placeholders) and the typed scene were never strip-checked.

- Right reading of the rows: "16–21 against 12 off" unprompted (stage
  95's own correction, M29a), and for the typed scene **unknown between
  10 and 17.5**; by M29a's offset about 12–13.
- What it changes: "`frame_rate` 0: the weather costs nothing … from 20
  and 17" → "from 16–21 unprompted; typed not shown". The typed gain
  ("17 → 11–13", M31 verdict) may be 0–2 ms. The goal's "about 20 against
  12 with the weather off" → "16–21". No claim about the page path itself
  changes; the size of the gain does.
- One strip run each, `frame_rate` 0, night, `none`, u and c, settles it
  (check 1).

### F3. Rule W on the page path at 12–15 fps: right for default Firefox, a little early for `frame_rate` 0

On the page path every sky picture is a whole-window commit, so S3 = W
mostly by construction (they differ in 0–18 replies). What carries the
reading is the lag from the output's write to W's commit (`lag.mjs`):

| | fastest 5 % of the lag | replies with W < 5.5 ms after the write | worst case (a second whole-window commit ≤ 25 ms after an early one taken instead) |
|---|---|---|---|
| weather off, both Firefoxes | 4.8–6.0 | 2–6 a run | — |
| default Firefox, page path | 4.9–7.3 | 1–6 | median +0–0.4 |
| `frame_rate` 0, page path (night, cloudy, M36) | **4.3–5.3** | **7–18** | median +0.2 to +1.5, slow tenth up to +3.4 |

- Default Firefox: as with the weather off; the figures stand.
- `frame_rate` 0: early commits 2–3 times as common as with the weather
  off. Taken at the worst case the page path reads 11.5–12.1 / 15–17.4
  against the weather off's 12.0–12.3 / 13.6–15.2. So "level with the
  weather off" holds; "11 against 12" and the cloudy "10.1–10.9" must not
  be read as *sooner* than the weather off, and the slow tenth may be
  1–2 ms behind.

### F4. Chromium with a moving dot: the reading is open, and probably worse than written

With the dot, Chromium's damage tells the commits apart (`dotchrome.mjs`):
the dot's commits damage `2420,174,1036,1940` (right of the output pane,
whose right edge is at 2420), the page's own the content area. After the
output's write:

| Chromium, quiet day | first commit ≥ write + 3.8 (any damage) | S3 (first touching the pane) | pane-free commits before S3 (median) |
|---|---|---|---|
| no balloon, still dot | 13.7–13.8 / 20 | the same | 0 |
| `bal:10` (every variant) | 24–30 | 24–32 / 32–43 | 0 (balloons damage the pane) |
| moving dot (body, cockpit, sky) | 23.4–25.6 / 31–33 | **43.8–61.9 / 65–78** | 1–2 |

- T~ (the stage's "25.6, 24.7, 23.2") is the dot's own frame: it does not
  touch the pane. A frame that drew the text would. So T~ is not a
  reading at all, and S3 is the better candidate, not "somewhere in
  between". Unless Chromium under-reports damage, **a moving dot holds
  Chromium's text 30–48 ms, much more than balloons (11–18)**: the
  opposite of "Chromium the same way".
- This does not touch the built candidate (balloons are not a dot, and
  their Chromium figures by S3 stand: every balloon frame touches the
  pane). It touches the sentence "the text's delay with balloons is any
  animation's" for Chromium, and any later idea that a smaller or
  cheaper moving thing would help Chromium. A capture of the output
  pane (M23's grim band) with a moving dot settles it (check 5).

### F5. M32's verdict is contradicted by M34 and stands uncorrected

M32: "standing parts (`noparts`), no animation frames at all
(`bal-loop:100`) … change nothing … With nothing of ours on the main
thread per frame … What costs is the browser's own work for a moving
balloon: the compositor animation itself." But `bal-noparts` only stops
`skin.frame` (trial/96 `balloons.ts`: "no skin.frame"); the rig's twelve
`@keyframes` animations on SVG and HTML parts kept running, and M34's
profile names them as the cost. The data agree with M34, not with M32:
`noparts` and `noparts,bal-loop:100` still 10.7–12.7 W and 95–100 % CPU
in default Firefox; hidden balloons 14.8 W; a compositor-animated dot 7.9–8.0 W.

Profiles (`prof.mjs`, content main thread, about 36 s each):

| | CPU | under the refresh driver | under Paint | ticks (markers) | tick median |
|---|---|---|---|---|---|
| no balloon | 3.10 s | — | 41 % | 646 | 2.7 ms |
| a dot | 3.86 s | — | 37 % | 2,125 | **0.19 ms** |
| `bal:10` | 15.30 s | 86 % | 69 % | 2,078 | 6.4 ms |
| `bal:10`, hidden | 14.27 s | 85 % | 67 % | 2,046 | 6.1 ms |

The dot ticks at vsync with almost nothing to do (display lists 920
against 902 without it) and costs the parent's Renderer and
WRRenderBackend about 2.3 + 2.4 s more (that is its +2 W). The stage's
profile reading ("85 % the tick, about 7 ms, two thirds Paint") holds;
"about 7 ms" is 6.1–6.4 by median. "The rig's CSS animations are the
watts" is still an inference: no run stopped only the `@keyframes`
(check 6). M32's verdict should be rewritten to point at M34.

### F6. M35: what "text 9 ms" is, what the detection and the smoothness check show

- **The text.** `frame_rate` 0 with `bal-tick:16` reads 8.8–9.3 / 13–14,
  sooner than with no balloon at all (12.3–12.7 / 15–16). The write comes
  1.7–2.4 ms after the send (3.6–4.3 with no balloon): the processor at
  143–150 % CPU is in its fast state (stage 94's keep-awake effect).
  Rule W's lag after the write is 2–10 ms there, shorter than the idle
  weather-off's 6–10 (`hist.mjs`), so some picks may be a frame early.
  The figure is a fact of the run, not a gain: report the balloons'
  `frame_rate` 0 text as "in time (9–14)", and the gain as watts only.
  The same holds for M34's `frame_rate` 0 dot (W 8.7–9.2, S3 5.8–6.3,
  write 1.4–1.7 ms at 49–51 W).
- **The default Firefox side** (+1 ms, CPU 123–129 → 149–155 %) is
  correctly called a `frame_rate` 0 measure only.
- **The build differs from the measure.** M35 ran `bal-tick:16`
  (integer, 62.5 steps a second: against a 60 Hz screen a doubled step
  every 0.4 s, 4 % of frames). The drift-corrected 1000/60 (commit
  201ce017) was only run by `tick-steps-96.mjs`; its watts and text were
  never measured. M36's header names 201ce017 but `dist-t96e` was built
  at 17:18, before that commit (17:34): the series note prints the
  branch tip at run time, not the build's commit.
- **Detection** ("`rafprobe`": idle rAF spacing 0.00–0.4 ms with
  `frame_rate` 0, 16–17 otherwise): plausible, but the probe and its
  numbers are kept nowhere (no script under `notes/`, no dump), and it
  was run on Playwright's Firefox on an idle test page. Not shown: a page
  that is not idle (the sky's page path draws 3 ms frames at 12 fps;
  text flows), 120/144 Hz screens (8.3/6.9 ms, correctly "not 0"), a tab
  in the background or a window without focus at the moment of the
  probe, Chromium with vsync disabled (would be detected; harmless).
  A min-of-several or "most under 2 ms" rule is safer than a median of
  "a few" when a paint lands among them.
- **Smoothness** (`tick-steps-96.mjs`): a simulation of main-thread
  boxes, one run per configuration. Its floor is about 10 % of frames
  "bad" for every variant, including the flight as built; the 2 ms
  `setInterval` sampler is very likely clamped to 4 ms (the HTML timer
  rules clamp nested timers), and a compositor-run flight read from the main thread is not what the
  compositor shows. It can rule out gross unevenness (a third of frames)
  and nothing smaller: the 62.5/60 beat of `bal-tick:16` (4 %) is under
  its floor, and the worst phases (14 % vs 34 %) are noise. "Reads as
  even as the compositor's flight" → "no gross unevenness; finer than
  that the measure cannot tell". The owner's eye stays the test, and it
  should look at the drift-corrected loop that would be built.

### F7. Lead 3's sentence about the slow tenth

The bucketing reproduces (`since.mjs`; placeholders 59 / 67 / 61 / 129
replies, page path 25 / 99 / 30 / 162, the same medians). Two limits:

- "The last commit before the write" is not "the last picture of the
  sky": in Chromium the reply's own vitals commit (the first DOM mark
  comes 3–6 ms before the output's write) also lands there, so the
  0–17 ms bucket mixes both. The damage cannot tell them apart (both are
  the content area).
- The **median** is higher at 17–50 ms in each of the four runs (17–26
  against 13.7–15.2 at 50+), so that part holds. The **slow tenth** is
  not "those 17–50 ms after a picture": of the 32 replies at or above
  the pooled p90 (27.0 ms), 15 are in the 50+ bucket (9 % of its 162),
  14 in 17–50 (11 % of 129), 3 in 0–17. The slow tenth is spread over
  the sky's cycle; what makes it was not found.

"Night median +1 to +3 ms, slow tenth +9; cloudy level" → "night median
+1 to +3.5, slow tenth +6 to +10 (four runs over two blocks); cloudy not
measured (F1)".

### F8. M36: the watts hold, the mechanism does not

Package watts, night, quiet, per run (interleaved within 16 minutes):
default Firefox placeholders 6.6, 6.7; taken 8.6, 8.6; copied 7.7, 8.1;
`frame_rate` 0 placeholders 7.0, 7.4; taken 8.7, 8.7 (M31n: 8.6, 9.2);
copied 7.6, 7.8. So −0.5 to −0.9 W default, −0.9 to −1.1 `frame_rate` 0,
against a spread of 0–0.4 W within a block and 0.6 across blocks for
one state; CPU nearly level (43 → 42 %, 40–41 → 38–39 %). The direction
is safe; "halves" fits `frame_rate` 0 (+1.5 → +0.5) better than default
Firefox (+1.9–2.0 → +1.0–1.5, about −40 %).

"So a fresh buffer a frame was half the cost, as r6 F4 left open" is not
shown: `createImageBitmap` also makes a new bitmap a frame (the copy). What
differs is the worker canvas's backing (handed over and remade, or kept)
and the path of the bitmap; which of them saves the watt is not tested.
Say "the copy costs about 1 W less than the transfer at 12 fps"; leave
the why open. The text with the copy: default level, `frame_rate` 0
+0.4 to +1.0 in both pairs (12.1 against 11.1–11.7): small, consistent;
worth watching in the final series.

## Per question

### 1. Do the cells reproduce; are the runs valid?

`cells.mjs` against every table: all medians within 0.5 ms, slow tenths
within 1 ms, watts within 0.1 W, CPU within 1 point. Two small ones: M31
typed night default Firefox placeholders 23.7 / 33–35 (stage 33–36),
Chromium typed night placeholders 18.3–18.6 / 30–31 (stage 28–31, which
is S2's). M31n r1 Chromium typed `none` has no watt figure (the counter
gave a negative difference; not in any table). tt++ through MMapper
7.4–9.4 / 11–13 in all blocks. Balloons flown: `bal:10` 2 → 5–6 a run,
`bal:25` 1 → 3, as written.

Validity: verdict 1 and F1. The stage's block times are wrong from M32
on (the `.txt` state lines): M31 14:26–15:51, M32 15:53–16:32, M33
16:33–16:53, M34 16:54–17:16 (profiles included), M35 17:18–17:33, M36
17:38–17:58. No two blocks overlapped.

### 2. M31/M36

Recomputed (`cells.mjs`, two runs; Firefox W):

| unprompted | placeholders | page path | weather off |
|---|---|---|---|
| night, default | 21.3, 22.9 (M36 22.4, 20.8) | 19.0, 19.0 (M36 20.3, 19.9) | 12.1, 11.9 |
| night, `frame_rate` 0 | W 20.4, 19.8 / S3 9.7, 9.7 / strip (M29a, day) ~16 | 11.4, 11.2 (worst case 11.9, 11.5) | 12.3, 12.3 |
| cloudy, `frame_rate` 0 | W 19.9, 20.4 / S3 9.8, 9.9 | 10.9, 10.1 (worst case 11.5, 11.6) | 12.0, 12.0 |

Watts: +1.8 W night and +3.0 cloudy (default), +1.6 / +2.5 (`frame_rate`
0); within-state spread 0–0.1 W (default) and up to 0.6 (`frame_rate` 0
taken, night); the same states agree across M31n and M36 within 0.5 W.
The differences are 3–30 times the spread. Rule W on the page path: F3.
The placeholder rows: F2.

### 3. M32–M34

Default Firefox: the write is held 8.8–13.6 ms with anything moving
(3.3–4.2 without), and W's commit comes 17–18 ms after it in a tight
peak (`hist.mjs`: 12–22 ms in 85–95 % of replies; the previous commit
falls 0–1 ms after the write). That is the vsync tick and one frame of
pipeline, the same with a dot in three places (28.1–30.4, one run each),
balloons in M32/M33/M35 (27.0–29.5) and balloons hidden (28.9). One run
per dot state is enough for a 15 ms effect. Chromium: F4. Profiles: F5.
`frame_rate` 0 with balloons: W and S3 differ in 12–30 replies with
`noparts`, `bal-loop` or `noanim` (the commits are not all whole-window there) and the lag is
2–6 ms; those cells (10–13) are lower bounds of the same kind as F6.

### 4–5. M35, lead 3

F6 (51 → 20 W: two runs each, 1 W apart, interleaved; 20 W is still 3.5
times the page without balloons and above default Firefox with balloons,
13.4–15.2: say so to the owner). Lead 3: F7, and F1 for its cloudy column.

## Sentences the data does not support

1. M31/M36: "every `wx-pmax` run ended on the page path" (F1: 8 ended
   on the placeholders; read the share).
2. M31: Chromium cloudy "page path" 14.6–15.1, "cloudy (15 fps) level"
   (F1: the placeholders; Chromium draws clouds at 20).
3. Lead 3: the cloudy column, "67 ms apart", "the slow replies are those
   17–50 ms after a picture", "cloudy level" (F1, F7).
4. Goal and M31: `frame_rate` 0 placeholders "about 20", "from 20 and
   17"; typed gain "17 → 11–13" (F2).
5. M31: `frame_rate` 0 page path "11 against 12" read as sooner than the
   weather off (F3).
6. M32 verdict: "With nothing of ours on the main thread per frame …
   the compositor animation itself" (F5).
7. M34: "Chromium the same way (10+ ms)"; "Somewhere in between" (F4:
   T~ is a dot frame; S3 44–62 is the better candidate).
8. M35: "the text from 10–14 to 9 ms" offered as a gain; "the timer
   loop reads as even as the compositor's flight" (F6).
9. M36: "a fresh buffer a frame was half the cost" (F8).
10. Run times of M32–M36 (question 1); M36's build "201ce017" (F6).

## What may be said

- At night and on a cloudy day the page path takes Firefox with
  `layout.frame_rate` 0 to the weather off's level (11–12 against 12,
  unprompted and typed), from 16–21 on the placeholders; default Firefox
  gains 1.5–4 ms (19 against 21–23; still 7 behind the weather off). It
  costs +1.6–1.8 W at night and +2.5–3.0 W on a cloudy day; copying the
  bitmap instead of handing it over takes 0.5–1.1 W of that back, the
  text unchanged within 1 ms.
- Chromium at night on the page path: median +1 to +3.5 ms, slow tenth
  +6 to +10. A cloudy day: Chromium draws at 20 fps and stays on the
  placeholders.
- With anything moving on the page, default Firefox holds the text 15
  ms (28–30 against 13–17): the refresh driver on vsync, the write a tick
  late, the picture a frame later. Nothing in how a balloon is drawn
  changes it. The balloons' extra watts over a moving dot are the main
  thread painting the page every frame (6–6.5 ms a tick), most likely
  for the rig's CSS animations.
- With `frame_rate` 0 anything moving costs 46–52 W; stepping the
  balloons' animations from a 16 ms timer brings balloons to 19–20 W,
  the text in time.

## What may not be said yet

- Any Chromium figure on the page path on a cloudy day, or with a moving
  dot; "Chromium's delay is any animation's".
- The size of `frame_rate` 0's gain after a typed command; "`frame_rate`
  0 sooner than the weather off"; "text 9 ms" with the timer as a gain.
- That the drift-corrected timer costs what `bal-tick:16` cost or looks
  smooth on the glass; why the copy saves a watt; that the rig's
  `@keyframes` alone are the balloons' watts.

## Checks worth doing before the final series

1. Strip runs, `frame_rate` 0, night, `none`, unprompted and typed (two
   minutes; F2). Without them the final series cannot state the
   `frame_rate` 0 gain, only the page path's level.
2. The final series' verify: the page-path *share* per run (`pageFrames`
   against frames under the top rate), the build's own commit recorded
   in the dist (not the branch tip), and Chromium's cloudy sky either
   left out or measured as what the build does (placeholders at 20).
3. The built timer loop (drift-corrected) in a series, `frame_rate` 0
   and default Firefox, with and without balloons: watts, text, and the
   detection's choice logged per run (verify line); plus one run where
   the detection should say "no" (default Firefox) and one on a busy
   page (sky on the page path, text flowing) to see the probe hold.
4. Keep `rafprobe` (script and output) under `notes/research/balloons/`;
   test 120/144 Hz if any screen is at hand, and a background tab.
5. A capture of the output pane in Chromium with a moving dot (M23's
   grim band, a minute) to settle F4; only needed if anything is said
   about Chromium and animations.
6. `bal-nokeys` (the rig's `@keyframes` paused, the flight running,
   default Firefox): watts against `bal:10` and the dot; settles F5's
   inference before a visible "fewer moving parts" is proposed.
7. Rule W's lag check (`lag.mjs`) on every `frame_rate` 0 state of the
   final series; report the worst case beside the median where the early
   commits exceed the weather off's (more than 6 a run).
8. The copy: two more pairs in the final series are enough; and one
   look (pictures) that the shown sky is the same.
