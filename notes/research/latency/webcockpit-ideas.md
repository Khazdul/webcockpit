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
   **Round 2: it holds.** 200 sends × 2 runs each: tt++ 5.1–5.7 ms,
   Firefox 1.1–1.5, Chromium 1.0. (It does not put the browser ahead over
   the whole trip: see idea 9.)
9. **With the panes on, default Firefox hands over the text about 29 ms
   after the page has it. The largest gain in sight, cause not found.**
   Round 3: DOM mark → the commit with the text is 29.3 ms in default
   Firefox on a quiet page (9.6 with `layout.frame_rate` 0, 11.4 in
   Chromium), one commit per reply. Round 1 with all panes off had 4.7 ms.
   If the panes-off figure holds on today's build, default Firefox could
   show text in about 8 / 10 ms, level with kitty, with no browser setting.
   Not the cause: the map (0.4–1.5 ms), and, in one trial, the output
   flush being in the animation frame (flush in the message task changed
   nothing; whether the trial switch took effect was not checked in the
   page). Candidates: a pane's update in the message task starts a frame
   that paints before the text is flushed or scrolled into view, and the
   text goes in the frame after (check the scroll-to-bottom: is it in a
   later frame than the append?); the character pane's vitals write forcing
   a second frame. Steps: panes-off run on today's build; one pane at a
   time; Firefox Profiler on one reply.
10. **Animations are most of the power.** Round 2, package watts, text at
    2 lines/s: Firefox 6.2–6.3, with weather and blink off 3.8 (kitty 2.9).
    At rest 4.2–5.4 against 2.7 (kitty 2.4). That is 2–3 W for weather and
    caret; `layout.frame_rate` 0 adds 0.5–0.7 W on top with weather on (one
    pair of pairs) and nothing measurable with it off.
11. **The first line after silence is where the browser wins.** After 20 s
    of quiet, tt++ in kitty took 7–114 ms (median 77) to show a line;
    Firefox 6–31 and Chromium 4–29 by the first commit (to be redone by
    the text's commit), Mudlet 7–14. Cause in kitty/tt++ unknown. Worth a
    regression check in WebCockpit: the first line after a long quiet
    spell must not be slower than the stream.
12. **Weather and blink off made unprompted text later in default
    Firefox.** Three still-page runs 31.3, 31.8, 32.0 ms against at most
    21.5–26.4 with the weather on (5–18 ms). A page that is already
    drawing gets the text out sooner. So a "fast text" preset must not
    simply switch the animations off; and whatever idea 9 finds should
    make the still page as fast as the moving one. A cheap probe: keep one
    tiny compositor-only animation alive and measure again.
