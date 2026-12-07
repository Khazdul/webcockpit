# r10 code review: the quiet page (branch `feat/98-quiet-page`)

- Reviewed: `git diff main...feat/98-quiet-page` (c47581ba, 1a633c83,
  22adaa14): `src/core/frame-rate.ts`, `src/core/quiet-page.ts`,
  `src/main.ts`, `src/weather/balloons/balloons.ts`, ADR 0197, the ADR 0196
  addendum, the unit and e2e tests. Read against stage 98 goal 2, ADR 0196,
  stage 97 M40, `timers.css`, `group.css`, `timers-model.ts`.
- Read-only. Nothing was run: no tests, builds or browsers, because a
  measurement series was running. Line numbers are for the branch's files.
- The owner's rule: the fix only in 'asap', and invisible. Default Firefox
  and Chromium stay unchanged.

## Verdict

**Buildable after fixes.** The 'asap' path is sound: there is one
drift-corrected timer, every animation is read before any is written,
phases are kept, a transition replaced mid-slide is dropped, finished
transitions are finished, and the hidden page and destroy are handled. The
balloons follow ADR 0196 as before. Three problems need fixing first: the
'vsync' hold has no cap (F1), a false 'vsync' sticks (F2), and default
browsers do work on every event during a fight (F3). F4 to F7 can wait for
M43 or a later stage.

## Findings, ranked

### F1 (medium): in 'vsync' the hold can last up to 500 ms, and in a fight it freezes the group bars

`quiet-page.ts:203-227` with `frame-rate.ts:75,78`.

- **How long the hold lasts.** The test answers 'vsync' only after 6
  steady intervals. That means 7 animation frames, and one more frame for
  the pending `play()`: about 120-135 ms at 60 Hz. A frame that is not
  steady (a long task, a burst of text in a fight, the map worker posting
  a scene, a GC) starts the count of 6 again. The hold has no limit except
  `ASAP_TEST.wait` = 500 ms.
- **What the player sees.** Every `transitionrun` during the test is held
  as well (`ask` → `hold(target.getAnimations())`, line 205). In a fight
  (Group.Update about 3/s per mate) a mate's bar then stays still for the
  whole test: about 0.12 s normally, up to 0.5 s on a busy page. This
  happens at the first slide of the session and again at the backoff times
  (5 s, 30 s, 2 min, then every 10 min).
- **The pulse: invisible.** It starts at opacity 1 and eases in and out,
  so starting it 120 ms late cannot be seen.
- **The bar at 120 ms: invisible.** It is a later start of a 0.4 s slide.
  Strictly it is a vitals display 0.1 s late.
- **The bar at 500 ms: visible in principle.** It is a freeze that happens
  while the player is watching the bars, in a fight, on exactly the busy
  page that makes the test slow.
- **Fix (small).** Cap the hold, not the test. Under `frame_rate` 0 a
  still page reaches 4 intervals under 3.5 ms within a few ms; a page
  busy loading takes longer (M37g, 2-3.6 ms between long frames). Release
  the held animations once about 50 ms have passed without an 'asap'
  answer, and let the test go on to its own 'vsync' verdict. If 'asap'
  comes later, the `onFrameRate` → `toAsap` scan takes the animations
  anyway. A 50 ms delay is invisible in every case.
- **Alternative, also recommended (see "Is the hold needed?" below).**
  Test while nothing moves, so that 'vsync' pages never hold anything.

### F2 (medium, 'asap' only): a false 'vsync' can stick for a long time, and a page hidden during a test causes one

- **The cause** (`frame-rate.ts:78,141`). A test that ends at the 500 ms
  `wait` records 'vsync'. A page hidden during the test has no animation
  frames, so it always ends there.
  - This was already true for the balloons, but they test only at a
    launch.
  - The quiet page tests on game events (the first pulse or slide), and
    those come while the player is in another tab. `ask` checks
    `doc.hidden` only at the start (line 208), not at the answer.
- **Why it sticks** (`quiet-page.ts:213`). A new test after a 'vsync'
  runs only while every running stepped animation is at most 100 ms old.
  - A pulse lasts as long as the timer is under `warnAt`: 20 s by default
    (`pane-options-model.ts:129`, `timers-model.ts:222`).
  - In a fight, slides start at different times for different mates, so
    one slide is nearly always older than 100 ms.
- **Scenario.** `frame_rate` 0, a fight starts, and the player switches
  tabs in the 100 ms after the first slide. 'vsync' is recorded. Back in
  the tab, the bars and pulses run on the browser's clock at about 45 W
  until a moment when everything moving is new. If the timer is about to
  end, that is at least the pulse's 20 s, and in a long fight much longer.
  The balloons' next launch onto an empty sky would recover it, but only
  if weather is on.
- **Fix.**
  - In `testFrameRate`, or in `detectAsap`, record no answer when the page
    was hidden at any point during the test (watch `visibilitychange`, or
    check `doc.hidden` at the answer). Treat it like a cancel (`null`), so
    the quiet page releases and asks again at the next event.
  - With the idle test below, a stale 'vsync' can also be tested again
    while nothing moves, with no hold.

### F3 (low to medium, default browsers): a full `document.getAnimations()` on every stepped event once 'vsync' is stale

`quiet-page.ts:209-213`.

- **When.** The 'vsync' answer has gone stale (5 s, 30 s, 2 min, 10 min)
  and an older animation is running, so the new test is refused.
- **What it costs.** Every `animationstart` and `transitionrun` of a pulse
  or fill then calls `doc.getAnimations()` and filters the result. That
  call flushes style in both Firefox and Chromium. With several mates and
  3 fills each, a fight gives dozens of calls a second, for the whole time
  the condition is refused, which in a fight can be most of it.
- **Why it matters.** It is new main-thread work in default Firefox and
  Chromium, on the busiest path (GMCP updates during a fight). That breaks
  "default unchanged", even if the cost is small.
- **Fix.** After a refusal, do not check again for about 1 s (keep a
  `notBefore` time). Better still, keep a running count from the
  start/end/cancel events and do not scan at all.

### F4 (low to medium, power in 'asap'): every new animation forces an extra full step, so a fight steps faster than 20 Hz

`quiet-page.ts:170-180` and `:136-157`.

- **What happens.** `soon()` runs a whole step, and a step writes
  `currentTime` on every tracked animation, not only on the new one. In a
  fight each Group.Update adds one step that touches every fill and pulse,
  so steps and paints come at 20 Hz plus the GMCP rate. With several mates
  that can be 30-40 steps a second.
- **Not measured yet.** M40 measured the prototype's fixed 20 Hz. M43
  should record `steps()` for each run.
- **Fix (if M43 shows it).** In the extra step only pause the new ones
  (`pause()` changes nothing on screen), and leave the paused ones for the
  next step on the grid. `last` then stays where the grid step left it.

### F5 (low): pulses already running are held mid-pulse at the first test, and nothing tests after a return to the tab

`quiet-page.ts:209-214` and `:253-273`.

- **Held mid-pulse.** When the mode is not yet known, the `HOLD_MAX_MS`
  check does not apply (it applies only to a known 'vsync'). A pulse that
  started while the page was hidden, so that no test ran (line 208), is
  held wherever it is at the next stepped event. In 'vsync' that shows as
  a stop of about 120 ms in the middle of a fade.
- **No test on return.** `onVis` does nothing about tests when the page is
  shown again and the mode is unknown. Under `frame_rate` 0, a pulse that
  started while hidden runs at full rate until some other stepped
  animation starts.
- **Fix.** When the page is shown and the mode is not known, call `ask`
  (or the idle test) if a stepped animation is running. Apply the
  "everything new" rule to an unknown mode too, or give the hold a cap as
  in F1.

### F6 (low): the balloons' tests run without the quiet page's hold

`frame-rate.ts:128-161`.

- **What happens.** A test that the balloons start (a launch onto an empty
  sky) does not pause running pulses or slides. The quiet page holds only
  for the tests it asked for or joined. On a machine that paints slowly
  (software WebRender, which Linux Firefox often uses), such a test can
  read 'vsync' while a pulse runs.
- **Effect.** The result is harmless if the page is really 'vsync'. If it
  is 'asap', the false answer moves `knownAt` forward and so delays the
  quiet page's next test. This was already true for the balloons alone.
  The difference now is that a 'vsync' answer is shared across the page.
- **Fix (optional).** Let `frame-rate.ts` announce that a test has started
  (`onTestStart`), so that the quiet page holds the stepped animations for
  every test on the page.

### F7 (low, older problem with a wider reach now): 360 Hz and 480 Hz screens read as 'asap'

`frame-rate.ts:44`.

- **Why.** `under: 3.5` ms. A 360 Hz screen gives frames 2.78 ms apart,
  and a 480 Hz screen 2.08 ms. ADR 0196 assumes 240 Hz (4.17 ms) is the
  fastest screen there is.
- **What changes.** Until now such a screen only put the balloons on a
  60 Hz timer. Now default Chromium and Firefox on such a screen also get
  the pulse and the bars stepped at 20 Hz. On a high-refresh gaming screen
  that is the most visible place for it, and it breaks "default
  unchanged" for those users. They are few, but they are the users who
  notice.
- **Fix (follow-up).** Only answer 'asap' when there is at least one
  interval under about 1.5 ms (an idle page under `frame_rate` 0 gives
  0-0.4 ms), or when the fast intervals are not steady. A screen's refresh
  is steady; the busy-loading pattern of M37g is not.

### Nits

- While the page is hidden in 'asap', `fresh` keeps elements that have
  been removed, until it is shown again (`quiet-page.ts:247`). The
  infinite pulses in `tracked` are dropped only at the next step. This is
  bounded; it is not a leak.
- `release()` (line 198) plays only animations that are `'paused'`, so a
  held transition that was cancelled or removed meanwhile is skipped.
  This is correct.
- The step at `:145` treats any `'running'` animation as new. If something
  else on the page ever calls `play()` on a tracked animation, it is
  paused again where it stands. That is fine, and worth saying in a
  comment.

## Checked and found correct

- **Cancel semantics** (`frame-rate.ts:150-160`). Only the last waiter
  stops the test. A cancelled test records nothing. A new caller arriving
  between the cancel and the old promise's callback starts a new test
  cleanly, because `running === run` is checked.
- **The switch to 'asap' without a jump.** `noteFrameRate` tells the
  subscribers synchronously, before the waiters' microtasks run. So
  `toAsap` sets `scanAll` and arms a 0 ms step before `held.clear()` runs.
  The paused animations are then taken with `ms ≈ 0`, because `soon()`
  resets `last` when starting from rest.
- **Animation removed or class removed mid-step.** The animation becomes
  `idle` and is dropped at the next read.
- **New value mid-slide.** The new transition starts from the paused value
  and the cancelled one is dropped. A reversal follows the CSS rules from
  the paused point.
- **A transition reaches its end.** `finish()` puts the last value in
  place and sends `transitionend`, and the transition leaves `tracked`.
  Infinite pulses are never finished.
- **Hidden page in 'asap'.** The timer is cleared, the finite ones are
  finished (read, then written) and the infinite ones stay paused. When
  the page is shown again the grid and `last` start afresh, and an
  `asap` answer that arrived while hidden (`scanAll`) is acted on then.
- **Reduced motion.** Neither CSS file has a reduced-motion rule, so
  nothing changes, as ADR 0197 point 6 says.
- **Memory.** `tracked` is pruned at every step. `held` is cleared after
  every test. On destroy the animations are played again and every
  listener is removed.
- **Many group mates.** Each step costs one pass over the tracked
  animations, and there is one timer. The cost of the extra steps is F4.
- **The balloons and ADR 0196.**
  - `testFrameRate(win, 0)` still tests 'vsync' again at every launch onto
    an empty sky. With `fresh` 0, a known 'vsync' is never answered at
    once.
  - A launch joins a running quiet-page test instead of starting another,
    which is a still page and so better.
  - When 'asap' is found elsewhere, it is taken once (the subscriber
    calls `decide` and `toAsap`; the balloons' own callback then returns
    on `rate === 'asap'`).
  - A fixed `host.frameRate` ignores the page's answer.
  - On destroy the balloons cancel only their own wait.
  - The one change in behaviour, that a new module no longer tests once
    the page has said 'asap', is documented in the ADR 0196 addendum.

## Is the hold needed? Could 'vsync' pages avoid it?

- **The hold, or something like it, is needed.**
  - ADR 0196 has a figure from a real window: while balloons fly, frames
    come "21 ms, the main thread full" apart. So a running animation can
    make a headed 'asap' Firefox look like 'vsync', not only headless
    Firefox (software WebRender, 9-12 ms steady).
  - Linux Firefox often falls back to software WebRender.
  - Letting the pulses run during the test and pausing only once 'asap'
    is decided would misread exactly the slow machines. They would keep
    their 45 W.
  - The headless result is therefore a fair warning about real slow
    machines, not an artefact of headless mode.
- **The better design is to test while the page is already still, so
  that nothing has to be held:**
  1. Run one test shortly after the boot finishes, when the page has
     settled (for example 2-3 s after `bootDone`, page visible, no
     stepped animation running, no balloon flying).
     - On a 'vsync' page this costs about 100 ms of animation frames
       while nothing moves, which no one can see.
     - It nearly always answers before the first pulse or slide, so
       default browsers never hold anything, and 'asap' pages are stepped
       from the first pulse.
  2. Run the backoff tests the same way: a timer at `VSYNC_FRESH_MS`
     starts a test only when nothing stepped is running, and otherwise
     waits for the next still moment. No hold, and no `HOLD_MAX_MS` rule.
  3. Keep holding at an animation's start only as a fallback, with the
     cap from F1, for when no answer exists yet (for example a pulse
     during the boot).
- **A cheaper refinement.** Have `detectAsap` say whether its 'vsync' came
  from steady intervals or from the `wait`. With the stepped animations
  held or the page still, a steady 'vsync' is trustworthy and needs
  testing again only rarely, while an answer from the `wait` should be
  tested again soon. That cuts the number of tests on true 'vsync' pages
  to about one per session.

## Fixes required before merge

1. F1: cap the hold at about 50 ms (release the held animations; the test
   goes on).
2. F2: record no answer from a test during which the page was hidden, and
   have the quiet page ask again at the next event or when the page is
   shown.
3. F3: limit how often the refused check runs, or keep a running count of
   stepped animations instead of calling `doc.getAnimations()` on every
   event.

Recommended: the still-page test (above). Measure F4 in M43 (record
`steps()`). Plan F5 to F7 for later.
