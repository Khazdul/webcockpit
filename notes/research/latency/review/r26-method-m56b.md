# Review r26: method of series M56b (stage 100 goal 2, the resting vignette at 3 Hz in Gecko), 2026-12-08

Reviewer: independent, read-only. I read the M56 and M56b sections of stage 100
(`main` beb5c4bb), r9's verdict rule, stage 97's decision rules, r24 (the method
of M56, whose F4 plan M56b should carry out) and r25 (the code). I also read ADR
0201 on `feat/100-rest-vignette` 54613981 and the M56b tools on `bench/100-vmain`
(`run-m56b.sh`, `series-100-m56b.sh`, `reduce-m56b.mjs`, and `src/weather/worker/bench95.ts`
with its BENCH100 counters). The data I read: `s100/notes-m56b.txt`, `m56b.log`,
the four block logs, `.txt` files and verify lines, `m56b-reduced.txt`, the smoke
files, and the `.commit` and build logs.

M57 was measuring while I worked (`MEASURING`, pid 1204013). So I did not
recompute the medians from the JSON dumps: no node process ran. Every summary
cell was checked by hand from the reducer's per-run lines. No browser, server,
build or test was started.

## Verdict: **PASS with notes**

The builds are what they claim. B's `src` diff is the branch tip, including r25's
`S.stun < 0.001`. The series is ABBA by build, at r24 F4's counts and
conditions. Every verify matches its build: on feat at rest the body runs at
3.0 Hz with its clock at 1.00 per wall second, so the tempo fix is proven.
Sleep and Chromium run at 12 Hz on both builds, and Gecko stays on the page path
throughout.

Every cell passes the decision rules:

- **Default Firefox rest.** Faster, and different by r9 with no overlap between
  the sides.
- **`frame_rate` 0 rest.** +0.8, under the 1 ms rule. It sits on the still page's
  floor, which was measured in the same series.
- **Chromium.** Its slow tenth is +1.6 on an identical path, within the 2 ms rule.
- **Stand and sleep.** Level.

Nothing stops the merge. The notes are about wording (F6, F7) and one
uncontrolled condition, other agents' work during block main-r1 (F4). That
condition pushes main's medians down if it pushes them at all, so it makes
neither verdict easier to pass.

## F1 (note) — The builds: B is exactly the fix at the branch tip, with r25's stun guard

- **The `src` diff equals the branch's change.** `git diff bench/100-vmain bench/100-vfeat -- src` touches body.ts,
  engine.ts and env.ts (+54 −6). Its `git patch-id --stable` is `80c121fe…`. That
  is the same id as `git diff 81a2dcda 54613981 -- src`, which is feat/100-rest-vignette's tip
  against its base. Against 574adc84, the tip before r25, the id differs (`825c5ec7…`).
- **The stun guard was measured.** The text diff against the tip differs only
  in engine.ts's blob ids and hunk offsets: the BENCH95/100 lines shift the
  context. The measured build does include `S.stun < 0.001`: it is
  `bench/100-vfeat:src/weather/worker/body.ts:497`, from 0be195d8, the cherry-pick of 54613981.
- **The rest of the history is the same on both.** Base: both bench branches
  branch from da61670a, and 81a2dcda..da61670a and da61670a..main touch no
  `src`. The bench commits on top are the same nine BENCH95/BENCH100/tool commits on
  both. Outside `src`, A against B differs only in ADR 0201, the
  vignette-steps note and the unit tests, none of which is built.
- **The builds.** Both were built 14:49:16/17 from clean worktrees, with 718
  modules each. The `.commit` files name `bench/100-vmain 954bcfae` and
  `bench/100-vfeat c22f7c84`, and `run-m56b.sh` refuses to start otherwise.
- **The guard's effect on the series.** It cannot have changed anything
  measured: no state in the series has a stun, so `S.stun` is 0
  throughout.

## F2 (note) — Order, counts and conditions: as planned

- **ABBA by build.** The blocks ran main-r1 14:52:55, feat-r1 15:11:30, feat-r2
  15:30:07 and main-r2 15:48:42, one build a block. The order within each block
  was shuffled by `shuf`, and the four orders differ.
- **Counts per side.** These are r24 F4's plan exactly:
  - default Firefox: rest 6, stand 2, sleep 2;
  - `frame_rate` 0: rest 4, stand 2;
  - Chromium: rest 2.
- **Per run.** 80 sends gave n = 79 everywhere, and no INVALID lines.
- **Conditions.** At the start, at the end and at every block edge, the log
  shows `bat=Full`, `locked=no`, `profile=balanced`, and Hyprland at 0.00–0.20 % of a
  core (limit 3 %). The port was 5515, not 5173.
- **The check's limit.** The lock, battery and Hyprland checks run at block
  edges only (see F4).

## F3 (note) — "weather path null→page, want page" at stand: harmless, a check that expects too much

- **What the check reads.** In all eight stand runs (both builds, both Firefox
  modes), the warm-up verify carries the page's initial object:
  `wx: {frames: 0, x95: {sky: null, byRate: {}, path: null}}`.
- **Why it is null.** `path` is written only when the worker posts
  `bench95stats`, and it posts only from a loop frame (`frame95`). Standing,
  indoors and by day, the weather loop had drawn no frame by the verify, about
  15.5 s in. By the end it had drawn 4, the last posted at 60.5 s, all on the
  page path.
- **What it means.** Nothing animates at stand, so there is no path to know
  yet. The end path is `page` as wanted. The rest and sleep runs all pass the
  same check (page→page, 100 %).
- **A side effect.** With no warm-up counters, the stand rows' `dt` is NaN.
  Their `byRate` shares are therefore cumulative over 4 frames, which explains
  feat-r1 Firefox stand's odd "3:50 % 12:25 % 30:25 %": 2 of 4 frames.
  This is not a defect of the build or the run.
- **Suggestion for the reducer's next use.** Accept `null` at the warm-up when
  the end path is right and the worker has 0 frames. The stage file's
  explanation should also say "the worker had drawn no frame yet" rather than
  "the body posts nothing": the counters are the whole worker's, not the
  body's.

## F4 (note) — Other work on the machine during block main-r1; any effect works against the claims

- **What ran during the block.** Hyprland's idle check is the only check, and
  it runs at block edges. Inside block main-r1:
  - a worktree `.claude/worktrees/feat-100-report` was checked out at 14:53:24, about 6400 files
    written, during run 1/9 (default Firefox rest.main r1, 14:52:55–14:54:55);
  - files there were edited 14:58–15:03, including
    `tests/unit/about-leaf.test.tsx` at 15:03:04, so a unit test may have run;
  - the commits f8fa2ce2 (15:03:58) and 20b36850 (15:04:39) were made;
  - runs 6–7 were Chromium rest.main (15:03) and `frame_rate` 0 rest.main r1 (15:05).
- **Those runs are main's lowest.** Default Firefox rest.main r1 is 17.0, against 17.2–19.0 for
  the others. `frame_rate` 0 rest.main r1 is 10.3, against 11.1–11.8, and it
  sets main's spread there (1.6). Its 7.65 W is main's lowest, which argues
  against much extra load in that run, so this is not proven.
- **Why it cannot flatter the fix.**
  - If other load lowered main, it shortened default Firefox's gain. Without r1,
    main is 18.5 and the gain is −4.2, still different.
  - It also widened `frame_rate` 0's cost. Without 10.3, main is 11.3 and the
    cost is +0.6.
  - So neither verdict depends on those runs, and neither is helped by them.
- **For the next series.** CLAUDE.md asks for e2e "alone on the machine". The
  main session should hold other agents to `MEASURING`, as it does for M57.

## F5 (note) — Verdicts per cell by r9 and the stage 97 rules: right

The figures were checked from the per-run lines and are right to rounding.

| cell | main runs | feat runs | Δ (r9) | verdict | rule |
|---|---|---|---|---|---|
| default FF rest (6) | 17.0, 17.2, 18.8, 18.5, 18.9, 19.0 → 18.2 | 14.0, 15.1, 14.4, 14.3, 14.2, 13.4 → 14.2 | −4.0 > spreads 2.1 / 1.7; gap main min 17.0 – feat max 15.1 = 1.9 | **different** | faster, at −3.8 W (rule allows +3 W) |
| FF0 rest (4) | 11.1, 10.3, 11.1, 11.8 → 11.1 | 11.8, 11.9, 12.2, 11.8 → 11.9 | +0.85 (< 1) | level | < 1 ms worse: passes |
| Chromium rest (2) | 15.7, 15.6 | 15.7, 15.4 | −0.1 | level | slow tenth 20.7 → 22.3, +1.6 ≤ 2: passes |
| FF stand / sleep, FF0 stand (2) | — | — | 0.0 / +0.5 / −0.2 | level | — |

- **Default Firefox rest.** This is the first resolved figure for the gain. M56
  cleared the rule by 0.5 ms, while M56b's sides are 1.9 ms apart with no
  overlap. The tails do not get worse: p90 is −1.1 and the slow tenth −1.7.
  Watts are −3.78 and CPU −28 points.
- **`frame_rate` 0 rest, +0.8.** It is within the rule, but only as a point
  figure.
  - Exact from the rounded run medians it is +0.85: 0.15 ms of margin on 4
    runs a side. Three of four feat runs lie above every main run, and the
    sides touch only at 11.8. The stage file's "its run medians overlap" is
    therefore true only at one point.
  - The busy-machine reading is fair, and M56b now proves it inside the
    series, as r24 F3 asked. Feat's rest (11.9) equals the still floor
    measured beside it: `frame_rate` 0 stand is 11.9 on main and 11.8 on feat.
    Main's rest (11.1) sits *below* that floor, its CPU kept at 36 % by the
    12 Hz paint.
  - So the change does not add work to the reply. It removes the 12 Hz paint
    that had sped the reply up. The p90 (−0.2) and slow tenth (+0.3) are level,
    and the saving is −3.8 W.
  - Write it as "level, at the still page's floor (+0.8)", not as "no change".
- **Chromium.** The verify shows the gate not taken: on feat the body runs at
  12.0 Hz, asks for 12, and stays on the placeholders with 0 % page. So
  Chromium's code path is identical, and its p90 +1.0 and slow tenth +1.6 are
  noise from two runs a side, by construction. They are within the rule anyway.
- **Stand and sleep.**
  - Sleep is level. Its body runs at 12.2 Hz with clock 1.00 on both builds,
    so the sleep exclusion holds.
  - feat-r2's sleep watts, 8.61 against 7.87–8.14 for the others, are one
    high run on identical code.
  - Stand has no body frames on either build.

## F6 (should-fix, wording) — Prediction against result: held, but not "in every cell"

- **Provenance.** `notes-m56b.txt` was last modified at 14:52:30, 25 s before
  the first block (14:52:55). Its header says "~15:00", which should read
  14:52.
- **The smoke came first, and did not lead the prediction.** The smoke runs
  (14:49–14:51, n = 9 sends) came before it. The smoke's text pointed the other
  way, with feat +6.3, so it cannot have led the −3 to −4 prediction. Its watts
  (−3.51) match the prediction's −3.5 to −4, but r24's 3.8 W gives the same
  figure.
- **Where it held.** The Δ (−3 to −4, edge), "different", W, CPU, stand, sleep,
  `frame_rate` 0 (+0.5 to +1), Chromium and the clock 1.00 all held.
- **Where it missed.**
  - Feat's default Firefox rest is 14.2, just below the predicted 14.5–17.
  - "p90 and slow tenth level" came out as −1.1 / −1.7, slightly better.
  - The stage file's "Held in every cell" should name these two small misses.
  Both go in the fix's favour, so they change no verdict.

## F7 (should-fix before Accepted, text only) — ADR 0201 and the report

- **Status and figures.** ADR 0201's status (line 3–6) and its "M56: −4.1"
  figures (lines 46, 141) predate M56b. At acceptance, give the M56b result:
  −4.0, 18.2 → 14.2 over six runs a side, no overlap; p90 −1.1, slow tenth
  −1.7; −3.8 W.
- **`frame_rate` 0.** Give it as "+0.8, level, the still page's floor", and
  Chromium as "level on an identical path".
- **Branch name.** Line 151 names `bench/100-main`; the series used
  `bench/100-vmain`.
- **"Invisible".** It must keep r24 F6's qualifier everywhere, "per step, at the
  same tempo". The stage file's M56b paragraph does. The M56 paragraph above it
  still says "so the slower rate is invisible" bare. That paragraph is history,
  but the report must not quote it.
- **The report's wording.** r24 F6's paragraph can now be filled in: "about
  4 ms sooner (M56b, six runs a side), the slowest replies unchanged or slightly
  sooner, 3.8 W less at rest".

## F8 — Anything that should stop the merge: no

Every rule holds:

- the build is exactly the reviewed code (F1);
- the arms and the tempo are proven by the verify (F3, F5);
- the order and conditions are as planned (F2), and the one uncontrolled
  condition cannot flatter the result (F4);
- every decision rule passes (F5).

What remains before ADR 0201 moves to Accepted and the branch merges is the
text in F6 and F7.
