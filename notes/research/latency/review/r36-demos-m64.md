# r36: code and method review, stage 101 (the demos: the weather demo's bar stepped, M64)

**r36: review of stage 101 `feat/101-demos` (c7eecf41, 9fc6ac67, b214f279, eccdf18c; ADR 0205 Proposed) and series M64**

**Verdict: PASS with notes.** The fix is correct, small and contained. The two builds differ in `src` only by it. M64's headline holds by a wide margin under r9: under `frame_rate` 0, −34 to −41 W, with each arm's spread at most 2.9 W and CPU 243–261 % → 64–85 %. Nothing blocks the merge.

Four should-fixes go in ADR 0205, `demos-101.md` and one source comment before the ADR is accepted:

- F5: the text rule in Gecko.
- F6: the fades are undercounted.
- F7: the residual's size and its cause.
- F8: two prediction misses that are not reported.

Unit tests (`weather-demo-bar`, `weather-demo`, `quiet-page`: 74 passed) and `tsc --noEmit` are clean in the worktree. They ran under the lock, 12:17:41–12:17:43, with no browser.

**Code**

- **F1 (note): the bar's lifecycle is correct.**
  - `runBar` cancels the last run, sets the style to `scaleX(to)`, and makes a linear `animate()` from `from` to `to` over `span.ms`, with no fill. `quietStep` takes it in the same task, so it is paused at 0 and never runs on the browser's clock. The verify confirms this: B shows `wa@wc-wdemo-fill:paused` in every first second, and A shows `transform@wc-wdemo-fill:running`.
  - When a step ends: `step()` calls `finish()` and the style holds `to`. The next run starts at that `from`, so nothing jumps.
  - When a step changes early (a stall: `QUIET_STEP_MAX_MS` caps a step at 100 ms): the cancel snaps the bar forward to the new `from`, about 2.5 px after a 1 s stall. Invisible.
  - Stopping mid-step: `close()` cancels after the 0.4 s fade, `live()` drops the run at the next step, and the timer stops.
  - Restarting: a second `#weather demo` is refused while one runs. After an end, the new `Caption` has its own fill, and the old run lives at most 400 ms more.
  - A box removed by other means: a finite run on a detached element is finished at its end. Nothing leaks.
  - Pace: `span.ms` is already wall-clock under `pace`. `setSpeed` touches the engine only.
  - `finished?.catch` covers the cancel's rejection.
  - Reduced motion: unchanged. The bar had no reduced-motion rule before and has none now.
  - End positions and durations are identical to the old transition.
- **F2 (note): a hidden page now lands the bar at its step's end.**
  - `take()` on a hidden page and `onVis` on hide both `finish()` finite runs. Shown again mid-step, the bar reads "step done" until the next step. The CSS transition kept time while hidden.
  - This is a deliberate rule of the quiet page (the group fills behave the same way), and harmless for a debug caption.
  - Fix: one clause in ADR 0205 point 3: "hidden mid-step, the bar shows the step's end until the next step (the quiet page's rule)".
- **F3 (note): the unit test proves the key behaviours.**
  - Covered: the handover (once per step, linear, the step's `from`/`to`/`ms`), no transition left inline, the end held by the style, the cancel on a step change and on close (after 400 ms), and the fallback without Web Animations.
  - It fails on `main`, where `animate` is never called.
  - Mocked away: the quiet page's real stepping and finish. That part is `quiet-page.test.ts`'s, and the bench's verify covers it end to end (B's `steps` ≈ 20 × scene seconds: 778–780, 1 598–1 599, 3 612–3 614).
  - Not covered: hide mid-step. Low risk.
- **F4 (should-fix): the source comment is stale.**
  - `src/core/quiet-page.ts`'s header lists `quietStep`'s callers (the wordmark sheen, the Statistics slide-ins) and was not touched. The demo's bar is now a third caller, in every browser.
  - Fix: add "the weather demo caption's progress bar, one run a step for the demo's whole length (src/weather/demo.ts `Caption.runBar`), in every browser (ADR 0205, stage 101)" to that list.
- **F5 (should-fix): the text rule in Gecko is not addressed.**
  - Unlike the sheen (r32 F3: no game text on the start page), the caption sits over the game pane while game text arrives. In Gecko, the bar is stepped in every browser.
  - ADR 0200's rule ("a change that mainly saves watts must not cost the text anything measurable") made Gecko an exception for the 200 ms slide-ins. In default Firefox, M64 shows no watt gain (+0.1/+0.7 W, n=1), and text latency during a demo was not measured.
  - I judge the decision right. The bar runs for the demo's whole length, which is ADR 0203's "endless" case, stepped in every browser. ADR 0198's M51 showed default Firefox text sooner under a stepped pulse (24.7 against 29.9 ms). Under `frame_rate` 0, the spin's possible ~2.5 ms text gain (ADR 0200) costs about 40 W here.
  - Fix: one sentence in ADR 0205 Consequences: "Text during a demo: not measured. The bar runs for the whole demo, so it is stepped in every browser as ADR 0203's endless loops are (ADR 0198 M51); ADR 0200's Gecko exception is for 200 ms one-shots."

**Inventory**

- **F6 (should-fix): the fades are undercounted.**
  - Each step change fades the body out (0.22 s) and back in (0.22 s, after `FADE_MS` 220). That is two transitions per change, plus the box's 0.4 s fade-in inside the window.
  - The whole demo has **23** steps (the caption shows `1/23`), not 22 (`demos-101.md`'s table), so 22 changes. About 22 × 0.44 + 0.4 ≈ 10 s of fades in the 180 s window, not "about 5 s in 181 s" (ADR 0205 point 3, `demos-101.md` item 2).
  - Rain: 3 × 0.44 + 0.4 ≈ 1.7 s in 38 s. Sunrise: 4 × 0.44 + 0.4 ≈ 2.2 s in 79 s.
  - Fix: correct both texts and the step count. The classification is right: one-shots, left on the browser's clock as every short one-shot is.
  - Nothing else was missed:
    - The 1 s clock line is a text write.
    - The rAFs are one-shot (the bar's rAF is gone in B).
    - `demo.css` has no other animation or transition. The fill's `will-change` is only a layer.
    - The balloons are ADR 0196's. Passenger gestures seen `running` at a window's end (sys0 B-r2 `wa@human-pg`) are new animations not yet stepped, which ADR 0196 allows for up to one tick.
    - No other user demo exists (the gallery and `?replayhtml`/`?weather` are dev only).

**Method**

- **F7 (should-fix): the residual over nocap is mis-sized, and its cause is not measured.**
  - From M64's B means against pre's nocap: rain 13.46 − 8.97 = **4.5**, sunrise 15.18 − 10.14 = **5.0**, the whole demo 18.56 − 12.54 = **6.0** W. That is "4.5–6 W", not "3.5–6 W". The 3.5 only appears if B's minimum is compared with nocap rounded.
  - It is a comparison across series, one nocap run each, at different hours (10:01–11:05 against 11:46–12:07), and not ABBA.
  - Nocap removes the whole box, not only the bar: the fades, the clock line and the box's paint go too.
  - By F6, the fades' short spins alone plausibly add, as an estimate, ~2.3 W (all: 10 s × ~41 W excess / 180 s), ~2.2 W (rain) and ~1.2 W (sunrise). So "the 20 Hz steps' paints" is a hypothesis for at most part of it.
  - Fix: in ADR 0205 and `demos-101.md`, write "B is 4.5–6.0 W over nocap (pre's single runs, another series); the 20 Hz steps and the fades' one-shot spins (estimated 1–2.3 W) are not separated."
  - If the account-mark session wants it separated: add `nofade:<scene>` to `demos-101.mjs`, which injects `.wc-wdemo, .wc-wdemo-body { transition: none !important }`. Run B demo, nofade and nocap in one ABBA block.
- **F8 (should-fix): the prediction, cell by cell, has two unreported misses.**
  - The prediction was written 10:00:51, before the first run (pre 10:01:58), the fix commit (11:23:03) and the B build (11:31:05).
  - sys0 rain 8–20 W: hit (13.46). Whole demo 15–30 W: hit (18.56). CPU down by more than a core: hit (−1.7 to −1.9 cores). Verify: hit.
  - sys0 sunrise "under 15 W": **miss**, narrowly (15.03 and 15.33).
  - sys "B 0–3 W below A": **miss** (+0.14, +0.73). The ADR reports this one.
  - Chromium "within ±0.5 W": **miss** for rain (−0.88), hit for the whole demo (−0.25).
  - Fix: list all three misses in ADR 0205. None changes the conclusion.
- **F9 (note): builds and order are OK.**
  - `git diff c7eecf41 b214f279 -- src | git patch-id` equals b214f279's own (62ab73be). 9fc6ac67 touches only the bench.
  - The embedded build-info is `c7eecf41` / `b214f279`, matching the `.commit` files. Neither dist holds trial hooks.
  - The bundles differ in chunking as well: B splits `quiet-page` differently, one more chunk, +414 B of JS. The module bodies are unchanged. Not a confound for a 38–180 s window.
  - ABBA holds for sys0 (A-r1 11:31, B-r1 11:46, B-r2 12:00, A-r2 12:07). The sys and Chromium cells are AB only, n = 1, as the ADR says.
  - The window runs from the typed command for scene − 1 s, with the first second's read-only verify inside it. Both arms are equal.
  - The reducer drops correctly: by lock, battery and profile, and runs with no caption (the three pre `nocap:all`).
- **F10 (note): foreign load and the owner's Chromium.**
  - The owner's Chromium (pid 531243 and its tree, the same pids) ran through every block. The guard saw nothing outside the bench over 20 % before each run.
  - A-r1 began 13 s after the B build: load average 7.60 at block start and 6.99 at its first run (sys `demo:all`, the only A sample of that cell). The 1-minute average lags, and Hyprland and the guard were idle.
  - Under ABBA, steady foreign load cancels for sys0. For the AB-only n=1 cells it does not, and the window's foreign CPU is not recorded.
  - It cannot explain a 34–41 W difference. It can move the ±0.9 W cells, in either direction. A-r1's elevated start would, if anything, flatter B.
  - "No harm seen" is the most they carry, which is what the ADR says. r9's verdict is honest: DIFFERENT for sys0, check/level for the n=1 cells.
  - Fix for next time: `demos-101.mjs` already walks `/proc`. Report `other CPU %` over the window (every process not in the bench's tree) in the result line and as a column in the reducer.
- **F11 (note): the bench changed mid-block in pre.**
  - In `pre-A-r1` the three `nocap:all` runs (10:08, 10:11, 10:24) typed `#weather demo all` (a usage error, dropped). The `demo:all` runs of the same block (10:37, 10:42, 10:45) started the demo.
  - So the working-tree bench was edited between 10:24:48 and 10:37:57, during a measuring block. 9fc6ac67's diff is only the command and the caption check, so the figures stand.
  - Fix: one line in `demos-101.md` "Measured": "the bench's command was corrected during pre-A-r1 (after 10:24); the runs after it typed the bare command". Next time, do not edit the bench under a running block.
- **F12 (note): small corrections to ADR 0205.**
  - "1 598 in the first B block" is the first run of the block (sys0 sunrise), not the block.
  - "Hyprland idle 0.1–0.2 %": it was 0.0–0.2 %.
  - B's CPU range: 62.7–84.9 %.
  - The pre table's figures all match `demos-pre-reduced.txt` (checked cell by cell).

**What may be claimed:** the demos draw the weather with stages 93–101's paths and rates. The caption's progress bar was a CSS transition on the browser's clock for the demo's whole length. Under `frame_rate` 0 it made Firefox spin at about 40 W over the weather, and on the quiet page's steps that drops to 13.5–18.6 W (−34 to −41 W, ABBA, two runs a side). Default Firefox and Chromium: no change seen (n=1). What stays 4.5–6 W above the caption-less demo is the 20 Hz steps and the fades' short spins together, not separated.
