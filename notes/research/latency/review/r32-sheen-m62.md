# r32: code and method review, stage 101 (the wordmark sheen stepped, M62)

**r32: review of stage 101 `feat/101-start-still` (ADR 0204 draft) and series M62**

**Verdict: PASS with notes.** The code is correct and contained, and the two builds differ only by the change. The M62 headline (−2.80 W, DIFFERENT) is real under r9, but it measures only the tail of the first pass. The ADR has to say that, and has to mark the long-stay figure as an estimate. Nothing blocks the merge. Three should-fixes go in the ADR and stage file before it is accepted.

**Code**

- **F1 (note): the handover is correct in every browser.** `pass()` calls `quietStep(anim)` in the same task as `animate()`, so `take()` pauses the pass at `currentTime` 0 and starts the grid from rest.
  - Each step moves it by 50 ms, and `step()` calls `finish()` once `to >= endTime`. That resolves `finished`, which plans `sheenGap()` as before.
  - The 4 s first pass, the 20–45 s gaps (25–50 s start to start), the keyframes, the easing and reduced motion (no pass, existing unit test) are unchanged.
  - Leaving or covered: `run=false` leads to `stopSheen` and `cancel()`. The rejection is caught, and `live()` drops the pass at the next step, so nothing is left tracked and no timer re-plans.
  - Hidden mid-pass: the quiet page's `onVis` runs first (it is started in `main.ts:146`, before the start surface) and finishes the pass. The `finished` callback may plan a timer while `live` is still true, but the effect cleanup that follows `docHidden` clears it. Harmless.
  - `destroy()` plays a paused pass on the browser's clock. No path leaves a pass paused for good: `take` and the hide both finish finite ones.
- **F2 (note): the `paused` branch in `sweepSheen` is right and needed.** It only widens a branch `pass()` never reaches while a pass lives (`pass` runs from a timer planned after `finished`, or after a cleanup that cancelled). No double start.
- **F3 (note): no text path.** The sheen runs only in `StartWordmark` (start surface). `run` is false when the page is hidden, covered, leaving or `scenery === 'large'`. `LookWordmark` (About) is the only other `Wordmark` and has `sheen` off, and `paintWordmark` (first paint) does not animate. ADR 0200's Gecko exception for text therefore does not apply. Stage 97's "must not cost the text anything measurable" holds trivially.
- **F4 (note): the look.** The band is 30 % of the layer wide, at most 0.06 alpha, with a soft gradient. It travels 168 % of the layer width in about 100 steps.
  - The average step is 1.7 % of the layer width. At the ease's peak (slope 1.67) a step is about 2.8 %, roughly 20 px if the mark is about 700 px wide. That is the largest jump of anything stepped so far.
  - The ADR's "a few per cent of its own width" understates it: steps are 5.6 % of the band's width on average and about 9 % at peak. Say so.
  - Faint enough that I judge it within the owner's 20 Hz approval (bars and slide-ins are translations too). Put it in the test guide: "watch one sheen pass in Firefox".
- **F5 (note): a stale comment.** `wordmark-svg.ts:296` `sheen()` still says "(compositor only)". Also, the new line in the `quiet-page.ts` header runs past the file's line width.
- **F6 (note): the tests are adequate.**
  - Unit: a pass is handed over once per pass, and a paused pass is not restarted (the latter fails on `main`).
  - e2e, both projects: `paused/1`, 12–22 moves a second, rest afterwards, and the pass gone on Enter.
  - Not covered: a pass finished by a real step then planning the next pass (jsdom has no Web Animations, and the gap is too long for e2e), and hiding the page mid-pass. Low risk; optional.
  - WebKit has never been checked; `take()` needs a resolved `currentTime` (same caveat as ADR 0200).

**Method**

- **F7 (note): builds and contamination are OK.**
  - `git diff 6af553fc 1fc69254 -- src` has the same patch-id as 6ded8352 (d9532123). `6af553fc..7366798d` touches no src.
  - The `.commit` files and the embedded build-info (`6af553fc` / `1fc69254`) match.
  - Neither dist contains trial/101-clouds' hooks (`__wcTap`, `__wcDeck`, `__wcForcePath`).
  - The prediction (23:04:54) is before the first run (23:05:58) and the B build (23:05:04).
  - Every run launched a fresh browser (Marionette fresh profile, `pkill` by profile on close). The guard and Hyprland's idle were OK before every run and block; mains, `balanced`, unlocked; the per-run error logs are empty.
  - Sequencing ABBA holds for sys0 (A-r1 B-r1 B-r2 A-r2). The sys and Chromium cells are AB only, one run each.
- **F8 (should-fix): the stray probe Firefox cannot be ruled out from the record.** The guard only sees processes above 20 % of a core, and an idle leftover Firefox stays under that. There is no `pgrep firefox|chromium` line in m62.log. The evidence is indirect but strong: B frozen at 2.83/2.85 W, the A pair at 5.62/5.66 W, and Chromium frozen at 2.28–2.33 W. State this in the trial log, and log a `pgrep -a` line at each block start next time.
- **F9 (should-fix): what M62 measured.** The first pass starts at docTime ≈ 4.22 s. The 5 s settle plus the 1 s verify-before put the window start at ≈ 6.36 s, so the window held ≈ 2.86 s of the pass on both A runs (deterministic, not random).
  - Implied excess: 2.80 W × 40 s ≈ 112 J over 2.86 s, about 39 W above the floor. The probe says 44–59 W.
  - A-r1's after-sample shows a second pass beginning at or just after the window end (`running`, 314 paints/s). "No second one" is right for the window itself.
  - So the −2.80 W is a valid DIFFERENT under r9 (ranges far apart, |Δ| > 1 W, CPU 20 → 7 %), but only for "the 40 s from 6.4 s".
  - "About 5–10 W of the mean over a long stay" is not measured. The estimate is 39–59 W × 5 s per 25–50 s, about 4–12 W. Label it "estimated from the probe", or measure it: two runs a side of ≥ 300 s, or a settle past the first pass.
- **F10 (should-fix): the probe data is not saved.** The "1 300–28 000 paints/s, 47–62 W, 3.6–5.7 W stepped" numbers exist nowhere in `s101/` (no `t+` timeline file). Save the probe output there, or mark the figures as unrecorded in the ADR.
- **F11 (note): the prediction, cell by cell.**
  - (1) sys0 frozen. A 8–25 W: **miss** (5.64). B 2–4 W and CPU under 10 %: hit (2.84, 6.5 %). B−A of −4 W or more: **miss** (−2.80). Verify: hit (A running and 1 341–1 425 paints/s; B paused and 20/s, then 0).
  - (2) sys0 sky 45–60 W, within ±3 W: hit (53.27 / 53.45, +0.19).
  - (3) Default Firefox and Chromium frozen 2–4 W, within ±1 W: hit (+0.25, +0.05).
  - (4) Default Firefox sky 10–18 W and Chromium sky 5–9 W, within ±1.5 W: hit (+0.55, −0.81).
  - The ADR reports the miss honestly, with the right cause (the settle hides the first pass).
- **F12 (note): the n=1 cells.**
  - Default Firefox +0.25 W frozen (CPU 10.9 → 8.1 %) and +0.55 W sky; Chromium +0.05 W and −0.81 W. All are "check" under r9; claim nothing for those browsers beyond "no harm seen".
  - The sky cells say nothing about the sheen. Canvas draw calls a second vary 2–3× between runs of the same build (Chromium A 18 521 vs B 8 008; default Firefox A 8 676 vs B 21 016), and B's default Firefox sky run held a second pass (`paused/paused`).
  - "In every browser" rests on ADR 0198's rule, not on a measured gain outside `frame_rate` 0. Say so in the ADR.
- **F13 (note): records to correct.**
  - The stage file's M61 text ("cleared by any restyle of a sky layer; see M62") needs an M62 section that corrects it and gives the prediction table.
  - The "not fixed" finding (start sky under `frame_rate` 0 at 53 W, `data-sky-clock=raf`, against ADR 0199's 13–19 W) contradicts an accepted ADR. Record it as an open finding in the stage file or `progress.md`. "Each frame waits for its paint" is a hypothesis; label it so.

**What may be claimed:** in Firefox under `frame_rate` 0, a sheen pass on `main` is a paint spin. The stepped pass paints 20 times a second and the still start page goes back to its 2.8 W floor (measured: −2.80 W over the window that held the first pass's last 2.9 s). The long-stay saving of roughly 4–12 W is an estimate, not a measured average. Default Firefox and Chromium: no measurable change (n=1).
