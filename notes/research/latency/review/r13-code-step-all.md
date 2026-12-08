# r13 code review: stepping the pulse and the bars in every browser (branch `feat/99-step-all`)

- Reviewed: `git diff main feat/99-step-all` (47f113b6, 878610fe, 7b009a3d,
  d00dd2a5): `src/core/quiet-page.ts`, `src/core/frame-rate.ts`,
  `src/main.ts`, `src/weather/balloons/balloons.ts` (comments only), the unit
  tests `quiet-page.test.ts` and `weather-balloons-asap.test.ts`, the e2e
  test `quiet-page.spec.ts`, and the draft ADR 0198. I read these against ADR
  0196, ADR 0197, review r10 (F1–F7), `timers.css`, `group.css`,
  `timers.ts`, `main.ts` and the bench scripts under
  `notes/research/latency/` and `notes/research/balloons/pacing/glass/`.
- Read-only. I ran no builds, tests or browsers. Line numbers are for the
  branch's files.

## Verdict

**PASS with must-fix.** The `src` change is correct, and I found no bug
that would stop it from being merged:

- Every stepped animation is taken. Every one is released when it lands,
  is cancelled, or at `destroy`.
- Phases are kept, slides land, and the hidden page works.
- No timers or listeners leak.
- The balloons' shared answer is intact, and nothing in `src`, `tests` or
  the bench calls a function that was removed.

The one must-fix is in the bench tooling, not in the branch: M51's reducer
would flag every feat run as wrong (F1). It has to be fixed before M51 is
reduced. F2 is a flake risk in the e2e test that is now in every browser.
F3–F7 are low or nits.

## Findings

### F1 (must-fix before M51 is reduced; tooling): `reduce-m43.mjs` misreads a build that steps in every browser

`notes/research/latency/reduce-m43.mjs:105-110` (on main and on the branch).

- `want` is true for build `f` only for `firefox0`, unless `Q_ALL` is set.
- Without `Q_ALL`, a `dist-f99` run in `firefox` or `chromium` in the pulse
  or group state has paused animations. Line 109 then prints "paused
  animations where nothing is stepped" for every such run.
- Line 110 prints "main says quiet clock …" for every `dist-m99` run.
  `dist-m99` is ADR 0197's build: it writes `data-wc-quiet-clock="frames"`
  in 'vsync', or nothing before its 3 s test.
- Line 107 checks `quietClock === 'timer'` only for `firefox0`. ADR 0198
  point 5 says the attribute is what tells the two builds apart in default
  Firefox and Chromium. Nothing checks that.
- **Failure scenario.** M51 is reduced with the M43/M46 command. The checks
  section fills with false faults, and a real fault is lost among them: a
  feat run whose pulse was *not* stepped, or a mislabelled build.
- **Fix.** Write a small `reduce-m51` wrapper, or add an env switch, with
  these rules:
  - build `f`: `quietClock === 'timer'` in every client, and paused > 0 in
    the pulse and group states;
  - build `m`: `'frames'` (or null) in `firefox`/`chromium`, `'timer'` in
    `firefox0`;
  - `tests() === 0` on `f`.
- Also check: `run-m45.sh` and `m45-count.mjs` read `data-wc-asap-gaps`
  and `__wcQuiet.tests()`. They no longer carry anything on a feat build:
  `asapGaps` is now always null, and `tests` is always 0. They do not
  break (`?? null`), but a series that wants the balloons' verdicts has
  only `data-wc-balloon-clock` left. The ADR says so; the scripts'
  headers do not.

### F2 (low-medium; test flake, now in every browser): the e2e may miss the paused slide and wait until it fails

`tests/e2e/quiet-page.spec.ts:114-117`.

- After `hurt(page, 60)` the poll requires `fills.length > 0 &&
  every paused`. A slide lasts 0.4 s.
- Playwright's poll intervals are 100, 250, 500, 1000 ms, and each probe
  is a round trip. On a loaded machine the probes can fall:
  - before the pane's frame (no fill yet: false);
  - then after the slide has landed (no fill again: false, every time).
- The poll then runs until its 15 s timeout. The old 'vsync' branch had an
  escape for this (`ends() > 0`). The 'asap' branch always had the risk,
  but only one Firefox test ran it. Now the risk is in every project's run
  of the first test.
- CLAUDE.md's 2026-11-13 lesson (e2e under load) makes this the likely
  first "regression" report.
- **Fix.** Record the state in the page, not by polling:
  - add a capture `transitionrun` listener for `.wc-gp-fill` that, one
    `setTimeout(…, 30)` later, pushes the transition's `playState` into
    `window.__fillStates`;
  - assert that `__fillStates` contains only `'paused'` and that
    `__fillEnds > 0`.
  - Keep the landing checks (lines 119-122) as they are.

### F3 (low): the boot scan forces a style flush on the boot path, and in the app it finds nothing

`src/core/quiet-page.ts:193-198`; called at `src/main.ts:145`.

- `doc.getAnimations()` flushes pending style in Firefox and Chromium.
- At line 145 the first paint's start page is up: the boot progress
  animates and the Shell is not yet built. The scan runs on every load,
  the start page included.
- The comment itself says it normally finds nothing, because the module
  starts before the panes. Main did no such scan at boot. Its first
  `getAnimations` came from the still-page look, 3 s later.
- **Cost.** One style recalc, likely under a millisecond on a laptop and a
  few ms on a slow phone. It is not visible, but it is new boot-path work
  that does nothing in the app.
- **Fix (pick one).**
  - Drop the scan and say in the ADR that the module must start before the
    panes (it does). The unit test can start the page before making the
    pulse.
  - Or defer it out of the boot: `setTimeout(…, 0)`, or
    `requestIdleCallback` where available, keeping `scanAll`.

### F4 (low; ADR text): the header and point 1 do not say quite what changed

`docs/decisions/0198-stepping-the-pulse-and-bars-in-every-browser.md:6, 42`.

- "Amends: ADR 0197 (points 3, 4, 7 and 8)". Decision point 4 of ADR 0198
  also removes parts of ADR 0197 **point 1**: the `still` argument of
  `testFrameRate`, and the "sure 'vsync'" bullet. Point 1 should be in the
  list.
- Line 42, "Everything else of ADR 0197 points 4–6 stays as it was", sits
  oddly beside "amends point 4". Say: "point 4's steps now in every mode;
  the rest of points 4–6 unchanged". Also say that point 4's last bullet
  ("when 'asap' becomes known, every stepped animation is taken") is
  replaced by the scan at the start (ADR 0198 point 3).
- When it is accepted, add "Amended by ADR 0198" to ADR 0197's status
  line, as the project does for amended ADRs.
- Everything else in the ADR matches the code, which I checked:
  - the grid, read-then-write, the extra pass, finish, the cap and the
    hidden page;
  - `tests()` is always 0, and `mode()` is the shared answer;
  - nothing in `frame-rate.ts` asks for frames unless a test runs;
  - the balloons' code is unchanged apart from comments.

### F5 (low; dead code): `detectAsap().gaps` is collected for a reader that no longer exists

`src/core/frame-rate.ts:76-77` (`gaps`, "for the bench's verify line").

- Its only reader was `frameRateLastTest()` →
  `data-wc-asap-gaps`, and both are removed. Each test still pushes up to
  40 numbers that nobody reads.
- It is harmless, but the comment is now wrong.
- **Fix.** Drop `gaps` from `detectAsap`'s return. Or keep it and change
  the comment to "for tests and the console". No test reads it (I
  grepped `tests/unit`).

### F6 (low; info, the risk is now in every browser): a stepped animation that someone else cancels and plays again is not retaken

`src/core/quiet-page.ts:127, 151-154`.

- A tracked animation that goes `idle` (cancelled) is dropped. If script
  then calls `play()` on the same object, no `animationstart` or
  `transitionrun` is guaranteed, so it runs on the browser's clock until
  its element starts a new one.
- Nothing in `src` does this. Playwright's
  `toHaveScreenshot({ animations: 'disabled' })` (its default) does: it
  cancels infinite animations and plays them again after the shot.
- So in an e2e screenshot taken with a pulse running, the pulse may run
  unstepped afterwards in that test. That is not a bug in the app.
- **Fix.** None needed. One line in the header comment next to r10's
  "anything else that plays it again" note, so a later test author is not
  surprised.

### F7 (nit; behaviour now in default Firefox): Firefox's coarsened `Animation.currentTime`

`src/core/quiet-page.ts:156-157, 167`.

- Each step reads `currentTime`, adds the elapsed time and writes the sum
  back. Firefox coarsens animation times with `privacy.reduceTimerPrecision`,
  so a non-isolated page gets a rounded read-back.
- With truncation the pulse can run slow by up to (resolution ÷ 50 ms) per
  step: at most 2 % at a 1 ms resolution, usually far less.
- The 1.4 s pulse runs a little long, and two pulses started at different
  fractional times drift apart by well under a frame a minute. Neither
  is visible.
- Before, this applied only under `frame_rate` 0. Now it applies in every
  Firefox.
- **Fix.** None needed. If it ever matters, keep each animation's own
  float time in a `WeakMap` and write it, rather than reading back
  (`own` animations still read once at adoption).

## Checked and found correct

- **Taken / released.**
  - Start events are taken by `onStart`, with no mode gate (`:200-208`).
  - Anything running at the start is taken by the scan, including when the
    page is hidden at the start: `scanAll` survives until `onVis` shows
    the page.
  - Animations are dropped when not `live` (cancelled, finished, element
    removed or `display: none`).
  - Animations are finished at their `endTime`. The guard `r > 0 &&
    isFinite` avoids `finish()` throwing.
  - `destroy` plays the paused ones again and removes all three listeners.
    There is one timer handle, and it is always cleared before it is
    replaced.
- **Phases.**
  - The extra pass only pauses the new animations and writes their own time
    back, so there is no jump (`:129-136`).
  - Grid steps move every animation by the same capped `ms`, so relative
    phases hold. The unit test checks this to 1e-6.
  - The fill and the icon of one row start in the same frame and are
    adopted in the same pass, so they share a phase.
- **Chromium.**
  - `pause()` on a play-pending animation, followed by setting
    `currentTime`, completes the pause synchronously (Web Animations, "set
    the current time"). A compositor animation still pending at adoption
    is paused at 0 and stepped from there, so it no longer waits for the
    compositor.
  - After the pause, opacity is driven from the main thread 20 times a
    second. The ADR says so, and M46 measured it.
  - A slide retargeted from a paused transition starts from the paused
    (animated) value in both engines. This is unchanged from 'asap', and
    M43 and the e2e group step cover it.
- **Hidden / visible.**
  - Hiding clears the timer and finishes the finite animations. The
    infinite ones stay paused, and `fresh` and `scanAll` are kept.
  - Showing resets `last` and `next`, then runs one extra pass and the
    grid, so there is no jump. A pulse that started while the page was
    hidden is taken on show.
  - The unit tests cover both directions.
- **Reduced motion.** No rule in `timers.css` or `group.css`, and no global
  rule touches them, so nothing changes. That is right.
- **Pages that are not the cockpit.**
  - On the start page, the dialogs and the editors, the module adds two
    passive capture listeners that each do one `pick` per event, plus
    F3's scan.
  - `.wc-so-mark.is-pulse` (account dialogs) is not matched: the selector
    needs `.wc-tm-fill` and friends.
  - The watch page (`r/…`) does not start the module, as on main. It has
    no timers or group pane.
- **Balloons.**
  - `frameRate()` is null until a balloon tests. The balloon tests before
    it flies (`wantsTest`: an empty sky).
  - The page's pulses are now paused during that test, so they cannot
    spoil it (r10 F6 is milder).
  - `weather-balloons-clock.spec.ts`, which predates ADR 0197, exercises
    the balloon-only test under `frame_rate` 0 again. It should be in the
    e2e run.
  - The new unit case shows that the quiet page asks for no frames, and
    that the balloon's answer reaches `quietPage.mode()`.
- **Stale references.** None of `frameRateSure`, `frameRateAt`,
  `frameRateLastTest`, `frameRateTesting`, `IDLE_*`, `HOLD_*`,
  `STILL_LOOKS`, `VSYNC_*` or the quiet page's `SETTLE_MS` remains in
  `src`, `tests` or the bench scripts. The other `SETTLE_MS` names are
  other modules' own. The bench's verify lines call `mode`, `tests`,
  `steps`, `adopts` and `stepped`, and all five are kept.
- **Tests.**
  - The unit tests run every case under null, 'vsync' and 'asap' given
    first, which proves the steps do not depend on the answer.
  - They also check: no `requestAnimationFrame`; one scan at the start and
    none for events; the 20 Hz grid under a fight's events; the cap; the
    hidden page; and `destroy`.
  - The e2e test now runs the step-gap check (≥ 25 ms between distinct
    times) and the 15–23 steps/s rate in every browser. Note: if only one
    distinct time is seen, the gap check passes vacuously; the rate check
    covers that case.
