# Method review, stage 94 (M11–M18), 2026-12-05

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s94/` (m11–m18b, d17, crprobe-u/-c;
445 block runs and 16 probe runs) with scripts of my own, not taken from the stage file, from
`r7text.mjs` or from the `-r7.txt` / `-s3.txt` tables. Stage 93's dumps
(`s93/m7`, `s93/m9`) were read for comparison. No browser, bench or build
was started; nothing but this file was written in the repo.

Scripts: I was told to edit nothing but this report, so they are outside
the repo, in
`/tmp/claude-1000/s/275474709478/scratchpad/r5/` (a session directory that
a reboot clears; copy them to `review/scripts/` as `r9*.mjs` if they
should be kept): `lib.mjs` (helpers, written apart from `r7text`),
`runs.mjs` (every run of a block in time order with its state line, flags
and S2/S3), `tab.mjs` (by state), `verify.mjs` (flags against the verify
lines), `seq.mjs`, `clag.mjs`, `single.mjs`, `kinds.mjs`, `wrule.mjs`
(the weather question), `pre.mjs` (commits between the key and the
reply), `kitty.mjs` (every kitty run of the day).

`r7text.mjs` again computes what it says: my S2 medians and p90 equal
`m17-r7.json` in every run sampled (14 of 74, largest difference 0.02 ms).

## Verdicts

1. **M11, "the frequency side, not deep idle states": holds with a
   caveat.** The states were what the names say in all 76 runs. "Not C6
   and deeper" is shown. "Frequency" is by elimination: no frequency was
   read, and M13's own look saw none rise on the other processors.
2. **M12/M13, busy time, the threshold, the burst: holds with caveats.**
   Flags verified active in all 106 browser runs; same scene, shuffled
   order, two runs; replicated in three blocks. The threshold is between
   a worker busy 30 % and 40 % of the time, not "near 45 %" (that reading
   includes the browser's own 10 %). 2.5 J per command is measured, for a
   single key or a short command only. **Every run used the
   cross-origin-isolated variant of the worker; the deployed site would
   run another one that was never measured.**
3. **M14, deferred echo: holds.** The commit measured is the one paint
   that holds echo and reply; the comparison with "none" is like for like.
4. **M15/M16/M17w, the weather: does not hold as written; the question
   cannot be settled from the dumps, and what they show leans against
   it.** If the text is in the second commit, default Firefox with the
   weather capped is at 33–35 ms, not 10: the worst state, not the best.
   The same doubt covers every Firefox figure with the weather on in
   stage 94 **and in stage 93 (reviewed in r4)**. No weather-off row is
   affected.
5. **M17, the owner's table: the cells hold (weather off); three
   sentences of the reading do not.** One kitty run of 80 is good to
   about ±1.5 ms; against the day's 27 kitty runs pooled, differences of
   1 ms and more can be told. Chromium is not ahead of the terminal for
   the macro key.
6. **M18 and the Chromium probes: hold.** `cr-layers` about 1 ms and the
   slow tenth; the other three nothing; the caret's 1.65 commits a second
   gone with `caret-animation: manual`. The trace's budget was not
   re-derived.
7. **General: holds with caveats.** No INVALID, no drift, no order
   effect, profile and state lines right in every run. "At rest" is not
   checked by the series; by the watts it holds except two runs of M14a.
8. **Figures and sentences that disagree with the data:** listed under
   question 8 (eleven items).

## Must fix before anything is called an improvement

### F1. Which commit holds the text when the weather's layers are on

What the dumps show (`seq.mjs`, `kinds.mjs`, `clag.mjs`, `single.mjs`,
`wrule.mjs`; default Firefox, weather on, `wx-cap:0.2`, four runs of 79
replies, M16a and M17w):

- A reply gives a commit that damages the content area
  (`0,170,3456,1944`, "C") at 9.9 ms and one that damages the whole
  window (`0,0,3456,2114`, "W") at 33–35 ms (median of the gap 24.6 ms;
  with `frame_rate` 0 the gap is 11.2–11.4 ms from the median to the
  slowest tenth, as if fixed).
- **Every reply has exactly one W commit, and no W commit occurs anywhere
  else in the run** (79 of 79 replies in each of the four runs; d17's
  text-only run 38 of 39). C commits occur after replies (73–78 of 79)
  and also with no reply at all (38–46 per run in 11–14 groups: the
  sky's own pictures).
- With the weather off the text's commit is a W commit in 1263 of 1305
  replies (15 runs pooled), and there is one commit per reply in 1293 of
  them. So W is the mark of the page's own text paint, and with the
  weather on that mark still comes once per reply, 24 ms after the C.
- That W comes when the text's commit came before ADR 0190: 33.3–35.1 ms
  now, 31.8 ms then (`s93/m7/M7_r1_firefox_ut_base`, the only commit of
  each reply). ADR 0190 names the mechanism for a placeholder of a
  worker's canvas: "every paint of the page sends an update for the
  canvas over the image bridge, which makes the compositor run its one
  immediate composite too early, and the real one waits for a cold
  vsync". The same ADR says the weather keeps its two placeholder
  canvases. An early composite caused by the canvases' update would
  damage the canvases' rectangle: the content area, which is the C.
- **When no C commit comes and the compositor is cold** (no commit for
  250 ms before the reply; 7 replies in the `wx-cap` runs), the reply's
  only commit, which must hold the text, is at 35.3, 36.7, 44.8, 38.6,
  38.0, 33.8 and 19.6 ms. On a still page the same case is at 11.8 ms
  (1170 replies). So with the weather's layers on, the text's paint can
  take the pre-ADR-0190 time; that much is in the data.
- The C follows the output's DOM mark sooner than a text commit does on
  a still page: 5.8 ms (median; slowest tenth 6.8) against 8.1 (fastest
  tenth 6.1). One in ten comes within 4.2 ms of the mark, a few within 2, where no text commit
  ever came (r4: none under 3.6 ms).

For the stage's reading: the C follows the DOM write by 5–6 ms in a reply
where the sky draws nothing; and the first two replies of every
weather-off run are single commits with content-area damage, 6.9 ms
after the mark (30 replies), so a text paint can carry that damage.

Verdict: the damage rectangles cannot tell which of the two holds the
text, and rule S3 takes the first by construction. The count of W
commits, the timing against ADR 0190 and the seven single-commit replies
all point to the second. I would not bet on the first.

What it changes if the text is in the W commit (rule W = the first
whole-window commit at least 3.6 ms after the DOM mark; with the weather
off it equals S3 in every reply of every run):

| Default Firefox, unprompted text | S3 (stage file) | rule W |
|---|---|---|
| weather off | 12.1–12.2 / 15.7–17.6 | the same |
| weather on (M15, M17w) | 13.2–15.6 / 28–30 | 23.0–24.2 / 32–34 |
| `wx-cap:3` | 15.9–16.1 / 28–29 | 23.6–23.7 / 32 |
| `wx-cap:1` (M15, M16a) | 10.0–10.4 / 22–28 | 29.7–31.5 / 37–39 |
| `wx-cap:0.2` (M16a, M17w) | 9.9–10.2 / 13–20 | 33.3–35.1 / 38.5–39 |
| macro key, weather on, P (M17w) | 7.8–10.2 / 19–21 | 14.9–15.3 / 23–24 |
| macro key, `wx-cap:0.2` + P | 5.8–6.8 / 13–16 | 16.5–17.1 / 23–24 |
| `frame_rate` 0, weather on, any rate | 9.6–10.1 / 12–13 | 19.7–21.1 / 23–27 |

Under rule W the order turns round: the less the sky draws, the later
the text (a cold compositor), the weather costs default Firefox 11 ms
and not 3, `frame_rate` 0 loses 8–9 ms to the weather instead of gaining
2, and P on the default page gives 23 → 15, not 22 → 8–10.

Stage 93's weather rows (r4, rule S3) carry the same doubt. From
`s93/m9`, S3 against rule W, typical: `ff.clear.text.own` 14.7–14.8
against 19.9–24.1; `ff.clear.map.own` 16.5–17.5 against 22.5–22.9;
`ff.rain.text.own` 16.6–18.6 against 19.5–20.7; `ff.clear.text.cmd`
24.7–25.0 against 26.2–26.4; `ffs.clear.text.own` 9.4–9.9 against
18.3–20.9; `ffs.clear.map.own` 11.7–11.8 against 22.9–23.3;
`ffs.clear.text.cmd` 8.8 against 13.0–15.6; `ffs.rain.text.own` 8.1–9.9
against 13.0–15.9. r4 called the later commit "a hard upper bound only"
and argued from the lag after the DOM mark; it did not weigh ADR 0190's
early composite. r4's sentence "with the setting, text came 2 to 3 ms
sooner with the weather on" and its row "at most 2 behind tt++" rest on
the first commit.

Not affected: every weather-off row of stages 93 and 94 (one covering
commit per reply in 99 %; the other 1 % are a W followed 30–58 ms later
by the map's area, and S2 takes the W). The after-command rows with the
weather off (one covering commit after the reply's mark in 76–79 of 79).
`rafworker:canvas` and `:draw` (an invisible 1 px placeholder; one W per
reply as none). Chromium: its capped rows are safe (the sky draws once
in 1–5 s; no pair of commits per reply); its default-rate rows keep r4's
caveat.

**The check that settles it** (none needs new tooling beyond one
option; the weather on at `wx-cap:0.2`, default Firefox, 40–80 replies):

1. *The weather's canvases moved off the output pane* (`WC_CSS`, e.g.
   both `.wc-weather-layer` clipped to a strip that does not touch
   `.wc-output`). This is the inference ADR 0190 rested on: a commit
   whose damage does not reach the pane cannot hold the text. If the
   early commit's damage shrinks to the strip (or the commit vanishes)
   and the only pane-covering commit is the W at 30–35 ms, the text is
   in the W. If a pane-covering commit still comes at 10 ms, it is in
   the first. One run each way; damage only, the bench as it is.
2. *The page's own paint event.* The bench already listens for
   `MozAfterPaint` and stores time, transaction id and rectangle
   (`commit-bench.mjs:667`), but the dumps have no `marks.paint`: the
   event does not reach content without the pref. Run with
   `WC_PREFS={"dom.send_after_paint_to_content":true}`. As far as I know
   Gecko, the event for a transaction fires after the compositor has
   composited it, so the first event covering the pane after the DOM
   mark should fall just after the C or just after the W. Controls that
   prove the readout: weather off (must fall after the 12 ms commit) and
   `s93/dist-base` (must fall after the 32 ms one). Check that S3 and
   rule W read as without the pref.
3. *A Gecko profile* of one run (`WC_PROFILE`, threads Compositor,
   Renderer, WRSceneBuilder already in the bench's default filter): is
   the display list's scene built before the first composite or between
   the two? This is how ADR 0190's mechanism was read. Profiling slows
   the run; read the order, not the times.
4. *Pixels*, if 1–3 disagree: a recording of the output (obs) while the
   bench sends. The two commits are 24 ms apart, so they fall in
   different refresh periods for nearly every reply: per reply, is the
   first changed frame of the pane the one after the C's time or the one
   after the W's? Needs the recording's frame times on the bench's
   clock to within a few ms; `grim` alone cannot time a frame.

Falsified (text in the first commit) if: check 1 shows a pane-covering
commit at 10 ms with the canvases off the pane, and check 2 puts the
paint event before the W. Confirmed (text in the W) if check 1 leaves
only the W over the pane.

Until one of these is done: no figure for default Firefox or
`frame_rate` 0 with the weather on may be printed as one number; print
the range S3 – rule W (the table above), and say which commit holds the
text is not known. "The best state", "2 ms sooner than with the weather
off", "the weather's layers give 2 ms", "three pictures a second is the
worst rate" and "with `frame_rate` 0 the weather makes text sooner" are
withdrawn, in the stage file and in stage 93's report data. Nothing
about capping the weather is built.

### F2. The keep-awake worker was measured only where the site is not

All 328 browser runs with a trial build read `crossOriginIsolated: true`
(`vite preview` sends COOP/COEP). The variant strings in the verify
lines: `duty`: "blocking (never yields), sleep=Atomics.wait;
wait=shared-sab; clockRes=0.0200ms" (Chromium 0.0050); `burst`:
"idle=Atomics.wait; trigger=shared deadline + Atomics.notify; busy=duty
1000/2000 us, sleep=Atomics.wait". On a page that is not isolated the
code takes its other path (`trial-awake.ts:190`,
`trial-awake.worker.ts:148`): trigger by `postMessage`, sleep by
`setTimeout`, 5 ms slices, a clock of 1 ms in Firefox (0.1 in Chromium).

- A nested `setTimeout` is clamped (4 ms in the HTML rule), so "1 ms
  busy, 1 ms asleep" may become 1 busy in 5: a fifth, which M12 showed
  gives nothing. The threshold is sharp (30 % nothing, 40 % all), so
  which side the other path lands on cannot be guessed.
- A busy loop timed by a 1 ms clock is 0–2 ms long, not 0.5 or 1.
- The burst's start goes through the worker's event loop instead of a
  futex wake: a delay of unknown size inside a 45 ms lead.

So P and P+ as measured are results for an isolated page. Either the
site is served isolated (a deployment decision with its own effects), or
the non-isolated path is measured before anything is promised. The
`defer-*`, `cr-*`, `caret-manual` and `wx-*` flags do not depend on
isolation.

### F3. Three sentences of M17's reading

- "With P alone the macro key is ahead of the terminal in all three
  browsers." Chromium is 9.5–9.8 / 14–15 (M14b 9.7–10.1) against tt++
  7.3–9.1 / 12–13 (the day's 14 runs pooled: 8.4 / 12.8): **1 to 1.5 ms
  behind**. True for Firefox and `frame_rate` 0 only.
- "With P+ every scene but one is at or ahead of tt++ … in Firefox."
  P+ was run in three scenes (unprompted text, unprompted room, macro
  key); the typed scenes have P only. Default Firefox is behind in two:
  typed text 14.0–14.3 against 8.4, **and typed room 14.4–14.5 against
  11.6–12.9** (2 behind).
- "Chromium is within 1–2 ms of it or ahead." Typed text with P is
  11.6–12.1 against 8.4: 3 to 4 behind. Macro key with P+ 10.2–10.3: 2
  behind. Unprompted text 9.1–9.3 against 7.8: 1.4 behind. Level for the
  typed room (12.1–12.2 against 11.6–12.9), 1 ahead for the unprompted
  room (9.8–9.9 against 10.5–11.7).

And the whole table is for the weather off. The default page has the
weather on; what P gives there depends on F1.

## Per question

### 1. M11

`runs.mjs m11`. All 76 runs: `locked=no`, `ws=9`, mains (`Charging`
until 13:04, then `Full`; no step in the figures there).

| State | runs | `profile` / `epp` / `platform` | `dma` | deep idle entries during a run | package W |
|---|---|---|---|---|---|
| `bal` | 28 | balanced / balance_performance / balanced | free | 167 000–337 000 | 2.4–4.6 |
| `bal-c1` | 16 | the same | 100 | **0 in all 16** (the counter stands at 461920426 through the segment) | 3.3–5.3 |
| `perf` | 16 | performance / performance / performance | free | 158 000–319 000 | 3.4–6.2 |
| `perf-c1` | 16 | the same | 100 | 0 in all 16 | 4.6–7.3 |
| `bal-poll` | 8 | balanced | 0 | 0 in all 8 | 44.9–52.1 |

The table of the stage file reproduces in every cell. The design is
sound: each state twice, an hour apart, shuffled inside a segment, 119
replies; repeats within 0.2 ms for the browsers (Firefox `bal-c1` 11.0,
10.9; `perf` 5.9, 5.9), so 1.0 against 6.1 ms is far outside the spread.

Caveats:

- "Frequency" was not measured. What is shown: C6 and deeper shut out is
  worth 1.0 ms (Firefox), 1.5 (`frame_rate` 0), 1.0 (Chromium
  unprompted), 0 (Chromium after a command: 22.3, 22.8 against 22.3,
  23.3). The profile changes EPP and the firmware's platform profile
  together; which of the two, or what in the processor, is not shown.
  M13's look at `scaling_cur_freq` argues against the plain reading.
  Say "not the deep idle states; the profile's side", not "the
  frequency".
- `bal-c1` is not a uniform small speed-up in Firefox. The output's DOM
  mark is **later** (4.9, 5.0 ms against 3.4–3.7 in the three `bal`
  runs and 3.2–4.1 in the day's 15 other runs) and the commit follows it
  2.3 ms sooner. Unexplained; not in the log.
- Mudlet with `bal-c1`: 9.5, 9.7 against 8.8, 8.7: 0.9 ms later in both
  runs. The log says "nothing shown to the terminals".
- Under `perf` the terminals have two runs each, and one kitty run is
  good to ±1.5 ms (question 5): "Firefox 5.9 against tt++ 6.3–7.2:
  level or ahead" is "level"; the slow tenth (7 against 10.7–11.2) is
  ahead. Mudlet's 4.2–4.5 is solid (its runs repeat within 0.3).

### 2. M12 and M13

`verify.mjs`: in all 44 + 32 + 30 browser runs the page's flags equal
the run's name, the candidate is in `awake.running` at the start and at
the end, no errors, blink off, weather off. Shuffled order inside each
of two rounds, 79 replies counted; tt++ in every round. Tables
reproduce.

- **Not chance.** Ten candidates were screened in two browsers; the
  winners are 6 ms from none with a run spread of 0.5, and they repeat:
  `duty:500:1000` in Firefox 6.3, 6.5 (M13a), P+ 6.3, 6.2 (M17);
  `duty:1000:2000` 6.2, 6.3 (M12). The candidates called "nothing" are
  within 0.9 ms of none in every run; `mainping` in Chromium is 1.0–1.5
  later in three of four runs (15.1–16.3 against 14.1–14.8), which the
  log gives as "0–0.5".
- **The threshold.** The client's CPU reading includes the browser's own
  work (none: 11 % Firefox, 8 % Chromium). The worker's own share is
  about 29 % at `duty:300:1000` (reading 40 %) and 36–38 % at
  `duty:400:1000` (47 %). So: nothing at 30 %, everything at 40 %, on
  this laptop, four levels tried. "A sharp threshold near 45 % of one
  core" should read "between 30 and 40 % of one processor for the
  worker". Not quite all-or-nothing either: Chromium at 30 % gave 12.4
  with the DOM mark at 5.2 ms in round 1 (none 13.9–14.4, mark 7.5) and
  13.8 in round 2; Firefox at 40 % has a slow tenth of 8.0 and 11.2.
  Near the threshold it flickers.
- **The burst.** `burst:key:300` and `burst:enter:300`: `frame_rate` 0
  13.7–13.8 → 6.5–6.6, Chromium 22.1–22.5 → 12.8–13.3, Firefox 25.0–25.3
  → 20.9–22.6; half busy the same within 0.8. Holds, for a reply
  45 ± 15 ms after the key (measured 43–49). A shorter round trip was
  not tried; with Enter as the trigger the lead is the round trip
  itself.
- **Watts.** The loop sends every 0.51 s (measured: 79 gaps in
  40.4–42.2 s), so "2 a second" is right. Half-busy burst: 9.4–10.2 W
  against 4.1–5.3: +4.9 W × 0.51 s = **2.5 J per command** (M17 the
  same: 9.7–9.9 against 4.9). The page's own counter: 150 ms of busy
  time per burst. "About 3 J" is fair. Two things it leaves out: (a)
  the trigger is every key, so a command typed over two seconds keeps
  the worker on for 2.3 s, some 20 J at the +9 W of half-busy running; 2.5
  J is for a macro key or one letter and Enter (or the Enter trigger);
  (b) in the bench one burst nearly runs into the next (on 60 % of the
  time); the cost of a lone burst from a sleeping machine was not
  measured. "+1.4 W at a command every two seconds" follows from 3 J
  and has the same limits.
- F2 applies to all of it.

### 3. M14

`pre.mjs m14a`, `m14b`; `trial-defer.ts`, `output-pane.ts:452–459` on
`trial/94`.

- The mark: `marks.domOut` is the first change inside `.wc-output` after
  each WebSocket message (`commit-bench.mjs:668–671`). Without the flag
  the echo's own write falls after the previous reply's mark and is not
  marked; the mark of reply *i* is the reply's flush. With the flag the
  echo is queued at once in its place and only its frame is held; the
  message releases it and it is drawn by the same flush as the reply.
  So the mark is the same event in both states (the flush after the
  reply), 3.9–4.2 ms after the message with the flag and 4.7–4.8
  without.
- The commits: macro key, default Firefox, none: 1.0 commit between the
  key and the reply (the echo), covering the pane; with `defer-echo` or
  `defer-send-paint`: **0.00–0.04**. After the mark: one pane-covering
  commit in 77–79 of 79 replies in every state. So the measured commit
  is the only paint since the key, and it holds echo and reply.
- Counters: 80 held, 80 let go by the message, 0 by the timer, 0 by
  input, in all runs (typed: 160). 80 macros run.
- Typed: with `defer-send-paint` one commit still comes between key and
  reply (the typed letter), against 1.8 without. That is why typed
  gains 3 ms and the macro key 10.
- The figures reproduce. Macro key none is the loosest cell: 24.2, 21.0
  here, 23.4, 22.8 in M17.

Like for like, and the claim holds: macro key 21–24 → 12.6–13.0 (slow
tenth 30–31 → 16–17), four runs with the two flags that hold the echo.
Typed in default Firefox 25.1–25.3 → 21.2–22.5: two runs, outside the
day's range for none (23.9–25.3, eight runs); say "about 3 ms, two
runs". What the reader of the report must be told is in the log
already: the echo appears with the reply.

### 4. The weather

F1. Three smaller things:

- M16's facts reproduce: the DOM mark is no sooner with the layers
  (4.0–4.6 against 3.9); a text-only reply gives the same pair (d17:
  35 C and 38 W in 39 replies).
- `wx-cap` does what it says: the page counts 8 pictures in a run at
  0.2 a second (2 → 10; 306 skipped), 36 at 1 a second.
- M17w's macro-key run with P, round 2, has the client at 53 % CPU and
  12.2 W against 41 % and 10.8 in round 1: the sky moved in one run and
  not in the other (r4's two states). Its 7.8 and 10.2 are not two
  samples of one state.

### 5. M17

Sampled cells against `m17-r7.json` (kitty × 8, Firefox unprompted none,
Chromium macro none, `frame_rate` 0 typed room none: equal to 0.02 ms)
and every cell of the table against my own run list: all reproduce,
watts too. M17w's cells reproduce under S3.

kitty through MMapper on `balanced`, every run of the day (`kitty.mjs`):

| Scene | runs | run medians | sd | pooled median / p90 (replies) |
|---|---|---|---|---|
| text, unprompted | 27 | 6.0–9.4 | 0.75 | 7.8 / 12.0 (2253) |
| text, after a command | 14 | 7.3–9.3 | 0.61 | 8.4 / 12.8 (1186) |
| room, unprompted | 4 | 10.5–11.7 | 0.49 | 10.9 / 16.2 (396) |
| room, after a command | 2 | 11.6, 12.9 | | 12.2 / 19.2 (158) |

kitty's replies are spread from 3.7 (fastest tenth) to 12.0, so the
median of 79 moves by ±1.5 ms from run to run. **A gap of 1 ms against
the kitty run of the same block says nothing** (M17's own pair is 7.3
and 8.9). Against the pooled figure, which is good to ±0.3, it can be
told. Typical, + is behind:

| Scene, state | Firefox | `frame_rate` 0 | Chromium |
|---|---|---|---|
| unprompted text, P+ (target 7.8) | 6.2–6.5 (6 runs): **1.3–1.6 ahead** | 6.7–6.8: 1 ahead | 9.1–9.3: 1.4 behind |
| unprompted room, P+ (10.9) | 6.9–7.1: 4 ahead | 7.8–8.0: 3 ahead | 9.8–9.9: 1 ahead (4 kitty runs: "level") |
| macro key, P (8.4) | 6.7–7.1 (4 runs): 1.5 ahead | 6.8–7.0: 1.5 ahead | 9.5–10.1: **1–1.5 behind** |
| typed text, P (8.4) | 14.0–14.8: 6 behind | 6.9–7.1: 1.4 ahead | 10.9–12.1: 2.5–3.5 behind |
| typed room, P (12.2, two runs) | 14.4–14.5: 2 behind | 7.6: 4.5 ahead | 12.1–12.2: level |

Survives: Firefox and `frame_rate` 0 are ahead of tt++ through MMapper
by 1 to 1.5 ms in the typical for unprompted text with P+ and for the
macro key with P, and by 3 to 5 in the slow tenth (7–10 against
12–13); `frame_rate` 0 the same for the typed command. Rooms: ahead by
3 to 4.5, with r4's sentence that the two room scenes are not the same
work. Drop: any "ahead" for Chromium outside the unprompted room; any
1 ms claim that rests on one block's kitty pair; "level or ahead" under
`perf` (two kitty runs: "level").

One thing the medians hide: Firefox with P+ is narrow (6.2 / 7.6) and
kitty is wide (a quarter of its replies at 5.3 ms or sooner). "Ahead in
the typical and far ahead in the slow tenth; about a third of the
terminal's replies are still sooner than the browser's typical one" is
the honest sentence.

### 6. M18 and the Chromium probes

`tab.mjs m18a.out m18b.out`; the probe runs recomputed at 3.8 ms.

- `cr-layers`, unprompted: 13.4, 13.0; `cr-all` 13.5, 13.4; the probes
  13.3, 13.0, 13.4, 13.6. Eight runs, all at or under 13.6. Chromium
  none through the day (15 runs): 13.9–15.0. Slow tenth 15.6–18.5
  against 18.8–23.5. **About 1 ms and 2–4 in the slow tenth: holds.**
- After a typed command: with layers 17.4, 20.4, 19.0, 19.9 and the
  probes 17.6, 17.5; none 21.0–24.2 (ten runs). A gain is there; its
  size (1–5) is not pinned, as the log says. `caret-manual` alone also
  has one run at 19.4, so single runs in this scene stray by 2 ms.
- `tail-open`, `no-selraf`, `caret-manual`: within the range of none
  in every run. Closed, as the log says.
- The caret: the 1 × 18 px commit (`s:20,1023,1,18`) comes 1.62–1.66
  times a second in the eight unprompted runs without the rule and
  **0.00 in the eight with it** (probes and M18). Holds. Measured
  between replies during the sends, not in an idle phase (`WC_IDLE` was
  not run); "at rest" is a fair inference, not a measurement. Chromium
  158 only.
- Firefox with `cr-all`: 12.1, 11.9 against 12.1, 12.0; after a command
  25.5, 24.8 against 24.9, 23.9 (the day's none: 23.9–25.3). "Inside
  the spread" is right, at its upper edge.
- Not in the log: a probe with Chromium's `--disable-gpu-vsync`
  (`crprobe-c/novsync-*`, `unovsync-*`): after a command 19.8 / 24.4,
  20.4 / 25.5 against 23.5 / 38.6, 21.2 / 36.8; unprompted 13.9, 13.9.
  A browser flag, not the page's; it belongs with "only the browser can
  change", with its numbers.
- The trace's budget (the stage file's ms per step) I did not re-derive.
  It is one agent's reading of four traces of 39 replies with 3 ms of
  tracing cost. Treat it as a map of where to look, which is how M18
  used it; two of its four leads gave nothing.

### 7. General

- **INVALID / NOTE:** none in any series file. All 445 runs readable,
  no reply without a commit.
- **State lines:** `balanced` / `balance_performance` / `balanced`,
  `dma=free`, unlocked, workspace 9, battery `Full` in every run of
  M12–M18 (369 runs).
- **At rest:** the series does not test for a busy process; the rule
  in the stage file is a manual check. By the watts (kitty unprompted:
  2.3–3.1 W in 26 of 27 runs) the machine was at rest, except
  **M14a about 16:48–16:51**: kitty 4.6 W and the Firefox macro-key
  none before it 5.5 W (its other round 4.6). That none run is the 24.2
  of the pair 24.2 / 21.0. No conclusion hangs on it. A line of load
  average or the busiest process in every state line would make "at
  rest" a recorded fact.
- **Drift:** none. Default Firefox, still page, none, through the day:
  12.1, 11.9, 11.7 (M11), 11.9, 12.4, 11.6, 12.0, 12.1, 12.2, 11.9,
  11.8, 11.8, 11.8, 12.1, 12.0 (22:00). Chromium 13.9–15.0.
- **Order:** shuffled inside rounds; no first-round / second-round
  pattern (Firefox none: round 1 minus round 2 = −0.5 to +0.1 over six
  blocks).
- **N:** two runs of 79 replies per cell (M11: 119). Medians of browser
  cells repeat within 0.5 ms unprompted, 1–3 ms after a command. The
  slow tenth of 79 replies is eight replies: Firefox none ranges
  13.4–17.6 over the day. A slow-tenth difference under 3 ms between
  two cells is not shown.
- **Many candidates:** about 35 states were screened. The gains kept
  are all several times the spread or repeated in another block (busy
  worker, burst, deferred echo for the macro key, `cr-layers`). The
  small ones that rest on two runs: typed deferral alone in Firefox
  (3 ms) and Chromium (20.0, 18.7 against 24.2, 21.0); `burst:msg:100`
  (1.5 ms; both browsers, both rounds, so probably real); `audio` (not
  claimed, rightly).
- **Isolation:** F2.
- **Times in the log** are not the runs' times: M13a 15:04–15:37 (log
  15:05–15:43), M13b 15:37–16:13 (15:43–16:22), M16a 18:12–18:41
  (18:27–19:01), M16b 18:41–18:49 (19:01–19:10), M17 with M17w
  20:22–21:50 (20:22–22:05), M18a 19:38–20:06 (19:32–20:04).

### 8. Figures and sentences that disagree with the data

1. M15–M17w, every Firefox figure with the weather on, and the verdicts
   built on them (F1).
2. M17 reading: the macro key "ahead in all three browsers" (F3).
3. M17 reading: "every scene but one" (F3).
4. M17 reading: Chromium "within 1–2 ms or ahead" (F3).
5. M13: "40 % gives nothing, 46 % everything", "near 45 % of one core":
   client readings; the worker's share is 30 and 40 % (question 2).
6. M12: "`mainping` 0–0.5 ms later": Chromium 1.0–1.5 in three of four
   runs.
7. M11: "nothing shown to the terminals" with `bal-c1`: Mudlet 0.9 ms
   later in both runs.
8. M11 package power: `bal` is 2.4–4.6 W (log 2.4–3.7; the after-command
   browser runs are 4.3–4.6), `bal-c1` 3.3–5.3 (log 3.4–4.4), `perf`
   3.4–6.2, `bal-poll` 44.9–52.1 (log 46).
9. M11: "the gain is the frequency side": by elimination (question 1).
10. M16: "so this is not a machine kept awake: the picture leaves 2 ms
    sooner after the same DOM write": a commit leaves 2 ms sooner;
    whether it is the text's picture is F1.
11. M13b / M14 / M17: "ahead of tt++" quoted against the block's own
    kitty pair (7.7–8.9, 8–9): the direction survives against the
    pooled 8.4, the size is 1.5, not "2–3".

## What may be said

- The `performance` profile's gain does not come from C6 and deeper
  idle states (1.0–1.5 ms of 6–8); the terminals gain too (tt++ 1–1.5
  for text, about 3 for a room, Mudlet 4.4).
- A worker busy 40 % of the time or more gives a page the whole of that
  gain on `balanced` (Firefox 12 → 6.2–6.5, Chromium 14.5 → 9.1–9.4) at
  +9 to +12 W; at 30 % nothing; waking often, audio threads and pings
  give nothing. One laptop, an isolated page.
- Busy from the key until 0.3 s after it gives the same after a command
  (`frame_rate` 0 13.7 → 6.5, Chromium 22 → 13), at 2.5 J per one-key
  command in the bench.
- Holding the echo until the reply's paint takes a macro key in default
  Firefox from 21–24 to 12.6–13.0 ms (slow tenth 30 → 16–17) and in
  Chromium from 22.6 to 17.0; with the burst too 6.7–7.1 and 9.5–10.1.
  The echo then appears with the reply.
- With both, weather off: Firefox and `frame_rate` 0 are 1 to 1.5 ms
  ahead of tt++ through MMapper in the typical and 3 to 5 in the slow
  tenth for a macro key; `frame_rate` 0 also for a typed command.
  Default Firefox after a typed command stays at 14 / 21, 6 behind.
- Own compositor layers for the Character card and the input slot give
  Chromium about 1 ms and 2–4 in the slow tenth unprompted;
  `caret-animation: manual` removes Chromium's 1.65 commits a second
  between replies.
- A bare rAF loop in a worker, with or without a canvas, changes
  nothing (within 0.5 ms of none in all three browsers).

## What may not be said yet

- Any single figure for Firefox with the weather on; "the weather
  capped is the best state"; "the weather's layers give 2 ms"; "with
  `frame_rate` 0 the weather makes text sooner" (also in stage 93's
  report data).
- That P or P+ will do on the deployed site what they did here (F2).
- "Ahead of the terminal" for Chromium, except the unprompted room.
- "At or ahead of tt++ in every scene but one."
- "The frequency" as the shown cause; "a threshold at 45 % of a core".
- "3 J per command" for a typed command, or as a cost of real play
  without "a single key, in a bench that sends twice a second".
- Any P or P+ figure for the default page (weather on).
- Anything for another machine: the threshold and the profile's gain
  are this laptop's processor and firmware.

## Checks worth doing, in order

1. F1's check 1 (the canvases off the pane) and check 2 (the paint
   event), with the two controls. An hour; it decides lead 5 and
   corrects or confirms stage 93's weather rows.
2. P and P+ on a page served without COOP/COEP (the timers path), all
   five scenes, with the variant string read back; or the decision to
   serve the site isolated.
3. The burst with the reply 10, 20 and 30 ms after the key, and one
   lone command every 5 s with its energy (the cost of a burst from
   sleep).
4. If F1 confirms the W: the weather's two canvases through the page,
   as ADR 0190 did for the map (the pre-0190 delay is back on the
   default page: 23–35 ms against 12).
5. Typed deferral alone, two more runs each in Firefox and Chromium.
6. Load average or the busiest process in every state line.
7. `cr-layers`: which 16 133 pixels changed, before it is built.
