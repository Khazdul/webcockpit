# 0199 — The start sky on a timer under `layout.frame_rate` 0

- Status: Proposed (2026-12-08), stage 99 goal 1. Pending the final
  series M48b (`notes/research/latency/run-m48b.sh`, builds `dist-m99s` =
  `bench/99s-main`, `dist-f99s` = `bench/99s-feat`) and a method review.
- Figures: stage 99 M48 (`docs/stages/99-text-first-while-things-move.md`,
  trial `trial/99` a2963836, flag `sky-tick-asap:16.667`, never merged;
  pixel check `notes/research/latency/sky-pix-99.mjs`, trial/99 85482f41).
- Related: ADR 0124 (the start sky), ADR 0196 (the test for 'asap' and the
  balloons' drift-corrected timer), ADR 0197 (the page's one answer,
  `src/core/frame-rate.ts`); `src/start/sky/index.ts`,
  `tests/unit/start-sky-clock.test.ts`, `tests/e2e/start-sky-clock.spec.ts`.

## Context

The start sky's engine (ADR 0124) steps its loop on animation frames and
paints each canvas by its own pace in ms (the bodies at ~30 Hz while stars
move, else ~10; the clouds ~30; rain and snow by tier). On a screen's
refresh that is 60 steps a second. Under Firefox's `layout.frame_rate` 0
(the latency report's advice for the fastest text) an animation frame
comes as soon as the last is done: M48 counted about **116 000 loop steps
a second**, 1.6 cores and 36–40 W package on the start page, against
7.7–8.9 W with the engine off and 11.5–18.1 W in default Firefox. The
loop alone, painting nothing, kept 24–26 W of it: the spin, not the
painting. The layers, gated by ms, repainted at about 36 Hz (28 ms on a
spinning loop), a rate no screen gives.

M48's trial arm (the loop on a drift-corrected 1000/60 ms timer once the
page's test said 'asap') saved 22 W on `balanced` and 18–19 W on
`performance`, within 0.4 W of the same timer always, and left instant
paint 2–4 W over default Firefox. It engaged in all eight real-window
runs (the page's test said 'asap' about 3.1 s after the load). In default
Firefox and Chromium it stayed on frames and was level. On a fake clock
the clouds canvas was identical to the frame loop's in every arm and the
bodies canvas differed only by the steps' phase (as two frame runs that
started apart do).

## Decision

1. **The sky decides from its own frames.** While it runs on animation
   frames it reads their spacing: four intervals in a row under 3.5 ms
   (ADR 0196's bound, `ASAP_TEST`; no screen's refresh up to 240 Hz gives
   one) are 'asap'. It records the answer for the page
   (`noteFrameRate('asap')`: kept for the page's life) and moves to the
   timer at once, within the first few milliseconds of its run. Where the
   page already knows 'asap' (the balloons' or the quiet page's test), it
   takes the timer from its first step. A page answer of 'vsync' changes
   nothing, and the sky records no 'vsync' of its own.
   - Not the page's test alone: the sky's own steady paints could make a
     slow painter's test unsure, and on this machine the test came only
     3.1 s after the load, 3 s of spin. Reading the sky's own frames
     needs no extra frames and cannot be fooled the same way: between
     its paints (every ~32 ms) the loop's frames are tens of µs apart.
   - In a row, not ADR 0196's count over a 500 ms test: the sky reads
     its frames for minutes, and a stray short interval in a vsync
     browser must not add up.
2. **The timer:** due times k × 1000/60 ms from an origin, whatever each
   timer's lateness; a step more than four steps behind (a stall, the
   first step after a pause) counts again from now. The same as the
   balloons' clock (ADR 0196). The sky never goes back to frames (the
   page's 'asap' is kept).
3. **Unchanged:** every layer's repaint gates (ms-based; on the 60 Hz
   timer they give the same 30 / 10 / 30 Hz as a 60 Hz screen), the
   quality tiers and their check (the timer's 16.7 ms gaps are below the
   22 ms "dropped frames" bound), the calm rate, reduced motion's still
   sky every 2 s, `?skyFreeze`, the pause and the hidden page (the timer
   is cleared with the frame; shown again, it starts from now), dispose.
   In vsync browsers nothing changes: the loop stays on frames, locked to
   the scan-out.
4. `data-sky-clock` (`raf` | `timer`) on the sky's root and `clock` in its
   stats tell which runs (tests, the bench, `?skyStats`).

## Consequences

- Under `frame_rate` 0 the start page should come from 36–40 W to about
  14–22 W (M48's `fix`), within about 4 W of default Firefox. The rest,
  not traced: the page commits about 100 pictures a second under
  `frame_rate` 0 even with the engine off, and each timer step is painted
  at once, off the screen's cadence.
- A timer step's phase against the scan-out is arbitrary: a step 0–2 ms
  late can hold or skip a picture where frames would not (the balloons'
  4–14 % uneven pictures, ADR 0196). The sky's layers move a pixel or
  less a step at 30 or 10 Hz, so this should be far below what the
  balloons show; the final series records it with the glass recorder.
- The sky's 'asap' reaches the page: a balloon later in the session (in
  the cockpit, after the sky is disposed) takes its timer at once
  instead of testing (ADR 0196's answer is the page's, ADR 0197).
- The page's own test (on `main`, the quiet page's after the boot) is no
  longer fooled by the sky: the sky has answered first. With stepping in
  every browser (ADR 0198, stage 99 goal 3) the quiet page no longer
  tests at all; the balloons never run on the start page.
- **What remains:** a screen of 285 Hz or more (frames under 3.5 ms
  apart) would read as 'asap' (as ADR 0196's test would): the sky would
  step at 60 Hz there, not at the screen's rate, and the balloons would
  take their timer. A browser that gives fast frames only now and then
  (never seen) would stay on frames.
