# Method review r20: stage 100 M55 (the Statistics slide-ins), 2026-12-08

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s100/m55-*/` (JSON commit logs, `.txt`
headers and verify lines), `m55.log`, `notes-m55.txt` and `trial/100`'s source
(`a605bd4a` src, tools `c64fe6b9`; `git diff a605bd4a c64fe6b9 -- src` is
empty, so the build `dist-t100` is the trial commit). No browser, server, build
or test was started. My scripts (node, over the dumps) were throwaway, in the
session scratchpad. Rule W, S3 and the slowest tenth were reimplemented from
their definitions, not imported from `reduce-m55.mjs`.

## Verdict on the proposed decision: **PASS with notes**

Stepping the slides in Chromium is well founded: −13.9 ms on the median, with
no overlap and a gap ten times the spreads. The slowest tenth is −17.7, watts
and CPU are level, and the look is the owner's approved 20 Hz. Not stepping in
Gecko is right by the rules, but the stated reasons need rewording. The Gecko
arms are confounded by a second mover that the series did not control (F3). In
default Firefox the step is *undetermined*, which is not the same as "gains
nothing" (F4). Under `frame_rate` 0 the +2.5 ms is real as measured, but it is
not a cost the steps add. `none` and `off` sit *below* the page's floor because
the page is busy, and `step` sits on it (F5). The rule still forbids it
(F5). Two things must change before the build. The engine gate as proposed also
hands the step to WebKit, which was never measured (F6). The final series'
verify cannot rely on the trial's counters (F7).

## F1. The figures and the arms: right

- **Medians, p90, slowest tenth.** Every run's text median reproduces to 0.1 ms.
  Rule W gives Firefox 34.5, 34.1 / 27.8, 29.6 / 32.7, 27.7 (default `stats`
  none / off / step); 9.0, 9.6 / 7.9, 7.6 / 11.7, 12.0 (`frame_rate` 0); and
  still 11.5 and 11.8. S3 gives Chromium 29.0, 27.7 / 14.3, 14.7 / 15.2, 13.6,
  still 14.3. The Chromium slowest tenths are 48.4, 47.1 / 33.4, 34.1 / 32.6,
  27.6. Each run has 79 sends measured (80 minus the first). The table in the
  stage file and the differences by r9 follow from these.
- **The arms are what they claim.** Each run's `verify(end)` shows the
  following:
  - none: started row 82 + card 83, skipped 0, paused 0, done 165, cancelled 0,
    ends 192–249 ms, quiet adopts 0.
  - off: started 0, skipped 82 + 83, done 0, adopts 0, `trialLS st-slide:off`.
  - step: started 82 + 83, paused 165, done 165, cancelled 0, quiet adopts 165,
    ends 200–260 ms (on the 50 ms grid; one Chromium end at 260 is one step
    late), `steps` 374–397.

  Every run has kills 83 (3 warm-up + 80), `count` 83, rows in the DOM 35–36
  and `overOut:false`. 0 INVALID.
- **Order and conditions.** The blocks ran none, off, step, step, off, none (ABBA
  by arm) with clients shuffled. `m55.log` shows `balanced`, `Full`,
  `locked=no` and Hyprland idle at 0.0–0.2 % before and after every block. The
  prediction `notes-m55.txt` is dated 09:25:09, before `GO-M55` (09:25:30).
- **Small wording error.** The stage file says the slides start "26–48 ms before
  the reply's text". The reducer's lag (the text's DOM mark minus the latest
  slide start) gives run medians of **28–41 ms**, and p10–p90 of 23–51 ms. Quote
  those. In the calm sends I traced, the pane's update is committed 8–13 ms
  before the send.

## F2. The bench state: a realistic event, at a frequency the bench constructs

The kill is counted 500 ms after the death line (Cockpit ADR 0008) and the
reply arrives 530 ms after it, so 91–97 % of replies land 25–50 ms into the
slides. That is a real event: any text that arrives in the 200 ms window after
the fold meets exactly this. But the bench puts *every* reply there, with a kill
every 1.0–1.5 s. In play, the kill's own burst (death line, XP, corpse)
arrives at the death line, half a second *before* the slides, and is never
held. Only the next batch is at risk: a command typed straight after the kill
or another mob's round, if it lands 500–700 ms after the line. The Statistics
pane is also not shown by default (movers-100.md #17). Two more limits apply:
- The bench samples only 25–50 ms into a 200 ms slide. M50's mechanism says the
  Chromium hold lasts the whole animation, but its size later in the slide was
  not measured.
- `still` is not a control for `stats`. It has another layout, no kills, and a
  send every 0.3–0.6 s instead of every 1.0–1.5 s. The reducer already says so.
  Use it only as "the page's floor".

**Wording.** Write "when text arrives while a kill's slide-ins run (a 200 ms
window half a second after the death line, with Statistics shown), Chromium
shows it about 14 ms later. The 20 Hz steps take that back." Do not write
"the Statistics pane costs 14 ms", and do not average it over play.

## F3. A second mover in the right track confounds the Gecko arms

`overOut:false` shows that the pane does not overlap the output pane. Firefox's
damage log, however, shows another region repainting near each kill. It is
`2414,*,1026,*` device px, the right dock's second track (character / group /
comm / map, from CSS x 1207; the Statistics track ends at 1215), and it ends
with a map-canvas commit (`2440,816,1000,760`). It is not the slides: it is
outside the pane, and it starts before the fold. I counted repaint episodes in
it (≥ 8 commits, gaps ≤ 80 ms):

| | episodes / 80 | start after the death line (median) | end | length |
|---|---|---|---|---|
| default Firefox none | 18, 19 | 363 ms | ~515* | 180 ms |
| default Firefox off | **49, 48** | 267–283 ms | 895 | 415–500 ms |
| default Firefox step | 19, 18 | 378–396 ms | 796–846 | 385 ms |
| `frame_rate` 0 none | 45, 45 | 464–472 ms | ~509* | 127–144 ms, 250 commits |
| `frame_rate` 0 off | **52, 54** | 327–336 ms | 835 | 450–480 ms, **980 commits** |
| `frame_rate` 0 step | 27, 28 | 371–391 ms | 790–802 | 380 ms, 620 commits |

\* In `none`, after the fold the slides' whole-window commits absorb the region,
so the episode's end is a classification artefact. The start is not.

At 60 Hz in default Firefox this is a mover that keeps the compositor observing
vsync. Under `frame_rate` 0 it is an ASAP burst at about 2000 commits a second,
which is the 17 W / 80 % in `off` (pictures 521–572/s in the sends phase, against
198–209 in none and 168–175 in step). Its incidence differs **systematically**
by arm (both runs of each arm agree), and before the fold, where the trial flag
has not yet acted. So the pane's state between kills must feed it. I could not
identify the source from the dumps. In M55 the HP is constant (172/172). The
kill's Char.Vitals sets MP back to 131 and raises XP, and every reply sets MP
to 100–129: two vitals changes per cycle. It belongs in goal 2, beside
movers-100 #13 (map frames on vitals changes), which M56 is measuring.

**Effect on the reading.** Every Gecko comparison is a mixture of sends with
and without this mover, in different proportions per arm. Stratifying on
whether the right track painted in [send − 200, send − 30) gives:

| text median (rule W) | right track busy | quiet |
|---|---|---|
| default none | 34.2, 34.5 (18, 20 sends) | 34.8, 32.9 |
| default off | 32.4, 32.7 (40, 41) | **21.0, 21.4** |
| default step | 32.5, 31.9 (17, 16) | 33.0, 25.9 |
| `frame_rate` 0 none | 10.0, 8.6 (26, 29) | 9.0, 9.9 |
| `frame_rate` 0 off | 7.1, 7.0 (48, 49) | **12.7, 13.7** |
| `frame_rate` 0 step | 7.6, 7.6 (23, 23) | **12.8, 12.7** |

Chromium does not show it: `off` 14.5 and `step` 14.4 equal the still page's
14.3.

## F4. Why default Firefox's `off` is still about 29 ms, and what it means for `step`

The session's explanation (the pane's own update just before the text keeps the
compositor observing) is part of the answer, not all of it. The 28.7 has three
parts:
1. **Main-thread occupancy before the text is even written.** Send → output DOM
   median is **11–12 ms** in `off`, against 16 in `none` and 4.1 on the still
   page. Firefox lays out and paints the pane's update (a whole-window commit
   at about −20 ms) right when the reply arrives. Stepping cannot remove this:
   the first stepped picture of the slide is the same paint.
2. **The right-track mover (F3)** in about half the `off` sends: busy 32.5
   against quiet 21.
3. The vsync wait, plus the layout difference from `still`.

**For `step`.** Its two runs are bimodal. r1 looks like `none` (DOM 16.9, text
32.7); r2 looks like `off` (DOM 11.4, text 27.7). That gives the spread of 4.9.
With two runs the right statement is "**undetermined** in default Firefox (r9
level, spread 4.9 ms)", not "no gain". Under F3 the arms are not clean, and r8
asks for six runs a side for a 1 ms verdict. It does not change the
decision: "when unsure, don't build" covers it.

## F5. `frame_rate` 0: the +2.5 is real as measured, but it is the busy page that is fast

- **`step` sits on the page's floor.** `step` 11.9 against `still` 11.8 (and
  stage 99's `frame_rate` 0 still, pulse and group 11.4–12.1). `none` (9.3) and
  `off` (7.7) are *below* the floor.
- **In the quiet stratum `step` equals `off`.** 12.8, 12.7 against 12.7, 13.7
  (F3). In the busy stratum they are 7.6 against 7.0–7.1. So the +4.1 of `step −
  off` is entirely the mixture: twice as many busy sends in `off`.
- **Against `none`, about +3 ms remains in the quiet stratum** (12.8 against
  9.0–9.9). It has a clear mechanism. Under `frame_rate` 0 an unstepped slide is
  an ASAP paint loop on the main thread at the very moment the text arrives, so
  the text rides a running refresh and a hot CPU. With the steps the page idles
  between 20 Hz steps and the text pays the normal wake-up, like the still page.
- **CPU-clock evidence.** Send → output DOM, which is pure script before any
  paint, is 0.6–1.0 ms in busy sends against 3.3–3.9 in quiet ones, within the
  same run. The run medians follow client CPU monotonically: `off` 80 % 7.7 <
  `none` 57 % 9.3 < `step` 39 % 11.9 ≈ `still` 13 % 11.8. The machine is on
  `balanced`, governor `powersave`, EPP `balance_performance` (the `.txt`
  headers). This is the same "busier is faster" as stage 97's halving on
  `performance`.
- **Why `off` draws 17 W / 80 %.** The right-track bursts are longer and more
  frequent in `off` (52–54 episodes of about 470 ms and 980 commits), not the
  slides (F3).

**Does the rule forbid it?** Yes. The rule is about medians, and the `none`
speed-up is bought with an ASAP spin (13 W against 8.4 W in the sends phase).
That makes the step, in this browser, a change that "only saves watts", and
such a change "must not cost the text anything measurable". Either reading
forbids it. The mechanism changes the wording, not the verdict. Write "under
`frame_rate` 0 the unstepped slides are a 200 ms spin that happens to carry the
text out about 3 ms sooner (at about +4.6 W while they run). Stepping returns
the text to the page's floor (11.9 against still 11.8)", not "stepping costs
2.5 ms".

**Cheap extra checks (none needed for the decision):**
- (a) The stratification above, offline and free: put it in the stage file.
- (b) One `frame_rate` 0 none/step pair on `performance`. If the gap shrinks
  below 1 ms, it is the power state.
- (c) Find the right-track mover (goal 2 / M56) before quoting any Gecko
  `stats` figure in the report.

## F6. The decision: sound, with one change to the gate

- **Chromium.** Faster text by the first rule, watts level (sends phase 3.45 /
  3.63 against 3.66 / 3.56 W; CPU 15 against 16 %), and slowest tenth better.
  Invisible by the owner's approval of 20 Hz for the slides. Build.
- **Gecko.** Not built: undetermined in default Firefox, and forbidden under
  `frame_rate` 0 (F5). Consistent with "when unsure, don't build".
- **The gate.** `!/\bGecko\/\d/` (`glassBlurCheap`, Env.cpu) is true for
  **WebKit** too: Safari, and every iOS browser including Chrome (CriOS). The
  step would then reach an engine that was never measured, where transform /
  opacity Web Animations run in Core Animation and the hold mechanism is
  unknown. Prefer a positive Blink test (e.g. `/\b(Chrome|Chromium)\/\d/`
  without `CriOS`), or else state in the ADR that WebKit gets the step
  unmeasured. In either case, test the predicate on real user-agent strings.
- **ADR.** Record it as a per-engine exception to ADR 0198 ("stepping in every
  browser"): the first stepped animation that Gecko does not step, and why.

## F7. The final series: adequate in shape, with these conditions

The plan (stage file, method step 2) says six runs a side for default Firefox
and four for `frame_rate` 0; the proposal has two a side. That is acceptable
**only** because in Gecko the code path is unchanged (r9 F2's argument), and the
proof must then be the verify, not the medians. What the series must show:

1. `git diff bench/100-main bench/100-feat -- src` contains the gated
   `quietStep(...)` calls and the predicate, nothing else.
2. **Chromium, four runs a side, ABBA by build, `stats` and `still`.** `stats`
   feat − main about −14, different by r9. The slowest tenth not worse by
   more than 2 ms (expected −15 or better). `still` level (|Δ| < 1 or within
   spreads). Package watts at rest and in the sends phase within +3 W, and
   client CPU within one core (expected level).
3. **Verify without the trial code.** `__wcTrial100` will not exist on either
   build. Use `__wcQuiet.adopts()`, which must be about 165 on Chromium feat and
   0 on main and on every Gecko feat run. Also use the `st` block's `count`,
   `rows` and `overOut`, and a `getAnimations()` play-state sample of the
   pane's animations.
4. **Gecko, two a side (default and `frame_rate` 0, `stats`).** Feat adopts 0,
   and the slides on the browser's clock. Pre-register the reading. The arms
   are mixtures (F3), so a ≥ 1 ms move with identical code is noise. Rerun that
   client two more a side before saying anything, and the verdict rests on the
   code path.
5. The same bench and tools on both builds (`WC_KILLS`, lead 530, gap 700),
   `balanced`, mains, unlocked, with the block notes as in M55. The prediction
   file comes before the first run.

## F8. Wording for the report

- Chromium: "a reply that arrives while the kill's slide-ins run is shown about
  14 ms later (28 against 14.5). With the slides in 20 Hz steps, as the timers'
  pulse and the group bars already are, the hold is gone (14.4). A kill's own
  text is never affected, only text in the 200 ms after the kill is counted."
- Firefox: "the Statistics pane's update itself costs Firefox about 7 ms of main
  thread right when it lands. The slide-ins add a few ms, which stepping does
  not reliably take back, so Firefox keeps the browser's own animation." Do not
  quote the 28.7 / 30.2 / 34.3 as the pane's cost until F3's mover is
  explained.
- `frame_rate` 0: as in F5, "stepping returns the text to the page's floor".
  Do not write "costs 2.5 ms" without the mechanism.
- In the stage file, replace "(unexplained)" for the 17 W `off` with F3's
  right-track bursts.
