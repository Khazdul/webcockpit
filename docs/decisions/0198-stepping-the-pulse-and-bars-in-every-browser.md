# 0198 — Stepping the pulse and the bars in every browser

- Status: Proposed (2026-12-07), stage 99 goal 3. Pending the final
  series M51 (`dist-m99` = `bench/99-main`, `dist-f99` = `bench/99-feat`)
  and its method review. Not merged until both hold.
- Revised after the code review r13
  (`notes/research/latency/review/r13-code-step-all.md`: PASS with notes):
  no scan at the start (F3), the dead `gaps` dropped (F5), F6 and F7
  recorded here; the e2e slide check recorded in the page (F2); the M51
  reducer `reduce-m51.mjs` (F1).
- Amends: ADR 0197 points 1 (the `still` argument and the sure 'vsync'
  of the shared answer), 3 (the quiet page's test, removed), 4 (the
  steps, now in every mode; its last bullet, the scan when 'asap' becomes
  known, removed), 7 (what the bench sees) and 8 (default Firefox and
  Chromium). On acceptance ADR 0197's status line gets "Amended by ADR
  0198". ADR 0196 (the balloons) is unchanged.
- Figures: stage 98 M46 (`docs/stages/98-loaded-clients-and-the-last-ideas.md`,
  trial `trial/98q` 651a735f, the `q-all` flag on one build).
- Related: `src/core/quiet-page.ts`, `src/core/frame-rate.ts`,
  `src/main.ts`, `tests/unit/quiet-page.test.ts`,
  `tests/unit/weather-balloons-asap.test.ts`, `tests/e2e/quiet-page.spec.ts`.

## Context

ADR 0197 steps the timers' pulse (`wc-tm-pulse*`) and the group fills'
slide (`.wc-gp-fill`) at 20 Hz only where the page's frames come as soon
as they are painted ('asap': Firefox's `layout.frame_rate` 0). Elsewhere
('vsync': default Firefox, Chromium) they ran on the browser's own clock.

Stage 98 M46 stepped them in every mode with a trial flag (one build,
`balanced`, weather off, two runs a side; text median by time, ms):

| | on the browser's clock | stepped |
|---|---|---|
| Chromium pulse | 65.7, 74.7 | 21.2, 18.2 |
| Chromium group | 53.3, 66.5 | 21.0, 21.4 |
| default Firefox pulse | 29.9, 27.6 | 25.8, 24.3 |
| default Firefox group | 27.2, 26.9 | 26.3, 24.5 (level by r9's rule) |
| still page (both) | level | level |

Watts were level or lower (Chromium −0.8 to −1.2 W, default Firefox
pulse −2.0 W). The owner (2026-12-07): stepping in every browser, yes, if
measurement and review hold; the 20 Hz steps are within the approved look
(stage 99, "Decided by the owner").

## Decision

1. **The quiet page steps `STEPPED` in every mode** ('asap', 'vsync', or
   no answer yet). A stepped animation's start (`animationstart`,
   `transitionrun` on the document) is taken at once, whatever the page's
   frames. ADR 0197 point 4's steps now run in every mode; the rest of
   points 4–6 is unchanged: one
   drift-corrected 50 ms grid (a grid more than four periods behind starts
   again from now), read everything then write, the extra pass that only
   pauses new ones and keeps the grid (r10 F4), finish at the end,
   cancelled ones dropped, the step capped at `QUIET_STEP_MAX_MS`, a hidden
   page (timer cleared, finite ones finished, infinite ones left paused;
   shown again, no jump), reduced motion unchanged.
2. **The quiet page runs no test of the page's frames.** With the steps the
   same in every mode it has nothing to decide, so ADR 0197 point 3 goes:
   the still-page test (`IDLE_TEST_MS`), the looks and the backoff
   (`STILL_LOOKS`, `IDLE_RETRY_MS`), the trust periods (`VSYNC_SURE_MS`,
   `VSYNC_FRESH_MS`), the fallback test with its hold (`SETTLE_MS`,
   `HOLD_MAX_MS`, `HOLD_CAP_MS`), and the `onFrameRate` switch to 'asap'.
   The page asks for no animation frame unless a balloon tests.
3. **No scan of the page.** ADR 0197 point 4's last bullet (every stepped
   animation on the page taken when 'asap' becomes known) goes with the
   switch. The module starts in `main.ts` before the Shell and its panes,
   so every pulse and slide starts after it and is taken from its start
   event; a `document.getAnimations()` at the start would find nothing in
   the app and costs a style flush on every load's boot path, the start
   page included (r13 F3). The draft's scan at the start was dropped for
   that reason; deferring it (a timeout, an idle callback) would keep a
   flush that finds nothing. The one thing it would cover, a stepped
   animation running before the module starts, cannot happen while the
   module starts first; a later caller that starts it after the panes
   would have to scan itself.
4. **`src/core/frame-rate.ts` keeps the page's answer for the balloons**
   (ADR 0196: tested at each launch onto an empty sky, `fresh` 0; 'asap'
   kept for the page's life; `onFrameRate` moves a balloon flying on
   frames to its timer). What only the quiet page's test used is removed:
   the `still` argument of `testFrameRate`, the sure 'vsync'
   (`frameRateSure`, the third argument of `noteFrameRate`), and
   `frameRateAt`, `frameRateTesting`, `frameRateLastTest`, and the
   intervals `detectAsap` collected for `data-wc-asap-gaps` (`gaps`, read
   by nothing now; r13 F5). The balloons' code is unchanged (comments
   only).
5. **Visible to the bench:** `<html data-wc-quiet-clock="timer">` is set
   when the module starts, in every mode: the steps are now the clock of
   these animations everywhere. (A build with ADR 0197 alone says 'timer'
   in 'asap' and 'frames' in 'vsync', so the attribute tells the two
   builds of the final series apart in default Firefox and Chromium.)
   `window.__wcQuiet` keeps `mode()` (now the page's answer from the
   balloons' tests, null before any; the steps do not read it),
   `stepped()`, `steps()`, `adopts()`, and `tests()`, which is always 0
   and kept so that the bench's verify line (`series-98-m43.sh`) still
   reads. `<html data-wc-asap-gaps>` was written by the quiet page's tests
   only and is no longer written (the balloons never wrote it): on a build
   with this ADR `run-m45.sh` / `m45-count.mjs` read null there and 0 from
   `tests()`, and only `data-wc-balloon-clock` says the balloons' mode.
   The final series is reduced by `reduce-m51.mjs` (r13 F1): feat 'timer'
   in every client and its pulse and fills paused, `tests()` 0; main
   'frames' (or nothing before its test) in default Firefox and Chromium,
   'timer' under `frame_rate` 0.

## Consequences

- Expected (M46, to be confirmed by M51 on two builds): Chromium's text
  under a pulse or a sliding bar from about 50–75 ms to about 20 ms;
  default Firefox's under a pulse about 3–4 ms faster; the group in
  default Firefox level or a little faster; under instant paint as ADR
  0197 measured (M43b). Watts level or lower.
- Default Firefox and Chromium now run a 20 Hz timer while a pulse or a
  slide runs: in Chromium the pulse's opacity animation no longer runs on
  the compositor alone; the main thread writes its time 20 times a
  second (M46: client CPU 46 → 24 % for the pulse, 22 → 25 % for the
  group).
- The pulse and the bars move in 20 Hz steps in every browser (the
  approved look). On a screen of 120 Hz or more the steps are relatively
  coarser than on 60 Hz, but the same 50 ms in time.
- No still-page test at the boot and no held pulse before an answer: the
  50 ms hold of ADR 0197 point 3 (r10 F1, F5) cannot happen any more, and
  a page that never goes still (a fight from the connect, M43 m43-f-r1)
  can no longer read a wrong 'vsync' and burn 45 W: its pulse and bars
  are stepped whatever any test says.
- The balloons now test alone, at their first launch onto an empty sky
  (as before ADR 0197). A balloon launched on an instant-paint page no
  longer finds 'asap' already known from the quiet page's boot test, so
  it tests (about 5 ms under `frame_rate` 0) as in stage 96. r10 F6 (a
  balloon's test spoilt by a running pulse) gets milder: a stepped pulse
  is paused and only written 20 times a second.
- **Left as they are (r13):**
  - F6: a stepped animation cancelled and played again on the same object
    sends no start event, so it runs on the browser's clock until its
    element starts a new one. Nothing in `src` does this; Playwright's
    `toHaveScreenshot` with `animations: 'disabled'` (its default) does,
    so a pulse after such a screenshot may run unstepped for the rest of
    that test. Noted in the module's header.
  - F7: Firefox coarsens `Animation.currentTime`
    (`privacy.reduceTimerPrecision`); each step reads it back, so a pulse
    can run slow by at most about 2 % at a 1 ms resolution, and two pulses
    drift apart by well under a frame a minute. Not visible; it now
    applies in every Firefox, not only under `frame_rate` 0. If it ever
    matters: keep each animation's own time in a `WeakMap`.
- Reverting is the revert of this ADR's commits: ADR 0197's code is on
  `main` before them.

## Alternatives rejected

- **Keep the quiet page's test and step in every mode** (the `q-all`
  trial): the test would decide nothing; it only cost a test, the looks,
  the hold and its timers. Removed.
- **Keep the 'asap'-only steps in default Firefox and Chromium** (ADR
  0197): the text held 1–4 frames in Chromium while anything moves, and
  about 3–4 ms in default Firefox under a pulse (M46).
- **A scan at the start, or deferred to a timeout or idle callback**
  (this ADR's draft): a style flush on the boot path that finds nothing in
  the app (point 3, r13 F3).
- **Write `data-wc-asap-gaps` from every test in `frame-rate.ts`** (so
  the balloons' tests are logged too): a DOM write in the balloons' path
  that ADR 0196 never had, for a bench signal no current series needs.
  `data-wc-balloon-clock` already says the balloons' mode.
- **'frames' or no `data-wc-quiet-clock` in 'vsync'**: wrong now that the
  steps run there; 'timer' everywhere says what the module does.
- **A higher rate in vsync browsers (30 or 60 Hz)**: more main-thread
  writes and more chances to fall on the text's frame; 20 Hz is what M46
  measured and the owner approved. Goal 3's "below 20 ms" work (stage 99)
  may revisit where the steps fall, not their rate.
