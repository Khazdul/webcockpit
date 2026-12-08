# r33: code and method review, stage 101 (the start sky's probe, M63)

**r33: review of stage 101's start-sky probe (`feat/101-sky-clock` 7e59c04f + 8612bc40) and series M63**

**Verdict: PASS with notes.** The fix is correct and stays within the approved look. M63 supports the one claim that matters: under Firefox `frame_rate` 0 with high-tier snow, 53.7 → 18.1 W, DIFFERENT, and the timer took over. Two records need fixing before merge (F6, F7), and the ADR addendum needs three wording fixes (F8).

**Code**
- **F1 (note): the hold schedule is right.** `holding()` starts a hold at the first frame at or after `probeAt` and ends it at the first frame at or after `holdUntil` (+8 ms). Each new wait doubles: holds at about 0.5, 1.5, 3.5, 7.5, 15.5, 31.5 and 63.5 s, then every 60 s. `sense()` still sees every frame because it runs before `holding()`. When `sense` or the page's answer switches the clock to the timer, `clock === 'raf'` stops all holds, and the clock never goes back to frames. `start()` resets `frameTimes`, `probeEvery`, `probeAt` and `holdUntil`. It runs after hidden, covered and `pauses` alike (start-surface.tsx:398), so every resume re-probes from 0.5 s. That is intended, but it means each return to the start page gets 2–4 held frames in its first 4 s. Say so in the ADR.
- **F2 (note): no harm to the quality tiers.** A hold returns before the low tier's gate, so `lastGate` is left alone. The next frame paints, giving one 50 ms gap instead of 33 on the low tier. A hold adds one gap to `measure.gaps`, which is read by median only, and moves no work time. So it cannot cause a step. The tier steps seen in M63 also happened on main (but see F6).
- **F3 (note): no conflict with the sheen, the balloons or the page's answer.** The sheen steps at 20 Hz on its own timer. A sheen paint inside a hold breaks at most one 8 ms window, and thousands of microsecond-spaced frames remain around it to pass the 16-in-8-ms test. The page's 'asap' answer is still read in `schedule()` and recorded after the loop goes on (r14 F2 kept). The start page has no balloons. A CSS fade during the first hold could make that hold fail; the doubling schedule catches it at the next one.
- **F4 (note): is a hold visible? Within the approved look, but argued, not measured.** On 60 Hz a hold shows one picture for 33 ms, seven times in the first minute and then once a minute. On 120 Hz it is about one 60 Hz frame. The approved medium tier holds every front picture for 33 ms, and the stepped sheen (ADR 0204) was accepted at 20 Hz. So one repeated frame is the same thing as a dropped frame, and it fits stage 97's "invisible". Nobody has looked at it headed on a real screen. Add one line to the owner's test guide: "watch high-tier snow in the first seconds for a hitch". On Chromium the hold costs a frame and buys nothing. Accepted for simplicity, but name the trade-off in the ADR.
- **F5 (note): the 120/144 Hz reasoning holds, with one caveat.** 8.33 ms is above 8 ms, so 120 Hz is normally one held frame. The margin is only 0.33 ms, though. Firefox's default rAF times in M63 are whole milliseconds (gaps 16/17/17), and Wayland frame-callback jitter can push a 120 Hz hold to two frames (about 16.7 ms, still about one 60 Hz frame). 144 and 240 Hz are two frames either way. The false-positive bound (16 intervals within 8 ms, over 2000 Hz) is unchanged, so no real screen reads 'asap'. The unit tests model 60–240 Hz exactly, but no screen faster than 60 Hz was measured. Say "one, at times two" for 120 Hz.

**Tests**
- **F5b (note): adequate.** `giveAsap` is a fair Gecko model: a frame that draws makes the next one wait for its paint. The snow, storm and 20 ms machine cases, the late-catch case, the 60–240 Hz exact held-frame counts and the pause/timer case cover the logic. The e2e snow cases cover the real browser, but the "> 5 rAF/s" bound is weak. I did not re-run the "fail on main, pass on branch" claim (read-only); it is plausible from the code.

**Method**
- **Two builds, change only: OK.** `git diff 5fb82495 7e59c04f -- src` touches only `src/start/sky/index.ts`, and its patch-id is 96e63d49, matching the record. The `.commit` files are right. The build logs differ only by build-info hashes. The worktree is clean, and the tools' mtimes (23:37–23:38) predate the series.
- **Prediction: OK.** It was written at 23:38:49, before the builds (23:38:56) and the first run (23:39:22). Blocks ran ABBA (A-r1 B-r1 B-r2 A-r2), and every block passed the idle check, mains power, unlocked, `balanced` and the guard. `tier.sh` started at 23:48:23, after M63 ended at 23:48:04, so it did not contaminate the series.
- **F6 (should-fix): the 12-run tier check is not saved.** "3 of main's, 2 of the probe's stepped to medium" exists nowhere in `s101/`. The scratchpad's `tier.sh` wrote only to the console. This is the same gap as r32 F10, and the ADR leans on these figures to explain away −3.0 W. Either save and reduce a re-run, or mark the figures "unrecorded (console)" in the ADR and the stage file.
- **F7 (should-fix): r32 F8 fell out of `run-m63.sh`.** `run-m62.sh` on main logs `pgrep -a 'firefox|chromium'` at each block start; `run-m63.sh` does not, and no `# running` line is in m63/*.txt. The 23:29 probe Firefox cannot be ruled out from the record. The indirect evidence says it was gone: Marionette port check, A 52–55 W, B 17–19 W, Chromium level. State that and restore the line.
- **F8 (should-fix): fixes to ADR 0199's addendum.**
  - B's 18.1 W averages a medium-tier run (B-r1, 17.04 W, 50 steps/s, front 30) with a high-tier run (B-r2, 19.06 W). Like for like on the high tier, B is 19.1 W against default Firefox's 16.6 W, about **+2.4 W**, not "about 1.5 W". That is still under the 3.5–4.6 W remainder.
  - The scenes are not controlled by ABBA. A-r1 sys0 was day (bodies 11/s); both B runs were night (bodies 20–30/s). That biases against B, so the claim is conservative, but it should be said.
  - "Against the prediction" leaves out two misses: A-r1's rAF 104/s (predicted 105–125) and its gaps p50 9.86 ms (predicted 7.5–9.5).
  - Update the status line "not yet reviewed" to "reviewed r33".
- **F9 (note): the prediction, cell by cell.**
  - **sys0 A:** W hit, CPU hit, raf hit, front on every frame hit. rAF/s and gaps p50: A-r2 hit, A-r1 just outside (104, 9.86).
  - **sys0 B:** timer at first verify hit, rAF 0 hit, 15–22 W hit, CPU hit, B−A ≤ −28 hit, DIFFERENT hit. Steps and front 59–61/s: B-r2 hit, B-r1 missed (tier).
  - **Default Firefox:** raf, 60/s and 13–19 W hit; ±1.5 W missed (−3.03, n = 1, the tiers differ).
  - **Chromium:** all hit.
  - **Look:** B's screenshot is a whole snowy night sky with no gaps. A's is a snowy day, so they are not the same scene: "like A's" holds only loosely.
- **F10 (note): what may be claimed.**
  - Firefox `frame_rate` 0, high-tier snow: −35.6 W, CPU 200 → 93 %, the timer from the first verify. This is DIFFERENT under r9 (n = 2 a side, the ranges do not overlap).
  - Default Firefox and Chromium: "on frames on both builds, no false positive", nothing more. The −3.0 W is not a saving, and the ADR already says so.
  - That a hold is invisible, and that no screen up to 1000 Hz reads 'asap', are reasoning, not measurement.
- **F11 (note): stage 97's rules are met.** It only saves watts, there is no text path (the start surface only), and it is invisible by F4's argument.

**Merging the stage file**
- **F12 (note): no conflict.** The branch's merge-base is main's HEAD (5fb82495), and `git merge-tree` is clean. The M63 entry is appended after main's M62 block, which ends "Being fixed (below, M63)". Fast-forward or merge as is. If main gains commits first (r33 itself, progress.md), keep both sides and put M63 after M62.
