# 0201 — The resting vignette at 3 Hz in Firefox

- Status: Superseded by ADR 0202 (vignette). Was: Accepted (2026-12-08),
  stage 100 goal 2. Measured first in M56
  (one build, the trial flag `rest-fps:3` as the arm, two runs a side);
  the method review of M56, r24 (`notes/research/latency/review/r24-method-m56.md`),
  applied (F2: the time step, decision 4; F4: the gate); the code review
  r25 applied; the final series M56b on two builds (`bench/100-vmain`
  954bcfae against `bench/100-vfeat` c22f7c84, whose `src` diff has the
  same patch-id as this branch) and its method review r26
  (`r26-method-m56b.md`, PASS with notes) decide it.
- Figures: stage 100 M56b and M56 (`docs/stages/100-the-last-latency-pass.md`,
  build `trial/100` 9c1dfc91, flag `rest-fps:N` in
  `src/weather/worker/trial100.ts`; reduced data
  `~/.cache/webcockpit-latency/s100/m56-reduced.txt`, `m56b-reduced.txt`). Invisibility:
  `notes/research/latency/vignette-steps-100.md` and its render script
  `vignette-steps-100.mjs`.
- Amends: ADR 0195 (the content rates that decide the page path: a
  resting cockpit's body module now asks FPS_STILL in Gecko, so it goes
  on the page path at 3 frames a second instead of 12). ADR 0195's status
  line says "Amended by ADR 0201".
- Related: ADR 0194 (the page path), ADR 0195 and its stage 97 addendum
  (`PAGE_MAX_FPS`, `PAGE_MAX_FPS_GPU`), ADR 0091 (`glassBlurCheap`, the
  Gecko test behind `Env.cpu`); `src/weather/worker/body.ts` (`fps`,
  `REST_SETTLED`, `SLEEP_GONE`), `src/weather/worker/env.ts` (`Env.cpu`,
  `FPS_STILL`), `src/weather/worker/engine.ts` (the content-rate floor,
  `DT_MAX_STILL`), `tests/unit/weather-body-rate.test.ts`,
  `tests/unit/weather-engine.test.ts`.

## Context

The body module (`body.ts`) darkens the screen's edges while the
character rests or sleeps: a breathing vignette over the whole front
canvas. It asked FPS_SLOW (12 Hz) for it. Resting happens indoors and by
day too, so in default Firefox (`Env.cpu`: its canvases draw on the CPU,
content up to `PAGE_MAX_FPS` 15 goes on the page path) a resting
character kept a 12 Hz page-path paint going on the main thread, beside
the text.

M56 (default Firefox, rule W, two runs a side, mean of run medians):

| state | text median | p90 | slow tenth | idle W |
|---|---|---|---|---|
| standing (nothing drawn) | 11.9 | 15.8 | 23.4 | 2.21 |
| resting, main (12 Hz) | 19.4 | 28.1 | 31.8 | 8.13 |
| resting, `rest-fps:3` | 15.3 | 27.8 | 32.2 | 4.33 |

Resting at 12 Hz holds the text **+7.5 ms** against standing and costs
**5.9 W**. The final series M56b (two builds, six runs a side in default
Firefox, mean of run medians):

| client, resting | main | this change | change |
|---|---|---|---|
| default Firefox | 18.2 (17.0–19.0), 8.13 W, 39 % | 14.2 (13.4–15.1), 4.34 W, 11 % | **−4.0 ms, different** (r9); p90 −1.1, slow tenth −1.7; **−3.8 W**, CPU −28 points |
| Firefox `frame_rate` 0 (4) | 11.1, 7.81 W | 11.9, 4.01 W | +0.8 level, at the still page's floor (stand 11.8–11.9 beside it: r26 F5); −3.8 W |
| Chromium (2) | 15.6 | 15.5 | −0.1 level (identical path) |

Standing and sleeping level in both Gecko modes (identical path).

## Decision

1. **`fps()` gives FPS_STILL (3) for the resting vignette alone, in
   Gecko only.** All of these must hold, else the rates are as before
   (FPS_FAST for a stun, flash, fresh blood or the heartbeat wash;
   FPS_SLOW otherwise):
   - `Env.cpu` (the worker's existing Gecko test, `!glassBlurCheap(ua)`,
     `/\bGecko\/\d/`; no new agent test): Firefox. Chromium and Safari
     (`like Gecko`) keep 12 Hz.
   - The resting mix value settled: `1 − rest ≤ REST_SETTLED` (0.003).
   - The sleeping one gone: `sleep < SLEEP_GONE` (0.0005).
   - No stun or flash (the existing FPS_FAST tests), no heartbeat wash
     (`down < 0.001`, `dying < 0.01`), no blood at all (fresh or drying),
     the settled position neither dying nor incapacitated.
2. **The settle guards.** The mix eases with MIX_TAU 0.9 s, so a 1/3 s
   step moves `rest` by 0.31 · (1 − rest). The vignette's alpha is
   `rest · 0.1 · (0.8 + 0.2 · breathe)` over a picture whose corner alpha
   is 248: at 1 − rest = 0.003 the ease adds 0.023 of an 8-bit level a
   step. Waking to rest, the sleep's part (≤ 0.38 · sleep, its ease and
   its breathing) adds ≤ 0.133 · sleep · 248 = 0.016 at 0.0005. With the
   breathing's 0.94 the worst step stays under one level: sitting down,
   standing up and waking fade at 12 Hz (or faster: the engine runs every
   module at FPS_FAST while a mix value is more than 0.002 from its
   target) and drop to 3 Hz only once the change is invisible per step, at the same
   tempo. The
   guards are the module's own; they do not rely on the engine's floor.
3. **Against what M56 measured.** `rest-fps:N` replaced FPS_SLOW in every
   non-fast case, in both engines, from the first frame. The build keeps
   M56's resting state exactly (settled, Firefox: 3 Hz) and differs in:
   (a) the settle guards (M56's bench state was settled before its
   warm-up, so they change nothing there); (b) Gecko only; (c) sleeping,
   dried blood and any non-resting state keep FPS_SLOW; (d) the time step
   (decision 4): in the trial the body's clock ran at 75 % at 3 Hz.
4. **The body module advances by real time at FPS_STILL** (r24 F2).
   The engine clamps every module's step to `DT_MAX` 0.25 s, so at 3 Hz
   (frames 1/3 s apart) the body's clock ran at 75 % and a breath took
   ≈ 7.3 s instead of 5.5 s. A module may now opt in
   (`Module.realStep`); only the body module does. Its slot, at FPS_STILL
   or below, gets up to `DT_MAX_STILL` = 1.5 / FPS_STILL = 0.5 s a frame:
   its real step, a stall still clamped. Every other module, and the body
   module above FPS_STILL, keeps `DT_MAX` exactly as on main.

## Finding and proposal: the settled day sky's clock at 3 Hz

The same clamp slows the sky. A settled day sky at FPS_STILL advances its
clock (`T`, Σ dt) by 0.25 s a frame while the frames come 1/3 s apart:
day life's tufts and the sun's ray pulse (about every 20 s) run at 75 %
of their designed tempo whenever the loop crawls at 3 Hz (every engine),
and at full tempo whenever something lifts the loop. **Not changed
here:** any change to the sky's look is the owner's call. The proposal:
the sky opts in too (`realStep: true` in `sky.ts`, one line), giving it
the tempo it was designed at, a third faster than it has run at 3 Hz
since the still rate came. The director's own step (the loop's `dt`) is
also clamped to `DT_MAX`; at a 3 Hz loop the mix rests and no turn runs
(both lift the loop), so nothing it advances moves there.

## Invisibility (per step, at the same tempo)

From `vignette-steps-100.md` (analytic, corner pixel a = 248; and the real
module rendered on a fixed clock for 11 s, Chromium and Firefox identical):

- Analytic largest step: resting at 12 Hz 0.24 of a level, at 3 Hz
  **0.94** (over white; 0.75 over grey 204, 0.11 over a dark background).
- Rendered: at 12 Hz only 20 of 130 frames change any pixel, each by one
  level; at 3 Hz 18 of 31, by one level (alpha and over white, 204 and
  26). The 12 Hz vignette is already a series of one-level steps a few
  times a second; at 3 Hz they land at slightly different moments. The
  front layer's mask (`applyMask`) only lowers the steps.

## Why not Chromium

In Chromium FPS_STILL is `PAGE_MAX_FPS_GPU`: a resting cockpit's
weather would go on the page path, which Chromium's stage 97 addendum
keeps off at 12 Hz for a reason. M56, Chromium S3: text median −1.7
(different) but **p90 +3.8 and slow tenth +6.2 ms**, CPU +2.7 points;
against standing the slow tenth +10.2 (12 Hz: +4.1). The watts fall
(−1.3 W), the slowest replies get worse: it fails the rules.

## Why not sleeping

The sleeping vignette is 0.30–0.38 and breathes four times as much: at
3 Hz its step is **3.75 levels** analytic, **4** rendered (49 % of the
pixels in one step), visible as a faint flicker on a bright corner. At
12 Hz it is one level. M56's sleep at 3 Hz in Firefox (−1.6 text, level;
−3.7 W) does not buy the look; a 6 Hz sleep (≈ 2 levels) is a taste
question for the owner, not taken here.

## Consequences

- Default Firefox, resting: the 12 Hz page-path paint goes to 3 Hz;
  the typical reply about 4 ms sooner (M56b: 18.2 → 14.2 ms), the p90 and
  the slowest tenth a little better (−1.1, −1.7), −3.8 W. It is still
  +2.3 ms and +2.2 W over standing (a 3 Hz page path, as a settled day sky).
- Chromium, Safari and every other state keep their rate. Every other
  module keeps main's clock (the settled day sky's 75 % at 3 Hz is a
  proposal above, not changed).
- A change of position is a message to the worker, which brings a loop
  at FPS_STILL back to FPS_SLOW at once (engine.ts, as for a settled day
  sky); the new mix target then floors every module at FPS_FAST. A stun,
  blood or the heartbeat switch to FPS_FAST as before.
- Invisible per step, at the same tempo: the breathing keeps its 5.5 s.
