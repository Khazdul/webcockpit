# Method review, stage 97 (M38, lead 1's decision, M39, M40), 2026-12-07

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s97/` (m38*, m39-*, m39x-*, m40*,
m40b-*), the two dists, the diff (`aac5c41b`, `da6cc18d`,
`bench/97-main..bench/97-feat`) and `trial/97q`'s stepper, with r7's
helpers (`scripts/r7/lib.mjs`, `runs.mjs`, `cells.mjs`) and scripts of my
own (`scripts/r8m/`: `ff.mjs`, `perm.mjs`, `grouptext.mjs`, `m40.py`,
`pulse-steps.py`). The glass figures were recomputed with `trial/97`'s
`glass-table.mjs` over the stored `.glass.txt` files. No browser, bench,
build or dev server was started (a series was running beside this review).

Every cell of the M39 and M40 tables reproduces to 0.1–0.3 ms and 0.1 W;
the M38 table reproduces exactly. The problems are in a few sentences and
one figure, and in what the M40 runs hold that the stage did not read.

## Verdicts

1. **M39, Chromium's night on the placeholders: PASS with notes.** The
   builds differ only by the change (checked in the dists, F1); every run
   is valid; the counters show the path the code says (Chromium's night 1
   page frame of 769–910 on feat, 529–561 on main). Chromium gains as
   predicted, unprompted and typed, and its watts are level or lower. The
   default Firefox gap (+0.95 ms on run means, +1.7 on the median of run
   medians, +1.1 on pooled replies) is not separable from noise with four
   runs a side (F2), and the code path for Firefox is provably the same
   (F1). The rule's "1 ms" is below what 4 × 4 runs of default Firefox at
   night can resolve; the decision rests on the code, and the text should
   say so (F2).
2. **M38 and lead 1: "closed by the rules" is defensible only as "not
   decided; the default (ADR 0196) kept"** — the rules' "when unsure,
   don't build". The sentence "the timer cannot be what the owner sees on
   battery" is not shown (F3): it rests on `power-saver` standing for the
   owner's battery, which nobody checked, and one of the four 'frames'
   runs is from the period the stage itself calls invalid. The owner can
   settle which clock his battery takes in ten seconds (F3). One power-saver
   watt figure is from a block that disagrees with the next by 3–5 W (F4).
3. **M40: the watts are sound; "not built, a proposal" is right. PASS with
   notes.** Two runs per state, 60 s idle windows, spreads 0.0–0.4 W, the
   states confirmed by the verify fields (pulsing 4, stepper ticks 2,239–2,252
   at 20 Hz, group updates seen 658–670). Three things must change:
   the pulse's step at 20 Hz is up to 0.086 of opacity, not 0.05 (F5); the
   group runs' text *can* be read, and it shows that the group stepper takes
   `frame_rate` 0's text from 6.3–6.5 back to the still page's 10.8–11.5,
   and that default Firefox holds the text 29–31 ms during a fight (F6);
   Chromium was not run in any M40 state (F7).

## Must fix before anything is built or reported

### F1. The builds and the Firefox code path (M39): confirmed

- `dist-m97b` and `dist-f97b`, with the 8-character asset hashes
  normalised, differ in two files only: `build-info.js` (88b13a47 against
  d163541e: the bench commits are recorded in the dist, r7 check 2 met) and
  `weather.worker.js` (131,634 against 131,651 bytes: the ternary).
- The change is one condition in `present`:
  `this.contentRate > (this.env!.cpu ? PAGE_MAX_FPS : PAGE_MAX_FPS_GPU)`.
  With `env.cpu` true it is the old comparison against the same constant
  (15). `env.cpu` is `!glassBlurCheap(navigator.userAgent)`, set once at
  `init`; `present` runs only after `init` (the `env!` is safe).
- The counters agree: default Firefox ends every run on the page path with
  460–487 page frames of 830–856 and the same rates on both builds
  (`{"12":484,"30":138–139,"60":208}` in four runs, two per build: the
  seeded sky is the same picture for picture); `frame_rate` 0 449–544.
  The stage's "449–561" for Firefox includes Chromium-on-main's 561; say
  449–544.
- Not in the ADR addendum: fog and anything else that draws at `FPS_SLOW`
  (`fog.ts`, `body.ts`, `weather.ts`) also leaves the page path on Chromium.
  That is the state before ADR 0195 (ADR 0194's threshold), so harmless,
  but the addendum says "no special case for night" and then names only
  night and the cloudy day: add "and every other `FPS_SLOW` content (fog)".

### F2. Default Firefox at night (M39): noise, but the 1 ms rule cannot be checked by these runs

Per run (rule W; `ff.mjs`):

| | run medians | p25–p75 | write (send → output DOM) | write → W |
|---|---|---|---|---|
| main | 18.1, 18.0, 19.1, 21.9 | 14.1–26.3 | 3.1–4.1 | 15.1, 15.3, 15.1, 18.1 |
| feat | 19.8, 20.2, 20.6, 20.4 | 15.0–25.7 | 3.8–4.2 | 16.1–16.9 |

- Pooled replies: median 19.3 → 20.3, mean 19.7 → 20.5, p90 28.6 → 28.8.
- Exact permutation test over the 8 runs (70 splits, `perm.mjs`):
  mean of run medians +0.95, one-sided p = 0.17; median of run medians
  +1.69, p = 0.07; pooled median +1.07, p = 0.07 (the smallest p four
  against four can reach is 0.014; Chromium's unprompted gain reaches it on
  every statistic). Slow tenth −0.1, p = 0.57.
- A single run's median has a bootstrap SD of 0.8–1.4 ms in this state
  (the text waits for a vsync tick: the per-reply spread is a 17 ms window),
  so a 4 × 4 mean difference has an SD of about 0.75 ms and a 95 % band of
  about ±1.5 ms. The rule's 1 ms is inside the method's noise for default
  Firefox at night.
- Main's own history on the same Firefox path: M37 f n 19.8, 19.6
  (`s96/m37-f-r*-n`); M31n/M36 page path 19.0, 19.0, 20.3, 19.9 (r7). Ten
  runs 18.0–21.9, mean 19.5; feat's four (19.8–20.6) sit inside.
- The write and the lag after it have the same distribution on both
  builds; nothing points at a mechanism, and the code gives none (F1).
- M39x was added after r1/r2 showed the gap (data-dependent extension).
  It is reported over all runs, BAAB, and it shrank the gap, so no harm
  here; but the stage then quotes the statistic that passes (means)
  beside one that does not (median of medians) without saying which the
  rule uses.

**What to change.** The stage's "Read as the run-to-run spread of default
Firefox at night, not the change" → "Not separable from run-to-run noise
(permutation p 0.07–0.17; a run median's own SD about 1 ms; feat inside
main's ten earlier runs, 18.0–21.9); the 1 ms rule cannot be resolved for
default Firefox with four runs a side; it passes because the code path is
the same (dist diff: the worker's condition only, `env.cpu` true)". For the
final series: decide the rule's statistic in advance (pooled replies'
median, or the mean of run medians), and give default Firefox at least six
runs a side where a 1 ms verdict is wanted.

Also note: Chromium's weather-off reference (code identical on both builds)
moved its slow tenth +1.1 to +1.3 (19.0, 19.0 → 20.1, 20.3): a yardstick
for the noise of Chromium's slow tenth, under the rule's 2 ms.

### F3. Lead 1: what the proxy shows and what it does not

The clock test (`data-wc-balloon-clock` in the verify lines; the test runs
at each launch onto an empty sky, and start and end agree in every run):

| auto runs (`trial/97` = main's clock) | 'frames' | 'timer' |
|---|---|---|
| `power-saver` | m38-t r1 22:41, m38-t r2 22:51, m38b-t r1 23:34, **m38b-t r2 23:50** | — |
| `balanced` | m38-t r1 22:45 (56.9 W) | m38-val 22:26, m38-t r2 22:57, m38b-t r1 23:44, m38b-t r2 23:59 |

- "'frames' in 4 of 4" → "3 of 3 in the valid period, a fourth after
  23:45". The result is still clear.
- What it does not show: that the owner's battery behaves like
  `power-saver`. On battery the profile is whatever the owner left
  (normally `balanced`, perhaps with a lower EPP), not necessarily the
  `power-saver` cap; on `balanced` the test says 'timer' in 4 of 5. So
  "the timer cannot be what the owner sees on battery" is a hypothesis
  with its premise unchecked. Write it conditionally ("if his battery
  behaves like `power-saver`, …").
- The glass recorder on `power-saver` saw 21–26 new places a second for
  every build (timer 21, compositor 25–26; 688–783 frames in a 45 s idle
  window, against 1,750–1,790 on `balanced`). The table's 88–99 % "bad" is
  the recorder's limit, as the stage says. One hint survives: the timer,
  forced on `power-saver`, made 43 pictures a second in the sends phase
  against 130–222 for the compositor flight; if the owner's battery ever
  takes the timer, it cannot step 60 times a second there.
- `balanced`, the clean runs: timer 18.3 (val), 11.9 (forced), 11.4 (auto)
  % bad; compositor 0.6 (val), 0.4 (m97), 7.6 (t97, 23:40). One run per
  arm and build; the direction is clear, the size is "about 10–18 against
  0.4–8".

**What the owner should be told** (closing report):
1. Whether the timer makes his battery flight worse is not answered: the
   recorder cannot see under the `power-saver` cap, and `power-saver` is
   only a stand-in for his battery.
2. On `power-saver` the cockpit does not choose the timer at all, and every
   build, default Firefox too, is choppy there (Firefox cannot keep up).
3. On mains the timer is measurably less even than the compositor flight
   (about 10–18 % of moving refreshes against under 1–8 %), below his eye;
   it saves about 35 W while balloons fly (`frame_rate` 0 only).
4. **A ten-second check settles (2) for his machine:** on battery, with a
   balloon flying in the `frame_rate` 0 Firefox, look at `<html>` in the
   inspector: `data-wc-balloon-clock="frames"` means the timer is not
   involved in what he sees; `"timer"` means it may be, and lead 1 reopens
   with his eye as the test.
5. His choice: keep ADR 0196, or turn it off (50 W while balloons fly).

### F4. M38's watts on `power-saver` drift between blocks; the validity cut is a guess

The same states, 30–60 minutes apart, sends phase (`glass-table.mjs`):

| `power-saver` | m38 (22:39–23:01) | m38b r1 (23:31–23:37) |
|---|---|---|
| compositor flight (`frame_rate` 0), W / pictures/s | 16.3–17.5 / 206–222 | 11.4–13.8 / 130–179 |
| default Firefox | 8.6–9.2 / 59 | 8.9 / 53–58 |

The compositor flight lost a third of its pictures and 3–5 W between the
blocks. Either the Hyprland sessions were already slowing the compositor
before 23:45 (m38's recorder ran from 22:27), or the fixed recorder of
m38b took a share of the capped package. The 23:45 cut is not measured.
Nothing in the verdict depends on it (the proxy is unreadable either way),
but "the compositor flight costs only 16–17.5 W there" → "11–17.5 W (two
blocks disagree)". M39 and M40 are clear of it: their references agree
with stage 96's in ms (Chromium weather off 13.9–14.5 against 13.8–14.2;
tt++ 7.2–9.4 against 7.3–9.2) and read 0.6–1 W lower in watts (night,
cooler): compare watts within a block only.

### F5. M40, the pulse at 20 Hz: the step is up to 0.086, not 0.05

`timers.css` 304–335: opacity 1 ↔ 0.3 (fill, ring) and 1 ↔ 0.35 plus a
drop-shadow of 0.18 em ↔ none (icon), 1.4 s `ease-in-out`, so two 0.7 s
segments each eased. "At most about 0.05" is the linear average step. The
eased curve's steepest slope is 1.72 times that (`pulse-steps.py`):

| stepped at | fill / ring | icon opacity | icon glow blur |
|---|---|---|---|
| 60 Hz (the compositor's) | 0.029 | 0.027 | 0.007 em |
| 30 Hz | 0.057 | 0.053 | 0.015 em |
| **20 Hz** | **0.086** | **0.080** | **0.022 em** |
| 10 Hz | 0.170 | 0.158 | 0.044 em |

- An 8–9 % opacity step of a coloured fill on a dark ground, 20 times a
  second, in the middle of each fade: probably unremarkable in the corner
  of the eye during play, but above a luminance step one can see when
  looking at it. "Plausibly invisible" is not "invisible": the eye check
  the stage asks for is needed, and 30 Hz (half the step) is the fallback
  to offer if 20 Hz shows.
- The prototype's quantiser (`Math.floor(performance.now() / ms) * ms` from
  a `setInterval(ms)`) repeats or skips a quantum when the interval's
  phase sits near a boundary: a double step (0.17 at 20 Hz) now and then.
  The build should step from a drift-corrected clock (ADR 0196's) and
  keep each pulse's own phase (the prototype puts all four in step, a
  visible jump at the switch).
- Watts and text hold: `frame_rate` 0 pulse 48.4, 48.8 → 4.3, 4.2 W
  (timers counting without the pulse 2.6, 2.5); text 12.5, 12.5 →
  12.2, 11.6 (the pulse's own reading is a busy main thread: write 6.5–6.6
  ms after the send).

### F6. M40, the group runs: the text can be read, and it changes two conclusions

The group runs' per-send marks are misaligned (the group writes add DOM
marks: 236–243 marks for 80 sends). Matched by time instead (for each send,
the first output-DOM mark after it; `grouptext.mjs`; it reproduces the
still state's 11.8 / 13.9 exactly):

| | `frame_rate` 0 | default Firefox |
|---|---|---|
| still | 11.8 / 14 | 12.5 / 15 (M40b 11.6, 11.8) |
| group, fills' transition (main) | **6.3, 6.5 / 9** (write 0.9–1.2 ms) | **29.2, 29.7, 29.2, 30.9 / 36–38** |
| group, stepped 20 Hz (`q-gp:50`) | **10.8, 11.5 / 14–15** | **24.3, 24.6 / 34–36** |
| group, no transition | 12.1, 11.9 / 15 | — |

- **`frame_rate` 0:** main's group state reads 6.3–6.5 ms because the
  processor is kept busy at 3 cores (the write comes 0.9–1.2 ms after the
  send, 3.0 when still), M35's effect (r7 F6: a fact of the run, not a
  gain). The stepper takes the text back to the still page's level
  (+4.6 ms against main's group state). Read literally, "no change makes
  any browser's median worse by 1 ms" forbids the fix; read with r7 F6 and
  ADR 0196's precedent (balloons 51 → 20 W, the text reported "in time"),
  the baseline is the still page and the fix is level. The rule's reading
  is the owner's to confirm; the stage must state it rather than "not
  read". (The early-pick risk is small: whole-window commits from group
  updates come about 3 a second; the lag after the write is 4.2–5.0 ms at
  p5–p50.)
- **Default Firefox:** a fight with a group mate holds the text
  **29–31 ms** (12 still): the pulse's finding again, missing from the
  stage ("The group: +2.4 W, stepping saves nothing"). Stepping at 20 Hz
  takes it to 24.3–24.6 (−5 ms), at the same watts (4.3 W) and 38 % CPU.
  By "faster text first", that is a reason to step in default Firefox too,
  not only in 'asap'.
- 3 updates a second keep the transition running all the time (3 × 0.4
  s); a real fight's rate decides how much of the time this applies. Say
  so beside both figures.

### F7. M40 has no Chromium

No state was run in Chromium. r7 F4 found Chromium's text held 30–48 ms
(S3) by a moving dot, and both the pulse (opacity, a filter) and the
fills (transform transitions) are such animations. Before the report says
anything about the pulse or the group in Chromium, and before "step
everywhere" is chosen (F6), run still, pulse, pulse stepped, group, group
stepped in Chromium, two runs each, with `grouptext.mjs`-style matching.

## Smaller points

- M39's table header says "Chromium rule S2"; S2 and S3 agree within 0.2
  ms in every M39 run, so either name holds; say "S2 (= S3 here)".
- M39 runs: all 40 valid (`locked=no`, `bat=Full`, `balanced`, start and
  end; no INVALID; flags the same; no send without a commit). Load 0.26–
  1.71 at the run starts, not "1.4–1.5" (that was the first). Busiest other
  process up to `claude` 13 % once (m39x-f r3, before tt++).
- M40 runs: valid; the 18 INVALID lines are all the Character card's stone
  count (explained by the stage). Loads of 3.0–3.8 at a start follow a
  45–50 W run (the previous run's load); the idle windows begin 1.5 minutes
  later and their two-run spreads stay ≤ 0.4 W.
- M40's `frame_rate` 0 still page draws 9–20 pictures a second while idle
  (default Firefox 0.4) at 2.3–2.7 W: harmless, but the baseline is not a
  silent page; say so if "a still page" is quoted in W.
- Four timers counting (1 Hz): text 12.6, 12.9 against still 11.8, 11.9
  (+0.8–1.0 in both runs): main's state, not a change, but the report
  should not call the Timers pane free for the text without a check.
- The caret blink is off in every bench run; with blink on (a 500 ms
  timer, ADR 0044) it is a playing state the inventory did not measure.

## Sentences the data does not support

1. Lead 1 closed: "so the timer cannot be what the owner sees on battery"
   (F3: conditional on `power-saver` ≈ battery).
2. M38: "'frames' in 4 of 4 runs" (F3: 3 of 3 valid, one after 23:45);
   "the compositor flight costs only 16–17.5 W there" (F4: 11–17.5).
3. M39: "Read as the run-to-run spread of default Firefox at night, not
   the change" as the reason it passes (F2: noise not excluded, rule not
   resolvable; it passes on the code path).
4. M40: "at 20 Hz a step is at most about 0.05 of opacity" (F5: 0.086).
5. M40: group "text not read¹ … not cheap to separate" and "The group:
   +2.4 W, stepping saves nothing" for default Firefox (F6: 29–31 ms held,
   −5 ms stepped).

## What may be said

- Chromium's night is back on the placeholders: unprompted median −0.8 to
  −3.4 ms (pooled 16.2 → 13.9), slow tenth 24–27 → 18–19, level with the
  weather off; typed −0.4 to −2.0, slow tenth 30 → 26–27; package −0.1 to
  −0.5 W, client CPU −4 points. Firefox is unchanged by construction
  (`frame_rate` 0 within 0.3 ms; default Firefox within its noise).
- On `balanced` the balloon timer is less even than the compositor flight;
  under the `power-saver` cap the cockpit does not use the timer; whether
  the owner's battery does is open and checkable.
- Under `frame_rate` 0 a pulsing timer costs about 46 W and a group fight
  about 44 W; stepping either from a 20 Hz timer brings it to 4–6 W with
  the text at the still page's level.
- In default Firefox a pulsing timer or a group fight holds the text 29–31
  ms (12 still); stepping at 20 Hz gives 24–26.

## What may not be said yet

- That the 20 Hz pulse or the stepped fills are invisible; anything about
  either in Chromium; that the timer is or is not behind the owner's
  battery choppiness.

## Checks before the build agent and the final series

1. The owner's ten-second check on battery (F3, item 4).
2. The eye check of the pulse at 20 Hz and 30 Hz and of the stepped fills
   (a short capture beside the CSS one), with a drift-corrected stepper.
3. Chromium in M40's states (F7).
4. The group text with time-matched marks in the bench reader (F6), and
   the owner's reading of the 1 ms rule against a keep-awake baseline.
5. In the final series: the rule's statistic fixed in advance, at least six
   runs a side for default Firefox where a 1 ms verdict is wanted (F2).
