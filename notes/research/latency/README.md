# Command → reply latency: WebCockpit against tt++

Sections 1 to 9 are the record of 3 to 5 December and are superseded; the
published figures are in `review/r8-final-numbers.json` (see the end of
this file).

Date: 2026-12-03. The owner feels tt++ in kitty answers a command (`l`)
a little faster than WebCockpit in Firefox; WebCockpit feels even but
slower. This folder holds the measurements.

## 1. Transport: WebSocket against TLS telnet (measured)

`transport-probe.mjs` opens `mume.org:4242` (TLS, what tt++ and MMapper
use) and `wss://mume.org/ws-play/` (what WebCockpit uses) and sends the
same line on both in the same instant at the name prompt (an unknown
name, then `n`). No login. `node transport-probe.mjs 30`.

Result, Wi-Fi, ping 31 ms, 30 pairs:

| | median | min | max |
|---|---|---|---|
| TLS 4242, send → first byte | 182.0 ms | 44.8 | 323.1 |
| WebSocket 443, send → first byte | 181.9 ms | 44.5 | 323.2 |
| WebSocket − TLS, per pair | 0.2 ms | −0.5 | 2.0 |

- The WebSocket bridge costs nothing that can be felt (≤ 2 ms), and the
  reply came as one chunk on both.
- The server answers 45–323 ms after the send with a 31 ms round trip:
  at the name prompt MUME reads input on a pulse, so the same command is
  up to about 280 ms slower by chance. Whether commands in the game wait
  the same way is not measured (it needs a login).

## 2. Server text → the window's picture handed over (measured)

`commit-bench.mjs` (its header says how). A loopback server sends a `look`
reply 200 times at random intervals to tt++ in kitty (telnet) and to
WebCockpit 0.31.5 (a production build) in the owner's Firefox 157
(WebSocket). The clients run with `WAYLAND_DEBUG=1`; the time is from the
server's write to the first `wl_surface.commit` with a new buffer. From
there the path to the screen is Hyprland's, the same for both. 60 Hz,
3456 × 2160, mains, screen unlocked, nothing else on the workspace.

| send → picture handed over | p10 | median | p90 | max |
|---|---|---|---|---|
| tt++ in kitty | 3.4 | 8.0 | 11.8 | 35.8 ms |
| tt++ in tmux in kitty | 4.5 | 8.5 | 12.8 | 67.8 ms |
| WebCockpit in Firefox | 7.7 | 10.5 | 24.8 | 44.6 ms |

Inside Firefox (the page's own marks, same clock):

| | median | p90 |
|---|---|---|
| send → message handled | 0.6 | 1.0 ms |
| send → DOM changed (the output pane's flush) | 2.3 | 3.8 ms |
| DOM changed → picture handed over | 7.5 | 22.1 ms |

- WebCockpit's own code is done 2.3 ms after the server wrote: on an idle
  page the flush's animation frame runs at once. It does not wait for text.
- Firefox then takes 7.5 ms to hand the picture over, and about one time
  in five a frame longer (22 ms and up). kitty's spread is 3–12 ms. This
  is the "even but a little slower, tt++ sometimes faster" the owner feels:
  2.5 ms at the median, 13 ms at p90.
- tmux costs 0.5 ms.
- "Frame shown" (the first frame callback `done` after the commit) was
  17 ms for kitty and 26 ms for Firefox at the median, 21 and 37 ms at
  p90. Not a sure measure: Hyprland answers kitty a steady 9 ms after the
  commit on an idle screen, while Firefox keeps Hyprland ticking every
  vsync and commits about 5 ms after a tick, 12 ms before the next. If
  this holds on the glass, Firefox loses up to a frame more there.

### A lead: the whole page is repainted for any change

- A bare page in the same Firefox: one small DOM change gives one commit
  with a damage of one 1024 × 512 tile.
- WebCockpit: any change, the caret's blink too, gives a commit with the
  whole content area damaged (`0, 170, 3456, 1944`) and, most times, a
  second commit 6–25 ms later with the whole window damaged. One DOM
  change stands behind both (checked with a MutationObserver).
- The cause is the weather's two page-sized canvases
  (`.wc-weather-layer`): hidden with CSS, the damage is the text's own
  area and the caret's. The second, whole-window commit stays (Firefox's
  own; a bare page was only tried without Marionette).
- It did not make the hand-over faster in 25 sends (median 11 against
  6–7 ms in the runs beside it, within the noise of a machine in use), and
  the owner feels no difference with the weather and every pane off. Not
  the cause of what he feels.

A second round the same evening (100 sends, the window half as wide, the
machine in use): Firefox 8.6 ms median / 22.3 p90, kitty 7.7 / 12.2. The
same picture: alike at the median, Firefox a frame late one time in five.

## 3. The night series, 2026-12-04 (after a system update)

Firefox 161, Chromium 158, kitty 0.51.1, Hyprland 0.57.2, mains, screen
unlocked, the bench alone on a workspace (1728 CSS px wide). Raw output:
`series-2026-12-04.txt`. Times are server write → picture handed over,
median / p90 in ms, 150–200 sends a run.

**A fault in section 2's runs:** the loopback server's GMCP login was never
sent (the fixture's lines have an ESC before `GMCP`), so the session stayed
at `login` with empty panes. Fixed here: the page is `playing` with the
character, group, comm and map panes at work. Like for like (the old way,
same evening) the update changed nothing: Firefox 8.8 / 22.0, kitty 7.0.

The "frame shown" figure is dropped: an idle Firefox has no frame callback
pending, so its next `done` comes a frame late and the figure is not
comparable between the clients.

| Unprompted text, default settings | kitty | tmux | Firefox | Chromium |
|---|---|---|---|---|
| plain (2–3 runs) | 6.8–7.6 / 11.2–12.2 | 7.8 / 12.3 | 13.2–14.8 / 24.4–27.8 | 15.8–15.9 / 22.0–23.0 |
| Room.Info + Char.Vitals with each reply | | | 13.2 / 29.3 | 12.7 / 19.7 |
| the reply in two halves 8 ms apart | 7.1 / 11.6 | | 16.2 / 26.8 | 11.3 / 17.7 |
| 20 000 lines of scrollback | 6.9 / 10.9 | | 12.9 / 27.5 | 15.9 / 22.0 |

| Reply 40 ms after an injected `l` + Enter | kitty | Firefox | Chromium |
|---|---|---|---|
| reply → handed over | 11.9–12.1 / 12.8–13.1 | 15.2–16.3 / 28.5–29.5 | 16.1 / 21.1 |
| key → handed over (40 ms of it is the wait) | 58.9 / 63.4 | 66.2–67.3 / 82.2–83.9 | 67.7 / 73.8 |

| Firefox by settings (dev build, GMCP on) | median / p90 |
|---|---|
| default | 11.4–15.0 / 26.3–29.2 |
| weather off | 9.9 / 25.0 |
| caret blink off | 9.7–11.0 / 23.8–26.4 |
| map off | 15.4 / 29.0 |
| all panes off | 12.0 / 22.8 |
| all panes and weather off | 8.6 / 19.2 |
| **weather and blink off, panes on** (2 runs) | **8.0 / 10.1–10.3** |
| panes, weather and blink off | 8.0 / 10.3 |

| Firefox, weather and blink off: reply N ms after the typed command | median / p90 |
|---|---|
| 40 ms | 17.2–18.0 / 29.1–29.7 |
| 120 ms | 15.3 / 23.8 |
| 300 ms | 8.1 / 10.3 |
| 300 ms, default settings | 13.8 / 27.9 |

Chromium with weather and blink off: unprompted 9.9 / 15.1; 40 ms after
the command 9.1 / 21.0, key → handed over 59.6 / 70.5.

What it says:

- **Firefox is as fast as kitty only when the page has been still for
  about 300 ms.** A paint shortly before (the weather, the caret's blink
  twice a second, the player's own key press) puts it in a mode where the
  next change costs about a frame more: the flush waits for the tick and
  the picture leaves a tick later.
- With the weather and the blink off, unprompted text is at kitty's level.
  A reply that comes within some 250 ms of the Enter that asked for it is
  not: that is the case the owner feels, and no setting reaches it.
- Chromium is no faster with default settings; with weather and blink off
  it is close to kitty also right after a key.
- Panes, pane data, scrollback, a reply in two segments and tmux change
  nothing that can be felt.
- A prototype that ran the output pane's frame callback at once inside the
  socket's message task (a `requestAnimationFrame` wrapper from the bench)
  gave no gain (18.6 / 30.1 unprompted, 14.7–23.8 after a key). The time
  to the DOM change did not drop, so it may not have engaged: inconclusive.

### Firefox's own frame clock: `layout.frame_rate` (2026-12-04, daytime)

Must a browser wait for the tick? Firefox has a pref for it. Reply 40 ms
after an injected `l` + Enter, default WebCockpit settings (weather and
blink on, GMCP on), 120 sends each, the window half wide, the machine in
use:

| `layout.frame_rate` | reply → handed over | key → handed over |
|---|---|---|
| -1 (default: the screen's vsync) | 20.0 / 28.6 | 72.9 / 82.8 |
| 240 | 15.5 / 27.3 | 69.0 / 81.3 |
| 0 ("as fast as possible") | 8.6 / 10.8 | 62.3 / 66.5 |

With 0 Firefox is at kitty's level (kitty: 12 / 13 and 59 / 63) with
nothing turned off in WebCockpit. The cost is not measured: Firefox made
about twice as many pictures in the run (2404 commits against 1099), and
the pref is global, for every site in that profile.

## 4. The report series, 2026-12-04 (latency and cost together)

27 runs, the machine untouched on an empty workspace, mains, screen dimmed,
raw in `series-2026-12-04-report.txt` (every run: unlocked, screen on).
Playing state, GMCP with every reply, WebCockpit's default settings unless
"quiet" (weather and caret blink off). `firefox0` is Firefox with
`layout.frame_rate` 0; `chromiumF` is Chromium with
`--disable-frame-rate-limit`. Median / p90 ms. Power is the CPU package
(RAPL; the screen is not in it); the idle machine draws about 2.4 W.

Reply 40 ms after an injected `l` + Enter, 200 commands, one about every
half second:

| | reply → handed over | key → handed over | package W | client CPU | pictures/s |
|---|---|---|---|---|---|
| kitty + tt++ (3 runs) | 11.6–12.2 / 12.9–13.3 | 57.0–57.5 / 63.1–63.4 | 2.9–3.0 | 1.2 % | 4 |
| tmux in kitty | 11.5 / 13.4 | 56.7 / 63.7 | 2.9 | 0.7 % | 4 |
| Firefox | 17.7–18.4 / 28.7–29.5 | 70.3–70.7 / 82.2–83.2 | 6.5–6.7 | 34 % | 25 |
| Firefox, frame_rate 0 | 8.2–8.6 / 11.1–11.3 | 58.7–61.3 / 65.4 | 7.4–8.8 | 36–42 % | 38–49 |
| Chromium | 13.8–14.7 / 22.5–24.2 | 65.6–66.1 / 74.5–76.7 | 5.5–5.7 | 41–47 % | 28–33 |
| Chromium, no frame limit | 9.5–9.6 / 19.4–20.7 | 59.1 / 69.1–71.0 | 11.1–12.2 | 51–55 % | 24–27 |
| Firefox, quiet | 13.8 / 28.8 | 65.2 / 83.4 | 4.1 | 17 % | 7 |
| Firefox, quiet, frame_rate 0 | 9.3 / 11.2 | 62.4 / 66.5 | 4.0 | 15 % | 16 |
| Chromium, quiet | 8.5 / 24.0 | 59.7 / 75.0 | 4.0 | 24 % | 8 |

Other scenes, reply → handed over (package W while the text comes):

| | unprompted, every 300–600 ms | reply 150 ms after the key | a line every ~100 ms |
|---|---|---|---|
| kitty + tt++ | 6.8 / 11.5 (2.8) | 4.3 / 5.2 (2.9) | 7.5 / 12.1 (3.8) |
| Firefox | 14.5 / 28.0 (6.5) | 17.5 / 29.1 (6.9) | 15.1 / 27.0 (9.2) |
| Firefox, frame_rate 0 | 7.5 / 10.2 (7.5) | 8.5 / 10.6 (6.6) | 7.5 / 9.9 (11.6) |
| Chromium | 11.0 / 18.6 (5.3) | 11.8 / 18.4 (5.7) | 11.5 / 23.1 (6.0) |

What it says:

- `layout.frame_rate` 0 puts Firefox at kitty's level in every scene, the
  tail too (p90 10–11 ms; key → picture 59–61 / 65 against kitty's 57 / 63),
  with nothing turned off in WebCockpit. It costs 1–2 W more than Firefox's
  default while the weather runs (more pictures), and nothing when the page
  is quiet.
- Chromium's `--disable-frame-rate-limit` does work (median 9.5 against 14,
  key → picture 59 against 66) but keeps a p90 of 20 ms and doubles the
  power: the cores draw 7–8 W against 1.3 W. Not a setting to recommend.
- Chromium at its defaults is ahead of Firefox at its defaults by about
  4 ms median and 6–8 ms p90.
- The weather and the caret cost power more than time: default settings
  draw 5.5–6.7 W in play against 4.0 W quiet, in both browsers. kitty: 2.9.
- ~~kitty itself is slower right after a key (12 ms against 4–7).~~ Wrong:
  an artefact of the fixed 40 ms delay locking onto tt++'s own 10 ms tick
  (review round 1, confirmed in §6). The kitty rows of this table and the
  "150 ms" column are that artefact too; use §6.
- The power sentence in the first point ("1–2 W", "nothing when quiet")
  rests on single readings; §6 has the A B A B runs.
- The idle rows in the raw file vary with the weather scene of the moment
  (and one Chromium row caught a heavy one); only the play rows are used.

## 5. Mudlet, 2026-12-04 (afternoon)

Mudlet 5.1.2, the project's own Linux build (AppImage, unpacked; a fresh
home, a profile that connects to the bench's server, default settings).
That build has only Qt's X11 plugin, so it ran in an Xwayland of its own
(rootful, 24.1.15) and what is logged is that Xwayland's commits: one hop
more than kitty and the browsers, and the way the build runs on any Wayland
desktop. No window manager in there: `xfit.c` makes the window fill it
(3440x2080). Keys through XTEST (`xkeys.c`). Same machine state as §4,
kitty beside it as the control; raw in `series-2026-12-04-mudlet.txt`.

| | reply → handed over | key → handed over | package W | client CPU | pictures/s |
|---|---|---|---|---|---|
| Mudlet, reply 40 ms after the key (2 runs) | 9.2–9.3 / 11.5–11.6 | 55.7–56.2 / 58.6–59.7 | 3.2–3.3 | 4 % | 7 |
| kitty + tt++, the same (2 runs) | 11.6–12.2 / 12.8–13.5 | 55.6–57.0 / 63.2–63.7 | 2.8 (4.5) | 1.2 % | 4 |
| Mudlet, unprompted | 9.2 / 11.5 | | 3.1 | 2.7 % | 5 |
| kitty + tt++, unprompted | 7.3 / 11.8 | | 2.7 | 0.8 % | 2 |
| Mudlet, reply 150 ms after the key | 8.7 / 10.1 | 165.0 / 167.5 | 3.0 | 3.3 % | 6 |
| Mudlet, a line every ~100 ms | 8.0 / 10.4 | | 3.9 | 9.8 % | 15 |

Mudlet is level with tt++ in kitty: a steady 8–9 ms median and 10–12 ms
p90 in every scene, whatever happened just before. It is 2 ms behind kitty
on unprompted text and 3 ms ahead right after a key (the latter is the tick
artefact of §4, see §6: with a varied delay they are level); key → picture is the
same in the median and a little tighter in the tail (59 against 63). Power
is kitty's plus 0.3 W. (The first kitty run's 4.5 W had 1.9 W in the cores
against 0.4 in every other kitty run: something else ran at the start.)
The key tools differ per client (XTEST here, kitty's remote control there:
key → command on the wire about 6 ms here, about 7 with kitty), so a few ms of key → picture are
the tool's.

## 6. Round 2, 2026-12-04 (after the method review)

The first review (`review/r1-method.md`) found that tt++ polls on a
free-running tick of about 10.24 ms and that the bench's fixed 40 ms reply
delay was locked to it; that the key tools differed per client; and that
the cost claims rested on single readings. The bench was changed
(`review/r1-decisions.md`) and 41 runs made, 15:49–17:30, the machine
untouched, mains, unlocked, every run checked. Raw:
`series-2026-12-04-r2.txt`, the script beside it. Keys from `wtype` for
kitty and the browsers, the key's time read from the client's own
`wl_keyboard.key` line (Mudlet in its Xwayland keeps XTEST; its key time is
the injection). Median / p90 ms.

**tt++'s tick.** kitty with eight fixed delays, reply → handed over:

| delay ms | 36 | 38 | 40 | 42 | 44 | 46 | 48 | 50 |
|---|---|---|---|---|---|---|---|---|
| median | 5.4 | 3.7 | 12.3 | 10.6 | 8.5 | 6.5 | 4.0 | 11.8 |

A sawtooth with a period of about 10 ms: the number is where the reply
falls in tt++'s tick, not a property of kitty.

**Command, reply after 45 ± 15 ms (uniform), 200 sends, two shuffled
rounds** (and a third Firefox pair from the `MozAfterPaint` runs):

| | reply → handed over | key → command on wire | key → handed over | minus 45 |
|---|---|---|---|---|
| kitty + tt++ | 7.4 / 11.6, 7.4 / 11.6 | 5.7, 5.1 | 57.5, 57.7 | 12.5–12.7 |
| Mudlet (XTEST) | 8.5 / 10.6, 8.6 / 10.6 | (5.9, 5.8) | (61.7, 59.5) | (14.5–16.7) |
| Firefox | 17.9 / 31.0, 14.4 / 28.0, 18.1 / 30.7 | 1.5, 1.1, 1.6 | 66.6, 59.8, 64.9 | 14.8–21.6 |
| Firefox, frame_rate 0 | 8.0 / 10.4, 7.5 / 10.6, 6.8 / 10.6 | 1.3, 1.2, 1.1 | 53.4, 55.1, 53.5 | 8.4–10.1 |
| Chromium | 15.4 / 26.6, 16.1 / 29.2 | 1.0, 1.0 | 60.1, 60.4 | 15.1–15.4 |

**Unprompted text** (and the same scene again in the cost runs):

| | reply → handed over |
|---|---|
| kitty + tt++ | 7.1 / 11.3, 7.4 / 11.7 |
| Mudlet | 8.3 / 10.3 |
| Firefox | 11.3 / 27.8, 13.3 / 28.7, 13.5 / 27.5 |
| Firefox, frame_rate 0 | 7.4 / 10.0, 7.7 / 10.3, 7.5 / 9.6 |
| Chromium | 12.8 / 19.5, 12.3 / 18.1 |
| Firefox, weather and blink off | 7.6 / 10.0 |
| Firefox, frame_rate 0, the same | 7.8 / 9.4 |

**The first line after 20 s of silence**, ten each: kitty + tt++ 6.6–113.6
(median 80.0, eight above 50); Mudlet 6.8–13.8; Firefox 5.8–31.1; Firefox
frame_rate 0 7.3–10.1; Chromium 3.5–28.6.

**Cost**, package W (psys in the raw file), text at 2.2 lines/s for 100 s,
then 100 s of nothing; the bare machine about 2.4:

| | text | nothing |
|---|---|---|
| kitty + tt++ | 2.86 | 2.44 |
| Chromium | 5.10 | 4.43 |
| Firefox (A, A) | 6.30, 6.20 | 5.38, 4.21 |
| Firefox, frame_rate 0 (B, B) | 6.97, 6.88 | 5.21, 5.21 |
| Firefox, weather and blink off | 3.83 | 2.66 |
| Firefox, frame_rate 0, the same | 3.69 | 2.63 |

**Correction (second method review, `review/r2-method.md`): every browser
row above is the first commit after the page's DOM mark, and that commit is
usually the map's picture, not the text.** Every reply in this series
carried Room.Info, so the map redrew each time; its canvas goes out first
(damage wholly right of the output pane) in 95–97 % of sends on a quiet
page, and the text follows in the next whole-window commit. By damage, reply
→ the commit with the text, for replies that move the map:

| | after a command | unprompted |
|---|---|---|
| kitty + tt++ | 7.4 / 11.5 | 7.0–7.3 / 11.2–11.7 |
| Mudlet | 8.5–8.6 / 10.6 | 8.3 / 10.3 |
| Firefox, frame_rate 0, weather and blink off | 14.5 / 18 | 13 / 15 |
| Firefox, frame_rate 0, default page | 8–18 / 10–26 (not pinned) | 7.5–21 / 10–28 (not pinned) |
| Firefox | 24 / 34 | 22–23 / 32 (32 / 35 weather and blink off) |
| Chromium | at least 18–20 / 29 | at least 17 / 23–24 |
| Chromium, weather and blink off | 23.5 / 35 | |

The first-commit rule is right for kitty (one commit per reply) and Mudlet
(199 of 199). `MozAfterPaint` recorded nothing in this series (the listener
was not on the page's window). Text that does not move the map (a fight
round) is §7.

What it says:

- tt++ in kitty and Mudlet are level: 7–8.5 ms typical, 10–12 in the slow
  tenth, with or without a key first.
- No browser configuration is level with them when the reply moves the map:
  Firefox with `layout.frame_rate` 0 is about 6 ms behind, default Firefox
  about 15, Chromium at least 10.
- The browsers put the command on the wire about 4 ms sooner than tt++
  (its tick): 1.0–1.5 against 5.1–5.7 ms.
- The first line after a long silence is slow in kitty + tt++ (the log
  cannot say whether tt++ or kitty) and not in the others.
- `layout.frame_rate` 0 cost 0.5–0.7 W in the paired runs while text flows
  with the weather on (0 to 3 W across all runs, the weather is not
  pinned), nothing measurable with weather and blink off (one pair), and
  nothing clear at rest. Weather and caret cost 2–3 W.
- `send -> frame shown` is not usable for frame_rate 0 (no frame callbacks).

The second method review is `review/r2-method.md`; ideas for WebCockpit
itself are in `webcockpit-ideas.md`.

## 7. Round 3 and a trial, 2026-12-04 (text without a map change)

Round 2 sent Room.Info with every reply. Round 3 (`series-2026-12-04-r3.txt`,
18 runs of 120 sends, `WC_GMCP=vitals`) sends Char.Vitals only, as a fight
round does, on the default page and with weather and blink off ("quiet").
On the quiet page a reply is one commit whose damage covers the output
pane, so those rows are exact. The reviewer's table (`review/r2-method.md`,
"Round 3"), reply → the commit with the text, median / p90:

| | after a command | unprompted |
|---|---|---|
| kitty + tt++ | 7.4 / 11.5 | 7.0–7.7 / 11.2–11.7 |
| Mudlet | 8.5–8.6 / 10.6 | 8.3 / 10.3 |
| Firefox, frame_rate 0, quiet | 14.1 / 16.7 | 11.7 / 13.9 |
| Firefox, frame_rate 0, default page | 10.4–19.3 / 13–25 | 8.2–14.3 / 11–22 |
| Firefox, quiet | 23.0 / 34.5 | 31.3 / 35.4 |
| Firefox, default page | 24.4–27.2 / 34–36 | 13.2–21.5 / 27–31 |
| Chromium, quiet | 22.0 / 35.1 | 14.4 / 19.7 |
| Chromium, default page | at least 17.3 / 28.5 | at least 15.2 / 20.3 |

- The map does not matter: a reply that moves it is 0.4–1.5 ms later in
  every pinned pair. (Round 2's "the map delays the text" is withdrawn.)
- Whole trip, key → the text's commit minus each send's server wait (text
  only, quiet): kitty + tt++ 12.6; Firefox frame_rate 0 15.1 / 18.1;
  Chromium 23.2 / 36.3; Firefox 25.1 / 35.5. tt++ in kitty leads every
  browser configuration.
- The DOM mark comes 1.7 ms after the message; the wait is after it: 29.3 ms
  in default Firefox, 9.6 with frame_rate 0, 11.4 in Chromium. Round 1's
  run with all panes off had 4.7 ms there (another build, another series).
  So something with the panes on costs default Firefox about 25 ms.
- `MozAfterPaint` gave nothing again (also with `window.addEventListener`).

**Trial** (`series-2026-12-04-r4-trial.txt`, dev build, a temporary line in
`output-pane.ts`, not committed): the output flush in a microtask of the
message task instead of the animation frame. No change: quiet unprompted
Firefox 31.8 / 35.5, frame_rate 0 11.9 / 14.7, Chromium 14.0 / 19.5; quiet
command frame_rate 0 13.6 / 17.1, Chromium 22.2 / 37.4 (the Firefox command
run lost its keys after 49 sends). That the switch took effect was not
verified in the page. The flush's frame is not what costs the 25 ms, or
not alone.

Next, in order: the quiet unprompted text scene with all panes off on
today's build (predicts 8 / 10 if the panes are the cause); the DOM mark
from `.wc-output` only; a Firefox Profiler recording of one reply on an
idle page; the pause scene redone with the text's commit.

## 8. Stage 93, 2026-12-04 (evening): the map's canvas

Six series on the production build, 18:57–23:13, the machine untouched,
mains, 176 runs of 120 sends, none invalid. The log with every prediction
and table is `docs/stages/93-latency-improvements.md`; the review is
`review/r3-method.md`; raw summaries and dumps are outside the repo in
`~/.cache/webcockpit-latency/s93/`; the scripts are `series-93-*.sh`,
read with `review/scripts/r5text.mjs` and `r6*.mjs`.

Reply → the commit with the text, median / p90 ms, still page, unprompted:

| | all panes on | map pane off | map through a 2D canvas |
|---|---|---|---|
| Firefox | 26.3 / 27.2 | 6.6 / 7.5 | 6.8 / 7.7 (7.4 / 8.4 when the map moves) |
| Firefox, frame_rate 0 | 7.3 / 8.1 | 7.0 / 7.8 | 7.3 / 8.2 (8.0 / 8.9; base 9.7 / 10.2) |
| Chromium | 9.4–10.0 / 13–15 | | 9.5–10.0 / 13.6 (9.5–10.3; base 11.5) |
| kitty + tt++ | 5.8–6.8 / 10–11 | | |

After a command (first output-pane commit at least 1.5 ms after the
output's DOM mark): Firefox 20.9–21.4 with or without the change, kitty
5.8 / 10.

**Read these figures as differences, not as levels.** A browser tab of the
owner's burned more than one core through all six series (package power
26–30 W; 4 W at rest). On a machine at rest (series M7, 2026-12-05, in the
stage file) every browser figure is about 5 ms higher and kitty's about
1 ms: Firefox 31.7 before and 12.2 after the change, kitty 7.3. The
difference the change makes (19.5 ms) is the same in both. That, and not
the dev server, is why rounds 2 and 3 above show 31 on the still page:
they ran on a machine at rest.

## 9. Not measured yet

- Mudlet built for Wayland, or on a real X11 desktop.
- Windows, macOS, Edge, X11, other compositors, a 120/144 Hz screen: all
  numbers are one Linux laptop, Wayland (Hyprland), 60 Hz.
- What `layout.frame_rate` 0 costs on other sites in the same profile.
- What Firefox does in the 250 ms after a key or a paint (a Firefox
  Profiler recording of Enter → reply would show whether our Enter handling
  causes more frames than it needs).
- The owner's own Firefox profile (extensions, tabs) and a real session.
- Light on the screen (a camera, or presentation feedback).
- Send → first reply inside the game: `#perf` has `cmd -> first reply`
  since 0.31.6 (ADR 0047 addendum). `info` is not bound to the pulse.

## 10. powwow (stage 99, goal 6: measured in M54, results in the stage 99 file)

powwow 2.0.0 (github.com/MUME/powwow, commit 2c702349, 2026-12-03), built
with autotools in `~/.cache/webcockpit-latency/s99/powwow/{src,build,inst}`
(no system install; gnutls, zlib, ncurses, pcre2-posix found; libgrapheme
missing, optional). The bench runs it in kitty through MMapper as tt++:
`WC_CLIENT=powwow` (`powwow --no-config --no-tls 127.0.0.1 <port>`: powwow
2.0 connects with TLS unless told not to; MMapper's client port is plain),
`WC_POWWOW_CONFIG=loaded/powwow/loaded.pow` for the loaded row (a copy of
the definition file in the run's tmp dir). Keys reach it as tt++'s do
(kitty remote control, `wtype`); what is timed is kitty's commits, the
first after the reply, as tt++.

What differs from tt++ (powwow's sources, read for this):
- No tick: a `select()` loop that writes the screen once per pass
  (`tty_flush` in `mainloop`), so the reply is drawn as soon as it is read.
  Smoke (not a measurement, `balanced`, workspace 1): reply → commit
  2–3.5 ms median, key → command on the wire 0.6–0.8 ms (tt++ ≈ 6).
- No GMCP: it answers MMapper's WILL GMCP with DONT (it accepts only ECHO,
  SGA, CHARSET, COMPRESS2), so the loaded profile has no GMCP handlers.
- A prompt (text without a newline, here after a GA) is drawn with the
  input line and redrawn with it; a delayed command (`#in`, the 4 Hz
  ticker of the loaded profile) clears and redraws the prompt row each time
  it runs: about 4 extra kitty commits a second in the loaded row, a bias
  for "the first commit after the send" of at most rate × median (~1–2 % of
  sends), reported per run by `m54-numbers.mjs`.

Runner `run-m54.sh` (blocks `series-99-m54.sh`, preview port 5505), about
10 min a block, 4 blocks (p r1, b r1, b r2, p r2) about 45 min with the
Hyprland idle checks; numbers `node notes/research/latency/m54-numbers.mjs`.

## Where this stands (2026-12-08, review r22 F12)

§1–10 above are the record as of their dates; §2's reading of Firefox
and §9's open items predate stage 99's M50. What came after:

- **Stages:** `docs/stages/93-latency-improvements.md`,
  `94-text-as-fast-as-a-terminal.md`, `95-weather-without-the-delay.md`,
  `96-night-clouds-and-balloons.md`, `97-smooth-balloons-and-a-quiet-page.md`,
  `98-loaded-clients-and-the-last-ideas.md`,
  `99-text-first-while-things-move.md` (M50: why the text waits while
  things move, the mechanisms in both browsers),
  `100-the-last-latency-pass.md`.
- **ADRs:** 0189 and 0192 (the report), 0190 (the map's frames), 0191 (a
  page at rest), 0193 (the caret), 0194 and 0195 (the weather's page
  path), 0196 (the balloons' clocks), 0197 and 0198 (the quiet page, the
  steps), 0199 (the start sky). 0185–0188 are not latency work.
- **Reviews:** `review/` (r1–r19 and r22; r22 is the whole work).
- **Numbers and the report:** `review/r8-final-numbers.json` (M41),
  `review/r10-m42-numbers.json` (M42), `review/m54-numbers.json` (M54,
  powwow), written by `m41-numbers.mjs`, `m42-numbers.mjs`,
  `m54-numbers.mjs`; `page/facts-97.json`; `page/build-latency-page.mjs`
  → `page/render-charts.mjs`.
- **Since then:** M69 (stage 102, the report's main series) and M70 (MMapper's own client), ADR 0192's addenda; M71 (the desktop
  app 0.1.0) and M72 (the browsers at 0.35.0), stage 107, ADR 0215: `review/m69-…m72-numbers.json`, `page/facts-107.json`.
- **Notes:** `night-tail-98.md`, `hold-cause-99.md` (written before
  M50; see M50 for what held), `movers-100.md`.
- **Branches:** the trial and bench branches of stages 93–98 are tags
  since 2026-12-08: `trial/NN` → `archive/trial-NN`, `bench/NN-x` →
  `archive/bench-NN-x` (`git tag -l 'archive/*'`).
