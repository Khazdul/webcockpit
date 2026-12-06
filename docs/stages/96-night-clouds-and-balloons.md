# Stage 96: night, clouds and the balloons

Status: Done (2026-12-06). The owner's answers in Feedback; the eye test
of the balloons and the sky carried to stage 97. Follows stage 95
(`95-weather-without-the-delay.md`), whose method, tools, review (r6)
and bench apply.

## Goal

Two things the default page still costs the text after stage 95:

1. **A drifting sky** (night 12 fps, cloudy day 15 fps: 90 % of a clear
   night, nearly all of a cloudy day, M29e) stays on the worker's
   placeholder canvases (ADR 0194's content rule): default Firefox
   19–22 ms, Firefox with `layout.frame_rate` 0 about 20 against 12 with
   the weather off. The owner's direction: the path that gives the best
   figures (Firefox with `frame_rate` 0) matters most, as long as
   Chromium stays acceptable. Take the page path there too, and cut its
   cost in watts.
2. **Flying balloons** (ADR 0159, 0168): with 2–3 up, default Firefox
   shows text at 28–30 ms (12 without), Chromium 15–19 with a slow tenth
   of 28–36 (r6: 27–29.5 by S3); Firefox burns a core and a half
   (12.7–16.6 W); the balloons hold the output's DOM write itself by
   7–9 ms in both browsers (r6). Take that away without making the
   flight less smooth.

## What is known (stage 95)

- **The page path on a drifting sky** (M29g/h, trial `wx-page:auto:2d`
  with the loop-rate rule): `frame_rate` 0 night 20 → 11; default
  Firefox only 1–3 ms (every reply falls in the ~200 ms vsync window
  the sky's own page paints open, r6 F2); Chromium +2–3 ms median, slow
  tenth +10; Firefox +2 to +2.7 W (12–15 whole-window bitmap transfers a
  second: M22 found the transfer and the show cost ~8 + 9 W at 60 a
  second in Firefox; r6 F4: the transfer's own cost is not shown,
  the frequency rose).
- **What could cut the watts:** only the changed area posted (trial
  `wx-page:dirty`; the sun's pulse spoils it on a day sky, but at night
  there is no sun), a smaller picture for a slow drift (`wx-page:scale`:
  visible, pictures for the owner first), a lower drift rate (visible),
  the night's still layers (stars) apart from its moving ones.
- **Chromium** on the page path at 12–15 fps: the slow tenth is the
  concern; "acceptable" is the owner's word: show him the figures.
- **The balloons:** the flight is on the compositor (ADR 0168) but a
  main-thread loop and its raster run per frame; the cure of stage 95
  neither helps nor hurts (M27). A single balloon was not measured
  (M27 flew one every 10 s). The pacing tools:
  `notes/research/balloons/pacing/` (`measure.mjs` with `TRIAL`;
  `compositor.mjs` unverified since stage 79).

## Leads, in order

1. **Night and cloudy on the page path, measured as built:** a trial
   flag that lets ADR 0194's rule take drifting content (12–15 fps) too;
   night (`CLOCK=night`) and cloudy (`WEATHER=clouds`) seeded, three
   browsers, unprompted and typed; watts. The baseline for what follows.
2. **Its watts:** dirty rectangles at night; the stars apart; whatever
   M22-style splitting shows costs the most at 12–15 a second. A visible
   candidate (scale, rate) only with before/after pictures and the
   owner's yes.
3. **Chromium's slow tenth** on the page path: why (S2/S3 per reply),
   and whether something cheap removes it.
4. **The balloons, where the time goes:** one balloon and three, a
   Firefox profile of a flight, the main thread's work per frame, why
   the DOM write is held 7–9 ms (a long task? a style/layout flush per
   frame?).
5. **The balloons' candidates:** whatever 4 points at, measured for the
   text and for the flight's smoothness (headed, on mains, unlocked:
   note `BAT*/status` and `LockedHint`).
6. **Small, open from stage 95:** the series' INVALID rule caught one
   run in M29; a Firefox profile was never taken of the page path.

## Decided by the owner, not to be reopened

- From stage 94/95: no echo held back, no keep-awake worker, no own
  compositor layers in Chromium; the weather on by default; nothing
  pushed, released or published.
- Chromium about 1 ms later on a still sky is accepted; one path for
  every browser (2026-12-06).
- The weather may change a little where needed: before/after pictures
  and the owner's yes before anything visible is built.

## Method

As stage 95 ("Method"; the bench's seeded sky, rule W / S3 after a
strip check, `nocommit.mjs`'s INVALID rule and the load line, two runs
a state ABBA, tt++ through MMapper in every series, the machine at
rest, profile and brightness restored). Trials on `trial/96` from
`trial/95`; the final series on two builds that differ only by the
change (`bench/95-*`'s way). An independent method reviewer (r7)
before anything is called an improvement; a build agent builds what
holds, with tests and an ADR. Wait loops wait on a PID, never on
`pgrep -f` with a pattern their own command line contains (stage 95
lost 80 minutes to that).

## Tasks

- [x] Night and cloudy on the page path, measured (lead 1, M31)
- [x] Its watts cut (lead 2, M36: the copy; nothing visible proposed)
- [x] Chromium's slow tenth looked at (lead 3; not removed)
- [x] The balloons' cost found (lead 4, M32–M34)
- [x] The balloons' candidates measured, smoothness checked (lead 5, M35)
- [x] Reviewed (r7, `review/r7-method.md`; corrections taken above)
- [x] Built (ADR, tests); final series; report data (M37, M37h)
- [x] Full e2e, test guide, session log. Merged 2cb54b32; typecheck
  clean, unit 6841 passed. Full e2e at 5 workers: 2408 passed, 6 failed
  under load (dock-grip, pane-buttons, profile-place ×2, looks-map-tokens,
  still-page). All pass alone; still-page's caret test failed once alone
  in chromium, then passed six times, with the weather off (flaky, not
  this change).

## Trial log

Dumps and builds of this stage: `~/.cache/webcockpit-latency/s96/`
(series run with `S93=…/s96`; the r6 scripts read it with
`R6_ROOT=…/s96/`). Trial build `trial/96` = `main` + the BENCH95
commit (the bench's sky and counters, as M30's builds) + the TRIAL96
flags: `wx-pmax:N` (the page path's top content rate, ADR 0194's
`PAGE_MAX_FPS` = 3), `bal:S[:word[:N]]` (a made-up balloon every S
seconds, at most N). Not from `trial/95` as the plan said: that branch
is the stage-93 base without ADR 0194; its flags `wx-sky`, `wx-seed`
come with BENCH95. Series script `notes/research/latency/series-96.sh`
(series-95-m21.sh with the stage's defaults); the verify line now
carries `trial.bal`.

### M31, 2026-12-06: night and cloudy on the page path, as built (lead 1)

Build `dist-t96` (trial/96 4763e7d6). `m31n`: `CLOCK=night`; `m31c`:
`WEATHER=clouds` (a day). Both `wx-sky:quiet` (no birds; the night's
shooting stars and the clouds' drift remain). States: `none` (ADR 0194
as built: placeholders on a drifting sky), `wx-pmax:15` (the page path
up to 15 fps: night 12, cloudy 15), the weather off. Default Firefox,
`frame_rate` 0, Chromium; unprompted (u) and typed (c); two shuffled
rounds of 80, tt++ through MMapper in each.

- **Prediction** (from M29g/h, written before the run): unprompted,
  `frame_rate` 0 night 20 → 11–12 and cloudy 20 → 10.5–11 (level with
  the weather off); default Firefox 1–3 ms sooner (every reply in a
  vsync window, r6 F2); Chromium +2–3 ms median and a slow tenth near
  30 (+8–10); watts +2 at night, +2.5 cloudy in Firefox, Chromium level.
  Typed: `frame_rate` 0 gains 5–7 ms (20 → 13–14), default Firefox
  level, Chromium +1–2.

- **Run:** 14:26–15:58, 80 runs (`s96/m31n`, `s96/m31c`), none INVALID,
  the load line clean, `balanced`, brightness restored. Verify (corrected by r7 F1): the
  night's shooting stars (60 fps) put a page-path run on the
  placeholders for their moments, so 8 `wx-pmax:15` runs *ended* there;
  **Chromium on a cloudy day never took the page path** (its worker
  canvases draw clouds at 20 fps, `CLOUD_FPS`; Firefox's at 15,
  `CLOUD_FPS_CPU`): its `wx-pmax:15` cloudy row is the placeholders
  measured again. tt++ through MMapper 8.0–8.5 / 12 (u), 7.7–7.9 / 12 (c).
  Medians / slow tenth of the two runs, Firefox by rule W, Chromium by
  S3 (`r6/cells.mjs`), package watts:

  | unprompted | placeholders (`none`, as built) | page path (`wx-pmax:15`) | weather off |
  |---|---|---|---|
  | night, default Firefox | 21.3–22.9 / 30–33, 6.6–6.7 W | 19.0 / 28–30, **8.4–8.5 W** | 11.9–12.1 / 15, 4.4 W |
  | night, `frame_rate` 0 | 19.8–20.4 / 25, 7.1–7.2 W | **11.2–11.4 / 14**, 8.6–9.2 W | 12.3 / 14–15, 4.2–4.4 W |
  | night, Chromium | 14.1–14.6 / 18–19, 4.8–4.9 W | **15.9–18.0 / 24–28**, 4.8–4.9 W | 14.1–14.8 / 19, 3.4–3.5 W |
  | cloudy, default Firefox | 20.6–21.1 / 30, 6.7–6.8 W | 19.2–19.3 / 28–30, **9.7–9.8 W** | 12.0 / 15, 4.5 W |
  | cloudy, `frame_rate` 0 | 19.9–20.4 / 25, 7.0 W | **10.1–10.9 / 14**, 9.4–9.6 W | 12.0 / 14–15, 4.3–4.4 W |
  | cloudy, Chromium | 15.5–15.6 / 20–21, 5.2–5.3 W | (placeholders: 14.6–15.1 / 18–19, 5.2 W) | 14.1–14.5 / 19, 3.5 W |

  | typed command | placeholders | page path | weather off |
  |---|---|---|---|
  | night, default Firefox | 23.7 / 33–36 | 22.0–23.8 / 31–32 | 24.3–24.8 / 33–34 |
  | night, `frame_rate` 0 | 17.3–17.7 / 24–27 | **12.3–12.9 / 17** | 13.6–13.9 / 17 |
  | night, Chromium | 18.1–18.6 / 28–31 | 18.4–21.0 / 26–32 | 24.0–24.2 / 34–36 |
  | cloudy, default Firefox | 23.9–25.7 / 32–35 | 22.3–22.4 / 32–34 | 25.2–26.6 / 35–37 |
  | cloudy, `frame_rate` 0 | 16.3–17.4 / 23–24 | **10.8–11.1 / 14–16** | 13.5–14.1 / 16–17 |
  | cloudy, Chromium | 17.9 / 30–33 | 16.2–17.6 / 28–31 | 21.2–22.6 / 34–36 |

- **Verdict: the prediction held for Firefox; Chromium is worse only at
  night.**
  - `frame_rate` 0: the weather costs nothing at night or on a cloudy
    day on the page path (11 against 12 off, unprompted; 11–13 against
    13.5–14 typed), from 20 and 17.
  - Default Firefox: 2–3 ms sooner unprompted, typed level (the vsync
    window, r6 F2).
  - Watts in Firefox: **+1.8 at night, +2.9 on a cloudy day** (default),
    +1.6 / +2.5 with `frame_rate` 0; CPU 34 → 44 % at night, 39 → 51 %
    cloudy. Chromium none.
  - **Chromium at night** (12 fps): median +1.5 to +3.5 ms, slow tenth
    +6 to +9 (one run 18.0 / 27.8). On a cloudy day Chromium stays on
    the placeholders (20 fps; r7 F1). Typed: level within the runs'
    spread.
  - (r7 F2, F3) The `frame_rate` 0 placeholder rows are rule W; M29a's
    strip check read such a row 4–5 ms lower, so the gain is "16–21 →
    11", and after a typed command possibly only 0–2 ms until a strip
    run settles it (checked in M37a). On the page path `frame_rate` 0
    is level with the weather off, not sooner.

### M32, 2026-12-06: where the balloons' time goes (lead 4)

Build `dist-t96b` (trial/96 da61f0d6: adds `bal-noparts`, the rig's
parts left standing, only the compositor's flight moving; `bal-loop:MS`,
the balloons' frame loop on a timer instead of animation frames;
`out-task`, the output pane's flush in a task instead of an animation
frame). Quiet day sky (seed 1), unprompted text, default Firefox,
`frame_rate` 0, Chromium; two shuffled rounds of 80; tt++ in each.
States: no balloon; `bal:10` (two or three up, as M27); `bal:25` (one,
now and then two); `bal:10,bal-noparts`; `bal:10,bal-noparts,bal-loop:100`
(nothing per frame on the main thread); `bal:10,out-task`.

- **What M27's dumps already say** (`s96` scratch script over `s95/m27`;
  send → the output's DOM write, then that write → the text's commit,
  rule W in Firefox, S3 in Chromium, medians): default Firefox with
  balloons 9.3–10.3 ms to the write (3.3–3.5 without) and 18–19 from the
  write to the commit (8–10 without); Chromium 14–15 to the write (6.5
  without) and 12.5–14.5 after it (6). So two parts: the output's flush
  waits for an animation frame that the balloons' loop has put on vsync
  (+6–8 ms, both browsers), and then the frame with the text reaches the
  screen a frame later than on a quiet page (+9–10 Firefox, +6.5
  Chromium): the frame pipeline is full.
- **Prediction** (written before the run): `bal:25` costs about half of
  `bal:10` in watts and less in time (default Firefox 22–25). `noparts`
  takes away most of the raster and of the watts (Firefox under 8 W) and
  the second part (the write → commit back to 9–11), but not the first
  (the loop's frames are still on vsync): default Firefox 18–21.
  `noparts` with the timer loop: the first part too, if Firefox's
  compositor animation does not tick the page's refresh driver; I expect
  it does (the animation's main-thread style is updated each tick), so
  15–19. `out-task`: the write sooner (hold 3–4 ms), the commit the same
  (the paint waits for the same tick): no gain in the text. Chromium:
  the same directions; `frame_rate` 0 the same as default Firefox less
  the vsync waits.
- **Smoke before the block** (`s96/smoke32`, default Firefox, 20 sends,
  not counted): `noparts` with the timer loop held the write 9.9 ms and
  the text at 32; `out-task` held the write 9.7. If the block agrees,
  the main thread is busy with the browser's own work per frame, not the
  page's script.

- **Run:** 15:53–16:32, 38 runs (`s96/m32`), none INVALID, the load line
  clean, `balanced`, brightness restored. Every `bal` run flew 1–6
  balloons (`trial.bal`; `bal:25` 1–3). tt++ 7.4–8.4 / 11–12. Medians /
  slow tenth of the two runs, Firefox by rule W, Chromium by S3; then
  send → the output's DOM write ("write") and the write → the commit
  ("after"), medians:

  | quiet day, unprompted | default Firefox | W | CPU | write / after | `frame_rate` 0 | W | CPU | Chromium | W | CPU | write / after |
  |---|---|---|---|---|---|---|---|---|---|---|---|
  | no balloon | 16.4–17.2 / 26–27 | 5.5–6.0 | 20 % | 4 / 11–13 | 12.1–12.2 / 14 | 5.6–6.0 | 20 % | 13.8–14.6 / 19–26 | 4.0–4.3 | 12 % | 8 / 6–7 |
  | `bal:10` | 29.0–29.5 / 36 | 12.5–12.6 | 114–120 % | 12–14 / 17 | 12.3–12.4 / 18–20 | **51.9–52.6** | **273–276 %** | 28.1–31.7 / 36 | 8.5–9.2 | 95 % | 14–17 / 13–14 |
  | `bal:25` | 28.5–29.5 / 34–36 | 10.9–13.9 | 96–119 % | 11–12 / 17 | 10.4–11.2 / 17–18 | 47.4–51.1 | 259–262 % | 29.0–31.6 / 37–45 | 8.2–8.5 | 87–93 % | 16–17 / 13 |
  | `bal:10,bal-noparts` | 28.3–29.0 / 35 | 11.3–12.7 | 97–98 % | 9–12 / 17–18 | 11.9–12.9 / 18 | 45.6–49.4 | 226–231 % | 25.1–25.6 / 32–33 | 7.1–7.3 | 68 % | 16 / 8 |
  | `…,bal-loop:100` | 27.5–29.1 / 36 | 10.7–12.4 | 95–100 % | 9–11 / 18 | 12.6–12.7 / 17–18 | 45.8–48.4 | 228–232 % | 25.2–26.7 / 34 | 6.8–7.2 | 63 % | 16–18 / 8–9 |
  | `bal:10,out-task` | 28.9 / 35 | 12.8–13.6 | 119–121 % | 12 / 17 | 12.1–15.0 / 17–23 | 45.6–50.7 | 268–305 % | 27.6–28.5 / 36 | 9.7–9.8 | 100–102 % | 14–15 / 14–15 |

- **Verdict: the prediction was wrong; the balloons' cost is not the
  page's script.**
  - In default Firefox, standing parts (`noparts`), no animation frames
    at all (`bal-loop:100`) and a flush in a task (`out-task`) change
    nothing: 28–29 ms, 11–13 W, a core busy. With nothing of ours on the
    main thread per frame, the write is still held 9–11 ms and the
    commit comes 17–18 ms after it. What costs is the browser's own
    work for a moving balloon: the compositor animation itself.
  - **`frame_rate` 0 with a balloon up burns 46–52 W** (2.3–3 cores),
    every state: Firefox then paints as fast as it can while anything
    animates. The text is in time there (12), the battery is not. Not
    seen before: M27 had no `frame_rate` 0 runs with balloons.
  - One balloon (`bal:25`) costs about what two or three cost.
  - Chromium: the parts are a third of its CPU (95 → 68 %) and 3 ms of
    text (28–32 → 25–26); the rest is the flight.
  - `out-task` moves nothing: when something animates the paint waits for
    the tick wherever the write is.
- **What it points at:** the animated transform's `scale()` (Firefox may
  draw a filtered SVG anew at each new scale), the filters, or the
  animation's own bookkeeping. M33 tells them apart.

### M33, 2026-12-06: which part of a moving balloon costs (lead 4, a screen)

Build `dist-t96c` (trial/96 b29c5b60: `bal-noscale:S` every balloon at a
fixed scale S, `bal-nofilt` no filter in a balloon, `bal-hide` the
balloons hidden with their animations running, `bal-noanim` the flight
written by the frame loop as before ADR 0168). Measuring tools, not
candidates: each changes the look. One shuffled round of 80 (a screen;
what moves gets a second round), quiet day, unprompted, the three
browsers.

- **Prediction:** `noscale` takes most of Firefox's cost (text 17–20,
  6–8 W) if the scale is what makes it raster again; `nofilt` part of it;
  `hide` all of it; `noanim` about the same as `bal:10` (main-thread
  writes, the same raster). With `frame_rate` 0 the watts follow the same
  order. Chromium: little from `noscale` (it scales a raster on its
  compositor), most from `hide`.

- **Run:** 16:33–16:53, 19 runs (`s96/m33`), none INVALID, the load
  line clean. One run each (median / slow tenth, W, CPU):

  | quiet day, unprompted | default Firefox | `frame_rate` 0 | Chromium |
  |---|---|---|---|
  | no balloon | 15.3 / 27, 5.6 W, 21 % | 12.3 / 15, 5.8 W, 20 % | 13.7 / 20, 4.1 W, 13 % |
  | `bal:10` | 27.0 / 36, 13.1 W, 120 % | 12.7 / 18, **51.6 W**, 267 % | 29.1 / 37, 9.2 W, 99 % |
  | `+bal-noscale:0.8` | 29.5 / 35, 12.8 W | 15.8 / 22, 51.2 W | 28.0 / 38, 8.8 W |
  | `+bal-nofilt` | 29.9 / 37, 11.3 W | 11.7 / 18, 45.9 W | 27.1 / 35, 9.4 W |
  | `+bal-hide` (hidden, animations running) | **28.9 / 36, 14.8 W, 118 %** | 15.5 / 23, 36.6 W | 24.2 / 43, 6.9 W, 80 % |
  | `+bal-noanim` (the loop writes the flight) | 30.1 / 36, 11.9 W | 11.5 / 21, 45.1 W | 26.5 / 33, 8.6 W |

- **Verdict: the prediction was wrong.** Nothing of the balloon's look
  is the cost: a fixed scale, no filters, and even balloons **hidden**
  (`visibility: hidden`, their animations and the frame loop running)
  cost default Firefox the same 28–30 ms and 12–15 W. Written by the
  loop or flown by a Web Animation: the same. So the cost is that
  *something in the page changes every frame*, not what is drawn.
  Chromium: hiding takes 2 W of its 5; the rest the same way.
- **Next (M34):** one 12 px dot moving by a Web Animation, instead of a
  balloon, in three places (the body, fixed; the cockpit; the sky layer's
  place), and a dot standing still; and the flight written by a timer at
  16 ms (`bal-noanim,bal-loop:16`) for `frame_rate` 0's watts. Then
  Firefox profiles (`series-96-prof.sh`): no balloon, `bal:10`, hidden
  balloons, the dot.
- **Prediction:** a moving dot anywhere in the cockpit costs what a
  balloon costs (28 ms, 10+ W): the page's own paint per frame (its
  display list: glass panes with `backdrop-filter`, many layers) is what
  a frame costs; a dot on the body outside the cockpit maybe less; a
  still dot nothing. `bal-loop:16` with `frame_rate` 0: about 12 W (60
  paints a second, not hundreds).

- **Run:** 16:54–17:16 (`s96/m34`, one round, 19 runs, none INVALID;
  `s96/m34p`, four Firefox profiles of 40 sends, build `dist-t96d` =
  trial/96 with `dot[:where][:still]`):

  | quiet day, unprompted | default Firefox | `frame_rate` 0 | Chromium (T~; S3) |
  |---|---|---|---|
  | no balloon | 13.5 / 24, 6.1 W, 20 % | 11.9 / 14, 5.8 W | 13.7 / 20, 3.9 W |
  | a moving dot, on the body | **28.1 / 37, 7.9 W, 45 %** | 9.1 / 11, **49.4 W, 225 %** | 25.6 (S3 43.8), 5.4 W |
  | a moving dot, in the cockpit | 30.4 / 37, 8.0 W | 9.2 / 11, 49.6 W | 24.7 (S3 46.0), 5.6 W |
  | a moving dot, in the sky layer's place | 28.4 / 36, 8.0 W | 8.7 / 10, 51.4 W | 23.2 (S3 61.9), 5.4 W |
  | a dot standing still | 14.8 / 27, 5.7 W | 12.3 / 14, 5.4 W | 13.8 / 20, 4.0 W |
  | balloons, flight written by a 16 ms timer, no Web Animation | 28.8 / 36, 12.0 W | 11.8 / 19, 45.5 W | 25.1, 9.6 W |

  (Chromium's S3 is not a reading with a dot: its commits then carry a
  small damage and the pane-covering rule waits for a later one; T~ may
  take a dot-only commit. Somewhere in between, either way 10+ ms late.)

  Profiles (content process main thread, CPU over about 36 s):
  no balloon 3.1 s; a dot 3.9 s; `bal:10` **15.3 s**; `bal:10` hidden
  **14.3 s**. With balloons, hidden or not, 85 % of it is the refresh
  driver's tick at every vsync (2,046 ticks, about 7 ms each) and two
  thirds of that is Paint: the page's display list built (33 %) and
  turned into WebRender's (31 %), from the viewport down. The markers
  show 12 CSS animations running for the whole run: the rig's and the
  passenger's `@keyframes` (`rig-eb`, `rig-fk`, the goblin's `br`,
  `pen`, `rat`, …), transforms of SVG and HTML parts that Firefox runs
  on the main thread, besides the frame loop's own writes.
- **Verdict: the prediction held, and it settles lead 4.**
  - **The text's delay is any animation's**: one 12 px dot moving by a
    compositor animation, anywhere, holds default Firefox's text 15 ms
    (28 against 13.5), as balloons do, while costing only +2 W and no
    main-thread paint. The page is then on vsync: the write waits for
    a tick, the picture leaves a tick or two later. (r7 F4: Chromium
    with a dot is not shown: its commits after the write carry only the
    dot until 44–62 ms; the text may be 30–48 ms late there, more than
    with balloons, whose frames touch the pane. A pane capture would
    settle it; balloons' own Chromium figures stand.) Nothing in how a balloon is drawn can give that back;
    only a balloon that does not move would.
  - **The watts are the rig's** (an inference, r7 F5: no run stopped
    only the CSS animations): its parts change every frame (CSS
    animations on SVG and the frame loop), so Firefox paints the whole
    page every frame (a tick of 6.1–6.4 ms median, two thirds Paint):
    12–15 W against the dot's 8. This corrects M32's verdict, whose
    `noparts` stopped only the loop's writes, not the CSS animations.
  - **`frame_rate` 0 is where it hurts**: with anything animating,
    Firefox paints as fast as it can: a dot 49 W, balloons 46–52 W, a
    loop on a 16 ms timer too (the rig's CSS animations still run free).
    The text is in time there (9–12 ms).
- **What can be built without a visible change** (lead 5): with
  `frame_rate` 0, the balloons' clocks in our hands: every animation in
  the balloon layers paused and stepped from one loop on a 16 ms timer
  (`bal-tick:16`, M35), so the page paints at most 60 times a second.
  The look is the same at 60 Hz. Fewer watts in default Firefox would
  need fewer moving parts (a visible change: pictures first).

### M35, 2026-12-06: the balloons' clocks stepped by a timer (`bal-tick:16`, lead 5)

Build `dist-t96e` (trial/96: `bal-tick:MS`, and the animation frames'
spacing logged as `trial.balRaf` while the loop runs on them). Quiet day,
unprompted; default Firefox and `frame_rate` 0; no balloon, `bal:10`,
`bal:10,bal-tick:16`; two shuffled rounds of 80; tt++ in each.

- **Prediction:** `frame_rate` 0: 46–52 W → 12–14 W (the default
  Firefox's `bal:10` level), the text 12 → 13–20 (paints on a timer, not
  as fast as possible; between the two). Default Firefox: watts and text
  as `bal:10` (the timer only replaces vsync's own 60 a second), unless
  the timer's beat against vsync adds a frame now and then. `balRaf` in
  `frame_rate` 0 with `bal:10`: animation frames 3–5 ms apart.

- **Run:** 17:18–17:33, 14 runs (`s96/m35`), none INVALID:

  | quiet day, unprompted | default Firefox | W | CPU | `frame_rate` 0 | W | CPU |
  |---|---|---|---|---|---|---|
  | no balloon | 13.7–15.7 / 26–27 | 5.6–5.8 | 20 % | 12.3–12.7 / 15–16 | 5.6–5.8 | 19 % |
  | `bal:10` | 27.9–28.1 / 35–36 | 13.4–15.2 | 123–129 % | 10.4–13.8 / 18–21 | **50.3–51.4** | 256–275 % |
  | `bal:10,bal-tick:16` | 29.0–29.5 / 37 | 14.0–14.3 | 149–155 % | **8.8–9.3 / 13–14** | **19.4–20.4** | 143–150 % |

  `balRaf` (animation frames while balloons fly): default Firefox
  16–18 ms apart; `frame_rate` 0 11–34, median 21–22 (each tick is that
  expensive).
- **Verdict:** with `frame_rate` 0 the timer loop takes **51 W to 20 W**
  (the text reads 9 ms, but that is the busy processor's, not a gain to
  claim: r7 F6); in default Firefox it gains nothing
  (+1 W, +1 ms): a `frame_rate` 0 measure only. Prediction right for the
  direction, the watts stay above default Firefox's (the steps restyle
  every animation of the rig).
- **Telling `frame_rate` 0 from the page** (`rafprobe`, headed,
  Playwright's Firefox and Chromium, an idle page): animation frames
  0.00–0.4 ms apart with `frame_rate` 0, 16–17 ms otherwise (Chromium
  16.67). While balloons fly the spacing says nothing (21 ms, the main
  thread full), so the test is made on the idle page before the first
  balloon: the median of a few animation frames under 2 ms.
- **The steps' evenness** (`notes/research/balloons/pacing/tick-steps-96.mjs`,
  headed, mains (`Full`), the trial dev server on 5196; a 2 ms sampler
  of the balloon's box, the steps laid on a 60 Hz screen at every phase:
  the share of screen frames with no step or two; a simulation, not a
  reading of the glass): `bal-tick:16` 62 steps/s, 11.8 % (worst phase
  14 %); a drift-corrected 1000/60 (`bal-tick:16.667`) 60.1/s, 9.9 %
  (worst 34 %); the flight as built in default Firefox read the same way
  60.1/s, 11.2 % (worst 34 %): the sampler's own jitter is most of it,
  and the timer loop reads as even as the compositor's flight seen from
  the main thread. 120 Hz steps (`bal-tick:8.333`) are not what the
  measure can judge. Whether it looks as smooth on the glass is for the
  owner's eye (test guide).

### Lead 2: what changes in a drifting sky (`sky-diff-96.mjs`)

Headless Firefox on the trial dev server (5196), 1728 × 1000 at DPR 2,
`wx-sky:quiet,wx-pmax:15,wx-diff:4` (every fourth pair of page frames
compared in the worker), 50 s: **night** 0.9 % of the back's pixels
change from one frame to the next, inside a box of 48 % of the canvas;
**cloudy day** 2.5 % inside 38 %. The front is never drawn (0 of 356 and
533 page frames). So the frames are nearly the same picture: the stars'
twinkle and the drift are small and spread over the sky. Dirty
rectangles would post a half of each picture at best, and finding them
needs a comparison per frame (a read of 27 MB) or the modules' own
bookkeeping of what they moved.

### M36, 2026-12-06: the bitmap copied, not taken (`wx-xfer:copy`, lead 2)

Build `dist-t96e`. Night (`CLOCK=night`), `wx-sky:quiet`, unprompted;
the three browsers; `none` (placeholders), `wx-pmax:15`,
`wx-pmax:15,wx-xfer:copy` (`createImageBitmap` of the worker's canvas,
which keeps its buffer, instead of `transferToImageBitmap`, which hands
it over and makes a new one); two shuffled rounds; tt++ in each.

- **Prediction** (r6 F4: the transfer's own cost was never shown, the
  frequency rose): if a fresh 27 MB buffer a frame is what costs, `copy`
  takes 1 W of the page path's +1.8 W in Firefox; if the show is (the
  page's `drawImage`, the upload), nothing. Text the same. Chromium
  nothing either way.

- **Run:** 17:38–17:58, 20 runs (`s96/m36`), none INVALID:

  | night, unprompted | placeholders | page path, taken | page path, copied |
  |---|---|---|---|
  | default Firefox | 20.8–22.4 / 29–31, 6.6–6.7 W | 19.9–20.3 / 28–30, 8.6 W | 19.2–21.1 / 27–29, **7.7–8.1 W** |
  | `frame_rate` 0 | 19.8–20.3 / 24–26, 7.0–7.4 W | 11.1–11.7 / 14–15, 8.7 W | 12.1 / 15–16, **7.6–7.8 W** |
  | Chromium | 13.9–14.1 / 18–19, 4.9 W | 14.8–16.9 / 27–28, 4.9 W | 16.3–16.5 / 28, 4.9 W |

- **Verdict: the copy cuts the page path's watts in Firefox** (default
  +1.9 → +1.2 W, about −40 %; `frame_rate` 0 +1.5 → +0.5 W; −0.5 to
  −1.1 W in every pair, against a spread of 0–0.4) and moves the text by
  under a millisecond (`frame_rate` 0 +0.7, default level); Chromium
  the same either way. Why is not shown (r7 F8: `createImageBitmap`
  also makes a new bitmap a frame). Prediction right in direction.

### Lead 3: Chromium's slow tenth at night

Chromium's replies by the time from the last commit before the output's
DOM write (S3, pooled; `m31n` and `m36`, four runs a state; a scratch
script like `r6/since.mjs`):

| last commit before the write | placeholders | page path, night (12 fps) | page path, cloudy (15 fps, `m31c`) |
|---|---|---|---|
| 0–17 ms | 16.2–16.9 / 17–22 (59) | 18.3–19.0 / 22–27 (25) | 15.7–16.1 / 19 (30) |
| 17–34 ms | 15.9 / 21 (67) | 17.8 / 27 (99) | 15.3 / 19 (52) |
| 34–50 ms | 13.3 / 17 (61) | **23.6 / 28** (30) | 13.9 / 18 (62) |
| 50+ ms | 13.4–13.7 / 17–21 (129) | 14.2–15.4 / 20–26 (162) | 13.3 / 17 (14) |

At night the replies 17–50 ms after a commit have a higher median in
every run; the slow tenth is not explained by it (r7 F7: 15 of the 32
slowest come more than 50 ms after one), and the bucketing cannot tell
a sky picture from the reply's own vitals commit. The cloudy column is
the placeholders (r7 F1). Not traced further (it would
take a Chrome trace of the page path at 12 fps); nothing cheap in the
data removes it. The figures go to the owner as they are: night median
+1 to +3 ms, slow tenth +9; cloudy level.

### Built: ADR 0195 and ADR 0196 (`feat/96-night-and-balloons`)

A build agent built both on `feat/96-night-and-balloons` (from `main`):
ADR 0195 (`PAGE_MAX_FPS` 15: a night and Firefox's cloudy day on the
page path, Chromium's cloudy day at 20 on the placeholders; the frames
copied with `createImageBitmap`, posted in order through a queue, a
pending copy across a switch handled, failed copies dropped and the next
frame drawn whole) and ADR 0196 (the balloons' clocks: a test of the
idle page's animation frames at the first notice, "asap" under 2 ms,
3.5 ms after M37;
then a drift-corrected 1000/60 ms timer loop that pauses and steps every
animation of a flying balloon; `<html data-wc-balloon-clock>` says which).
Where it differs from the trial (the detection rule, resting parts not
stepped, `finish()` at the end, reads before writes): ADR 0196.
Typecheck clean; unit 6356 passed; the weather e2e files (24 + 3) pass in
both browsers.

### M37, 2026-12-06: the final series, the built change against main

Two production builds that differ only by the change: `dist-m96`
(`bench/96-main` = `main` + BENCH95 + BENCH96 `bal:S`) and `dist-f96`
(`bench/96-feat` = the feature branch + the same two commits; `git diff
bench/96-main bench/96-feat -- src` is the change alone, 6 files). The
verify line now carries `balClock` and the worker's page frames per
run. ABBA by build (m r1, f r1, f r2, m r2), each round three
invocations: night (u, c; the weather off; on main also `frame_rate` 0
with the placeholders in the strip, r7 F2), cloudy day (u), a quiet day
with balloons (`bal:10`, u); default Firefox, `frame_rate` 0, Chromium;
tt++ in each.

- **Prediction** (M31, M35, M36): night unprompted, `frame_rate` 0 16–21
  → 11–12 (level with off), default Firefox −1 to −3, Chromium +1 to +3
  median and slow tenth +8; typed, `frame_rate` 0 −1 to −5 (the strip
  reading decides), default Firefox and Chromium level. Watts at night
  +1.2 (default Firefox), +0.5 (`frame_rate` 0), Chromium level. Cloudy:
  Firefox as night (−1/−9 ms, about +1.5–2 W with the copy), Chromium
  identical (placeholders on both builds). Balloons: `frame_rate` 0
  50 → 20 W (`balClock` timer on the built build), its text level;
  default Firefox and Chromium unchanged (`frames`). Weather off the same
  on both builds.

**Result** (18:22–20:00; mains, unlocked, load under 1.6 at every start;
no INVALID. Medians of the two runs, main → build, reading rule W for
Firefox, S2 for Chromium, ms median / slow tenth; package W):

| State | weather off | main | build | W main → build |
|---|---|---|---|---|
| Night, `frame_rate` 0, u | 12.0–12.1 / 14.1–14.4 | 18.7, 19.1 (strip **16.2, 15.7**) / 20–26 | **11.8, 11.6** / 15.3–16.0 | 7.2, 7.1 → 7.6, 7.5 (off 4.2–4.4) |
| Night, `frame_rate` 0, c | 13.5–14.2 / 16.7–17.7 | 17.4, 18.1 (strip **16.5, 16.2**) / 22–26 | **11.0, 10.8** / 15.3–16.2 | 8.8, 8.6 → 9.1, 9.1 |
| Night, default Firefox, u | 11.8–12.2 / 14.6–15.1 | 23.3, 21.4 / 30–31 | **19.8, 19.6** / 29–31 | 6.8, 6.7 → 7.6, 7.7 (off 4.4–4.8) |
| Night, default Firefox, c | 24.7–25.4 / 34–35 | 24.3, 24.6 / 34 | 23.5, 24.1 / 31–33 | 7.9, 8.8 → 8.4, 8.6 |
| Night, Chromium, u | 13.8–14.2 / 18–21 | 14.1, 14.9 / **17.9, 18.7** | 15.1, 15.1 / **23.4, 27.0** | 5.2, 4.9 → 5.0, 4.9 (off 3.4) |
| Night, Chromium, c | 21.3–23.5 / 32–36 | 16.3, 16.9 / 27–29 | **20.3, 19.3** / 29–30 | 10.5, 6.3 → 6.2, 6.2 |
| Cloudy, `frame_rate` 0, u | (12.0–12.1) | 19.7, 19.8 / 26 | **10.8, 11.3** / 14.3–14.4 | 7.1, 6.9 → 8.1, 8.3 |
| Cloudy, default Firefox, u | (11.8–12.2) | 22.1, 20.3 / 31–32 | 18.9, 18.6 / 27.5 | 6.8, 6.7 → **8.5, 8.5** |
| Cloudy, Chromium, u | (13.8–14.2) | 14.8, 15.4 / 19 | 14.9, 14.7 / 19 | 5.3, 5.4 → 5.2, 5.2 |

- **The paths** (the worker's counters at each run's end): on the build a
  night is on the page path in all three browsers and Firefox's cloudy
  day too (page frames ≈ the 12/15 fps frames); Chromium's cloudy day at
  20 fps stays on the placeholders (`pageFrames` 1), as on main. tt++
  7.1–9.2 throughout (the machine level).
- **`frame_rate` 0**: night and cloudy go level with the weather off
  (11–12 against 12; c below the weather-off c, as in M31). Against the
  strip reading of main (r7 F2: the placeholders out of the text's
  band), the gain is 3.9–4.6 ms median unprompted and 5.2–5.7 typed,
  slow tenth 4.3–5.1 and 5.9–7.8.
  Rule W's lag check (r7 item 7, `lag.mjs`): the build's early commits
  are 3–12 a run against 0–5 with the weather off; counting each at the
  second whole-window commit (W2, the upper bound) gives night
  11.0–12.1 / 15.3–16.8 and cloudy 11.8 / 15.0–16.4: the gain stands.
  Watts +0.3–0.5 at night, +1.0–1.4 cloudy.
- **Default Firefox**: unprompted night −1.6 to −3.7 ms median (slow
  tenth −0.6 to −2.3), cloudy −1.4 to −3.5 (−3.3 to −4.4); typed level.
  Watts +0.8–1.0 at night unprompted (M36 predicted +1.2), typed level
  within its spread (7.9/8.8 → 8.4/8.6), **+1.7–1.8 cloudy** (predicted
  1.5–2).
- **Chromium**: night, the page path's price: unprompted +0.2 to +1.0 ms
  median, slow tenth **+4.7 to +9.1** (18–19 → 23–27); typed +2.4 to
  +4.0 median (16.3/16.9 → 20.3/19.3, still under the weather off's
  21–23.5 in c), slow tenth +0.5 to +3. Watts level. Cloudy identical (placeholders on both builds).
- **Verdict on the sky**: as predicted, within each range; ADR 0195
  stands. The owner's question is Chromium's night (test guide).

**The balloons** (`bal:10`, u; M37's own blocks, then M37h):

- **M37 found a fault in the build.** On the build `frame_rate` 0 still
  drew 51.5 W (main 52.1–52.9) and `balClock` read `frames` in every run.
  A bench-only recorder of the test's intervals (`bench/96-feat`
  e0e37402, block `m37g`, `dist-f96g`) showed why. The test ran 1.6–2 s
  after the load, while the page was still busy. In the system's Firefox,
  in a real window, the frames came 2.0–3.6 ms apart, alternating with
  long ones of 22–39 ms. Only one gap was under 2 ms in 500 ms, so the
  test said 'vsync' at the wait. With `bal:10` the sky never emptied
  again, so it was never retested. The Playwright window (`?replay`,
  0.00–0.3 ms) and the headless e2e never showed this.
- **Fix** (`feat/96-night-and-balloons` 3bc332ef): `ASAP_TEST.under` and
  `refresh` 3.5 ms. No screen refreshes that fast; 240 Hz is 4.17 ms.
  The recorded pattern and a 240 Hz refresh are unit tests, and ADR 0196
  says why.
- **M37h** (20:10–20:35, ABBA m r3, f r3, f r4, m r4; `dist-f96h` = the
  fix + the recorder; no INVALID): the test now says 'asap' in
  `frame_rate` 0 (`A@1641`, `A@1649`) and 'vsync' in default Firefox
  (16–17 ms) and Chromium (16.67).

| `bal:10`, u | main (M37 r1, r2; M37h r3, r4) | build (M37h r3, r4) |
|---|---|---|
| `frame_rate` 0: text, ms | 15.9, 13.6; 12.8, 11.4 / 20–23 | **8.7, 9.3 / 12.9, 13.9** |
| `frame_rate` 0: package W | 52.9, 52.1; 47.5, 50.6 (CPU 271–293 %) | **17.6, 20.0** (CPU 140–141 %) |
| default Firefox: text / W | 27.7–30.5 / 12.3–15.6 | 27.5, 27.8 / 15.9, 11.3 |
| Chromium: text (S2) / W | 26.6–29.6 / 8.8–9.5 | 28.0, 29.3 / 9.3 |

- **Verdict**: with `frame_rate` 0, balloons cost about 12–14 W more than
  no balloons (about 5.6 W), against about 45 W more on main. The text
  is as with no balloons. Default Firefox and Chromium are unchanged, as
  ADR 0196 expects: there the text's delay with balloons up stays
  (M32–M34: any animation holds it). The flight's smoothness under the
  timer is the trial's simulation (9.9 % against the built 11.2 %, the
  method's floor). It is not yet seen by eye: test guide.

## Test guide (owner)

Nothing is meant to look different: the sky and the balloons are drawn
as before. Two things change underneath. A drifting sky (a night, a
cloudy day in Firefox) is now drawn by the page (ADR 0195). With
`layout.frame_rate` 0, the balloons run on a 60 Hz timer instead of
the browser's frames (ADR 0196).

1. **Open** the dev server on 5173. Restart it first: it keeps the
   version it was started with (CLAUDE.md). Use your Firefox with
   `layout.frame_rate` 0 and the weather on.
   - **A night** (or a cloudy day): does the sky look as before? Watch
     for flicker, a blank frame or a jump, above all when a shooting
     star passes (the sky switches paths for it and back).
   - Text should come as with the weather off: 11–12 ms against 16 on
     main (M37).
2. **Balloons, `frame_rate` 0**: let a few fly (kills, deaths, group
   events). The main question: **is the flight as smooth as before?**
   That includes the swing, the passengers and the sign. The simulation
   says yes; no eye has seen it yet. In the inspector, `<html>` should
   carry `data-wc-balloon-clock="timer"`. The package draws about
   18–20 W with balloons up, against about 50 W before.
3. **Default Firefox and Chromium**: the same, but `data-wc-balloon-clock`
   reads `frames`. Nothing about the balloons changed there.
4. **Chromium at night**: the text comes about as before (+0.2–1 ms
   median), but its slowest tenth is 4–9 ms later (18–19 → 23–27 ms).
   Typed text in the busy scene is 2–4 ms later (16–17 → 19–20), still
   under the weather off's 21–23.

Figures (M37/M37h, mains; ms median / slow tenth, package watts):

| | main | built |
|---|---|---|
| Night, `frame_rate` 0 | 18.7–19.1 (16 without the placeholder) / 24–26, 7.1 W | **11.6–11.8** / 15–16, 7.5 W |
| Cloudy, `frame_rate` 0 | 19.7–19.8 / 26, 7.0 W | **10.8–11.3** / 14, 8.2 W |
| Night, default Firefox | 21.4–23.3 / 30–31, 6.8 W | 19.6–19.8 / 29–31, 7.7 W |
| Cloudy, default Firefox | 20.3–22.1 / 31–32, 6.8 W | 18.6–18.9 / 27.5, **8.5 W** |
| Night, Chromium | 14.1–14.9 / 18–19, 5.0 W | 15.1 / **23–27**, 5.0 W |
| Cloudy, Chromium | 14.8–15.4 / 19, 5.3 W | the same (not changed) |
| Balloons, `frame_rate` 0 | 11.4–15.9 / 20–23, **47–53 W** | **8.7–9.3** / 13–14, **18–20 W** |
| Balloons, default Firefox | 27.7–30.5, 12–16 W | the same |
| Balloons, Chromium | 26.6–29.6, 9 W | the same |
| Weather off (for scale) | Firefox 12 / 14–15, 4.4 W; Chromium 14 / 18–21, 3.4 W | |

Decisions wanted:

- **Chromium at night**: is a slowest tenth 4–9 ms later (the median
  about the same) acceptable? If not, the next step is a rate rule per
  browser (Chromium's night back on the placeholders). That costs a
  second path to test.
- **Balloons in default Firefox and Chromium** still hold the text
  (28–30 ms against 12–15). Any moving thing on the page does it, even a
  12 px dot (M34). It cannot be removed while a balloon moves, only
  shortened by moving less. Do you want pictures of "fewer moving parts"
  (the rig's swing and passengers still while they fly), or is it
  accepted?
- **Any other animation under `frame_rate` 0** costs what the balloons
  did before: a moving dot burnt 49 W (M34). If the cockpit animates
  anything else for long (a blinking cursor, transitions, spinners),
  that is a later lead: find them and put them on a timer the same way.

## Feedback

2026-12-06, the owner, on the test guide's decisions (before testing):

1. **Chromium's night slow tenth:** bring it down if it can be done;
   asked how complicated and at what price. Answer given: the worker
   already tells CPU canvases from GPU ones (`env.cpu`, which sets the
   cloudy day's rate, sky.ts). Keeping a night on the placeholders where
   the canvases are on the GPU is one condition in the engine's switch.
   It puts Chromium back on main's figures (14–15 / 18–19 ms), and
   Chromium gained nothing from the page path at night. The price is a
   second case in the path rule and its tests, as the cloudy day already
   has. That is stage 97's lead 1.
2. **Balloons in default Firefox and Chromium:** not critical. Balloons
   are rare, and players in PvP (where the response time matters) will
   have them off. Open to an improvement at a modest price.
3. **Next:** a new session; stage 97 written
   (`97-smooth-balloons-and-a-quiet-page.md`).

Same evening, the owner's answers to four questions:

- **Eye test (stage 96 merged):** "Firefox with the setting
  [`layout.frame_rate` 0] gives noticeably choppy balloons. On battery
  on the laptop both Firefox and Chromium feel in between, quite okay.
  With mains connected the balloons fly smoothly in both Chromium and
  Firefox." So ADR 0196's timer loop may be less smooth than before by
  eye on battery (below).
  Added by the owner: **with `frame_rate` 0 on mains the balloons do not
  stutter.** The choppiness is on battery only, where everything is
  "in between". Not known: whether `frame_rate` 0 on battery was smoother
  before stage 96 (the compositor flight). Stage 97, lead 1.
- Chromium's night on the placeholders where the canvases are on the
  GPU: **build it**.
- The balloons in default Firefox and Chromium: **invisible changes
  only** (watts); nothing visible.
- Other long animations under `frame_rate` 0: **include** them (an
  inventory, the watts, fixes).

