# r14 — code review: the start sky on a timer under `layout.frame_rate` 0

- Date: 2026-12-07 (night session, stage 99 goal 1).
- Reviewed: `git diff main feat/99-sky -- src tests docs/decisions` (head
  f85a4245): `src/start/sky/index.ts`, `tests/unit/start-sky-clock.test.ts`,
  `tests/e2e/start-sky-clock.spec.ts`, draft ADR 0199. Compatibility read
  against `feat/99-step-all` (fc63b555, ADR 0198 draft;
  `src/core/frame-rate.ts`, `src/core/quiet-page.ts`).
- Method: reading only (measurement lock respected: no builds, no tests, no
  browsers). Merges checked with `git merge-tree` only.
- Line numbers: `src/start/sky/index.ts` on `feat/99-sky`.

## Verdict

**Sound; mergeable after the small fixes below. No blocker.** The loop
switch is correct: one loop at a time (rAF or timer, never both), the
timer is cleared on pause, hidden and dispose, the start guard covers
both handles, the fast run is reset on every (re)start, still and frozen
skies are untouched, and the layers' repaint gates read
`performance.now()` (not the step's timestamp), so on the 60 Hz timer
they repaint at the same 30 / 10 / 30 Hz as on a 60 Hz screen. Both
merge orders with `feat/99-step-all` are textually clean and type-check
by reading (`noteFrameRate(r, now)` with two arguments exists on both
sides). The one finding worth acting on before the merge is F1: the
sky's test reuses ADR 0196's 3.5 ms bound, but unlike ADR 0196's 500 ms
test it reads for the page's whole life and its answer is permanent for
the page, so a stricter bound costs nothing here and removes the known
false 'asap' cases.

## Findings

### F1 — medium: the sky's 'asap' test is as loose as ADR 0196's, but runs unbounded and its answer is page-wide and permanent

`index.ts:446-452` (`sense`), with `ASAP_TEST.under = 3.5`, `fast = 4`
(`src/core/frame-rate.ts`, `ASAP_TEST`).

Failure scenarios (the vsync browser reads 'asap'):

1. **A screen of 285 Hz or more** (360 Hz: 2.78 ms; 480/500/540 Hz:
   2.1–1.85 ms): every interval is under 3.5 ms, so 'asap' within five
   frames of every start page. ADR 0199 names this under "What remains";
   the code comment at `index.ts:442-444` ("no screen's refresh gives
   one") and frame-rate.ts's header ("no screen's refresh gives frames
   under 3.5 ms apart") say otherwise. Gaming monitors of 360–540 Hz are
   on sale; a MUD player with one is plausible among hundreds of users.
2. **Coarse timestamps.** If the browser clamps the rAF timestamp coarser
   than the frame interval (Firefox's `privacy.resistFingerprinting`, on
   by default in LibreWolf, Mullvad Browser and Tor Browser, coarsens
   timers; whether it reaches the rAF argument at a precision coarser
   than 16.7 ms I could not settle by reading, so treat this as
   unverified), consecutive frames can share a timestamp: intervals
   of 0, 4 in a row, 'asap'. The same clamp would also make the timer's
   drift correction step unevenly (`performance.now()` stands still
   within a bucket, so `next - at` grows and then collapses into
   zero-delay steps).
3. A stray run of short intervals in a vsync browser over minutes (the ADR
   argues "in a row" prevents adding up; correct for isolated strays,
   but the window is unbounded, which is a reason to make the bound
   stricter, not only consecutive).

Consequence of a false 'asap': the sky never returns to frames (by
design, `index.ts:456`, and the page's answer is kept, so every later
mount skips rAF from its first step); the sky steps on an unaligned
60 Hz timer on a fast screen (small: its layers move under a pixel a
step); and the page's answer reaches the balloons (timer instead of the
screen's rate, the 4–14 % uneven pictures of ADR 0196) and, on `main`
without step-all, the quiet page's 20 Hz steps (within the owner's
approved look). Cases 1 and 2 also fool ADR 0196's own test, so this is
not new in kind; what the sky adds is that it decides on every start
page visit for the page's whole life, before anything else asks.

Fix (cheap, and the sky can afford it because the spin it detects is
extreme: M48's ~116 000 steps/s, tens of µs between frames between
paints): give the sky its own stricter rule instead of `ASAP_TEST`, for
example **16 intervals in a row whose total span is under 8 ms** (≥ 2000
frames a second), or "intervals in a row under 1 ms, at least 8, with at
least one > 0 and their sum > 0". This excludes every screen up to
1000 Hz and identical-timestamp clamping (a run of exact zeros with a
coarse clock: require the span to be measured by a second clock, or
simply require `> 0` for some of them), and still engages within the
first paint gap under real `frame_rate` 0. Since the sky waits as long
as it needs, a loading page's 2–3.6 ms intervals (M37g) just delay the
switch until the page is idle (milliseconds later). Fix the two
comments either way; add a unit test for 360 Hz (2.78 ms) and one for
repeated identical timestamps pinning whichever behaviour is chosen.

### F2 — low: a throwing `onFrameRate` subscriber kills the sky's loop

`index.ts:450-451, 476-477`. `sense()` runs before `schedule()`, and
`noteFrameRate` calls the page's subscribers synchronously
(`frame-rate.ts`, `noteFrameRate`: `for (const f of [...subs]) f(r)`).
On `main` the quiet page's `toAsap` and the balloons' switch run there.
If one throws, `toTimer()` and `schedule()` never run: `raf` is 0,
`timer` null, and the sky stands still until the next pause/visibility
change restarts it. No subscriber is known to throw; it is ordering, not
a present bug. Fix: in `sense`, call `toTimer()` first and
`noteFrameRate` last, or call `schedule()` before `sense()` work that
reaches other modules (e.g. compute `fastRun`, `schedule()`, then note).

### F3 — low: the drift correction's catch-up burst is useless for the sky

`index.ts:461-465`. After a stall of 1–4 steps (17–67 ms: a GC, a
long task, a resize), `next` stays on the grid and the following steps
fire with delay 0 back to back (up to three). The sky gains nothing from
catching up (its paint is drawn from the time, not from step counts):
on the high and medium tiers (`minFrame` 0) each burst step runs
`paint()` (scene, parallax, bodies update; layers mostly gated off), on
the low tier the `minFrame` gate drops them. It is copied from the
balloons (ADR 0196, `balloons.ts:494`), where it is also of doubtful use.
Cost is small (a few no-op paints after a stall); the ADR's "the same as
the balloons' clock" is accurate. Fix (optional): skip missed grid
points instead of running them: `if (next <= at) next += Math.ceil((at - next) / ASAP_STEP_MS) * ASAP_STEP_MS;` before
the `+= ASAP_STEP_MS`, keeping the far-behind reset. Not worth a
re-measurement on its own.

### F4 — low: the low tier's 30 Hz cap is jitter-sensitive on the timer

`index.ts:478-479` (`gap < tier.minFrame - 2`, `minFrame` 30 on `low`).
On rAF the step timestamps are scan-out times, exactly 16.7 ms apart,
so the gate gives an exact 2-step (33.3 ms) cadence. On the timer `nowMs`
is the fire time: a paint step that fired more than ~5.3 ms later than
the step two after it gives a gap under 28 ms, and that paint waits a
third step (50 ms, a 20 Hz moment). Only under a busy main thread, only
on the low tier, and visible at most as a rare hitch in a slow sky. Fix
(optional): on the timer pass the grid time (`next - ASAP_STEP_MS` at
scheduling) as `nowMs` to `tick` for the gate, or loosen the gate on the
timer path to `minFrame - 6`. Answering the brief's question directly:
the only uses of the step timestamp are this gate, `t`/`dt` (parallax,
twinkle, precipitation motion), `lastPaint`/intervals (stats) and the
quality check's `measure.from` comparison; the layer gates, the CSS and
look throttles all use `performance.now()` inside `paint()` on both
paths. Emulating the rAF timestamp with the fire time is right for
`t`/`dt` and harmless for the stats; only this gate prefers the grid.

### F5 — low: the tests miss a few of the switch's edges

`tests/unit/start-sky-clock.test.ts`. Present and good: stays on frames
at 60 and 240 Hz, switches after exactly four fast intervals, "in a
row", takes the page's 'asap' with no frame asked, later page answer,
'vsync' ignored, the grid, pause/hidden/dispose with no timer left
(`vi.getTimerCount() === 0`). Missing:

1. A fast run split by a pause or a hidden spell must not count (the
   reset at `index.ts:554-556` is untested): give 3 fast intervals,
   pause, resume, give 1 fast interval → still `raf`.
2. Still (`reducedMotion: true`) and frozen skies: no `data-sky-clock`,
   no `noteFrameRate`, with fast frames given (the e4427b71 fix has no
   test).
3. The stall reset branch (`next <= at - 4 × step` → count from now) and,
   if F3 is taken, the no-burst rule.
4. The F1 cases (360 Hz, identical timestamps), whatever is decided.
5. The grid test (`:139-155`) records `performance.now() + ms` at
   scheduling, which is `next` by construction: it checks the arithmetic,
   not the fire times; fine as such, but its filter `ms !== 300 && ms !==
   120` (the grain and resize timers) is fragile: filter by the callback
   instead.

`tests/e2e/start-sky-clock.spec.ts`: adequate for what it claims. It
could also assert, in the default-browser test, that the page's answer
is not 'asap' after a few seconds (the vsync-safety property, the one F1
is about), via `window.__wc` if it exposes `frameRate`, else the
attribute alone is enough.

Info: happy-dom's `requestAnimationFrame` calls back at once with
`performance.now()`; any unit test that mounts the running sky without
stubbing rAF will now see 'asap', switch to the timer and record 'asap'
for that test file's module state. No current test is affected
(`start-sky-mount.test.ts` stubs rAF and never calls back), but note it
in the test file's header for the next writer.

### F6 — info: the ADR and comments, small mismatches

- ADR 0199 Decision 1 says "no screen's refresh up to 240 Hz gives one";
  `index.ts:442-444` drops the "up to 240 Hz". Align (see F1).
- ADR 0199 Decision 1 names "the balloons' or the quiet page's test" as
  sources of the page's 'asap'; after step-all (ADR 0198) only the
  balloons test. Either word it for both orders ("the balloons' test, or
  on main the quiet page's") or edit when the second branch merges.
- After both merge, step-all's frame-rate.ts header ("the balloons' clocks
  are the one caller in the app") is stale: the sky reads `frameRate()`
  and records 'asap'. Update in whichever branch merges second.
- ADR 0199 Decision 2 "a step more than four steps behind ... counts again
  from now" matches the code; it does not say that 1–4 steps behind are
  run back to back (F3). Add a clause, or change the code.
- Everything else in the ADR matches the code: the in-a-row rule, the
  answer recorded and kept, no 'vsync' recorded, the 'asap' page answer
  taken from the first step, never back to frames, the dataset attribute
  only on a running sky, unchanged gates, tiers, calm rate, still sky,
  freeze, pause, hidden and dispose.

## Compatibility with `feat/99-step-all`

- Textual: `git merge-tree` of the two branches, and of `main` with
  `feat/99-sky`, is clean (no conflicted paths). The branches share no
  `src` or `tests` file; the ADRs are 0198 and 0199.
- API: step-all drops `noteFrameRate`'s third argument (`isSure`) and
  `frameRateSure`/`frameRateAt`/`frameRateLastTest`/`frameRateTesting`;
  the sky uses only `ASAP_TEST`, `frameRate()` and `noteFrameRate(r, now)`,
  all kept. Either merge order compiles.
- Semantics, `main` without step-all: the sky's 'asap' reaches the quiet
  page through `onFrameRate` → `toAsap` (20 Hz steps of the pulse and the
  bars) before the quiet page's own still-page test would have run, and
  the quiet page then never tests (`due()` returns Infinity on 'asap').
  That is right when the answer is true (it is the same evidence, read
  more strictly, and earlier), and within the owner's approved look when
  it is false (F1). `sure` is true for 'asap' by default, as for a test's
  'asap'. Side effect: on a page that showed the sky, `__wcQuiet.tests()`
  stays 0 and `data-wc-asap-gaps` is absent. The e2e specs that run
  `frame_rate` 0 (`quiet-page.spec.ts`: `expect(tests0).toBeGreaterThan(0)`;
  `weather-balloons-clock.spec.ts`) open `?fixture=…` and `?replay`, which
  by my reading do not mount the start sky, so they should be unaffected;
  confirm in the next full e2e run (Firefox project) once the lock lifts.
- Semantics, with step-all: the quiet page no longer reads the answer;
  only the balloons do (`pageFrameRate() === 'asap'` at start, and
  `onFrameRate`). The sky's answer then means: a balloon later in the
  session takes its timer without its own test. Right when true; when
  false (F1) the balloons step on an unaligned 60 Hz timer on a fast
  screen, the same as ADR 0196's own test would have decided there.
- False 'asap' from the sky, case by case (the brief's list):
  - burst of rAF after a tab switch / a throttled background tab coming
    back: no. Hidden stops the loop, and `start()` resets `frameAt` and
    `fastRun`; browsers deliver frames on vsync after a resume, they do
    not replay missed ones; one immediate first tick (Firefox restarting
    its refresh driver) is one interval, not four.
  - a page load hitch: no. A long frame gives one long interval; frames
    after it are on the scan-out again.
  - two rAF loops of the sky's own giving equal timestamps: not possible,
    the start guard (`!raf && !timer`) and `stop()` keep one loop.
  - 240 Hz: no (4.17 ms, unit-tested). 285 Hz and more: **yes** (F1).
  - clamped timestamps (resistFingerprinting browsers): **possibly**
    (F1, unverified).
