# Method review, stage 97 M41 (the final comparison series), 2026-12-07

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s97/m41-*` (and `m41-pilot`,
`notes-m41.txt`, the block `.txt` and `.out` files), from
`review/r8-final-numbers.json` (made 06:23, after the last run), and from
`bench/97-feat`'s source. Scripts of my own in `scripts/r9m/`: `mud.py`
(terminals: first commit against the first commit holding Mudlet's text
area, per send), `chr.mjs` (Chromium by S2, S3 and the DOM-to-commit lag),
`tail.mjs` (Firefox night with and without the last 8 sends), `miss.mjs`
(the Firefox weather-off sends rule W drops). They use r5's `lib.mjs`. No
browser, bench, build, Mudlet or test suite was started (the report was
being rendered beside this review).

Every cell of the stage's two tables and every row of the main chart
reproduces from the JSON to the rounding. The problems are one wrong
sentence about earlier data, one check that is not what it says, the
"weather on" selection rule, and the wording of three claims.

## Verdicts

1. **Mudlet through MMapper on `performance` (4.5 / 5.1 u, 3.8 / 4.3 c):
   credible.** It is the same event as tt++'s (a `wl_surface.commit` to
   Hyprland, here rootful Xwayland's, one hop *after* Mudlet's draw), the
   same clock origin (the bench server's write to MMapper's TLS socket,
   for both terminals), the same MMapper path (same build, map loaded, XML
   and GMCP on, in all 16 terminal runs). The text area is in the first
   commit after every send on `performance` (316 of 316, per send). And it
   **reproduces stage 94 M11 to 0.1–0.3 ms** two days apart (F1). The
   prediction was wrong because it carried the Dec 4 figures (taken on
   `balanced`) to `performance`; the stage's sentence that no earlier
   `performance` figure exists is wrong (F1).
2. **The chart rows: arithmetic right; the "weather on" rule fragile.**
   Mean of the two runs' medians / slow tenths, rounded, everywhere. The
   slowest sky "by median" picks instant paint's night over a still day by
   **0.01 ms** (6.27 against 6.26), and that choice decides a slow tenth of
   10.4 against 7.3. Choosing by slow tenth changes both Chromium rows
   (F3). The comparisons hold with narrower wording (F4).
3. **Night runs that ended on the placeholders: no bias.** Only the typed
   (c) night runs, which run about 5 s longer, switched, in their last
   2–3 s; dropping the last 8 sends moves nothing in one direction; the
   night slow tenth (10.3–10.4) is in the unprompted runs that stayed on
   the page path throughout (F5).
4. **Chromium's weather-on rows faster than weather off: real in the
   median, not a reading-rule artefact; the slow tenth is not better**
   (F6).
5. **Validity: nothing invalid.** 120 runs, 0 INVALID, all state lines as
   stated, the reduction checks beside the first two runs touch no chart
   row. Two small text errors (F2, F7).

## F1. Mudlet on `performance` is real, and was measured before

**What is timed.** For Mudlet the bench logs the commits of its own rootful
Xwayland (README §5): Mudlet (Qt xcb) draws, the X server takes the image,
Xwayland commits its root surface to Hyprland. That commit is the same
event the bench takes for kitty (the client's commit to the compositor),
with one process more in front of it, so it cannot be *earlier* than
Mudlet's own draw. Xwayland's commits are throttled by frame callbacks,
which can only add time.

**Clock origin and path.** `commit-bench.mjs`: with `WC_MMAPPER=1`,
`TERMINAL` clients connect to `CLIENT_PORT = MM_PORT`, and `sends.push(clock())`
is taken just before `write(body)` on the server's socket to MMapper, in
the same loop, for tt++ and Mudlet alike. The `.out` headers of all 16
terminal-through-MMapper runs: MMapper v26.06.0, map loaded, XML on, GMCP
on, `sends with no commit: 0`; MMapper CPU 0.2–0.6 % on `performance` for
both clients. Same reply bytes (the `reply()` branch does not depend on the
client).

**Is the first commit the text?** The stage's "80 of 80" is the `.out`
damage tally (`[0, 214, 1712, 811]×80`): it counts the text area in *any*
commit of a send, not in the *first*. Per send (`mud.py`):

| | first commit holds the text area | first commit, median / p90 | first text commit |
|---|---|---|---|
| `performance`, 4 Mudlet runs | **316 of 316** | 4.45, 4.47 / 5.1 (u); 3.75, 3.93 / 4.3 (c) | the same |
| `balanced`, 4 Mudlet runs | 314 of 316 | 9.05, 8.60 / 11.3, 11.5 (u); 8.65, **8.88** / 11.5, 11.4 (c) | 8.65, **9.16** (c r2) |

The two misses are in `m41-b-r2` Mudlet c (sends 47 and 69): the input
line's caret (`10,1028,12,25`) committed 0.5 and 2.7 ms after the send,
the text 9.8 and 11.1 ms. Effect: Mudlet `balanced` c reads 8.8; by its
text, 8.9 / 11.4. Not on `performance`. The first commit there holds the
whole Qt repaint (title, two header boxes, text area); the scroll bar
follows in a second commit in 65 of 80 sends.

**A second view of the same pictures.** The `.out`'s "send → frame shown"
(the compositor's frame callback for the surface), median: Mudlet 7.6, 7.6
(u) and 5.3, 5.5 (c) on `performance` against 12.5–13.0 and 10.9–11.2 on
`balanced`. The same halving, whichever commit is picked.

**Earlier data.** Stage 94 M11 (2026-12-05, `docs/stages/94-*.md`,
"Mudlet through MMapper, unprompted"): `perf` **4.2 / 5.1, 4.5 / 5.1**,
`perf-c1` 3.8 / 4.4, 3.7 / 4.4; `bal` 8.8 / 11.4, 8.7 / 11.8. M41: 4.45 /
5.12, 4.47 / 5.07 and 9.05 / 11.29, 8.60 / 11.48. M11 called it "the
fastest client measured" and its prediction (1–2 ms gain) was wrong the
same way. The Dec 4 figures (README §5–6: 8–9 / 10–12, direct, no MMapper)
carry no profile field; the machine's default then was `balanced`
(stage 93), and they match M41's `balanced` 8.6–9.1 and the M41 pilot
(04:02, `balanced`, 9.5 / 9.8 on 11 sends). `notes-m41.txt` lists M11
among its sources, yet predicts 7–9 for `performance`.

**Why Mudlet gains 4.4 ms and tt++ 1–1.5.** tt++ polls on its ~10.24 ms
tick (README §6): its spread p10→p90 is 7–9 ms on both profiles (e.g. `p`
u 2.6→10.4, `b` u 3.3→12.4) and its minimum 0.5–1.5 ms on `performance`.
Most of tt++'s median is the wait for its tick, which the CPU's frequency
does not shorten. Mudlet is event-driven: four processes wake in a chain
(MMapper, Mudlet, X server/Xwayland, Hyprland) with no tick, spread 1.2–1.6
ms on `performance` and 4–5 ms on `balanced`. A chain of wake-ups halving
on `performance` is what every event-driven client here does: instant
paint 12.0 → 6.2, Chromium 14.2 → 8.9, Mudlet 8.8 → 4.5. The 4.5 against
8.8 gap is plausible; tt++'s 6.7 against 7.9 is the tick.

**Verdict: credible.** What must change in the stage file: delete "No
earlier `performance` Mudlet figure exists (stage 94 M11 … not read for
this); the reviewer should look" and replace the "Checked:" sentence:

> Checked (r9 F1): the same event (the client's commit to Hyprland; for
> Mudlet its Xwayland's, one hop after Mudlet's draw), the same clock
> origin and MMapper path as tt++; the text area is in the first commit
> after the send in 316 of 316 sends on `performance`. It reproduces
> stage 94 M11 (4.2–4.5 / 5.1 on `performance`, 8.7–8.8 / 11.4–11.8 on
> `balanced`). The prediction used the Dec 4 figures, which were taken on
> `balanced`. tt++ gains less because most of its time is the wait for
> its own 10 ms tick.

**Wording for the report:**

> On `performance`, Mudlet through MMapper is the fastest client measured:
> 4.5 ms typical and 5.1 in the slow tenth unprompted, 3.8 / 4.3 after a
> typed command (the same as two days earlier, stage 94). On `balanced` it
> is 8.8 / 11.4, level with tt++. Mudlet runs as an X11 program; what is
> timed is the picture its Xwayland hands to the desktop, the same point
> as for the other clients.

## F2. "Text area in the first commit, 80 of 80" is the damage tally

See F1. Correct to "316 of 316 on `performance`, 314 of 316 on `balanced`
(two caret commits first in b r2 c; by the text that run is 9.2, the cell
8.9 / 11.4)". If the JSON is regenerated, Mudlet's rule should be "the
first commit holding the text area" (`[0, 214, …]`), not "the first
commit"; only that one `balanced` cell moves (8.8 → 8.9).

## F3. The chart rows and the "weather on" choice

Recomputed from `cells` (mean of the two run medians / slow tenths):
every row of the stage's chart table is right to the rounding (e.g.
instant paint off u 6.18 / 7.28, tt++ through MMapper u 6.69 / 10.53, c
6.52 / 10.06, instant paint night c 6.44 / 10.34).

The rule "slowest sky by the mean of the run medians" (`m41-numbers.mjs`,
`slowest()`), `performance`:

| row | by median (as in the stage) | by slow tenth | changes? |
|---|---|---|---|
| instant paint u | night 6.27 / 10.39 (day 6.26 / 7.25) | night | no, but by 0.01 ms |
| instant paint c | night 6.44 / 10.34 | night | no |
| default Firefox u | cloudy 15.27 / 21.74 | cloudy | no |
| default Firefox c | cloudy 21.23 / 30.98 | cloudy | no |
| Chromium u | day 8.11 / 10.78 | **cloudy 8.02 / 11.48** | yes |
| Chromium c | cloudy 9.84 / 19.01 | **night 9.59 / 21.13** | yes |

On `balanced` (if a second chart is drawn): instant paint picks day by
median (12.12 / 13.80 u, 13.03 / 16.49 c), cloudy u by slow tenth (11.22 /
15.42); Chromium u cloudy, c day by median, night c by slow tenth (18.49 /
30.53).

The median rule's pick for instant paint u is a coin toss between a sky
that costs the slow tenth 3 ms and one that costs nothing. **Recommend:**
pick the worst sky by slow tenth (the cost the weather adds is in the
tail, and it is the cautious choice), and say so under the chart; or show
night for every row (the worst or tied-worst everywhere except default
Firefox, where cloudy and night differ by 1 ms). Either way name the sky.
With the slow-tenth rule the `performance` rows are: instant paint 6.3 /
10.4 (night), 6.4 / 10.3 (night); Firefox 15.3 / 21.7 (cloudy), 21.2 /
31.0 (cloudy); Chromium **8.0 / 11.5 (cloudy), 9.6 / 21.1 (night)**.

**Scope.** "Weather on" here is three calm skies with `wx-sky:quiet` (no
birds or insects), seeded: a still day, a night, a cloudy day. No rain,
snow, flock or transition was run. The chart and report must say "calm
weather" or list the skies, not "weather on" alone.

## F4. The comparisons

**"Firefox with instant paint is on par with or faster than tt++ through
MMapper"** (`performance`, weather off). Medians: instant paint 6.17,
6.19 (u) and 5.76, 6.09 (c); tt++ through MMapper 6.24, 7.13 (u) and 5.98,
7.05 (c). tt++'s own run-to-run spread is 0.9–1.1 ms (its tick phase), and
M11 had it at 6.3, 7.2 (u). The −0.5 to −0.6 ms in the median is inside
that spread: level, not faster. The slow tenth is a clear gap in every
run: 7.13–7.43 against 10.25–10.80 (u), 6.77–7.14 against 10.02–10.10 (c).
Holds against tt++ direct the same way (median 6.7 / 5.8, slow tenth 10.2
/ 9.6). It does **not** hold against Mudlet (F1), nor on `balanced`
(instant paint 12.0 / 14.9 against tt++ 7.9 / 12.2).

> On the `performance` power profile, with the weather off, Firefox with
> instant paint is level with tt++ through MMapper in the typical reply
> (6.2 against 6.7 ms unprompted, 5.9 against 6.5 typed: inside tt++'s own
> run-to-run spread of about 1 ms) and about 3 ms sooner in the slow tenth
> (7.3 against 10.5, 7.0 against 10.1). Mudlet through MMapper is ahead of
> both (4.5 / 5.1). On `balanced` every browser is 3–4 ms behind both
> terminals.

**"Weather on costs the median nothing at night."** Unprompted 6.27
against 6.18 (+0.1); typed 6.44 against 5.93 (+0.5). The slow tenth +3.1
(u) and +3.4 (c), to tt++'s level. Not "nothing" for typed text, and not
for the tail:

> With calm weather at night (the costliest of the three skies measured),
> the typical reply is unchanged unprompted (6.3 against 6.2 ms) and 0.5
> ms later after a typed command (6.4 against 5.9); the slow tenth rises
> by about 3 ms (10.4 against 7.3), to tt++'s level (10.5). A still day
> costs nothing (6.3 / 7.3).

## F5. Night runs ending on the placeholders: no bias

The pattern is exact: in both Firefox kinds, all four **typed** night runs
ended on `ph` with 499–500 page frames, all four **unprompted** night
runs stayed on the page path (448–542 page frames). The counters
(`verifyEnd.trial.wx.x95.byRate`): a night draws at 12 fps; a typed run
lasts 40.7–41.0 s from the first send against 35.8–36.2 s, has 525–529
frames at 12 fps (500 of them on the page) and more frames at 60 fps than
the unprompted runs (259–303 against 205–208 in the runs read). So a faster-content spell near the end of the
seeded night (past the unprompted runs' end) moved the last 2–3 s, about
the last 5 sends, to the placeholders.

`tail.mjs`, rule W, the whole run against the run without its last 8
sends (median / slow tenth):

| | all | without the last 8 |
|---|---|---|
| instant paint c, p r1 / p r2 | 6.29 / 9.99, 6.59 / 10.69 | 6.22 / 9.98, 6.57 / 10.61 |
| default Firefox c, p r1 / p r2 | 20.35 / 28.73, 21.05 / 30.27 | 20.86 / 29.29, 20.74 / 30.26 |
| instant paint c, b r1 / b r2 | 12.22 / 16.36, 12.27 / 16.18 | 12.20 / 15.34, 12.43 / 15.79 |
| default Firefox c, b r1 / b r2 | 23.69 / 32.62, 21.28 / 31.00 | 23.69 / 32.48, 21.28 / 32.08 |

Moves of −0.5 to +0.5 (median) and −1.0 to +1.1 (slow tenth), both ways;
the unprompted runs, which never switched, move as much when their last 8
are cut. And the figure the report quotes, instant paint's night slow
tenth of 10.3–10.4, comes from the unprompted runs that were on the page
path from start to end; the typed runs agree with it (10.0, 10.7).

> Stage-file wording: "Firefox night: the page path for the whole run
> unprompted; the typed runs, about 5 s longer, ended their last 2–3 s
> (about 5 of 79 sends) on the placeholders. Without those sends the
> figures move under 0.5 ms (median) in no one direction (r9 F5)."

## F6. Chromium faster with the weather on

`performance`, all six weather-on runs against both weather-off runs:
unprompted 7.94–8.14 against 8.87–8.99; typed 8.88–10.31 against
11.44–12.66. `balanced` typed the same (16.3–18.8 against 23.0–23.8);
`balanced` unprompted mixed (13.5–15.0 against 14.1–14.4).

Is it the rule? S2 takes the first commit covering the output pane ≥ 1.5
ms after the output's DOM write; with sky frames flowing, a sky frame
could be taken for the text (r6). Three checks (`chr.mjs`):

- **S3** (≥ 3.8 ms) gives the same medians within 0.4 ms (one cell 1.0:
  c cloudy r1, 9.4 → 10.4), and the same ordering: u 8.0–8.2 on against
  8.9–9.0 off; c 9.2–10.7 against 11.4–12.7.
- **The DOM write itself is not earlier** (domOut 3.1–3.3 ms u, 3.4–4.4 c,
  both ways); the gain is all in DOM → commit: u 4.5–4.8 ms on against
  5.5–5.6 off; c 4.7–4.8 against 7.3–7.5; `balanced` c 6.6–7.5 against
  11.9–12.6.
- **A still day shows the same gain** (u 8.08, 8.14; c 8.98, 9.53) with
  about one extra commit per send interval (median 2 commits per send
  against 1 off): the chance that a sky frame falls in the few ms before
  the text is about 1 %, far too small to move a median by 0.8 ms.

So the median gain is Chromium's, not the rule's; "the sky keeps the frame
clock running" is a fair explanation but untested (no trace was taken).
The slow tenth is a different matter: by S3 it is 11.6–14.1 on a
night/cloudy sky against 11.6–11.8 off (u), 20.1–22.8 against 20.9–23.4
(c). S2's slow tenth on a drawing sky is a lower bound (r6).

> In Chromium the calm weather costs nothing: its typical reply is about
> 1 ms sooner with a sky drawing (8.0–8.1 against 8.9 ms unprompted; 9.3–9.8
> against 12.1 typed), likely because the sky's frames keep its frame clock
> running; its slow tenth is level or up to 1 ms worse (11.0–12.9 by the
> stricter reading, against 11.7).

Do not write "faster with the weather on" as a finding; write "costs
nothing".

## F7. Validity and small corrections

- **INVALID:** none (0 of 120 in the JSON; no remark). The reduction reads
  only `m41-[pb]-r\d+`; the pilot is not in it.
- **Runs:** 30 per block (24 page states + 6 terminal), 120 in all. The
  stage's "(31 runs of 80)" and the notes' "31 runs a block" are wrong:
  30.
- **State lines:** 32 per block, every one `locked=no ws=9 bat=Full dma=free`
  and the profile, EPP and platform the stage gives (`performance` /
  `performance` / `performance`; `balanced` / `balance_performance` /
  `balanced`), governor `powersave`. Load 0.26–1.25 at the block starts as
  stated; inside the blocks up to 1.85 (the bench's own browsers). Busy
  processes above 15 %: `kworker` 53 % at 04:37:36 (b r1's start, before
  its first run) and `node` 17 % at 05:57:57 (start of p r2 instant paint
  c cloudy, whose figures, 6.10 / 7.41, are the faster of its pair).
- **The reduction checks beside p r1's first two runs** (04:05–04:07):
  default Firefox u still day (7.30 / 17.45) and Chromium u night (8.09 /
  11.63). Neither is in a chart row under either selection rule, and the
  Firefox one is the faster of its pair. No effect.
- **Rule W's n:** every Firefox weather-off run has 76–77 sends, not 79:
  sends 1 and 2 commit a partial region (`C`), not the whole window, at
  6–7 ms (no different from the median), and one fast send (5.1 ms, under
  the 3.6 ms offset) in p r2 Firefox u. No bias; the JSON carries `n`.
- **Prediction timing:** `notes-m41.txt` was written 04:04:47, after the
  pilot (04:02–04:04, `balanced`, Mudlet 9.5–9.8) and before the first run
  (04:05:11). Fine; the stage should say "after a 3-run pilot".

## What the report must change

1. Mudlet's `performance` figure stands; cite stage 94 M11 as its
   replication; drop "no earlier figure" (F1).
2. Instant paint against tt++: "level in the typical reply, about 3 ms
   sooner in the slow tenth, on `performance` with the weather off"; not
   "faster"; not against Mudlet; not on `balanced` (F4).
3. Night: "the typical reply unchanged (typed +0.5), the slow tenth +3 ms
   to tt++'s level" (F4).
4. "Weather on" → "calm weather" (still day, night, cloudy; no rain, snow
   or birds), the sky named per row, chosen by slow tenth; Chromium's rows
   become 8.0 / 11.5 (cloudy) and 9.6 / 21.1 (night) (F3).
5. Chromium: "the calm weather costs nothing", not "faster" (F6).
6. Stage file: "31 runs" → 30; "80 of 80" → 316 / 316 and 314 / 316;
   Mudlet `balanced` c 8.9 by its text (F2, F7).
