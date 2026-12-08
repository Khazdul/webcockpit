# r29 — method review, stage 101 M60 (the resting and sleeping vignette removed, goal 2)

**Verdict: PASS with notes.** The series is sound and the reduction follows r9. The change passes stage 97's rules for a merge. One run is contaminated by another agent's load (F2), but it favours main, so no verdict depends on it. The prediction holds on every sign and on every "failed" criterion. Its resting cell's size was predicted from the wrong baseline (F4).

Read: CLAUDE.md, stage 101 goal 2, stage 97 "Decision rules", r9, r26, notes-m60.txt, run-m60.sh, series-101-m60.sh, reduce-m60.mjs (bench/101-vmain 057c736d), m60.log, the four block .txt/.log files, m60-reduced.txt, the dist .commit and release.json files, and goal1/ mtimes.

## F1 (ok) — Builds and the A/B difference
- `dist-mv101` = bench/101-vmain 057c736d and `dist-fv101` = bench/101-vfeat c95d2052. Each build's `release.json` carries the same hashes.
- main is an ancestor of vmain, and feat/101-no-vignette (ac14b04a, which includes the r28 fixes) is an ancestor of vfeat. Both bench branches add the same four commits (BENCH95, BENCH100, the M60 tools, the reducer fix).
- `git diff vmain vfeat -- src` and `git diff main feat -- src` have the same patch-id (8bb6de6e). The whole-tree diffs also match (71ca6f25). The builds differ only by the change.
- The smoke ran on the first tool commits, whose src is identical to the final builds (smoke README). Fine.

## F2 (should-note) — `m60-main-r1 r1 chromium sleep` is contaminated; exclude it
- This was the first run of the series (19:26:43). The block-start state line shows **`busy=firefox:180`**, load 1.55→1.95.
- No bench Firefox was running then: the run was Chromium, and the smoke was Chromium-only. That Firefox belonged to another agent.
- Sends phase: package 42.71 W with **cores 35.4 W** at 12.6 % client CPU, so several foreign cores were busy. Idle phase: 7.96 W against 4.70 W in main-r2, at the same CPU (22 % against 24 %) and the same 12 Hz.
- The 9.6 ms text (16.4 in main-r2) fits a loaded machine: clocks held high and no deep idle exits. It is not a property of the build. The verify is right (ph, 12 Hz, clk 1.00).
- With the run excluded, Chromium sleep is main n1 16.4 against feat 13.6 (−2.8 ms, slow tenth 22.0 → 18.9) and W 4.70 → 2.79 (−1.9 W).
- As reduced, the cell reads +0.6 (level) and −3.54 W. Both figures are wrong in size, but neither flips a rule.
- Report the clean figure and mark the excluded run. A rerun is optional: one more main Chromium sleep run would give n2.

## F3 (note) — Machine state and other load
- ABBA by build (main feat feat main), runs shuffled within each block, Full/mains throughout, unlocked, `balanced`, epp balance_performance. Hyprland idle was at most 0.2 % before and after every block.
- The rest of main-r1 also ran on a busier machine than the other blocks:
  - load was 1.2–1.95 against 0.3–1.1 elsewhere;
  - `claude` processes were busy at 3–6 %;
  - goal1/ g1–g9 were rewritten at 19:33:28–44, during main-r1's Firefox and Chromium stand runs;
  - Firefox stand's sends phase was at 4.95 W against 3.8–4.1, with the slow tenth at 36.9 against 20.6–25.7;
  - Chromium stand's idle was at 3.09 W against 2.62–2.66.
- The load shortens main's text: main-r1's Firefox rest reads 13.0 / 14.2 against main-r2's 14.3 / 15.9. That widens main's spread to 2.8 and makes the Firefox rest cell "level". The bias favours main, so the merge is not helped by it.
- Method gap: hypr-idle checks only Hyprland. Future series should STOP on a foreign `busy=` process above, say, 20 % of a core, or on load above 1.0 before each run.

## F4 (note) — The prediction, cell by cell (written 19:08:53, before the smoke and the first run)
| cell | predicted | observed | verdict |
|---|---|---|---|
| FF rest B | 11.5–13 | 11.8 | hit |
| FF rest B−A | −4 to −6.5, different | −2.5, level (main spread 2.8) | **miss: wrong baseline** |
| FF rest W | −1.7 to −2.0; B 2.2–2.6 | −2.17; B 2.25 | hit (just past the range) |
| FF sleep B | 11.5–13 | 12.0 | hit |
| FF sleep B−A | −5 to −6, different | −6.5, different | hit (slightly larger) |
| FF sleep W | about −5.5 | −5.98 | hit |
| FF stand | level, W level | −0.0, −0.18 W | hit |
| Ch rest B | 13.5–14.5 | 13.4 | just under |
| Ch rest B−A | −1 to −2 | −2.2, different | hit (just past the range) |
| Ch rest slow tenth / W | not worse / about −2 | −4.3 / −2.25 | hit |
| Ch sleep B / B−A | 13.5–14.5 / −1 to −2 | 13.6 / +0.6 as reduced, **−2.8 clean** | B hit; Δ missed as reduced (F2), larger than predicted when clean |
| Ch sleep slow tenth / W | not worse / about −2 | +0.5 as reduced (−3.1 clean) / −1.9 clean | hit |
| Ch stand | level | −0.3 | hit |
| fail criterion: B 1 ms or more worse than A | none | max +0.6, in the contaminated cell | holds |
| fail criterion: B rest/sleep within 1 ms of B stand | — | FF −0.2 / −0.1, Ch 0.0 / +0.2 | holds |

The 18.2 baseline came from M56b's main, which was before ADR 0201. The M60 main already has ADR 0201, and ADR 0201's own figure for Firefox rest in M56b was **14.2** (r26 F5). With that baseline the prediction would have been about −1.2 to −2.7. The observed −2.5 falls inside that range.

M60's main rest (14.4, 4.42 W) reproduces ADR 0201's M56b figures (14.2, about 4.3 W). This replicates ADR 0201; it is not a surprise. The report should say the predicted size was wrong because of the baseline, and that the observed gain is ADR 0201's remaining 3 Hz cost being removed. It should not present a "smaller than predicted" finding.

## F5 (ok) — The reduction follows r9
- The statistic was fixed in advance: the mean of run medians. A cell is "different" only if |Δ| ≥ 1 ms and the gap exceeds both sides' spreads. That is the rule applied in r26 F5.
- Rule W is used for Firefox and S3 for Chromium. Slow tenth, idle W and CPU are shown beside the medians. There are no INVALID runs, and the checks section is empty.
- The verifies behave as each build should:
  - main: Firefox rest at 3 Hz on the page path; Firefox sleep at 12.2 Hz on the page path; Chromium rest and sleep at 12 Hz on the placeholders (ph). Clock 1.00 per wall second in every case.
  - feat: rest, sleep and stand all show body 0 Hz and loop 0.0/s; the path is null→page, as at stand.

## F6 (ok) — Stage 97's merge rules
- **Median:** no browser's median is 1 ms or more worse. The worst cell is +0.6 (Chromium sleep, contaminated; −2.8 clean). Every resting and sleeping cell is faster or level.
- **Chromium slow tenth:** at most +1.0 (stand, the same code on both sides, so noise) and +0.5 (sleep, as reduced). Both are at most 2 ms worse, which passes.
- **Watts:** every cell is lower or level: FF rest −2.2 W, FF sleep −6.0, Ch rest −2.25, Ch sleep −1.9 clean, stands −0.2 / −0.25. No playing state rises, so there is no +3 W or one-core issue.
- The change is invisible as stage 97 means it: stun, blood and the heartbeat stay as before (golden draw logs, r28). It was measured on two builds that differ only by the change, and this review is the independent one. **Merge allowed.**

## F7 (ok) — Resting and sleeping now match standing on the feat build
| browser | state − stand (median, ms) | idle W | verify |
|---|---|---|---|
| Firefox | rest −0.2 (11.8 against 12.1), sleep −0.1 | rest 2.25 = 2.25; sleep 2.68 (+0.43, from one run at 3.11 W; the other is 2.25) | body 0, loop idle, page path, all runs |
| Chromium | rest 0.0, sleep +0.2 | rest −0.13 W, sleep +0.17 W | the same as stand |

All are inside the noise. On main, by contrast, Firefox sleep sits 6.3 ms and 6.2 W above stand, and Chromium rest 2.0 ms and 1.9 W above.

## What the report must change
1. Exclude m60-main-r1 Chromium sleep (foreign Firefox at 180 %, 42.7 W during the sends). Report Chromium sleep as −2.8 ms and −1.9 W (main n1).
2. Give Firefox rest as −2.5 ms ("level by r9, main's spread 2.8 widened by main-r1's load") at −2.2 W. Say the prediction's −4 to −6.5 came from the pre-0201 baseline of 18.2, while the right baseline was 14.2.
3. Add a load guard on foreign processes to future runners (F3).
