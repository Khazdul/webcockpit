# Review 2: the round-2 series

Date: 2026-12-04. Input: `series-2026-12-04-r2.txt`, the 41 dumps in
`/tmp/claude-1000/s/233577194273/scratchpad/r2/`, `review/r1-decisions.md`.
Scripts (old and new) are in `review/scripts/`; the new ones are `r2lib.mjs`,
`r2paint.mjs`, `r2keys.mjs`, `r2text.mjs`, `r2misc.mjs`, `r2mud.mjs`. Time box
20 minutes: no bootstrap intervals this round, and the Wayland logs were only
sampled.

**A correction to my round-1 verdict.** I wrote that Firefox with
`layout.frame_rate` 0 at 7.5–8.5 ms was "the one browser result that does not
move". The damage rectangles show it does: in the quiet runs the first commit
after the DOM mark is the map's picture, not the text's, in 95–97 % of sends.
My 2.5 ms floor could not catch that. Finding 1.

## Findings, ranked

### 1. Rule A is wrong for both browsers: the first commit is usually the map (proven for quiet pages, r2text.mjs, r2paint.mjs, r2keys.mjs)

What the damage says:

- The output pane is CSS x 0–1210 (`marks.pane`), buffer x 0–2420. The most
  common first commit after the DOM mark in a quiet Firefox run has damage
  `2440,816,1000,760`: the map pane, wholly to the right of the output. In
  Chromium the same rectangle is `s:1220,393,500,378`. That picture cannot
  hold the text.
- In quiet Firefox a main-thread paint (text) always appears as a
  whole-window commit `0,0,3456,2114`. Proof: between Enter and the reply
  there is only the echo to paint, and every commit there is whole-window
  (`r2keys.mjs`: 0 other rectangles in 400 sends); there are 581 whole-window
  commits for 200 sends × 3 paints (key, echo, reply). So the text is in the
  first whole-window commit after the DOM mark (rule T). For Chromium rule T
  is the first commit whose damage overlaps the output pane.
- Each reply carries Room.Info, so the map worker redraws its canvas. That
  canvas reaches the screen on its own, ahead of the page's paint, and the
  text follows in the next picture.

| Run | rule A med / p90 | rule T med / p90 | first commit is not the text | DOM mark → text commit |
|---|---|---|---|---|
| CQ quiet Firefox, unprompted | 7.6 / 9.8 | **32.0 / 35.1** | 95 % | 29.4 / 31.5 |
| CQ quiet Firefox fr0, unprompted | 7.8 / 9.4 | **12.8 / 15.1** | 96 % | 10.4 / 11.6 |
| VQ quiet Firefox, command | 16.2 / 26.6 | **24.3 / 34.0** | 34 % | 19.5 / 24.5 |
| VQ quiet Firefox fr0, command | 9.0 / 10.7 | **14.5 / 17.8** | 96 % | 10.8 / 13.2 |
| VQ quiet Chromium, command | 17.1 / 35.2 | **23.5 / 35.2** | 50 % | 16.9 / 22.4 |
| J1, J2, V Firefox, command (weather on) | 14.0–18.1 / 27.7–30.5 | 23.3–25.7 / 33.6–34.7 | 30–50 % | 20–22 / 28–30 |
| U, C1, C2 Firefox, unprompted (weather on) | 11.1–13.5 / 27–28 | 22.2–23.0 / 32.2–32.4 | 39–45 % | 20–21 / 29–30 |
| J1, J2, V Firefox fr0, command (weather on) | 6.8–8.0 / 10.4–10.6 | 14.5–18.2 / 24.8–26.4 | 96–98 % | 13–15 / 22–23 |
| U, C1, C2 Firefox fr0, unprompted (weather on) | 7.4–7.6 / 9.6–10.2 | 20.6–20.7 / 24.8–28.0 | 95–97 % | 18 / 23–24 |
| J1, J2 Chromium, command (weather on) | 15.4–16.1 / 26.6–29.2 | 18.3–20.2 / 28.5–29.2 | 26–35 % | 12–13 / 19–20 |
| U, C Chromium, unprompted (weather on) | 12.3–12.5 / 17.8–19.3 | 16.8–17.5 / 23.2–24.5 | 41–44 % | 13–14 / 19–21 |

How sure:

- Quiet pages: sure. The damage excludes the text.
- Weather on, Firefox: every weather frame damages the whole content area
  (`0,170,3456,1944`), so a content-area commit may or may not hold the text.
  Rule T there (first whole-window commit) is an upper bound, rule A a lower
  one. For default Firefox the bound and the quiet value agree (23–26 against
  24), so about 24 / 34 is defensible. For fr0 they do not (15–21 with
  weather against 13–14.5 quiet): after Enter the first whole-window commit
  comes 9–10 ms later with weather on against 2.2 ms quiet, so with weather
  some text paints probably travel in a content-area commit. Range, not a
  number.
- Weather on, Chromium: the same limit (whole content `s:0,87,1728,970`);
  rule T only removes the map-only first commits, so it is a lower bound.
- `MozAfterPaint`: `marks.paint` is empty in all four P runs. The listener
  never fired (probably attached in Marionette's sandbox, not on the page's
  window: use `window.addEventListener`, and check the pref is live). So
  there is no second witness yet.
- Mudlet: the first commit after the send carries the console's rectangles
  (`0,214,1712,811` and others) in 199 of 199 sends in both scenes
  (`r2mud.mjs`). Rule A is right for Mudlet. kitty damages everything, one
  commit per reply: rule A is right.

**Rule A per client:** kitty yes, Mudlet yes (now shown), Firefox no,
Firefox fr0 no, Chromium no.

Best defensible "reply arrived → picture with the text handed over":

| | command scene (45 ± 15 ms) | unprompted |
|---|---|---|
| Firefox default | 24 / 34 (23–26 / 34–35) | 22–23 / 32 with weather; 32 / 35 quiet |
| Firefox fr0 | 14.5 / 18 quiet; 8–18 / 10–26 with weather | 13 / 15 quiet; 7.5–21 / 10–28 with weather |
| Chromium default | at least 18–20 / 29; 23.5 / 35 quiet | at least 17 / 23–24 |

One caveat on the scene itself: Room.Info with every reply is what makes the
map redraw. In play it comes when the room changes (moving, fleeing), not
with a fight round. Text without a map change is not in round 2; round 1's
night series D5 (all panes off) had one commit per reply at 8.0 / 10.3 in
default Firefox. Needed: the unprompted and command scenes with Char.Vitals
only (no Room.Info), quiet and default, Firefox, fr0 and Chromium. Six runs.

### 2. "An idle page paints at once" is true for the first picture only (r2text.mjs, r2keys.mjs)

The 7.6 / 10.0 of quiet unprompted Firefox is the map's picture. The text
comes 29.4 ms after the DOM mark (p90 31.5, very tight): the map canvas takes
the "at once" slot, and that paint puts Firefox on the tick for the text.
So with a map change, quiet Firefox is the slowest case measured for
unprompted text (32 / 35), slower than with the weather on (22 / 32).

The rest of the hypothesis holds: in quiet default Firefox the echo after
Enter is committed 20.5 ms after the key (p90 21.7), because the typed `l`
painted 5 ms before; with fr0 it is 2.2 ms (p90 4.2). And D5 in round 1 shows
text alone on an idle page at 4.7 ms after the DOM mark. Correct statement:
"the first thing an idle page paints goes out at once; anything within the
next refresh or so waits for the tick, and the map is usually first."

### 3. The first line after 20 s of silence: real for kitty + tt++, cause not in the log (r2misc.mjs)

kitty: 105, 103, 80, 114, 73, 81, 21, 7, 53, 69 ms (median 77; 8 of 10 above
50). Mudlet 7–14. Firefox fr0 7–10 (rule A). Firefox 6–31, Chromium 3–29
(rule A, so add finding 1). It is not a one-time cost: the glyphs had been
drawn in the 50 sends before.

The Wayland log holds only what kitty says to the compositor. It shows the
commit is late; it cannot show when the bytes reached the pty. So it cannot
split tt++ from kitty. To split it: the same pause scene with (a) `nc` or
`socat` in kitty in place of tt++ (kitty alone), and (b) tt++ under
`strace -ttt -e trace=read,write,poll,select,nanosleep` (when tt++ read the
socket and wrote the pty). Two runs of 4 minutes.

### 4. tt++'s tick: the sawtooth is there (r2misc.mjs)

Fixed delays 36…50 ms gave medians 5.3, 3.7, 12.3, 10.5, 8.4, 6.4, 3.9, 11.8:
a fall of 1 ms per ms of delay and a jump of about 10 ms between 38 and 40
and between 48 and 50. My round-1 formula with period 10.24 fits 42–48 to
0.1–0.5 ms; a period of 10.15–10.2 fits the two edges too (40 and 50 are
two-humped: p10 2.6 and 2.1). With the jitter the two spikes are gone:
7.3 / 11.5 and 7.4 / 11.5, the same as unprompted (7.0 / 11.2, 7.3 / 11.7).

"Typically 7 ms, 1 in 10 slower than 12" is slightly too harsh: p90 is
11.2–11.7 and 4–7 % are above 12. Fair: "7 ms in the middle, 1 in 10 slower
than 11.5, never above 14 except after a long silence", for both scenes.

### 5. Key → wire and key → picture (series file, r2text.mjs)

- Key → command on the wire, same key source and same clock: tt++ 5.1–5.7
  (p90 9.3–9.7, the tick), Firefox 1.1–1.5, Chromium 1.0. "The browser sends
  the command about 4 ms sooner in the middle case, up to 9" is fair. Mudlet's
  5.8–5.9 starts at the XTEST injection and is not comparable.
- Key → picture minus 45 ms is not fair as drafted: it uses rule A. With the
  text's commit: kitty 12.6; Firefox fr0 about 15.5 quiet (1.0 + 14.5), 9–19
  with weather; Chromium at least 19–21; Firefox default about 25. Mudlet
  15–17 from the injection. So kitty + tt++ is ahead of every browser
  configuration on the whole trip on a quiet page, by about 3 ms against fr0.
  "fr0 is 3–4 ms ahead of tt++" (ideas note, item 8) does not stand.

### 6. Cost (series file)

- fr0 minus default while text flows, weather on: +0.67 and +0.68 W in the
  A B A B pairs; the other same-scene pairs give +0.4, +0.3, 0.0 and +3.2 W
  (V: 9.96 against 6.75, 45 against 22 pictures a second; a heavy weather
  scene). The weather is not pinned, so: "about half a watt in most runs, up
  to 3 W in one".
- At rest, weather on: 5.38 and 4.21 against 5.21 and 5.21. The default's two
  readings differ by 1.2 W from each other. No difference can be claimed.
- Weather and blink off: 3.83 against 3.69 in play, 2.66 against 2.63 at
  rest, one pair. "Nothing we can measure" is fair if "one pair" is said.
- The animations: 6.2–7.0 against 3.7–3.8 W in play, 4.2–5.4 against 2.65 at
  rest. "2–3 W" is fair (2.4–3.2 in play, 1.6–2.7 at rest).
- The draft is acceptable with two edits: "0.5–0.7 W in the paired runs (0 to
  3 W across all runs, the weather scene decides)" and "one pair" for quiet.

### 7. Other

- The report cannot print rule-A numbers for any browser. The "Firefox with
  the setting is level with tt++ and Mudlet" headline is not supported any
  more: on a quiet page fr0 hands the text over at 13–14.5 / 15–18 against
  7.3 / 11.5 (kitty) and 8.5 / 10.6 (Mudlet). The setting still roughly halves
  default Firefox (24 / 34 → 14.5 / 18 quiet), and its tail is far better.
- Chromium quiet in the command scene (23.5 / 35.2) is no better than with
  the weather on. Round 1's "Chromium quiet 8.5" was the map.
- T fixed runs: kitty's `inject -> wire` is 23–24 ms with `wtype` (the tool's
  own cost); only the `key ->` rows are usable. Good that both are printed.
- Still open from round 1: nothing past the hand-over; Mudlet's key path;
  the weather not pinned; no fight load; no real profiles.

### 8. For WebCockpit itself (add to `webcockpit-ideas.md`)

1. **The map redraw goes out ahead of the text and delays it.** This is
   round 1's "two pictures per reply", now identified by its damage
   rectangle. Cost of the text on a quiet page: about +6 ms with fr0 (10.4 ms
   after the DOM mark against 4–5 for text alone), about +25 ms in default
   Firefox (29.4 against 4.7), and the map-only first commit is there in
   26–50 % of Chromium sends. Moving is when Room.Info comes, and moving is
   when latency matters. Try: hold the map worker's draw back until the
   output flush has painted (post to the worker from the flush's animation
   frame, or one frame later), or draw the map on the main thread in the same
   frame. Measure with rule T. This is the largest gain in sight and it is in
   WebCockpit's own code.
2. **Ideas item 8 and item 9 need rewording** (finding 5 and finding 2).
3. **The echo of a command takes 20 ms in default Firefox** because the typed
   letter painted 5 ms earlier. Not fixable by the page for a real typist
   (keys are further apart), but macros and aliases that type and send in
   one go would see it.

## Numbers the report may print

Reply arrived → picture with the text handed over, median / p90, ms.

| Client | after a command (reply 30–60 ms later) | unprompted text |
|---|---|---|
| tt++ in kitty | 7.4 / 11.5 | 7.0–7.3 / 11.2–11.7 |
| Mudlet | 8.5–8.6 / 10.6 | 8.3 / 10.3 |
| Firefox, `layout.frame_rate` 0, weather and blink off | 14.5 / 18 | 13 / 15 |
| Firefox, `layout.frame_rate` 0, default page | 8–18 / 10–26 (not pinned) | 7.5–21 / 10–28 (not pinned) |
| Firefox default | 24 / 34 | 22–23 / 32 (32 / 35 with weather and blink off) |
| Chromium default | at least 18–20 / 29 | at least 17 / 23–24 |
| Chromium, weather and blink off | 23.5 / 35 | not measured |

All browser rows are for replies that also move the map (Room.Info with
every reply). Text without a map change is not measured in round 2.

Also printable: key → command on the wire: tt++ 5–6 ms (up to 10), Firefox
1.1–1.5, Chromium 1.0. First line after 20 s of silence: kitty + tt++ 7–114
(median 77), Mudlet 7–14. Cost: see finding 6.

Not printable: any "first commit after the DOM mark" figure for a browser;
"level with tt++" for any browser configuration; "an idle Firefox page shows
text at once" without "unless the map changes too".

# Round 3: text without a map change

Input: `series-2026-12-04-r3.txt`, 17 dumps in
`/tmp/claude-1000/s/233577194273/scratchpad/r3/`. Script:
`review/scripts/r3text.mjs` (rule A, rule T by damage, the split
send → message → DOM mark → text commit, and key → text commit minus the
server's actual wait). Time box 10 minutes: no intervals, 119 sends a run, one
run per cell.

**A second correction.** In round 2 (finding 8.1) I wrote that the map's
picture delays the text by about 6 ms (frame_rate 0) and 25 ms (default
Firefox). Wrong. Without any map change the text is just as late; the map's
picture only made rule A look fast. That idea is withdrawn.

## What the runs show

- Quiet, text only: one commit per send (106–118 of 119), and its damage
  covers the output pane, so rule A and rule T agree and the figures are
  exact: Firefox frame_rate 0 11.7 / 13.9 unprompted, 14.1 / 16.7 after a
  command; Firefox default 31.3 / 35.4 and 23.0 / 34.5; Chromium 14.4 / 19.7
  and 22.0 / 35.1; kitty 7.7 / 11.3. I confirm the coordinator's numbers.
- The map changes them by 0.4–1.5 ms (round 2, quiet, with Room.Info: 12.8,
  14.5, 32.0, 24.3, 23.5).
- **The coordinator's reading is half right.** In quiet default Firefox,
  unprompted, the DOM mark comes 1.7 ms after the message (p90 2.7): the
  first animation frame does not wait for a vsync. The whole wait is after
  the mark: 29.3 ms (p90 32.2), and it is tight, so it is not a random wait
  for a tick. With frame_rate 0 the same step is 9.6 / 11.0; in Chromium
  11.4 / 15.8.
- **What round 1's D5 was** (panes, weather and blink off, 8.0 / 10.3): one
  whole-window commit per reply, 4.7 ms after the DOM mark, with real text
  damage. It was the text. The difference from today's 29.3 ms is that the
  panes were off. So with the side panes on, something adds about 25 ms in
  default Firefox and about 5 ms with frame_rate 0 between the first DOM
  change and the text's picture. The likeliest reading: the DOM mark is the
  character pane's vitals update, and the text's flush (or its paint) lands
  one animation frame later; in default Firefox the second frame is on the
  tick and composited one refresh after that (1.7 + 16.7 + about 12). The
  dumps cannot prove it: the mark is "the first DOM change anywhere", and
  there is one commit, not two. Two runs settle it: AQ with all panes off
  (prediction: about 8 / 10 again), and the mark taken from `.wc-output`
  only (prediction: it comes 5 ms later with frame_rate 0 and a refresh
  later in default Firefox). Caveat: D5 was a dev build two series ago.
- With the weather on, Firefox's first commit is again not provably the text
  (87–98 % content-area damage with frame_rate 0), so those cells stay
  ranges.

## 1. Numbers the report may print (final)

Reply arrived → picture with the text handed over, median / p90, ms. "Quiet"
= weather and caret blink off. A range is rule A to rule T where the damage
cannot tell; "at least" where only a lower bound exists.

| Client, page | after a command, text only | after a command, reply moves the map | unprompted, text only | unprompted, reply moves the map |
|---|---|---|---|---|
| tt++ in kitty | 7.4 / 11.5 | same | 7.0–7.7 / 11.2–11.7 | same |
| Mudlet | 8.5–8.6 / 10.6 | not measured | 8.3 / 10.3 | not measured |
| Firefox frame_rate 0, quiet | **14.1 / 16.7** | 14.5 / 17.8 | **11.7 / 13.9** | 12.8 / 15.1 |
| Firefox frame_rate 0, default page | 10.4–19.3 / 13–25 | 7–18 / 10–26 | 8.2–14.3 / 11–22 | 7–21 / 10–28 |
| Firefox default, quiet | **23.0 / 34.5** | 24.3 / 34.0 | **31.3 / 35.4** | 32.0 / 35.1 |
| Firefox default, default page | 24.4–27.2 / 34–36 | 23–28 / 34–36 | 13.2–21.5 / 27–31 | 22–26 / 32–34 |
| Chromium, quiet | **22.0 / 35.1** | 23.5 / 35.2 | **14.4 / 19.7** | not measured |
| Chromium, default page | at least 17.3 / 28.5 | at least 18–20 / 29 | at least 15.2 / 20.3 | at least 17 / 23–24 |

Bold cells are exact (one commit per reply, text damage). kitty and Mudlet
were not given GMCP, so "map" does not apply to them. For the browsers on
the default page the honest short form is the quiet figure plus "the weather
does not make it faster".

## 2. Does the map still matter?

No. With the text-only figures known, a reply that moves the map is 0.4–1.5
ms later than one that does not, in every pinned pair. The map's picture
goes out first, but the text was never going to be in that picture. The
report can give one figure per client and scene and need not mention the
map, except to say that the bench moved it.

## 3. The whole trip: key → picture with the text, minus the server's wait

Median / p90, ms; the wait removed is each send's actual one.

| Client | text only | reply moves the map |
|---|---|---|
| tt++ in kitty | 12.6 (round 2; key 5–6 + reply 7.4) | same |
| Mudlet | 15–17, from the XTEST injection, not comparable | |
| Firefox frame_rate 0, quiet | 15.1 / 18.1 | about 15.5 (round 2) |
| Firefox frame_rate 0, default page | 11.7–20.9 / 14–27 | 8–16.4 / 11–25 |
| Firefox default, quiet | 25.1 / 35.5 | about 25.5 (round 2) |
| Firefox default, default page | 25.9–28.3 / 35–37.5 | 21–30.6 / 32–38.5 |
| Chromium, quiet | 23.2 / 36.3 | about 24.5 (round 2) |
| Chromium, default page | at least 18.3 / 29.5 | at least 19–21 |

tt++ in kitty is ahead of every browser configuration on the whole trip: by
about 2.5 ms against Firefox frame_rate 0 on a quiet page, by about 12 ms
against default Firefox and about 10 against Chromium.

## 4. What this implies for WebCockpit

- **Where the frames go** (quiet default Firefox, unprompted, per reply):
  message handled 0.3 ms, first DOM change 1.7 ms later, the text's picture
  29.3 ms after that. Against 4.7 ms with the panes off. So about 25 ms of
  the 31 are not "the browser's tick" as such; they appear when a side pane
  updates with the reply. With frame_rate 0 the same thing costs about 5 ms
  (9.6 against 4.7), and it is the whole gap between frame_rate 0 and kitty.
- **Yes: flushing the text in the message task is now the first thing to
  try**, together with a mark taken from `.wc-output` itself so the trial can
  be read. The point is no longer the 1–2 ms before the animation frame; it
  is to have the text in the page's first paint, the one an idle Firefox
  hands over at once.
- **Predicted gain if the reading above is right:** default Firefox, quiet,
  unprompted: 31 → about 8–10 ms (D5's figure). Default Firefox after a
  command: little, 23 → perhaps 17–20, because the key's own paint has
  already put it on the tick. Firefox frame_rate 0: 11.7 → 7–8 unprompted,
  14.1 → 9–10 after a command, which would make it level with kitty and
  Mudlet. Chromium: unknown, perhaps a few ms unprompted.
- **If the trial shows no gain**, the reading is wrong and the cost is the
  pane's own paint; then the thing to try is the reverse order: let the
  panes update one frame after the text.
- Either way, first run AQ with all panes off (one run each for Firefox and
  frame_rate 0): it tells in three minutes whether the panes are the cause.
- The weather does not help or hurt the text much once the panes are in
  play: default page figures bracket the quiet ones. Its cost is power.

# Round 4: the page

Read: `public/latency.html` as built, and the `RESPONSE TIME` block in
`src/chrome/frames/about.tsx`. Time box 8 minutes; nothing recomputed beyond
subtracting printed figures.

**Verdict: yes, after these fixes.** The page no longer says anything that
the data contradicts in direction, the two earlier errors are owned, and the
limits are named. What remains is still-page figures printed under the words
"default settings", one cause stated as found, and a few "exact", "safe" and
"ahead" that single runs do not carry. Fixes 1–6 should be made before the
page is shown; the rest are wording.

## Must fix

| # | Place | It says | It may say |
|---|---|---|---|
| 1 | Top answer, the "What you can do" table (Firefox row), About block | "With default settings the text is ready about 15 to 25 ms later in Firefox" | 15–25 is the still page (23.0 − 7.4, 31.3 − 7.3). With default settings (weather on) the page's own ranges give 17–20 ms after a command and 6–14 ms for unprompted text. Print "about 6 to 20 ms with default settings; 15 to 25 with weather and blink off", or name the still page |
| 2 | Top answer, Chromium rows, About block | "about 7 to 15 ms later in Chromium", "as installed" | 7–15 is the still page. As installed (weather on) only "at least 8 to 10 ms" is known. Say both |
| 3 | Top "What can I do", table, About block | "one setting brings the gap down to about 4 to 7 ms" | True with weather and blink off (11.7 − 7.3, 14.1 − 7.4). With the weather on the range is 1 to 12 ms. Say which |
| 4 | Chart B note, "In WebCockpit", the battery row, About block ("does not make the text come sooner") | "we cannot show that the weather makes the text faster or slower"; "the text came no sooner" | The builder's question: not right for Firefox as installed, unprompted. The weather-on bar (13–22) ends below the still-page dot (31.3), and the bar's upper end is an upper bound. Three still-page runs gave 31.3, 31.8, 32.0; five weather-on runs gave at most 21.5–26.4. So: "in Firefox as installed, text you did not ask for came 5 to 18 ms later with weather and blink off than with them on. Turning them off saves power and, in Firefox without the setting, costs time." For the other clients and for chart A the sentence stands |
| 5 | "What we found in WebCockpit itself" | "The measurements point at WebCockpit, not only at the browser"; "So that was not the cause" | The panes-off figure (about 5 ms) is one run of an older dev build in another series; the panes-off run on today's build was not made. The flush trial was not verified to have taken effect in the page. May say: "one earlier run with the panes off was much faster, which suggests our panes play a part; a first trial changed nothing, but we have not confirmed that the change was active". The hope sentence should be limited to text you did not ask for |
| 6 | "Chrome, Edge, Chromium" row and paragraph | "That is ahead of Firefox as installed" | Holds only for unprompted text on a still page (14.4 against 31.3). After a command it is 22.0 against 23.0, single runs; with the weather on Chromium has only lower bounds. Say "about level after a command; ahead on unprompted text on a still page". And the row's "you get" applies Chromium's figures to Chrome and Edge: add "measured in Chromium only" in the row itself |

## Should fix (wording)

| # | Place | It says | It may say |
|---|---|---|---|
| 7 | Chart captions, "All results" intro, "How many" | "The dots are exact", "Those rows are exact" | "Pinned": the picture is known to be the text's. Each is one run of about 120 replies; the page's own error note says a few ms. "Exact" reads as precise |
| 8 | "Why a browser is later": the sketch and "how long depends on when the text happens to arrive" | A browser as installed loses little when lucky, a refresh when unlucky | The measurements do not show this for Firefox: on a still page the page has the text after 1.7 ms and the picture leaves 29 ms later, 31.3 typical and 35.4 for the slowest tenth: nearly two refreshes every time, no luck in it. Keep the sketch as "the usual explanation" and add that Firefox as installed took longer than it predicts |
| 9 | Same section | "A browser also has more to do … That is why Firefox with the setting is closer … but not level" | The cause is not known (the page says so itself three sections later). "Why it is not level we do not know yet" |
| 10 | "Firefox: one setting" | "This is safe to try" | Not measured: other pages, video, an hour of play. "Easy to undo" is supported; "safe" is not |
| 11 | Setting cost, power chart, power note | "0.5 to 0.7 W in our paired runs" | Add what the other same-scene runs gave: 0 to 0.4 W in three, 3.2 W in one (a heavy weather scene). "Usually about half a watt, up to 3 W in one run" |
| 12 | Whole-trip chart | "by about 2.5 ms against Firefox with the setting" | Single runs, and the page says 1–2 ms means nothing. kitty's 12.6 is its key → picture typical minus the mean wait (45 ms), the browsers' is per reply minus the actual wait. "About 2 to 3 ms in single runs; small enough that another run could close it" |
| 13 | Silence paragraph in the story | "none of the browsers showed such long waits" | "No long waits to the first picture", as the detail section already says |
| 14 | tt++'s rhythm (three places) | "tt++ looks at the connection and the keyboard about every 10 ms" | Inferred from the timing (a 10.2 ms rhythm in when kitty's pictures come, with or without tmux); not checked in tt++'s code. One clause: "as far as the timing shows" |
| 15 | "How we tested" | "each in a normal window" | Mudlet ran in an X server of its own without a window manager, unscaled (3440 × 2080, half-size text). tt++ and Mudlet were sent no GMCP; the browsers used fresh profiles. Say so |
| 16 | "In some runs the reply also moved the map … 0.4 to 1.5 ms later, no more" | A measured cost | Differences between single runs, inside the stated error: "no difference we could measure" |
| 17 | Second chart | "your client, 23 ms" | Name it: Firefox as installed, after a command |
| 18 | Power "What this says" | "5 to 6 W against 3 W", "3 to 4 W against half a watt" | The chart shows 5.1 to 7.0 W: "5 to 7", and "about 3 to 4.5 W" above the idle laptop |

## On the trial file

"TM trial quiet map unprompted 7.7 / 9.9" is the first-commit rule on a reply
that moves the map: the map's picture. Not a result, not printable; the
text's picture in that run is the first whole-window commit.
