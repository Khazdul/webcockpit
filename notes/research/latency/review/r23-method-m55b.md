# Method review r23: stage 100 M55b (the final series of the Statistics slide steps), 2026-12-08

Reviewer: independent, read-only. Read: stage 100 (Goal, Method, plan, M55,
M55b on `main` ccd765a1), r20 (esp. F7), r21, r9's verdict rule, stage 97's
decision rules, ADR 0200 on `feat/100-stats-step`, the M55b tools on
`bench/100-main` (`series-100-m55b.sh`, `run-m55b.sh`, `reduce-m55b.mjs`, the
`WC_KILL_PROBE` diff of `commit-bench.mjs`), `notes-m55b.txt`, `m55b.log`,
the four blocks' `.txt` and JSON dumps, `m55b-reduced.txt`, the build logs and
`.commit` files. The text medians were recomputed by my own node script (session
scratchpad, `nice`, one process) from the definitions (first output-DOM mark per
send, then S3 / rule W), not by importing the reducer. No browser, server, build or
test was started.

## Verdict: **PASS with notes**

The figures are right to 0.1 ms. The builds are what they claim. The series is
ABBA by build at the planned Chromium count. The result passes every decision
rule for building the fix in Blink. In Gecko the claim of "no change" rests, as
r20 F7 required, on the code path plus the verify, and both hold. The two-a-side
Gecko count is acceptable on those terms, but it cannot carry a "level within
1 ms" claim of its own (F5). The one failed check (Firefox main, probe kill not
counted) does not matter (F4). Before the merge, two kinds of text must change:
the ADR and the comments still have r21's open wordings, and the report/ADR
wording must stay inside F7.

## F1. The figures: right

My recomputation per run (n = 79 everywhere: 80 sends minus the first; 0 INVALID):

| client, state | main runs | feat runs | mean main → feat | slow tenth mean |
|---|---|---|---|---|
| Chromium stats (S3) | 28.5, 30.0, 28.5, 29.9 | 14.3, 15.1, 15.9, 15.4 | 29.23 → 15.18 (−14.05) | 47.4 → 34.8 |
| Chromium still (S3) | 14.1, 13.9 | 14.6, 14.1 | 14.00 → 14.34 (+0.34) | 22.0 → 21.2 |
| default Firefox stats (W) | 34.1, 33.0 | 33.0, 34.0 | 33.58 → 33.50 (−0.08) | 41.1 → 41.3 |
| Firefox `frame_rate` 0 stats (W) | 8.0, 9.3 | 8.9, 9.3 | 8.67 → 9.08 (+0.41) | 16.2 → 15.3 |

The summary as given is correct: Chromium stats is −14.1 and different. The
sides do not overlap: main min 28.5 against feat max 15.9, a gap of 12.6 against
spreads of 1.5 and 1.6. The slow tenth is −12.6. Chromium still is +0.3, level
(|Δ| < 1). Default Firefox is −0.1, level. `frame_rate` 0 is +0.4, level.
Watts at rest differ by +0.11 / −0.19 / +0.13 / −0.10 W, the sends phase by
−0.10 / +0.14 / −0.04 / −0.31 W, and client CPU by at most 1.2 %. All of that is
level. The stage file's M55b table matches.

Against M55 it reproduces. The Chromium difference is −14.1 against −13.9. Both
sides sit about 0.85 ms higher than M55's none / step (29.2 against 28.3,
15.2 against 14.4). That is a different base build (b9fbee79 against 881ebbb8)
and a different hour, a shift common to both sides. The feat slow tenth (34.8)
is near M55's `off` arm (33.4, 34.1), not its `step` arm (30.1). The remaining
tail is the pane's own update, not the slides. So do not write that feat equals
the still page in the tail: p90 is 30.8 against 18.3.

## F2. The builds: what they claim

- `dist-m100.commit` = `bench/100-main 2e94c0f6`, `dist-f100.commit` =
  `bench/100-feat 2a8802a7`. Both were built at 10:55:36/37 with clean worktrees
  (clean now too). Vite transformed 716 modules for main and 717 for feat, and
  the one extra is `core/engine.ts`.
- `git diff 881ebbb8 bench/100-main -- src` is empty, and the three tool
  commits touch only `notes/research/latency/`. The tool commits on the two
  branches have identical `git patch-id`s (ef7956cd, 62050e86, 14cf6849).
- The fix commits on `bench/100-feat` (f007cd94, 56fdc0e0) have the patch-ids
  of `feat/100-stats-step`'s b59da1e6 / 08456273 and of r21's 5780f65d /
  159a7d39 (c52da7f5, 3d0beb1b). `git diff feat/100-stats-step bench/100-feat --
  src` is empty. So the branch to merge has, today, exactly the measured src.
- `git diff bench/100-main bench/100-feat -- src` touches `stats-pane.ts`
  (`slide()`, the two call sites, a comment), the new `core/engine.ts`
  (`isBlink`) and `core/quiet-page.ts` (`take`, `quietStep`, `current`,
  comments). That is the fix and nothing else.
- In the bundles: no `__wcTrial100` and no `st-slide` in either build. The iOS
  markers of `isBlink` (`EdgiOS`, `OPiOS`) are in one more file in feat.
- Small inaccuracy in the stage file: `feat/100-stats-step` sits on 2bd429c5,
  not 881ebbb8. The difference is `run-m57.sh` only, with no src, so it is
  harmless. The stage file is also wrong to say the fix is "after review r21":
  the measured patch is the one r21 reviewed, and r21's should-fix comment
  changes (F1–F3) are not in it (F6).

## F3. The verify lines: as F7.3 asked

- **adopts.** 167 in all four Chromium feat stats runs, and 0 in every other run
  (main everywhere, Gecko feat ×4, still ×4). 167 = 2 × 84 kills − 1: 3 warm-up
  + 80 + the probe, and the first kill has no row slide. That is M55's 165 plus
  the probe's two. The steps count is 394–399.
- **The probe** (`getAnimations()` 570 ms after one kill more). Chromium feat
  shows `paused 2 [p50,p50]` in 4 of 4 runs, paused on the 50 ms grid. Chromium
  main shows `running 2` at r50–r67 in 4 of 4. Gecko feat shows `running 2` in
  4 of 4 (default r49, `frame_rate` 0 r62). Gecko main shows `running 2` in 3 of
  4 (r48, r62, r63). So paused slides appear only in Chromium feat, as required.
- **The rest.** `t100` is null and `trialLS` is null in all 20 runs, and
  `overOut:false` in all 16 stats runs. Every stats run has kills 84 in the
  header, 35 rows in Chromium and 36 in Firefox, and the same pane box per
  client. The quiet clock is `timer` with tests 0.
- **Conditions.** `m55b.log` shows `balanced`, `locked=no` and Hyprland at
  0.1–0.3 % before and after every block. Power was `Charging` for the first run
  only (`firefox0` main-r1, at 11:19) and `Full` after that. Both mean mains, and
  that run's 13.51 W sits inside the range of its pair (13.30–13.97). The
  prediction `notes-m55b.txt` (10:47:45) predates the tools commit (10:51),
  the builds (10:55) and `GO-M55b` (11:19:36). The only s100 activity during
  11:19–12:19 was writing `notes-m56.txt` and `run-m57.sh`: light, within the
  method.

## F4. The two check lines in `m55b-main-r1` default Firefox: they do not matter

The pane showed 83 kills at the end verify, against 84 sent, and the probe saw
no slides. All 83 measured kills were counted: the count was 3 at the start and
83 = 3 + 80 at the end. Only the probe kill had not yet been folded. Its death
line was handled normally (message → DOM in 6 ms, as in the other Firefox runs).
In the other three Gecko-main probes the slides were 48–63 ms in, so the fold
landed about 520 ms after the line. With a 570 ms probe the margin is only about
50 ms, and a Firefox timer after 60 s at rest can miss it. This touches no
measured figure. It also costs the proof nothing: main has no stepping path, so
"running" on main is true by construction, and the other three Gecko-main runs
show it. The probe that carries the Gecko claim is the feat probe, and it was
4 of 4. For later series, use `WC_KILL_PROBE` 650 or poll until the count
matches. Report it as "one probe missed, outside the measured phase". It is not
a failed run.

## F5. The decision rules, ABBA, run counts and the Gecko claim

- **The rules for building (stage 97): passed.**
  - Faster text first: Chromium −14.1, different by r9 with a 12.6 ms gap.
  - No browser 1 ms or more worse: the worst is +0.4 (`frame_rate` 0) and +0.3
    (Chromium still).
  - Chromium's slow tenth not worse by more than 2 ms: it is −12.6.
  - Watts: at most +0.14 W and −1.2 % CPU, far inside +3 W and one core.
  - Invisible within the owner's approval: 20 Hz steps for the slides.
  - Two builds that differ only by the change: F2.
  - The independent method reviewer: this review.
- **ABBA and counts.** The blocks ran main, feat, feat, main, each about
  14.5 min with no gap, and runs were shuffled within each block. Chromium stats
  had 4 a side as the plan says. With a 12.6 ms gap that is ample. Still had 2 a
  side, as r20 F7.2 asked.
- **Gecko at 2 a side against the plan's 6 (default) and 4 (`frame_rate` 0).**
  This is acceptable, under r20 F7.4's conditions, and all four are met:
  1. The src diff is the fix (F2).
  2. adopts is 0 and the probe's slides are running in all 4 Gecko feat runs
     (F3).
  3. The reading was pre-registered: |B − A| < 1, and a move of 1 ms or more
     means a rerun.
  4. No move reached 1 ms, so no rerun was due.

  The limit is the power of the series. Gecko's run spreads are 0.4–1.2 ms, so
  2 a side resolves about 1.2 ms. By themselves the medians cannot exclude a
  1 ms cost, and r8 asks for six a side for a 1 ms verdict. The medians are
  consistent with "no change". They do not prove it.
- **"Identical code path" in Gecko is proven in substance. Word it precisely.**
  - By reading the code (r21, and the diff above): with `isBlink()` false,
    `slide()` is `e.animate(frames, SLIDE)`, with the same keyframes and options
    and the result discarded, as on main.
  - The real user agent in the dumps (`Gecko/20100101 Firefox/161.0`, no
    `userAgentData`) gives false. Chromium's gives true, and the 167 adopts are
    the runtime proof of that.
  - At runtime: adopts is 0, and the probe's `currentTime` is the same on both
    builds (r49 against r48–49, r62 against r62–63), so the slides start at the
    same moment after the kill.

  It is not byte-identical execution. Feat imports `engine.ts`, calls
  `isBlink()` once per page and keeps the module variable `current`. None of
  these has a side effect on the page. Write "the same slide path as main (the
  browser's own animation; the quiet page took none)", not "identical code".

## F6. What must change before the merge (text only, no measurement)

1. **ADR 0200.**
   - Status: change it to Accepted on M55b and r23. Replace "the final series
     M55b … decides acceptance" with the result.
   - Fix r21 F1: 26–48 becomes 28–41 (p10–p90 23–51).
   - Fix r21 F5: Consequences should say 28 → 14.4 (M55) or, better, the M55b
     figure 29.2 → 15.2.
   - Change "Gecko and WebKit: no change (the same code path as before)" to
     F5's wording.
   - Add the M55b table.
2. **The comments.** r21 F2 and F3 are still open: `stats-pane.ts` says "the
   text 2.5 ms later stepped", and `quiet-page.ts` says "which the rules
   forbid". These are comment-only changes. After they are made, confirm that
   `git diff bench/100-feat feat/100-stats-step -- src` touches comment lines
   only, and say so in the stage file. The measured build then differs from the
   merged one by comments alone.
3. **The stage file.**
   - Fix the base: `feat/100-stats-step` is on 2bd429c5 = 881ebbb8 + `run-m57.sh`.
   - Drop "after code review r21" or qualify it (r21's notes come after the
     series).
   - "Prediction held in every cell" is right.
   - Change "(the code path there is identical to main: r21)" to F5's wording.

## F7. Wording allowed

Allowed:
- In Chromium, about 14 ms sooner (29 → 15), for a reply that arrives while a
  kill's slide-ins run, with Statistics shown.
- Watts level.
- Gecko unchanged by construction and level as measured.

Not allowed:
- "The Statistics pane costs 14 ms."
- Any average over play.
- Feat equals the still page in the tail.
- "Firefox measured equal to within 1 ms" (F5).
- Any M55 Gecko arm figure quoted as the pane's cost (r20 F3/F8 still stand).

**Report (one sentence):**

> In Chromium a reply that arrives while a kill's Statistics slide-ins run
> (a 200 ms window half a second after the death line, with the pane shown) was
> shown about 29 ms after it came; with the slides moved in 20 Hz steps it is
> about 15 ms (final series, two builds, four runs a side; the slowest tenth
> 47 → 35 ms, watts level), while Firefox keeps the browser's own animation and
> measured level (33.6 → 33.5 ms by default, 8.7 → 9.1 with `layout.frame_rate`
> 0).

**ADR 0200 (one sentence):**

> Accepted on the final series M55b (two builds that differ only by this change,
> ABBA, method review r23): during the slides Chromium's text went from 29.2 to
> 15.2 ms (−14.1, different by r9; slowest tenth −12.6 ms; watts and CPU level),
> and in Gecko the slides stay on the browser's clock (`adopts()` 0 and the
> probe's slides running in every feat run) with the text level (default −0.1,
> `frame_rate` 0 +0.4 ms, two runs a side, the verdict resting on the code path
> rather than on the medians).
