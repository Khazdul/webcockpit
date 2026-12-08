# 0202 — No resting or sleeping vignette

- Status: Accepted (2026-12-08), stage 101 goal 2. Confirmed by the final
  series M60 (two builds that differ only by this change; reviewed in
  `notes/research/latency/review/r29-method-m60.md`); figures under
  "Measured" at the end.
- Supersedes: ADR 0201's vignette (the body module's resting vignette at
  FPS_STILL in Gecko, its settle guards and the body module's real time
  step). ADR 0201's status line says "Superseded by ADR 0202 (vignette)";
  ADR 0195's header notes it where it names ADR 0201.
- Related: ADR 0195 (the content rates that decide the page path), ADR 0194
  (the page path); `src/weather/worker/body.ts`, `src/weather/director.ts`
  (`MIX_KEYS`, `mixTargets`), `src/weather/worker/engine.ts` (`DT_MAX`),
  `src/weather/worker/env.ts` (`Module`), `src/weather/demo-script.ts`;
  `tests/unit/weather-body-golden.test.ts`,
  `tests/unit/weather-body-rate.test.ts`, `tests/unit/weather-engine.test.ts`,
  `tests/unit/weather.test.ts`, `tests/unit/weather-demo.test.ts`.

## Context

The body module darkened the screen's edges while the character rested or
slept: a faint vignette breathing over 5.5 s (resting 0.1 of the dark
picture's alpha, sleeping 0.30–0.38). Testing stage 100 the owner saw it
make the weather fade a little at the screen's edges and found it
unnecessary: remove it. Stun, blood and the heartbeat wash near death stay
exactly as they are; the day sky keeps its present tempo (the settled day
sky's 0.25 s steps at 3 Hz, stage 100's "Decided by the owner"). Neither
is to be reopened.

The vignette also cost: resting kept a page-path paint going in default
Firefox (ADR 0201 brought it from 12 Hz to 3 Hz), and sleeping kept 12 Hz.
M56b, default Firefox, resting: 18.2 ms text median on main before ADR
0201 against 11.8 standing; ADR 0201's 3 Hz saved 3.8 W of it and was still
+2.3 ms and +2.2 W over standing.

## Decision

1. **The body module draws nothing for resting or sleeping.** The
   `S.rest` / `S.sleep` vignette and its breathing are gone, with ADR 0201's
   `REST_SETTLED` and `SLEEP_GONE`. Its dark vignette picture stays: the
   stun's pulsing edge and its jolt use it. `fps()` is now FPS_FAST for a
   stun, its flash, fresh blood or the heartbeat wash, FPS_SLOW otherwise,
   in every engine (no FPS_STILL path).
2. **The director's `resting` and `sleeping` mix keys go.** Nothing else
   read them (src, tests, bench; the research harness
   `notes/research/weather-world/harness.js` has its own copy). A change
   to resting or sleeping no longer moves a mix value, so it no longer
   floors every module at FPS_FAST for its ease, keeps the director from
   `quiet()` or `resting()`, or keeps the loop off FPS_STILL. The position
   itself still reaches the worker (`settled.position`, the `position`
   event): the stun's flash keys on it, and `signals.ts` still treats a
   sleeper as unseeing.
3. **`Module.realStep` and the engine's `DT_MAX_STILL` go.** Only the body
   module asked for them, and only its resting vignette reached FPS_STILL;
   the body module now never asks below FPS_SLOW, so the real step could
   no longer apply. The sky never opted in: its clock keeps `DT_MAX` (0.25
   s) at 3 Hz exactly as before, so the day sky's tempo is unchanged, as
   the owner decided. Every module's step is `min(DT_MAX, real)` again, as
   before ADR 0201.
4. **The demo's "Sleeping" step goes** (4 s; the script is about 3 minutes
   still). The stun now follows "Indoors and out" from standing.

## What of ADR 0201 stays or goes

- Goes: the resting vignette and its FPS_STILL rate in Gecko, the settle
  guards, `realStep` / `DT_MAX_STILL` and their tests.
- Stays: its finding that the settled day sky's clock runs at 75 % at 3 Hz
  (the owner: not changed), its measurements as history, and every rate
  outside rest and sleep (stun, blood, heartbeat at FPS_FAST; dried blood
  at FPS_SLOW).

## Proof that the rest stays

`tests/unit/weather-body-golden.test.ts` was committed on this branch from
main's code before the removal: nine fights (stun, slow-frame stun, a lone
flash, incapacitated, dying, incapacitated then dying, stun and blood,
blood–dying–stun, body category off; and stun and blood at dpr 2), each on
a fixed clock with a seeded `Math.random`, both `env.cpu` modes. Every call
and property set on every canvas the module makes or draws on (numbers at
full precision, pixel data hashed), every frame's answer and the rate after
it are hashed; the removal left all twenty goldens unchanged. The same file
plays each fight with the character resting or sleeping between the blows
and gets the standing golden, and a resting or sleeping character alone
the same log and rates as standing. `weather-engine.test.ts` runs the real
body module in the engine beside a still sky: resting and sleeping give the
same loop and content rates, frames and steps as standing, in Gecko and
Blink.

## Consequences

- Resting and sleeping are standing for the weather: the same rate, the
  same picture, the same path. Expected (M56b): default Firefox resting
  about 11.8 ms text median and standing's watts instead of 18.2 ms /
  +5.9 W on main before ADR 0201 (14.2 ms / +2.2 W with it); Chromium as
  standing; sleeping as standing in both. M60 will confirm.
- The loop (review r28 F6): a resting or sleeping character indoors with
  nothing else shown is now `quiet()`, as standing, so the loop idles on
  its IDLE_MS (250 ms) timer instead of running the body module; sitting
  down, lying down or waking no longer floors every module at FPS_FAST for
  the mix's ease (about 0.9 s), since no mix value moves.
- The Weather settings' Body help reads "Stunned, incapacitated and dying."
  (`src/chrome/weather-model.ts`).
- A resting or sleeping character in the cockpit no longer sees the edges
  darken. The research tool `notes/research/latency/vignette-steps-100.mjs`
  and the bench state comments that name the vignette are history.

## Measured (M60, 2026-12-08)

Two production builds, `bench/101-vmain` 057c736d (main) and
`bench/101-vfeat` c95d2052 (this change, the same bench commits; `src`
patch-id equal to the change). ABBA by build, 80 sends + 60 s at rest a
run; text median, mean of run medians; W at rest. One run excluded (r29
F2: main-r1 Chromium sleep ran beside another agent's Firefox at 180 %).

| browser, state | main | this change | change − main | W at rest |
|---|---|---|---|---|
| default Firefox rest (4) | 14.4 (13.0–15.9) | 11.8 (11.6–12.1) | −2.5, level by r9 (main's spread 2.8) | 4.42 → 2.25 (−2.2) |
| default Firefox sleep (2) | 18.4 | 12.0 | **−6.5, different** | 8.66 → 2.68 (−6.0), CPU −37 points |
| default Firefox stand (2) | 12.1 | 12.1 | 0.0 | −0.2 |
| Chromium rest (2) | 15.6 | 13.4 | **−2.2, different**; slow tenth −4.3 | 4.75 → 2.50 (−2.2) |
| Chromium sleep (1 / 2) | 16.4 | 13.6 | −2.8; slow tenth −3.1 | 4.70 → 2.79 (−1.9) |
| Chromium stand (2) | 13.7 | 13.4 | −0.3 | −0.25 |

Resting and sleeping now read as standing in both browsers (within
0.2 ms and 0.4 W; the body module draws nothing, the loop idles). No cell
worse; the stun, blood and heartbeat draw logs are byte-identical
(`tests/unit/weather-body-golden.test.ts`).

