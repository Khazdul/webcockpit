# Review 1: method and results of the latency study

Date: 2026-12-04. Reviewer: independent, took no part in the study.
Scope: `commit-bench.mjs`, the three series files, the 35 per-run JSON dumps,
`README.md`, `public/latency.html`. Nothing was run on the machine except
analysis scripts over the dumps. The scripts are in
`/tmp/claude-1000/s/233577194273/scratchpad/review-method/` (`lib.mjs`,
`table.mjs`, `dist.mjs`, `second.mjs`, `multi.mjs`, `tick.mjs`, `alt.mjs`,
`pooled.mjs`, `phase.mjs`, `rate.mjs`, `stall.mjs`, `first.mjs`). The
scratchpad does not survive a reboot: copy them into the repository if they
are to be kept.

Limits of this review: the dumps hold send, commit, frame-callback and page
mark times, but not the inject times, not the damage rectangles and not the
Wayland logs (deleted by the series scripts). `inject -> ...` rows and the
transport probe (no raw pairs saved) could not be recomputed. Finding 2 is a
strong inference from timing, not a proof: I could not look at pixels.

## (a) Verdict

1. **Holds:** Firefox with `layout.frame_rate` 0 hands the text over 7.5–8.5 ms
   (median) and 10–11 ms (p90) after the server's write in every scene. This is
   the one browser result that does not move when the matching rule is
   tightened, and it is level with Mudlet (within 1–2 ms) and with tt++ in
   kitty on unprompted text (0.6 ms behind, 95 % interval −0.3 to 1.2).
2. **Does not hold:** "kitty is slower right after a key (12 ms): it has just
   drawn the echo." tt++ polls on a free-running tick of about 10.24 ms, and
   the bench's fixed 40 ms delay is phase-locked to it. The 12 ms (and the
   4.3 ms at 150 ms) are artefacts of the delay chosen. With a real link
   tt++ in kitty is 2–12 ms, uniform, median about 7, in every scene. This
   bends the first chart of the public report and the "Mudlet is 3 ms ahead
   after a key" sentence.
3. **Not established:** every number for a browser at default settings
   (Firefox 18, Chromium 14, "quiet" 13.8 and 8.5, the Chromium flag 9.5).
   The first commit after the DOM mark is often a picture that cannot hold the
   text. They are lower bounds; the true values may be 3–15 ms higher, and the
   Chromium flag's gain disappears under a stricter rule. The direction of the
   recommendation is not at risk; the sizes are.
4. **Overstated:** "after the hand-over the road is the same for every
   client" (default Firefox commits locked to the compositor's tick, mostly 2–8 ms after it,
   and then waits about 12.5 ms for the next one; free-running clients do
   not), the power claims ("1 to 2 W", "nothing on a quiet page"), every
   difference under about 5 ms between default-browser configurations, and the
   key-to-picture differences (three different key tools).
5. **Missing and player-relevant:** nothing reaches the glass; the first line
   after a quiet spell took 22–107 ms in kitty in 9 of 10 runs (Mudlet 4–9,
   Firefox with the setting 7–16) and is hidden in a "max" column the public
   report does not show; no fight load, no real profiles, no other sites
   under the Firefox setting.

## (b) Recomputed table

My recomputation reproduces every `send -> commit` median and p90 in the
three series files to within 0.2 ms (the authors take the upper order
statistic, I interpolate). So the arithmetic is right; the disagreements
below are about what the numbers mean.

Rule A is the authors' (first commit with a new buffer at or after the DOM
mark; after the send for the desktop clients). Rule B takes the first commit
at least 2.5 ms after the DOM mark: the fastest clean hand-over in the data is
2.0–2.5 ms (Firefox quiet unprompted, `confirm2.txt`, min 2.0 with one commit
per reply; `rep-E_quiet_cmd40_firefox0`, min 2.5), so a sooner commit cannot
hold the text. B is a sensitivity bound, not the truth. Intervals are 95 %
block bootstrap (blocks of 20 consecutive sends, runs pooled, first send of
each run dropped). They cover variation inside the runs only; see finding 6
for what they miss. Milliseconds.

| Client, scene (sends) | A median | A p90 | A p99 | max | B median | B p90 |
|---|---|---|---|---|---|---|
| kitty, unprompted (398) | 6.9 [6.5, 7.5] | 11.7 [11.3, 11.9] | 13.1 | 13.8 | | |
| kitty, a line every ~100 ms (499) | 7.5 [7.2, 8.1] | 12.0 [11.5, 12.2] | 13.2 | 13.7 | | |
| kitty, 40 ms after key, 5 runs (995) | 11.8 [11.7, 12.0] *artefact* | 13.2 | 13.9 | 14.4 | | |
| kitty, 150 ms after key (199) | 4.2 [4.1, 4.4] *artefact* | 5.2 | 6.1 | 6.4 | | |
| Mudlet, unprompted (199) | 9.2 [8.8, 9.4] | 11.5 [11.2, 11.7] | 12.3 | 12.6 | | |
| Mudlet, every ~100 ms (499) | 8.0 [7.8, 8.1] | 10.4 [9.9, 10.6] | 11.8 | 12.6 | | |
| Mudlet, 40 ms after key (398) | 9.3 [9.0, 9.7] | 11.5 [11.3, 11.7] | 12.6 | 14.9 | | |
| Mudlet, 150 ms after key (199) | 8.7 [8.4, 8.9] | 10.1 [9.8, 10.6] | 12.1 | 13.8 | | |
| Firefox fr0, unprompted (199) | 7.5 [6.9, 8.0] | 10.2 [9.2, 10.7] | 13.2 | 25.5 | 7.8 | 10.7 |
| Firefox fr0, every ~100 ms (499) | 7.5 [7.1, 7.9] | 9.9 [9.5, 10.3] | 12.7 | 17.9 | 7.8 | 10.1 |
| Firefox fr0, 40 ms after key (398) | 8.4 [7.6, 8.9] | 11.2 [10.7, 11.7] | 15.0 | 16.1 | 8.5 | 11.3 |
| Firefox fr0, 150 ms after key (199) | 8.5 [8.1, 8.9] | 10.6 [10.1, 11.5] | 13.6 | 14.4 | 8.6 | 10.6 |
| Firefox fr0, quiet, 40 ms after key (199) | 9.3 [8.9, 9.7] | 11.2 [10.8, 11.5] | 15.6 | 17.3 | 9.3 | 11.2 |
| Firefox, unprompted (199) | 14.3 [11.9, 16.4] | 28.0 [24.3, 30.4] | 32.8 | 41.4 | 15.2 | 28.0 |
| Firefox, every ~100 ms (499) | 15.1 [12.7, 17.3] | 26.9 [23.7, 28.4] | 32.5 | 45.6 | 17.2 | 27.7 |
| Firefox, 40 ms after key (398) | 18.1 [16.5, 20.0] | 28.8 [27.5, 30.1] | 33.7 | 38.8 | 21.6 [20.5, 22.7] | 30.0 |
| Firefox, 150 ms after key (199) | 17.4 [12.8, 20.2] | 28.8 [25.0, 30.9] | 32.5 | 41.8 | 19.7 | 28.8 |
| Firefox, quiet, 40 ms after key (199) | 13.5 [12.6, 15.4] | 28.7 [28.1, 29.0] | 32.3 | 34.5 | **28.7 [27.9, 29.3]** | 32.0 |
| Chromium, unprompted (199) | 10.9 [9.3, 12.0] | 18.4 [16.6, 20.1] | 28.5 | 33.8 | 12.3 | 21.5 |
| Chromium, every ~100 ms (499) | 11.5 [10.8, 12.2] | 23.0 [20.5, 25.2] | 33.2 | 35.4 | 12.1 | 23.5 |
| Chromium, 40 ms after key (398) | 14.4 [12.3, 15.4] | 23.4 [21.9, 24.7] | 29.4 | 34.2 | 15.8 | 24.0 |
| Chromium, 150 ms after key (199) | 11.7 [10.3, 12.8] | 18.3 [16.1, 19.2] | 22.4 | 32.0 | 12.6 | 21.8 |
| Chromium, quiet, 40 ms after key (199) | 8.5 [8.0, 9.5] | 23.9 [22.5, 26.7] | 32.5 | 35.4 | 9.9 (19.0 with a 3.5 ms floor) | 24.6 |
| Chromium, start flag, 40 ms after key (398) | 9.6 [9.0, 10.3] | 20.0 [18.7, 22.4] | 27.4 | 29.4 | **15.6 [14.5, 16.6]** | 23.1 |

Differences, first minus second, with 95 % intervals:

| Comparison | median | p90 |
|---|---|---|
| Firefox fr0 − kitty, unprompted | 0.6 [−0.3, 1.2] | −1.5 [−2.4, −0.7] |
| Firefox fr0 − kitty, every ~100 ms | 0.0 [−0.7, 0.5] | −2.1 [−2.6, −1.4] |
| Mudlet − kitty, unprompted | 2.2 [1.5, 2.7] | −0.2 [−0.5, 0.3] |
| Mudlet − kitty, every ~100 ms | 0.4 [−0.2, 0.8] | −1.7 [−2.2, −1.0] |
| Firefox fr0 − Mudlet, unprompted | −1.7 [−2.3, −1.0] | −1.3 [−2.3, −0.6] |
| Firefox fr0 − Mudlet, 40 ms after key | −0.9 [−1.8, −0.2] | −0.4 [−0.9, 0.2] |
| Firefox − Firefox fr0, 40 ms after key, rule A | 9.7 [8.0, 11.9] | 17.6 [16.2, 18.9] |
| the same, rule B | 13.1 [12.0, 14.4] | 18.7 [17.8, 19.9] |
| Firefox − Chromium, 40 ms after key, rule A | 3.7 [1.7, 6.6] | 5.4 [3.6, 7.4] |
| Firefox − Chromium, unprompted, rule B | 2.8 [−0.2, 5.2] | 6.5 [2.7, 10.9] |
| Chromium − Chromium flag, rule A | 4.8 [2.8, 6.0] | 3.4 [0.6, 5.3] |
| the same, rule B | 0.2 [−1.2, 1.8] | 1.0 [−0.8, 3.1] |
| Firefox default − Firefox quiet, 40 ms after key, rule A | 4.5 [2.1, 6.9] | 0.1 |
| the same, rule B | −7.1 [−8.2, −5.6] (the sign flips) | −2.0 |

Where my numbers differ from the authors':

- **kitty after a key.** Reported 11.6–12.2 / 12.9–13.3 and "4 to 7 ms
  otherwise". The distribution is two spikes, 1–4 ms (30–35 % of sends) and
  10–14 ms (65–70 %), with nothing between, in all five runs and in tmux.
  The median only says which spike holds more than half. See finding 1.
- **Firefox quiet, 40 ms after key.** Reported 13.8 / 28.8. Rule B: 28.7 / 32.0.
- **Chromium start flag.** Reported 9.5–9.6 / 19.4–20.7. Rule B: 15.6 / 23.1,
  the same as Chromium without the flag.
- **Firefox default, 40 ms after key.** Reported 17.7–18.4. Rule B: 21.6.
- **"max".** Every kitty maximum in the series files (22–107 ms) is send 0,
  the first after the 17 s warm-up. Without it kitty's maximum is 13–14 ms.
  See finding 5.
- **Inside a run the browsers are not steady.** Medians of 25 consecutive
  sends range 8–27 ms in one default-Firefox run (`rep-A2_cmd40_firefox`:
  27.3, 17.1, 10.8, 12.9, 17.7, 21.3, 21.2, 24.1); `rep-A1_cmd40_chromium` is
  8.8 in its first half and 17.1 in its second; `rep-D_stream100_firefox`
  20.4 then 11.3. The weather comes in episodes (commits per second: median
  11, p90 60). A run's median is a mix of two states whose shares differ from
  run to run.

## (c) Findings, ranked

### 1. The fixed 40 ms delay is phase-locked to tt++'s polling tick (severity: high, proven)

Evidence:

- `tick.mjs`: the differences between consecutive kitty commit times, taken
  modulo a period P, are concentrated at P = 10.23–10.26 ms (Rayleigh R =
  0.71, 0.73, 0.89 in `mud-M_unprompted_kitty`, `rep-B_unprompted_kitty`,
  `rep-D_stream100_kitty`; the send times as a control give 0.14–0.16, and
  Mudlet and Firefox fr0 give 0.10–0.15). The kitty + tt++ stack shows text
  only on a free-running tick of about 10.24 ms. kitty has no such tick, and
  tmux in between changes nothing, so it is tt++'s main loop (not checked in
  tt++'s source).
- Unprompted, the wait is uniform: histogram flat from 2 to 13 ms.
- `inject -> command on wire` for kitty is uniform 1–11 ms: the key waits
  for the same tick.
- Tick k sends the command. The reply arrives 40.x ms later; tick k+4 is at
  40.96 ms. Arrival and tick race: 30–35 % make it (1–4 ms), the rest wait a
  whole tick (10–14 ms). At 150 ms the reply arrives 2–3 ms before tick k+15
  (153.6 ms): 3.3–5.2 ms, every time. The model fits all three numbers.
- kitty's `repaint_delay` (10 ms) and `input_delay` (3 ms; the owner's
  `kitty.conf` sets neither) do not explain it: `repaint_delay` counts from
  the last repaint, which was 39 ms earlier, and cannot give a uniform spread
  on text that comes 300–600 ms after the last picture.

Consequences: "kitty is slower right after a key" is wrong; "Mudlet is 3 ms
ahead of kitty right after a key" is wrong; kitty's `key -> picture` of 57 ms
is about 5 ms too high against a real link; "reply 150 ms after the key: 4.3"
is 3 ms too low. And a fact worth telling players: tt++ adds 0–10 ms, 5 on
average, to every line in and to every command out.

Proposal:

- Tool: replace the fixed delay with a random one. `WC_DELAY=45 WC_JITTER=15`
  gives uniform 30–60 ms per send (three tt++ ticks, 1.8 screen frames). Use
  it for every client in every "after a key" scene.
- Measurement to confirm: kitty alone, 100 sends each at fixed delays 36, 38,
  40, 42, 44, 46, 48, 50 ms. Predicted: a sawtooth, median about
  1.6 + (10.24 − ((D + 0.4) mod 10.24)) ms. Then 2 runs of 200 with the
  jitter: predicted uniform 2–13, median about 7, the same as unprompted.
  Refuted if the 40 ms + jitter runs still show the two spikes.
- Report: drop "kitty is slower after a key" and the 150 ms kitty cell; give
  tt++ in kitty one figure for all scenes (7 / 12); say that tt++ polls about
  every 10 ms.

### 2. For browsers, the first commit after the DOM mark is often not the text (severity: high, strong evidence, unproven)

Evidence (`second.mjs`, `dist.mjs`):

- `rep-E_quiet_cmd40_firefox` (weather and blink off, so few other
  pictures): the time from DOM mark to commit has two clusters, 1–3 ms (100
  sends) and 14–24 ms (77 sends). All 100 early ones are followed by a second
  commit 17–21 ms later. 85 of the 86 late ones are a single commit. So there
  is always a commit about 20 ms after the DOM mark, and in half the cases
  another one 1–2 ms after it.
- A clean Firefox hand-over takes 4–5 ms (night series D5, one commit per
  reply: p10 3.9, median 4.7, p90 5.6; `confirm2.txt` quiet unprompted: min
  2.0, median 4.3). 1–2 ms is too soon. The early commit is most likely the
  compositor swapping the previous frame at the same vsync on which the page
  runs its animation frame.
- The share of commits sooner than 2.5–3 ms after the DOM mark: Firefox
  default 18–21 % after a key, Firefox quiet 50 %, Chromium 13–16 %, Chromium
  with the flag 31–37 %, Chromium quiet 22 %, Firefox fr0 3–19 % (but there
  the next commit is only 4–5 ms later, so it moves the median by 0.1–0.3 ms).
- While the weather animates there is a commit every 16.7 ms whatever the
  page does, so a commit is always found within a frame of the DOM mark. In
  that state (35–60 % of the sends in a default run) rule A cannot tell a
  text picture from a weather picture at all, and rule B only removes the
  first 2.5 ms.
- Every reply gives two commits even on a quiet page (Firefox fr0 quiet: 187
  of 200 sends have exactly two, 5.5 ms apart; with all panes off it is one:
  night series D5, 148 of 150). Which of the two holds the text is assumed.
- The DOM mark itself is "the first DOM change after a message", assumed to
  be the output flush. The side panes render in the same animation frame
  (`src/panes/context.ts`), so the mark is in the right frame, but it is not
  checked to be the output pane's.

Desktop clients are less exposed: kitty makes one commit per reply (193 of
200 unprompted) and none at rest. Mudlet makes 2–3 per reply, the second
10.7 ms after the first in 64–85 % of sends; the trial log `mud-wl.log`
shows the echo painted as one commit with the console's rectangles, so the
first is probably the text, but that is not shown for a reply.

Proposal, three independent checks, cheapest first:

1. **Damage per commit (tool change, then 3 runs).** `report()` already
   parses `damage_buffer`. Keep the rectangles per commit and write them to
   the dump with the surface id. With the weather off Firefox posts real
   rectangles (night series D1: `[2440, 816, 1000, 760]` × 103 is the map).
   Rerun the three quiet scenes (Firefox, Firefox fr0, Chromium; Chromium
   posts no `damage_buffer`, so log `wl_surface.damage` too) and take the
   first commit whose damage covers the output pane's last rows (the pane's
   rectangle from `getBoundingClientRect()` × `devicePixelRatio`, plus the
   content area's offset of 170 px). Confirms finding 2 if the early commits
   carry no damage over the output pane.
2. **Firefox's own paint events (1 pref, 3 runs).** Add
   `"dom.send_after_paint_to_content": true` to `WC_PREFS` and in `WC_SETUP`
   `window.__all = []; addEventListener('MozAfterPaint', (e) => { const r =
   e.boundingClientRect; __all.push([performance.timeOrigin +
   performance.now(), e.transactionId, r.left, r.top, r.width, r.height]); })`
   (the bench already returns `window.__all` with the marks). The first event
   after the DOM mark whose rectangle covers the new rows is the text's
   paint, composited. Finding 2 is confirmed if, for the "sooner than 3 ms"
   sends, that event comes after the first commit, and refuted if it comes
   before it.
3. **A pixel oracle for every client (new tool, about 200 lines of C, then 8
   runs).** The server ends every reply with one extra line of 40 spaces on a
   background colour that alternates with the send number
   (`\x1b[48;5;196m` / `\x1b[48;5;46m`), before the prompt. Once the pane has
   scrolled, that line lands in the same place every time. A small Wayland
   client using `ext-image-copy-capture-v1` (the XML is in
   `/usr/share/wayland-protocols/staging/`; `wayland-scanner` and `gcc` are
   installed; `grim` is too slow) captures the output frame after frame and
   logs, per frame, its own wall clock at `ready`, the protocol's
   presentation time, and the mean colour of that rectangle (given as
   arguments; find it once per client with `grim`). Per send: the first frame
   with the new colour. kitty (one commit per reply) gives the reference
   distribution of "commit → captured frame". For any other client, sends
   whose value exceeds kitty's p95 by more than 8 ms had a first commit
   without the text. This also settles Mudlet through Xwayland and the
   Chromium flag. Capturing costs a full-frame copy per frame, so use these
   runs for validation only, never for the headline numbers.

Report until then: give default-browser figures as ranges with the rule
named ("18–22 ms" for Firefox after a key, "14–17" for Chromium), state that
they are lower bounds, and take the Chromium flag's "it does work" out.

### 3. The hand-over is not the glass, and the road after it is not the same for every client (severity: high for the wording, unmeasured in size)

Evidence:

- `phase.mjs`: default Firefox commits within 10 ms after the compositor's frame
  tick in 97–100 % of sends (mostly 2–8 ms) and then waits a median of 12.4–14.3 ms for the
  next tick (p10 8–12, p90 15). A client that commits at a random moment
  waits 8.3 ms on average. So at default settings Firefox loses about 4 ms
  more than its commit time shows, or a whole frame if Hyprland composites at
  the tick. `README.md` §2 says this ("Firefox loses up to a frame more
  there"); the public report says the opposite ("From there the road to the
  screen is the same for every client").
- `multi.mjs`: the first frame callback after a kitty commit comes a constant
  5.0 ms later (p10 4.6, p90 5.4), after a Mudlet (Xwayland) commit 2.0 ms
  (1.8–2.3). A constant cannot be a vblank. Hyprland composites on demand on
  an idle screen, and the 3 ms between the two clients may be the time the
  GPU needs to finish kitty's full-window frame after the commit. If so, a
  commit is "the picture is promised", not "the picture is done", and the
  promise is kept at different speeds per client. Unmeasured.
- On a 60 Hz panel every picture then waits 0–16.7 ms for scan-out, and the
  output pane's last line is near the bottom of the screen, scanned out last.
  A 3 ms difference at the commit therefore means "one frame (16.7 ms)
  earlier in about one reply out of six, the same frame otherwise".

Proposal:

- Measurement (needs root and one package; the owner decides): `bpftrace`
  on the kernel's `drm:drm_vblank_event` tracepoint (or `trace-cmd record -e
  drm`) during a bench run logs every page flip with a monotonic time; add
  one `clock_gettime` pair to convert to the wall clock. Hyprland flips only
  when something changed, so the first flip after a client's commit is the
  frame that holds it. Per send: send → flip. Run kitty, Mudlet, Firefox,
  Firefox fr0, Chromium, 200 unprompted sends each (15 min). This gives the
  true order of the clients up to the start of scan-out, vblank lottery
  included. Neither tool is installed now (`which` finds neither; tracefs is
  root-only).
- Without root: the oracle of finding 2 logs the presentation time of each
  captured frame; it answers the same question at the cost of a perturbed
  compositor.
- Report: state the result as frames, not only milliseconds ("lands one
  screen refresh earlier in N of 10 replies"); replace "the same road for
  every client" with "we have not measured past the hand-over; a browser on
  its tick may lose up to one more refresh there".

### 4. The key path is three different tools and skips the real input path (severity: medium)

Evidence: `inject -> command on wire` medians are 6.1–6.9 ms for kitty
(remote-control socket, then tt++'s tick), 5.7–6.3 for Mudlet (XTEST),
10.2–12.3 for Firefox (two Marionette round trips: `l`, then Enter), 9.7–11.6
for Chromium (DevTools), and 8.6–8.9 for Chromium with the flag (the same
tool, so 2 ms of that path follows the frame clock, and it is not all the
tool). The public report's first chart is `key -> picture`, which contains
these. Its text "Chromium is about 9 ms and Firefox about 13 ms behind tt++"
is 4–5 ms of tool, 5 ms of finding 1, and the rest. The inject times are not
in the dumps, so nothing here can be re-analysed.

Proposal: one tool for all four clients. A Wayland virtual keyboard (`wtype`
is already built in the scratchpad; the client's window has the focus on
workspace 9) sends `l` and Enter through Hyprland as a real key does, to
kitty, Firefox, Chromium and the Xwayland window alike. The client's own
`WAYLAND_DEBUG` log then holds the arrival of `wl_keyboard.key` on the same
clock as the commits, so the start is "key reached the client", identical for
all. Record: key at client, command on wire, commit. One run of 200 with
jittered delay per client (5 runs, 15 min). Add the inject and key times to
the dump.

### 5. The first line after a quiet spell (severity: medium, 9 of 10 runs, cause unknown)

Evidence (`first.mjs`), first send after the 17 s warm-up: kitty 68, 13, 105,
22, 66, 52, 41, 77, 107 and tmux 104 ms (medians of the rest: 4–12). Mudlet
9, 7, 7, 4, 5. Firefox fr0 16, 11, 7, 10, 8, 10. Chromium 11–22. Firefox
default 28–38. It may be a one-time cost (kitty drawing glyphs it has not
drawn before) or what happens after every pause (a sleeping GPU, a parked
frame callback). For a player waiting in ambush the second would matter more
than everything else in the report.

Proposal: `WC_PAUSE=20`: ten quiet spells of 20 s, each followed by one
unprompted send, after a normal warm-up of 50 sends so every glyph has been
drawn. All five clients, about 4 minutes each. If kitty's ten values are
2–13 ms, it was a one-time cost: say so and drop send 0 from every table. If
they stay at 20–100 ms, it is a headline finding. Either way report the first
send apart from the rest.

### 6. Statistics: enough for the stable clients, not for the default browsers (severity: medium)

- Inside a run, 200 sends give ±0.3–0.5 ms on the median for kitty, Mudlet
  and Firefox fr0, and ±2–4 ms for the default browsers (table above).
- Between runs and sessions the same configuration moves more than that:
  Firefox quiet 40 ms after a key is 13.8 in the report series and 17.2 and
  18.0 in the night series (`confirm2.txt`, `confirm3.txt`); Chromium default
  unprompted 15.8–15.9, 12.7 and 11.0; Chromium after a key 16.1 and
  13.8–14.7. Call it ±3 ms for a default browser from one or two runs.
- The clocks: the server's clock is `Date.now() - performance.now()` taken
  once, and `Date.now()` is whole milliseconds, so each run carries its own
  constant offset of up to 1 ms against the page's and Wayland's clocks.
  Visible in the data: `send -> message handled` has a run median between 0.4
  and 1.7 ms on loopback, and in `rep-B_unprompted_firefox` four messages are
  handled before they were sent. Fix: `const clock = () =>
  performance.timeOrigin + performance.now() - midnight`.
- Within that noise, so not supported: "Chromium is ahead of Firefox by about
  4 ms" (2.8 [−0.2, 5.2] unprompted under rule B; one or two runs each), "tmux
  costs 0.5 ms" (it is 0.3 ms faster than kitty in the report series), "panes,
  pane data, scrollback, two segments change nothing" (true only as "nothing
  above about 5 ms"), every kitty run-to-run difference (11.6 against 12.2),
  and "Mudlet is 2 ms behind kitty on unprompted text" as a fixed fact (2.2
  [1.5, 2.7] unprompted, 0.4 [−0.2, 0.8] in the stream).
- Median and p90 hide the shape. The browser distributions are two-humped,
  a frame apart. Better for players: the share of replies handed over within
  8 ms, within 17 ms and later than 25 ms, per client.
- The worst 1 %: with 200 sends the p99 is the second-worst value. Pooled,
  nothing but kitty's first send goes above 46 ms, but "nothing bad happens
  one time in a hundred" needs about 2000 sends per client and one long run
  (30 minutes) to catch garbage collection and scrollback trims.
- The run order was fixed (kitty, Firefox, fr0, Chromium, flag). Randomise
  it, and interleave the clients that are compared.

### 7. The cost measurement does not carry the claims made from it (severity: medium)

- Noise: the same idle machine was measured ten times in the kitty idle
  phases: 2.33–2.75 W. One kitty run of 100 s read 4.51 W against 2.74–2.99 in
  the other seven, with nothing different in it. So a single 100 s reading is
  good to about ±0.3 W, with an excursion of 1.5 W about one time in twenty.
- "It costs 1 to 2 W more": the five pairs give +0.65, +2.30, +1.04, −0.29
  and +2.43 W (mean 1.2, 95 % interval −0.2 to 2.6), and the two fr0 runs of
  the same scene differ by 1.4 W from each other (7.37 and 8.77 W, 38 and 49
  pictures a second), because the weather scene of the moment differs.
- "Nothing when the page is quiet": one pair in play (4.06 and 3.97 W). In
  the 45 s at rest after it, fr0 drew 2.99 W and made 26.7 pictures a second
  against 2.51 W and 0.6 for default Firefox. `rate.mjs`: fr0 on the quiet
  page made 769 commits in one second during the sends and 1199 in one
  second at rest. Something short animates, and with the setting Firefox
  draws it about a thousand times a second.
- With the weather on, fr0 made more than 65 pictures a second in 30–64 % of
  all seconds, up to 232. That is the cost of the setting on a page that
  animates, and it is why "other sites" is the open risk, not a footnote.
- The rest rows were thrown away ("only the play rows are used"), yet a
  player's page is at rest most of the time, and at rest with the weather on
  the browsers drew 3.1–6.9 W against 2.4 for the bare machine.
- The package counter leaves out the screen and the rest of the board. This
  machine also has a platform counter (`intel-rapl:1`, `psys`), which is what
  the battery sees.

Proposal: pin the weather to one scene for cost runs (a setting or a seed
through `window.__wc`), run Firefox and Firefox fr0 as A B A B A B, each run
120 s of play then 120 s at rest, record package and `psys`, report both
phases with the range. Six runs, 25 minutes. Add three local test pages
(no network needed) under both settings, 60 s each: a `requestAnimationFrame`
loop that only counts, a CSS infinite animation, and a local video. Expected
with fr0: the loop runs at several hundred frames a second and a core is
busy. Say in the report what was found, in watts and in "callbacks a second".

### 8. Fairness of the comparison (severity: low to medium, mostly a matter of saying it)

- Window and font: the browsers draw 3456 × 1944 at scale 2. Mudlet draws
  3440 × 2080 at scale 1 in a rootful Xwayland with no window manager: half-
  size text, four times the cells, and not how anyone runs it (a normal
  Wayland desktop gives it a rootless, scaled window; most Mudlet users are
  on Windows). kitty's window size is not recorded at all. Record columns ×
  rows and buffer size for every client in the run header.
- GMCP: only the WebSocket clients get it (`GMCP && isWs`). On the real
  game Mudlet negotiates GMCP and runs its handlers on every Room.Info; the
  owner's tt++ setup does too. Offer `IAC WILL GMCP` on the TCP side and send
  the same frames.
- Empty profiles everywhere: no triggers in tt++ or Mudlet, no extensions or
  other tabs in the browsers, no player triggers in WebCockpit. Stated for
  Mudlet only.
- The reply is nine plain lines without colour. A fight is 20–40 coloured
  lines per round.
- Loopback: no Wi-Fi power saving, no TLS, no compression. Same for all, so
  it does not bend the order, but the transport probe (30 pairs, one
  evening, at the login prompt) is the only link evidence. It is a sound
  paired design; save the raw pairs next time.
- `sync_to_monitor`, `repaint_delay`, `input_delay`: defaults, and at two
  pictures per reply they do not bind (see finding 1).
- Fresh browser profiles with `privacy.reduceTimerPrecision` off and
  Marionette or DevTools attached: not what a player runs, effect unknown,
  probably small.

### 9. Is the evidence enough to recommend `layout.frame_rate` 0?

Enough for: "on this laptop, on Wayland, Firefox 161 hands text over as early
as the desktop clients, in every scene tried, and the tail too." That result
is the most robust in the study.

Not enough for a recommendation to players without more words:

- Untested platform: most players are on Windows or macOS, where Firefox
  presents through a different path. The page says "Linux only" in the last
  bullet; it belongs in the heading of the recommendation.
- Untested cost on other pages (finding 7), on battery, and with video:
  without the frame clock, video and scrolling are not paced to the screen.
- The 1199-pictures-a-second burst on a quiet WebCockpit page is unexplained.
- It is a test pref. Nothing promises it keeps working; put the Firefox
  version in the sentence.
- No stability evidence: the longest fr0 run is 125 s. One hour of play is
  the least a recommendation should rest on.
- Not at the glass (finding 3). The gain is probably larger there, but it is
  unmeasured.

Suggested wording: recommend it only in a separate profile (now given as
"the careful way"), as an experiment that worked on one Linux machine.

### 10. What is not covered, and what can be measured here now

| Gap | Now, on this machine? |
|---|---|
| Hand-over to the start of scan-out | Yes, with root (`bpftrace`), or with the oracle |
| Light from the panel | No (needs a camera or a photodiode) |
| A fight: 30 coloured lines every 100 ms for a minute, with commands | Yes, a new feed in the bench |
| Real profiles: the owner's tt++ setup, 300 triggers in Mudlet and in WebCockpit | Yes |
| Browser with 10 other tabs, the owner's profile and extensions | Yes (local pages; the owner's profile needs his consent) |
| After a quiet spell | Yes (finding 5) |
| On battery | Yes (CLAUDE.md: never compare with mains) |
| A long session (30–60 min), worst 1 % | Yes |
| The Firefox setting on other pages | Yes for local pages; real sites need the network |
| 120/144 Hz | Only if the panel has such a mode (`hyprctl monitors all`) or with an external screen |
| Windows, macOS, X11, other compositors, Mudlet rootless or native | No |
| MUME's pulse inside the game | Needs a login; `#perf` has the row |

## (d) Measurements to run next, in order (about 3 hours)

Before any run, change the tool (no machine time): the clock fix, the
jittered delay, the dump extended with inject times, key arrival times, and
every commit with its surface and damage rectangles, the Wayland log kept
(compressed) beside each dump, the run order randomised, the window size in
the header. Three minutes per run unless said.

| # | What | Runs | Time |
|---|---|---|---|
| 1 | tt++ tick: kitty at fixed delays 36–50 ms in steps of 2, 100 sends each; then kitty with jitter, 2 × 200 | 10 short | 18 min |
| 2 | Which commit holds the text: quiet Firefox, Firefox fr0, Chromium with damage per commit; Firefox default, quiet and fr0 with `MozAfterPaint` | 6 | 18 min |
| 3 | The pixel oracle (if built): kitty, Mudlet, Firefox, fr0, Chromium, Chromium flag, Firefox quiet, Chromium quiet; jittered command scene | 8 | 24 min |
| 4 | One key tool (`wtype`) for kitty, Mudlet, Firefox, fr0, Chromium; jittered delay | 5 | 15 min |
| 5 | After a quiet spell (`WC_PAUSE=20`, ten spells): the same five clients | 5 × 4 min | 20 min |
| 6 | Replication of the headline, interleaved and in random order: kitty, Mudlet, Firefox fr0, Firefox × unprompted and jittered command × 2 more runs | 16 | 48 min |
| 7 | Cost: Firefox and fr0, A B A B A B, weather pinned, 120 s play + 120 s rest, package and `psys`; three local pages under both settings | 6 + 6 short | 31 min |
| 8 | Fight load (30 coloured lines every 100 ms, 60 s, commands every 2 s): kitty, Mudlet, fr0, Firefox | 4 | 12 min |

Total about 3 h 05 min. If time runs short, drop 8, then halve 6. If root
and `bpftrace` are available, run finding 3's flip trace in place of 3: five
runs, 15 minutes. Run 1 and 2 first: they decide how the others are read.

## (e) Ideas for WebCockpit itself (recorded apart from the main task)

1. **Two pictures per reply.** With panes on, every reply gives two commits
   about 5 ms apart (fr0 quiet: 187 of 200); with panes off, one. Probably the
   map worker's canvas arriving a moment after the text. It doubles the
   compositing work per line, and on the tick it is a second frame that keeps
   Firefox in its slow mode for another 250 ms. Find which pane it is (damage
   per commit, check 1 of finding 2) and see whether its update can land in
   the same frame as the text.
2. **Something animates for about a second on the "quiet" page.** 769 and
   1199 commits in one second with weather and blink off under fr0. Find it
   (a transition, a timer display, a toast) with the Firefox Profiler on a
   quiet page: it is power at rest for every user and it puts default Firefox
   back on the tick.
3. **The weather's cost at rest.** 3.1–6.9 W with the weather against 2.5 W
   quiet and 2.4 W for the bare machine; whole-content damage
   (`0, 170, 3456, 1944`) on every weather frame; and it is what keeps default
   Firefox off its fast path for unprompted text (8.0 / 10.3 quiet against
   13–15 / 24–28). Worth trying: a lower-resolution canvas (scale 1), drawing
   only where something moves, and a "fast text" preset that turns weather
   and blink off with one switch and says what it buys.
4. **Each paint gives Firefox two commits** (content area, then the whole
   window 6–25 ms later; `README.md` §2). With fr0 that is why 60 weather
   frames become 75–230 commits a second. Not WebCockpit's code, but worth a
   bare-page test with one page-sized canvas to see whether the canvases
   cause it.
5. **Flushing in the message task instead of the animation frame.** The
   output pane takes a `requestFrame` option, so a clean trial is one line
   (`requestFrame: (cb) => queueMicrotask(cb)` in a test build), better than
   the bench's wrapper, which may not have engaged. Expected gain: 1–2.5 ms
   with fr0 (the `message -> DOM` time), nothing on the tick, since the paint
   still waits for it. Low priority; measure `send -> DOM` to see that it
   engaged.
6. **The Enter path.** In the quiet Firefox run there is a commit 26–34 ms
   after the command went out, two frames after the echo. Any paint restarts
   Firefox's 250 ms of tick mode, so fewer frames after Enter will not fix
   the after-key case, but a Profiler recording of Enter → reply would show
   what that late frame is, and whether the caret's own animation frame
   (`input-pane.ts`, caret position "in an animation frame after input")
   could share the echo's frame.
7. **`#perf` could show the browser's side.** It has `cmd -> first reply`
   and the flush. With `MozAfterPaint` (Firefox) or element timing (Chromium)
   it could also show flush → composited for the player's own machine, which
   would let players on Windows and macOS report what this study cannot.
