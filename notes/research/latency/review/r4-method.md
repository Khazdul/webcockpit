# Method review, stage 93 (M7–M10), 2026-12-05

Reviewer: independent, read-only. Every figure below is recomputed from the
dumps in `~/.cache/webcockpit-latency/s93/m{7,8,9,10}/` (182 runs), not taken
from the bench summaries or from `r7text.mjs`. No browser, bench or build was
started. Machine-readable result: `r4-numbers.json` (made by
`scripts/r8final.mjs`).

Scripts (`review/scripts/`): `r8lib.mjs` (helpers, written apart from
`r6lib`/`r7text`), `r8runs.mjs` (every run in time order), `r8keys.mjs` (runs
under the report's keys, rules S2 and S3), `r8weather.mjs`, `r8regime.mjs`,
`r8lag.mjs` (weather: sends split by picture flow; lag histograms),
`r8rate.mjs`, `r8burst.mjs` (pictures per second through a run), `r8idle.mjs`
(the page at rest), `r8map.mjs` (the map's own picture), `r8verify.mjs`
(labels against verify lines and state lines), `r8final.mjs` (the final
numbers, comparisons and facts).

## Summary

- `r7text.mjs` is right for what it computes: its S2 median and p90 equal
  mine in all 181 readable runs (largest difference 0.005 ms). The stage's
  M7, M9 and M10 tables reproduce. The M8 table uses the bench's own median
  (upper median, first reply included), which is up to 0.5 ms from the
  interpolated one for kitty (10.4 against 9.9 in one run).
- The still-page results hold: 31.6–32.2 → 11.9–12.3 ms for default Firefox,
  and the power profile's gain.
- Seven things must change before the report prints (below): the weather
  rows, two comparisons with the terminals, MMapper's cost for tt++, what
  may be said under `performance`, the page-at-rest figures, the map's own
  picture, and four sentences of the draft.

## Must fix

### F1. "Weather on" is two states, and rule S2 is wrong while pictures flow

Evidence (`r8rate.mjs m9 'w-on|w-rain|idle'`, `r8regime.mjs`, `r8lag.mjs`):

- A clear day drew 7–10 pictures a second while replies came (3 a second at
  rest) and then, at a moment that differed per run (25–50 s in, or never),
  60 a second, mostly until the end of the run. One Firefox run went back
  after 25 s. Chromium's idle run: 5 a second for 9 s, then 60. Rain: 31–35
  a second, then 60. The "7 to 37 a second" of the stage log and the idle
  figure of 33 a second are mixtures of these. Probable cause of the 60:
  the day-life module asks for the full rate while a flock or a bug is in
  the sky (`src/weather/worker/daylife.ts:269`); not verified in the dumps.
  How much of real play is spent in each state was not controlled and is
  not known.
- The weather is drawn by a worker, so its commits do not carry the main
  thread's paint. In default Firefox with pictures flowing, the first
  commit after the output pane's DOM mark is spread evenly over 0–18 ms
  after the mark (125 sends). On a still page no text commit came sooner
  than 3.6 ms after its DOM mark, in either power profile (Chromium 3.8).
  S2 (mark + 1.5 ms) therefore takes commits that cannot hold the text:
  up to 30 of 119 sends per weather run (1–13 in most), 0–3 on still
  pages.
- Rule S3 = S2 with the floor at 3.6 ms (Chromium 3.8). On still pages S3
  equals S2 (largest change of a median 0.1 ms). In the weather rows it
  moves the typical by up to 2.1 ms:

  | Key | S2 (stage log) | S3 | 
  |---|---|---|
  | `ff.clear.text.own` | 13.0–13.2 | 14.7–14.8 |
  | `ff.rain.text.own` | 14.5–16.9 | 16.6–18.6 |
  | `ff.clear.text.cmd` | 23.8–24.0 | 24.7–25.0 |
  | `ffs.clear.text.cmd` | 7.2–8.2 | 8.8–8.8 |
  | `ffs.rain.text.own` | 7.1–9.5 | 8.1–9.9 |
  | `ffs.clear.text.own` | 9.1–9.8 | 9.4–9.9 |
  | `cr.clear.text.cmd` | 17.8–18.4 | 17.8–19.5 |

- S3 is still the early end for default Firefox while pictures flow: a
  commit 3.6–6 ms after the mark may be a weather frame begun before the
  text. S4 (floor = the still page's median lag, 6.3 ms) is the late end.
  S2-next (the commit after S2's) is a hard upper bound only; it assumes
  the text never makes the first frame, which the lag histograms contradict
  for Chromium and for `frame_rate` 0 (their commits cluster 3–9 ms after
  the mark, as on a still page).
- By state of the sky (sends pooled over both runs; median / p90):

  | Key | Sky | Sends | S3 | Late end (S4, Firefox only) | S2-next |
  |---|---|---|---|---|---|
  | `ff.clear.text.own` | quiet | 172 | 15.4 / 28.7 | | |
  | | moving | 63 | 13.0 / 21.7 | 14.9 / 23.7 | 29.6 |
  | `ff.rain.text.own` | 30 a second | 176 | 18.8 / 27.7 | 20.6 / 29.9 | 36.9 |
  | | 60 a second | 62 | 14.4 / 22.5 | 16.4 / 23.3 | 28.0 |
  | `ff.clear.map.own` | quiet | 236 | 16.7 / 27.2 | | |
  | `ff.clear.text.cmd` | quiet | 192 | 25.3 / 33.4 | | |
  | | moving | 38 | 21.1 / 31.9 | 21.6 / 31.9 | 31.9 |
  | `ffs.clear.text.own` | quiet | 173 | 9.9 / 12.3 | | |
  | | moving | 63 | 8.1 / 11.4 | | 13.8 |
  | `ffs.rain.text.own` | 30 a second | 151 | 10.2 / 14.4 | | 16.7 |
  | | 60 a second | 87 | 6.7 / 9.2 | | 11.8 |
  | `ffs.clear.map.own` | quiet | 221 | 11.9 / 14.5 | | |
  | `ffs.clear.text.cmd` | quiet (15–25 a second after the key) | 90 | 11.3 / 13.7 | | |
  | | moving | 142 | 7.6 / 10.3 | | 10.8 |
  | `cr.clear.text.own` | quiet | 195 | 14.2 / 18.6 | | |
  | | moving (one run) | 42 | 17.1 / 21.8 | | 32.1 |
  | `cr.rain.text.own` | 30 a second | 91 | 16.0 / 20.1 | | 30.8 |
  | | 60 a second | 147 | 18.5 / 23.9 | | 32.1 |
  | `cr.clear.map.own` | quiet | 132 | 14.2 / 19.2 | | |
  | | moving | 106 | 20.3 / 29.7 | | 34.9 |
  | `cr.clear.text.cmd` | quiet | 126 | 17.9 / 30.1 | | |
  | | moving | 106 | 19.1 / 28.8 | | 32.1 |

- What this changes in the verdicts: default Firefox pays about 3 ms in
  the typical for a clear day (not 1) and 4–5 with the map moving; the
  slow tenth is 26–28 against 14–15. A quiet sky is the worse case for
  default Firefox, a moving one the worse for Chromium (+3 ms).

### F2. Two comparisons with the terminals do not hold

- **"For a step or a look … level" (stage log, M8 verdict).** Against tt++
  through MMapper, default Firefox with the map moving is 12.1–13.1 against
  9.9–11.3: 0.8 to 3.2 ms behind, 1.9 on average. Level only against
  Mudlet through MMapper (12.3–12.7). The log's "10.4–12.9" mixed tt++,
  Mudlet and the command scene.
- **Draft: "Firefox with the setting is at most about 4 ms behind tt++"
  after a command.** That sets the browser's text-only scene against the
  terminals' room scene. Like for like (text): 13.7–14.6 against 7.7–8.5,
  5–7 ms behind. After a command with the map moving only default Firefox
  was measured (22.1–25.1).

### F3. MMapper's cost for tt++ is smaller than printed, and plain text is not free

Same-series pairs, typical, through MMapper minus direct (rooms: minus the
direct-rooms control):

| | tt++ in kitty | Mudlet |
|---|---|---|
| Plain text, unprompted | +0.7, +2.0, +0.6, +0.8 (M8, M9) | +0.4, +0.5 |
| Plain text, after a command | +0.7, +0.6, +0.7, +1.0 | +0.4, 0.0 |
| Room, unprompted | +2.6, +2.1 (M8); M9's 10.4–11.3 against M8's control: +2.0 to +3.5 | +3.5, +4.2 |
| Room, after a command | +3.4, +5.7; M9's 11.4–12.1: +3.9 to +5.1 | +3.9, +4.6 |

"A room costs 3 to 5 ms" holds for Mudlet and for tt++ after a command.
For tt++ unprompted it is 2 to 3.5. Slow tenth: +3.5 to +5 unprompted,
+5 to +10 after a command (tt++), +5 (Mudlet). Plain text through MMapper
is later in all eight tt++ pairs: about 1 ms, not "0.3".

### F4. What the performance profile supports

Sound: A B A B, each cell twice, state lines agree with the labels in all
28 runs (`profile=`, `epp=`), balanced rows equal M7 and M9 (Firefox
11.9–12.1 against 12.0–12.3), repeats within 0.7 ms, no order effect.

| | balanced | performance | gain (typical) |
|---|---|---|---|
| Firefox, unprompted | 11.9–12.1 / 14.9–15.4 | 5.8–5.8 / 6.9 | 6.1–6.3 |
| Firefox, after a command | 25.2–25.9 / 34.8–35.0 | 20.9–21.4 / 30.9–32.3 | 3.8–5.0 |
| Firefox `frame_rate` 0, after a command | 13.9–14.5 / 16.5–16.8 | 5.9–6.1 / 6.6–6.9 | 7.8–8.6 |
| Chromium, unprompted | 14.5–14.6 / 20.6–21.1 | 8.6–8.7 / 10.8–11.5 | 5.8–6.0 |
| Chromium, after a command | 22.1–22.5 / 35.3–36.5 | 12.5–12.6 / 24.1–24.5 | 9.5–10.0 |
| tt++ in kitty, unprompted | 7.1–7.7 / 11.5–11.7 | 5.6–6.2 / 10.3–10.4 | 0.9–2.1 |
| tt++ in kitty, after a command | 6.9–7.3 / 11.2–11.3 | 5.9–6.3 / 10.0–10.3 | 0.6–1.4 |

Package power while replies come: +1.0 to +2.3 W.

- May say: under `performance`, for plain text arriving on its own with
  the weather off, Firefox is level with tt++ in kitty connected directly
  (5.8 against 5.6–6.2), and its slow tenth is sooner (6.9 against 10.3).
  The same for Firefox with `frame_rate` 0 after a command (5.9–6.1
  against 5.9–6.3).
- Must not say: "level with tt++" without "direct, plain text, weather
  off, performance profile". Not measured under `performance`: any room or
  map scene, the weather, MMapper, Mudlet, `frame_rate` 0 unprompted (the
  draft's key `ffs.perf.text.own` has no data; the measured one is
  `ffs.perf.text.cmd`). Default Firefox after a command stays 15 ms behind
  tt++ and Chromium 6.5.
- Must say: one laptop; the profile changed `energy_performance_preference`
  from `balance_performance` to `performance` (governor `powersave` in
  both); two runs of 119 replies per cell; a desktop computer or another
  laptop may gain less or nothing.
- kitty's 6–7 ms is its own timer, not the machine: its replies are spread
  evenly from 2 to 12 ms (952 replies pooled). That is why the profile
  moves it by 1 ms only.

### F5. The page at rest: `r7text.mjs` counts the end of the sends

`r8idle.mjs`. The idle phase starts at the last reply, and Firefox draws
23–28 pictures in its first second (also a burst 1–2 s after the first
reply). The last 15 s of the 20:

| State | Firefox, pictures/s | within 200 ms after a picture | Chromium, pictures/s |
|---|---|---|---|
| Weather off | 0.1 (r7text: 1.3) | 3 % (r7text: 7 %) | 1.9 |
| Stones counting | 0.3 | 7 % | 1.9 |
| Blink on | 2.2 | 41 % | 3.8 |
| Weather on, quiet sky | 3.3 | 61 % | 5 (first 9 s) |
| Weather on, moving sky | (not in the idle run; 60 in the send runs) | 100 % | 60 |
| Rain | 52 | 100 % | 60 |

- Chromium at rest with everything off still commits 1.7 times a second:
  a 1 × 18 px rectangle at the input line (`s:20,1023,1,18`), its own text
  caret. ADR 0191's "a page at rest paints nothing" is true for Firefox
  only. For the builders, not for the report's main text.
- The share "within 200 ms" is a Firefox mechanism. It fits the latency
  rows (blink 41 % → typical nearly unchanged, slow tenth 22–26; quiet
  weather 61 % → typical +3). Do not print it for Chromium.
- "Pictures per second during the sends" for `frame_rate` 0 (14–26 on a
  still page) is not a rate: 535–1274 commits fall in one second, 1–2 s
  after the first reply, then one per reply (`r8burst.mjs`). At most 3 of
  119 replies fall in it. Do not print that figure.

### F6. The map's own picture, at rest

The draft's facts (4 → 42, 15, 20 ms) are M6's, with the machine busy. At
rest, map moving, weather off, median (`r8map.mjs`):

| | before ADR 0190 (M7) | now (M7, M9; 4 runs) |
|---|---|---|
| Firefox | 7.7–7.8 | 47.8–48.4 |
| Firefox `frame_rate` 0 | 8.0 | 23.4–24.8 |
| Chromium | 8.2–8.7 | 24.4–26.0 |

### F7. Sentences of the draft that the data does not carry

- "A blinking cursor leaves the typical reply where it was": 12.3–13.6
  against 11.9–12.3 over four runs. Say "at most 1.5 ms later"; the slow
  tenth 22–27 against 14–15 stands. The draft's `assume` for it fails
  with M9 (verdict `maybe-behind`).
- "a spell's countdown" in the list of what puts Firefox on the screen's
  rhythm: the stones cost nothing measurable (below). Remove it.
- "Turn the weather effects off when every millisecond counts": true for
  Firefox as installed and for Chromium's unprompted text under a moving
  sky. False for Firefox with `frame_rate` 0 (2–3 ms sooner with the
  weather on) and for Chromium after a command (2–5 ms sooner).
- "The weather cost 2 to 3 W": clear day +1.3 to +3.5 W in Firefox, +0.3
  to +1.7 in Chromium, +0.6 to +4.3 with `frame_rate` 0 (by how long the
  sky moved); rain 8–12 W in all in Firefox (with and without the
  setting) against 4, 6.5 in Chromium against 3.5.
- "about 1.4 ms later for tt++" (plain text through MMapper): 1.0 on
  average over four pairs (0.6 to 2.0).

## Should fix

- **"With `frame_rate` 0 the weather makes text sooner because the machine
  is kept awake."** The effect is real and not only the rule: the output
  pane's DOM mark, a page-side time, is at 1.5–1.9 ms under a moving sky
  against 3.7–4.5, and under a quiet sky the commit follows the mark 1–2 ms
  sooner than with the weather off (no early commits there to mislead S2).
  S2 overstated it by 0.3–1.6 ms. The cause is not shown: an awake machine
  (package power 4.7–11.6 W against 4.0; M10 gives the same size of gain)
  and a compositor already running cannot be told apart. Say "consistent
  with", not "because". Chromium after a command shows the same sign
  (17.8–19.5 against 21.6–22.9) and the log does not mention it.
- **M7's lost run** (`M7_r1_firefox_ut_built`: no commits recorded, no
  marks) is not marked INVALID by the series, and the log says "none
  invalid". Say "one run lost". The state has five other runs.
- **Battery state** read "Not charging" 04:11–04:23 and "Charging"
  04:24–04:56 during M9 round 2 (mains throughout). No shift: Firefox
  12.3 (Full) and 12.0 (Charging). Mention it in the method note.
- **Mudlet** has two runs per cell, in M8 only. Its comparisons with the
  browsers cross series (M8 against M7/M9/M10); kitty's M8 and M9 rows
  agree (8.0, 8.8 and 8.1, 8.8), which supports doing so.
- **Rain is not in the verify line** (clear and rain read back alike);
  the rate shows it (31–35 a second from the first second).
- **RAPL wrapped** in one M1 and one M5 run (negative watts in a naive
  reading); the busy-machine range is 24.7–33.4 W without them.
- **The draft's verdict rule** takes the gap between the runs' extremes
  and then asks for more than the spread again. With `S_TERM` = 2 a room
  through MMapper for tt++ reads "at most about 4 ms behind, and in some
  runs no difference", although every pair shows 2 ms or more. Use the
  spreads below once, not doubled.

## Checked and fine

- **The bench edit during M8** (about 02:12): the committed difference is
  the weather, stones and idle options, all inert without their variables.
  The one run on the old file (`kitty u mmapper rooms` r1: 11.0 / 16.7)
  lies between its repeats (9.9, 10.4, 11.3). No sign of an effect.
- **Labels against verify lines** (`r8verify.mjs`): weather, layers,
  blink, panes, stones (four, counting: the fills fell during the run),
  clock, map drawn at DPR 2, build URL, MMapper's map loaded and its
  window hidden at start and end, state lines (unlocked, workspace 9): no
  mismatch in 182 runs. Window 1728 × 972 (Chromium 970) in every run.
- **Drift:** none. Default Firefox, still page, unprompted, in time order:
  12.2 (01:30), 12.3, 12.0, 12.1, 11.9 (05:34).
- **Rule S2 on still pages and after a command:** stands (S3 changes
  nothing there, except Firefox after a command with the map moving:
  21.7–24.5 → 22.1–25.1).
- **The busy evening:** package power 24.7–33.4 W in M1–M6, 2.8–5.2 W in
  M7–M10 with the weather off. The 5 ms shift is in the data.

## What the report may print

Balanced profile, machine at rest, ms from the reply's arrival to the
commit with the text. Typical and slowest tenth as [lowest run – highest
run]. Browsers: rule S3. Terminals: the first commit after the reply.

### MUME Cockpit, weather off (still page)

| Key | Typical | Slowest tenth | Runs | Series |
|---|---|---|---|---|
| `ff.off.text.own` | 11.9–12.3 | 14.2–15.4 | 5 (1 lost) | M7 M9 M10 |
| `ff.off.map.own` | 12.1–13.1 | 15.1–16.3 | 4 | M7 M9 |
| `ff.off.text.cmd` | 25.1–27.0 | 34.5–35.6 | 6 | M7 M9 M10 |
| `ff.off.map.cmd` | 22.1–25.1 | 31.2–34.6 | 2 | M9 |
| `ffs.off.text.own` | 11.8–12.1 | 13.5–15.5 | 4 | M7 M9 |
| `ffs.off.map.own` | 12.7–13.4 | 15.3–16.1 | 4 | M7 M9 |
| `ffs.off.text.cmd` | 13.7–14.6 | 16.1–16.9 | 6 | M7 M9 M10 |
| `cr.off.text.own` | 14.3–14.6 | 18.8–21.9 | 6 | M7 M9 M10 |
| `cr.off.map.own` | 13.7–14.8 | 19.6–22.9 | 4 | M7 M9 |
| `cr.off.text.cmd` | 21.6–22.9 | 32.2–36.5 | 6 | M7 M9 M10 |
| `ff.blink.text.own` | 12.3–13.6 | 22.0–26.6 | 4 | M7 M9 |
| `ffs.blink.text.own` | 11.6–11.9 | 14.2–15.2 | 2 | M9 |
| `cr.blink.text.own` | 13.8–14.4 | 21.8–23.9 | 2 | M9 |
| `ff.stones.text.own` | 11.9–12.0 | 14.9–15.5 | 2 | M9 |
| `ffs.stones.text.own` | 12.2–12.2 | 15.1–15.2 | 2 | M9 |
| `cr.stones.text.own` | 14.1–14.5 | 19.7–20.1 | 2 | M9 |
| `ff.nomap.text.own` | 11.8–11.8 | 13.7–14.6 | 2 | M9 |
| `ffs.nomap.text.own` | 11.8–11.9 | 13.9–14.0 | 2 | M9 |
| `cr.nomap.text.own` | 14.1–14.7 | 19.4–20.2 | 2 | M9 |

`ffs.off.map.cmd` and `cr.off.map.cmd`: not measured.

### MUME Cockpit, weather on (per run; each run mixes a quiet and a moving sky)

| Key | Typical | Slowest tenth | Runs |
|---|---|---|---|
| `ff.clear.text.own` | 14.7–14.8 | 26.2–28.3 | 2 |
| `ff.clear.map.own` | 16.5–17.5 | 26.5–27.4 | 2 |
| `ff.clear.text.cmd` | 24.7–25.0 | 32.5–33.7 | 2 |
| `ff.rain.text.own` | 16.6–18.6 | 26.2–27.5 | 2 |
| `ffs.clear.text.own` | 9.4–9.9 | 11.9–12.2 | 2 |
| `ffs.clear.map.own` | 11.7–11.8 | 14.4–14.5 | 2 |
| `ffs.clear.text.cmd` | 8.8–8.8 | 12.4–12.9 | 2 |
| `ffs.rain.text.own` | 8.1–9.9 | 12.4–13.5 | 2 |
| `cr.clear.text.own` | 14.2–15.4 | 18.9–21.0 | 2 |
| `cr.clear.map.own` | 15.1–17.3 | 23.1–29.7 | 2 |
| `cr.clear.text.cmd` | 17.8–19.5 | 27.2–29.6 | 2 |
| `cr.rain.text.own` | 16.8–18.1 | 22.0–23.4 | 2 |

Print these with the sentence under "Required wordings", or print the
table of F1 by state of the sky (`weather` in the JSON). For default
Firefox under a moving sky or rain give the range S3–S4 (13–15 clear,
19–21 rain at 30 a second).

### Terminals

| Key | Typical | Slowest tenth | Runs | Series |
|---|---|---|---|---|
| `tt.direct.text.own` | 6.8–8.0 | 11.3–11.8 | 8 | M7 M8 M9 M10 |
| `tt.mm.text.own` | 8.0–8.8 | 12.0–12.4 | 4 | M8 M9 |
| `tt.direct.room.own` | 7.8–8.4 | 11.6–11.7 | 2 | M8 |
| `tt.mm.room.own` | 9.9–11.3 | 15.2–16.7 | 4 | M8 M9 |
| `tt.direct.text.cmd` | 6.9–7.9 | 11.2–11.8 | 6 | M8 M9 M10 |
| `tt.mm.text.cmd` | 7.7–8.5 | 12.2–12.9 | 4 | M8 M9 |
| `tt.direct.room.cmd` | 7.0–7.5 | 11.2–11.8 | 2 | M8 |
| `tt.mm.room.cmd` | 10.9–12.7 | 17.4–20.9 | 4 | M8 M9 |
| `mudlet.direct.text.own` | 8.6–8.7 | 10.7–10.8 | 2 | M8 |
| `mudlet.mm.text.own` | 9.1–9.1 | 11.2–11.5 | 2 | M8 |
| `mudlet.direct.room.own` | 8.5–8.8 | 10.3–10.7 | 2 | M8 |
| `mudlet.mm.room.own` | 12.3–12.7 | 15.4–15.9 | 2 | M8 |
| `mudlet.direct.text.cmd` | 8.6–8.8 | 10.4–10.5 | 2 | M8 |
| `mudlet.mm.text.cmd` | 8.8–9.0 | 11.0–11.4 | 2 | M8 |
| `mudlet.direct.room.cmd` | 8.3–8.6 | 10.6–10.7 | 2 | M8 |
| `mudlet.mm.room.cmd` | 12.5–12.9 | 15.7–16.1 | 2 | M8 |

These drop the first reply and interpolate the median; the stage log's M8
table differs by up to 0.5 ms.

### Before and after the two fixes (weather off, at rest)

| Key | Before (`dist-base`) | Now |
|---|---|---|
| Firefox, text | 31.6–32.2 / 35.2–36.9 (4 runs, M7 M8) | 11.9–12.3 / 14.2–15.4 |
| Firefox, map moves | 32.3–32.5 / 35.4–35.5 | 12.1–13.1 / 15.1–16.3 |
| Firefox, after a command | 25.9–27.0 / 33.6–34.8 (M8) | 25.1–27.0 / 34.5–35.6 |
| `frame_rate` 0, text | 11.8–12.0 (M8) | 11.8–12.1 |
| `frame_rate` 0, map moves | 13.3–13.4 | 12.7–13.4 |
| `frame_rate` 0, after a command | 13.5–13.9 (M8) | 13.7–14.6 |
| Chromium, map moves | 15.9–16.0 / 21.3–21.9 | 13.7–14.8 / 19.6–22.9 |

- ADR 0190: default Firefox, unprompted, 19 to 20 ms sooner, with or
  without the map moving. Chromium with the map moving 1 to 2 ms sooner.
  Nothing after a command, nothing with `frame_rate` 0. The price: the
  map's own picture (F6).
- ADR 0191 (the cursor steady by default): the slow tenth in default
  Firefox 22–27 → 14–15 ms, the typical at most 1.5 ms. Nothing in
  Chromium or with `frame_rate` 0.

### Comparisons (typical; gap between the runs' extremes)

Against tt++ and Mudlet through MMapper; + is behind.

| Scene | Client | against tt++ | against Mudlet |
|---|---|---|---|
| Plain text, unprompted, weather off | Firefox | behind 3.1–4.3 | behind 2.8–3.2 |
| | `frame_rate` 0 | behind 3.0–4.1 | behind 2.7–3.0 |
| | Chromium | behind 5.5–6.6 | behind 5.2–5.5 |
| The same, weather on | Firefox | behind 5.9–6.8 (slow tenth 14–16) | behind 5.6–5.7 |
| | `frame_rate` 0 | +0.6 to +1.9: at most 2 behind | no measurable difference (+0.3 to +0.8) |
| | Chromium | behind 5.4–7.4 | behind 5.1–6.3 |
| Room, unprompted, weather off | Firefox | +0.8 to +3.2: 1 to 3 behind | no measurable difference (−0.6 to +0.8) |
| | `frame_rate` 0 | behind 1.4–3.5 | no measurable difference (0.0 to +1.1) |
| | Chromium | behind 2.4–4.9 | +1.0 to +2.5: 1 to 2.5 behind |
| The same, weather on | Firefox | behind 5.2–7.6 | behind 3.8–5.2 |
| | `frame_rate` 0 | +0.4 to +1.9: at most 2 behind | no measurable difference (−1.0 to −0.5) |
| | Chromium | behind 3.8–7.4 | behind 2.4–5.0 |
| Plain text after a command, weather off | Firefox | behind 17–19 | behind 16–18 |
| | `frame_rate` 0 | behind 5.2–6.9 | behind 4.7–5.8 |
| | Chromium | behind 13–15 | behind 13–14 |
| The same, weather on | Firefox | behind 16–17 | behind 16 |
| | `frame_rate` 0 | no measurable difference (+0.3 to +1.1); quiet sky 11.3: 3 behind | no measurable difference |
| | Chromium | behind 9–12 | behind 9–11 |
| Room after a command, weather off | Firefox (map moving) | behind 9–14 | behind 9–13 |
| | `frame_rate` 0, Chromium | not measured | not measured |

The slow tenth for a room, weather off: Firefox and `frame_rate` 0
15.1–16.3 against tt++ 15.2–16.7 and Mudlet 15.4–15.9: no difference.
Chromium 19.6–22.9: 3 to 8 behind.

Between browsers, weather off: Chromium 2.0–2.7 behind Firefox for
unprompted text; after a command Chromium 2–5 ahead of Firefox, and
`frame_rate` 0 10–13 ahead of Firefox and 7–9 ahead of Chromium.
`frame_rate` 0 against Firefox unprompted: no difference for text; with
the map moving −0.4 to +1.3.

### Small effects (against the same client's still page)

| | Firefox | `frame_rate` 0 | Chromium |
|---|---|---|---|
| Blink on | typical 0 to +1.7; slow tenth +7 to +12: real | none | typical none; slow tenth −0.1 to +5: not shown |
| Stones counting | none (−0.4 to +0.1) | none (+0.1 to +0.4) | none |
| Map pane off | −0.1 to −0.5: not measurable | none | none |
| Map moving | −0.2 to +1.2 (M9 alone +0.7): not shown | +0.6 to +1.6: about 1 ms, in all four runs | none |

### Spreads for the verdict rule (`facts` in the JSON)

| | Use | Evidence |
|---|---|---|
| `spread.firefox` | 0.5 | 0.4 over 5 runs; map scene 1.0 over 4 |
| `spread.chromium` | 0.5 | 0.3 over 6; map scene 1.1; slow tenth 3.1 |
| `spread.terminal` | 1.2 | kitty direct 6.8–8.0 over 8 runs; MMapper rooms 1.4 over 4 |
| `spread.cmd` | 1–2 | Firefox 1.9, Chromium 1.3, `frame_rate` 0 0.9, tt++ 1.0, tt++ MMapper rooms 1.8 |

Compare the gap between extremes with these values once (`S_TERM` =
1.2, not 2 × 1). The verdicts in `compare` of the JSON are made that way.

### Provisional numbers of `data-93.json` that change

| Key or fact | Draft | Now |
|---|---|---|
| `ff.off.text.own` | 12.2 / 14.2, 1 run | 11.9–12.3 / 14.2–15.4, 5 runs |
| `ff.off.map.own` | 12.1–12.2 / 15.3–15.6 | 12.1–13.1 / 15.1–16.3 |
| `ff.off.text.cmd` | 25.4–26.3 / 34.8–35.6 | 25.1–27.0 / 34.5–35.6 |
| `ffs.off.text.own` | 11.8 / 13.5–14.7 | 11.8–12.1 / 13.5–15.5 |
| `ffs.off.map.own` | 12.7–13.0 / 15.6 | 12.7–13.4 / 15.3–16.1 |
| `ffs.off.text.cmd` | 14.4–14.6 / 16.4–16.8 | 13.7–14.6 / 16.1–16.9 |
| `cr.off.text.own` | 14.3–14.6 / 18.8–20.4 | 14.3–14.6 / 18.8–21.9 |
| `cr.off.map.own` | 13.7–14.5 / 19.6–20.1 | 13.7–14.8 / 19.6–22.9 |
| `cr.off.text.cmd` | 21.9–22.9 / 32.8–36.0 | 21.6–22.9 / 32.2–36.5 |
| `ff.blink.text.own` | 12.3 / 22.1–26.0 | 12.3–13.6 / 22.0–26.6 |
| `ff.before.text.own` | 31.5–31.8 / 35.2–35.3 | 31.6–32.2 / 35.2–36.9, 4 runs |
| `tt.*`, `mudlet.*` | bench medians, M8 | the table above (tt++ with M9 and M10) |
| `ffs.perf.text.own`, `ffs.bal.text.own` | pending | no data: use `.cmd` |
| `ff.off.map.cmd` | pending | 22.1–25.1 / 31.2–34.6; `ffs`, `cr`: not measured |
| `spread.terminal` | 1 | 1.2 |
| `power.rest` | 4.1 | 2.8–5.2 (kitty 2.8–3.9, browsers 3.4–5.2) |
| `power.busy` | 25.8–29.9 | 24.7–33.4 |
| `power.weather.ff` | 2–3 | 1.3–3.5 clear; rain 8.3–9.5 W in all |
| `fps.off` | pending | Firefox 0.1; Chromium 1.9 (its caret) |
| `fps.clear` | 3 | 3 at rest, 7–10 while replies come, 60 when the sky moves |
| `fps.blink` | 2 | 2.2 (measured) |
| `mapPicture.*` | 4, 42, 15, 20 (busy) | F6 |
| `profile.gain.browser` | pending | 6 unprompted (Firefox, Chromium); after a command 4 (Firefox), 8 (`frame_rate` 0), 10 (Chromium) |
| `profile.gain.terminal` | pending | 1 to 2 |
| `runsTerminal` | 40 | M8 32 terminal runs; M9 12 and M10 8 more of kitty; M7 2 |

## Required wordings

- Weather: "With the weather on, the page is in one of two states. A quiet
  sky draws 3 to 10 pictures a second, a moving one (and rain) 30 to 60.
  The runs held both, in shares we did not control; the figures are for
  the runs as they fell." Then the per-run range, or the two states.
- Weather and `frame_rate` 0: "with the setting, text came 2 to 3 ms
  sooner with the weather on than off (9.4–9.9 against 11.8–12.1). This
  fits a machine kept awake by the weather; the runs do not show that it
  is the cause."
- Performance profile: name the profile, the scene (plain text, weather
  off, tt++ connected directly), "one laptop", "two runs each".
- MMapper: "MMapper's window was hidden", "MMapper's leg was encrypted and
  the direct runs were not", "through MMapper a room has one more line".
- Rooms: the browser's room scene (its own map moves) and the terminals'
  (MMapper reads the room) are not the same work. Say so beside the
  comparison.
- Mudlet: two runs per figure, one series.
- The map's own picture beside every claim about ADR 0190 (48 ms in
  default Firefox against 8 before).
- "The picture handed to the compositor", never "on the screen".

## Forbidden claims

- "Level with tt++" or "as fast as a terminal" without profile and scene.
  In the balanced profile every browser state with the weather off is
  behind tt++ through MMapper for plain text (3 to 7 ms).
- "Level with tt++ through MMapper for a room" (Firefox is 1 to 3 behind;
  level with Mudlet).
- One figure for "weather on" per browser as if it were a state; "the
  weather costs 1 ms"; "a clear day draws 3 pictures a second".
- "The weather makes the client faster" as a general statement (default
  Firefox is 3 to 6 ms later with it).
- "Because the machine is kept awake" as a shown cause (weather; the busy
  evening). "Consistent with" is allowed; M10 shows the profile's effect
  only.
- Any figure for MMapper, Mudlet, the map or the weather under
  `performance`. Any figure for another machine.
- "A page at rest paints nothing" for Chromium.
- "MMapper costs nothing for plain text" (tt++: about 1 ms, in every pair).
- Pictures per second "during play" for `frame_rate` 0 from the send
  phase (F5).

## Not measured, and relevant

- The share of play time with a quiet or a moving sky; night (12–20 a
  second by the code survey), snow.
- `frame_rate` 0 and Chromium after a command with the map moving.
- MMapper with its window visible; TLS (or WebSocket TLS) on every leg.
- Mudlet and MMapper under `performance`; anything on a desktop computer.
- Whether the page can get the profile's gain by itself (the new lead).
