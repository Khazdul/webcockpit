# r11 — method review of M43 and M43b (stage 98 goal 2: the quiet page under `layout.frame_rate` 0)

Read-only review, 2026-12-07, written while M44 ran (no browsers, builds or
tests started; only small scripts over the dumps). Figures recomputed by
`review/scripts/r11m/recompute.mjs` (own parser and text-by-time reader,
not `reduce-m43.mjs`); it reproduces `m43-reduced.txt` and
`m43b-reduced.txt` to the printed digit. Other scripts: `dist-diff.mjs`
(the builds), `chromium-s3.mjs` (Chromium's text frames), `steps.py` (the
step sizes).

## Verdict: PASS with notes, for building on `main`

The change saves 43 W (pulse) and 41 W (group) under `frame_rate` 0, the
controls are level, and every rule of stage 97 holds under the reading
that the burning page is not a state the text may be measured against
(F4). That reading must be written into the stage file and the report in
the words below, not left implicit. Visibility is not judged by anything
recorded (F5): the owner's eye check on 5173 stays a condition.

## F1. The builds and the valid runs

- `git diff bench/98-main bench/98-feat -- src`: four files, the change
  only (`src/core/frame-rate.ts`, `src/core/quiet-page.ts`, `src/main.ts`,
  `src/weather/balloons/balloons.ts`). The rest of the diff is the ADRs,
  r10 and the tests. Both branches start at a74dc2e6 and carry the same
  four bench commits (identical `git patch-id`: 4e2f…, 15c7…, 06cd…, a1cd…).
- Dists, hashed names and the commit normalised (`dist-diff.mjs`): 1354
  files equal; one file new (`assets/frame-rate-*.js`); differing:
  `index-*.js` (main.ts), `controller-*.js` and `notices-*.js` (the
  balloons now import the shared test; import renames only), `index.html`
  and `privacy.html` (the modulepreload line and the boot sizes), `_headers`
  (the inline script's CSP hash). Nothing else.
- Build per run: `dist-m98` = 2491b3be (built 10:41:49, unchanged after;
  every main run says `bench/98-main 2491b3be`). `dist-f98` = 77fc9c43
  (built 12:00:40, unchanged after). m43-f-r1 and m43-f-r2 say
  `bench/98-feat f8579a3a` (on 43a61f94, before f9dcbbc9's fix: 5 files,
  the test on a page that does not go still): **not valid for the final
  verdict**. f-r3 started 12:01:18, after the rebuild.
- **Final set: m43-m-r1..r4 and m43-f-r3..r6** (f-r5, f-r6: `frame_rate`
  0 pulse and group only). All on mains (m-r1 "Charging", the rest
  "Full"), unlocked, `balanced`. m-r1's burning states read 47–50 W,
  m-r3/r4's 44–46 W: block drift of ~4 W, irrelevant beside a 40 W effect.
- Every pulse run on both builds carries `INVALID: fewer than four stones`:
  the lib's check wants four stones, the M40 pulse state sets
  `WC_STONES=1`; the end verify shows `pulsing: 4, tmRows: 4`. A false
  flag; the reduction should say so (minor).

## F2. `frame_rate` 0 (final set)

| state | main idle W (CPU) | feat idle W (CPU) | text rule W, run medians | pooled median / p90, feat − main [95 % bootstrap] |
|---|---|---|---|---|
| still | 2.32, 2.19, 2.31, 2.23 (2 %) | 2.31, 2.25 (2–3 %) | m 11.8–12.3, f 11.9, 11.8 | 12.1 / 13.9 → 11.9 / 13.3; −0.2 [−0.4, 0.1] |
| pulse | 50.07, 49.47, 44.86, 45.93 (340–342 %) | **4.28, 4.10, 4.39, 4.21** (28–29 %) | m 12.5, 12.1, 13.4, 12.5; f 12.2, 12.2, 12.3, 11.8 | 12.7 / 16.7 → 12.2 / 15.2; **−0.5 [−0.9, −0.1]**, p90 −1.5 |
| group | 47.21, 48.13, 44.21, 44.34 (298–299 %) | **5.22, 5.51, 5.38, 5.09** (35–36 %) | m 6.3, 6.4, 6.3, 6.5; f 11.8, 10.7, 12.2, 11.4 | 6.4 / 9.0 → 11.4 / 15.6; **+5.0 [4.7, 5.5]**, p90 +6.6 |

- Pulse 44.9–50.1 → 4.1–4.4 W (−43.3 W mean), +1.9 W over the still
  page. Group 44.2–48.1 → 5.1–5.5 W (−40.7 W), +3.1 W over still.
- Quiet clock `timer` in all 10 final-feat `frame_rate` 0 runs (still 2,
  pulse 4, group 4); pulse `paused:8`, fills `paused:2`; grid steps 20.0/s
  (pulse), 19.5–19.6/s + 3.0 extra passes/s (group: the 3 updates a
  second); tests constant over the run (t1 or t2). m43-f-r1's group run
  (old build) read `frames` and burned 48.8 W: the fixed bug. The fixed
  path (look again while bars slide) was **not exercised** under
  `frame_rate` 0 in M43b (all four group runs answered at their first
  test); it is covered by the unit and e2e tests only.
- The group's 6.4 ms on main is real, not a pick at the rule's floor: the
  pick comes 1.1–1.8 ms after mark + 3.6, and with the floor at 2.0 ms it
  reads the same (6.2–6.4; feat 10.6–11.8). It is the page painting back
  to back (2200–2340 pictures/s, 3 cores; the write 0.8–1.6 ms after the
  send against 3.2–4.1 on feat), M35 / r7 F6. Feat's group text is the
  still page's (11.4 against 11.9–12.1 still, same runs' builds).

## F3. Controls (final set)

- Default Firefox, rule W pooled, feat − main: still −0.1 [−0.5, 0.2],
  pulse +0.4 [−1.5, 1.8], group −0.4 [−2.0, 1.2]; idle W −0.1 to +0.05;
  CPU equal. Level within the run spread. With two feat runs a side the
  1 ms rule is not resolvable statistically for default Firefox (r8 F2
  asked six); it holds on the code path (in 'vsync' the change only adds
  the listeners and a test). With the old-build runs added (same Firefox
  path apart from the retest): pulse 29.5 against 29.6, group 29.6 against
  29.1 (run medians of runs), still level.
- Chromium, S3: still +0.2 [−0.1, 0.8], slow tenth +0.3 [−1.5, 2.0]; pulse
  slow tenth +0.5 [−0.3, 1.2]; group −13 (better). Idle W within 0.2.
- **Chromium's pulse and group S3 (42–62 ms) is a real reading, and S3 is
  the right rule there.** Under a running animation the commits after the
  text's DOM change damage only the animation's box (the timers pane,
  `s:1230,700,351,75`); the text's commit (`s:0,87,1709,936`) comes after
  a fixed number of them, constant in a run (`chromium-s3.mjs`): pulse 2
  frames in 7 of 8 runs on both builds (60 ms), 1 frame in m-r2 (42 ms);
  group 1–2 frames, 2–3 in m-r2 (61), 0 in f-r3 (28). The .out's "send →
  frame shown" (40–43 ms) is the reading artefact: it takes the first
  commit after the DOM change, which is the animation's. The per-run mode
  is a pipeline phase set at the page's start, so the pooled pulse median
  (+3.2 [1.6, 4.8]) is m-r2's mode, not the change: run medians 60.2, 42.3,
  61.8, 60.4 against 60.5, 61.8 (old build 60.5, 60.1). Not a change
  effect; Chromium's text held 2 frames by any running animation is a
  structural finding for the report (r7 F4 again).
- 'vsync' browsers see nothing: quiet clock `frames` in every default
  Firefox and Chromium run, steps 0.0 + 0.0/s, pulse `running:8`, fills
  `running:2`, tests t2 → t2 (still) and t2 → t3 (pulse, group: one more
  look while animations run).

## F4. The decision rules

- Playing state over +3 W or one core against main: feat is lower in
  every state (−43 W, −41 W, CPU −312 / −263 points). Pass.
- A browser median worse by ≥ 1 ms: none in the controls (F3); `frame_rate`
  0 pulse −0.5, still −0.2. The `frame_rate` 0 group: +5.0 ms against
  main's group state — by the letter a breach.
- Chromium's slow tenth worse by > 2 ms: none (+0.3, +0.5, −13). Pass.
- "A change that only saves watts must not cost the text anything
  measurable": the group's +5.0 ms is measurable. **Reading: it does not
  count.** Main's 6.4 ms exists only because the page paints 2300 times a
  second at 44–48 W and 3 cores. By the owner's first rule a speed gain
  bought at +42 W and +2.6 cores over the still page is not allowed; a
  state the rules forbid as a fix cannot be the reference the third rule
  protects. The reference is the best allowed state, the still page (r8
  F6, ADR 0196's precedent for the balloons), and against it the stepped
  group is level (11.4 against 11.9–12.1). This is the session's reading,
  not the owner's ruling (r8 F6 asked the owner to confirm it, and the
  stage file does not record that he did); it must be stated, and the
  owner may reject it by rolling back.

Wording for the stage file:

> Under instant paint the stepped pulse and group fills cost 4.1–4.4 W and
> 5.1–5.5 W against 44.9–50.1 W and 44.2–48.1 W on main (CPU 28 % and 36 %
> against 340 % and 299 %). The text: still and pulse level or better
> (pulse 12.7 → 12.2 ms, slow tenth 16.7 → 15.2); in a group fight 6.4 →
> 11.4 ms, the still page's level (11.9–12.1). Main's 6.4 ms is the page
> painting 2300 times a second at 3 cores, which the rules would not allow
> as a way to make text faster; we read the still page as the baseline,
> so the fix is level. By the letter of the 1 ms rule it is a 5 ms loss in
> that one state: the owner may disagree. Default Firefox and Chromium
> unchanged (within their run spread; nothing stepped there).

Wording for the report's power section:

> With instant paint, a pulsing spell timer or group-mates' bars sliding
> in a fight used to keep Firefox painting as fast as it could: 45–50 W
> and over three cores. They now move in 20 steps a second: about 4–5 W.
> The text stays at the quiet page's speed (about 12 ms); during a fight
> it had been 6 ms, but only because the processor was burning. Default
> Firefox and Chromium are unchanged.

## F5. Invisibility

Nothing recorded can judge it: M43 has no pictures of the page, and the
quiet page's counters give rates (20.0 steps/s), not the evenness of each
step (a doubled or skipped quantum, r8 F5's prototype fault, would not
show in a count). Recomputed (`steps.py`, any phase of the 50 ms grid):
the pulse's fill and ring step up to **0.086** of opacity at 20 Hz (0.057
at 30 Hz), confirming r8 F5. The group fill uses `transition: transform
0.4s` (`ease`, front-loaded): its largest 50 ms step is **28 % of the
change** (2.2× the even 1/8), so a large hit moves the bar's end by over a
quarter of the change in one step. Not judged here: the owner checks both
by eye on 5173 (a big hit and a pulse's mid-fade are where to look);
30 Hz is the fallback for either.

## Must fix

1. The stage file and ADR 0197 (to Accepted) state the baseline reading of
   F4 and the 5 ms in plain words (wording above), and cite M43b only
   (m43-f-r1/r2 were the earlier build).
2. The test guide asks the owner's eye check of the pulse mid-fade and of a
   large group hit (F5); "invisible" is not claimed until then.

## Notes (not blocking)

- The recovery path of f9dcbbc9 (look again on a page that never goes
  still) was not exercised in a series run; only tests cover it.
- Default Firefox's 1 ms verdict rests on the code path, not on two runs.
- Chromium's held text under any running animation (1–3 frames, 42–62 ms
  against 14 still) belongs in the report as a Chromium fact, both builds.
- The reduction's pulse INVALID flag is false (`WC_STONES=1`).
