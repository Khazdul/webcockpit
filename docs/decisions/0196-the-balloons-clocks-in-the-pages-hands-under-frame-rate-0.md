# 0196 — The balloons' clocks in the page's hands under `layout.frame_rate` 0

- Status: Accepted (2026-12-06), stage 96. Figures: M32–M35 in
  `docs/stages/96-night-clouds-and-balloons.md` (trial log; trial
  `bal-tick:16.667` on `trial/96` (now tag `archive/trial-96`), reviewed
  in r7), confirmed on a build
  of this change by M37h (after the test's cut was raised to 3.5 ms).
- Amends: ADR 0168 (the balloons' flight on the compositor: its clock is
  still the animation's, but where the page paints as soon as it can the
  page steps it).
- Amended by ADR 0197 (stage 98: the test and its answer are the page's),
  ADR 0198 (stage 99: the quiet page runs no test) and ADR 0199 (stage 99:
  the start sky records 'asap'); see the addenda at the end.
- Related: ADR 0159 (the balloons), ADR 0194/0195 (the weather's page
  path), the latency report's advice on `layout.frame_rate` 0,
  `src/weather/balloons/balloons.ts` (`detectAsap`, `stepClocks`,
  `schedule`), `tests/unit/weather-balloons-asap.test.ts`,
  `tests/e2e/weather-balloons-clock.spec.ts`,
  `notes/research/balloons/pacing/tick-steps-96.mjs`.

## Context

Firefox's `layout.frame_rate` 0 (paint as soon as possible), which the
project's latency report recommends for the fastest text, makes Firefox
paint as fast as it can while anything on the page animates. Stage 96
measured the balloons (the owner's laptop, Linux, 60 Hz, `balanced`;
quiet day sky, unprompted text; median / slowest tenth, ms; package
watts; Firefox by rule W):

- **M32:** with two or three balloons up (`bal:10`) Firefox with
  `frame_rate` 0 burns **51.9–52.6 W** (273–276 % CPU; 5.6–6.0 W with no
  balloon), one balloon (`bal:25`) 47.4–51.1 W; the text is in time
  (12.3–12.4 / 18–20). Default Firefox: 29.0–29.5 / 36 at 12.5–12.6 W.
  Standing parts, a timer loop instead of animation frames, the output's
  flush in a task: none changes it.
- **M33:** a fixed scale, no filters, even hidden balloons with their
  animations running cost the same: the cost is that something changes
  every frame, not what is drawn.
- **M34:** a single 12 px dot moving by a Web Animation costs default
  Firefox's text 15 ms (28 against 13.5) and, with `frame_rate` 0,
  **49.4 W**. A Firefox profile with balloons: 85 % of the main thread is
  the refresh driver's tick (about 7 ms each), two thirds of it paint;
  12 CSS animations of the rig and the passenger (`rig-eb`, `rig-fk`, the
  goblin's `br`, …) run for the whole flight besides the flight's Web
  Animation. A loop on a 16 ms timer that writes the flight (no Web
  Animation) still 45.5 W: the rig's CSS animations run free.
- **M35, the clocks stepped by a timer** (`bal-tick:16`: every animation
  in the balloon layers paused and its `currentTime` moved on from one
  loop on a timer):

  | quiet day, unprompted | default Firefox | W | `frame_rate` 0 | W |
  |---|---|---|---|---|
  | no balloon | 13.7–15.7 / 26–27 | 5.6–5.8 | 12.3–12.7 / 15–16 | 5.6–5.8 |
  | `bal:10` | 27.9–28.1 / 35–36 | 13.4–15.2 | 10.4–13.8 / 18–21 | **50.3–51.4** |
  | `bal:10,bal-tick:16` | 29.0–29.5 / 37 | 14.0–14.3 | **8.8–9.3 / 13–14** | **19.4–20.4** |

  With `frame_rate` 0: **51 W → 20 W**, the text 10–14 → 9 ms. Default
  Firefox gains nothing (+1 W, +1 ms).
- **Telling `frame_rate` 0 from the page** (`rafprobe`, headed): on an
  idle page animation frames come 0.00–0.4 ms apart with `frame_rate` 0,
  16–17 otherwise (Chromium 16.67). While balloons fly the spacing says
  nothing (21 ms, the main thread full).
- **Evenness** (`tick-steps-96.mjs`, a 2 ms sampler of the balloon's box
  laid on a 60 Hz grid): a drift-corrected 1000/60 ms timer
  (`bal-tick:16.667`) 60.1 steps a second, 9.9 % of screen frames with no
  step or two (worst phase 34 %), against the flight as built in default
  Firefox read the same way 60.1/s, 11.2 % (worst 34 %): the sampler's
  own jitter is most of it. Whether it looks as smooth on the glass is
  for the owner's eye.

## Decision

1. **Two modes of the page's animation frames** (`FrameRate`): 'vsync'
   (one a screen refresh: default Firefox, Chromium) and 'asap' (as soon
   as the last is painted: Firefox with `frame_rate` 0). 'vsync' changes
   nothing from ADR 0168.
2. **The test** (`detectAsap`, `ASAP_TEST`), from the spacing of the
   page's animation frames: 'asap' once 4 intervals under 3.5 ms have
   come (no screen's refresh is that short: 240 Hz is 4.17 ms);
   'vsync' once the last 6 are all 3.5 ms or more and within 1.5× of each
   other (a screen's refresh); 'vsync' after 500 ms otherwise (a hidden
   page, a janky one).
   - Not the plain median of 6 that the trial suggested: right after the
     weather starts, headless Firefox with `frame_rate` 0 paints steadily
     for a few seconds (frames 9–12 ms apart, measured in this build's
     e2e), and a median read that as 'vsync'. A page busy loading gives
     long intervals too, but uneven ones, and sooner or later the fast
     ones.
   - Not 2 ms, the first cut: in the final series (stage 96 M37) the test
     ran while the page was still loading, in the system's Firefox in a
     real window, and the frames came 2.0–3.6 ms apart between long ones
     (only one under 2 ms in 500 ms: `M37g`). It said 'vsync' at the
     wait, no balloon sky was ever empty again in that run, and the
     package drew 51.5 W, as main. The headless e2e and the Playwright
     window never showed it.
   - **When:** on a notice that would launch onto an empty sky, before
     anything of that balloon moves (its own motion would make every
     interval long). A rig's launch **waits** for the test (a few ms with
     `frame_rate` 0; about 100 ms at 60 Hz, 50 at 120; at most 500); a
     fixed skin (tests) launches at once and switches when the test says
     'asap'. A kill that joins a flying balloon never waits.
   - **Kept:** 'asap' for the module's life (a page on the screen's
     refresh never has frames under 3.5 ms apart). 'vsync' is tested again
     at the next notice onto an empty sky, so a test spoilt by something
     else painting does not cost a whole session's watts. A new module
     (Balloons off and on, the weather restarted) tests again.
   - Injectable: `BalloonsHost.frameRate` (used as given, no test).
3. **In 'asap'** the frame loop runs on a **drift-corrected timer** of
   1000/60 ms (due times k × 1000/60 from an origin; a step more than four
   periods behind starts the count again from now), not on animation
   frames. Each step, before anything else, every animation in each
   flying balloon (`el.getAnimations({ subtree: true })`: the flight's
   Web Animation, the passenger's, the rig's and the passengers' CSS
   animations) is moved on:
   - one still running (made since the last step, or before the switch)
     ran by the browser's clock: paused where it is (its time set, so a
     pending pause does not move it);
   - one paused by the steps: its time + the step's elapsed ms ×
     `playbackRate`, the step capped at 100 ms (as the loop's dt);
   - one that reaches its end is finished (`finish()`: its `finish` event
     and a fill's last frame, as the rig's mood cross-fade needs to remove
     the old envelope); a paused animation past its end would otherwise
     never finish;
   - a resting balloon's parts are left where its rest paused them (only
     its flight moves on);
   - all is read first and then written: reading an animation's state
     after another's time was set makes the browser restyle each time
     (the trial interleaved them).
   The flight's clock (`clock(f)`) still reads its animation's
   `currentTime`, so the flight's logic (phases, the burner, the layer
   change, the rest, the keyframes refreshed ahead, a joined kill, the
   hurried fade) is unchanged.
4. **A hidden page:** the timer is cleared, nothing is stepped; shown
   again the steps go on from the next one, the timer's origin reset (no
   jump); the paused animations are not played ('asap'). Reduced motion
   is the same machinery (its one transform and fade are stepped).
   Destroy clears the timer and cancels a test still running.
5. **Visible to the bench without a trial flag:** `Balloons.frameRate()`
   ('vsync' | 'asap' | null before a test) on the dev surface, and
   `<html data-wc-balloon-clock="timer|frames">` set when a mode is
   decided (left after destroy: the page's last answer), so a production
   build's verify line can read it.

## Consequences

- Firefox with `frame_rate` 0 and balloons up: 47.5–50.6 W → 17.6–20.0 W
  on the build (M37h, `balClock` 'timer' in both runs); the text 11.4–12.8
  → 8.7–9.3 ms, slow tenth 20 → 13–14 (a side effect of fewer paints, not
  a goal: r7 F6). Default Firefox and Chromium unchanged ('frames').
- Still about 20 W against 5.6–5.8 W without balloons: each step restyles
  every animation of the rig. Fewer moving parts would be a visible
  change (pictures and the owner's yes first).
- In 'asap' the balloons step at 60 a second whatever the screen's
  refresh (a 120 Hz screen gets 60 steps); with `frame_rate` 0 there is
  no refresh to follow.
- Default Firefox and Chromium: no change, but a rig's launch onto an
  empty sky waits about 100 ms for the test (invisible in a 7 s rise).
- A balloon's one-shot part animations (a blink, a nod) and new CSS
  animations run on the browser's clock until the next step (at most
  1000/60 ms) and then on the steps.
- The trial's `balRaf` and `bal-tick` flags are not built; `trial/96`
  stays unmerged.

## Alternatives rejected

- **The timer loop for every browser:** default Firefox +1 W, +1 ms, no
  gain (M35).
- **The loop on a timer without stepping the animations** (`bal-loop:16`,
  `bal-noanim,bal-loop:16`): 45.5–48.4 W, the rig's CSS animations still
  run free (M32, M34).
- **Fewer or no moving parts, a fixed scale, no filters** (M32, M33):
  cost the same or change the look.
- **Testing once per module, by the median of 6** (the brief): a test
  spoilt by the weather's start would keep 'vsync' for the session.
- **Testing at the module's start:** the weather and the page often
  start together, the page then painting for seconds; the first notice
  comes later, on a page at rest.
- **Detecting the pref or the browser:** a page cannot read Firefox's
  prefs; the browser alone does not tell (`frame_rate` 0 is a user's
  choice).

## Addendum (stage 98, ADR 0197)

The test and its answer are the page's now (`src/core/frame-rate.ts`),
shared with the quiet page's steps. The balloons' rule is unchanged
('vsync' tested again at each launch onto an empty sky; `detectAsap`,
`ASAP_TEST` re-exported from `balloons.ts`), but an 'asap' found by any
test is taken by the balloons: at a new module's start ("a new module
tests again" in point 2 now holds for a new page) and while they fly on
frames (they move to the timer). A destroy that gives up a test stops it
only when nothing else waits for it, and records no answer.

After the review r10: a test during which the page is hidden (or that
starts on a hidden page) ends at once and records no answer: a notice on
a hidden page decides nothing (before: 'vsync' after the 500 ms wait), and
the next notice onto an empty sky tests again, as it would have after a
'vsync'. The test's thresholds are unchanged (r10 F7's 1.5 ms cut was not
taken: the real-window 'asap' decisions of stages 96–97 had no interval
under 1.5 ms). In 'vsync' browsers the page now also runs one test on a
still page about 3 s after the start (ADR 0197 point 3); its answer is
shared, so a balloon launch after it waits for no test only when it said
'asap'.

## Addendum (stage 99, ADR 0198 and 0199)

Since ADR 0198 the quiet page runs no test: the paragraph above about a
test on a still page about 3 s after the start no longer holds, and the
balloons' tests are the page's only test in the cockpit. Since ADR 0199
the start sky records 'asap' from its own frames, which a later balloon
takes without testing. The balloons' own rule and timer are unchanged.
