# 0197 — The quiet page under `layout.frame_rate` 0

- Status: Proposed (2026-12-07), stage 98 goal 2. To be Accepted after
  the final series on two builds (M43: `dist-m98` = `bench/98-main`,
  `dist-f98` = `bench/98-feat`) and its method review.
- Figures: stage 97 M40 and M40b (`docs/stages/97-smooth-balloons-and-a-quiet-page.md`,
  trial `trial/97q` d0728579, 5c118c3d, never merged) and review r8 F5–F7
  (`notes/research/latency/review/r8-method.md`).
- Amends: ADR 0196 (its test and the page's answer now belong to the page,
  not to the balloons).
- Related: `src/core/frame-rate.ts`, `src/core/quiet-page.ts`,
  `src/weather/balloons/balloons.ts`, `src/panes/timers.css` (the pulse),
  `src/panes/group.css` (`.wc-gp-fill`), `tests/unit/quiet-page.test.ts`,
  `tests/unit/weather-balloons-asap.test.ts`, `tests/e2e/quiet-page.spec.ts`.

## Context

With Firefox's `layout.frame_rate` 0 (paint as soon as possible, the
latency report's advice for the fastest text) any long-running animation
makes Firefox paint as fast as it can (ADR 0196, M34). Stage 97 M40 looked
for what moves in the cockpit during play (the owner's laptop, Linux,
`balanced`, mains, weather off; idle package W, client CPU, two runs):

| `frame_rate` 0 | idle W | CPU |
|---|---|---|
| still page | 2.3, 2.7 | 2 % |
| clock ring (+ comm ages) | 2.3, 2.4 | 2–3 % |
| four timers counting (1 Hz) | 2.6, 2.5 | 4 % |
| **a pulsing timer** (timers.css `wc-tm-pulse`, 1.4 s opacity 1 ↔ 0.3, `infinite`) | **48.4, 48.8** | **342 %** |
| **a group-mate's vitals 3/s** (`.wc-gp-fill` `transition: transform 0.4s`) | **46.9, 46.4** | **297 %** |
| a blinking script mark (map worker, 15 Hz scene refresh) | 4.8, 5.0 | 32 % |
| the pulse stepped by a 20 Hz timer (`q-pulse:50`) | **4.3, 4.2** | 28–29 % |
| the pulse with CSS `steps(7)` | 34.8, 35.5 | 348 % |
| the group fills stepped at 20 Hz (`q-gp:50`) | **6.1, 6.5** | 41 % |
| the group fills without the transition | 3.4, 3.2 | 14 % |
| the group fills with CSS `steps(4)` | 39.8, 40.1 | 402 % |

- The text (rule W, median): the pulse 12.5, 12.5 ms against still 11.8,
  11.9; stepped 12.2, 11.6. The group runs read by time (r8 F6): main 6.3,
  6.5 (a processor kept busy at 3 cores), stepped 10.8, 11.5, as the
  still page; without a transition 12.1, 11.9.
- CSS steps do not help: Firefox keeps ticking a running animation whose
  value does not change. Dropping the group's slide (3.3 W) makes it a
  jump: visible.
- Default Firefox (M40b): the pulse +3.3 W and the text held 12 → 29–31 ms;
  stepped 3.9–4.1 W, 24.5–26.2 ms. A group fight holds the text 29–31 ms
  (r8 F6); stepped 24.3–24.6 at the same watts.
- r8 F5: the pulse's ease-in-out curve is 1.72× steeper than linear, so a
  20 Hz step is up to 0.086 of opacity (fill, ring), 0.080 (icon), 0.022 em
  of the icon's glow; 30 Hz halves it. The prototype's quantiser
  (`floor(now / ms) × ms` from a `setInterval`) skipped or repeated a step
  now and then and put every pulse in one phase (a jump at the switch).
- r8 F7: no Chromium run in M40.

The owner (2026-12-07): build both, **in 'asap' only**; he checks by eye on
5173 and may roll back.

## Decision

1. **The page's frame-rate answer is shared** (`src/core/frame-rate.ts`).
   ADR 0196's test (`detectAsap`, `ASAP_TEST`) moves out of the balloons
   unchanged. One answer per page:
   - `testFrameRate(win, fresh)`: 'asap' known → at once; 'vsync' known
     less than `fresh` ms ago → at once; a test running → its answer; else
     a new test, its answer recorded. One test at a time for every caller.
     A caller that gives up (`cancel`) stops the test only when it was the
     last one waiting, and a test stopped so records nothing (a cancelled
     test's "false" is not 'vsync').
   - 'asap' is kept for the page's life; `onFrameRate` tells each new
     answer.
   - The balloons test through it with `fresh` 0 (ADR 0196's rule
     unchanged: 'vsync' tested again at each launch onto an empty sky),
     take 'asap' at their start when the page knows it, and switch to their
     timer when another test (the quiet page's) says 'asap' while they fly
     on frames. A new Balloons module therefore no longer tests again once
     the page has said 'asap' (ADR 0196 point 2, "a new module tests
     again", now holds for a new page).
   - Nothing asks for animation frames unless a test runs.
2. **What is stepped** (`STEPPED`): the timers' pulse (CSS animations named
   `wc-tm-pulse*`: fill, ring, icon) and the group fills' transform
   transitions (`.wc-gp-fill`). They are found by their `animationstart`
   and `transitionrun` events, listened for on the document (capture,
   passive): no pane knows of this module, and a still page costs two
   listeners.
3. **When the mode is unknown,** the first such event runs the page's test,
   **with every stepped animation held** (paused) while it runs, and any
   that starts meanwhile held too. A running pulse makes the frames come
   when its paint is done, steadily; in headless Firefox (software
   WebRender, 1400 × 1100) a pulse already running made the test read
   'vsync' under `frame_rate` 0 (this build's e2e, before the hold). The
   held ones have only just started, so the hold delays a starting pulse
   or slide by the test's time: about 100 ms at 60 Hz, a few ms in
   'asap', at most `ASAP_TEST.wait` (500 ms) on a janky page.
   - 'asap': they are taken by the steps from where they stood (no jump).
   - 'vsync': played again from where they stood.
   - **'vsync' tested again** (a busy page can spoil a test) after
     `VSYNC_FRESH_MS` = 5 s, 30 s, 2 min, then 10 min (the n-th 'vsync' in
     a row), and only while every stepped animation on the page is new
     (`HOLD_MAX_MS` = 100 ms of its own time): a hold never shows in the
     middle of a pulse. On a page that is truly 'vsync' this is a test of
     about 100 ms now and then while timers pulse or bars slide.
   - A hidden page does not test.
4. **In 'asap'**, one drift-corrected timer of `QUIET_STEP_MS` = 50 ms
   (20 Hz; due times k × 50 from an origin, a grid more than four periods
   behind starts again from now) steps every taken animation. Each step,
   as ADR 0196 point 3:
   - all is read first (new animations, then every one's state), then
     written;
   - one still running (new since the last step) is paused where the
     browser's clock has it; one paused by the steps is moved on by the
     step's elapsed time (capped at `QUIET_STEP_MAX_MS` = 100 ms) ×
     `playbackRate`: each pulse keeps its own phase (r8 F5);
   - one that reaches its end is finished (`finish()`: its end event, the
     fill's last value); one cancelled (the class gone, a new value
     replacing a slide) is dropped.
   - A new one is taken at once: its event moves the pending step up to
     now (a 0 ms timeout in place of the pending one), and the grid's next
     due time is kept. So a bar does not slide on the browser's clock for
     up to 50 ms, and there is never more than one timer.
   - With nothing left to step the timer stops. When 'asap' becomes known
     (the quiet page's test or the balloons'), every stepped animation on
     the page is taken at once.
5. **A hidden page:** the timer is cleared; the finite ones are finished
   (a bar lands where it was going, read all then write); the infinite
   ones stay paused. Shown again, the steps go on from the next one, the
   grid and the elapsed clock reset (no jump).
6. **Reduced motion:** unchanged. These animations have no reduced-motion
   rule (`timers.css`, `group.css`), so the steps treat them the same.
7. **Visible to the bench without a trial flag:**
   `<html data-wc-quiet-clock="timer|frames">` when the page's mode is
   known; the stepped animations read as `paused` in
   `document.getAnimations()`.
8. **Default Firefox and Chromium ('vsync'):** never stepped. Their only
   change is point 3: a starting pulse or slide held about 100 ms while a
   test runs (at the first one, and at the backoff's times).

### Other animations that run in play (checked before building)

From M40's inventory and a sweep of `src` for CSS animations, transitions
and Web Animations outside the start page, the editors and the balloons:

| what | how it moves | continuous in play? | |
|---|---|---|---|
| the timers' pulse | CSS `infinite`, 1.4 s | yes, while a timer ends (or always, time text off) | **stepped** |
| the group fills | `transition: transform 0.4s` per Group.Update | yes, in a fight (3/s keeps it running) | **stepped** |
| the clock ring | its SVG written by a timer every 3–9 s, no CSS motion | no | M40: ≤ 0.3 W |
| comm ages | a 30 s `setInterval`, text only | no | M40: ≤ 0.3 W |
| the timers' 1 Hz count | text and `--p` writes, no transition | no | M40: +0.3 W |
| the Character card's bars (`.wc-cc-fill`) | no transition (character.css: "it would style and paint for frames after every prompt") | no | — |
| a script mark's blink | the map worker's 15 Hz scene refresh (a timer already) | while a mark lives | left: +2.5 W, rare, slowing it would show (M40) |
| the caret | a 500 ms timer, two style changes a second (ADR 0044), no CSS animation | while blinking | not an animation; off in the bench |
| the Statistics pane's slide-ins | Web Animations, 200 ms per kill | no (one-shot) | left |
| hover fades (comm handle, dock head, stones' `+`, tabs) | 0.12–0.25 s transitions on hover | no (user-driven) | left |
| the map's loading bar | 220 ms transitions while a map loads | no | left |
| the balloons | ADR 0196 | while one flies | stepped already |

Nothing else runs continuously during play; nothing else is built.

## Consequences

- Expected under `frame_rate` 0 (to be confirmed by M43 on the builds):
  a pulsing timer 48.6 → about 4.2 W, a group fight 46.7 → about 6.3 W,
  the text at the still page's level (M40, r8 F6).
- The pulse moves in steps of up to 0.086 of opacity (r8 F5), the 0.4 s
  slide in 8 steps: **not yet checked by eye** (the owner on 5173). If
  20 Hz shows, `QUIET_STEP_MS` = 1000 / 30 is the fallback (half the step).
- Default Firefox keeps its held text while a timer pulses or bars slide
  (29–31 ms, M40b, r8 F6); stepping there gave 24–26 ms in M40b but is not
  what the owner chose (stage 98 goal 4 may come back to it).
- Chromium was not measured in M40 (r8 F7): M43 runs Chromium's pulse and
  group as a control (no code path changes there beyond point 3's hold).
- The balloons' answer and the quiet page's are one: a balloon launch after
  a pulse has said 'asap' does not wait for a test, and a quiet page whose
  test missed gets 'asap' from the next balloon's test.
- `<html data-wc-balloon-clock>` (ADR 0196) is still set by the balloons
  only; `data-wc-quiet-clock` is the page module's.
- `trial/97q` stays unmerged; its `q-pulse`, `q-gp` flags are not built.

## Alternatives rejected

- **The prototype's quantised `setInterval`** (`trial/97q`): skips or
  repeats steps, and puts every pulse in one phase (r8 F5).
- **CSS `steps()`:** 35–40 W (M40).
- **No group transition:** 3.3 W, but a jump instead of a slide (visible).
- **Stepping everywhere** (default Firefox too): the owner chose 'asap'
  only.
- **A test that does not hold the animations:** reads 'vsync' wherever a
  pulse's paint is slow and steady (headless Firefox; a slow machine).
- **Hooks in the panes** (the timers and group panes telling the module):
  the events already say when a CSS animation or transition starts, and
  the panes stay as they are.
- **A step per new animation in a timer of its own:** more than one timer;
  moving the pending step up keeps one.
- **Never testing 'vsync' again from the quiet page:** a test spoilt by a
  busy page would cost 45 W for the session; the backoff costs a test of
  about 100 ms now and then on a true 'vsync' page.
