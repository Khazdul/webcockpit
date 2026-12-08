# Review r24: method of series M56 (stage 100 goal 2, the missed movers)

Reviewer: independent method review, 2026-12-08. Read-only on the dumps
(`~/.cache/webcockpit-latency/s100/m56-*`, `m56.log`, `m56-reduced.txt`,
`notes-m56.txt`), trial/100 (`.claude/worktrees/trial-100`, `src/bench100.ts`,
`src/weather/worker/{body,engine,trial100}.ts`, `reduce-m56.mjs`,
`vignette-steps-100.md/.mjs`) and main's `src/weather`. One script of my own
over the dumps (text by rule W against the time since the last full-window
commit; scratch, not committed). No browsers, builds or tests.

## Verdict: PASS with notes

The figures are right and the arms are proven. The proposed decision, the
resting-only vignette at 3 Hz in Gecko only, is the right call under the
rules. It can go to a build and a final series if four things change. (a) The
build must fix the body clock at 3 Hz (F2): the trial slowed the breathing by
a quarter, and the note's analysis does not model that. (b) The build gates
on the worker's `env.cpu`, not a new engine test (F4). (c) The condition is
written as rest without sleep, and M56 did not measure that exact condition
(F4). (d) M56b gets a `frame_rate` 0 stand control, which M56 lacks (F3).
"Faster" is a two-run screen and must not be quoted as a result until M56b
(F1).

## F1. Figures, arms, rates, path: verified; two runs a side is a screen only

- **Numbers.** Every summary cell recomputes from the per-run lines (means of
  run medians, r9 rule `|Δ| ≥ 1` and above both spreads). My own rule-W pass
  over the JSON reproduces the run medians to 0.1 (for example FF rest.none
  21.1 / 17.6, rest.rest3 16.5 / 14.0, fog.fog4 19.0 / 20.2). The blocks ran
  ABBA (none, trial, trial, none). The machine was on mains (`Full`), not
  locked, on `balanced`, and Hyprland was idle at every block edge. The
  prediction (11:25) was written before the first run (12:22).
- **Arms.** I checked verify and verify(end) on every run. With the flag on,
  `trialLS` is `rest-fps:3` / `fog-fps:4` and the worker's `t100.rest` /
  `t100.fog` echo it. Off, they are null and 0.
  - Default Firefox rest3: body 3.0 Hz, 100 % on the page path, loop and
    content rate 3. Rest.none: body 12.2 Hz, page path. Both arms are on the
    page path from start to end, so in Gecko only the rate changed.
  - Fog4 runs 3.9–4.0 Hz on the page path in Firefox and 3.8 Hz on the
    placeholders in Chromium.
  - Chromium rest.none: 12 Hz on the placeholders. Rest3: 3 Hz on the page
    path. So Chromium changed path as well as rate.
  - The idle pictures/s agree. FF rest3 is 3.6/s: stand's 0.7/s plus 3. Over
    the window, (485−197)/95.5 s = 3.02 body frames/s, so no reply's message
    lifts the 3 Hz loop.
- **Warm-up.** The 30 Hz part (the mix moving) ends before the first verify:
  15.5 s for rest, 35.5 s for fog. Body frames before the verify are mostly on
  the placeholders (171 of 197). During the sends the gap between full-window
  commits has a median of 317–332 ms in rest3 and 249 ms in fog4. The 30 Hz
  warm-up does not leak into the measured window.
- **Spread.** Default Firefox's run medians move by 2.4–3.6 ms between
  runs. Rest.none against sleep.none is the same 12 Hz page-path paint, yet
  19.4 against 16.9. Rest3's −4.1 clears the r9 rule (3.6 / 2.6 spreads) by
  0.5 ms. Pooled over rest and sleep (same mechanism in the trial) it is −2.9.
  The p90 and slow tenth do not move (−0.3 / +0.5). Treat the gain as "about
  −3 ± 2 in the median, the tail unchanged" until M56b.

## F2. Invisibility: sound per step and at the ease-in, but the trial changes the breathing's tempo

- **Per step.** The note's arithmetic is right (vd 0.08–0.10, vigDark
  corner alpha 248, Δvd 0.0114/s, one 8-bit level per step at 3 Hz). The
  12 Hz vignette is already a series of one-level steps (20 changes in 11 s),
  so for rest 3 Hz shows the same picture. For sleep the 4-level steps are
  real: the sleep exclusion is right.
- **Ease-in and ease-out are not stepped.** While any mix value moves
  (`director.moving()`, MIX_TAU 0.9 s, eps 0.002), the engine's `floor0` puts
  every module at FPS_FAST (30 Hz) on both arms. The drop to 3 Hz comes only
  when the mix is within 0.002 of 1: 0.002 · 0.1 · 248 ≈ 0.05 level.
  Standing up sends a position message. `wake()` lifts a still loop to
  FPS_SLOW at once, so the fade-out starts within ≤ 83 ms, as on main. Rest to
  sleep and back is a mix transition, so it also runs at 30 Hz.
- **Not in the note: the body clock runs at 75 %.** `DT_MAX` is 0.25 s
  (engine.ts:75), and each module's `mdt` is clamped to it (engine.ts:737).
  At 3 Hz every frame is 333 ms apart, so `S.t` gains 0.25 s per 0.333 s. The
  breathing's period becomes about 7.3 s instead of 5.5 s.
  - The amplitude is small (corner alpha 20↔25), so this is probably not
    visible, but it is a change of the look the note does not cover.
  - `vignette-steps-100.mjs` calls `frame(env, 1/hz)` directly, so its 3 Hz
    rows describe a build without the clamp, not the trial.
  - Fix in the build: let the body module (or frames at ≤ FPS_STILL) advance
    by real time, for example DT_MAX above 1/FPS_STILL for this module. Unit-test
    that one 5.5 s period is 5.5 s at 3 Hz. Fog at 4 Hz is exactly at
    DT_MAX and is not affected.
  - Nothing else in `body.ts` depends on the rate. Rest is drawn `direct`
    on both arms (fps ≥ loop, or ≤ FPS_STILL), with the same mask and the same
    path.

## F3. `frame_rate` 0 +0.7: yes, it is r20 F5's busy machine

- **The pattern.** In rest.none, 63–65 of 79 replies come within 60 ms of a
  12 Hz paint, with medians of 11.8–11.9. The replies away from a paint come
  at 8.1–8.9. In rest3 most replies come away from a paint (58–63), at
  12.0–12.1.
- **The reading.** The 12 Hz paint keeps the main thread and the CPU hot
  (37 % CPU), so a reply that arrives on it is carried out sooner. That is
  r20 F5's "the busy page is fast". Rest3's 12.0 sits on the still floor
  that stage 99 and r20 measured (11.4–12.1, 11.8). It is not a cost of the
  change.
- **The gap.** M56 has no `frame_rate` 0 stand to show the floor in the same
  series. M56b must add one.

## F4. "Gecko only": right by the rules. What M56b must be and show

- **Why Gecko only.**
  - In Chromium, rest3 is not the same change: the content rate 3 equals
    PAGE_MAX_FPS_GPU, so the sky moves from the placeholders to the page
    path.
  - Its slow tenth is +6.2 (22.6 → 28.7) and its p90 +3.8, beyond the 2 ms
    rule. That is with spreads of 31.9 / 25.6 in rest3, so not well
    resolved, but it is a clear "don't" under "when unsure".
  - In Gecko both arms are on the page path. Only the rate changes, and the
    tail does not get worse.
- **Gate.** Use the worker's existing `env.cpu` (`!glassBlurCheap`, a positive
  `Gecko/\d` test; WebKit's agent string says "like Gecko" and fails it). That
  is exactly where the 12 Hz vignette is already on the page path. Not
  `!isBlink`: that would take in WebKit, which was never measured.
- **Condition.** The trial flag also ran sleep at 3 Hz. The build's
  condition is "no stun, down or fresh blood, and `S.sleep` below ~0.01".
  M56 did not measure that exact condition. Sleep is therefore an
  identical-code check in M56b.
- **M56b.** Two builds, main against feat, where `git diff -- src` shows only
  the condition and the clock fix. Fix the statistic in advance: the mean of
  run medians by r9, with p90 and slow tenth beside it.
  - Default FF rest: six runs a side (r8), for the "faster" verdict.
  - Default FF stand and sleep: two a side, as checks. Both should be level.
    Sleep should be body 12.2 Hz on both builds.
  - `frame_rate` 0 rest: four a side, for the 1 ms "no cost" verdict on a
    change that only saves watts there. `frame_rate` 0 stand: two a side, as
    the floor.
  - Chromium rest: two a side, as an identical-path check. It should be body
    12 Hz on the placeholders on both builds, and level including the slow
    tenth.
  - Verify lines: body Hz and page share per state, and the 3 Hz breathing
    period. Watts and CPU at rest in every run.

## F5. Why fog4 holds +7.7, and the +3.4 that rest3 keeps

**It is not the warm-up (F1).** The measured window is at 4 Hz. Nothing
else runs in fog: sky 0 frames, weather 0, body 0. My binning of each reply
by the time since the last full-window commit before its text:

| state | 0–20 ms | 20–60 ms | 60–150 ms | ≥ 150 ms |
|---|---|---|---|---|
| FF rest3 (r1, r2) | 16.5, 14.5 | 20.1, 25.7 | 17.9, 20.9 | **12.6, 12.3** (n 33, 39) |
| FF fog4 | 23.3, 19.4 | 21.4, 17.5 | 19.0, 21.1 | **14.6, 14.8** (n 30, 28) |
| FF rest.none | 22.3, 20.7 | 21.0, 17.1 | 13.1, 11.6 | none (83 ms period) |

- **The paint's shadow.** A weather paint holds the next text for about
  150–170 ms after it. That fits the prediction's own mechanism: the
  compositor stops observing vsync only after about 10 idle refreshes,
  167 ms at 60 Hz.
- **Rest3.** At 3 Hz (333 ms) about half the replies fall in that shadow,
  which gives the median's +3.4 over stand and an unchanged tail. Replies
  outside it are on stand's floor (11.8–12.0).
- **Fog4.** At 4 Hz (250 ms) about two thirds fall in the shadow, so the
  median hardly moves.
- **Fog's extra.** Outside the shadow fog stays about +2.5 over stand (14.7).
  That is a cost of the full-screen fog layer itself, not of its rate.
- **What follows.** Fog would need ≤ about 2–3 Hz to gain text, which is
  more visible still. "Watts only, visible: proposal" is right. The map HP
  fight is level in both browsers: nothing.

## F6. Wording for the report

> **The resting vignette at 3 Hz (Gecko only).** While you rest, the faint
> edge darkening breathes by at most one brightness level a step. At 12 Hz
> most of its frames repainted the same picture. At 3 Hz it shows the same
> steps at a quarter of the paints, with the breathing kept at its own tempo.
> In default Firefox the typical reply while resting came about 3–4 ms
> sooner (screen M56, two runs a side; final M56b: …). The slowest replies
> were unchanged, and the change saved about 3.8 W at rest. Under
> `layout.frame_rate` 0 the text is level (the 12 Hz paint had kept the
> machine warm, so replies there sat slightly below the still page's floor).
> It saves the same watts. Not in Chromium: there the lower rate also moves
> the sky to a different path, and its slowest tenth got about 6 ms worse.
> Sleep stays at 12 Hz, where 3 Hz would show four-level steps. Fog at a
> lower rate saves watts but drifts visibly and gains no text (a paint holds
> the next ~150 ms of text in Firefox, so 4 Hz is still mostly held):
> optional, not built.

Do not say "invisible" without "per step, at the same tempo", and give the
tempo fix in the ADR.
