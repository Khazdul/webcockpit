# Method review, stage 95 (M21–M28), 2026-12-06

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s95/` (m21, m21b, m22–m28, m28b and
the `cap23-*` and `m27-pace` outputs; 310 block runs, kitty included) with scripts of my
own, not taken from the stage file, from `r7text.mjs`, `sky95.mjs` or the
`-tab.txt` / `-r7.txt` tables. No browser, bench or build was started.

Scripts: `review/scripts/r6/` — `lib.mjs` (helpers, written apart from
`r5/lib.mjs` and `r7text`), `runs.mjs` (every run in time order: state
line, flags, sky counters, S2 / S3 / rule W, watts, CPU), `cells.mjs`
(states side by side; Chromium by S2, S3 and the stage's T), `kinds.mjs`
(whole-window and content-area commits per reply and between replies),
`lag.mjs` (rule W against the DOM mark), `mixed.mjs` (a mixed run split
into flock and calm by the commits before each send, and by `auto`'s
switch log), `switch.mjs` (replies just after a switch), `pool.mjs`
(pooled cells with a bootstrap over runs and replies), `slow.mjs` and
`since.mjs` (the page path's text by the time since the sky's last
picture).

The Firefox cells of the stage file reproduce by rule W to 0.1 ms in
every run I compared (all of M21–M28). The sky counters, switch counts and
watts reproduce. The problems are in what the cells are said to mean, and
in one rule for Chromium.

## Verdicts

1. **The controlled sky: holds.** Weather frames per run within ±3 % per
   browser and sky in every block (busy Firefox 2,808–2,993, Chromium
   2,958–3,084; quiet Firefox 268–282, Chromium 152–161, the start's
   crossfade apart); `auto` switched
   2 / 1 / 6 times on quiet / busy / mixed in every run. Rounds shuffled,
   no drift over 7 hours (default Firefox weather off 11.8–12.5 in 14
   runs, tt++ 7.3–9.2, kitty 3.1–3.4 W), no order effect, state lines right in every
   run (balanced or, for M28/M28b, performance; `Full`; unlocked). Two runs
   were broken and rerun, one was half broken and kept (question 1).
2. **Rule W against S3: holds for Firefox, with one check missing.** Rule
   W is the right reading where the placeholders show (M19's strip check;
   here the same signature in every state). On the page path the strip
   check cannot tell the commits apart (F3), but the lag after the DOM
   mark says the reading is right to 0.5 ms. `frame_rate` 0 with the
   placeholders was never strip-checked (F3).
3. **Rule T for Chromium: does not hold on any sky that draws often.**
   Every Chromium figure on a busy or mixed sky, after a typed command on
   a busy sky, and with balloons, is a commit taken before the output's
   DOM write (F1). A busy sky costs Chromium 5–8 ms, not −2.
4. **The candidate `wx-page:auto:2d` in Firefox: holds.** Default Firefox
   quiet 24.3 → 14.2 pooled over four runs (−10.1 ms, 95 % −11.9 to −7.9;
   slow tenth −5.9), mixed 20.5 → 16.6 (−4.1, −6.2 to −1.6), busy level
   (−0.1, ±2.5); `frame_rate` 0 level with the weather off on a quiet sky
   (12.2–12.3 / 14 against 12.0–12.1 / 14–15) by any rule; +0.3–0.7 W on a
   quiet sky in 7 of 8 runs (one +2 W). **The explanation of what is left does not
   hold** (F2).
5. **The candidate in Chromium: "within 1 ms everywhere" does not hold as
   written.** Median within 0.5 ms on quiet and busy skies; mixed +0.5 and
   +2.8 (S3; two runs); the slow tenth 1–5 ms worse on the page path in 5
   of 6 quiet runs (pooled +2.6, −0.2 to +5.6).
6. **M22's watt split: the numbers hold, the attribution does not** (F4).
7. **M24/M25: hold for `bitmaprenderer` only** (F2). **M27: the Firefox
   reading holds; the Chromium figures are wrong** (F1), and the balloons'
   cost is larger and clearer than written. **M28: `frame_rate` 0 keeps
   its line: holds.**
8. **Not measured** (F5): a real, unseeded sky on a real clock; a window
   without focus; the switch picture check for the candidate itself; any
   other hold than 1 s.

**May the candidate be called an improvement?** Yes, for Firefox (default
and `frame_rate` 0), on the seeded quiet and mixed skies, with the busy
sky level, at about +0.5 W: the gain is 10 ms quiet and 4 ms mixed, many
times the spread; on the quiet sky the 2d show read 13.4–15.1 in eight
runs over four blocks. Not yet
"Chromium no slower": its slow tenth on the page path is worse and its
mixed median is open. How much of real play the gain covers depends on how
often the real sky is at 12 fps or less, which nobody has measured.

## Must fix before anything is called an improvement

### F1. Chromium's rule T takes a sky frame from before the text

The stage's Chromium cells are `r7text`'s T: the first commit at or after
`marks.dom` (the first DOM change of the page, the vitals) whose damage
starts left of the pane's right edge. On a still or quiet page that commit
is the text's (T = S2 = S3 in every quiet and weather-off run). With the
sky drawing 30–60 times a second, every frame damages `0,87,1728,970` and
T is simply the next sky frame after the vitals' DOM write. The output's
own DOM write (`marks.domOut`) comes **later** on a busy sky in Chromium:
9.4–11.5 ms after the send (7.2–7.7 on a still page), 16–19 ms with the
page path, 14.5–16.4 ms with balloons. T then lands 1 ms after the output's
write or before it, which no Chromium paint can hold (S3's floor is 3.8).

What the dumps show (`cells.mjs`, `mixed.mjs`; median / slow tenth):

| Chromium, unprompted | stage (T) | S2 (≥ 1.5 ms after the output's write) | S3 (≥ 3.8) |
|---|---|---|---|
| weather off (M21, M26) | 14.0–14.9 / 20–22 | the same | the same |
| busy, placeholders (M21) | 11.2–14.0 / 17–19 | **19.1–19.6** / 27–30 | 21.0–22.1 / 29–32 |
| busy, `wx-page` (M21) | 15.2–16.4 / 25–29 | **26.2–27.8** / 34 | the same |
| busy, placeholders (M22) | 11.1–12.9 | 20.3–21.2 / 28–29 | 22.8–23.1 |
| busy, placeholders (M23) | 12.1–13.5 | 20.7–21.3 / 27–30 | 22.2–22.4 / 31 |
| busy, `auto` (M23) | 13.0–13.4 | 19.2–22.1 / 27–30 | 21.2–23.6 / 31 |
| busy, placeholders (M26) | 11.1–12.5 / 18–20 | 20.3–20.9 / 27–28 | 22.3–22.4 / 30–32 |
| busy, `auto:2d` (M26) | 11.9–12.0 / 18–20 | 20.4–20.8 / 26–29 | 23.2 / 30–32 |
| mixed, placeholders (M26) | 14.7–14.9 / 19–21 | 15.0–15.4 / 20–22 | 15.0–15.4 / 20–22 |
| mixed, `auto:2d` (M26) | 13.5–14.1 / 21 | 15.5–16.5 / 22–27 | **15.9–17.8** / 22–29 |
| balloons, placeholders (M27) | 15.4–19.4 / 31–36 | **28.1–28.9** / 36–37 | the same |
| balloons, `auto:2d` (M27) | 16.2–18.1 / 28–30 | **26.8–29.5** / 35–36 | the same |
| typed, busy, placeholders (M23) | 15.2–16.7 / 28–32 | 21.1–22.5 / 28–32 | 22.9–23.0 |
| typed, busy, `auto` (M23) | 17.0–17.8 / 30 | 20.5–22.3 / 30 | 21.4–23.3 |

Which frame holds the text cannot be told from the damage (every frame is
the whole content area); S2 is a lower bound and S3 stage 94's rule for
Chromium with the weather, so the text is at **19–23 ms on a busy sky,
5–8 ms after the weather off**, not 2 ms before it.

What it changes:

- M21's verdict "Chromium: placeholders within 1 ms of the weather off on
  either sky", the Chromium busy row of every table in M21–M26 and the
  Chromium balloon column of M27. **With balloons Chromium is at 27–29,
  as late as Firefox (28–30), not 15–19.**
- The candidate is not affected on a busy sky (`auto:2d` shows the
  placeholders there, as `none`: 23.2 against 22.3–22.4 by S3, 20.4–20.8
  against 20.3–20.9 by S2). On a mixed sky it moves from "0.6–1.4 sooner"
  (T) to "0.5 and 2.8 later" (S3): in the flock the second run is 22.1
  against 16.9–18.4 (`mixed.mjs`); two runs cannot say whether that is the
  candidate.
- `sky95.mjs` (r5's script that made the tables) prints T for Chromium; it
  should print S2 and S3, as `cells.mjs` does. The report data must not
  take Chromium figures on a drawing sky from T.

### F2. What keeps the 2d page path 3 ms behind is the sky's own paints, not a canvas

M24 and M25 found that a shown page canvas costs 2.5–3 ms with no update
(`freeze`), and M26 explains the candidate's remaining 3 ms (14.8 against
12.0) and its slow tenth (26–29 against 15–16) as "the page's 2d draw
costs 3 ms of main thread a shown frame, so a reply that lands on one
waits for it; and the back canvas in the text's paint (M25)". The dumps
say something else.

- **`freeze` is a `bitmaprenderer` canvas** (variant "bitmaprenderer,
  transferFromImageBitmap" in all four `freeze` runs of M24/M25). A still
  2d canvas was never run. The 2.5–3 ms of M24's "shown at all" and M25's
  "it is the back canvas" are findings about a still `bitmaprenderer`
  canvas.
- **The 3 ms draw cannot make the slow tenth.** 6 shown frames a second
  of 3 ms is 1.8 % of the time: a reply lands on one about once in 55,
  and waits at most 3 ms.
- **The text by the time since the sky's last picture** (`since.mjs`;
  quiet sky, the 2d page path, rule W; the previous reply is 400 ms or
  more back, so the last commit before the mark is the sky's). Default
  Firefox: the eight `wx-page:2d` and `auto:2d` runs of M24–M27 pooled;
  `frame_rate` 0: M26's two; `performance`: M28's and M28b's four:

  | last commit before the output's DOM write | default Firefox (replies) | `frame_rate` 0 | default Firefox, `performance` |
  |---|---|---|---|
  | 0–50 ms | 17.8–19.2 / 29–30 (100) | 8–12 / 9–13 | 14–16 / 19–21 |
  | 50–200 ms | 17.3–18.1 / 25–28 (291) | 11.8–12.4 / 13–15 | 12.4–13.5 / 18 |
  | 200–300 ms | **12.1 / 15.4** (190) | 12.6 / 14.3 | **5.9 / 6.7** |
  | more than 300 ms | 10.6 / 30 (51; a few slow ones I did not trace) | 10.8 / 12.7 | 6.9 / 23 |

  Per run (`slow.mjs … 200`, the ten default-Firefox 2d runs of M24–M27,
  `nofront` included): a reply with no picture of the sky in the 200 ms
  before it comes at 11.2–12.3 / 13.3–15.6 in every run: **the weather
  off's figure** (12.0–12.4 / 14.4–17). A reply with one comes at
  17.0–20.5 / 26–30, and holds 7 or 8 of the run's 8 slowest replies in
  all ten. With `frame_rate` 0 the split vanishes. On `performance` the
  same: 5.8–6.3 / 6.8–8.2 without, 12–14 / 18–20 with. (The
  `bitmaprenderer` page path, `auto` of M23/M26: 14.7 / 19 without, 20–25
  with: the still canvas's 2.5 ms on top.)
- This is stage 94's own finding ("a paint puts default Firefox on vsync
  for about 200 ms"): after a paint of the page the refresh driver ticks
  with vsync, and a reply in that window waits for the tick. On the page
  path every sky picture is a paint of the page; with the placeholders it
  is not. About two thirds of the replies fall in such a window because
  the sky paints 6–7 times a second during the sends, twice its still
  rate: each reply's vitals message lifts the loop (M24's table says so).

What it changes:

- M24: "the page canvases being shown at all: 2.5–3 ms" → "a still
  `bitmaprenderer` canvas: 2.5–3 ms; a 2d canvas costs nothing by itself
  (replies with no sky picture before them are at the weather off)".
- M25: "it is the back canvas" holds for the placeholders (the one that
  draws) and for the still `bitmaprenderer` canvas; it does not explain
  the candidate. "What remains for lead 4 is a page-sized canvas under
  see-through panes being part of the text's paint" → withdrawn for the 2d
  show.
- M26's two explanations of the remaining 3 ms (the 3 ms draw; the back
  canvas) and M28's "the page's 3 ms 2d draws and the back canvas leave a
  slow tenth a screen refresh later" → "the sky's pictures put the refresh
  driver on vsync for 200 ms; a reply in that window waits a refresh".
- The lead it opens: fewer sky paints near the text on a quiet sky (no
  lift of the loop by a message while the sky is still — `wx-nolift` of
  stage 94 exists; a lower still rate) would take default Firefox towards
  12 on a quiet sky. And the gain of the page path rests on the sky
  painting rarely; at 12 fps (its threshold) almost every reply would
  fall in a window.

### F3. Which commit: what the strip check does and does not show

- **With the placeholders** (default Firefox, `frame_rate` 0, any sky):
  every reply has exactly one whole-window commit in its 120 ms, and none
  comes between replies (unprompted, `kinds.mjs`, every placeholder run
  of M26; content-area commits come both after replies and between them).
  That is M19's signature, which its strip run confirmed for default
  Firefox. Rule W is right there.
- **On the page path the strip check is not a test.** Every sky picture
  on the page path is a paint of the page, and its commit is
  whole-window (74–83 whole-window commits between replies in each quiet
  `auto:2d` run, 81 in each strip run) wherever the canvases sit. So S3
  and rule W both take the first whole-window commit, strip or not, and
  "S3 = W" is true by construction. What does carry the reading: rule W's
  commit follows the DOM write by 4.5–6.8 ms at its fastest twentieth,
  as with the weather off (4.8–6.1); a reply whose first whole-window
  commit came under 5.5 ms after the write is no more common than with
  the weather off (0–8 against 2–7 a run); counting a second commit within
  25 ms after such an early one as the text's moves the median by at most
  0.5 ms and one slow tenth by 2 (`lag.mjs`, `W2`). The page-path figures
  stand; the stage file should not cite the strip runs as their proof.
- **`frame_rate` 0 with the placeholders was never strip-checked** (M19
  and every strip run of stage 95 are default Firefox). Its signature is
  the same as default Firefox's, so rule W is very likely right, but four
  of the stage's sentences rest on it: "`frame_rate` 0 from 20 to 12",
  "after a typed command 19.6 → 14", M28's "with the placeholders the
  weather costs 6–10 ms there", and M21's `frame_rate` 0 placeholder rows.
  By S3 they would read 9.6–11.1 (sooner than the weather off). One strip
  run of `frame_rate` 0, quiet, `none` settles it.
- **The switch picture check (M23) was of `auto`, not `auto:2d`**
  (`cap23-*`: "page=bitmap"). The 2d show's first page picture after a
  switch is a whole `drawImage` of 3 ms; nothing says it is not shown
  blank or late. The pictures are deleted; the check cannot be reread.

### F4. M22: the watts of a step include the processor's frequency

| busy sky, default Firefox | package W | cores W | CPU | text (ms) |
|---|---|---|---|---|
| `draw` | 6.1 | 2.5 | 42–43 % | 8.9–9.3 |
| `xfer` | 14.1–14.3 | 9.7–9.8 | 51–52 % | **5.9–6.0** |
| `post` | 13.7–14.3 | 9.2–9.9 | 50–51 % | 6.0 |

The text is at the keep-awake level of stage 94 (6 ms) as soon as the
bitmaps are taken, from 9 ms without. Taking them adds 9 points of CPU
and 8 W: the processor's frequency rose (stage 94: a worker busy 40 % or
more of the time gives +9–12 W). So "`transferToImageBitmap` costs +8 W
(a copy or a fresh allocation per frame)" is not shown; what is shown is
that taking 2 × 27 MB bitmaps 60 times a second puts the processor in
its fast state. And "drawing 60 frames a second in the worker costs only
+1.7 W" assumes the worker's canvas is rasterised when it is never read;
an OffscreenCanvas whose pixels nobody takes may be drawn lazily at the
snapshot. Neither changes the design reading (avoid whole-window transfers
in Firefox on a busy sky); both belong out of the report's sentences.
Chromium's split stands (no step moves the text; showing costs +3 W).

### F5. What the candidate has not met

- **A real sky.** Every run is the seeded day sky, `wx-sky:quiet|busy|mixed`
  with seed 1. The candidate's worth in play is the share of time the
  loop runs at 12 fps or less and how often it crosses: dusk and dawn
  (the sky selection runs at 30 fps for a minute), night, weather changes,
  rain and snow, birds at random. M20a's uncontrolled runs had 45 to 1,676
  frames in 55 s. One worker-side log of the loop's rate over a few hours
  of a real clock (no bench needed) would say how often each path shows
  and how often it switches.
- **A window without focus.** The engine caps the loop at 12 fps without
  window focus (`engine.ts`: "Without window focus the loop runs at
  FPS_SLOW"), and `auto` switches only above 12. So a window without focus
  is always on the page path, even in rain: whole-window transfers 12
  times a second (M22: the transfer is where Firefox's watts go) and a 3 ms
  `drawImage` each, and every reply in a vsync window (F2). Neither text
  nor watts were measured. A MUD on a second screen while the player
  types elsewhere is a common case.
- **The hold** (1 s) and the threshold (12) were never varied; on a real
  sky with short spells they decide the switch rate.
- **Replies just after a switch:** 7–10 a state, no gross cost in Firefox
  (`switch.mjs`); in Chromium the replies within 1 s after a switch to the
  placeholders read 23.2 against 18.2 settled (8 replies, M26). Too few to
  tell.

## Per question

### 1. The sky, the runs, the machine

`runs.mjs` on every block.

- **Frames per run:** above. The quiet sky differs between browsers in
  its start (Firefox draws a crossfade of 144 frames at 30 fps before the
  sends in all but one run, Chromium never); during the sends both draw
  6–7 pictures a second. The busy sky reaches 60 in both. Fine for
  comparing states within a browser, which is all the stage does.
- **The quiet sky is driven by the bench's own replies:** posted pictures
  double during the sends (vitals lift the loop). A quiet sky in play has
  other messages too; the figure is for a reply every 0.5 s.
- **Broken runs:** M21 r2 `frame_rate` 0 quiet `wx-page` (62 sends without
  a commit) and M28 r1 default Firefox quiet `none` (63) share one
  signature: the page's message marks 51 s off the sends, 40 frames at 12
  fps, the replies handled in a clump. A bench or page fault, not a state.
  Neither was flagged by the series (no INVALID line in any `.txt` of the
  stage); the agent found them by eye. **A third, half-broken run was
  kept:** M21 r1 default Firefox quiet `none` (three surfaces, 10 sends
  without a commit, 9 replies unreadable at the start); its 70 readable
  replies give 23.3 / 32.5 as its pair (24.0), so the cell stands. The
  series should mark a run INVALID when more than 5 % of sends have no
  commit.
- **M28's broken run** was not "the block's first, right after the switch
  to `performance`": the first run was `auto:2d` at 07:56:31 (valid); the
  broken one was the ninth, at 08:03:41. M28 is 28 runs (the console's 29
  counts the profile step); M28b ran 08:25–08:30.
- **At rest:** still not recorded by the series (r5 asked for a load line).
  By the references it held: kitty unprompted 3.1–3.4 W in all 16 balanced
  runs, Firefox weather off 4.2–4.8 W. One outlier: M27 r1 `auto:2d` 7.3 W
  (cores 3.4) at the same CPU (19 %) as its pair (6.0 W); unexplained.
- **Order and drift:** shuffled rounds; round 1 minus round 2 over the
  default-Firefox cells of M23 and M26 −1.7 to +1.1 ms, with no sign that
  holds across the two blocks; references flat through the night (above).

### 2. Rule W against S3, recomputed

F3. Recomputed key cells (`cells.mjs`, rule W / S3, the two runs):

| default Firefox, unprompted | quiet | mixed | busy |
|---|---|---|---|
| weather off (M26) | 12.3, 12.0 | | |
| `none` (M26) | 24.2, 25.1 / S3 14.5, 17.4 | 19.7, 20.9 / S3 13.9, 15.9 | 16.2, 17.9 / S3 15.6, 16.4 |
| `auto:2d` (M26) | 14.9, 14.8 (= S3) | 16.9, 15.9 / S3 15.5, 15.4 | 16.6, 17.2 / S3 16.1, 15.4 |
| `auto:2d` (M27) | 13.4, 14.2 (= S3) | | |

The mixed sky split by part (`mixed.mjs`, M26, pooled): `none` 23.8 / 32
between flocks and 17.4 / 25 in a flock; `auto:2d` 16.4 / 27 and 16.7 /
24.5. So the mixed gain is all in the calm, as it should be, and the flock
on the placeholders is level. The part read from the commits agrees with
`auto`'s own switch log in 72–75 of 79 replies.

### 3. The candidate's figures

| claim (stage) | recomputed | verdict |
|---|---|---|
| default Firefox quiet 24–25 → 14.8–14.9 | four runs each (M26, M27): 22.6–26.1 → 13.4–14.9; pooled 24.3 / 32.5 → 14.2 / 26.8 | holds; −10 ms (−12 to −8), slow tenth −6 (−8 to −4) |
| mixed 20–21 → 16–17 | 19.7, 20.9 → 16.9, 15.9 | holds; one block, two runs; the per-part split agrees |
| busy level | 16.2, 17.9 → 16.6, 17.2 | holds (−0.1 ± 2.5) |
| `frame_rate` 0 quiet level with the weather off | 12.2–12.3 / 13.9–14.1 against 12.0–12.1 / 14.3–15.1 | holds, by any rule |
| `frame_rate` 0 mixed level | 12.4–12.8 / 16.4–18.1 against 12.0–12.1 / 14–15 | median holds; slow tenth 2–3 ms behind (the flock) |
| `frame_rate` 0 "20 → 12" | rule W; S3 would say 9.8 → 12.2 | holds if F3's missing strip check confirms |
| Chromium within 1 ms everywhere | quiet +0.2 (−0.4 to +0.7), slow tenth +2.6 (−0.2 to +5.6); busy +0.9 (S3); mixed +0.5, +2.8 (S3) | median holds quiet and busy; mixed open; slow tenth worse |
| +0.4–0.5 W quiet or mixed, none busy | quiet: the 2d page path 5.5–5.8 in six runs of M24–M26 and 6.0, 7.3 in M27, against `none` 5.2–5.4; mixed 7.6–8.0 against 7.3–7.5; busy level | holds (+0.3–0.7), with one run at +2 |
| typed: `frame_rate` 0 13.9–14.0 against off 13.5–14.4; default Firefox mixed 25 → 22 | the same | holds |
| the page's 2d draw 2.8–3.0 ms a shown frame | `mainMs / shown` 3.0–3.3 in M24–M26 | holds; its role does not (F2) |

**Two runs a cell:** enough for the quiet sky's 10 ms (replicated in four
blocks: the 2d page path read 13.4–15.1 in eight runs, `none` 22.6–26.1
in eight) and for "busy level" within about 2.5 ms. The mixed gain of 4
ms rests on one block; its direction is safe (it is the calm's gain, seen
in every block), its size is ±2. A slow-tenth difference under 3 ms
between two runs is not shown (r5); Chromium's +2.6 is seen in 5 of 6
runs and is probably real.

### 4. M22, M24/M25, M27, M28

- **M22:** F4.
- **M24/M25:** F2. The cells reproduce. Two smaller things: `wx-page:2d`
  read 14.6–15.1 in M24 and 13.8–13.9 in M25, and `nofront+wx-page:2d`
  15.7–17.7: a spread of 1–2 ms between blocks for one state, so "if
  anything 2 ms later" is within it. `hide+wx-page:freeze` and `hide+none`
  at 11.4–11.7 against the weather off 12.0–12.4 hold (the weather's CSS
  and a hidden placeholder cost nothing).
- **M27, text:** the Firefox cells reproduce (`none` + balloons 30.0–30.1,
  `auto:2d` + balloons 27.7–28.5; S3 = W, no early commit). Chromium: F1,
  27–29.5 with balloons, not 15–19. And what the stage did not say: **the
  balloons hold the output's DOM write itself**, 10.4–12.6 ms after the
  send in Firefox (3.3–4.3 without) and 14.5–16.4 in Chromium (7.4–7.7):
  7–9 ms of the balloons' cost is before any paint, in the main thread.
  That is where the next stage should look.
- **M27, pacing:** reproduces (60.0 fps, no frame lost after the launch,
  both states, both browsers). Two limits beyond the stage's own (rAF
  counts the main thread's frames): no game text was sent during the
  flights, and the Chromium window was 861 CSS px wide (Firefox 1728),
  half the canvas the bench uses.
- **M28:** reproduces. `frame_rate` 0 after a typed command 6.0–6.2
  against default Firefox 21.2–21.7 (weather off) and 18.5–18.9 (the
  candidate): **the line keeps its place**, by a margin no rule changes
  (the page path; weather off). Default Firefox unprompted with the
  candidate is 6.4, 9.0, 9.1, 10.0 in four runs: unstable, and F2 is why
  (5.8–6.3 without a sky picture before the reply, 12–14 with one). Note
  that with the placeholders on `performance` the early commit is rare in
  default Firefox (S3 differs from W in 1–5 replies of 79) and irregular
  with `frame_rate` 0 (19–74).

### 5. Sentences the data does not support

1. M21: "Chromium: placeholders within 1 ms of the weather off on either
   sky"; the Chromium busy rows of M21–M26 and the typed busy rows of M23
   (F1).
2. M26 and the stage's summary: "Chromium within 1 ms everywhere" (F1,
   verdict 5).
3. M27: Chromium "15–19 with a slow tenth of 28–36" with balloons; it is
   27–29.5 / 35–37 (F1).
4. M22: "`transferToImageBitmap` costs +8 W … a copy or a fresh, cleared
   allocation per frame"; "drawing … costs only +1.7 W" (F4).
5. M24: "the page canvases being shown at all: 2.5–3 ms" (a still
   `bitmaprenderer` canvas) (F2).
6. M25: "What remains for lead 4 is a page-sized canvas under see-through
   panes being part of the text's paint" (not for the 2d show) (F2).
7. M26: "the page's 2d draw costs 3 ms of main thread a shown frame, so a
   reply that lands on one waits for it; and the back canvas in the text's
   paint" (F2).
8. M28: "the page's 3 ms 2d draws and the back canvas leave a slow tenth a
   screen refresh later" (F2).
9. M23 and M26: "the strip check holds (S3 = W)" offered as the proof of
   the page path's commit: true by construction there (F3).
10. M28: the broken run "the block's first … right after the switch"; the
    times of M28b; "29 runs" (question 1).
11. M21: "Otherwise none invalid": r1 default Firefox quiet `none` lost 9
    replies at its start (harmless to the cell).

## What may be said

- With the sky controlled (seed 1, a day clock), the weather's delay in
  default Firefox is a calm-sky delay: 23–26 ms with the weather on
  against 12 off, 16–18 on a busy sky.
- `wx-page:auto:2d` takes default Firefox from 24 to 14 ms on a calm sky
  (slow tenth 32 → 27), from 20.5 to 16.5 on a sky with spells of birds,
  and leaves a busy sky as it is, for about +0.5 W. With `layout.frame_rate`
  0 the weather then costs nothing on a calm sky (12.2 against 12.0), on
  `balanced` and on `performance` (6.2 against 6.2).
- What is left in default Firefox is the sky's own pictures putting the
  refresh driver on vsync: a reply with no sky picture in the 200 ms before
  it is as fast as with the weather off.
- `frame_rate` 0 keeps its line in the report on `performance`: after a
  typed command 6 ms against 19–21 for default Firefox.
- Balloons in flight cost the text 15–18 ms in both browsers (Firefox
  28–30, Chromium 27–29.5), with or without the cure, and hold the DOM
  write itself 7–9 ms.

## What may not be said yet

- Any Chromium figure on a busy or mixed sky or with balloons taken by T;
  "a busy sky makes Chromium sooner".
- "Chromium no slower" with the candidate: the slow tenth is 1–5 ms worse
  on the page path, the mixed median is open.
- Where the watts of a busy sky go in Firefox beyond "taking the bitmaps
  puts the processor in its fast state".
- How much of real play the candidate covers, or what it does in a window
  without focus.
- Anything about the still 2d canvas, or about the switch picture with
  the 2d show.

## Checks worth doing, in order

1. Chromium's tables again by S2 and S3 (`cells.mjs`; no new runs).
2. One strip run of `frame_rate` 0, quiet, `none` (about 1 minute; F3).
3. The candidate without focus: default Firefox and Chromium, quiet and
   busy, `auto:2d`, the bench window unfocused (text and watts), against
   `none` unfocused.
4. A real sky: the worker's rate logged on a real clock for a few hours
   (dawn or dusk included), and one bench block unseeded, to know the
   share of time on each path and the switch rate.
5. The switch picture check (M23's capture) for `auto:2d`.
6. F2's lead: `auto:2d` with `wx-nolift` (no lift of a still loop by a
   message), default Firefox, quiet sky; prediction from F2: towards 12.
7. Two more Chromium runs of `auto:2d` on the mixed sky.
8. The series: INVALID when more than 5 % of sends have no commit; a load
   line in the state line (r5's request).
