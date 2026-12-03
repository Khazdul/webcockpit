# 0047 — `#perf`, a latency monitor for real sessions

- Status: Accepted
- Date: 2026-10-01
- Builds on ADR 0044 (owner decision: `#perf` as a command that prints a
  summary, no status readout, no run record; performance review #14,
  `notes/research/perf-review/C-input.md` P2)

## Context

The owner's lag is intermittent and happens in real play, which the
benchmark cannot see: its key → send test is a synthetic keydown on an
idle page and its burst is a replay. The review (C-input.md finding 9)
measured the same instrumentation as below at no cost within noise
(burst drain 979 vs 971 ms in Chromium, 1001 vs 998 ms in Firefox).

## Decision

### What is measured

In memory only, in fixed-size rings (`src/app/perf-monitor.ts`):

| Ring | Entries | Value | Context | How |
|---|---|---|---|---|
| key → send | 2048 | keydown `timeStamp` → just after `ws.send` | Enter or macro | App wraps `onCommand` / `onMacroKey` in `keyStart` / `keyEnd`; the keydown is `window.event`; Session's `onSend` hook ends it at the first write |
| socket buffer | 2048 | `ws.bufferedAmount` after each write (includes the bytes just written) | bytes written | Session `onSend` (every write: commands, GMCP, telnet replies) |
| frames | 4096 | flush script time | rows built, style runs built | the output pane's frame scheduler is wrapped; a frame callback that changed `flushCount` was a flush; the pane fills `flushStats` in place |
| received → shown | 4096 | oldest game line's receive time (`Line.ts`) → after the frame was rendered | rows, script | one MessageChannel message posted from the flush frame runs after its style, layout and paint (as the `?bench` probe); the receive time is clamped to when the tab was last shown, so a hidden tab's backlog does not count |
| input delay | 512 | `processingStart − startTime` | event type, duration, handler time | Event Timing (`event`, `durationThreshold` 16, the minimum), where supported (Firefox and Chromium) |
| long frames | 256 | LoAF duration | blocking time, forced style and layout, the longest script (`invoker function (file)`) | Long Animation Frames, Chromium only |

About 200 KB in all, allocated at start. A write is a few typed-array
stores; nothing grows over a 12-hour session. Feature detection is
`PerformanceObserver.supportedEntryTypes`; a missing API shows as "not
supported" / "chromium only".

### Overhead rules (ADR 0044)

- No listener per line, no timer, no `requestAnimationFrame` loop: a
  frame is measured only when the output pane already scheduled one, and
  posts one message (rule 1).
- No layout read anywhere; per row the pane adds one integer.
- The key path adds `window.event` and one assignment before the send and
  one `performance.now()` after it (rule 3 holds: nothing before
  `ws.send`).
- Stats are computed only when `#perf` is typed (a sorted copy per
  measure), and the formatting is a lazy chunk.

### The command

`#perf` prints rows straight to the output pane, like `#help` (ADR 0037)
and the confirmations (ADR 0039): not on the bus, so no rule fires on
them and the run capture does not record them. The style is ADR 0039's:
lower case, no period, the `#perf` word in the command colour, the rest
in the message colours.

    #perf last 12m 04s, firefox 132, pixel ratio 2
      measure            count median    p95    p99    max
      key -> send          412    0.2    0.6    1.1    4.8 ms
      input delay           12    3.1     18     22     22 ms  events over 16 ms
      frame script        3104    0.4    2.1    5.0     48 ms
      received -> shown   2981    7.9     16     22    180 ms
      rows per frame      3104      1      4     12    500
      runs per frame      3104      3     40    200   2400
      long frames            0      -      -      -      - ms  chromium only
      socket buffer        412     12     40     80    230 B   last 41m 10s

- Percentiles are nearest-rank over the ring's entries. A ring that has
  wrapped says how far back it reaches (`last 41m 10s`).
- `#perf worst`: the ten worst moments over the timed rings, slowest
  first: wall time, age, measure, value, context (rows and runs of the
  frame, the event type, the long frame's script). The socket buffer is
  in bytes and is left out of the ranking.
- `#perf reset` empties the rings (`#perf cleared`). Anything else gives
  `[SYSTEM] Usage: #perf [worst | reset]`.
- `->` instead of an arrow glyph: the bundled fonts are not guaranteed
  to have `→`, and a fallback glyph would break the columns.
- `#help perf` has a manual entry; `#perf` is a client command in the
  command table (`#pe` resolves to it).

### Not built (owner decision, may be added later)

- No `Lag:` readout in the status line: a number that moves while
  playing is a distraction and would itself cost a status update.
- No `PERF` record in the run capture.

### Where it runs

The main app only. A log player App (`player: true`, the HTML replay and
the run viewer) has no monitor. In `?replay` / `#replay` the monitor runs
and its numbers describe the client drawing the replay, which is
harmless.

## Consequences

- The owner can type `#perf` / `#perf worst` right after a slow moment and
  paste the rows; that is the feedback stage 8 part C's test guide asks
  for.
- `Socketish` gains an optional `bufferedAmount`; Session an `onSend`
  hook; the output pane a `flushStats` object.

## Addendum (2026-11-10, stage 50): the live overlay and `#perf report`

Owner decision, through the main session: one tool, `#perf`, and no URL
flag. The details are in ADR 0135.

- **`#perf` alone** now turns a small live overlay on or off. It prints
  `#perf overlay on` or `#perf overlay off`; before, it printed the
  summary.
  - The overlay is `src/app/perf-overlay.ts`, a lazy chunk. Its figures
    come from `src/app/perf-live.ts`.
  - It shows fps over the last second and the worst frame of the last
    5 s. It also shows received → shown and key → send as median / p95
    over the last 30 s, read from this monitor's rings
    (`Ring.valuesSince`).
  - It is a plain debug box at the game pane's top left, styled like
    the weather demo's caption box. It takes no pointer, focus or keys.
  - It stays on for the tab's session (`sessionStorage`,
    `wc.perfOverlay`).
- **`#perf report`** prints the summary table above. It needs `rep` at
  least: `r` and `re` stay `reset`. `#perf worst` and `#perf reset` are
  unchanged. The usage line is `Usage: #perf [report | worst | reset]`.
- **Overhead.** The rules above hold whenever the overlay is off: it adds
  nothing (no listener, no loop, no chunk loaded). While it is on it runs:
  - one `requestAnimationFrame` callback per frame (two typed-array
    stores);
  - a 250 ms interval that computes the figures and writes one text
    node, so at most four updates a second.
- **What received → shown does not see.** It ends with a MessageChannel
  message after the flush frame's main-thread paint. In Firefox
  (WebRender), the scene build, rasterisation and composite run after
  that, on other threads. So a slow compositor does not show in the figure
  itself.
  - It does show in the frame intervals. Firefox's refresh driver holds
    back the next tick while the compositor is behind, so the intervals
    stretch, and so does the next text's wait.
  - That is why the overlay shows fps and the worst frame next to the
    latency. No web API gives a frame's presentation time in Firefox.

## Addendum (2026-12-03): `cmd -> first reply`

Owner request: see the network and server part of a command's latency in
real play, apart from the client's own received → shown. MUME handles
most commands on a pulse of about 250 ms (`info` is not bound to it), so
this is where most of a command's wait is.

- **The measure.** From a key's command being written to the socket to
  the next frame the socket delivers. A new ring, `replies`: 2048
  entries, value in ms, context Enter or macro (as key → send), time =
  when the reply came. About 64 KB more, allocated at start.
- **How it is taken.**
  - It starts where key → send ends: in `sent()`, on the first write of
    a typed line or a macro, with the `performance.now()` that write
    already reads. Nothing is added before `ws.send`, and no clock read
    after it.
  - It ends in `received()`, which Session calls through a new hook,
    `onFrameStart`, at the top of its socket data handler, before the
    bus and the telnet parser see the bytes. With no command waiting
    that is one compare; with one, one `performance.now()` and a ring
    write. No allocation, no listener per line, no timer.
- **What starts it.** Only what key → send measures: the first write in
  the keydown of an Enter or a macro key. GMCP writes, telnet
  negotiation replies, keepalives and commands from timers or triggers
  do not. A line run without a keydown (a click) is not measured, as it
  is not in key → send either.
- **One command waits at a time.** Several commands sent before any data
  arrived give one measurement, from the first of them: the later ones
  do not move the start. So the `count` is at most key → send's, and
  lower when keys are pressed faster than the game answers.
- **What counts as the reply: any socket frame.** Text, a GMCP message
  or a telnet negotiation, whatever it holds. Replies are not matched to
  commands, on purpose (the client cannot know what answers what, and
  parsing first would put the client's own work in the figure).
  - Known and accepted noise: output that was on its way anyway (another
    player's say, a GMCP update, a keepalive's pong) can arrive first and
    count. That only makes single values too low, never too high. Read
    the median and the percentiles; in a busy room the low end means
    little.
  - A command that the game answers with nothing waits until the next
    frame of any kind, and gives a high value.
- **What forgets a waiting command.** No measurement is stored when:
  - the connection closes (App calls `dropReply()` on `disconnected`);
  - the page is hidden or shown while it waits (any `visibilitychange`):
    a hidden page's events may be held back, so the time would not be
    the network's. Simpler than received → shown's clamp, and the loss is
    one sample;
  - `#perf reset` runs.
- **The command.** A row `cmd -> first reply` directly under
  `key -> send` in `#perf report`; in `#perf worst` with the key kind as
  context; emptied by `#perf reset`. The label is as wide as the label
  column (18); the count column's padding keeps them apart.

      measure            count median    p95    p99    max
      key -> send          412    0.2    0.6    1.1    4.8 ms
      cmd -> first reply   388    164    291    340    912 ms

- **Not in the live overlay.** Its three lines stay as they are (ADR
  0135); the measure is one for the report.
- **In `?replay`** the replay socket's frames count like any other, and
  the figure describes the replay's pacing: harmless, as the rest.
