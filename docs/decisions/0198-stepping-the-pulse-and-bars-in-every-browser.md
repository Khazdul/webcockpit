# 0198 — Stepping the pulse and the bars in every browser

- Status: Accepted (2026-12-08), stage 99 goal 3, after the final series
  M51 and M51p (`balanced` and `performance`; `dist-m99` = `bench/99-main`
  48edc010, `dist-f99` = `bench/99-feat` a5f18fea, both on main 59eac4c7)
  and the method review r15
  (`notes/research/latency/review/r15-method-m51.md`: PASS with notes).
  Amended by ADR 0200 (stage 100: the Statistics slide-ins, stepped in
  Blink only; proposed).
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
- Figures: stage 99 M51 (`docs/stages/99-text-first-while-things-move.md`),
  as r15 F9 allows them. The idea came from stage 98 M46
  (`docs/stages/98-loaded-clients-and-the-last-ideas.md`, trial
  `trial/98q` 651a735f (now tag `archive/trial-98q`), the `q-all` flag on
  one build).
- Related: `src/core/quiet-page.ts`, `src/core/frame-rate.ts`,
  `src/main.ts`, `tests/unit/quiet-page.test.ts`,
  `tests/unit/weather-balloons-asap.test.ts`, `tests/e2e/quiet-page.spec.ts`.

## Context

ADR 0197 steps the timers' pulse (`wc-tm-pulse*`) and the group fills'
slide (`.wc-gp-fill`) at 20 Hz only where the page's frames come as soon
as they are painted ('asap': Firefox's `layout.frame_rate` 0). Elsewhere
('vsync': default Firefox, Chromium) they ran on the browser's own clock.

Stage 98 M46 stepped them in every mode with a trial flag on one build
and made the text much faster in Chromium and under a pulse in default
Firefox. The owner (2026-12-07): stepping in every browser, yes, if
measurement and review hold; steps of 20 Hz or more for the pulse and the
bars are within the approved look (stage 99, "Decided by the owner").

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

- **Measured (M51, r15 F9).** The text by time (default Firefox rule W,
  Chromium S3): run medians min–max (mean) / the mean of the run p90s,
  ms; at rest package W and client CPU (heavy: the sends phase).
  `balanced`, weather off, ABBA:

  | client, state (runs a side) | main (ADR 0197) | feat (this ADR) | f − m |
  |---|---|---|---|
  | default Firefox still (2) | 11.8–12.4 (12.1) / 14.6; 1.9–2.3 W | 11.6–12.1 (11.9) / 13.9; 2.0–2.1 W | level (−0.2 / −0.8) |
  | default Firefox pulse (6) | 28.6–30.8 (29.9) / 36.4; 5.3 W, 81 % | 23.3–25.9 (24.7) / 36.0; 4.0–4.3 W, 31–32 % | **−5.2** / −0.4 (slow tenth level); −1.1 W |
  | default Firefox group (6) | 27.7–29.4 (28.6) / 35.2; 4.3–4.6 W, 35 % | 25.2–28.0 (26.9) / 35.0; 4.3–4.5 W, 39 % | level by r9 (−1.7 / −0.3); +4 points CPU |
  | default Firefox heavy (2) | 29.4–31.0 (30.2) / 35.5; 6.4–6.6 W, 85–88 % | 23.6–24.8 (24.2) / 32.8; 5.1 W, 40–41 % | **−6.1** / −2.7; −1.4 W |
  | Chromium still (2) | 14.0–14.3 (14.1) / 18.6 | 14.1–14.2 (14.2) / 18.8 | level (0.0 / +0.1) |
  | Chromium pulse (3) | 45.1–59.3 (53.1) / 61.4; 4.0–4.3 W, 56–58 % | 18.9–20.0 (19.5) / 29.8; 3.8–3.9 W, 23–28 % | **−33.7 / −31.6**; −0.3 W |
  | Chromium group (3) | 44.1–44.6 (44.4) / 56.4; 3.6–4.2 W, 30–34 % | 18.8–24.1 (21.3) / 30.7; 3.7–3.9 W, 25–26 % | **−23.1 / −25.7**; level W |
  | Chromium heavy (2) | 59.9–61.4 (60.6) / 66.6; 4.4–4.7 W, 60–61 % | 23.5–23.9 (23.7) / 34.7; 4.4–4.6 W, 28–29 % | **−36.9 / −31.8** |
  | `frame_rate` 0 pulse (2) | 11.9 (11.9) / 14.5; 4.3–4.5 W | 11.9–12.2 (12.1) / 15.4; 4.1–4.2 W | level (+0.1 / +1.0) |
  | `frame_rate` 0 group (2) | 11.5–12.0 (11.8) / 15.9; 5.1–5.2 W | 11.3–11.5 (11.4) / 14.7; 5.2 W | level (−0.4 / −1.1) |

  `performance`, 2 runs a side (supporting evidence, not a test of the
  1 ms rule for default Firefox, r15 F3): default Firefox pulse 26.5 →
  19.5 ms (−7.0; −3.1 W), group level (+0.5 / −1.0; +0.2 W at rest,
  +0.5 W in the sends); Chromium pulse 54.8 → 13.6 ms, group 47.1 →
  12.4 ms.
  - In short: Chromium while something moves about 45–60 → about
    19–21 ms (`balanced`), 12–14 ms (`performance`); default Firefox under
    a pulse about 30 → 25 ms (`balanced`), with a group bar sliding level.
    Nothing worse anywhere, and less power in every moving state except
    the default Firefox group (level: within 0.2 W at rest, 0.5 W in a
    fight). No state comes near the rule's +3 W or one core.
  - Client CPU % depends on the cores' clock and is comparable only
    within one series (r15 F4); the figures above are M51's own (ABBA,
    one night). Main's Chromium pulse is a range (45–59 ms: one or two
    held frames, r11 F3), not its mean alone.
- **The steps run on the main thread in every browser** (r15 F5, F7).
  While a pulse or a slide runs, the main thread writes their times 20
  times a second; in Chromium the pulse's opacity and the fills'
  transform no longer run on the compositor alone. So a long main-thread
  task now freezes the pulse or the bars for its length, where before the
  change Chromium's compositor (and Gecko's off-main-thread animations)
  would have kept them moving. Seen once in M51: a 350 ms stall at rest in
  a `performance` Chromium group run (1 step interval in 1311), never
  under text.
- **The look (r15 F6).** The pulse and the bars move in 20 Hz steps in
  every browser, within the approved rule (steps of 20 Hz or more). The
  steps are written on a 50 ms grid (20.0 a second, gap median
  49.8–49.9 ms; under a 40-line reply p99 ≤ 58.9, largest ≤ 65.0 ms), but
  in default Firefox and Chromium they reach the screen on its frames: on
  a 60 Hz screen 1–13 % of the step intervals are one frame long or short
  (33 or 67 ms instead of 50; default Firefox 5.6–8.9 % even at rest), and
  none longer than 75 ms during a fight (`balanced`). This is not "no
  visible change": the owner's approval was seen under instant paint, and
  the group fills under steps have not been looked at in any browser. The
  stage 99 test guide asks the owner to look at the pulse and a sliding
  group bar during a fight in default Firefox and in Chromium.
- On a screen of 120 Hz or more the steps are relatively coarser than on
  60 Hz, but the same 50 ms in time.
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
  0197): the text held 2–3 frames in Chromium while anything moves
  (45–61 ms against 14 on a still page), and about 5 ms in default Firefox
  under a pulse (M51).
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
  writes and more chances to fall on the text's frame; 20 Hz is what M51
  measured and the owner approved. Goal 3's "below 20 ms" work (stage 99)
  may revisit where the steps fall, not their rate.
