# Stage 93: Improve the response time

**Status: In progress** (started 2026-12-04).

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
- [ ] M3: flush in the message task (verified) and follow-up trials
- [ ] M4: idea 12 and the Enter path
- [ ] M5: confirmation series
- [ ] Method review
- [ ] Build what held (tests, ADR)
- [ ] M6: final check
- [ ] `webcockpit-ideas.md` current; README section for stage 93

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

## Dead ends (do not try again)

| What | Numbers | Why it is closed |
|---|---|---|
| The output flush in the message task instead of the animation frame (idea 5), also with the side panes' renders | M3, verified active, two rounds: Firefox 26.2–26.4 against 26.1–26.3; `frame_rate` 0 7.2–7.3 against 7.3–7.4; Chromium 9.4–9.6 against 9.7–10.0 (p90 12.5–13.0 against 13.5–14.7) | The page paints in an immediate refresh tick about 1 ms after the message either way; the DOM change is 0.6 ms earlier and the picture is not. Chromium's 0.3 ms is inside the run-to-run spread |
| `will-change: transform` on the map's canvas; `contain: strict` on the map pane | M3: 26.3 and 26.2–26.3 against 26.2 | The canvas still sends its image-bridge update with every paint |

## Test guide (owner)

Written when something has been built.

## Feedback
