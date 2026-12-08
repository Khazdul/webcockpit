# r31: method review, stage 101 M61 (the six endless animations stepped)

**r31 — method review, stage 101 M61 (the six endless animations stepped at 20 Hz, goal 3)**

**Verdict: PASS with notes.** The builds, ABBA order and verifies are sound, and the large `frame_rate` 0 savings (−19 to −49 W a state) are robust to every bias found. The nudge and the frozen sky are the same on both builds. The prediction misses on size almost everywhere and, by its own letter, fails in one real cell (F8). The report must limit three claims: the browser (F5), "shown alone" (F4), and level for small differences (F3). Merge allowed after the rebase check (F11).

Read: CLAUDE.md; stage 101 goal 3, Method and M60; stage 97 "Decision rules"; r9; r29; ADR 0203 (feat 0712db07); notes-m61.txt; run-m61.sh, endless-101.mjs, reduce-m61.mjs, guard-m61.sh (bench 09b02617); m61.log; the four block .txt/.log files (per-run JSON re-reduced); m61-reduced.txt; m61-smoke/; dist .commit and index.html files; the src diffs.

**F1 (ok) — Builds and the A/B difference.**
- The .commit files name 2623fa63 and 2ee5914b. `git diff 2623fa63 09b02617 -- src` and `git diff 2ee5914b 29e22eb8 -- src` are both empty.
- d100c99f is an ancestor of the main build, and feat/101-step-endless is an ancestor of the feat build.
- The patch-id of `git diff bench/101-emain bench/101-efeat -- src`, `git diff d100c99f feat/101-step-endless -- src` and `git diff 2623fa63 2ee5914b -- src` is the same, 85692023. The builds differ only by the change.
- The two index.html files name different entry chunks (CnRRO8nw / C2_3Iy9N). So run-m61's `cmp` check proves which dist each preview served. The harness's "port already serves" lines are expected.

**F2 (ok) — ABBA, verifies, contamination.**
- Blocks ran main-r1, feat-r1, feat-r2, main-r2, with the order shuffled inside each. Mains (Full), unlocked and `balanced` throughout. Hyprland idle was at most 0.2 % before and after every block. The window was the same on both builds (1728x973@2).
- The guard said BUSY once, before a state at 21:45:07 in main-r1's Chromium (snapperd 22 %). It waited 60 s, the next look was OK, so it worked as meant. 71 of 72 looks were OK.
- The high loads (2.5–3.0) follow main's own 200–300 % states. They are the bench's own load, not foreign.
- Nothing else in s101/ was written 21:26–22:25. goal1/ was touched only after the end (22:28; MEASURING is now goal1-r4's).
- The guard samples before each state, not during the 40 s window. That gap is accepted.
- Every verify matches its build:
  - main: the CSS loops run at 255–264 moves/s under `frame_rate` 0 and at 60 by default.
  - feat: they are paused at 19–21 moves/s, `quiet stepped 1` (the poster's own page shows none, as designed).
  - reel: rAF 86 000–98 000/s on main against 24–26/s on feat. perf: 182 000–192 000/s against 20/s.
  - Default Firefox and Chromium: 60 → 20 (Chromium's poster 74 → 20).

**F3 (should-note) — The reducer's DIFFERENT at n=2 flags noise; the start baseline is unstable.**
- r9's rule says "DIFFERENT" when the ranges do not overlap. It flags two cells whose code is identical on both builds:
  - start: main 4.58 / 8.30 W (CPU 14 / 35 %) against feat 3.14 / 3.28 W.
  - start-sky: +1.41 W.
- No endless animation runs in either state on either build, and the frozen sky has no frames, timer or rAF. The likeliest cause is that the residual Gecko state (smoke2, before the nudge: start 22–24 W on both builds) was not always cleared on main.
- Consequences:
  - No firefox0 difference under about 3–5 W may be called an effect.
  - The "over start" figures for main carry ±3 W.
  - The state may inflate main's start-page states too, which favours feat by up to about 5 W. The direction is known and small against −37 to −49 W.
- Report start and start-sky as level and baseline noise, not as gains.

**F4 (should-note) — The frozen, hidden sky: fair between builds, but it narrows the claim.**
- `QUERY` is set by state, never by build. The verify shows `frozen:hidden` on both, and `nudged` is identical per state on both (true wherever there is a sky; false for the poster, which has none).
- The nudge happens 1.5 s after open, before the settle and the window. It restyles only the sky.
- Smoke2 shows that the 20 Hz steps alone did not clear the state: feat import 22.5 W and account 25 W before the nudge. So the nudge is a needed correction of a harness artefact (`?skyFreeze` is a bench parameter), not a bias between builds.
- But in real use, import, account and keycap sit over the running sky. `start-sky` costs 50–53 W under firefox0 on both builds (rAF 115–121/s, 200 % CPU), against 13 W in default Firefox.
- The saving on a start page with its sky running was not measured, and it may be far smaller than −37 to −49 W.
- The claim must read "each shown alone, the start sky frozen and hidden".
- The 50 W start sky is itself a finding the report should list as open. It is not goal 3's, and it was seen only in Playwright's Firefox.

**F5 (should-note) — Playwright's Firefox 155 as a stand-in for the owner's Firefox 161.**
- What can be said:
  - The mechanism transfers. A running CSS animation or rAF loop keeps the refresh driver spinning under `frame_rate` 0. A paused animation whose currentTime is set at 20 Hz does not.
  - The order of magnitude agrees with stage 97 M40's system-Firefox figure (about 45 W for the pulse) against 29–55 W here.
  - The signs and the verifies (paused, 20 moves/s, rAF 20) are engine behaviour.
- What cannot be said:
  - The owner's watts in any cell, or that the Gecko start-page state or the 50 W start sky exist in Firefox 161.
  - The "default Firefox" rows are also Playwright 155 defaults, not the owner's browser.
- Chromium is the system 158, as the series.
- Report Firefox figures as "Playwright Firefox 155". Optional: one state per build in the system Firefox 161. `perf` in the cockpit is the best choice (no sky, no nudge).

**F6 (note) — Account stepped still costs +6.4 W over start (CPU 47 %).**
- Keycap is +0.5 W and import +2.9 W, so the account figure is unexplained for a 7 px `::before` at 20 Hz.
- It is reproducible (9.54 / 9.62 W). The state is also synthetic: bench markup injected on the start page, not the real Log out dialog.
- The saving holds. Do not claim the stepped mark is free.

**F7 (note) — Reel and poster baselines.**
- The reel's own baseline (`reel-paused`) exists in the harness but was not in STATES. "+12.2 W over cockpit" mixes in the player, History and the sky's layers.
- The 24–26 rAF/s is page-wide (Preact's effects add about 4/s; main's default reads 64 against 60). The loop's own 20/s is inferred, not isolated.
- The poster has no reduced-motion baseline. feat−main is valid for both; their "over baseline" figures are not the loops' own cost.

**F8 (should-note) — Default Firefox `#perf` reads worse on feat (n=1): +0.61 W, CPU 4.9 → 9.1 %.**
- Likely cause: the 10 Hz grid restarts the refresh driver every 100 ms, which costs more than a vsync rAF in default Firefox.
- Chromium's perf is −0.47 W, CPU 12.2 → 7.1 %.
- Other feat-higher cells are within noise (cockpit +0.09 / +0.15, start +0.50): keycap +0.07, Chromium account +0.19, Chromium keycap +0.15, and F3's start-sky.
- No rule is broken: `#perf` is a diagnostic, off by default, not text, and far under +3 W or one core. But the prediction's failure criterion ("any state where feat draws more W than main") is tripped by the letter. The report must say so, and name perf as the one cell with a plausible real cost.

**F9 (note) — The prediction, cell by cell.**
- Timing: written 20:27:52, before the series (21:26). That was during smoke 1's main block (main firefox0 import 55.8 W was already on disk) and before any feat data. No sign of leakage: it predicted main at 10–25 W.
- Its baseline cells assumed a start sky on ADR 0199's timer. The method changed later (sky frozen 20:42, hidden plus nudge 21:26), so those cells predict a design that was not measured.

| cell | predicted | observed | |
|---|---|---|---|
| import/account/keycap/poster, main over baseline | +10–25 W, 0.5–1.5 cores | +48 / +40 / +37 / +34 W; 2.2 / 3.0 / 3.0 / 1.3 cores | miss (2–4× larger) |
| the same, feat over baseline | +0.5–2 W, CPU < 15 % | +2.9 / **+6.4** / +0.5 / +3.7 W; CPU 28 / 47 / 20 / 25 % | keycap hit; rest miss |
| the same, feat−main | −8 to −20 W | −49 / −37 / −40 / −30 | sign hit, size miss |
| account/keycap/import stepped − start within 1 W | — | +6.4 / +0.5 / +2.9 | keycap only; premise changed |
| reel | main rAF in the hundreds/s, −5 to −15 W, feat rAF 20/s | 96 000/s, −19.1 W, 24–26/s page-wide | sign hit, size miss |
| perf | −3 to −10 W, feat 20 callbacks/s, fps reads the browser's rate | −25.9 W, 20/s; the fps figure was **not checked** | partial |
| cockpit | \|dW\| < 0.3 | +0.22, same | hit |
| default FF/Chromium | −0.3 to −2 W each, CPU down, nothing worse | most −0.5 to −1.7; poster −6.0 / −2.8 (larger); FF perf +0.61 and CPU up (F8); ±0.2 noise cells | mostly hit; **failure criterion tripped by FF perf** |
| verify | paused, about 20 moves/s on feat | all states, all browsers | hit |

The common miss: the prediction underrated how fast Gecko repaints a free CSS or rAF loop under `frame_rate` 0 (about 260 frames/s, rAF about 100 000/s).

**F10 (ok, with a note) — Stage 97's rules: "a change that only saves watts must not cost the text anything measurable".**
- The only part that runs during play on every page is the quiet page's take path for the timers' pulse and the group fills. `animsOf` (getAnimations with `subtree: true`, filtered to the element) runs only at animationstart for picked leaf targets (`.wc-tm-fill`, `.wc-ring-arc`, `.wc-tm-ic/ii`, `.wc-gp-fill`), not per step. The results are identical, and `onStart` still filters by `pick` first. Its cost is negligible.
- "None runs in the cockpit during play" is **not quite true**. Two can show beside play, on demand:
  - The key-capture dot: the Profile window (windows.tsx, "over the cockpit"), the ESC menu's Profile page and `#profile`, while "Press the key to bind…" waits. It is stepped on the main thread as ADR 0198's pulse, a mechanism already measured level for text.
  - `#perf` in the cockpit.
- Out of play: the import bar (Profiles on the start page), the account mark (start menu and Account; the real `is-pulse` while syncing), the reel (History, opened only from start-page frames), and the poster (HTML replay, its own realm, `global: false`).
- M61 had no sends, which is acceptable for an on-demand ornament and a diagnostic under the owner's "eye and watts". The look (20 Hz steps) was approved by the owner.
- The report must say "two can show during play; text not measured with them".

**F11 (should-note) — Merge mechanics.**
- main has moved past d100c99f (goal 2, goal 4). Goal 4 touched the same lines of `quiet-page.ts` (the `data-wc-quiet-clock` drop, also feat's bcb138f3).
- `git diff main feat -- src` (e928e70f) now differs from the measured 85692023, so the patch-id check cannot hold literally after the rebase.
- Check instead that the rebased tip's src equals main's src plus the measured change, differing only by goal 4's overlap. Use `git range-diff` or a diff of the two diffs, and record the result.

**What the report may claim.**
- In Playwright's Firefox 155 under `frame_rate` 0, with each one shown alone and the start sky frozen and hidden, each of the six went from 29–55 W to 3–15 W (−19 to −49 W, 2–3 cores to 0.05–0.8). The verify showed paused loops and 20 moves or rAF a second.
- In default Firefox (Playwright 155) and the system Chromium (n=1): small savings, the poster's the largest (−6.0 / −2.8 W). Default Firefox `#perf` +0.6 W.
- Do not claim: the owner's Firefox 161 watts; the saving on a start page whose sky runs; the start or start-sky differences; the stepped account mark as free; the reel's or poster's own cost over their baselines; that `#perf`'s fps still reads the browser's rate (not measured).
- Say: the prediction held in sign and in its verify, missed in size, and failed by its letter in default Firefox `#perf`.
