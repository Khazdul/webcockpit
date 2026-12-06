# Stage 95: the weather without the delay

Status: Done (2026-12-06), closed with the owner's answers (Feedback). Follows stage 94
(`94-text-as-fast-as-a-terminal.md`), whose log, method and tools apply.

## Goal

With the weather on (the default), default Firefox shows a line of game
text 21–24 ms after it reaches the machine; with the weather off 12;
tt++ through MMapper about 8. Take the weather's 10 ms away, so that the
weather on is as fast as the weather off, in every scene, without a
cost in power, and with Chromium no slower. The owner's frame: the text
comes first; the weather may change a little where that is needed (he
decides from before-and-after pictures before anything visible is
built); the balloons must be looked at too.

## What is known (stage 94)

- **The cause** (M19; review `notes/research/latency/review/r5-method.md`
  F1): the weather's two page-sized canvases are placeholders of the
  worker's OffscreenCanvas. Every paint of the page makes Firefox
  composite once too early, without the text; the picture with the
  text waits for the next screen refresh. ADR 0190 removed the same for
  the map.
- **Which commit to time:** with placeholder canvases on the page the
  early commit damages the content area only and does not hold the
  text; the text is in the first whole-window commit (rule W,
  `review/scripts/r5/wrule.mjs`). Rule S3 alone is wrong there. A new
  candidate needs its own proof of which commit holds the text (the
  strip check of M19: the canvases moved off the output pane).
- **Figures, default Firefox, unprompted text, `balanced`:** weather off
  12.0–12.4 / 14.5; on 21–24 / 30–32; `layout.frame_rate` 0: 12 and 20.
  After a typed command 25.4 with the weather on, 24–25 off (the
  command's own delay hides the weather's). The less the sky draws, the
  later the text (33 at a picture every 5 s). Chromium 13–16 either way.
- **The first trial** (M20a, `wx-page` on `trial/94`, not reviewed): the
  worker posts each frame to the page, shown through `bitmaprenderer`.
  Quiet sky (3 pictures a second): 14.6–16 at the same power. Busy sky
  (30–60 a second): +10 W, text at 26, Chromium 25 against 15. `2d`
  (drawImage) costs 1 ms of main thread a frame in Firefox. 2.5 ms
  remain against the weather off even on a quiet sky: not explained.
- **The block's flaw:** the sky's activity was not controlled (45 to
  1,676 weather frames in runs of 55 s under the same seeded clock).

## Leads, in order

1. **A sky the bench controls.** A seeded quiet spell and a seeded busy
   spell (the birds of `src/weather/worker/daylife.ts`, rain), chosen
   per run and shown in the verify line with the frame count. Without
   it nothing below can be compared.
2. **Where the 10 W go on a busy sky.** Is it `transferToImageBitmap`,
   the post, the page's show, or the compositor taking two 3456 × 1944
   pictures 60 times a second? Profile one busy run each way.
3. **Candidates** (trial flags, one at a time, each with the strip
   check):
   - only the layer that changed is posted; the front layer only while
     it has something;
   - the page path while the sky is quiet and the placeholder while it
     is busy (a busy sky keeps the compositor warm anyway: check that
     the text is then on time, by rule W);
   - a smaller picture scaled up by CSS (visible: pictures for the
     owner);
   - a lower top rate for the busy spells (visible: the same);
   - the sky drawn on the page's own thread in small dirty rectangles
     (no worker picture at all; the cost to the text's frame measured);
   - anything that stops Firefox's early composite while keeping the
     placeholders (a different canvas kind, `desynchronized`, a
     commit from the worker timed away from the page's paint).
4. **The 2.5 ms that remain** on a quiet sky with `wx-page:still`
   (14.6 against 12): the panes made see-through for the weather? Try
   the weather's CSS without its canvases.
5. **The balloons** (ADR 0159, 0168: DOM on the compositor, not the
   weather's canvases). Measure text while a balloon flies, with the
   weather on and off, before and after the cure; and check with the
   tools in `notes/research/balloons/pacing/` that the cure does not
   make the flight less smooth.
6. **Open from stage 94, small:**
   - default Firefox after a typed command on the `performance`
     profile, with and without `layout.frame_rate` 0 (not measured:
     tells whether the setting is still worth its line in the report
     once the profile is advised);
   - a line in the latency report and About advising the laptop's
     `performance` profile (the owner's decision: there, not in the
     client's help).

## Decided by the owner (2026-12-06), not to be reopened

- No echo held back until the reply. No keep-awake worker of any kind
  (the `performance` profile is the answer). No own compositor layers
  in Chromium.
- The weather stays on by default.
- Nothing is pushed, released or published; the report is working
  material.

## Method

As stage 94 ("Method", "Tools"): prediction first, before and after in
the same scene, two runs a state in alternating order, tt++ in kitty
through MMapper in every series, the machine at rest, settings saved
and restored. Rule W for Firefox with placeholder canvases; S3 where
the page paints by itself without them, after the strip check. Trials
on a trial branch (start from `trial/94`: flags `wx-page`,
`wx-page:2d`, `wx-page:still`, `wx-cap`, and the bench's `strip+`
prefix in `series-94-m12.sh`). An independent method reviewer before
anything is called an improvement. What holds is built by a build
agent with tests and an ADR.

## Tasks

- [x] A controlled sky in the bench (M21)
- [x] The cost of a busy sky found (M22)
- [x] Candidates measured (M21–M26); reviewed (r6), corrections taken
- [x] Pictures for the owner where a candidate is visible: none is
      (the built change draws the same sky; M23/M29f found no blank frame)
- [x] The balloons measured (M27)
- [x] Built (ADR 0194, tests) on `feat/95-weather-frames`, merged to
      `main` (3b6a577c, not pushed);
      the review's checks (M29); final series (M30); report data
      (`review/r6-numbers.json`)
- [x] The `performance` line in the report and About (it was there
      from stage 93; the setting's worth on `performance` added, M28:
      it keeps its line); the report's weather from M30 (ADR 0192
      addendum)

## Trial log

Dumps and builds of this stage: `~/.cache/webcockpit-latency/s95/`
(series run with `S93=…/s95`). Trial build `trial/95` b12cc04c
(`s95/dist-t95`): the flags `wx-sky:quiet|busy`, `wx-seed:N` and the
candidates (`notes/research/latency/series-95-m21.sh`, header). Blocks
continue stage 94's numbering.

### M21, 2026-12-06: the controlled sky and the reference states (lead 1)

Unprompted text, default Firefox, `frame_rate` 0 and Chromium; states
weather off, the placeholders as they are (`none`) and `wx-page`, each
weather-on state on the quiet and the busy sky (seed 1); two shuffled
rounds of 80; tt++ in kitty through MMapper in each round. Rule W for
Firefox with the placeholders, S3 beside it; the weather off by S2/S3.

- **Prediction** (written before the run):
  - The sky is reproducible: weather frames per run within 5 % across
    runs of the same sky and client (quiet about 150 frames at 30 then
    3 a second; busy 60 a second the whole run).
  - Default Firefox, rule W: weather off 12 / 14.5; `none` quiet 28–34
    (a cold compositor, as `wx-cap` 0.2–1), `none` busy 18–24;
    `wx-page` quiet 14–16, busy 22–27 at +8–10 W.
  - `frame_rate` 0: off 12; `none` 20–21 on either sky; `wx-page`
    quiet 12–14.5, busy 14–20.
  - Chromium: off 13–16; `none` within 1 ms of off on either sky;
    `wx-page` quiet as `none`, busy 20–25.

- **Run:** 01:33–02:05, 32 runs of 80 (`s95/m21/`). One run was broken
  (r2, `frame_rate` 0, quiet, `wx-page`: the page handled no reply, 62
  sends without a commit); that cell and its `none` were run again as
  M21b, 02:05–02:11, two rounds (`s95/m21b/`). Otherwise none invalid. One
  run's watts are lost (counter wrap). Tables:
  `s95/m21-tab.txt`, `m21b-tab.txt` (`review/scripts/r5/sky95.mjs`:
  rule W where the placeholders are on, else T; weather frames, frames by
  rate, watts, CPU). Machine at rest (99 % idle before each block),
  `balanced`, brightness restored.
- **The sky is controlled.** Busy: 2,874–2,961 weather frames a run in
  Firefox, 2,961–3,080 in Chromium, nearly all at 60 a second (±3 %).
  Quiet: 6–7 pictures a second during the sends in every quiet run
  (12 with `frame_rate` 0). The whole-run counts differ only by the
  start's crossfade (144 frames at 30 a second, before the sends): in
  every Firefox run but one, never in Chromium. Not in the measured
  phase.
- **Result** (median / slow tenth, ms; Firefox with the placeholders by
  rule W; W = package watts during the sends; tt++ through MMapper 8.1–8.5
  / 12):

  | Firefox | quiet sky | W | busy sky | W |
  |---|---|---|---|---|
  | weather off | 11.9–12.5 / 14.5–16.2 | 4.4–4.8 | | |
  | placeholders (`none`) | **23.3–24.0 / 32** | 5.3–6.7 | **15.1–18.8 / 22–24** | 11.3–11.5 |
  | `wx-page` | 16.7–19.1 / 26–32 | 5.8–6.0 | 28.3–29.8 / 35–36 | 23.5–24.1 |

  | `frame_rate` 0 | quiet sky | W | busy sky | W |
  |---|---|---|---|---|
  | weather off | 11.9–12.4 / 14.0–14.3 | 4.4 | | |
  | placeholders | 20.5–20.9 / 26–28 | 5.4–5.7 | 12.6–13.1 / 17–19 | 12.3–12.7 |
  | `wx-page` | 14.3–14.6 / 17–19 | 6.0–6.2 | 11.4–11.7 / 16.5 | 26.1–26.6 |

  | Chromium (T) | quiet sky | W | busy sky | W |
  |---|---|---|---|---|
  | weather off | 14.0–14.9 / 21 | 3.8–3.9 | | |
  | placeholders | 13.7–14.1 / 17–21 | 3.9–4.0 | 11.2–14.0 / 17–19 | 7.1–7.3 |
  | `wx-page` | 13.8 / 19–21 | 4.1 | 15.2–16.4 / 25–29 | 7.1–7.3 |

- **Verdict: the prediction held for the quiet sky and was wrong for the
  busy one.** The weather's delay is a quiet-sky delay: with the
  placeholders a busy sky keeps the compositor warm and the text comes
  at 15–19 (default) and 12.6–13 (`frame_rate` 0), within 3–7 and 1 ms
  of the weather off; on a quiet sky (the common case: a settled day,
  night, indoors with nothing moving) it comes at 23–24 and 20.5–21.
  The page path is the opposite: good on a quiet sky (16.7–19 default,
  14.3–14.6 `frame_rate` 0), bad on a busy one in default Firefox
  (28–30, +12 W over the placeholders, which already cost +7 W over the
  weather off) and in Chromium (15–16 / 25–29 against 11–14).
  - So `wx-page:auto` (the page path while quiet, the placeholders
    while busy) is first in line among the candidates; it would give
    about 17–19 quiet and 15–19 busy in default Firefox.
  - Neither path reaches the weather off on a quiet sky in default
    Firefox: 4.8–7 ms remain with `wx-page` (more than the 2.5 of M20a).
  - A busy sky costs about 7 W in Firefox even on the placeholders
    (3 W in Chromium): the drawing itself, which M22 splits.

### M22, 2026-12-06: where the watts of a busy sky go (lead 2)

Busy sky (seed 1), default Firefox and Chromium, unprompted text, two
shuffled rounds of 80; tt++ through MMapper in each round. Trial build
`dist-t95b` (trial/95 + `wx-split`): the page path stopped one step at a
time. States: weather off; the placeholders (`none`); `wx-page` with
`wx-split:draw` (the worker draws on its own canvases, nothing taken),
`:xfer` (takes both bitmaps and closes them), `:post` (posts them, the
page closes them unshown); `wx-page` whole.

- **Prediction** (written before the run): the drawing is the same in
  every weather-on state, so `draw` costs what the placeholders cost
  less their compositing. `xfer` and `post` add under 1 W each (a
  transfer is a handover, not a copy). The show is the cost: the page
  path's +12 W over the placeholders (M21) is the page's paint and the
  compositor's upload of two 3456 × 1944 pictures 60 times a second.
  The placeholders' own +7 W over the weather off is the worker's
  drawing (`draw` within 1–2 W of `none`). In Chromium no step shows
  (M21: the page path costs nothing there in watts).

- **Run:** 02:12–02:38, 26 runs of 80 (`s95/m22/`, table
  `s95/m22-tab.txt`), none invalid, `balanced`, brightness restored.
  Build `dist-t95b` = `trial/95` 91f94b2e. Watts are RAPL over the sends
  (package, of it cores and graphics). In the `split` states the page
  shows no weather (3–4 pictures a second): their text times are those
  of a page with a busy worker behind it, not of a candidate.

  | busy sky | Firefox package / cores / gfx W | text | Chromium package / cores / gfx W | text |
  |---|---|---|---|---|
  | weather off | 4.3–4.6 / 1.0–1.3 / 0.1 | 11.8–12.4 | 3.5–3.7 / 0.7 / 0.0 | 14.0–14.3 |
  | `draw` (no bitmap taken) | 6.1 / 2.5 / 0.1 | 8.9–9.3 | 3.9–4.0 / 0.8 / 0.1 | 14.5–14.6 |
  | `xfer` (taken, closed) | 14.1–14.3 / 9.7–9.8 / 0.1 | 5.9–6.0 | 3.9–4.3 / 0.8–1.1 / 0.1 | 14.9–15.1 |
  | `post` (posted, closed unshown) | 13.7–14.3 / 9.2–9.9 / 0.1 | 6.0 | 4.0 / 0.8 / 0.1 | 14.1–14.2 |
  | `wx-page` (shown) | 22.8–23.1 / 16.1–16.4 / 1.2 | 26.3–28.9 | 7.0 / 1.2–1.3 / 1.0 | 18.6–18.7 / 29–30 |
  | placeholders (`none`) | 10.0–11.2 / 4.0–5.0 / 1.1–1.2 | 15.2–18.3 | 7.1–7.2 / 1.2–1.4 / 1.2 | 11.1–12.9 |

  (Firefox text by rule W where the placeholders are on, else T; tt++
  through MMapper 7.4–7.6.)
- **Verdict: the prediction was wrong about the transfer.** Where the
  watts of a busy sky go:
  - **Firefox:** drawing 60 frames a second in the worker costs only
    +1.7 W. **`transferToImageBitmap` costs +8 W** (cores, little more
    CPU time: 2 × 27 MB of new canvas buffer 60 times a second, by its
    look a copy or a fresh, cleared allocation per frame). Posting costs
    nothing. **Showing** them on the page (`bitmaprenderer`) costs
    another +9 W (cores 16 W, graphics 1.2). The placeholders cost +4–5
    W over the drawing (their own commit per frame and the compositing).
  - **Chromium:** drawing, transfer and post together cost under 0.5 W;
    putting 60 pictures a second on the screen costs +3 W by either path
    (graphics 1.0–1.2 W): the compositor, not the page.
  - Text with nothing shown but a busy worker (`draw`, `xfer`, `post`)
    is 6–9 ms in Firefox: stage 94's keep-awake (the worker's busy time
    raises the processor's frequency), not a candidate (no weather on
    screen; the owner dropped keep-awakes).
- **What this changes for the leads:** a page path for the busy sky has
  to avoid both whole-window transfers and whole-window shows in
  Firefox: either keep the placeholders while the sky is busy
  (`wx-page:auto`, first), or send much less than two whole pictures a
  frame (`wx-page:dirty`, `wx-page:scale:K`), which M21's sun-pulse
  finding (dirty regions near the whole window every 20 s) limits. A
  lower top rate (`wx-maxfps`) cuts the cost in proportion on either
  path. No Firefox profile was taken: RAPL's split was enough.

### M23, 2026-12-06: the page path while quiet, the placeholders while busy (`wx-page:auto`)

Trial build `dist-t95c` = `trial/95` fd804374: M21's flags, and
`wx-sky:mixed[:ON:OFF]` (a flock for 8 s, none for 12 s, by the clock:
a sky that changes between the two regimes as the real one does),
`wx-page:freeze` (M24) and a log of `auto`'s switches (epoch ms). Default
Firefox, `frame_rate` 0 and Chromium; unprompted text (u) and after a
typed command (c); skies quiet, busy and mixed (seed 1); states weather
off, the placeholders as they are (`none`), `wx-page:auto` (threshold
12 fps, hold 1 s); in default Firefox, unprompted, also `auto` with the
canvases in the strip (`strip+`: the check that the page path's commit
holds the text). Two shuffled rounds of 80; tt++ in kitty through MMapper
(u and c) in each round. Rule W for Firefox where placeholders show, S3
where the page path shows (after the strip check); a mixed run is read
by rule W (W = S3 where no early commit comes).

- **Prediction** (written before the run):
  - Default Firefox, unprompted: `auto` quiet as `wx-page` quiet in M21
    (16.7–19 / 26–32: the hidden placeholders, `display: none`, cost
    nothing); busy as `none` busy (15–19 / 22–24); mixed 17–21, `none`
    mixed 20–23. Watts: `auto` quiet 5.8–6, busy 11, mixed 7–9.
  - `frame_rate` 0: `auto` quiet 14.3–14.6, busy 12.6–13; `none` quiet
    20.5.
  - Chromium: `auto` within 1 ms of `none` on every sky.
  - Typed command: default Firefox 24–27 in every state (the command's
    own delay hides the weather's); `frame_rate` 0 `none` 17.5–18.6,
    `auto` 11.5–15.
  - The strip check: `auto` quiet, S3 = rule W within 0.5 ms (the page
    path has no early commit; the text is in the first covering commit).
  - Switches: quiet 2 a run (the start's crossfade there and back), busy
    1, mixed 2 a spell (5–6 a run).

- **Run:** 02:44–04:18, 92 runs of 80 (`s95/m23/`, table
  `s95/m23-tab.txt` by `sky95.mjs`), none invalid, `balanced`,
  brightness restored, machine at rest before the block (99 % idle).
  Every `auto` run switched as predicted (quiet 2, busy 1, mixed 6: 3
  spells there and back). The flocks came on time (`spells` 3 a mixed
  run). tt++ through MMapper 8.1–8.2 / 12 (u), 8.6–9.0 / 13 (c).
- **Result** (median / slow tenth, ms; Firefox by rule W where
  placeholders show, else S3; W = package watts):

  | default Firefox, unprompted | quiet | W | busy | W | mixed | W |
  |---|---|---|---|---|---|---|
  | weather off | 12.0–12.2 / 14.7–14.9 | 4.3 | | | | |
  | placeholders (`none`) | 22.9–23.9 / 32 | 5.3–5.4 | 16.5–17.6 / 23–26 | 10.2–11.0 | 20.8–21.7 / 29–33 | 7.1–7.4 |
  | `wx-page:auto` | **17.6–18.3** / 29–31 | 5.8–6.0 | **16.6–16.8** / 23.5 | 10.8–11.4 | **17.7–18.8** / 26–27 | 8.1 |
  | `auto`, canvases in the strip | 16.8–17.9 / 27–28 (S3 = W) | 5.6 | 16.9–17.4 / 24 (S3 = W) | 9.3 | | |

  | `frame_rate` 0, unprompted | quiet | busy | mixed |
  |---|---|---|---|
  | weather off | 11.8–12.1 / 14–15 | | |
  | placeholders | 20.2–20.3 / 26 | 12.1–14.3 / 16–20 | 15.8–16.8 / 23–25 |
  | `wx-page:auto` | **14.8–15.0** / 18.3 | 12.4–13.7 / 17.5 | **14.0–14.6** / 18–19 |

  | Chromium, unprompted (T) | quiet | busy | mixed |
  |---|---|---|---|
  | weather off | 14.1–14.8 / 20–22 | | |
  | placeholders | 13.4–13.6 / 18 | 12.1–13.5 / 18–20 | 14.0–14.6 / 20 |
  | `wx-page:auto` | 13.6–14.0 / 20–26 | 13.0–13.4 / 19 | 14.3–15.2 / 20–22 |

  | after a typed command | default Firefox | `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | weather off | 26.1–27.6 / 34–35 | 13.2–14.4 / 16–17 | 22.5–25.4 / 36 |
  | placeholders, quiet | 26.8–27.9 / 36 | 19.3–19.9 / 25–27 | 17.3–18.1 / 29 |
  | `auto`, quiet | 23.9–26.2 / 35 | **16.1–16.2** / 19–21 | 18.3–20.2 / 31 |
  | placeholders, busy | 19.0–19.7 / 30 | 10.5–11.4 / 15 | 15.2–16.7 / 28–32 |
  | `auto`, busy | 20.5–22.2 / 30–31 | 10.6–10.8 / 15 | 17.0–17.8 / 30 |
  | placeholders, mixed | 23.0–23.3 / 33–34 | 13.8–14.6 / 22.5 | 17.0–17.8 / 29 |
  | `auto`, mixed | 24.9–25.1 / 33–36 | 14.3–14.7 / 20–21 | 17.7–18.5 / 27–29 |

- **The switch check** (`s95/cap23-firefox/`, `cap23-chromium/`,
  `notes/research/latency/cap-95-m23.sh`; `review/scripts/r5/cap23-outliers.mjs`, `cap23-sky.mjs`, `cap23-blank.mjs`; the pictures, 7 GB, deleted after the analysis; dumps and a whole-screen picture kept): one run each
  of 250 replies on a mixed sky (5 s flock, 5 s none) with `auto`, the
  screen captured by `grim` (Hyprland's screencopy: what the compositor
  shows) in a band 40 px high across the sky, 31 (Firefox) and 35
  (Chromium) pictures a second, about 110 s each. 26 switches logged a
  run, 21 with a picture within 250 ms after. No picture differed from
  both neighbours more than three times as much as the neighbours
  differed from each other (a picture shown once: blank or out of
  order), and no picture of the sky's part was blank except after the
  browser closed. A blank refresh at every switch would have been caught
  with a chance of about one in two per switch. Limit: the quiet and the
  busy sky look alike in the band between flocks, so an old picture of
  the same sky would not be seen.
- **Verdict: the prediction held for default Firefox and `frame_rate`
  0, unprompted, on every sky; and the strip check holds (the page
  path's first covering commit is the text's: S3 = rule W within
  1 ms).** `auto` takes default Firefox from 23–24 to 17.6–18.3 on a
  quiet sky and from 21–22 to 17.7–18.8 on a mixed one, and is level
  with the placeholders on a busy sky; `frame_rate` 0 from 20 to 15 on a
  quiet sky. +0.5 W on a quiet sky, +0.8 W on a mixed one. Chromium
  within 1 ms on every sky, the slow tenth up to 6 ms worse in one quiet
  run (26 against 18).
  - After a typed command the picture is mixed: `frame_rate` 0 gains on
    a quiet sky (19.6 → 16.2); default Firefox and Chromium gain
    nothing measurable and lose 1–2 ms on a busy or mixed sky. (The
    weather on is often sooner than off after a command: a busy worker
    raises the frequency, stage 94.) Not what the prediction said
    (24–27 in every state: the busy and mixed sky came sooner).
  - So `auto` reaches neither the goal (the weather off: 12) nor tt++ (8)
    on a quiet sky: 5.5–6 ms remain. M24 says where.

### M24, 2026-12-06: what keeps the page path 5–7 ms behind on a quiet sky (lead 4)

Same build (`dist-t95c`). Default Firefox, quiet sky, unprompted text,
two shuffled rounds of 80, tt++ through MMapper in each round. One
variable at a time:

| state | what it isolates |
|---|---|
| weather off | the target |
| `wx-page` | M21's page path: frames posted at 6–7 a second during the sends (each reply's vitals message lifts the loop and marks the page dirty), shown by `bitmaprenderer` |
| `wx-page:2d` | (d) the show by `drawImage` into a 2d canvas instead |
| `wx-page:freeze` | (a) nothing posted once the sky settled: two still page canvases, no updates |
| `hide+wx-page:freeze` | (b) the same with the canvases `display: none`: the weather's CSS (see-through panes, the pane fills gone with the canvases) and a worker drawing 3 frames a second, nothing on screen |
| `hide+none` | the placeholders `display: none` (what `auto` keeps hidden on a quiet sky): does a hidden placeholder still make the early composite? |

- **Prediction** (written before the run): the gap is spread, no single
  cause above 3 ms. `wx-page` 17–19; `:2d` 1–2 ms sooner (ADR 0190: a
  `bitmaprenderer` paint about 2 ms slower in Firefox); `freeze` 1–2
  sooner than `wx-page` (no canvas update in the text's paint);
  `hide+freeze` another 1–2 sooner; what is left against the weather off
  (1–2 ms) is the see-through panes' CSS. `hide+none` as `hide+freeze`
  (a placeholder that is not displayed sends nothing to the compositor).

- **Run:** 04:18–04:32, 14 runs of 80 (`s95/m24/`, `m24-tab.txt`), none
  invalid, machine at rest. tt++ through MMapper 7.3–8.4.

  | default Firefox, quiet sky, unprompted | ms (median / slow tenth) | posted | W |
  |---|---|---|---|
  | weather off | 12.0–12.4 / 14.4–15.9 | | 4.3–4.4 |
  | `wx-page` (`bitmaprenderer`) | 17.6–19.9 / 30–31 | 278 | 5.9 |
  | `wx-page:2d` | 14.6–15.1 / 25.5–26.7 | 278 | 5.7 |
  | `wx-page:freeze` (nothing posted once settled) | 14.3–14.7 / 19.4–19.5 | 151 | 4.9–5.0 |
  | `hide+wx-page:freeze` (canvases `display: none`) | **11.6–11.7 / 14.5** | 151 | 4.6–4.9 |
  | `hide+none` (placeholders `display: none`) | **11.4–11.6 / 15.7–16.0** | – | 4.6 |

- **Verdict: the prediction was wrong; the gap is not spread.** The
  weather's CSS (see-through panes) and the worker cost nothing: with
  the canvases not displayed the text is as with the weather off.
  Hidden placeholders cost nothing either (so `auto`'s hidden pair is
  free). What costs:
  - the page canvases **being shown at all**: 2.5–3 ms (`freeze`
    14.5 against 11.6, with no update ever);
  - the **show by `bitmaprenderer`**: another 3–5 ms against `drawImage`
    into a 2d canvas (17.6–19.9 against 14.6–15.1; ADR 0190 saw 2 ms);
  - the updates themselves, 6 a second: almost nothing on the median
    (`:2d` 14.6–15.1 against `freeze` 14.3–14.7) but the slow tenth
    (26 against 19.5: a picture in the text's paint now and then).
  - So `auto` should show by `drawImage` (2d) on its page path: about
    15 instead of 18. M25 looks at which canvas carries the 2.5–3 ms.

### M25, 2026-12-06: which of the two canvases (M24's follow-up)

M24 (result below) put the quiet sky's remaining gap on the page
canvases being shown at all (`freeze` 14.3–14.7 against 11.6 with them
`display: none`), not on the posts or the weather's CSS. The front layer
(above the panes, `z-index` 90) is empty on a quiet sky. Same build;
default Firefox, quiet sky, unprompted, two shuffled rounds of 80, tt++
in each round. States: weather off; `wx-page:2d`; `nofront+wx-page:2d`
(the front canvas `display: none`); `nofront+wx-page:freeze`;
`nofront+none` and `noback+none` (one placeholder of the two hidden).

- **Prediction** (written before the run): the front canvas, a
  page-sized layer above the text, carries most of the gap: with it
  hidden `wx-page:2d` comes to 12–13 and `freeze` to 12. With the
  placeholders, the early composite comes from either one that is
  shown: `nofront+none` and `noback+none` both 20–24 (as `none`).

- **Run:** 04:37–04:52, 14 runs of 80 (`s95/m25/`, `m25-tab.txt`), none
  invalid, machine at rest. tt++ through MMapper 8.4–9.2.

  | default Firefox, quiet sky, unprompted | rule W (= S3 on the page path) | S3 | W |
  |---|---|---|---|
  | weather off | 12.0–12.4 / 15–17 | | 4.2–4.4 |
  | `wx-page:2d` | 13.8–13.9 / 24–29 | | 5.7–5.8 |
  | `nofront+wx-page:2d` | 15.7–17.7 / 26–28 | | 5.5–5.7 |
  | `nofront+wx-page:freeze` | 14.7–14.8 / 18.5–19.6 | | 4.9–5.3 |
  | `nofront+none` (the back placeholder only) | 19.7–22.0 / 30–31 | 15.0–15.7 | 5.2 |
  | `noback+none` (the front placeholder only, empty) | 13.2 / 27–33 | 12.0–12.9 / 16–17.5 | 4.8–5.0 |

- **Verdict: the prediction was wrong; it is the back canvas.** Hiding
  the (empty) front canvas gains nothing on the page path (`freeze`
  14.7–14.8 as in M24's 14.3–14.7; `:2d` no sooner, if anything 2 ms
  later in this block). With the placeholders the early composite comes
  from the back one, the one that draws: the back alone costs what both
  cost; the empty front alone keeps the median near the weather off
  (13.2) but not the slow tenth (27–33: now and then its commit still
  takes the text's paint early). `wx-page:2d` read 13.8–13.9 here (M24:
  14.6–15.1): about 2 ms behind the weather off, of which the shown
  back canvas is the larger part.
  - What remains for lead 4 is a page-sized canvas under see-through
    panes being part of the text's paint in Firefox (2–3 ms with no
    update at all). Not split further here.

### M26, 2026-12-06: `wx-page:auto` with the 2d show (the best combination)

Trial build `dist-t95c` (`trial/95` fd804374; `wx-page:auto:2d` combines:
the page path's canvases take a 2d context and `drawImage`, the
placeholders above 12 fps as in M23). Default Firefox: unprompted text
on quiet, busy and mixed skies with `none`, `wx-page:auto`,
`wx-page:auto:2d`, weather off, and `auto:2d` in the strip (quiet and
busy: the strip check for the 2d show); after a typed command on quiet
and mixed skies with `none`, `auto:2d`, weather off. `frame_rate` 0:
unprompted on the three skies with `none`, `auto:2d`, weather off; a
typed command on a quiet sky. Chromium: unprompted on the three skies
with `none`, `auto:2d`, weather off. Two shuffled rounds of 80, 72 runs;
tt++ in kitty through MMapper (u, c) in each round. The page's own cost
of a shown frame from `trial.wx.mainMs / shown`.

- **Prediction** (written before the run):
  - Default Firefox, unprompted: `auto:2d` quiet 13.8–15.5 / 20–26
    (M24's `wx-page:2d` 14.6–15.1, M25's 13.8–13.9), against `auto`
    17.6–18.3 and `none` 23–24; busy level with `none` (16.5–17.6); mixed
    15–17 against `auto` 17.7–18.8 and `none` 20.8–21.7. Watts: `auto:2d`
    within 0.3 W of `auto` on every sky.
  - `frame_rate` 0: `auto:2d` quiet 11.8–13 (M20a `:2d` 11.7–11.9),
    mixed 12.5–14, busy level with `none`.
  - Chromium: `auto:2d` within 1 ms of `none` on every sky.
  - Typed command: default Firefox 24–27 in every state; `frame_rate` 0
    quiet `none` 19–20, `auto:2d` 12–14.
  - The strip check: S3 = rule W within 1 ms for `auto:2d` quiet and
    busy.
  - The page's cost of a shown 2d frame: about 1 ms in Firefox (M20a),
    under 0.5 ms in Chromium; at 6–7 shown frames a second on a quiet
    sky well under 1 % of the main thread.

- **Run:** 04:54–06:06, 72 runs of 80 (`s95/m26/`, tables
  `s95/m26-tab.txt` by `sky95.mjs`, `m26-r7.txt`), none invalid,
  `balanced`, brightness restored, machine at rest before the block
  (99 % idle). Every `auto` run switched as in M23 (quiet 2, busy 1,
  mixed 6). tt++ through MMapper 8.4–8.5 / 12–13 (u), 7.4–8.2 / 12–13 (c).
- **Result** (median / slow tenth, ms; Firefox by rule W where the
  placeholders show, else S3; W = package watts):

  | default Firefox, unprompted | quiet | W | busy | W | mixed | W |
  |---|---|---|---|---|---|---|
  | weather off | 12.0–12.3 / 15–16 | 4.3 | | | | |
  | placeholders (`none`) | 24.2–25.1 / 32 | 5.3 | 16.2–17.9 / 23–26 | 10.5–11.3 | 19.7–20.9 / 30–31 | 7.3–7.5 |
  | `wx-page:auto` | 15.9–19.6 / 30–31 | 5.8–5.9 | 16.8–18.1 / 23–25 | 9.8–11.0 | 17.9–19.4 / 27–28 | 7.9–9.3 |
  | `wx-page:auto:2d` | **14.8–14.9** / 26–29 | 5.7–5.8 | **16.6–17.2** / 24–25 | 10.8–11.2 | **15.9–16.9** / 25–27 | 7.7–8.0 |
  | `auto:2d`, canvases in the strip | 14.8–15.5 / 26–28 (S3 = W) | 5.6–5.7 | 18.3–19.1 / 24–26 (S3 = W) | 8.7–9.5 | | |

  | `frame_rate` 0, unprompted | quiet | busy | mixed |
  |---|---|---|---|
  | weather off | 12.0–12.1 / 14–15 | | |
  | placeholders | 20.6–20.9 / 25–28 | 12.9–14.0 / 18–19 | 17.1–17.7 / 22 |
  | `wx-page:auto:2d` | **12.2–12.3 / 14** | 13.2–13.7 / 17–18 | **12.4–12.8** / 16–18 |

  | Chromium, unprompted (T) | quiet | busy | mixed |
  |---|---|---|---|
  | weather off | 14.5–14.6 / 20–22 | | |
  | placeholders | 13.8–13.9 / 17 | 11.1–12.5 / 18–20 | 14.7–14.9 / 19–21 |
  | `wx-page:auto:2d` | 14.1–14.3 / 19–23 | 11.9–12.0 / 18–20 | 13.5–14.1 / 21 |

  | after a typed command | weather off | quiet `none` | quiet `auto:2d` | mixed `none` | mixed `auto:2d` |
  |---|---|---|---|---|---|
  | default Firefox | 24.7–25.9 / 33–34 | 25.9–26.4 / 35–37 | 24.4–25.3 / 34 | 24.7–25.7 / 35 | 21.5–22.2 / 29–31 |
  | `frame_rate` 0 | 13.5–14.4 / 17 | 19.2–20.1 / 26 | **13.9–14.0** / 16–17 | | |

  The page's cost of a shown frame (`mainMs / shown`, script only):
  Firefox 2d 2.8–3.0 ms (not 1: a whole-window `drawImage` of
  3456 × 1944), `bitmaprenderer` 0.03–0.05, Chromium 2d 0.11–0.13. At
  6 shown frames a second on a quiet sky: 17–18 ms a second of
  Firefox's main thread (1.8 %); on a mixed sky the same between flocks.

- **Verdict: the prediction held, with two corrections.**
  - Default Firefox on a quiet sky: 24–25 → 14.8–14.9 (−10 ms), the
    best state for every sky in default Firefox; busy level; mixed
    20–21 → 16–17. The strip check holds (S3 = W) for the 2d show on a
    quiet sky. Watts +0.4–0.5 on a quiet or mixed sky, none on a busy one.
  - **`frame_rate` 0: the weather's delay is gone** on a quiet and a
    mixed sky (12.2–12.8 against 12.0–12.1 with the weather off; after a
    typed command 13.9–14.0 against 13.5–14.4).
  - Chromium within 1 ms everywhere.
  - Default Firefox still 3 ms behind the weather off on a quiet sky
    (14.8 against 12.0), with a slow tenth of 26–29 against 15–16: the
    page's 2d draw costs 3 ms of main thread a shown frame, so a reply
    that lands on one waits for it; and the back canvas in the text's
    paint (M25). Correction: the 2d draw is 3 ms, not 1.
  - After a typed command default Firefox gains nothing on a quiet sky
    (the command's own delay, M14) and 3 ms on a mixed one.
  - The candidate to build: `wx-page:auto` with the 2d show.

### M27, 2026-12-06: the balloons (lead 5)

Trial build `dist-t95d` = `trial/95` with `bal:S[:word]` (a made-up
balloon every S seconds, as `#weather balloon <word>`; `trial.wx.bal`
counts them). Default Firefox and Chromium, unprompted text, quiet sky:
weather off (no balloon can fly: the balloons need the weather), `none`
and `wx-page:auto:2d` each without and with `bal:10` (a `great` balloon
every 10 s: two or three up all the run). Two shuffled rounds of 80;
tt++ through MMapper in each round. Rule W for Firefox where
placeholders show. Then the flight's pacing with
`notes/research/balloons/pacing/measure.mjs` (new: `TRIAL=<flags>`),
headed, on the trial branch's dev server (port 5199), four balloons,
quiet sky, `none` against `wx-page:auto:2d`, Firefox and Chromium, two
runs each in alternating order.

- **Prediction** (written before the run): a flying balloon is a
  compositor animation plus a main-thread loop every frame (its lean,
  swing, burner: ADR 0168), so the page paints every frame and the
  compositor is warm. With balloons the text comes at the next frame
  after its paint in every state: default Firefox `none` + `bal`
  13–17, `auto:2d` + `bal` the same within 1 ms, weather off (no
  balloons) 12; so balloons do not add to the weather's delay and
  hide it while they fly. Chromium 12–15 in every state. Pacing: the
  flight's frames the same with `auto:2d` as with `none` (59–60 fps
  headed on mains, losses within one run's spread): on a quiet sky
  `auto:2d` shows the page path, whose 2d draw of the sky runs 6–7
  times a second, a millisecond each.

- **Run, text:** 07:29–07:50, 22 runs of 80 (`s95/m27/`, tables
  `m27-tab.txt`, `m27-r7.txt`), none invalid, `balanced`, brightness
  restored, at rest before the block (99 % idle). Every `bal` run flew
  5–6 balloons (`trial.wx.bal`); `auto:2d` stayed on the page path with
  balloons up (the balloons are DOM, not the worker's). tt++ through
  MMapper 7.8–8.5 / 11–12.

  | unprompted, quiet sky | default Firefox (W) | W | CPU | Chromium (T) | W | CPU |
  |---|---|---|---|---|---|---|
  | weather off | 12.0–12.4 / 15–16 | 4.2 | 12 % | 14.8–15.0 / 20–21 | 3.5 | 9 % |
  | placeholders (`none`) | 22.6–26.1 / 33–35 | 5.3 | 19 % | 13.6–14.0 / 18–19 | 4.1 | 12 % |
  | `none`, balloons | **30.0–30.1** / 36–37 | **16.6** | 144–148 % | 15.4–19.4 / 31–36 | 8.3 | 93–95 % |
  | `wx-page:auto:2d` | 13.4–14.2 / 25–27 | 6.0–7.3 | 19–20 % | 13.6–13.8 / 18–21 | 4.0 | 14 % |
  | `auto:2d`, balloons | **27.7–28.5** / 35 | **12.7–12.9** | 117–121 % | 16.2–18.1 / 28–30 | 8.7–9.5 | 93–101 % |

  (Firefox with balloons: S2 15–23 with the placeholders, 27–28 with
  `auto:2d`; with a commit every frame from the balloons, the first
  commit over the pane may not hold the text, so S2 is a lower bound
  there; rule W and S2 agree for `auto:2d`.)

- **Run, pacing:** 07:52–07:55, headed, on mains (`Full`), `LockedHint`
  no, the trial branch's dev server on 5199, four balloons
  (`great,good,superb,meh`), 22 s each, `measure.mjs` with `TRIAL`,
  Firefox and Chromium, `wx-sky:quiet` against
  `wx-sky:quiet,wx-page:auto:2d`, two runs each alternating
  (`s95/m27-pace/`). Every run: 60.0 fps, no frame lost after the
  launch; the worst gap in seconds 6–22 17–18 ms in Firefox, 16.7 in
  Chromium; at the launch 17–34 ms in Firefox (34 for `none`, 17 for
  `auto:2d`) and 33–67 in Chromium (either state).

- **Verdict: the prediction was wrong about the text, right about the
  flight.**
  - **Balloons in flight cost the text much more than the weather
    does**: default Firefox 30 ms with the placeholders and 28 with
    `auto:2d` (the weather off, no balloons: 12), Chromium 15–19 with a
    slow tenth of 28–36. And power: 12.7–16.6 W in Firefox (3–4 × the
    page at rest; a core and a half busy), 8.3–9.5 W in Chromium. With
    `bal:10` two or three balloons are up all the run, more than a fight
    usually brings; a single balloon was not measured.
  - The cure neither helps nor hurts with balloons (Firefox 28 against
    30, Chromium within the runs' spread); the balloons' cost is their
    own (the rig's main-thread loop and its raster, ADR 0159/0168), not
    the weather's canvases.
  - The flight is as smooth with `auto:2d` as without (main-thread
    frames, `measure.mjs`; the compositor's own frames were not
    counted: `compositor.mjs` is unverified, stage 79).
  - Open: what in a flying balloon takes a core and a half in Firefox
    and holds the text 16 ms (a lead for the next stage, not this one's
    cure).

### M28, 2026-12-06: `frame_rate` 0 once the `performance` profile is advised (lead 6)

Same build. Profile `performance` for the whole block (restored to
`balanced` after). Default Firefox and `frame_rate` 0; unprompted text
(u) and after a typed command (c); weather off, and on a quiet sky
`none` and `wx-page:auto:2d`. Two shuffled rounds of 80; tt++ through
MMapper (u, c) in each round.

- **Prediction** (written before the run): on `performance` (stage 94,
  M11: plain text 5.8 in Firefox, weather off) the typed command in
  default Firefox still waits for the refresh driver's tick after the
  echo: 13–16 against `frame_rate` 0's 6–8, so the setting keeps its
  line. Unprompted text 6–7 either way with the weather off. With the
  weather on and quiet: `none` 15–20 (the cold compositor stays a
  vsync whatever the frequency), `auto:2d` 8–10.

- **Run:** 07:56–08:25, 29 runs of 80 (`s95/m28/`, tables
  `m28-tab.txt`, `m28-r7.txt`), every state line `profile=performance
  epp=performance platform=performance`; `balanced` and brightness 400
  restored after. One run invalid: the block's first (default Firefox,
  quiet, `none`, right after the switch to `performance`): the replies
  came in a clump, 63 of 80 sends without a commit. Its cell and its
  pair run again as M28b (08:30–08:35, 4 runs, `s95/m28b/`), none
  invalid. tt++ through MMapper 6.5–7.4 / 10–11 (u), 5.4–7.3 / 10 (c).

  | `performance`, median / slow tenth | weather off | quiet `none` | quiet `auto:2d` |
  |---|---|---|---|
  | default Firefox, unprompted | 5.7–5.8 / 7 | 13.8–14.4 / 21–22 | 6.4–10.0 / 18–19 |
  | default Firefox, typed command | **21.2–21.7** / 32 | 18.3–19.1 / 28 | 18.5–18.9 / 31 |
  | `frame_rate` 0, unprompted | 6.2–6.4 / 7–7.5 | 15.9–16.4 / 18–21 | **6.2–6.3 / 7** |
  | `frame_rate` 0, typed command | **6.0 / 7** | 11.6–12.4 / 17 | **6.1–6.2 / 7** |

  Watts (package): 5.7–7.7 for the pages, 4.4–6.1 for tt++ (the
  profile's own cost, M11).

- **Verdict: `frame_rate` 0 keeps its line.** On `performance` default
  Firefox shows text after a typed command at 21 ms, `frame_rate` 0 at
  6 (tt++ through MMapper 5.4–7.3). Prediction wrong for default
  Firefox (13–16 predicted; it is 21: the profile does not remove the
  refresh driver's wait after a key), right for the rest.
  - With `frame_rate` 0 and the cure the weather is free: 6.1–6.3 / 7
    in both scenes, level with the weather off and with tt++ through
    MMapper. With the placeholders the weather costs 6–10 ms there.
  - Default Firefox unprompted with the cure: 6.4–10 / 18 against 5.8
    / 7 with the weather off: the page's 3 ms 2d draws (M26) and the
    back canvas leave a slow tenth a screen refresh later.
    *(Corrected after r6, F2: the sky's own page paints, below.)*

### The method review (r6), 2026-12-06, and the corrections it asks for

`notes/research/latency/review/r6-method.md` (scripts in
`review/scripts/r6/`), every figure recomputed from the 310 dumps.
Firefox cells reproduce by rule W to 0.1 ms; the sky counters, switch
counts and watts reproduce. The candidate `wx-page:auto:2d` may be
called an improvement **for Firefox** (default and `frame_rate` 0) on
the seeded quiet and mixed skies: default Firefox quiet 24.3 → 14.2
pooled over four runs (−10.1 ms, 95 % −11.9 to −7.9; slow tenth −5.9),
mixed 20.5 → 16.6 (−4.1), busy level (±2.5), `frame_rate` 0 level with
the weather off, +0.3–0.7 W. Not yet "Chromium no slower". The
corrections, taken here without new runs (the sentences above carry the
old wording; this section wins):

- **F1, Chromium on a sky that draws often.** The stage's Chromium
  cells were `r7text`'s T (the first commit at or after the first DOM
  change). On a busy or mixed sky, and with balloons, that is a sky
  frame taken before the output's own DOM write. By S2 / S3
  (`r6/cells.mjs`), median / slow tenth:

  | Chromium, unprompted | stage (T) | S2 | S3 |
  |---|---|---|---|
  | weather off | 14.0–14.9 | the same | the same |
  | busy, placeholders (M21–M26) | 11.1–14.0 | 19.1–21.3 / 27–30 | 21.0–23.1 / 29–32 |
  | busy, `wx-page` (M21) | 15.2–16.4 | 26.2–27.8 / 34 | the same |
  | busy, `auto:2d` (M26) | 11.9–12.0 | 20.4–20.8 / 26–29 | 23.2 / 30–32 |
  | mixed, placeholders (M26) | 14.7–14.9 | 15.0–15.4 / 20–22 | 15.0–15.4 / 20–22 |
  | mixed, `auto:2d` (M26) | 13.5–14.1 | 15.5–16.5 / 22–27 | 15.9–17.8 / 22–29 |
  | balloons, placeholders (M27) | 15.4–19.4 | 28.1–28.9 / 36–37 | the same |
  | balloons, `auto:2d` (M27) | 16.2–18.1 | 26.8–29.5 / 35–36 | the same |
  | typed, busy, placeholders (M23) | 15.2–16.7 | 21.1–22.5 / 28–32 | 22.9–23.0 |

  So a busy sky costs Chromium 5–8 ms (it is not sooner), with or
  without the cure; balloons cost Chromium as much as Firefox (27–29.5).
  Withdrawn: M21's "`none` within 1 ms of off on either sky", M23's and
  M26's "Chromium within 1 ms on every sky", M27's Chromium column. With
  the cure Chromium's median is within 0.5 ms on quiet and busy skies;
  mixed +0.5 and +2.8 (two runs, open); the slow tenth on the page path
  1–5 ms worse in 5 of 6 quiet runs (pooled +2.6). `sky95.mjs` prints T
  for Chromium: its Chromium columns must not feed the report data.
- **F2, what keeps the 2d page path behind the weather off in default
  Firefox.** Not the 3 ms `drawImage` (1.8 % of the time; it cannot make
  a slow tenth) and not the back canvas being part of the text's paint.
  It is **the sky's own pictures**: on the page path each is a paint of
  the page, and a paint puts default Firefox's refresh driver on vsync
  for about 200 ms (stage 94's finding). In all ten default-Firefox 2d
  runs of M24–M27, a reply with no sky picture in the 200 ms before it
  comes at 11.2–12.3 / 13.3–15.6, the weather off's figure; a reply
  with one comes at 17.0–20.5 / 26–30 and holds 7 or 8 of the run's 8
  slowest replies. The same split on `performance` (5.8–6.3 against
  12–14); with `frame_rate` 0 it vanishes. About two thirds of the
  replies fall in such a window because each reply's vitals message
  lifts the still loop: the sky paints 6–7 times a second during the
  sends, twice its still rate. Reworded accordingly:
  - M24 "the page canvases being shown at all: 2.5–3 ms" → **a still
    `bitmaprenderer` canvas** costs 2.5–3 ms (`freeze` is
    `bitmaprenderer`; a still 2d canvas was never run). A 2d canvas
    costs nothing by itself.
  - M25 "it is the back canvas" holds for the placeholders and the still
    `bitmaprenderer` canvas; "what remains for lead 4 is a page-sized
    canvas … part of the text's paint" is withdrawn for the 2d show.
  - M26's two explanations of the remaining 3 ms and M28's "the page's
    3 ms 2d draws and the back canvas leave a slow tenth a screen
    refresh later" → the sky's pictures put the refresh driver on vsync
    for 200 ms; a reply in that window waits a refresh. The lead it
    opens: fewer sky paints near the text (`wx-nolift`, M29c).
- **F3, the strip check on the page path** proves nothing (the sky's
  paints are whole-window commits wherever the canvases sit, so S3 = W
  by construction). The page-path figures stand on the lag after the
  DOM write (as the weather off's; the worst case moves a median 0.5
  ms). M23's and M26's "the strip check holds" are not their proof.
  `frame_rate` 0 with the placeholders was never strip-checked (M29a).
- **F4, M22's wording.** In `xfer` and `post` the text drops to 6 ms,
  stage 94's keep-awake level: taking 2 × 27 MB bitmaps 60 times a
  second puts the processor in its fast state, and that is most of the
  +8 W. "`transferToImageBitmap` costs +8 W (a copy or a fresh
  allocation per frame)" and "drawing costs only +1.7 W" (an unread
  OffscreenCanvas may be drawn lazily) are not shown. The design
  reading stands: no whole-window transfers on a busy sky in Firefox.
- **M28's facts.** 28 runs (the console's 29 counts the profile step);
  the broken run was the ninth (08:03:41, default Firefox quiet `none`),
  not the block's first; M28b ran 08:25–08:30. `frame_rate` 0 keeps its
  line (typed command 6.0–6.2 against 18.5–21.7).
- **M27, not said before:** the balloons hold the output's DOM write
  itself, 10.4–12.6 ms after the send in Firefox (3.3–4.3 without) and
  14.5–16.4 in Chromium (7.4–7.7): 7–9 ms of their cost is in the main
  thread before any paint.
- **Runs:** M21 r1 default Firefox quiet `none` lost 9 replies at its
  start (the cell stands). Two broken runs (M21 r2, M28 r1) share one
  signature (marks 51 s off, replies in a clump) and were found by eye;
  the series lib now marks a run INVALID when more than 5 % of sends
  have no commit, and writes a load line (M29).

### M29, 2026-12-06: the review's checks (r6)

Trial build `trial/95` 2727493a (`s95/dist-t95e`: adds `wx-blur`, the
engine told the window has no focus, as on a second screen: the loop at
12 fps at most). The series lib now writes `load=` and `busy=` (the
busiest process over a second) in every state line and marks a run
INVALID when more than 5 % of its sends have no commit
(`notes/research/latency/nocommit.mjs`; it flags M28's broken run,
63 of 79). Sub-blocks, two shuffled rounds each, tt++ in every round,
N = 80, unprompted text:

- **M29a** (F3): `frame_rate` 0, quiet, `none` with and without the
  strip. **Prediction:** the strip takes away the early commit, and S3
  reads as rule W does with the canvases on the pane (19.5–21): rule W
  was right for `frame_rate` 0.
- **M29b** (F5, no focus): default Firefox and Chromium, quiet and
  busy, `wx-blur` (placeholders) against `wx-page:auto:2d,wx-blur`.
  **Prediction:** without focus the loop is capped at 12, so a busy
  sky stays on the page path: whole-window transfers 12 a second. Firefox
  busy: `auto:2d` +3–5 W over `none` (M22's transfer, at a fifth of its
  rate) and its text 16–19 (every reply in a vsync window, F2), against
  `none` 14–18 (the placeholders warm at 12 fps). Quiet as with focus
  (14–15 against 23–24). Chromium within 1 ms by S3, +1 W busy.
- **M29c** (F2's lead): default Firefox, quiet and mixed, `auto:2d`
  against `auto:2d,wx-nolift`, weather off as the reference.
  **Prediction:** without the lift the quiet sky paints 3 a second
  instead of 6–7, so about a third of the replies (not two thirds) fall
  in a vsync window: quiet 14.5 → 13–13.5, slow tenth unchanged (26–28:
  the window still exists); mixed: the calm the same, the flock
  unchanged.
- **M29d** (F1): Chromium, mixed, `none` against `auto:2d`, two more
  runs each, read by S3. **Prediction:** within 1 ms (the mixed sky's
  page path is the calm, where Chromium is level on quiet skies).
- **M29e** (F5, a real sky): `sky-log-95.mjs`, headless Firefox on the
  trial dev server, `wx-page:auto:2d`, no seed and no `wx-sky`, 10
  minutes each: a clear day, a cloudy day, a clear night, a sunset,
  rain. **Prediction:** clear day and night 80–95 % of the drawn time
  at 12 fps or less (birds and shooting stars the rest), a cloudy day
  the same, the sunset at 30 fps for its minute, rain 0 % (30 fps
  throughout); a switch every one to two minutes on a clear day.
- **M29e, run first (08:49–08:59), and what it adds.** The real sky is
  not the seeded quiet one. Share of the drawn time at 12 fps or less
  (the page path), 10 minutes each, `sky-log-95.mjs`:

  | real sky (headless Firefox, unseeded) | at ≤ 12 fps | switches | rates seen |
  |---|---|---|---|
  | clear day | 71 % | 14 | 3 (settled) 421 s, 60 (birds) 169 s |
  | clear night | 90 % | 62 | **12** 537 s, 60 51 s |
  | after a sunset (`set`) | 91 % | 64 | 12 541 s, 60 47 s |
  | cloudy day | **0.1 %** | 1 | **15** 448 s, 60 139 s |
  | rain | 0.1 % | 1 | 30 466 s, 60 131 s |

  So the night sky stays on the page path at **12** fps (not 3), and a
  cloudy day runs at 15 and never reaches it. Neither was measured. Two
  more sub-blocks, added before the runs:
- **M29g, the night:** `CLOCK=night`, quiet (no daylife; the night
  sky's own drift), default Firefox, `frame_rate` 0, Chromium: `none`,
  `auto:2d`, weather off. **Prediction:** at 12 fps on the page path
  nearly every reply falls in a vsync window (F2): default Firefox
  `auto:2d` 17–20, `none` 20–24 (placeholders at 12 fps, a warmer
  compositor than at 3): a gain of 2–4 ms at most; `frame_rate` 0 level
  with the weather off; +1–2 W (12 whole-window transfers a second).
- **M29h, a cloudy day:** `WEATHER=clouds`, quiet, the three browsers:
  `none` (= `auto:2d`, which shows the placeholders at 15) against
  `wx-page:auto:15:1000:2d` (the threshold at 15). **Prediction:**
  default Firefox `none` 18–22, the page path at 15 fps 17–20, +2 W:
  not worth raising the threshold.

- **M29f** (F3, the switch picture for the 2d show): the M23 capture
  (`cap-95-m23.sh`, grim) with `auto:2d` on a mixed sky, both browsers.
  **Prediction:** no blank or out-of-order frame at a switch.

- **Run:** 08:59–10:23 (`s95/m29a`–`m29d`, `m29g`, `m29h`, `cap29-*`),
  balanced, brightness restored, the load line in every state line
  (nothing above 2 % but the bench). One run INVALID by the new rule:
  M29g r1 `frame_rate` 0 night `none` (55 of 79 sends without a commit,
  the broken-run signature); its cell rests on one run. tt++ through
  MMapper 7.5–8.5. Medians / slow tenth, Firefox by rule W, Chromium by
  S3 (`r6/cells.mjs`), package watts:

  | | state | default Firefox | W | Chromium | W |
  |---|---|---|---|---|---|
  | **a** `frame_rate` 0, quiet | `none` | 20.4–21.0 / 26–28 (S3 9.9–10.3) | 5.5–6.2 | | |
  | | `none`, canvases in the strip | **15.9–16.5** / 19–21 (S3 = W) | 5.1–6.6 | | |
  | **b** no focus, quiet | `none` | 21.7–22.1 / 30–32 | 5.3–5.8 | 13.0–13.7 / 19 | 4.0–4.2 |
  | | `auto:2d` | **14.9–15.8** / 27–28 | 5.6–5.7 | 14.0–14.3 / 20 | 3.9–4.0 |
  | no focus, busy | `none` | 23.3–24.8 / 33 | 6.1–6.4 | 13.7–13.8 / 18 | 4.7 |
  | | `auto:2d` (page path at 12) | 18.9–19.5 / 28 | **7.6–8.0** | **16.4–16.7 / 28.5** | 4.7–4.9 |
  | **c** quiet | `auto:2d` | 14.8–16.0 / 27 | 5.7 | | |
  | | `auto:2d` + `wx-nolift` | 15.0–17.1 / 27–28 | 5.6 | | |
  | mixed | `auto:2d` | 15.6–19.0 / 25 | 7.7–7.8 | | |
  | | `auto:2d` + `wx-nolift` | 17.3–20.4 / 26–27 | 7.6–7.8 | | |
  | | weather off | 11.7–12.1 / 14–16 | 4.2–4.3 | | |
  | **d** mixed (Chromium) | `none` | | | 15.0–16.5 / 21 | 5.3–6.4 |
  | | `auto:2d` | | | 14.8–16.0 / 23–28 | 5.3 |
  | **g** night, quiet (12 fps) | `none` | 19.8–22.6 / 30 | 6.4–6.5 | 13.9–15.2 / 19–22 | 4.8–5.0 |
  | | `auto:2d` (page path) | 18.6–19.5 / 27–29 | **8.3–8.5** | **17.0–17.4 / 30** | 5.0 |
  | | weather off | 12.1 / 15 | 4.2 | 14.2–14.4 / 20 | 3.5–3.8 |
  | `frame_rate` 0, night | `none` | 20.1 / 24 (one run) | 7.2 | | |
  | | `auto:2d` | **11.0–11.9** / 14–15 | 8.2–8.5 | | |
  | | weather off | 11.8–12.0 / 14 | 4.3–4.4 | | |
  | **h** cloudy day (15 fps) | `none` | 19.6–20.1 / 30–31 | 6.6–6.7 | 15.0 / 19–20 | 5.2 |
  | | `auto:15:2d` (page path at 15) | 17.2–19.7 / 29 | **9.2–9.5** | 14.5–15.6 / 20–21 | 5.2 |
  | `frame_rate` 0, cloudy | `none` | 19.8–20.6 / 26–27 | 6.9–7.1 | | |
  | | `auto:15:2d` | **10.5–10.9** / 13–14 | 9.1–9.2 | | |

  **M29f** (the switch picture, `auto:2d`, mixed sky, a band captured
  by grim at 31–35 a second): Firefox 3,559 frames, Chromium 4,020; 26
  switches each, 21 with a frame captured in the 250 ms after; no
  outlier (a blank or stale frame) near a switch or elsewhere. The only
  blank frames are the 7 s after each run ended (the page closed). The
  6 GB of frames are deleted.

- **Verdicts.**
  - **a: rule W's direction holds for `frame_rate` 0, its level does
    not quite.** With the canvases off the pane the text is at 16, not
    at S3's 10 (so the early commit is the canvases', as in default
    Firefox) and not at rule W's 20.5 either. Read the `frame_rate` 0
    placeholder rows as "16–21, against 12 off": "20 → 12" becomes
    "16–21 → 12". Prediction half right.
  - **b, no focus:** on a quiet sky the gain is the same as with focus
    (22 → 15). On a busy sky the trial's rule (the loop's rate, capped
    at 12 without focus) puts the page path on at 12 fps: default
    Firefox 24 → 19 but +1.5 W, Chromium 13.7 → 16.5 with a slow tenth
    18 → 28.5. Prediction right for Firefox, wrong for Chromium (it
    loses).
  - **c, `wx-nolift`: no gain** (quiet 14.8–16.0 against 15.0–17.1,
    mixed worse). Prediction wrong; not adopted. F2's vsync windows are
    not mainly the lifted frames.
  - **d:** Chromium mixed, median level (14.8–16.0 against 15.0–16.5),
    the slow tenth 2–7 ms worse on the page path (as r6 found on quiet
    skies).
  - **e (above):** the real clear day is still 71 % of the drawn time;
    night and cloudy skies drift at 12 and 15.
  - **g, night (12 fps):** the page path gives default Firefox 1–3 ms
    for +2 W, costs Chromium 2–3 ms and 10 ms of slow tenth; only
    `frame_rate` 0 gains much (20 → 11.5). **h, cloudy (15 fps):** the
    same picture (default Firefox −1 at +2.7 W; `frame_rate` 0 −9.5 at
    +2.2 W; Chromium level). Predictions right for default Firefox and
    the watts, wrong for `frame_rate` 0 (it gains, as on a still sky:
    with `frame_rate` 0 there is no vsync window).
  - **f:** no blank or stale frame at a switch with the 2d show.
- **What it changes in the build** (`feat/95-weather-frames` 6a77577b,
  ADR 0194): the page path follows **the sky's content rate**, not the
  loop's: only while the content is still (FPS_STILL, the settled day
  sky), and the content's rate is taken before the focus cap. A night
  or cloudy sky, any moving mix value, and a busy sky without focus stay
  on the placeholders. That keeps every gain default Firefox has (the
  still day sky, with or without focus) at no cost in watts or to
  Chromium; it gives up `frame_rate` 0's gain at night and on cloudy
  days (20 → 11, at +1–2 W): **an open choice for the owner** (below).
  Unit tests for the drifting sky and the busy sky without focus; the
  e2e no longer waits for the way back after rain (the content stays at
  12 or faster for minutes after it).

### M30, 2026-12-06: the final series, the built change against main

Two production builds that differ only by the change: `s95/dist-m95`
(branch `bench/95-main` = `main` + a bench-only commit) and
`s95/dist-f95` (`bench/95-feat` = `feat/95-weather-frames` 6a77577b +
the same commit). The bench commit (`src/weather/worker/bench95.ts`,
never merged) gives a build without trial flags the controlled sky
(`wx-sky`, `wx-seed` in `localStorage['wc-trial']`, as the trial) and
the worker's counters for the verify line (frames by rate, frames on the
page path). `git diff bench/95-main bench/95-feat -- src` is the change
alone. The verify line now counts the placeholders' class too (the
built page names them `wc-weather-ph`). Scenes as M26: unprompted (u)
and typed command (c); quiet, busy and mixed skies; default Firefox,
`frame_rate` 0, Chromium; the weather off on both builds; tt++ in every
round. Order ABBA by build (`m30-m` r1, `m30-f` r1, `m30-f` r2,
`m30-m` r2), each invocation shuffled; about 110 minutes.

- **Prediction** (from M26 and M29, the content rule changes nothing on
  these seeded day skies): default Firefox unprompted quiet 23–25 → 14–15
  / slow tenth 32 → 26–28, mixed 20–21 → 16–18, busy level (16–18);
  `frame_rate` 0 quiet 20 → 12 and mixed 17 → 12.5–13; typed command
  `frame_rate` 0 quiet 19–20 → 14, default Firefox level (24–26).
  Chromium (S3): median within 0.5 ms quiet and busy, mixed within 1.5,
  the slow tenth 2–3 ms worse on quiet. Weather off identical on the two
  builds. Watts +0.3–0.7 on quiet and mixed, none busy.

- **Run:** 10:43–12:34, 104 runs, none INVALID (the new rule, the load
  line clean), balanced, brightness restored. Verify: every built-build
  run on a quiet or mixed sky ended on the page path, every busy one on
  the placeholders. tt++ through MMapper 7.9–8.6 / 12–13 (u), 6.9–8.4 /
  12–13 (c). The numbers file: `notes/research/latency/review/r6-numbers.json`
  (`review/scripts/r6/m30numbers.mjs`; Firefox by rule W, Chromium by
  S3). Pooled median / slow tenth over the two runs, main → built:

  | unprompted text | quiet | mixed | busy | weather off |
  |---|---|---|---|---|
  | default Firefox | 23.0 / 31.6 → **15.3 / 26.6** | 20.9 / 31.3 → **17.7 / 26.1** | 17.3 / 23.9 → 19.3 / 25.1 | 11.6 / 14.2 → 12.4 / 16.2 |
  | `frame_rate` 0 | 20.6 / 27.1 → **11.9 / 14.7** | 17.2 / 24.4 → **12.5 / 16.8** | 12.9 / 18.2 → 9.8 / 14.9 | 11.9 / 13.9 → 12.0 / 14.0 |
  | Chromium | 13.9 / 18.3 → 15.0 / 21.7 | 15.5 / 22.9 → 15.5 / 23.4 | 21.4 / 29.8 → 23.2 / 30.8 | 14.4 / 20.7 → 13.8 / 19.0 |

  | typed command | quiet | mixed | busy | weather off |
  |---|---|---|---|---|
  | default Firefox | 26.9 / 35.3 → **22.5 / 32.1** | 23.0 / 34.3 → 21.2 / 30.8 | 21.4 / 31.7 → 20.3 / 29.7 | 25.4 / 35.4 → 25.1 / 34.6 |
  | `frame_rate` 0 | 20.0 / 26.8 → **13.2 / 16.4** | 16.5 / 25.9 → **12.8 / 16.9** | 10.5 / 14.8 → 11.1 / 15.2 | 13.4 / 16.9 → 14.0 / 16.6 |
  | Chromium | 17.8 / 30.1 → 18.1 / 29.6 | 19.5 / 29.9 → 18.1 / 31.3 | 24.4 / 32.4 → 22.8 / 31.5 | 23.1 / 35.1 → 21.8 / 33.9 |

  Package watts, main → built: default Firefox quiet 5.0–5.1 → 5.4,
  mixed 7.3–7.5 → 7.6–8.4, busy level (10–11); `frame_rate` 0 quiet
  5.1–5.2 → 5.3–5.4; Chromium quiet 4.1–4.2 → 3.8, mixed and busy level.
- **Verdict: the prediction held for Firefox; Chromium is about 1 ms
  later on a quiet sky.**
  - Default Firefox: unprompted −7.7 ms on a quiet sky (one built run
    17.3, the other 14.0: wider than M26's), −3.2 on a mixed one; the
    slow tenth −5. After a typed command −4.4 on a quiet sky (predicted
    level): the weather on is now ahead of the weather off there (22.5
    against 25.1), as the weather's placeholders had added their own
    vsync to the command's.
  - `frame_rate` 0: the weather now costs nothing on a quiet or mixed
    sky, unprompted or typed (11.9–13.2 against 12.0–14.0 off).
  - Busy sky: both builds show the placeholders; default Firefox +2.0
    and Chromium +1.8 are the same path on both builds (as the weather
    off's 0.6–0.8 between the builds): the spread between blocks for one
    state (r6: 1–2 ms), not the change. Not claimed either way.
  - Chromium: quiet +1.1 ms median and +3.4 slow tenth (as r6 and M29d:
    the page path costs Chromium a little); mixed level; typed level.
    **"Chromium no slower" is not met on a quiet sky.** Avoiding it would
    take browser detection (rejected in ADR 0190 §4) or a Firefox-only
    path: the owner's choice (test guide).
  - Watts: +0.3 on a quiet sky, +0.3–0.9 mixed, none busy.

## Test guide (owner)

The change is invisible by design: the sky looks the same; only the
text comes sooner while the sky is still. What to try:

1. **Open** the dev server on 5173 (it picks up `main`; restart it if it
   was started before today, see CLAUDE.md), weather on (the default),
   a clear day. Play as usual for a while: does anything in the sky
   flicker, jump, go blank or freeze for a moment, especially when birds
   come and go or rain starts and stops (the switch between the two
   paths)? Same in Chromium. Same with balloons flying.
2. **Feel** in default Firefox, a still day sky: text should arrive
   about as with the weather off (M30: 23 → 15 ms; with
   `layout.frame_rate` 0, 21 → 12, level with the weather off).
3. **Read** `public/latency.html` (chart 3, the weather) and About's
   RESPONSE TIME: still working material, not published.

Decisions wanted:

- **Chromium is about 1 ms later on a still sky** (slow tenth +3).
  Accept it (one path for every browser, as ADR 0190), or ask for a
  Firefox-only path (browser detection, two paths to test)?
- **Night and cloudy skies** (drifting at 12–15 fps, 90 % of a night)
  stay on the old path: the page path there would give `frame_rate` 0
  about 9 ms (20 → 11) but default Firefox only 1–3 ms, for +2 to +2.7 W
  and 2–3 ms in Chromium (M29g/h). Keep as built (no extra power), or
  take the gain for `frame_rate` 0 users?
- **The balloons** cost the text more than the weather did: 28–30 ms in
  default Firefox with 2–3 balloons up, and they delay the output's DOM
  write itself by 7–9 ms in both browsers (M27, r6). Next stage?

## Feedback

**The owner, 2026-12-06, after the pass:**

1. Chromium about 1 ms later on a still sky: accepted (one path for
   every browser).
2. Night and cloudy skies: lean towards taking the page path there.
   One path that gives the best figures (Firefox with
   `layout.frame_rate` 0) matters most, as long as Chromium stays
   acceptable. To be built and measured in stage 96, with its cost in
   watts and to Chromium in front of the owner.
3. Next pass: night and cloudy skies, and the balloons
   (`docs/stages/96-night-clouds-and-balloons.md`), worked as this
   one.
