# Stage 93: Improve the response time

**Status: Done** (2026-12-05; continued in stage 94). ADR 0190, 0191, 0192.

## Goal

Investigate the improvement paths found by the latency study
(`notes/research/latency/webcockpit-ideas.md`) and others that turn up,
and make WebCockpit show text sooner where it can. Nothing is called an
improvement before an independent method reviewer has read the data.

Start (still page, reply arrived → the picture with the text handed over,
typical / slowest tenth, README §7): tt++ in kitty 7.4 / 11.5 ms; Firefox
as installed 23–31 / 35; Chromium 14–22 / 20–35; Firefox with
`layout.frame_rate` 0 12–14 / 14–17.

Out of scope: `public/latency.html` and About's `RESPONSE TIME` section
(not published, not polished; probably rewritten when the numbers have
landed). Nothing is released or pushed without the owner's word.

## Method (fixed for the whole stage)

- **The scene:** still page (weather and caret blink off),
  `WC_GMCP=vitals`, unprompted text and, for the command path,
  `WC_LOOP=1 WC_DELAY=45 WC_JITTER=15`. 120 sends a run, 15 warm.
- **The number:** reply arrived → the commit whose damage covers
  `.wc-output` (`review/scripts/r5text.mjs`, rule T), never the first
  commit after the DOM mark. Median / p90.
- **Every hypothesis:** its prediction is written in the log below before
  the run; before and after on the same scene, at least two runs per state
  in alternating or shuffled order.
- **A trial switch counts only if the page says it is on:** the run's
  header carries `verify=` read back from the page.
- **Promising changes** are also measured on the default page (weather
  on), with kitty as the control in the same series.
- **Trials are temporary** (a trial branch, switches read from
  `localStorage`). What holds is built properly by a build agent with
  tests and an ADR. What does not hold is written here with its numbers.
- **The machine:** untouched, an empty workspace, mains, unlocked; no
  heavy work while measuring. The series script refuses to start
  otherwise, and saves and restores the screen brightness by value
  (`~/.cache/webcockpit-latency/brightness.saved`).
- **Tools:** `notes/research/latency/commit-bench.mjs`,
  `series-93-*.sh`; dumps in `~/.cache/webcockpit-latency/s93/`; the
  production build for the bench served on 5412. Never port 5173.

## Plan

| Block | What | Untouched time |
|---|---|---|
| Prep | Bench: a DOM mark from `.wc-output`, `verify=`, a profiler switch, pane switches, the series script; production build | none |
| M1 | Idea 9, steps 1–3: panes on, all off, one off at a time; Firefox, Firefox `frame_rate` 0; Chromium on/off; kitty. Both DOM marks in every run | about 45 min |
| M2 | Idea 9, step 4: Firefox Profiler on one reply (panes on and off) and on Enter → reply | about 15 min |
| M3 | Idea 9, step 5: the text flush in the message task, verified; then what M1 and M2 point at (panes a frame after the text, panes in the first paint, the scroll in the append's task) | about 60 min |
| M4 | Idea 12 (a compositor-only animation; weather on and off with the best change) and idea 6 (the Enter path) | about 45 min |
| M5 | Confirmation: what held, together, production build against today's; still page and default page; three browsers and kitty; both scenes | about 45 min |
| Review | An independent method reviewer reads data and conclusions | none |
| Build | A build agent builds what held, with tests and an ADR | none |
| M6 | The same scenes on the built change | about 20 min |

Ideas 1, 2, 4, 7 and 11 follow in the order the data gives.

## Tasks

- [x] Prep: bench marks, verification, profiler, pane switches, series script
- [x] M1: panes on / off / one at a time
- [x] M2: Firefox Profiler
- [x] M3: flush in the message task (verified) and follow-up trials
- [x] M4: the map without the placeholder canvas; idea 12's probe
- [x] M5: `map-2d` when the map moves, three browsers, both scenes
- [x] Method review (`review/r3-method.md`); M6 for its required runs
- [x] Build what held (tests, ADR 0190)
- [x] M7: final check, on a machine at rest
- [x] `webcockpit-ideas.md` current; README section for stage 93
- [x] The survey of what paints at rest; ADR 0191 built (blink off by
      default, the ring and the stones in coarse steps)
- [x] M8: tt++ and Mudlet through MMapper
- [x] M9: the page's states on the final build; M10: the power profile
- [x] Method review of M7–M10 (`review/r4-method.md`)
- [x] Full e2e on `main` (2395 passed; 13 failed under load, 11 passed
      alone, 2 were one old test of the ring, adapted)
- [x] The report rewritten from the reviewed numbers, charts as PNG,
      About's section (ADR 0192)
- [x] The owner's testing and decisions (see Feedback)

## Trial log

One entry per trial: date, hypothesis, prediction (written before the
run), states and runs, result (median / p90), verdict.

### M1, 2026-12-04 18:57–19:35: which pane (idea 9, steps 1–3)

- **Hypothesis:** a side pane's update with the reply costs default
  Firefox about 25 ms. **Prediction** (r2-method, round 3): all panes off
  gives about 8 / 10 ms; the `.wc-output` mark comes a refresh after the
  first DOM mark in default Firefox.
- **Runs:** 30 × 120 sends, two rounds in shuffled order, production
  build `dist-base` (35e9268a), still page, unprompted, `WC_GMCP=vitals`.
  Mains, unlocked, no run invalid; every run's `verify=` showed the pane
  state. Raw: `~/.cache/webcockpit-latency/s93/m1.txt`, dumps in `m1/`.
- **Result,** reply → the commit with the text, median / p90 ms, round 1,
  round 2:

  | Panes | Firefox | Firefox `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | all on | 26.2 / 27.0, 26.2 / 29.3 | 7.2 / 8.0, 7.1 / 8.1 | 9.7 / 12.8, 9.5 / 13.2 |
  | all off | 3.6 / 4.0, 3.7 / 4.2 | 4.2 / 4.8, 4.2 / 4.8 | 7.9 / 10.3, 7.9 / 10.3 |
  | map off | **6.5 / 7.4, 6.7 / 7.6** | 6.8 / 7.7, 7.2 / 7.9 | |
  | character off | 25.6 / 26.9, 25.5 / 26.3 | 5.6 / 6.1, 5.6 / 6.3 | |
  | group off | 26.1 / 27.0, 26.1 / 27.0 | 6.6 / 7.6, 6.9 / 7.6 | |
  | comm off | 26.1 / 26.7, 26.1 / 27.0 | 6.9 / 7.9, 7.0 / 7.9 | |

  kitty + tt++ in the same series: 6.8 / 10.7, 5.8 / 10.4.
- **Verdict:** the map pane alone costs default Firefox about 20 ms per
  reply, although no reply moved the map. The other three panes cost
  nothing there. Without the map pane default Firefox is level with kitty
  in the median and ahead in the slow tenth. The second half of the
  prediction was wrong: the `.wc-output` mark comes 0.8 ms after the first
  DOM mark (1.6 against 0.8 ms after the message), not a refresh later;
  the wait is after the text is in the DOM.
- **Also seen:** with `frame_rate` 0 the panes cost 3 ms together, half of
  it the character pane (7.2 → 5.6); the map pane costs nothing there.
  Chromium: 1.7 ms for all four. The all-on figure is 26 ms here against
  31 in round 3, which ran on the dev server (a production build has no
  `window.__wc`; round 3's `WC_SETUP` only worked on 5413).

### M2, 2026-12-04 19:35–19:38: Firefox Profiler (idea 9, step 4)

- Three recordings of 30 sends, default Firefox, still page: all panes on,
  map off, and Enter → reply with all on
  (`~/.cache/webcockpit-latency/s93/m2/*.profile.json`).
- The profiler does not move the number: 25.9 with it against 26.2 (all
  on), 7.3 against 6.6 (map off), first-commit rule.
- **Reading** (markers; native stacks were not symbolicated, the worker
  thread not recorded). The page's side is the same with and without the
  map: message 0.3 ms, an immediate refresh tick at 1.2 ms (rAF, style,
  layout, paint, 4 ms), the display list with the compositor at 5.4 ms.
  The 20 ms are in the parent's compositor:
  - With the map on, every paint of the page comes with an
    `ImageBridgeTransaction` (412 in the recording, 0 with the map off;
    one per `ForwardDPTransaction`). Within 0.1 ms of it a
    `CompositeToTarget` runs before the scene is built and is skipped
    (`SkippedComposite`, "No reason to generate frame": 35 against 0).
  - That used up the compositor's one composite outside vsync. The real
    one waits for the first `VsyncTimestamp` after idle, a median of 18 ms
    later (the vsync source starts cold), and the commit leaves at 25.9.
  - With the map off the first composite comes after the scene build and
    runs at once: commit at 7.3 ms.
  - The map's worker draws nothing per reply (no `Worker.postMessage`, no
    map-rectangle commits). The canvas being in the page is enough.
  - Enter → reply: the same skip happens at the `l` key's paint (the key's
    picture leaves 25 ms after the key, the echo 37 ms after Enter). When
    the reply comes the compositor is still on vsync, so the text takes
    the vsync after its paint: 20–24 ms.
  - Nothing ticks between replies; vsync runs about 200 ms after each
    composite and stops.
  - Also: every text paint damages the whole window and rasterises an SVG
    data-URI image 8 times (blob images).
- **Reading of the code** (trial agent): a text line, a room name, a
  prompt and Char.Vitals never reach the map's worker (only a move
  failure line, the map's GMCP packages and each sent command do), so the
  bench's unprompted reply posts and draws nothing there.

### M3, 2026-12-04 19:44: the canvas, and the flush in the message task

Trial build `dist-trial1` (branch `trial/93-map`, cec00e53; without flags
it is `main`), all panes on, still page, unprompted, two shuffled rounds.

- **Hypothesis A:** the map's canvas as an item of the page's display
  list is what sends the image-bridge update. **Predictions:** canvas
  `display:none` and `visibility:hidden` give the map-off figure (about
  6.5 / 7.5 in default Firefox); `will-change: transform` on the canvas
  and `contain: strict` on the pane leave it at 26 (unknown, a guess);
  base is 26 as in M1.
- **Hypothesis B (idea 5, redone verified):** the output flush in the
  message task (`out-task`), and the side panes too (`out+panes`).
  **Predictions:** default Firefox unchanged (the wait is in the
  compositor); `frame_rate` 0 and Chromium at most 1 ms sooner.
- **Runs:** 28 × 120 sends, 19:44–20:20, mains, unlocked, none invalid;
  every flag read back from the page (`verify=`), and the page's own
  counters: the map's worker drew 0 frames in 120 replies in every run.
  Raw: `~/.cache/webcockpit-latency/s93/m3.txt`, dumps in `m3/`.
- **Result,** reply → the commit with the text, median / p90 ms, round 1,
  round 2:

  | State | Firefox | Firefox `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | base | 26.1 / 26.9, 26.3 / 28.7 | 7.4 / 8.1, 7.3 / 8.1 | 9.7 / 13.5, 10.0 / 14.7 |
  | `out-task` | 26.2 / 27.2, 26.3 / 27.2 | 7.3 / 8.2, 7.2 / 8.3 | 9.5 / 12.5, 9.4 / 13.0 |
  | `out+panes` | 26.4 / 27.6, 26.2 / 26.8 | 7.3 / 8.1, 7.2 / 8.2 | 9.5 / 13.0, 9.6 / 12.7 |
  | canvas `visibility:hidden` | **6.5 / 7.5, 6.7 / 7.4** | | |
  | canvas `display:none` | **7.1 / 7.9, 6.8 / 7.6** | | |
  | canvas `will-change:transform` | 26.3 / 27.3, 26.3 / 27.3 | | |
  | pane `contain:strict` | 26.2 / 27.0, 26.3 / 27.5 | | |

  kitty + tt++: 6.7 / 10.8, 6.7 / 10.5.
- **Verdict A: confirmed.** The canvas being painted is the cost; a
  hidden canvas gives the map-off figure. A layer of its own or
  containment does not help. Next: show the map by a path without the
  placeholder canvas (trial build 2).
- **Verdict B: no gain, closed.** The flush in the message task was
  active (the flag read back; the `.wc-output` mark came 1.0 ms after the
  message instead of 1.6) and moved no picture: the earlier mark is eaten
  by the same paint. See "Dead ends".

### M4, 2026-12-04 20:29: the map without the placeholder canvas

Trial build 2 (`dist-trial2`, trial/93-map 518bb46d). The worker draws as
today into a canvas of its own and hands each finished frame to the page:
`map-bitmap` (a `bitmaprenderer` canvas), `map-2d` (a 2D canvas),
`map-img` (PNG into an `<img>`, a diagnostic), `map-mainwebgl` (WebGL on
the page's own canvas, no worker). Checked pixel-identical to the base in
headless Firefox at DPR 1. Scenes: still page unprompted, still page after
a command, the default page unprompted. Also `warm`: one compositor-only
animation kept alive (idea 12's probe). 44 runs, two shuffled rounds.

- **Hypothesis:** only a canvas whose frames come from another thread (a
  placeholder of an OffscreenCanvas) rides the image bridge.
  **Predictions:** default Firefox, still page, unprompted: `map-bitmap`
  and `map-img` about 6.5–7 (the map-off figure); `map-2d` uncertain
  (Firefox's accelerated 2D canvas may use the same path), `map-mainwebgl`
  stays at 26. After a command: base about 23–24, `map-bitmap` at best
  the map-off figure for that scene (measured here as `c map-off`),
  guessed 12–20. `frame_rate` 0 and Chromium: no change. `warm`: 10–16
  (the text takes the next vsync instead of a cold start). Default page:
  no change with `map-bitmap` (the weather's two canvases are placeholders
  too and animate).
- **Runs:** 44 × 120 sends, 20:29–21:25, mains, unlocked, none invalid,
  flags read back. Raw: `~/.cache/webcockpit-latency/s93/m4.txt`, `m4/`.
- **Result,** reply → the commit with the text, median / p90 ms, round 1,
  round 2. Still page, unprompted:

  | Map shown by | Firefox | Firefox `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | base (placeholder of the worker's canvas) | 26.4 / 27.3, 26.3 / 27.6 | 7.3 / 8.1, 7.3 / 8.1 | 9.4 / 13.9, 10.0 / 13.8 |
  | `map-2d` | **6.8 / 7.8, 6.8 / 7.7** | 7.3 / 8.2, 7.3 / 8.3 | 10.0 / 13.6, 9.5 / 13.6 |
  | `map-bitmap` | 8.7 / 9.6, 8.8 / 9.7 | 9.3 / 10.4, 9.3 / 10.4 | 9.4 / 13.7, 9.4 / 12.8 |
  | `map-img` | 6.7 / 7.6, 6.7 / 7.7 | | |
  | `map-mainwebgl` | 6.8 / 7.7, 6.7 / 7.9 | | |
  | base + `warm` | 28.1 / 34.2, 27.3 / 33.9 | | |

  Still page, after a command (default Firefox; key → the text's commit
  minus the server's wait in brackets): base 18.9 / 30.5, 17.4 / 30.5
  (19.5, 18.0); map pane off 18.9 / 31.6, 17.6 / 31.7 (19.7, 18.4);
  `map-2d` 19.7 / 32.7, 20.4 / 31.6 (20.3, 20.9); `map-bitmap`
  20.3 / 29.7, 19.4 / 32.0 (21.2, 20.6). kitty: 5.9 / 9.8, 6.6 / 9.9
  (12.0, 11.2); unprompted 6.0 / 9.8, 6.5 / 10.5.

  Default page (weather and blink on), unprompted, rule T (20–38 % of
  first commits are not the text's): Firefox base 13.8 / 20.8,
  16.4 / 21.8; `map-bitmap` 17.5 / 24.6, 16.4 / 23.2. `frame_rate` 0:
  base 12.1 / 17.3, 11.7 / 17.1; `map-bitmap` 13.3 / 17.0, 15.8 / 17.2.
- **Verdict:**
  - **`map-2d` holds for unprompted text on a still page: 26.3 → 6.8 ms
    in default Firefox,** the map-off figure, level with kitty's median
    and ahead in the slow tenth. Nothing changes for `frame_rate` 0 or
    Chromium.
  - The hypothesis was too wide: WebGL on the page's own canvas
    (`map-mainwebgl`) is as fast. Only the placeholder of a worker's
    canvas costs. `map-bitmap` is 2 ms slower than `map-2d` in both
    Firefox configurations: not the way.
  - **After a command the map does not matter:** base, map off and both
    trial paths are within the run-to-run spread (17.4–20.4). The key's
    own picture puts the compositor on vsync (it stays there about
    200 ms), and the reply takes the vsync after its paint. The profile's
    "the skip happens at the key" was true and beside the point.
  - **The default page does not gain** (as predicted): the weather keeps
    the compositor on vsync whatever the map does.
  - **`warm` is worse** (prediction wrong): 27–28 ms. On vsync the page's
    tick waits for a vsync (the DOM mark comes 9–10 ms after the message
    instead of 0.8) and the composite takes the one after. So a still
    page that composites at once is the fast state, and anything that
    keeps frames coming (weather, the caret's blink?) costs default
    Firefox 7–10 ms on unprompted text. Idea 12 is answered by this: once
    the map's canvas is fixed the still page is the faster one.

### M5, 2026-12-04 21:27: `map-2d` when the map moves, and after a command

- **Question:** does `map-2d` hold when the reply moves the map (the
  worker's frame now reaches the page by a message and is painted by the
  page), in all three browsers, unprompted and after a command?
- **Predictions:** still page, unprompted, map moves: default Firefox
  26–27 → 8–10; `frame_rate` 0 and Chromium within 1 ms of the base.
  After a command (text only, map moves): no difference in any browser.
  Default page: no difference. The character card's noise texture off:
  0.5–1 ms sooner at most.
- **Runs:** 52 × 120 sends, 21:27–22:35, mains, unlocked, none invalid,
  flags read back; the worker drew one frame per reply in the map scenes
  (121–122 frames in both builds). Raw:
  `~/.cache/webcockpit-latency/s93/m5.txt`, `m5/`.
- **Result,** reply → the commit with the text (rule T), median / p90 ms,
  round 1, round 2:

  | Scene | | Firefox | Firefox `frame_rate` 0 | Chromium |
  |---|---|---|---|---|
  | Still, unprompted, map moves | base | 26.2 / 26.9, 26.3 / 27.2 | 9.6 / 10.1, 9.8 / 10.3 | 11.6 / 15.4, 11.5 / 17.4 |
  | | `map-2d` | **7.4 / 8.4, 7.4 / 8.5** | 8.0 / 8.9, 8.0 / 8.9 | 9.5 / 13.3, 10.3 / 13.8 |
  | Still, after a command, map moves | base | 20.7 / 33.0, 20.0 / 31.5 | 8.4 / 9.3, 8.4 / 9.1 | 15.2 / 25.4, 15.5 / 26.2 |
  | | `map-2d` | 18.9 / 31.3, 18.7 / 30.9 | 7.0 / 7.9, 7.1 / 8.2 | 14.2 / 23.8, 13.6 / 24.2 |
  | Still, after a command, text only | base | 16.3 / 31.5, 19.5 / 31.9 | 6.3 / 7.1, 6.4 / 7.2 | 13.3 / 22.8, 13.2 / 24.8 |
  | | `map-2d` | 18.5 / 32.0, 17.1 / 32.1 | 6.5 / 7.3, 6.3 / 7.3 | 13.7 / 24.5, 13.3 / 25.6 |
  | Default page, unprompted, map moves | base | 14.6 / 23.4, 17.1 / 23.6 | | 12.4 / 17.0, 12.5 / 19.5 |
  | | `map-2d` | 15.1 / 21.7, 16.7 / 23.6 | | 10.0 / 16.1, 9.1 / 16.1 |

  Still, unprompted, text only, default Firefox: `map-2d` 6.8 / 7.6,
  6.6 / 7.7; the same with the character card's noise texture off
  6.8 / 7.8, 6.8 / 7.8. kitty: unprompted 6.6 / 10.6, 6.1 / 10.7; after
  a command 5.8 / 10.2, 5.7 / 9.7 (key → picture minus the wait 11.1,
  10.8).
- **Verdict (before the method review):**
  - `map-2d` holds when the map moves: default Firefox 26.3 → 7.4 for
    unprompted text on a still page.
  - Where the map moves, `map-2d` is also 1.4–1.8 ms sooner in
    `frame_rate` 0 (both scenes) and about 1–3 ms sooner in Chromium
    (single runs differ by up to 1 ms): with the base the map's picture
    goes out first and the text in the next commit (the first commit is
    not the text's in 41–97 % of sends); with `map-2d` the first commit
    carries the text.
  - After a command with text only, and on the default page in Firefox:
    no difference, as predicted.
  - No scene is slower with `map-2d` beyond the spread between two runs
    of the same state (Firefox after a command: 16.3 and 19.5 for the
    base alone).
  - The noise texture: no difference. Closed.
  - Not measured: when the map's own picture reaches the screen with
    `map-2d` (one more hop: worker → page → paint), and how smooth a drag
    or zoom of the map is.

### Method review, 2026-12-04 22:40 (`notes/research/latency/review/r3-method.md`)

Every table above reproduces from the dumps. The main result holds. Two
things the log above lacked, both accepted:

- **With `map-2d` the map's own picture comes later; text and map swap
  places.** Unprompted, the map moves (map picture base → `map-2d`):
  default Firefox 4.2 → 42.4 ms, `frame_rate` 0 4.6 → 14.6, Chromium
  5.0 → 19.5. There are still two commits per reply. "Never slower" is
  true for the text only.
- **Rule T is wrong for Firefox after a command, in both arms:** in
  12–20 % of sends it takes a commit within 1 ms of the `.wc-output` mark,
  which is the picture before. With the first output-pane commit at least
  1.5 ms after the mark (rule S2): text only, base 20.9–21.4, `map-2d`
  20.6–22.9, map pane off 21.2–21.6; map moves, base 21.2–22.7, `map-2d`
  19.5–21.1. The command figures printed under M4 and M5 are superseded
  by these; the conclusion (no difference) stands.
- Wording: the mechanism in the compositor is "the profile suggests";
  Chromium's gain is 1–2 ms on a still page in two runs each, the default
  page an indication only; after a command "no difference shown, under
  2 ms either way not excluded"; the gain is the still page's only (blink
  on, weather off: not measured → M6).

### M6, 2026-12-04 22:46: the caret's blink, and the map's own picture

- **R1 (required by the review):** weather off, the caret's blink on,
  default Firefox, text only and map moves, base and `map-2d`.
  **Prediction:** the base stays near 26. With `map-2d` a reply that
  comes within about 200 ms of a blink's paint finds the compositor on
  vsync: median 7–9, p90 20–28.
- **The map's picture with `map-2d`:** the worker draws at once instead
  of in its rAF (`map-2d,map-timeout`). **Prediction:** text unchanged;
  the map's picture sooner in `frame_rate` 0 (14.6 → about 10) and
  Chromium (19.5 → about 12); default Firefox little (42 → 25–42: the
  second paint waits for vsync twice whatever the worker does).
- `verify` now also reads the map canvas back from the page (size,
  drawn pixels, colours) and the count of frames the page received.
- **Runs:** 22 × 120 sends, 22:46–23:13, mains, unlocked, none invalid.
  Raw: `~/.cache/webcockpit-latency/s93/m6.txt`, `m6/`.
- **Result, the caret's blink on** (default Firefox, weather off), reply →
  the commit with the text, median / p90, round 1, round 2:

  | Scene | base | `map-2d` |
  |---|---|---|
  | Unprompted, text only | 14.4 / 26.7, 16.4 / 26.7 | **7.1 / 16.9, 7.2 / 17.8** |
  | Unprompted, map moves | 15.5 / 22.8, 17.6 / 26.7 | **7.8 / 19.6, 8.0 / 17.8** |

  As predicted for `map-2d` (the slow tenth is the replies that come
  just after a blink's paint). The base is faster with the blink on than
  off (14–17 against 26): the blink's paints leave the compositor on
  vsync for a part of the time, and on vsync the base does not pay the
  cold start. kitty in the series: 6.4 / 10.9, 6.4 / 10.4.
- **Result, the worker drawing at once** (`map-2d,map-timeout` against
  `map-2d`; text, then the map's picture, median ms):

  | | `map-2d` | with `map-timeout` |
  |---|---|---|
  | Firefox | 7.2–7.3, map 42.7–42.8 | 7.1–7.2, map 42.8 |
  | Firefox `frame_rate` 0 | 7.9–8.1, map 14.4–14.8 | 7.8, map 13.9–14.3 |
  | Chromium | 10.1–10.2, map 19.1–20.0 | 10.0–10.2, map 19.7–20.3 |

  No gain (prediction right for Firefox, wrong for the other two). The
  map's second paint takes the frames after the text's whatever the
  worker does. Closed.
- **The map is drawn on the page** in the measured window: the canvas read
  back as 1000 × 760 px at 500 CSS px wide (DPR 2), about 5150 colours in
  the sample, 122 frames received for 122 drawn, Firefox and Chromium.

### Owner's direction, 2026-12-04 23:00

"Text is always more important than the map." So the swap (text 26 → 7,
the map's picture 4 → 42 ms in default Firefox) is taken. `map-2d` goes to
a build agent as the one path for every browser: ADR 0190.

### Built, 2026-12-05 00:10: ADR 0190 on `main`

`feat/93-map-frames` merged (6bbfba81): the worker draws into a canvas of
its own and posts each frame as an ImageBitmap; the page draws it on a 2D
canvas. One path for every browser. Unit 6776 passed; map e2e 85 passed;
full e2e 2400 passed, 4 failed under load (none map-related, all passed
alone). Map pixels byte-identical to before in headless Firefox and
Chromium (DPR 1). Not checked: a drag in a real Chromium window; the film
tooling.

### A load nobody saw, found 2026-12-05 00:16

A tab of the owner's own Firefox (another workspace) used a little more
than one processor core from 16:50 on: through M1–M6 and the build's e2e
run. The comparisons inside each series stand (the load was there for
every state, and the base stayed at 26.1–26.4 all evening); the absolute
figures may be touched. The owner let it be closed at 00:30. M7 was
started with it, stopped after 11 runs (kept in `m7-aborted/`, not used;
the owner was also at the keyboard) and started again without it. M7's
base rows say whether the load moved anything.

### Owner's directions for the night, 2026-12-05 00:35

- The caret stops blinking by default, for everybody: existing users are
  moved to off too (read as: the caret as it is, steady; to confirm).
- The weather stays on by default; measure and report what it costs.
- A new report replaces `public/latency.html`, written from scratch:
  the client's response time as it is now (Firefox, Chromium; map,
  weather, blink), against tt++ and Mudlet with and without MMapper.
  About's `RESPONSE TIME` follows it. Charts also as PNG files to share:
  the client against Mudlet and tt++; with and without MMapper; what the
  weather adds.
- Nothing is released or pushed.

### Plan for the night

1. M7: the built change against the build before it (running, no load).
2. MMapper: smoke runs, then M8 (kitty and Mudlet, direct and through
   MMapper, plain text and rooms in XML).
3. Build: the caret's blink off by default with a settings migration
   (tests, ADR 0191); production build `dist-final`.
4. M9, the report series on `dist-final`: three browsers × page states
   (weather, blink, map moving, panes off) × unprompted and after a
   command, with kitty and Mudlet direct and through MMapper in the same
   shuffled series.
5. Method review of M7–M9: the numbers the report may print.
6. The report and About rewritten by a build agent; PNG charts; a reader
   review and a claims check.
7. Session log, handover.

### M7, 2026-12-05 01:10–01:48: the built change, on a machine at rest

Third start (the second ran with the owner at the keyboard on another
workspace, the windows at half width: `m7-aborted2/`, not used; the series
now marks a run invalid when workspace 9 is not the active one). 30 runs,
none invalid, all on workspace 9, the owner's Firefox closed.
`dist-built` (main 6bbfba81) against `dist-base`, one shuffled series.

- **The machine was not the same machine.** Package power per run: M1–M6
  25.8–29.9 W (the owner's tab), M7 4.1 W. On the machine at rest every
  browser figure is about 5 ms higher, kitty's about 1 ms:

  | Still page, unprompted, text only | with the 30 W load (M1–M6) | at rest (M7) |
  |---|---|---|
  | Firefox, before the change | 26.3 / 27.2 | 31.8 / 35.2, 31.5 / 35.3 |
  | Firefox, the change | 6.8 / 7.7 | (run lost), 12.2 / 14.2 |
  | Firefox `frame_rate` 0, the change | 7.3 / 8.2 | 11.8 / 14.7, 11.8 / 13.5 |
  | Chromium, the change | 9.5–10.0 / 13.6 | 14.6 / 18.8, 14.3 / 20.4 |
  | kitty + tt++ | 5.8–6.8 / 10–11 | 7.5 / 11.4, 7.1 / 11.3 |

  The at-rest figures are the afternoon's (round 3: 31.3, 11.7, 14.4,
  kitty 7.4), which were laid to the dev server; they were the quiet
  machine. A busy processor core keeps the machine awake (governor
  `powersave`, `balance_performance`, profile `balanced`), and a browser's
  reply crosses several processes and threads that each have to wake.
- **Result at rest,** reply → the commit with the text, median / p90,
  round 1, round 2:

  | Scene | | Firefox | Firefox `frame_rate` 0 | Chromium |
  |---|---|---|---|---|
  | Unprompted, text only | before | 31.8 / 35.2, 31.5 / 35.3 | | |
  | | built | (lost), 12.2 / 14.2 | 11.8 / 14.7, 11.8 / 13.5 | 14.6 / 18.8, 14.3 / 20.4 |
  | Unprompted, map moves | before | 32.2 / 35.2, 32.5 / 35.5 | 13.4 / 14.8, 13.3 / 16.1 | 15.9 / 21.9, 16.0 / 21.3 |
  | | built | 12.1 / 15.3, 12.2 / 15.6 | 12.7 / 15.6, 13.0 / 15.6 | 14.5 / 19.6, 13.7 / 20.1 |
  | Unprompted, blink on | built | 12.3 / 26.0, 12.3 / 22.1 | | |
  | After a command (rule S2) | built | 26.3 / 34.8, 25.4 / 35.6 | 14.4 / 16.4, 14.6 / 16.8 | 22.9 / 36.0, 21.9 / 32.8 |

  kitty + tt++: 7.5 / 11.4, 7.1 / 11.3. The map canvas read back drawn in
  every built run (Firefox and Chromium, DPR 2).
- **Verdict:**
  - The built change does what the trial did: default Firefox 31.7 → 12.2
    for unprompted text on a still page, with or without the map moving
    (a gain of 19.5 ms, the same as under load: 26.3 → 6.8).
  - **"Level with kitty" does not hold on a machine at rest.** Default
    Firefox with the change is 12.2 against kitty's 7.3: 5 ms behind in
    the median, 3–4 in the slow tenth. `frame_rate` 0 is 11.8, no better
    than default Firefox on a still page now; after a command it is 14.5
    against 26 (and kitty about 7).
  - Every claim of M1–M6 about a difference between two states stands
    (the load was there for both states). Every absolute figure of M1–M6,
    and every comparison with kitty, is for a machine kept awake by other
    work, and is 5 ms too good for a machine doing nothing else.
  - A new lead: what keeps the machine awake is worth 5 ms to a browser.
    The power profile (`performance`) is the obvious thing to measure;
    M9 does.

### What paints on a page at rest (code survey, 2026-12-05 00:50; the owner's question)

Any paint of the page puts Firefox's compositor on vsync for about 200 ms.
On a default desktop page, with nobody typing and no text arriving, three
things painted: the weather outdoors (3 frames a second on a settled
clear day, 12–20 at night, 30–60 in rain and snow; it never idles
outdoors), the caret's blink (2 a second) and the menu bar's day/night
ring (1 a second, for an end that moves 0.1 px a second). In situations:
the character card's stones while a spell counts down (1 a second), the
Spells pane (off by default), the group pane's bars (a 0.4 s transition
after every change, the fight card too), a blinking map mark (15 a
second), the weather's body effect while resting (12 a second). The bench
page had no synced clock and no countdowns, so none of this but the blink
and the weather is in M1–M7. Shares of time on vsync are estimates from
the code, not measured.

### Built, 2026-12-05 02:08: ADR 0191 on `main`

`feat/93-still-page` merged (2b854792): the caret does not blink by
default and existing users are moved to off once (settings version 13;
the owner's decision); the ring is written only when its end has moved
half a px (7–20 writes a minute instead of 60 and 180 rewrites of
unchanged values); the stones' bars move half a px at a time (a 2-minute
timer 13 writes a minute instead of 60). Unit 6790 passed; 11 related e2e
files 142 passed, 2 failed at first and passed alone; a new e2e test that
a page at rest writes nothing but the ring's steps. Full e2e not run yet.
Left for the owner: the group pane's bar transition (visible if removed).
Production build for the report series: `dist-final`.

### M8, 2026-12-05: tt++ and Mudlet through MMapper (the owner's question)

Nearly every player of the terminal clients plays through MMapper as a
local proxy. The bench now puts MMapper 26.06.0 (the installed flatpak, a
private copy of the owner's config and map, 30 074 rooms loaded) between
the client and the fake MUME: client → 127.0.0.1:4703 → MMapper → TLS →
the server. Two variants: the same plain text as the direct runs
(`mmapper`), and each reply as a room in MUME's XML with `Event.Moved`,
`Room.Info` and `Char.Vitals`, an adjacent step each time, so MMapper
parses a room and moves its map (`mmapper rooms`; its control with the
same visible text sent plain is `direct rooms`). Smoke runs showed the map
following (MMapper's own `Exits(emulated)` line changes per room).

To keep in mind when reading:
- MMapper's window is on a hidden workspace: its map view is not
  composited. That is MMapper's favourable case; beside the client its
  redraw would compete.
- MMapper 26.06 always speaks TLS to the server, so the MMapper leg
  carries TLS on loopback and the direct runs do not. Real play has TLS
  on both (or WebSocket TLS for the browser).
- Through MMapper the client receives one more line per room (the
  emulated exits).
- In the command scene with rooms the user typed `l` and the server
  answers with a step.

**Predictions:** reply → picture through MMapper, plain: 0.3–1.5 ms later
in the median for both clients, the slow tenth 1–3 ms later; with rooms
1–3 ms later in the median. Key → command at the server: 0.3–1 ms later.

- **Runs:** 40 × 120 sends, 02:11–03:07, the machine at rest (about 3 W),
  none invalid. Raw: `~/.cache/webcockpit-latency/s93/m8.txt`, `m8/`.
  (The bench file was edited by a preparing agent at about 02:12, behind
  new options only; to be checked by the review.)
- **Result,** reply → picture handed over, median / p90 ms, round 1,
  round 2 (the bench's own summary, first commit; right for the
  terminals):

  | | tt++ in kitty | Mudlet |
  |---|---|---|
  | Unprompted, direct | 7.3 / 12.0, 6.8 / 11.6 | 8.7 / 10.7, 8.6 / 10.9 |
  | Unprompted, MMapper | 8.1 / 12.4, 8.8 / 12.6 | 9.1 / 11.2, 9.1 / 11.5 |
  | Unprompted, rooms, direct | 8.4 / 12.0, 7.8 / 11.8 | 8.8 / 10.5, 8.5 / 10.7 |
  | Unprompted, rooms, MMapper | **11.0 / 17.1, 10.4 / 16.7** | **12.3 / 15.5, 12.8 / 16.4** |
  | After a command, direct | 7.1 / 12.0, 8.0 / 11.6 | 8.6 / 10.5, 8.8 / 10.6 |
  | After a command, MMapper | 7.7 / 12.4, 8.5 / 13.3 | 9.0 / 11.4, 8.8 / 11.0 |
  | After a command, rooms, direct | 7.5 / 11.3, 7.1 / 12.1 | 8.6 / 10.7, 8.3 / 10.8 |
  | After a command, rooms, MMapper | **11.0 / 21.8, 12.8 / 20.7** | **12.6 / 16.0, 12.9 / 16.5** |

  Key → command at the server: tt++ 5.5–5.7 direct, 6.0–7.2 through
  MMapper; Mudlet 6.0–6.1 and 6.2–6.3 (XTEST injection). Key → picture
  (with the 45 ms wait): tt++ rooms 56–57 direct, 65.4–65.6 through
  MMapper; Mudlet rooms 57–60 and 64.1–64.4. Browser reference in the
  series (`dist-base`, before ADR 0190, first commit): Firefox
  `frame_rate` 0 11.8 / 14.0 and 12.0 / 13.8 unprompted, 13.5–14.1 after
  a command; Firefox 31.8–32.3 and 24.4–25.2.
- **Verdict (before review):**
  - Plain text through MMapper costs little: 0.3–1.5 ms (as predicted).
  - **A room through MMapper costs 3–5 ms in the median and 5–9 ms in
    the slow tenth** (prediction 1–3: too low), with MMapper's window
    not even drawn. The whole trip key → picture is 5–9 ms longer.
  - So for a step or a `look`, tt++ and Mudlet as they are played
    (through MMapper) hand the picture over 10.4–12.9 ms after the reply;
    the client with ADR 0190 on a still page 12.1–12.2 in default Firefox
    (M7, map moving), 12.7–13.0 with `frame_rate` 0, 13.7–14.5 in
    Chromium: level. For text that is not a room (a fight round) the
    terminals keep their lead: 8–9 against 12.
  - After a command with a room: tt++ and Mudlet through MMapper 11–13,
    Firefox `frame_rate` 0 about 14.5, Chromium about 22, default Firefox
    about 26 (M7).

### M9 and M10, 2026-12-05 03:35: the report series, and the power profile

`dist-final` (main 2b854792: ADR 0190 and 0191), the machine at rest, the
game clock seeded (day, to the minute, so the menu bar's ring steps as in
play), the weather pinned by the server's Char.Vitals (clear day; rain).

- **M9:** Firefox, Firefox `frame_rate` 0 and Chromium, all panes on:
  weather on (clear day) × unprompted text, unprompted with the map
  moving, after a command; the same with the weather off; rain; blink on
  (weather off); map pane off; stones counting down (four spells);
  kitty direct, through MMapper and through MMapper with rooms as the
  control. Two shuffled rounds of 37, then one run per page state with
  20 s of nothing, for pictures per second at rest. 84 runs.
- **M10:** the power profile, balanced / performance / balanced /
  performance, 7 runs each (Firefox, `frame_rate` 0, Chromium, kitty;
  weather off). The profile is saved and put back by value.
- **Predictions.** Weather off, as M7: Firefox 12 / 14–15 unprompted,
  25–26 after a command; `frame_rate` 0 12 and 14.5; Chromium 14.5 and
  22. Weather on, clear day (3 frames a second): Firefox unprompted
  15–19; rain 19–24 (always on vsync); Chromium and `frame_rate` 0
  1–3 ms above their weather-off figures. Blink on: median as off, p90
  22–26. Stones: median as off, p90 18–22. The ring's steps: not
  visible in the figures. Performance profile: browsers 2–5 ms sooner,
  kitty under 1 ms.

- **Runs:** M9 84 runs 03:22–05:08, M10 28 runs 05:08–05:46, the machine
  at rest, none invalid; brightness and power profile put back. Raw:
  `~/.cache/webcockpit-latency/s93/m9.txt`, `m10.txt`, dumps `m9/`,
  `m10/`; read with `review/scripts/r7text.mjs` (`m9-r7.txt`, `.json`).
- **M9,** reply → the text's picture (rule S2), median / p90 ms, round 1,
  round 2 (before review):

  | Page state, scene | Firefox | Firefox, `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | Weather off, unprompted text | 12.3 / 15.2, 12.0 / 14.8 | 12.1 / 15.5, 11.8 / 13.9 | 14.5 / 21.9, 14.3 / 20.4 |
  | Weather off, map moves | 13.1 / 16.3, 12.7 / 16.2 | 13.4 / 16.1, 13.3 / 16.1 | 14.5 / 22.9, 14.8 / 20.1 |
  | Weather off, after a command | 25.1 / 34.5, 27.0 / 34.9 | 13.7 / 16.9, 13.7 / 16.1 | 21.6 / 36.0, 21.9 / 32.2 |
  | Weather off, command, map moves | 21.7 / 31.2, 24.5 / 34.6 | | |
  | Blink on | 13.6 / 25.6, 12.7 / 24.2 | 11.9 / 14.8, 11.6 / 14.2 | 13.8 / 21.8, 14.4 / 23.9 |
  | Stones counting | 12.0 / 14.9, 11.9 / 15.5 | 12.2 / 15.1, 12.2 / 15.2 | 14.5 / 20.1, 14.1 / 19.7 |
  | Map pane off | 11.8 / 13.7, 11.8 / 14.6 | 11.9 / 13.9, 11.8 / 13.9 | 14.7 / 20.2, 14.1 / 19.4 |
  | Weather on (clear day), text | 13.2 / 26.0, 13.0 / 27.2 | 9.8 / 12.2, 9.1 / 11.6 | 15.1 / 20.2, 14.2 / 18.9 |
  | Weather on, map moves | 16.4 / 26.5, 17.5 / 27.4 | 11.7 / 14.3, 11.7 / 14.4 | 17.1 / 26.4, 15.0 / 21.8 |
  | Weather on, after a command | 23.8 / 32.2, 24.0 / 33.7 | 7.2 / 12.2, 8.2 / 12.9 | 17.8 / 26.3, 18.4 / 29.6 |
  | Rain, text | 16.9 / 26.7, 14.5 / 25.3 | 7.1 / 12.0, 9.5 / 12.8 | 17.7 / 21.7, 16.7 / 21.4 |

  kitty: 7.5–8.0 / 11.7 direct, 8.1–8.8 / 12.1 through MMapper,
  10.4–11.3 / 15.4 with rooms; after a command 7.1–7.2, 7.8–8.2,
  11.4–12.1 / 17–19 (as M8).
- **M10,** balanced, performance, balanced, performance (weather off):

  | | balanced | performance |
  |---|---|---|
  | Firefox, unprompted | 12.1 / 15.4, 11.9 / 14.9 | **5.8 / 6.8, 5.8 / 6.9** |
  | Firefox, after a command | 25.2 / 35.0, 25.9 / 34.8 | 21.4 / 32.3, 20.9 / 30.9 |
  | Firefox `frame_rate` 0, after a command | 13.9 / 16.8, 14.5 / 16.5 | **5.9 / 6.6, 6.1 / 6.9** |
  | Chromium, unprompted | 14.6 / 21.1, 14.5 / 20.6 | 8.6 / 11.5, 8.6 / 10.8 |
  | Chromium, after a command | 22.5 / 36.5, 22.1 / 35.3 | 12.6 / 24.5, 12.5 / 24.1 |
  | kitty, unprompted | 7.7 / 11.7, 7.1 / 11.5 | 5.6 / 10.4, 6.2 / 10.3 |
  | kitty, after a command | 6.9 / 11.2, 7.3 / 11.3 | 6.3 / 10.0, 5.9 / 10.3 |

  Package power during the sends: 3.6–5.0 W balanced, 5.1–7.2 W
  performance.
- **Verdict (before review):**
  - Stones, the ring's steps and the map pane cost nothing measurable;
    the blink costs default Firefox its slow tenth (25 against 15) and
    nothing with `frame_rate` 0. As predicted.
  - **The weather is not one state.** "Clear day" drew anything from 7
    to 37 pictures a second between runs (the survey said 3). Default
    Firefox: typical +1 ms for text and +4 with the map moving, the slow
    tenth 26–27 against 15 (prediction 15–19 typical: too high for text).
    Chromium +0 to 3.
  - **With `frame_rate` 0 the weather makes text sooner** (9–10 on a
    clear day, 7–9.5 in rain or after a command, against 12–14 with it
    off): prediction wrong in sign. Read with M10 and the busy evening:
    a machine the weather keeps awake answers sooner.
  - **The power profile is the largest lever found** (prediction 2–5 ms:
    too low). On `performance` default Firefox hands unprompted text
    over at 5.8 / 6.9, level with kitty in the same profile (5.6–6.2 /
    10.4), and Firefox with `frame_rate` 0 after a command at 6.0 / 6.8
    against kitty's 5.9–6.3 / 10.2. Chromium gains 6 and 10 ms. Default
    Firefox after a command gains only 4 (the vsync wait stays). The
    cost is 1.5–2.5 W while playing. Whether the page can get the same
    without the profile (keeping a core awake during play) is a new
    lead; so is what the gain is on a desktop computer, which is likely
    awake already.

### Method review of M7–M10, 2026-12-05 (`review/r4-method.md`, `r4-numbers.json`)

All 182 dumps recomputed; M7, M9 and M10 tables reproduce; all findings
accepted. What changes in the verdicts above:

- **Weather rows need rule S3** (the first output commit at least 3.6 ms
  after the DOM mark, 3.8 in Chromium; equal to S2 on a still page): the
  weather's worker commits on its own and S2 took its frames for the
  text's. Default Firefox, clear day, text: 14.7–14.8 (not 13.0–13.2);
  rain 16.6–18.6; `frame_rate` 0 after a command with weather 8.8. The
  weather is two states: a quiet sky (7–10 pictures a second while
  replies come, 3 at rest) and spells of 60 a second that start at a
  different moment in each run. Print ranges, not one figure.
- **"The weather makes text sooner with `frame_rate` 0" is real** (9.4–9.9
  against 11.8–12.1; the page's own DOM mark comes at 1.5–1.9 ms against
  3.7–4.5), and Chromium after a command shows the same sign. The cause
  is not shown: "consistent with a machine kept awake".
- **A room against tt++ through MMapper is not level:** Firefox 12.1–13.1
  against 9.9–11.3, 1–3 ms behind; level with Mudlet through MMapper
  only. MMapper's cost for a room is 2–3.5 ms for tt++ unprompted (3–5
  for Mudlet and for tt++ after a command); plain text about 1 ms for
  tt++, 0–0.5 for Mudlet. After a command, like for like (text),
  `frame_rate` 0 is 5–7 ms behind tt++ through MMapper.
- **M10 is sound.** "Level with tt++ in kitty" under `performance` only
  for plain text, weather off, tt++ direct: default Firefox unprompted
  and `frame_rate` 0 after a command. Nothing else was run under it.
- **At rest** (last 15 s): Firefox with the weather off draws 0.1
  pictures a second; Chromium 1.7 (its own text caret), so "a page at
  rest paints nothing" holds in Firefox only. The 14–26 pictures a
  second of `frame_rate` 0 is one burst at the start, not a rate.
- **The map's own picture at rest:** Firefox 7.7 → 48 ms, `frame_rate` 0
  8.0 → 24, Chromium 8.5 → 25.
- One M7 run was lost without an INVALID mark (noted before).

### The report, 2026-12-05 (ADR 0192)

Rewritten from `review/r4-numbers.json` (no number typed by hand; the
build fails on a claim the review does not carry): `public/latency.html`,
five charts as PNG in `public/latency/`, About's `RESPONSE TIME`. A
reader and claims review (`review/r4-reader.md`) found the numbers right
(54 checked) and the framing in the client's favour in eleven places;
all fixed: the short answer now opens with the page as it first opens
and says that tt++ through MMapper was ahead in every scene on the
balanced profile. The charts' footer prints `mumecockpit.com/latency.html`,
which does not exist until the owner publishes.

## Dead ends (do not try again)

| What | Numbers | Why it is closed |
|---|---|---|
| The output flush in the message task instead of the animation frame (idea 5), also with the side panes' renders | M3, verified active, two rounds: Firefox 26.2–26.4 against 26.1–26.3; `frame_rate` 0 7.2–7.3 against 7.3–7.4; Chromium 9.4–9.6 against 9.7–10.0 (p90 12.5–13.0 against 13.5–14.7) | The page paints in an immediate refresh tick about 1 ms after the message either way; the DOM change is 0.6 ms earlier and the picture is not. Chromium's 0.3 ms is inside the run-to-run spread |
| `will-change: transform` on the map's canvas; `contain: strict` on the map pane | M3: 26.3 and 26.2–26.3 against 26.2 | The canvas still sends its image-bridge update with every paint |
| A compositor-only animation kept alive so the compositor stays on vsync (idea 12's probe) | M4: 28.1 / 34.2, 27.3 / 33.9 against 26.4, 26.3 (and 6.8 with the map's canvas fixed) | On vsync the page's tick and the composite each wait for a vsync |
| The map's frames into a `bitmaprenderer` canvas | M4: 8.7–8.8 against 6.8 for a 2D canvas; `frame_rate` 0 9.3 against 7.3 | 2 ms slower per paint than a 2D canvas in Firefox |
| The character card's noise texture (an SVG data URI the profiler saw rasterised 8 times per text paint) switched off | M5: 6.8 / 7.8, 6.8 / 7.8 against 6.8 / 7.6, 6.6 / 7.7 | No difference |
| With `map-2d`, the worker drawing from a 0 ms timer instead of its rAF, to get the map's picture out sooner | M6: the map's picture 42.8 against 42.7–42.8 (Firefox), 13.9–14.3 against 14.4–14.8 (`frame_rate` 0), 19.7–20.3 against 19.1–20.0 (Chromium) | The wait is the page's second paint, not the worker |

## Test guide (owner)

Nothing is pushed or released. Restart the dev server on 5173 first (it
keeps the version it was started with).

1. **The map in Firefox and in a real Chromium window** (ADR 0190: its
   frames now pass through a 2D canvas). Drag it, zoom it, walk a few
   rooms, resize the pane and the window, switch the look. Wanted: is
   dragging as smooth as before, does the map trail the pointer or a
   step visibly (its own picture now comes about 25 ms after the text,
   about 48 in default Firefox; before 8), any flicker or blank frame at
   a resize?
2. **The caret** stands still by default, for you too (your stored
   setting is moved to off once). Settings → Text input → Cursor blink
   turns it on again and it stays on. Wanted: is a steady beam what you
   meant by "bar utan blink", or did you mean another caret shape?
3. **The clock's ring** in the menu bar now moves in steps of half a
   pixel, and the stones' bars on the Character card too. Wanted: does
   either look different to you?
4. **The report**: `http://localhost:5173/latency.html`, on the computer
   and the phone, and About → `R`. The charts are also PNG files in
   `public/latency/` for sharing. Wanted: tone, length, whether the
   charts say what you want the community to see, and the product name
   (the report says "MUME Cockpit"; the rest of About says WebCockpit).
5. **The power profile**, if you want to feel it: `powerprofilesctl set
   performance` while playing, `balanced` afterwards.

Decisions that are yours:

- Publish the report and the About section, or hold them.
- The power profile is the largest gain found (12 → 6 ms). Should the
  next stage try to get it from the page itself (keep the machine awake
  while a session is live, at 1.5–2.5 W)?
- The weather stays on by default (your decision); in default Firefox
  it costs the slow tenth (26 against 15 ms). A "fast text" preset?
- The group pane's bars animate 0.4 s after every change (not measured;
  visible if removed).
- Rename About to MUME Cockpit throughout?
- The Firefox finding (a worker's canvas delays the page's pictures by a
  refresh) looks worth reporting upstream.

## Feedback

**2026-12-05.** The owner tested on the dev server: the map (1), the
steady caret (2) and the ring and stones (3) look fine. The report was
only skimmed. Direction:

- **Nothing is published; we are not done.** The report, the charts and
  About's section are working material for what comes next.
- More improvements are wanted. The goal: as close as possible to tt++
  through MMapper in every parameter for the text; the map's speed is
  secondary. Investigate every lead that looks worth it: why the weather
  sometimes made text sooner, the power profile, and whether Settings
  can have a "performance mode" beside a normal one.
- Continued as stage 94 (`docs/stages/94-text-as-fast-as-a-terminal.md`).

