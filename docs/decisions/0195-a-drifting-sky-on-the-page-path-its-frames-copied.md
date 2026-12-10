# 0195 — A drifting sky on the page path, its frames copied

- Status: Accepted (2026-12-06), stage 96. Figures: M31 and M36 in
  `docs/stages/96-night-clouds-and-balloons.md` (trial log, reviewed in
  r7), confirmed on a build of this change by M37 (the final series).
  Amended by its own addendum (2026-12-07, stage 97, at the end):
  Chromium's night back on the placeholders (`PAGE_MAX_FPS_GPU`).
  Amended by its second addendum (2026-12-10, stage 102, at the end): no
  page path at all outside Gecko; `PAGE_MAX_FPS_GPU` is gone.
  Amended by ADR 0201 (2026-12-08, stage 100, Accepted): in Gecko the
  body module's settled resting vignette alone asks FPS_STILL, so a
  resting cockpit's page path runs at 3 frames a second, not 12.
  ADR 0201's vignette superseded by ADR 0202 (2026-12-08, stage 101,
  Proposed): resting and sleeping draw nothing and run as standing.
- Amends: ADR 0194 (the page path's top content rate, `PAGE_MAX_FPS`, was
  `FPS_STILL` = 3; the frames were taken with `transferToImageBitmap`).
- Related: ADR 0190 (the map's frames through a 2d canvas), ADR 0091 (the
  worker's canvases), `src/weather/worker/engine.ts` (`PAGE_MAX_FPS`,
  `present`, `postFrame`, `send`, `flush`), `src/weather/worker/sky.ts`
  (`CLOUD_FPS`, `CLOUD_FPS_CPU`), `tests/unit/weather-page-path.test.ts`,
  `tests/e2e/weather-frames.spec.ts`.

## Context

ADR 0194 put the weather's frames through the page while the sky is
still (a settled day, 3 frames a second) and left a drifting sky on the
worker's placeholders: a night drifts at 12 frames a second (`FPS_SLOW`)
90 % of its time, a cloudy day at 15 where the worker's canvases draw on
the CPU (Firefox, `CLOUD_FPS_CPU`) and at 20 where they draw on the GPU
(Chromium, `CLOUD_FPS`). The owner's direction for stage 96: the path
that gives the best figures (Firefox with `layout.frame_rate` 0) matters
most, as long as Chromium stays acceptable; take the page path on a
drifting sky too, and cut its cost in watts.

Measured (the owner's laptop, Linux, 60 Hz, `balanced`, the machine at
rest; median / slowest tenth of two runs, ms; Firefox by rule W, Chromium
by S3; package watts):

- **M31, a drifting sky on the page path** (`wx-pmax:15`: the page path up
  to 15 frames a second), unprompted text:
  - night, `frame_rate` 0: placeholders 19.8–20.4 / 25 → page path
    **11.2–11.4 / 14** (weather off 12.3 / 14–15); default Firefox 21.3–22.9
    → 19.0; Chromium 14.1–14.6 / 18–19 → **15.9–18.0 / 24–28**.
  - cloudy day, `frame_rate` 0: 19.9–20.4 / 25 → **10.1–10.9 / 14**;
    default Firefox 20.6–21.1 → 19.2–19.3.
  - typed command, `frame_rate` 0: night 17.3–17.7 → 12.3–12.9, cloudy
    16.3–17.4 → 10.8–11.1 (weather off 13.5–14.1); default Firefox and
    Chromium level within the runs' spread.
  - watts, Firefox: +1.8 at night, +2.9 on a cloudy day (default), +1.6 /
    +2.5 with `frame_rate` 0; Chromium none.
  - **Chromium's cloudy day was not on the page path.** The runs' own
    counters (`s96/m31c/*chromium*wx-pmax:15.out`, `verify(end)`) show
    every Chromium cloudy frame at 20 frames a second and one page frame
    in a run (`byRate {"20": …}`, `path: "ph"`): its clouds run at
    `CLOUD_FPS`, over the trial's 15. The stage file's "every `wx-pmax:15`
    run ended on the page path" and the cloudy Chromium column (14.6–15.1,
    "level") read the placeholders. Chromium on the page path at 15 frames
    a second was not measured.
- **Lead 3, Chromium's slow tenth at night:** the slow replies are those
  that come 17–50 ms after a picture of the sky (median 23.6 / 28 in the
  34–50 ms bin, against 13.3 / 17 on the placeholders). Not traced
  further; the owner gets the figures.
- **Lead 2, what changes in a drifting sky** (`sky-diff-96.mjs`): 0.9 % of
  the back's pixels a frame at night (inside a box of 48 % of the
  canvas), 2.5 % on a cloudy day (38 %); the front never drawn. Dirty
  rectangles would post half of each picture at best and need a
  comparison per frame.
- **M36, the bitmap copied, not taken** (night, unprompted;
  `wx-xfer:copy`: `createImageBitmap` of the worker's canvas, which keeps
  its buffer, against `transferToImageBitmap`, which hands it over so the
  worker allocates a fresh one for the next frame):
  - default Firefox: page path taken 19.9–20.3 / 28–30, 8.6 W → copied
    19.2–21.1 / 27–29, **7.7–8.1 W** (placeholders 6.6–6.7 W): the page
    path's extra **+1.9 → +1.2 W**.
  - `frame_rate` 0: 11.1–11.7 / 14–15, 8.7 W → 12.1 / 15–16, **7.6–7.8 W**
    (placeholders 7.0–7.4 W): **+1.5 → +0.5 W**, the text +0.7 ms.
  - Chromium: the same either way (4.9 W; 14.8–16.9 → 16.3–16.5 / 28).

## Decision

1. **`PAGE_MAX_FPS` = 15.** The page path is taken while the sky's
   content rate (ADR 0194: the modules' own rate with the floor for
   moving mix values, before the focus cap) is 15 or less: a settled day
   (3), a drifting night (12), a cloudy day where the canvases draw on
   the CPU (15, Firefox). Faster content stays on the placeholders: a
   cloudy day drawn on the GPU (20, Chromium), rain and transitions (30),
   snow, birds, a shooting star (60). `PAGE_HOLD_MS` stays 1000.
   - Not raised to 20 for Chromium's clouds: that would put Chromium on
     a path that M31 shows costs it 2–4 ms and +9 in the slow tenth at
     12 frames a second, and that was never measured at 20. Chromium
     takes the page path at night (accepted with the owner's figures:
     one path for every browser, stage 95), keeps the placeholders on a
     cloudy day. This is the state M31 measured for each browser.
2. **Each frame is a copy** (`createImageBitmap(canvas)`; the host's
   `copyBitmap`, injectable for tests), not taken
   (`transferToImageBitmap`). The copy is made when it is asked for (the
   HTML standard copies a canvas source's bitmap in the call's
   synchronous steps; only the promise resolves later), so the next
   frame's drawing does not reach it.
3. **The canvases are cleared by the frames, not by the taking.** The
   old code took the back every frame and the front when drawn, which
   left them blank; the next frame cleared them anyway: the back always
   (`clearCanvas` at the start of `draw`), the front whenever it holds
   something from the frame before (`frontDirty`), and after a switch of
   pairs (`swap` sets `frontDirty`). A copy leaves the picture in place;
   those clears are what remove it (tested).
4. **In order, flags intact.** A page-path message waits in `outbox`
   until it and every message before it are ready: a frame when both its
   copies are made, `placeholders` at once. So frames reach the page in
   the order drawn, each with its own `show` and `clearFront`, and a
   frame still being copied at a switch to the placeholders reaches the
   page before `placeholders` (drawn while the page pair is still shown),
   never after it over the placeholders. The way back (`show`) waits
   behind them the same way.
5. **A copy that fails** (a zero-size canvas, a lost context) is not
   posted; any copy of the same frame that was made is closed; the next
   frame is whole (`show`, the front's clear); the failure is reported
   once (`error`, the page warns). **A stalled worker:** with
   `PAGE_MAX_PENDING` (4) copies pending, a frame is not taken; its
   flags stay for the next. Both count in `FrameStats.path.dropped`.
   `posted` counts the frames that left.
6. **Destroy** is as before: the page disposes `PageFrames` (a frame that
   still arrives is closed, not drawn) and terminates the worker (copies
   still pending go with it).

## Consequences

- With `frame_rate` 0 the weather no longer costs the text anything at
  night or on a cloudy day in Firefox (M37: 10.8–11.8 against 12 with the
  weather off; main 16–16.5 by the strip reading, r7 F2), for +0.3–0.5 W
  at night and +1.0–1.4 W on a cloudy day. Default Firefox gains 1.4–3.7
  ms unprompted at night and on a cloudy day (typed level) for +0.8–1.0 W
  at night and +1.7–1.8 W on a cloudy day (M37).
- Chromium at night (M37): median +0.2 to +1.0 ms unprompted, slow tenth
  +4.7 to +9.1 (18–19 → 23–27); typed +2.4 to +4.0 median (16.3–16.9 →
  19.3–20.3, still under the weather off's 21–23.5 there); watts level. **Chromium's cloudy day is
  unchanged**: its worker canvases draw the clouds at 20 frames a second
  (`CLOUD_FPS`, GPU), over `PAGE_MAX_FPS`, so it keeps the placeholders,
  which is what M31 measured for it (intended; the method review r7
  agrees).
- The main thread draws 12–15 sky pictures a second at night and on a
  cloudy day (Firefox), about 3 ms each by ADR 0194's figure (so 3.6–4.5 %
  of the main thread, not measured at these rates); jank on the main thread now delays a drifting sky's picture too.
- A night's shooting star (60) or a transition (30) puts the sky on the
  placeholders for its duration and `PAGE_HOLD_MS` after (M31's night
  runs: 208–303 frames at 60 in each). The switches' pictures were checked
  for blank or out-of-order frames in stage 95 (M29f), not at night.
- The worker keeps two buffers of its own pair alive instead of making
  new ones; each frame still allocates the copies (closed by the page).
- `FrameStats.path` has `dropped`.

## Alternatives rejected

- **Raise the threshold to 20** (Chromium's clouds on the page path too):
  not measured; Chromium's page path at 12 frames a second is its worst
  case (M31, lead 3). Measure first if the owner wants it.
- **Keep `transferToImageBitmap`:** +1.9 W against +1.2 (default
  Firefox), +1.5 against +0.5 (`frame_rate` 0), the text the same (M36).
- **Dirty rectangles at night** (lead 2): half of each picture at best,
  and a per-frame comparison or the modules' own bookkeeping to find it.
- **A smaller picture or a lower drift rate:** visible; not without the
  owner's pictures and yes.
- **Drop a frame whose copy resolves after a switch** (instead of the
  ordered outbox): a frame with `show` could be lost, and the page would
  then never show its pair until the next whole frame; ordering keeps
  every flag where it was made.

## Addendum (2026-12-07, stage 97): Chromium's night back on the placeholders

**Rule.** The page path's top content rate depends on where the weather's
canvases draw (`Env.cpu`, from `glassBlurCheap`):

- on the CPU (Firefox): `PAGE_MAX_FPS` = 15, unchanged: a settled day (3),
  a drifting night (12) and a cloudy day (15) on the page path;
- on the GPU (Chromium): `PAGE_MAX_FPS_GPU` = `FPS_STILL` (3), ADR 0194's
  original threshold: a settled day on the page path; a drifting night
  (12) and a cloudy day (20) on the placeholders.

One condition in `present` (`engine.ts`), no special case for night: the
sky's content rate is either `FPS_STILL` (every busy module still, no mix
value moving) or at least `FPS_SLOW`, so any cap from 3 to 11 draws the
same line; 3 is the one ADR 0194 measured. Anything else at the slow
rate (fog, any module drifting at `FPS_SLOW`) leaves the page path on
Chromium the same way (r8). Everything else (the content
rate, `PAGE_HOLD_MS`, the copies, the ordered outbox) is as above.

**Why.** Decision 1 kept Chromium's night on the page path for one path
in every browser. M37 (stage 96) measured what that cost Chromium: the
median +0.2 to +1.0 ms unprompted, **the slow tenth +4.7 to +9.1 ms**
(18–19 → 23–27), typed +2.4 to +4.0, watts level: no gain anywhere. The
page path exists for Firefox's early placeholder composite (ADR 0190,
0194), which Chromium does not have. The owner decided on 2026-12-06:
Chromium's night goes back on the placeholders (stage 97, goal 2).

**Expected.** Chromium at night back to main's figures before stage 96:
about 14–15 ms median / 18–19 slow tenth unprompted (against 15 / 23–27
with the page path). Firefox unchanged in every state; Chromium's
settled day and cloudy day unchanged. Confirmed by stage 97's M39 (two builds
that differ only by this condition, six runs a side with M39x; reviewed
in r8): Chromium night unprompted 15.1–16.8 / 24–27 → **13.4–14.4 /
17.9–18.9**, typed 17.4–18.6 / 30 → 16.6–17.0 / 26–27; page frames 529–561
→ 1; Firefox level (its code path is identical: it passes the 1 ms rule
on the code path, four runs a side cannot resolve 1 ms in default
Firefox, r8 F2); watts level.

**Tests.** `tests/unit/weather-page-path.test.ts` (a night on the GPU on
the placeholders, on the CPU on the page path; a settled day on the page
path either way; a cloudy day on the GPU on the placeholders),
`tests/e2e/weather-frames.spec.ts` (Chromium's night on the placeholders,
nothing posted; Firefox's on the page path).

**Note (stage 100, review r22 F6).** `Env.cpu` is
`!glassBlurCheap(navigator.userAgent)`, a test for `Gecko/` in the user
agent (`src/weather/support.ts`): the threshold is in effect per engine, by
the user agent, as the glass blur already was.

## Addendum (2026-12-10, stage 102): no page path outside Gecko

**Decision (the owner, 2026-12-10).** Chromium and WebKit, every engine
that is not Gecko, get no weather page path at all in this release. They
draw on the worker's canvases (the placeholders) always, exactly as
v0.31.6 did. Firefox is unchanged in every state.

**Rule.** The page decides, once, when the weather starts
(`weatherPagePath` in `src/weather/support.ts`: the user agent says
`Gecko/`, the same test as `glassBlurCheap` and so as the engine's
`Env.cpu`):

- Gecko: as before. `PageFrames` is made, `init.page` is set, the engine
  makes its own pair and takes the page path up to `PAGE_MAX_FPS` (15).
- Every other engine: no `PageFrames` (the page's pair gets no 2d context,
  is hidden from the start and stays so; the placeholders are shown from
  the start), `init.page` is false. The engine then makes no second pair,
  never runs `present`, posts no `frame` and no `placeholders`, posts
  `ready` with its first frame and idles as before stage 95: the code path
  that was already there for a page without 2d contexts ("without `page`").
  `FrameStats.path` is absent.

`PAGE_MAX_FPS_GPU` and the engine's branch on `Env.cpu` in `fastContent`
are removed: the engine has one threshold again and no engine test of its
own for the path; it does what `init.page` says. The page's pair stays in
the document where it was (four canvases, the same order): the balloons'
sky layer is placed after the page's back canvas (`balloons.ts`), and the
stylesheets address both pairs alike (`weather.css`, `phone.css`).

**The minimal form, not a restructured one.** Not making the page's two
canvases at all outside Gecko was considered and left: two hidden,
context-less canvases cost nothing that was measurable in stage 95 (M24:
a hidden pair costs the text nothing), and leaving them out would move the
balloons' anchor and change the document between engines for no gain.

**Why.**

- The page path exists for one thing: Gecko composites a page's
  placeholder of a worker canvas once too early on every paint and so
  holds the game text's picture back a screen refresh (ADR 0190, 0194).
  No other engine has that hold.
- ADR 0194 accepted about 1 ms in Chromium for "no flag, no browser
  detection" (its decision 4), one path for every browser. That ended
  with this ADR's first addendum, which gave the engine a branch by
  engine anyway. What was left outside Gecko was a second pair of
  canvases, the switching and a copy a frame on a settled day, for a
  problem those engines do not have.
- WebKit was never run on the page path (no Safari in any series or
  test, stage 102's "never measured"). This puts it back on the only path
  it ever ran, v0.31.6's, before the release.
- M67 (stage 102, 2026-12-10, Chromium 158, the default page with a free
  sky, unprompted text, 200 sends a run, four runs a side; the trial
  `trial/102-s3`, which told the page to show the placeholders from the
  engine's side): run medians 14.8 ms (14.3–15.9) without the page path
  against 15.4 (14.4–17.5) with it, level; mean slow tenth 20.5 against
  23.3; later than 20 ms 11.1 % against 20.1 %. Differences, bootstrap
  95 %: median −0.5 ms [−1.1, 0.0] over pooled sends ([−2.3, 0.8] with
  runs as the unit), slow tenth −4.0 [−5.4, −2.4] ([−8.2, 0.3]). A hint,
  not a proof at four runs: two of main's four runs ended on the
  placeholders (the free sky had moved them), and one of those was main's
  slow run. The decision does not rest on the hint; it rests on the three
  points above, and the figures say it costs nothing.

**Against the trial.** `trial/102-s3` kept the decision in the engine (no
own pair where `Env.cpu` is false, and `placeholders` posted at `init`),
so the page still made `PageFrames`, started with its own empty pair shown
and swapped on the first message. Here the page does not ask, so there is
nothing to swap and no message of the page path in any engine but Gecko.

**The review's fixes of stage 102 (F2) outside Gecko.** `pageOff`, `ready`
through the outbox and "no idle while the way back is held" are all
behind `this.other`, which is null without `init.page`: `ready` is posted
directly (the outbox is always empty), and the loop idles after three
quiet frames whatever happened before.

**Tests.** `tests/unit/weather-page-path.test.ts`: `weatherPagePath` by
user agent (Firefox yes; Chromium, Safari, an iPhone, none: no); without
`page`, for a settled day, a night, a cloudy day, rain and birds: every
frame on the placeholders from the first, no own pair, no copy, no
`frame`, no `placeholders`, `ready` alone, no `path` in the stats, also
across a fast spell, the hold and a `redraw`; an empty sky idles. The
page-path cases now run as a Gecko page (the harness sets the user
agent). `tests/e2e/weather-frames.spec.ts`: outside Gecko the placeholders
are shown and the page's pair hidden and never sized through a settled
day, a night, a cloudy day, rain and a settled day again, with no `path`
reported; Gecko's test is as before. `tests/e2e/phone-game-connection.spec.ts`
(the phone project is Chromium): the shown pair is the placeholders', and
both fronts have the phone's z-index.

**M68, on the build of this change (2026-12-10, 07:52–08:19).** Chromium
158, the default page with the default weather and a free sky, unprompted
text, 200 sends a run, `balanced`, mains, unlocked, the load guard clean
12 of 12, no run invalid; main 42a185d4 against this branch (built at
9e5441b2), six runs a side, ABBA by build in seven blocks
(`series-102-release.sh` with `W102_SERIES=m68`, `reduce-102.mjs`; data in
`~/.cache/webcockpit-latency/s102b/`). Every run of this build showed the
placeholders at both verifies; main showed the page pair at both in five
runs and ended on the placeholders in one.

| Build | Run medians, mean (range) ms | Mean p90 (range) | Later than 20 ms | W |
|---|---|---|---|---|
| main | 15.7 (15.1–16.5) | 24.8 (21.5–28.0) | 25.2 % | 5.08 |
| this build | 15.3 (14.3–16.4) | 22.2 (19.8–25.1) | 16.8 % | 4.98 |

This build − main, bootstrap 95 % over pooled sends (runs as the unit in
brackets): median −0.3 ms [−0.8, 0.1] ([−1.3, 0.6]); slow tenth −2.6
[−3.8, −1.7] ([−5.7, 0.3]); late share −8.4 points [−11.6, −5.2]
([−16.5, −0.3]); watts −0.10. The median is level. The slow tenth and the
late share are better in the same direction and by about the same amount
as M67's trial; with runs as the unit the slow tenth's interval still
touches zero, so it is a repeated hint and not a proof. Nothing is worse.
