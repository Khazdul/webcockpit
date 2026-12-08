# r16 — method review of M48 and M48b (stage 99 goal 1: the start sky on a timer under `layout.frame_rate` 0, ADR 0199)

Read-only review, 2026-12-08, written while M54 ran (no browsers, builds or
tests; only small `nice -n 19` node scripts over the dumps). Every watts,
CPU, pictures and sky-counter figure below was recomputed from the raw JSON
dumps (`s99/m48b-{bala,perf}-r{1,2}-{m,f}/*.json`, `s99/m48-*/*.json`) by an
own reader: package, cores and graphics W from the dumps' raw RAPL counters
over `costs.idle`, client CPU from the CPU counter, pictures/s from
`commits` inside the idle window, sky steps a second from `verify` /
`verifyEnd` `sb` counters. It was not done with `reduce-m48b.mjs`. It
reproduces `m48b-reduced.txt` to the printed digit in all 58 runs and M48's
table in every cell. The glass was re-reduced with `sky-glass-99.mjs` at
three change thresholds. The scripts stay outside the repo (scratchpad
`r16/recompute.mjs`, `r16/domains.mjs`).

Material read: the rules (`rules-99.md`); stage 99's goal 1, the owner's
decisions, M48 and M48b; stage 97's decision rules; ADR 0199 on
`feat/99-sky` 428e26c7; the predictions `s99/notes-m48.txt` (20:21) and
`s99/notes-m48b.txt` (00:06, the first M48b run at 02:19); `run-m48b.sh`,
`series-99-m48b.sh`, `series-93-lib.sh`, `sky-glass-99.mjs`; `m48b.log`,
`m48b-glass*.txt`, `m48-pix/`; `src/start/sky/index.ts` (the diff),
`src/core/quiet-page.ts` and `src/core/frame-rate.ts` on `main` 95dc9173.

## Verdict: PASS with notes, for building ADR 0199, after one merge check (F7)

The change is a large, clean, watts-only saving: Firefox `frame_rate` 0 on
the start page goes from 36.4–38.8 W to 13.0–19.4 W (−19.4 to −23.5 W,
CPU 163 % → 47–90 %). It is level in default Firefox and Chromium. On the
glass it is no less even than default Firefox's frames, and it costs the
text nothing: the code does not run once the cockpit shows. The series is
valid: two builds that differ by the change only, ABBA by profile and by
build, mains, unlocked, the right profile, and Hyprland idle at
0.0–0.2 % around every watts block.

Three things must be fixed before the figures go into the ADR or the report,
and one check is needed before the merge:

- **F3:** the explanation of the residual is wrong. The ~100 pictures a
  second are not the cost. The residual is CPU-core work.
- **F2:** the "+4 W" line was missed in three of four cells. Report that
  plainly, and do not call the result "about default Firefox's watts".
- **F8:** fix the ADR's wording.
- **F7:** the series ran on builds from before ADR 0198. On those builds
  the page's own test also answered 'asap', so it may have engaged the
  sky's timer. After the merge, only the sky's own test can engage it.
  One short real-window check on the merged build is needed, not a new
  series.

## F1. The builds and the series (holds)

- `git diff bench/99s-main bench/99s-feat -- src` touches only
  `src/start/sky/index.ts`. Its added and removed lines are the same as
  `git diff main...feat/99-sky -- src`, except one blank line and the
  BENCH99S import, which sits in the context. The dists' `.commit` files
  say e25a9cbe and e6ebc44c. (The glass headers print `428e26c7` after
  the dist path. That is the checkout the script ran from, not the dist's
  commit. Cosmetic.)
- The prediction `notes-m48b.txt` was written at 00:06. The first run was
  at 02:19 (`m48b.log`).
- Machine: every run's line says `battery Full` (mains). `LockedHint=no`.
  The profile was right in every block, and the trap restored `balanced`
  at 03:41:56. Hyprland idle was 0.0–0.2 % at every watts block's start
  and end, and 0.5 % after the glass block.
- Order: `balanced` r1 m,f; `performance` r1 f,m; `performance` r2 m,f;
  `balanced` r2 f,m. Runs are shuffled inside each block. Per cell:
  Firefox `frame_rate` 0 ×3, default Firefox ×3, Chromium ×1.
- One outlier: the series' very first run (main `frame_rate` 0 night,
  40.65 W, 125 pictures/s, 01:20 UTC) is 3 W over its siblings. That looks
  like the series warming up. The median absorbs it, and the ±1.7 W in that
  cell is this run.
- Engagement: all 12 feat `frame_rate` 0 runs read `data-sky-clock=timer`
  and 60 steps a second. Every feat default Firefox and Chromium run read
  `raf`. All 12 main `frame_rate` 0 runs spun at 116 900–121 800 steps a
  second.

## F2. The watts, recomputed (holds; the pass line is missed and must be reported so)

Package W in the idle phase. Each cell is the median of three runs ± half
the range (Chromium: one run).

| profile, sky | ff0 main | ff0 feat | feat − main | default FF main / feat | Chromium main / feat | ff0 feat − default FF feat | ratio | excess removed |
|---|---|---|---|---|---|---|---|---|
| `balanced` night | 37.70 ±1.67 | 14.93 ±0.36 | −22.77 | 10.80 / 10.85 | 6.98 / 6.35 | +4.08 | 1.38 | 85 % |
| `balanced` day | 36.44 ±0.79 | 12.97 ±0.28 | −23.48 | 8.85 / 8.95 | 6.35 / 5.68 | +4.02 | 1.45 | 85 % |
| `performance` night | 38.79 ±0.64 | 19.35 ±0.25 | −19.44 | 14.74 / 14.79 | 9.20 / 9.26 | +4.56 | 1.31 | 81 % |
| `performance` day | 36.47 ±0.28 | 16.80 ±0.52 | −19.67 | 13.15 / 13.27 | 8.42 / 8.79 | +3.53 | 1.27 | 85 % |

"Excess removed" is the share of (ff0 main − default FF) that feat takes
away.

- **The saving is real.** It is 19.4–23.5 W against run spreads of at most
  1.7 W, and every run on each side is on its own side. CPU falls from
  163 % to 83–90 % on `balanced` and to 47–48 % on `performance`.
- **The other browsers are level.** Default Firefox feat − main is +0.05 to
  +0.12 W, inside spreads of 0.1–0.26 W, with CPU level. Chromium is −0.67
  to +0.37 W from one run a side. On the code side, Chromium and default
  Firefox only gain `sense()` per frame: a 17-number array push and shift,
  plus one `frameRate()` read. Level is the expected reading. Chromium's
  figure is weaker evidence (no spread) and should be called "level, one
  run a side".
- **The pass line.** The "+4 W over default Firefox" line was the
  measuring agent's own. It was set in M48 from M48's 2.1–4.2 W and written
  before M48b, so it was declared in advance. It was missed in three of four
  cells, by 0.02, 0.08 and 0.56 W. Only `performance` night is beyond the
  runs' spreads. Because it was declared before the series, it must be
  reported as missed. It must not be redefined afterwards as "met".
- **It is also not a robust line.** The same gap measured in M48 (trial
  build, `fix` flag) was +2.8 / +4.2 / +2.1 / +3.3 W in the same cells.
  Between the two series it moved by −0.1 to +1.5 W per cell, which is more
  than the 0.0–0.6 W miss. Whether a cell lands just over or just under +4
  W is inside the gap's own reproducibility.
- **Is +3.5–4.6 W "about default Firefox's watts"?** In plain words, not
  quite. On `balanced`, the owner's normal profile, feat is 13.0 W against
  8.95 W by day and 14.9 against 10.85 at night: 38–45 % more. On
  `performance` it is 27–31 % more. What the change does reach: 81–85 % of
  the excess over default Firefox is gone, and the start page under
  instant paint drops from 2.6–4.1 times default Firefox's watts to
  1.3–1.45 times. Goal 1 asked for "about default Firefox's watts". The
  honest status is "most of the way: within 3.5–4.6 W (27–45 %), from
  23–27 W over".
- **This does not gate the build.** Stage 97's rules build an invisible
  watts-only change that is measured in a final series, costs the text
  nothing measurable, and passes review. None of them requires the change
  to reach the goal's target. The owner's "bring it down to about default
  Firefox's watts" is the goal. A change that removes 81–85 % of the excess
  and costs nothing elsewhere is a step towards it, not a violation. Build
  it, and leave goal 1's residual open as a reported, untraced remainder
  (F3).

## F3. The residual's cause (must-fix in wording: the stated cause is contradicted by M48)

M48b's verdict and ADR 0199's Consequences put the residual on "the ~105
pictures a second instant paint commits". M48's own data contradict this.
Under `frame_rate` 0 with the sky's engine off (`sky-off`) or frozen
(`?skyFreeze`), the page commits 93–106 pictures a second at **7.7–8.9 W,
below default Firefox** (11.5–18.1 W in that series). So about 100 empty
commits a second are cheap, and they cannot be the residual.

Splitting the gap by RAPL domain, feat `frame_rate` 0 − default Firefox
feat (mean of the three runs):

| cell | cores | graphics | rest of package | client CPU |
|---|---|---|---|---|
| `balanced` night | +3.72 W | +0.47 W | +0.14 W | +14.8 points |
| `balanced` day | +3.69 W | +0.43 W | −0.09 W | +9.5 points |
| `performance` night | +3.40 W | +0.94 W | +0.11 W | +18.9 points |
| `performance` day | +3.26 W | +0.50 W | −0.02 W | +19.4 points |

M48's `fix` against default Firefox has the same shape: cores +2.1 to
+4.0 W, graphics +0.2 to +0.3 W. Picture counts are similar too (feat
104–113/s, `sky-off` 93–106/s), so the extra cost is per sky step, not per
picture. The same 60 steps and the same 30/10/30 Hz layer repaints cost
about 3.3–3.7 W more CPU-core power under instant paint than on vsync
frames. Why is not known. Two candidates: each canvas invalidation makes
the ASAP refresh driver tick more, or painting off the vsync cadence stops
Firefox from batching. A Gecko profile of feat `frame_rate` 0 against
default Firefox on the start page would tell. That is follow-up work, not
a condition for this merge.

Allowed wording: "The rest (3.5–4.6 W, mostly CPU-core power, +10–19
points of client CPU) is not traced. It is not the ~100 pictures a second
instant paint commits: with the sky off those cost less than default
Firefox's page."

## F4. The text: the INVALID cockpit runs (holds; no rerun needed for this change)

- **The runner fault is confirmed.** `series-99-m48b.sh` replaces
  `VERIFY_PAGE` with one that has no `weather` or `weatherLayers` fields.
  `series-93-lib.sh:215` then greps for `"weather":false,"weatherLayers":0`
  in every page run that has a pane state, so the check cannot pass.
  `WC_WEATHER=off` was set, and the stored settings (`WC_PRE`) say
  `"weather":{"enabled":false,…}` on both builds. Both runs' damage lists
  are the same apart from counts.
- **The figures, recomputed:** send → commit median / p90 is 12.5 / 16.6 ms
  for feat and 12.8 / 16.7 ms for main, n = 40 each. Idle is 3.5 / 3.2 W
  and 57 / 61 pictures a second. The sky's root is gone and there are 0
  sky paints between the verifies on both.
- **Why no rerun is needed.** The stage 97 rule asks that a watts-only
  change cost the text nothing measurable. The argument here is
  structural, and the one run a build only illustrates it:
  - the change is confined to `src/start/sky/index.ts`;
  - the engine is disposed when the start surface hides;
  - `stop()` clears the timer, and the unit test "nothing left after
    dispose" covers it;
  - the verifies show no sky paint during the cockpit phase on either
    build.

  The one cross-effect is the sky's `noteFrameRate('asap')`. On `main`
  after ADR 0198 the quiet page's steps "do not depend on it"
  (`quiet-page.ts`, `mode()`). Only the balloons read it, and they would
  reach the same answer by their own test under `frame_rate` 0. A valid
  rerun would add a second 40-send sample, not a different code path. By
  r9's standard, one run a side cannot show "different" or "level". Report
  it as "the text as on main in one run a build (12.5 vs 12.8 ms); the
  change's code does not run in the cockpit".
- **For the future (note):** give `series-99-m48b.sh`'s `VERIFY_PAGE` the
  lib's `weather` / `weatherLayers` fields, or skip the check for start-page
  runs, so a cockpit run can be counted.

## F5. The puzzle: 356 paints on main before the cockpit (resolved; frame_rate 0 was in effect)

- **`frame_rate` 0 was in effect in both cockpit runs.** Both have
  `WC_PREFS {"layout.frame_rate":0}`. The page's pre-0198 test read 'asap'
  on both (`quietClock "timer"` at the first verify). In seconds 4–7 of the
  run, the start page committed 93–97 pictures a second on both builds,
  where vsync gives at most 60.
- **Main's sky had not started spinning yet.** In all 12 of main's
  start-page `frame_rate` 0 runs, the counters are 1.03–1.15 M steps at
  15.4 s, against a steady 117 000–121 800 a second after that. If the sky
  stepped at 60 a second before the spin, the spin began 5.8–6.8 s after
  the page's time origin, every run. It may be a ramp rather than an edge,
  but either way the first ~6 s are not spinning. In the cockpit runs the
  sky lived about 6 s (354 / 356 steps ≈ 60/s; bodies 151–153 ≈ 30 Hz)
  before the start surface hid. Main's sky was disposed before its spin
  began, so its 356 steps are the pre-spin 60 a second, the same as feat's.
- **Consequence:** the cockpit runs compare "sky gone" with "sky gone",
  which is what they were for (F4). They do not show the dispose of an
  engaged timer: it is unknown whether feat's sky was on the timer before
  it hid. The unit test covers that. Also, M48's "3.1 s of spin before the
  page's test" (quoted in ADR 0199) does not match these counters. The
  page's test may have seen its first fast frames at about 3 s, but the
  sky only reached its full spin by about 6–7 s. The ADR should not
  promise "within the first few milliseconds of its run" (F8).

## F6. The glass (holds: no more uneven than frames; the Hyprland climb does not void it)

Re-reduced with `sky-glass-99.mjs`. The result is the same at
`MIN_CHANGED` 1 and 30. At 100 every arm loses about 10 % of its pictures
(the faint twinkles), and the order of the arms stays the same.

| night (bodies 30 Hz) | new/s | spacing 1 / 2 / 3 / 4+ % | off-mode % (runs) |
|---|---|---|---|
| main `frame_rate` 0 (spin) | 35.5 | 31.4 / 68.0 / 0.6 / 0.0 | 32.0 (31.6, 32.3) |
| feat `frame_rate` 0 (timer) | 30.0 | 8.1 / 84.0 / 7.8 / 0.1 | 16.0 (10.6, 21.4) |
| feat default Firefox (frames) | 29.9 | 9.8 / 80.7 / 8.7 / 0.8 | 19.3 (20.7, 18.0) |

- **Night.** The timer's two runs (10.6 % and 21.4 % off) bracket the
  frames' two (20.7 % and 18.0 %). Held pictures (3 refreshes) are 7.8 %
  against 8.7 %, and 4+ is 0.1 % against 0.8 %. On this evidence the timer
  is **no less even than frames**, and it is more even than main's spin
  (32 % off). It does not show the timer to be *more* even than frames:
  the timer's run spread is wider than the frames', and two runs of about
  900 intervals each cannot separate 16 % from 19 %.
- **Day.** The 30 Hz and 10 Hz layers mix, so "off" means about 50 % for
  every arm. Feat's held pictures are 4.4 % against 7.4 % on frames.
  Nothing is worse.
- **Frames are not "off near 0".** Default Firefox's frames are about 19 %
  off at night, not near 0 as `notes-m48b.txt` and the script's header
  expected. That is the recorder and compositor's own floor for this box,
  and it is the right reference. M48b's prediction check ("right on … the
  glass") should say it was wrong on that part.
- **The Hyprland climb.** During the recordings Hyprland went from 7.8–10.3 %
  of a core (main, first sub-block) to 28–40 % (both feat sub-blocks and
  main's second). This confounds main-against-feat in time, but:
  - main's late sub-block (36–38 %) reads the same as its early one
    (32.3 % vs 31.6 % off at night, 42.3 % vs 43.6 % by day), so the climb
    did not move the measure;
  - the timer-against-frames comparison, the one the pass rule asks for,
    is interleaved inside the same high-Hyprland sub-blocks, so it is
    fair;
  - the recorder got 1 800 frames in 30 s in every run, and idle after the
    block was 0.5 %.

  It does not void the result. The glass block's own watts (ff0 feat
  16.4–17.9 W, default 11.1–16.3 W) were raised by the recorder and are
  rightly not in the table. The main session still owes the compositor
  cure after this recorded block (rules, "Compositor").

## F7. The engagement path after the merge (must-check before merging)

M48b's builds stand on a `main` before ADR 0198
(`git merge-base --is-ancestor 95dc9173 bench/99s-main` is false). On
them, the quiet page's own test answered 'asap' about 3 s after the load
on both builds (`quietClock "timer"` in every `frame_rate` 0 run). The
feat sky's `schedule()` takes the timer as soon as `frameRate() ===
'asap'`, so the series cannot tell whether feat's timer was engaged by the
sky's own `SKY_ASAP` rule or by the page's answer.

On `main` after ADR 0198, the quiet page no longer tests. The only other
tester is the balloons' test, and the balloons never run on the start page
(`grep testFrameRate src`). After the merge, the sky's own rule is the
only route to the timer, and M48b never isolated that route in a real
window.

The risk is small. Main's spin is 117 000 steps a second (frames about
8.5 µs apart), so 16 intervals take about 0.14 ms, far under 8 ms, and the
unit tests cover the rule. But the whole saving depends on this path.

Before the merge, on the merged build (`main` + `feat/99-sky`):

- run `tests/e2e/start-sky-clock.spec.ts`; under `frame_rate` 0 it now
  passes only through the sky's own rule;
- run two to four real-window `frame_rate` 0 start-page runs (night and
  day, `WC_START=1`, `balanced`), read `data-sky-clock=timer` and 60 steps
  a second, and check that package W falls in M48b's feat range
  (13.0–14.9 W on `balanced`).

That is a check of engagement, not a new final series. If it holds, the
M48b figures stand for the merged code.

## F8. ADR 0199 (must-fix before acceptance, wording)

- **Status:** M48b and r16 done. The figures should come from M48b (two
  builds), not M48 (trial flag).
- **Context and Consequences:** "about 14–22 W (M48's fix), within about
  4 W" becomes "13.0–19.4 W (M48b), 3.5–4.6 W over default Firefox
  (27–45 %); 81–85 % of the excess removed". State that the pre-declared
  +4 W line was missed in three of four cells by 0.0–0.6 W (F2).
- **Consequences, "The rest, not traced":** replace the 100-pictures
  explanation with F3's wording.
- **Decision 1:** "It moves to the timer at once, within the first few
  milliseconds of its run" was not observed. The page reaches 'asap'
  frames only seconds after the load (F5), and M48b could not tell which
  test engaged (F7). Write "as soon as its frames come 'asap'". The
  bullet "on this machine the test came only 3.1 s after the load, 3 s of
  spin" should become "the page's test came about 3.1 s after the load
  (M48); main's sky reached its full spin by about 6–7 s (M48b's
  counters)".
- **Pictures:** "the same rates as a 60 Hz screen" stands. Pixel identity
  does not (F9).
- **Text:** use F4's wording.

## F9. Pixel identity (holds as a rate and time claim; not as pixel identity)

M48's headless check (`m48-pix/`, `sky-pix-99.mjs`) ran on `trial/99`'s
flag, at night only, clear sky.

- The clouds canvas was 0 px different in every arm. On a clear night that
  canvas carries little, so it is weak evidence. No day (fair, clouds)
  instant was checked.
- The bodies canvas differs by 1 100–25 300 px (max channel 255) between
  the timer and frames. Two frame runs whose loops started 11 ms apart
  differ by 8 600–10 400 px. Chromium A/A′, with the same step times,
  differs by 0–92 px.

This supports "each picture is the same function of its step's time; the
steps' phase differs". The code agrees: `t` comes from the step's time,
and the gates are by ms. It does not show pixel identity: no pair with the
timer's steps on the same time stamps as frames was rendered, and the
timer arm's worst instant (25 337 px) is about 2.5 times the frame-phase
pair's. The feat code also differs from the trial flag (the r14 F3
grid-skip, and the low tier's gate on the grid), and was not pixel-checked.

For the owner's rules this is enough. The look is unchanged by
construction (same function of time, same 60/30/10/30 Hz as on a 60 Hz
screen), and the glass shows no extra unevenness (F6). Do not write
"pixel-identical". Write "the same pictures as a 60 Hz screen draws, at
other instants of the twinkle".

## F10. Other notes

- **Absolute watts move between series (note).** From M48 to M48b, default
  Firefox fell by 2.5–3.4 W in all four cells, and Chromium on
  `performance` by 1.5–3.3 W. In default Firefox the fall is in the cores domain (−1.7 to −2.6 W). On `balanced` the client CPU doubled (36–40 % →
  73–76 %) while cores power fell: the cores ran slower in M48b on the
  same profile. That is a machine-state shift between the evening and the
  night (M48 ran before the 23:03 compositor cure). It leaves each series'
  internal comparisons valid, since both arms are in the same session,
  ABBA. But:
  - M48b's "feat is 1.3–2.7 W below M48's `fix` on `balanced`" is not a
    build difference, so leave it out of the report and the ADR;
  - the target "default Firefox's watts" is itself a ±1.5 W moving figure
    across evenings (F2).
- **The cockpit runs' fixed position (note).** Each cockpit run is the last
  of its build's sub-block in `balanced` r2, not shuffled. This is
  harmless for one run a build.
- **The predictions.** `notes-m48b.txt` predicted feat engaging "within the
  first second (own test)". That was neither confirmed nor read (F5, F7).
  It also predicted default Firefox night "near 0 % off" on the glass,
  which was wrong (F6). The stage file's prediction paragraph should list
  both.
- **The owner's complaint ("hot on the start menu")** is answered in
  watts: 36–39 W → 13–19 W. This is a relief on the complaint's own terms.
  The owner may still find 13–15 W on `balanced` warmer than default
  Firefox's 9–11.

## F11. Figures allowed in the report and ADR 0199

- Firefox `layout.frame_rate` 0, start page, M48b (two builds, ABBA, three
  runs a cell): `balanced` 36.4 / 37.7 W (day / night) → **13.0 / 14.9 W**;
  `performance` 36.5 / 38.8 W → **16.8 / 19.4 W**. That is **−19.4 to
  −23.5 W**, and client CPU 163 % → 83–90 % (`balanced`) and 47–48 %
  (`performance`).
- Against default Firefox (8.9 / 10.9 W on `balanced`, 13.3 / 14.8 W on
  `performance`): **+3.5 to +4.6 W (27–45 %)**, 81–85 % of the excess
  removed. The pre-declared +4 W line was missed in three of four cells by
  0.0–0.6 W.
- Default Firefox and Chromium: level (default Firefox +0.0 to +0.1 W with
  three runs a side; Chromium −0.7 to +0.4 W with one run a side).
- The sky's engine: from 117 000–121 000 loop steps a second to 60. Layers
  at 30 / 10 / 30 Hz, as on a 60 Hz screen.
- Glass at night: off the 2-refresh rhythm, the timer 16 % (runs 11 and
  21) against default Firefox's frames 19 % (runs 21 and 18) and main's
  spin 32 %. Held pictures 8 % against 9 %. "No more uneven than frames".
- Text: "the change's code does not run in the cockpit; one run a build
  read 12.5 vs 12.8 ms send → commit (median)". Not "measured level".
- The residual: F3's wording only.
- Not allowed: "about default Firefox's watts" or "at default Firefox's
  watts"; "pixel-identical"; "the ~100 pictures a second cost the rest";
  any comparison of absolute watts across M48 and M48b.
