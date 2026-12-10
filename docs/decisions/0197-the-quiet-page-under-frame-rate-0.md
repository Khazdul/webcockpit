# 0197 — The quiet page under `layout.frame_rate` 0

- Status: Accepted (2026-12-07), stage 98 goal 2, after the final series
  M43b (`dist-m98` = `bench/98-main` 2491b3be, `dist-f98` = `bench/98-feat`
  77fc9c43; both branches now tags `archive/bench-98-main`,
  `archive/bench-98-feat`; M43's feat runs were on an earlier build and are not used) and
  the method review r11 (`notes/research/latency/review/r11-method.md`:
  PASS with notes).
- Amended by ADR 0198 (stage 99): the pulse and the group fills stepped
  in every browser; the quiet page's test (point 3), the sure 'vsync'
  (point 1) and the 'asap'-only steps (points 4, 7, 8) replaced there.
- Revised after the code review r10
  (`notes/research/latency/review/r10-code-quiet-page.md`): the test on a
  still page, the capped hold, a hidden test answers nothing, no scan per
  event in 'vsync', the extra pass only takes new animations (F1–F5).
- Figures: stage 97 M40 and M40b (`docs/stages/97-smooth-balloons-and-a-quiet-page.md`,
  trial `trial/97q` d0728579, 5c118c3d, never merged; now tag
  `archive/trial-97q`) and review r8 F5–F7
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
   with its thresholds unchanged. One answer per page:
   - `detectAsap` says how it decided (`verdict`): 'asap', 'steady' (six
     intervals of a screen's refresh), 'wait' (the 500 ms), 'hidden' (the
     page hidden at the start or at any time during the test: there are no
     frames to read; the test ends there), 'cancel'.
   - `testFrameRate(win, fresh, still)`: 'asap' known → at once; 'vsync'
     known less than `fresh` ms ago → at once; a test running → its
     answer; else a new test, its answer recorded. One test at a time for
     every caller. A caller that gives up (`cancel`) stops the test only
     when it was the last one waiting.
   - **No answer** (null to the waiters, nothing recorded) from a cancelled
     test or a 'hidden' one (r10 F2): a test on a page in another tab used
     to answer 'vsync' at the wait.
   - A 'vsync' is **sure** when it came from steady frames of a test whose
     caller saw nothing animating when it started it (`still`); any other
     'vsync' (the wait, something moving, the balloons' tests) is not.
   - 'asap' is kept for the page's life; `onFrameRate` tells each new
     answer.
   - The balloons test through it with `fresh` 0 (ADR 0196's rule
     unchanged: 'vsync' tested again at each launch onto an empty sky),
     take 'asap' at their start when the page knows it, and switch to their
     timer when another test (the quiet page's) says 'asap' while they fly
     on frames. A new Balloons module therefore no longer tests again once
     the page has said 'asap' (ADR 0196 point 2, "a new module tests
     again", now holds for a new page). A balloon notice on a hidden page
     decides nothing (before: 'vsync' after the wait); the next notice
     onto an empty sky tests again, as a 'vsync' would have been.
   - Nothing asks for animation frames unless a test runs.
2. **What is stepped** (`STEPPED`): the timers' pulse (CSS animations named
   `wc-tm-pulse*`: fill, ring, icon) and the group fills' transform
   transitions (`.wc-gp-fill`). They are found by their `animationstart`
   and `transitionrun` events, listened for on the document (capture,
   passive): no pane knows of this module, and a still page costs two
   listeners.
3. **The test runs on a still page** (r10's design). A running animation
   makes the frames come when its paint is done, steadily: in headless
   Firefox (software WebRender, 1400 × 1100) a running pulse made the test
   read 'vsync' under `frame_rate` 0 (this build's first e2e), and ADR
   0196 saw 21 ms between frames in a real window while balloons flew.
   - **The still-page test:** `IDLE_TEST_MS` = 3 s after the module starts
     (the boot), and again when a 'vsync' is due for another look, the
     test runs only if the page is visible and nothing on it animates
     (`document.getAnimations()`: none running; a flying balloon counts).
     It costs one test of about 100 ms at 60 Hz (a few ms with `frame_rate`
     0) while nothing moves, normally once a session, and nearly always
     answers before the first pulse or slide.
   - **A page that does not go still** (stage 98 M43, m43-f-r1: in the
     group state Group.Update came 3/s from the connect; one test, at the
     load, read 'vsync', and since only a still page was tested again the
     run burned 48.8 W; the other run, m43-f-r2, read 'asap', 5.3 W; the
     dump has no verdict or intervals, so whether it was the wait or steady
     frames is not known): with no answer yet, or an unsure 'vsync', a look
     that finds something moving looks once more 1 s later (`STILL_LOOKS`)
     and then tests anyway, nothing held. In a real window under
     `frame_rate` 0 the frames then come back to back (M43: 2300 pictures a
     second with the fills sliding); a machine that paints slowly reads
     'vsync', unsure (the safe side: the default browser's behaviour), and
     is looked at again on the backoff. Only a sure 'vsync' waits for a
     still page: it looks again after 1, 2, 4, 8, 16, then every 30 s.
   - Each test of this module's writes its verdict and intervals to
     `<html data-wc-asap-gaps="Xy@t: gaps">` (X: A asap, S steady, W wait,
     H hidden; y: s still, m moving), one attribute write a test, which the
     bench's verify line already reads.
   - **How long 'vsync' is trusted:** a sure one `VSYNC_SURE_MS` = 30 min;
     any other `VSYNC_FRESH_MS` = 5 s, 30 s, 2 min, then 10 min (the n-th
     unsure one in a row of this module's tests). The next look is a
     timer, not an event.
   - **The fallback:** a stepped animation that starts before any answer
     runs the test at once, but not in the first `SETTLE_MS` = 2 s after
     the start (a page loading reads as an uneven 'vsync'): then the look
     is only moved up to the end of the settling. The stepped
     animations that have only just started (`HOLD_MAX_MS` = 100 ms of
     their own time) are held (paused), and any that starts during the
     hold; older ones are left running (a hold never shows mid-pulse,
     r10 F5). The hold lasts at most `HOLD_CAP_MS` = 50 ms (r10 F1): then
     they are played again from where they stood and the test goes on to
     its own verdict. 'asap' (under `frame_rate` 0 a still page answers in
     a few ms): they are taken by the steps from where they stood, also if
     the cap had released them. A 'vsync' from the fallback is unsure, so
     the still-page test looks again 5 s later.
   - **A known 'vsync': nothing.** An event then costs one comparison: no
     scan of the page, no hold, no test (r10 F3).
   - **Shown again** with the mode unknown: if a stepped animation runs (a
     pulse that started while hidden), the fallback runs (holding only new
     ones); else the still-page test looks soon (r10 F5).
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
     an extra pass now (a 0 ms timeout in place of the pending one) that
     only pauses the new ones where they are and writes nothing else; the
     grid's next due time and its elapsed clock are kept (r10 F4). So a bar
     does not slide on the browser's clock for up to 50 ms, the grid stays
     at 20 steps a second in a fight, and there is never more than one
     stepping timer.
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
   `document.getAnimations()`; `window.__wcQuiet` (also in a production
   build: a JS object, no DOM writes) gives `mode()`, `stepped()`,
   `steps()` (grid steps), `adopts()` (extra passes) and `tests()`, so a
   run can record steps a second.
8. **Default Firefox and Chromium ('vsync') now:** never stepped, and
   during play nothing at all: a stepped animation's start is one
   comparison. Their changes: one test of about 100 ms of animation frames
   on a still page about 3 s after the start (and 30 min later, or 5 s
   later if it was unsure), a `document.getAnimations()` each time it looks
   whether the page is still (only while a look is due), and, only if a
   pulse or slide starts before that first answer, that pulse or slide
   held at most 50 ms. If the page never goes still from the start (a
   fight from the connect), the first test runs with things moving, its
   steady 'vsync' is unsure, and it is tested again at 5 s, 30 s, 2 min,
   then every 10 min: about 100 ms of animation frames each time, nothing
   held.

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

- **Measured (M43b, `balanced`, weather off; r11).** Under instant paint
  the stepped pulse costs 4.1–4.4 W and the stepped group fills 5.1–5.5 W,
  against 44.9–50.1 W and 44.2–48.1 W on main (client CPU 28 % / 36 %
  against 340 % / 299 %); the quiet clock reads 'timer' in all 10 final
  runs, 20 grid steps a second (the group 19.5–19.6 + 3 extra passes).
  Text: the still page and the pulse level or better (pulse 12.7 → 12.2
  ms, slow tenth 16.7 → 15.2). In a group fight 6.4 → 11.4 ms, the still
  page's level: main's 6.4 ms is the page painting about 2300 times a
  second on three cores, which the owner's rules (about +3 W, one core)
  would not allow as a way to make text faster, so the still page is read
  as the baseline and the fix as level. By the letter of the 1 ms rule it
  is a 5 ms loss in that one state; the owner may disagree and roll back.
  Default Firefox and Chromium: level in watts and text ('frames', no
  steps, 2–3 tests a run).
- **Not judged by anything recorded:** whether the steps show (the pulse's
  largest step 0.086 of opacity; a group fill can move 28 % of a change in
  one 50 ms step). The owner checks by eye; 30 Hz is the fallback.
  *Checked since: see the note under the eye-check bullet below.*

- Expected under `frame_rate` 0 (to be confirmed by M43 on the builds):
  a pulsing timer 48.6 → about 4.2 W, a group fight 46.7 → about 6.3 W,
  the text at the still page's level (M40, r8 F6).
  *Superseded: measured by M43b (the first bullet of this section): the
  pulse 4.1–4.4 W, the group fills 5.1–5.5 W, the text at the still
  page's level or better.*
- The pulse moves in steps of up to 0.086 of opacity (r8 F5), the 0.4 s
  slide in 8 steps: **not yet checked by eye** (the owner on 5173). If
  20 Hz shows, `QUIET_STEP_MS` = 1000 / 30 is the fallback (half the step).
  *Superseded (stage 99): the owner found the pulse's 20 Hz steps fine
  and kept them (stage 99, "Decided by the owner", 2026-12-07); the
  group bars are assumed as good (stage 99 feedback, 2026-12-08). No
  fallback to 30 Hz.*
- Default Firefox keeps its held text while a timer pulses or bars slide
  (29–31 ms, M40b, r8 F6); stepping there gave 24–26 ms in M40b but is not
  what the owner chose (stage 98 goal 4 may come back to it).
  *Superseded by ADR 0198 (stage 99): stepped in every browser; default
  Firefox under a pulse 29.9 → 24.7 ms (M51).*
- Chromium was not measured in M40 (r8 F7): M43 runs Chromium's pulse and
  group as a control (no code path changes there beyond point 8).
- **Left open (r10):**
  - F6: a test the balloons start does not hold the stepped animations,
    so on a slow painter with a pulse running it can read 'vsync' (as
    before this change, for the balloons alone). It is never sure, so the
    quiet page looks again on a still page within 5 s–10 min. Holding for
    the balloons' tests would pause running pulses mid-fade in 'vsync'
    browsers; not done.
  - F7: a 360 or 480 Hz screen (2.78, 2.08 ms) reads as 'asap' (`under`
    3.5 ms, ADR 0196). Requiring an interval under 1.5 ms is not supported
    by the data: the real-window 'asap' decisions recorded in stage 96–97
    (`data-wc-asap-gaps` A@1641, A@1649 in `s96`/`s97`) had their fast
    intervals at 2.18–2.90 ms, none under 1.5, so the cut would put those
    pages back at 45 W. Left as ADR 0196 has it, for the balloons and the
    quiet page alike; such a screen gets the pulse and the bars stepped at
    20 Hz.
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
- **A test that does not hold the animations, at the first pulse:** reads
  'vsync' wherever a pulse's paint is slow and steady (headless Firefox; a
  slow machine).
- **Holding every stepped animation for the whole test** (this ADR's first
  version): up to 500 ms on a busy page, a bar frozen in a fight (r10 F1),
  and a 'vsync' re-test refused while anything older ran (a false 'vsync'
  stuck, r10 F2).
- **Hooks in the panes** (the timers and group panes telling the module):
  the events already say when a CSS animation or transition starts, and
  the panes stay as they are.
- **A step per new animation in a timer of its own:** more than one timer;
  moving the pending step up keeps one.
- **Never testing 'vsync' again from the quiet page:** a test spoilt by a
  busy page would cost 45 W for the session; looking again on a still page
  costs a test of about 100 ms, normally once a session on a true 'vsync'
  page.
- **A full step for each new animation** (the first version): 20 Hz plus
  the GMCP rate in a fight (r10 F4).

## Addendum 2026-12-09: the owner's word on the 5 ms (release review, stage 102)

The release review found that the question this ADR left open ("by the
letter of the 1 ms rule it is a 5 ms loss … the owner may disagree") had
no recorded answer. Asked on 2026-12-09, the owner chose to keep it: text
in a fight with a pulsing timer and moving group bars reads 11.4 ms under
`frame_rate` 0, the level of a still page, and the earlier 6.4 ms existed
only because the page was burning about 44 W. The decision stands.
