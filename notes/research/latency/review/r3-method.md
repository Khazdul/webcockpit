# Method review, stage 93 (M1–M5), 2026-12-04

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s93/m{1,3,4,5}/`, not taken from the
bench summaries. Scripts: `review/scripts/r6lib.mjs`, `r6rules.mjs` (rule T
against stricter rules), `r6seq.mjs` (commit sequence per send), `r6cmd.mjs`
(command scenes), `r6claims.mjs` (every run in time order, repeats),
`r6boot.mjs` (two states, pooled). No browser, bench or build was started.

## Summary

The stage's tables reproduce under rule T (154 runs). The main result holds
(default Firefox, still page, unprompted: 26 → 7 ms). Two things are missing
and must be said: with `map-2d` the map's own picture comes later (4 → 42 ms
in default Firefox), and rule T is wrong in Firefox after a command (the
figures there are 19.5–22.9, not 16.3–20.7; the conclusion stands).

## a. Rule T with `map-2d` in Firefox: is the picked commit the text's?

Yes for unprompted scenes. Evidence, scene "um" (`r6seq.mjs m5 um`):

| Run | Commits per send (112–113 of 117) | 1st at | 2nd at | domOut at | 1st − domOut, min / median |
|---|---|---|---|---|---|
| Firefox base | map rectangle, whole window | 4.2 | 26.2–26.3 | 2.2–2.5 | text: 5.0 / 23.7–24.2 |
| Firefox `map-2d` | whole window, whole window | 7.3–7.4 | 42.4–42.5 | 1.6–2.3 | 3.9–4.5 / 5.0–5.7 |
| Firefox `map-2d`, text only | whole window | 6.6–6.8 | none | 1.1–1.5 | 4.6 / 5.3–5.5 |

- The first commit follows the output pane's DOM mark by at least 3.9 ms in
  every send, with the same lag as in the text-only scene, where it is the
  only commit and therefore the text's.
- The map scene adds exactly one commit per send that moves the map (112–113
  sends; the base has 112–113 map-rectangle commits). So the added commit
  is the map's, and it is the second.
- Chromium's damage is exact and shows the same order with `map-2d`: output
  pane first (9.4–10.2), map rectangle `1220,393,500,378` second (18.9–19.9).
- Stricter rule S (first commit over the output pane at or after `domOut`):
  7.4 / 8.4 and 7.4 / 8.3, the same as rule T. T ≠ S in 2 sends of 119.
- Limit: Firefox's damage cannot tell the two commits apart (both whole
  window). The argument rests on the lag and the count, not on pixels.

The base in "um" is confirmed by the same table (rule T = rule S). In "cm"
and "ct" rule T fails, in both arms: see f.

## c. Chromium: is "sooner" an artefact of the rule?

No. The same rule with exact damage picks an output-pane commit in both arms
(T = S in every send of um, cm, ct).

| Scene | Base: map, then text | `map-2d`: text, then map |
|---|---|---|
| um | 4.6–4.7, 12.3–13.4 (63–69 sends); text alone 10.0–10.8 (34–35) | 9.4–10.2, 18.9–19.9 (95–98) |
| cm | 2.8–3.0, 15.4–15.6 (102) | 12.3–12.6, 22.2–22.5 (56–71); one commit at 20.5 (40–55) |

- `map-2d` "um" (9.5, 10.3) equals the text-only figure (six base runs
  9.4–10.0). The base loses 1.5–2 ms when the text queues behind the map's
  commit. Real, and it is a swap: the map's picture is 14 ms later.
- The stage's sentence "with `map-2d` the first commit carries the text" is
  right; any reading that everything is in one commit is wrong (two commits
  in 87–91 % of sends in um).
- Default page: when the weather's frames flow, every commit damages the
  whole page and no rule can find the text's (base r2: 56 of 119 sends; r1:
  none; `map-2d`: 23–44). The weather's pattern differed between runs. The
  figure 12.4 → 9–10 is an indication, not a measurement.

## d. Spread between runs (rule S2, median per run)

| Client, scene, state | Runs | Medians | Range |
|---|---|---|---|
| Firefox, ut, base | 6 | 26.1–26.4 | 0.2 |
| Firefox, ut, `map-2d` (+ 2 no-noise) | 4 (6) | 6.6–6.8 | 0.2 |
| Firefox `frame_rate` 0, ut, base | 6 | 7.1–7.4 | 0.3 |
| Chromium, ut, base | 6 | 9.4–10.0 (p90 12.8–14.7) | 0.6 |
| Chromium, um / cm, one state | 2 | | 0.1–0.8 |
| Firefox, ct, base | 4 | 20.9–21.4 | 0.5 |
| Firefox, ct, `map-2d` | 4 | 20.6–22.9 | 2.3 |
| Firefox, cm, one state | 2 | | 1.5–1.6 |
| Firefox, default page, one state | 2 | | 1.3–2.6 |
| kitty, ut / ct | 8 / 4 | 5.8–6.8 / 5.7–6.6 | 1.0 / 0.9 |

Two runs of 119 sends are enough for every difference of 1.3 ms or more in
Firefox on the still page, unprompted (spread 0.2–0.3). They are thin for
Chromium (1–2 ms against 0.6–0.8) and not enough for "not slower" in
Firefox after a command (see f).

## e. Drift

None. 158 state lines: unlocked, dpms on, workspace 9, no INVALID. Battery
Charging until 19:28 (M1 round 1 and half of round 2), Full after. Firefox
base: 26.2, 26.2 (Charging), then 26.1, 26.3, 26.4, 26.3, 26.2, 26.3 to
22:31. kitty unprompted: 6.8, 5.8, 6.7, 6.7, 6.0, 6.5, 6.6, 6.1, no trend.
`dist-trial2` was built 20:22:53 and not touched between M4 and M5.

## f. After a command (Firefox "ct", "cm")

`r6cmd.mjs`: 14–25 commits a run land between 1 ms before and 1 ms after
`domOut`, then nothing until +4 ms. On vsync the compositor's commit and
the page's tick come from the same vsync; that commit is the previous
picture. Rule T takes it (it only asks for a commit after the first DOM
mark); rule S takes those just after `domOut`. Rule S2 = first commit over
the output pane at or after `domOut` + 1.5 ms.

| Scene, state | Rule T (stage) | Rule S2, median / p90 | Key → text minus wait |
|---|---|---|---|
| ct base (M4, M5) | 18.9, 17.4, 16.3, 19.5 | 20.9, 21.2, 21.0, 21.4 / 30.5–32.8 | 21.5–22.3 |
| ct `map-2d` | 19.7, 20.4, 18.5, 17.1 | 22.9, 22.0, 20.6, 21.1 / 31.6–32.7 | 21.5–23.6 |
| ct map pane off | 18.9, 17.6 | 21.2, 21.6 / 31.7–32.0 | |
| ct `map-bitmap` | 20.3, 19.4 | 21.0, 21.2 / 29.7–32.3 | |
| cm base | 20.7, 20.0 | 22.7, 21.2 / 31.5–33.0 | 23.3, 21.9 |
| cm `map-2d` | 18.9, 18.7 | 21.1, 19.5 / 31.3–31.7 | 21.8, 20.3 |

- "16.3 and 19.5 for the base alone" was the rule, not the browser: 15 sends
  of 117 in that run took a commit before `domOut`.
- Distribution, pooled, p10 / p25 / p50 / p75 / p90: ct base 11.5 / 15.4 /
  21.2 / 26.5 / 31.7; ct `map-2d` 12.1 / 16.6 / 21.7 / 27.2 / 32.3. It is one
  wide hump from 8 to 34 ms (the text takes the vsync after its paint), not
  two peaks; median and p90 are a fair summary if p25 and p75 are added.
- ct, `map-2d` minus base: +0.6 ms, 95 % −1.0 to +2.0 (bootstrap over runs
  and sends). M4's pair says +1 to +2, M5's −0.4. Not slower is not shown
  to within 1 ms; slower is not shown either.
- cm: −2.4 ms, 95 % −4.0 to +1.1. No difference shown. The map's picture:
  about 10 → 34.6 ms.
- Chromium and `frame_rate` 0 after a command: rule T is right there
  (smallest lag to `domOut` 3.8–6.5 ms).

## g. Could `map-2d` look good without being good?

- Same fresh profile, 15 s warm-up, window 1728 × 972 at DPR 2 (Chromium
  970) in every run of both arms; flags read back in every run; the worker
  drew 0 frames in text-only scenes and 117 during the 120 sends of map
  scenes in both builds (the stage's "121–122" counts the warm-up too).
- **Not proven: that the page drew the map.** `verify` counts the worker's
  frames, not the bitmaps put on the page's canvas. What the dumps show: one
  extra commit per moving reply, in Chromium with the base's map rectangle
  as damage. That says something was repainted there, not what. The pixel
  check was headless Firefox at DPR 1; the bench ran headed at DPR 2.
  Check to make: a screenshot of base and `map-2d` after the same moves in
  headed Firefox and Chromium at DPR 2, and a counter of frames drawn on the
  page in `verify`.
- The `css-contain` run has no read-back that the rule applied
  (`css-layer` uses the selector that `css-hidden` proved).
- The series header prints the repository's HEAD, not the build's commit.

## h. The mechanism (M2)

- Established by intervention (M1, M3, M4, 2 runs each, spread 0.2): the
  wait goes away when the worker's placeholder canvas is not painted (pane
  off 6.5–6.7, `visibility:hidden` 6.5–6.8, `display:none` 6.8–7.1, 2D
  canvas 6.6–6.8, `<img>` 6.7, WebGL on the page 6.7–6.8) and stays with a
  layer or containment (26.2–26.3). The worker drew nothing (counter 0).
- Observed once, 30 sends, markers only: `ImageBridgeTransaction` with
  every paint when the map is on, an early skipped composite, the real one
  at the next vsync.
- Interpretation: "used up the one composite outside vsync", "the vsync
  source starts cold". Say "the profile suggests". Allowed: "a placeholder
  canvas of a worker's OffscreenCanvas in the painted page costs default
  Firefox 161 about 20 ms on a still page".
- The base is not a fixed 26 ms: 60 % of sends at 24–28, 26 % under 20
  (p10 11.4). Mean 23.4 → 7.1 ms; median 26.2 → 6.8.

## Verdict per claim

| # | Claim | Verdict |
|---|---|---|
| 1 | All panes on 26 ms, map pane off 6.6; other panes do not matter | Holds with wording: the character pane costs 0.6 ms (25.5–25.6 against 26.1–26.4). With the map off the other three cost 3 ms (6.6 against 3.6): the next lead |
| 2 | The canvas being painted, not the worker drawing | Holds |
| 3 | Flush in the message task gains nothing; trial active | Holds: active (message → output DOM 1.6 → 1.0 Firefox, 3.2 → 2.4 Chromium; 120 flushes). Chromium p90 12.5–13.0 against 12.8–14.7 in six base runs: at most 1 ms, not shown |
| 4a | `map-2d`: 26 → 7 ms, also when the map moves | Holds: 26.2 / 27.5 → 6.8 / 7.7 (text only, 6 and 4 runs), 26.3 / 27.1 → 7.4 / 8.4 (map moves, 2 and 2) |
| 4b | Never slower beyond spread | Holds with wording, **for the text only**. Firefox after a command: "no difference shown, under 2 ms either way not excluded" |
| 4c | 1–3 ms sooner where the map moves, `frame_rate` 0 and Chromium | `frame_rate` 0 holds: 9.6–9.8 → 8.0, 8.4 → 7.0–7.1. Chromium holds with wording: still page 1–2 ms in two runs each (um −1.7, 95 % −2.3 to −0.9; cm −1.4, −2.3 to −0.2). Default page: indication only |
| 5 | Nothing gained after a command or on the default page in Firefox | Holds (corrected figures in f; default page 15.9, 17.3 against 15.4, 16.7) |
| 6 | `warm` worse; `bitmaprenderer` 2 ms slower; noise no matter | Holds: 27.3–28.1 / 34 (output DOM at 10 ms); 8.7–8.8 and 9.3; 6.8, 6.8 against 6.6–6.8 |

## Numbers the stage may print (median / p90, ms)

- Default Firefox, still page, unprompted, text only: base 26.1–26.4 /
  26.9–29.3; `map-2d` 6.6–6.8 / 7.6–7.8. Map moves: 26.2–26.3 / 26.9–27.2 →
  7.4 / 8.4–8.5.
- The map's own picture, map moves, unprompted: default Firefox 4.2 → 42.4;
  `frame_rate` 0 4.5–4.7 → 14.2–15.0; Chromium 4.8–5.2 → 19.1–19.9. Text and
  map both shown: 26.3 → 42.5, 9.7 → 14.6, 13 → 19.5.
- `frame_rate` 0: text only 7.1–7.4 both; map moves 9.6–9.8 → 8.0.
- Chromium: text only 9.4–10.0 both; map moves 11.5–11.6 → 9.5–10.3.
- After a command: the S2 column in f.

## Must fix before the change is called an improvement

1. Print the map's own picture beside the text's, and say the two swapped.
   Remove "not measured" for it. The owner decides whether text at 7 and map
   at 42 beats text at 26 and map at 4.
2. Replace rule T by S2 for Firefox after a command; reprint M4 and M5.
3. Say who gains: weather off and blink off. Measure blink on (run R1).
4. Prove the map is drawn at DPR 2 in both browsers (g) and add the counter.
5. M6 on the built change must report the map-rectangle commit as well, and
   the build should try to bring it down (the frame reaches the page after
   the text's paint and then waits two vsyncs in default Firefox).

## Extra runs required

- **R1 (must):** default Firefox, weather off, caret blink **on**, all panes
  on, scenes ut and um, base and `map-2d`, 2 runs × 120 sends each, shuffled
  (8 runs), kitty ut in the series.
- **R2 (only if "not slower after a command" is to be printed):** default
  Firefox, ct, base and `map-2d`, 4 runs × 120 each, alternating A B B A
  (8 runs), rule S2.
- **R3 (only if the Chromium gain is to be printed as a figure):** Chromium,
  um and cm, base and `map-2d`, 2 more runs × 120 each (8 runs).

## Should fix (wording)

- "About 20 ms per reply" → median; mean 16 ms; a quarter of replies were
  already under 20 ms.
- M1: "the other three panes cost nothing there" → character 0.6 ms.
- M5: "one frame per reply (121–122)" → 117 frames in 120 replies.
- M5 default page, Chromium: mark as an indication.
- M2: mark the compositor story as a reading of one profile.

## Unmeasured and relevant for shipping

- Blink on with weather off; how many users run with the weather off.
- Smoothness of dragging and zooming the map with `map-2d` (a frame per
  pointer move through worker → page → paint), and its cost in CPU and
  battery (one more full-size bitmap per frame).
- Other machines and systems: one laptop, Wayland (Hyprland), Firefox 161,
  Chromium 158, DPR 2, 60 Hz. Windows, macOS, X11, 120 Hz, other GPUs: none.
- A real profile (extensions, saved settings, long scrollback), a long
  session, and real MUME traffic instead of one reply every 300–600 ms.
- Whether the picture is on the glass sooner: the figure is the commit to
  the compositor, not the screen.
