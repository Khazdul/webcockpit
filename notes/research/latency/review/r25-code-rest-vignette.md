# r25 — Code review of `feat/100-rest-vignette` (stage 100 M56, ADR 0201)

- Branch head: `574adc84` (10 commits over `main` at `81a2dcda`).
- Checked in the worktree: `npx tsc --noEmit` clean; `vitest run tests/unit`
  374 files / 6444 tests pass (2 skipped). No browser, server or e2e runs.
  The `node_modules` link is not tracked (`git ls-files node_modules` is empty).

## Verdict: PASS with notes

The code does what ADR 0201 says. Every other effect keeps its rate. The
engine change reaches only the body module. The page path in Gecko does not
change. Two documentation fixes (F1) are wanted before Accepted. Everything
else is a note.

## Findings

### F1 (should-fix, ADR wording against r24 F6) — docs/decisions/0201-*.md:46, :73, :105, :139

- Lines 46 and 139 give the gain as a point figure, "text −4.1 ms". r24 F1
  says it clears the r9 rule by only 0.5 ms and should be treated as "about
  −3 ± 2", and its report wording is "about 3–4 ms sooner, the slowest
  replies unchanged". Suggestion: write "about 3–4 ms typical (screen M56,
  two runs a side), p90 and slow tenth unchanged" in both places, with −4.1
  in brackets at most.
- Line 73 ("once the change is invisible") and the "Invisibility" heading at
  :105 use "invisible" bare. r24 F6 says: never without "per step, at the
  same tempo". Suggestion: "invisible per step, at the same tempo (decision
  4)" in both places.
- The other requested points are there: Chromium and sleep are excluded with
  their reasons, and the sky's 75 % clock is a proposal, not a change.

### F2 (note) — fps() conditions, body.ts:483–497: correct

- FPS_FAST comes first and is unchanged: stun < 3 s, stun > 0.01, down >
  0.004, fresh blood.
- Every other case gives FPS_SLOW: sleep ≥ SLEEP_GONE, drying blood
  (`anyBlood`), dying/incap (position, `S.dying`, `S.down`), and Blink.
- A transition still floors everything at FPS_FAST (engine `floor0`,
  `director.moving`, eps 0.002).
- `pos` is read with the same `cats.body` guard that `frame` uses.
- When the body category is off, `S.rest` is the director's mix. That mix
  falls to 0, so `restOnly` is false: no stray FPS_STILL.

### F3 (note) — the residual stun tail, body.ts:495

- `restOnly` does not test `S.stun`, and the stun term in `frame` (vd +=
  stun · (0.12 + 0.16 · pulse)) still draws below 0.01.
- Path: resting → stunned (a few seconds) → resting. `rest` can settle
  (≤ 0.002, ≈ 2.4 s from 0.03) before `stun` falls below 0.01 (3.7 s). For
  about 1 s after that, the 2.6 s pulse and the ease can add up to ≈ 0.4 of a
  level per 3 Hz step, on top of the breathing's 0.94.
- It is rare and brief, but it breaks the "≤ 1 level" claim. Suggestion: add
  `S.stun < 0.001` to `restOnly` (it costs nothing).

### F4 (note) — the settle arithmetic, body.ts:103–119: right, but REST_SETTLED never binds

- Checked: 1 − e^(−(1/3)/0.9) = 0.309, and 0.31 · 0.003 · 0.1 · 248 = 0.023.
- Checked: breathing 0.5 · (2π/5.5) · (1/3) · 0.02 · 248 = 0.944.
- Checked: sleep (0.31 · 0.38 + 0.08 · 0.19) · 0.0005 · 248 = 0.016.
- Checked: vigDark's corner alpha is ≈ 248 (pow(sst(0.55, 1.42, 1.354), 1.4)).
- The sum is 0.98, under 1 level.
- The engine's `floor0` (eps 0.002) is stricter than REST_SETTLED (0.003),
  so the module's own rest guard is redundant in practice. That is harmless,
  and the ADR's "do not rely on the engine's floor" is still true.
- SLEEP_GONE (0.0005 < 0.002) does bind.

### F5 (note) — the engine change touches only realStep modules, engine.ts:84, :746, env.ts:120

- `realStep` appears only in body.ts:305 (grep across src/weather/worker).
- For every other module `mdt` is `Math.min(DT_MAX, …)` exactly as on main:
  sky, fog, weather and daylife (inside the sky) are untouched.
- The body above FPS_STILL also keeps DT_MAX.
- The unit test (weather-engine.test.ts) shows the 0.25 s clamp for a
  non-opted module and real time for an opted-in one. A second test runs the
  real body module through the engine with a Firefox user agent.

### F6 (note) — other modules at the same time

- Sky at night or a still day sky (FPS_STILL): the loop stays at 3 Hz.
- Sky clouds (15 in Gecko), fog, rain or day life above 3: the loop takes the
  max. The body, at sl.fps ≤ FPS_STILL, is drawn `direct` every loop frame
  with its real dt. That is the same picture as main's 12 Hz cache and its
  copy. Above 12 Hz it costs one scaled vignette draw a frame instead of a
  full-size cache copy: about level, smoother breathing.
- `contentRate` is unchanged in those cases, so the path does not change.
- Daylife between 3 and 12 Hz: the loop drops from 12 to day life's rate.
  That is intended, and the content rate stays ≤ 15 (page path).

### F7 (note) — page path vs placeholders, engine.ts:892

- In Gecko: `fast = contentRate > PAGE_MAX_FPS (15)`. Both 12 and 3 are on
  the page path, so the path does not change, only the paint rate (as M56
  saw).
- In Blink, 3 would equal PAGE_MAX_FPS_GPU and flip to the page path. The
  `env.cpu` gate excludes it.
- `env.cpu` = `!glassBlurCheap(navigator.userAgent)` (`/\bGecko\/\d/`) and is
  set in the worker's init (engine.ts:316). WorkerNavigator has userAgent.
  Chromium and Safari say "like Gecko" and do not match.

### F8 (note) — first frame and resume after hidden

- First frame: `sl.last` = 0, so the step is the loop's dt (≤ DT_MAX), as on
  main.
- Leaving 3 Hz for a faster rate: a position message `wake()`s the loop to
  FPS_SLOW at once (engine.ts:625–640), so no added latency.
- Resume after hidden: `sl.last` is stale, so the body's first step is the
  0.5 s cap (main: 0.25). That is a breath-phase jump of ≤ 0.29 · 0.02 · 248
  ≈ 1.4 levels, once, on the first frame after the page shows again. It is
  not visible as motion. If wanted, reset `sl.last` on `visible`.

### F9 (note) — reduced motion

The weather worker has no reduced-motion path (only balloons have one), so
this change adds no interaction with it. The lower rate is, if anything, in
its spirit.

### F10 (note) — tests

The tests are adequate: Gecko vs Blink, sleep, ease-in and standing up,
waking, stun, blood after incap, the engine step for both kinds of module,
and the 5.5 s breath through the engine.

Missing, and optional:

- an engine test with a second module at 15 Hz, showing the body direct at
  loop rate and the content rate unchanged;
- a stun-tail case (F3).

The render script (`vignette-steps-100.mjs`) calls `frame(env, 1/hz)` with
no clamp. With `realStep` it now matches the build, as the note says at :77.
