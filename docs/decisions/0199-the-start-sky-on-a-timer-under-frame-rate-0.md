# 0199 — The start sky on a timer under `layout.frame_rate` 0

- Status: Accepted (2026-12-08), stage 99 goal 1, after the final series
  M48b (`notes/research/latency/run-m48b.sh`; builds `dist-m99s` =
  `bench/99s-main` e25a9cbe, `dist-f99s` = `bench/99s-feat` e6ebc44c) and
  the method review r16 (`notes/research/latency/review/r16-method-sky.md`:
  PASS with notes). The engagement on the merged build (only the sky's own
  test can engage the timer once ADR 0198 is in: r16 F7) is checked on
  `main` as merged (stage 99, M48c).
- Addendum (stage 101, M62/M63): the probe, at the end; reviewed r33
  (`notes/research/latency/review/r33-sky-clock-m63.md`: PASS with notes).
- Revised after the code review r14
  (`notes/research/latency/review/r14-code-sky.md`): the sky's own
  stricter test (F1), the answer recorded after the loop goes on (F2),
  missed steps skipped (F3), the low tier's gate on the grid (F4), the
  tests' edges (F5), wording (F6).
- Figures: M48b only (two builds, ABBA by profile and build, three runs a
  cell; `docs/stages/99-text-first-while-things-move.md`). M48 (trial
  `trial/99` a2963836, flag `sky-tick-asap:16.667`, never merged) found
  the cause; its absolute watts are not compared with M48b's (r16 F10).
- Amends: ADR 0124 (the loop under 'asap': on a 1000/60 ms timer, not on
  animation frames).
- Related: ADR 0124 (the start sky), ADR 0196 (the test for 'asap' and the
  balloons' drift-corrected timer), ADR 0197 (the page's one answer,
  `src/core/frame-rate.ts`), ADR 0198 (the quiet page steps in every
  browser and no longer tests); `src/start/sky/index.ts`,
  `tests/unit/start-sky-clock.test.ts`, `tests/e2e/start-sky-clock.spec.ts`.

## Context

The start sky's engine (ADR 0124) steps its loop on animation frames and
paints each canvas by its own pace in ms (the bodies at ~30 Hz while stars
move, else ~10; the clouds ~30; rain and snow by tier). On a screen's
refresh that is 60 steps a second. Under Firefox's `layout.frame_rate` 0
(the latency report's advice for the fastest text) an animation frame
comes as soon as the last is done, and the loop asked for one every step:
M48 and M48b counted **117 000–121 000 loop steps a second** on the start
page, 1.6 cores and 36.4–38.8 W package (M48b, main). M48 found the
cause: with the engine off or frozen the page sat at 7.7–8.9 W, and the
loop alone, painting nothing, kept most of the cost (the spin, not the
painting). The layers, gated by ms, repainted at about 36 Hz (28 ms on a
spinning loop), a rate no screen gives.

## Decision

1. **The sky decides from its own frames.** While it runs on animation
   frames it reads their spacing (`SKY_ASAP`): 16 intervals in a row
   whose sum is under 8 ms and above 0 (2000 frames a second or more)
   are 'asap'. It moves to the timer as soon as its frames come 'asap',
   and then records the answer for the page (`noteFrameRate('asap')`:
   kept for the page's life; recorded after the next step is scheduled,
   so a listener of the page's answer that throws cannot stop the sky).
   Where the page already knows 'asap' (the balloons' test, in the
   cockpit), it takes the timer from its first step. Since ADR 0198 the
   quiet page no longer tests and the balloons never run on the start
   page, so on the start page the sky's own test is the way in. A page
   answer of 'vsync' changes nothing, and the sky records no 'vsync' of
   its own.
   - Stricter than ADR 0196's test (4 intervals under 3.5 ms within
     500 ms; r14 F1): the sky reads its frames for as long as it runs and
     its answer is the page's for good, so it must not be fooled by a
     fast screen (360 Hz: 16 frames span 44 ms; 1000 Hz: 16 ms) nor by a
     clock that clamps time stamps (frames sharing one: a span of 0).
     Under `frame_rate` 0 the spinning loop's frames are about 8.5 µs
     apart, so 16 intervals take about 0.14 ms; a page busy loading
     (2–3.6 ms frames, M37g) only delays the switch until the frames come
     fast.
   - Not a page test: before ADR 0198 the quiet page's test answered
     'asap' about 3.1 s after the load (M48), and main's sky reached its
     full spin by about 6–7 s (M48b's counters); the sky's own frames
     need no extra frames and no other module.
   - In a row: a stray short interval in a vsync browser must not add
     up over minutes; a pause or a hidden spell starts the count again.
2. **The timer:** due times k × 1000/60 ms from an origin, whatever each
   timer's lateness; a step more than four steps behind (a stall, the
   first step after a pause) counts again from now, as the balloons'
   clock (ADR 0196). Unlike the balloons', grid points already past
   after a shorter stall are skipped, not run back to back (the sky draws
   from the time; a catch-up burst would only paint the same picture,
   r14 F3). The low tier's 30 Hz cap (`minFrame`) reads the step's grid
   time, so a late step does not look like a short gap (r14 F4); the
   motion (`t`, `dt`) reads the time it fired, as an animation frame's
   time stamp. The sky never goes back to frames (the page's 'asap' is
   kept).
3. **Unchanged:** every layer's repaint gates (ms-based; on the 60 Hz
   timer they give the same 30 / 10 / 30 Hz as a 60 Hz screen), the
   quality tiers and their check (the timer's 16.7 ms gaps are below the
   22 ms "dropped frames" bound), the calm rate, reduced motion's still
   sky every 2 s, `?skyFreeze`, the pause and the hidden page (the timer
   is cleared with the frame; shown again, it starts from now), dispose.
   In vsync browsers nothing changes: the loop stays on frames, locked to
   the scan-out.
4. `data-sky-clock` (`raf` | `timer`) on the sky's root and `clock` in its
   stats tell which runs (tests, the bench, `?skyStats`).

## Consequences

- **Watts (M48b, idle on the start page, package W, median of three
  runs):** Firefox `frame_rate` 0 on `balanced` 36.4 / 37.7 W (day /
  night) → **13.0 / 14.9 W**; on `performance` 36.5 / 38.8 W → **16.8 /
  19.4 W**: −19.4 to −23.5 W. Client CPU 163 % → 83–90 % (`balanced`),
  47–48 % (`performance`). The sky's loop: from 117 000–121 000 steps a
  second to 60, its layers at 30 / 10 / 30 Hz as on a 60 Hz screen.
  Default Firefox and Chromium level (default Firefox +0.0 to +0.1 W,
  three runs a side; Chromium −0.7 to +0.4 W, one run a side).
- **Against default Firefox** (8.9 / 10.9 W on `balanced`, 13.3 / 14.8 W
  on `performance`): instant paint stays **3.5–4.6 W (27–45 %) over**;
  81–85 % of its excess is gone. The line declared before the series
  (`frame_rate` 0 at or below default Firefox + 4 W) was **missed in
  three of four cells**, by 0.0–0.6 W. Goal 1's "about default Firefox's
  watts" is not reached; the remainder is open.
- **The rest (3.5–4.6 W, mostly CPU-core power: +3.3–3.7 W in the cores,
  +10–19 points of client CPU) is not traced.** It is not the ~100
  pictures a second instant paint commits: with the sky off those cost
  less than default Firefox's page (M48). It is per sky step: the same
  60 steps and 30 / 10 / 30 Hz repaints cost more under instant paint
  than on vsync frames. A Gecko profile would tell why.
- **Pictures:** the same rates as a 60 Hz screen, and each picture the
  same function of its step's time; the timer's steps fall at other
  instants of the twinkle than frames' do (not pixel-identical). On the
  glass recorder (one fixed box over the night sky) the timer's pictures
  were off the 2-refresh rhythm 16 % of the time (runs 11 and 21 %)
  against default Firefox's frames 19 % (runs 21 and 18 %) and main's
  spin 32 %; held pictures 8 % against 9 %: no more uneven than frames.
- **Text:** the change's code does not run in the cockpit (the engine is
  disposed when the start surface hides; its timer is cleared). One run a
  build read 12.5 vs 12.8 ms send → commit (median).
- The sky's 'asap' reaches the page: a balloon later in the session (in
  the cockpit, after the sky is disposed) takes its timer at once
  instead of testing (ADR 0196's answer is the page's, ADR 0197).
- **What remains:** the sky is no longer fooled by fast screens, but
  ADR 0196's own test (the balloons') still is from about 285 Hz (frames
  under 3.5 ms; noted in `src/core/frame-rate.ts`'s header). A browser
  that clamps time stamps to 8 ms or coarser (privacy modes) under
  `frame_rate` 0 never sees a span above 0 and under 8 ms in 16 frames
  (finer clamps do, as the run crosses one step of the clock): the sky
  then spins as before this ADR (no worse, not improved). A browser that
  gives fast frames only now and then (never seen) stays on frames.

## Addendum (stage 101, M62 and M63): the probe

**Found (M62, confirmed in M63's probe).** The test above never passed
where a layer is repainted on every frame: rain and snow on the high tier
(`precipMs` 0). Under `frame_rate` 0 each frame then waits for the last
one's paint, so the sky's frames came 7.5–10 ms apart (100–125 a second,
none under 0.5 ms) and `data-sky-clock` stayed `raf`: 53–55 W, 200 % CPU
in system Firefox 161 at 1728 × 972 @2. The test was right in every sky
it was measured on (M48, M48b and M48c pinned clear and fair skies) and
the sky's code had not changed since; the start clock's weather was snow
all of 2026-12-08 evening. Nothing else on the page painted on every
frame (the sheen is stepped, ADR 0204).

**Decision.** The test (`SKY_ASAP`, 16 intervals within 8 ms) is
unchanged. While on animation frames the loop now and then paints nothing
for `SKY_ASAP.spanMs` (a hold, `SKY_PROBE`): the first 0.5 s after the
loop starts (again after a pause or a hidden spell), each next one twice
as late, at most 60 s apart. Under `frame_rate` 0 the frames of a hold
come microseconds apart and the test passes at the first hold; on a
screen's refresh a hold is one frame at 60 and 120 Hz, two at 144 and
240 Hz, whose picture stays up one refresh longer (at 0.5, 1.5, 3.5, 7.5,
15.5, 31.5, 63.5 s, then once a minute). At 120 Hz a hold is one frame,
at times two (8.33 ms is only 0.33 ms over the hold; whole-ms time stamps
and frame-callback jitter can take in a second frame: about one 60 Hz
frame either way; r33 F5). On the timer there are no holds. Every start
of the loop probes again from 0.5 s: each return to the start page
(hidden, covered, paused) gives 2–4 held frames in its first 4 s (r33
F1). A hold is one repeated picture, as a dropped frame (the approved
medium tier holds every front picture 33 ms): argued invisible, not
looked at headed on a real screen (r33 F4). In Chromium, and in any
browser on a screen's refresh, a hold costs a frame and buys nothing:
accepted, so that one rule serves every browser (r33 F4).
Not ADR 0196/0197's `detectAsap` in place of the sky's own: it reads the
same frames and would fail the same way (and is fooled from about 285 Hz,
above); the page's answer is still read and recorded as before.

**Fast screens.** The test's bound is unchanged (2000 frames a second), so
no screen up to 1000 Hz reads 'asap', with or without holds (reasoning and
the unit tests' 60–240 Hz model; no screen faster than 60 Hz measured). A looser
bound that would have caught the paint-bound frames (say, intervals under
10 ms) would read every 120 and 144 Hz screen as 'asap': the sky on the
60 Hz timer, off the scan-out (each step held two or three refreshes
unevenly), rain and snow at 60 instead of 120–144 a second, and 'asap'
recorded for the page for good (a balloon later in the cockpit on its
timer). Not acceptable by this ADR's own rule (the sky's answer is the
page's; it must not be fooled by a fast screen), and not needed.

**M63** (2026-12-08 23:39–23:48; builds `s101/dist-skm101` = main
5fb82495, `s101/dist-skf101` = `feat/101-sky-clock` 7e59c04f; `src`
differs by `src/start/sky/index.ts` only, patch-id 96e63d49; tools
`sky-clock-101.mjs`, `run-m63.sh`, `reduce-m63.mjs`; prediction
`s101/notes-m63.txt` before the first run; ABBA by build; the start page
with the sky as is, snow; 40 s after 5 s settle; mains, unlocked,
`balanced`, Hyprland idle 0.0–0.2 %, the guard before each run):

| browser | main W, CPU, clock | probe W, CPU, clock | probe − main |
|---|---|---|---|
| Firefox 161 `frame_rate` 0 (2) | 53.7 (52.4–54.9), 200 %, `raf` 104–107/s, gaps p50 9.2–9.9 ms | **18.1** (17.0–19.1), 93 %, `timer` (at the first verify), 50–61 steps/s, rAF 0 | **−35.6 W, different** |
| Firefox 161 default (1) | 16.6, 116 %, `raf` 60/s | 13.6, 99 %, `raf` 60/s | −3.0, check (tier, below) |
| Chromium 158 (1) | 7.8, 75 %, `raf` 60/s | 8.0, 67 %, `raf` 60/s | +0.2, check |

On the timer the layers repaint as on a 60 Hz screen (high tier: front
61, bodies 30, clouds 31 a second), the look approved above; the
screenshots (`s101/m63/m63-{A,B}-sys0.png`) show a whole snowy sky on
both (A's a day, B's a night: not the same scene). The scenes were not
controlled by ABBA: the start clock's game day turns every 24 min, A-r1's
`frame_rate` 0 run was day (bodies 11 a second), both B runs night
(bodies 20–30): a bias against B, so the saving is conservative (r33 F8). The probe's −3.0 W in default Firefox is the quality tier: that run
stepped to medium (front 30 a second), main's did not. A check of 12 more
default-Firefox runs (6 a build, 16 s each, 23:48–23:53; console output
only, its copy saved afterwards in `s101/m63-tier/`, not reduced; r33 F6)
stepped to medium in 3 of main's and 2 of the probe's: the high tier is on the edge of its work
bound for snow on this machine on either build; a hold adds one 33 ms gap
to a 30-frame median and moves no work time.

**Against the prediction.** Held: A's 48–58 W and `raf` at 100–125
frames a second, B's `timer` from the first verify with rAF at 0, B − A
≤ −28 W, Chromium level, B's 18.1 W in the predicted 15–22 W. B's mean
averages a medium-tier run (B-r1, 17.0 W) with a high-tier one (B-r2,
19.1 W); like for like on the high tier B is about 19.1 W, **about +2.4 W**
over default Firefox's 16.6 W with the same snow (under ADR 0199's
3.5–4.6 W remainder; n = 1 for default Firefox; r33 F8). Missed: A-r1's
rAF 104 a second (predicted 105–125) and its gaps p50 9.86 ms (predicted
7.5–9.5); one B run on the medium tier (50 steps a second, not 59–61);
default Firefox's ±1.5 W (−3.0 W; the tier, not the holds).
