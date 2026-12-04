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
   Firefox 1.1–1.5, Chromium 1.0. Over the whole trip (key → picture, minus
   the server's wait) Firefox with `layout.frame_rate` 0 was 3–4 ms ahead of
   tt++ in kitty.
9. **A still page draws at once; a moving page waits for the screen.**
   (Round 2, to be confirmed by the method review.) Default Firefox with
   weather and blink off showed unprompted text in 7.6 / 10.0 ms (median /
   p90), the same as kitty and as `layout.frame_rate` 0. With weather on it
   was 11–13.5 / 28. So for text nobody asked for, the animations cost about
   5 ms typical and 18 ms in the slow tenth, in the default browser. After a
   command the quiet page was still slow (16.3): the echo of the command has
   just been painted, so the refresh driver is on the tick. Ideas: (a) the
   "fast text" preset of idea 3 now has a latency reason, not only a power
   one; (b) do not paint the echo in its own frame when a reply is expected
   (or paint it without starting the tick, if that is possible); (c) check
   whether a blinking caret alone (no weather) puts the page on the tick, and
   if so blink with a CSS `steps()` animation on the compositor, or not at
   all in the default.
10. **Animations are most of the power.** Round 2, package watts, text at
    2 lines/s: Firefox 6.2–6.3, with weather and blink off 3.8 (kitty 2.9).
    At rest 4.2–5.4 against 2.7 (kitty 2.4). That is 2–3 W for weather and
    caret; `layout.frame_rate` 0 adds 0.5–0.7 W on top with weather on and
    nothing measurable with it off.
11. **The first line after silence is where the browser wins.** After 20 s
    of quiet, tt++ in kitty took 7–114 ms (median 80) to show a line;
    Firefox 6–31, Firefox with the setting 7–10, Chromium 4–29, Mudlet 7–14.
    Cause in kitty/tt++ unknown. Worth keeping an eye on in WebCockpit: a
    regression test that the first line after a long quiet spell is not
    slower than the stream.
