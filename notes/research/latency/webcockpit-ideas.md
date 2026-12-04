# What the latency study suggests for WebCockpit itself

Found on the way (method review, round 1, 2026-12-04). None is decided or
built; each needs its own look. Evidence is in `review/r1-method.md` (e).

1. **Two pictures per reply.** With panes on, every reply gives two commits
   about 5 ms apart; with panes off, one. Probably a pane (the map worker's
   canvas?) landing a moment after the text. It doubles the compositing per
   line and keeps Firefox in its slow mode longer. Find the pane; see whether
   its update can land in the text's frame.
2. **Something animates for about a second on a "quiet" page** (weather and
   blink off): 769 and 1199 commits in one second under `layout.frame_rate`
   0. Find it with the Firefox Profiler: it is power at rest and it puts
   Firefox back on the tick.
3. **The weather's cost at rest:** 3.1–6.9 W against 2.5 W quiet (2.4 W for
   the bare machine), whole-content damage on every weather frame, and it is
   what keeps default Firefox off its fast path for unprompted text. Ideas:
   a lower-resolution canvas, drawing only where something moves, a "fast
   text" preset (weather and blink off in one switch, saying what it buys).
4. **Each paint gives Firefox two commits** (content area, then the whole
   window). Test a bare page with one page-sized canvas to see whether our
   canvases cause it.
5. **Flush in the message task, not the animation frame.** The output pane
   takes `requestFrame`; a clean trial is one line. Expected gain 1–2.5 ms
   with `layout.frame_rate` 0, nothing on the tick.
6. **The Enter path.** A commit 26–34 ms after the command goes out, two
   frames after the echo. A Profiler recording of Enter → reply would show
   what it is and whether the caret's frame can share the echo's.
7. **`#perf` could show the browser's side** (flush → composited, with
   `MozAfterPaint` or element timing), so players on Windows and macOS can
   report what this study cannot measure.
8. **The browsers send the command sooner than tt++.** With one key source,
   key → command on the wire was about 1–2 ms in Firefox and Chromium against
   about 6 ms in tt++ (its 10 ms tick). First seen in a 15-send trial; round 2
   measures it properly. Worth saying in the report if it holds.
