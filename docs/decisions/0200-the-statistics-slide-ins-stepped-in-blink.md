# 0200 — The Statistics slide-ins stepped in Blink

- Status: Accepted (2026-12-08), stage 100 goal 1, after the final series
  M55b and the method review r23
  (`notes/research/latency/review/r23-method-m55b.md`: PASS with notes); the
  code review r21, `notes/research/latency/review/r21-code-stats-step.md`:
  PASS with notes, F1–F9 applied). Branch `feat/100-stats-step`.
- Figures: stage 100 M55 (`docs/stages/100-the-last-latency-pass.md`,
  one build `s100/dist-t100` = `trial/100` a605bd4a with the trial flags
  `st-slide:off` / `st-slide:step` as arms, two runs a side), read with
  the method review r20
  (`notes/research/latency/review/r20-method-m55.md`: PASS with notes;
  F6 the gate, F7 the final series, F8 the wording).
- Amends: ADR 0198 ("stepping in every browser"): the first animation
  the quiet page steps in one engine and not in the others. ADR 0198's
  status line says "Amended by ADR 0200".
- Related: ADR 0134 (the Statistics pane), ADR 0197 and ADR 0198 (the
  quiet page); `src/core/quiet-page.ts` (`quietStep`, `QuietPage.take`,
  taken from `trial/100` 2fe22f88), `src/core/engine.ts` (`isBlink`),
  `src/chrome/stats-pane.ts` (`slide`), `tests/unit/quiet-page.test.ts`,
  `tests/unit/engine.test.ts`, `tests/unit/stats-pane-slide.test.ts`.

## Context

A new kill starts two 200 ms Web Animations in the Statistics pane
(`el.animate()`, transform and opacity): the card slides in, and the
previous card's kill slides up into the list. A reply that comes while
they run waits for their frames, as the text did for the pulse and the
group bars before ADR 0198. They send no `animationstart` /
`transitionrun`, so the quiet page never saw them.

M55 made them a bench state: each send carries a kill 530 ms before the
reply, so the pane's update and both slides start 28–41 ms before the
text (run medians; p10–p90 23–51, r20 F1; 91–97 % of sends inside a
slide). Text median, mean of two run
medians (min–max), ms:

| client | none (slides on the browser's clock) | off (no slides) | step (20 Hz) | step − none |
|---|---|---|---|---|
| Chromium (S3) | 28.3 (27.7–29.0) | 14.5 (14.3–14.7) | 14.4 (13.6–15.2) | **−13.9, different** |
| default Firefox (W) | 34.3 (34.1–34.5) | 28.7 (27.8–29.6) | 30.2 (27.7–32.7) | −4.1, level by r9 |
| Firefox `frame_rate` 0 (W) | 9.3 (9.0–9.6) | 7.7 (7.6–7.9) | 11.9 (11.7–12.0) | **+2.5, different** |

Watts at rest level in every arm (2.1–2.7 W); Chromium's sends phase and
client CPU level (r20 F6), its slowest tenth −17.7 ms.

## Decision

1. **The quiet page takes a pane's own Web Animation.** `quietStep(a)`
   (module level, for the page's current quiet page) and
   `QuietPage.take(a)`: called right after `animate()`, in the same
   task, it pauses the animation where it stands (so it never runs on
   the browser's or the compositor's clock), then the 50 ms grid moves it
   on and finishes it at its end, as ADR 0198 point 1 does for the
   others. One already taken, cancelled or finished is left alone; on a
   hidden page a finite one is finished at once. Without a quiet page
   (unit tests, the exported HTML replay) the animation is left as it is.
   `adopts()` counts each one taken, for the bench's verify (r20 F7.3),
   as well as the adopt passes for the CSS animations (one per batch); a
   finite one finished at once on a hidden page is not counted (r21 F9).
   The `stats` bench state runs no pulse or fills, so there the count is
   the slides alone.
2. **The Statistics pane's two slide-ins go through `slide()`**
   (`stats-pane.ts`), which hands them to `quietStep` **in Blink only**.
   In Chromium a slide is 4–5 pictures over 200 ms (20 Hz), within the
   owner's approved look (steps of 20 Hz or more, stage 99). Under
   reduced motion nothing changes: the slides do not run.
3. **The gate is a positive Blink test** (r20 F6), `isBlink()` in
   `src/core/engine.ts`, asked once per page: User-Agent Client Hints
   first (`navigator.userAgentData.brands` names 'Chromium': Chrome,
   Edge, Opera, Brave, Vivaldi, Samsung Internet; only in a secure
   context), else the agent string (`Chrome/<n>` or `Chromium/<n>`, and
   none of `CriOS/`, `EdgiOS/`, `FxiOS/`, `OPiOS/`: only a guard, as
   today's iOS agents do not say `Chrome/`, r21 F7). Tested on real agent
   strings. **Known false positives, accepted** (r21 F7): on the
   agent-string path only, legacy EdgeHTML (`Chrome/70 … Edge/18`, end of
   life 2021), and a Firefox or Safari whose agent string is overridden to
   Chrome's (an extension, `general.useragent.override`, Safari's Develop
   menu). Firefox and Safari have no `userAgentData` in any context, so
   such a spoof is stepped even over https. It is rare and costs at most
   the `frame_rate` 0 regression below; no feature check is added. `!Gecko` (`glassBlurCheap`, Env.cpu) was not reused: it is
   true for WebKit too.

### The exception to ADR 0198

ADR 0198 steps the pulse and the group bars in every browser. The
slide-ins are the first stepped animation that Gecko does not step:

- **Default Firefox: undetermined.** The pane's own update already holds
  the text (send → output DOM 11–12 ms in `off`, against 4.1 on a still
  page: Firefox lays out and paints the pane right when the reply comes),
  and stepping cannot take that back, since the first stepped picture is
  the same paint. The two `step` runs are bimodal (27.7, 32.7), and a
  second mover in the right dock's other track confounds the Gecko arms
  (r20 F3, F4). "When unsure, don't build."
- **`layout.frame_rate` 0: forbidden by the rules.** Unstepped, the slides
  are a 200 ms paint spin on the main thread that happens to carry the
  text out sooner (9.3 ms, about +4.6 W while they run). Stepped, the
  text is back on the page's floor (11.9 against 11.8 on a still page),
  2.5 ms later than unstepped. A change that mainly saves watts must not
  cost the text anything measurable (r20 F5).
- **WebKit: unmeasured, so excluded.** Safari and every iOS browser
  (Chrome's CriOS too) were never in a series; transform and opacity
  Web Animations run in Core Animation there and how they hold the text
  is unknown. They keep the browser's clock.

## Consequences

- **Chromium:** a reply is shown about 14 ms sooner (29.2 → 15.2, M55b)
  when its text arrives in the 200 ms of the slides, half a second after
  the death line, with Statistics shown (it is not shown by default). It
  is not an average over play. A kill's own text is never affected. The
  slides move in 20 Hz steps.
- **Gecko and WebKit: no change** (the same code path as before; `adopts()`
  stays 0 there for the slides).
- **The steps run on the main thread** (ADR 0198's consequence): a long
  task during a slide freezes it for its length in Chromium, where the
  compositor would have kept it moving.
- **The first step comes on the grid.** An animation taken between two
  steps is moved by the whole step at the next one, so a 200 ms slide
  ends 150–200 ms after it began (from rest the grid starts at the take,
  so exactly 200).
- **One module-level quiet page** (`quietStep` reaches the last one
  started, until it is destroyed; it does not fall back to an older one): the app starts one (`main.ts`); a second
  one would take the slides from the first.
- **Engine tests in the code:** `isBlink` joins `glassBlurCheap`
  (Gecko), `textGridOf` (ADR 0050) and `browserFamily` (the cloud's
  device info). It is meant for measured per-engine costs only.
- The final series M55b (r20 F7: two builds, Chromium four runs a side,
  Gecko two a side checked by the verify, `adopts()` about 165 on
  Chromium feat and 0 on main and on every Gecko run) decides
  acceptance.
- Reverting is the revert of this ADR's commits.

## Measurements

Final series M55b (stage 100, `docs/stages/100-the-last-latency-pass.md`):
two builds that differ only by this change (`s100/dist-m100` =
`bench/100-main` 2e94c0f6, `s100/dist-f100` = `bench/100-feat` 2a8802a7;
identical patch-ids for the tool commits), ABBA by build, `balanced`.
During the slides Chromium's text went from 29.2 to 15.2 ms (four runs a
side; −14.1, different by r9; the slowest tenth 47.4 → 34.8, −12.6; watts
and CPU level); Chromium's still page level (14.0 → 14.3). In Gecko the
slides stay on the browser's clock (`adopts()` 0 and the probe's slides
running in every feat run): the same slide path as main, the quiet page
took none; the text level (default Firefox 33.6 → 33.5, `frame_rate` 0
8.7 → 9.1 ms, two runs a side, the verdict resting on the code path
rather than on the medians; r23).

## Alternatives rejected

- **Step the slides in every browser** (ADR 0198's rule): fails the rules
  under `frame_rate` 0 and gains nothing proven in default Firefox (M55).
- **Gate on `!Gecko`** (as `glassBlurCheap`): hands the step to WebKit,
  never measured (r20 F6).
- **Drop the slides** (`off`): the same text in Chromium as stepping
  (14.5 against 14.4), but the pane loses its motion, a change of look
  the owner has not been asked about; the steps keep the motion within
  the approved 20 Hz.
