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

## Stage 93 (2026-12-04): what became of these

Log and numbers: `docs/stages/93-latency-improvements.md`; review:
`review/r3-method.md`.

- **Idea 9: found.** The map pane's canvas, a placeholder of the worker's
  OffscreenCanvas, costs default Firefox about 20 ms per unprompted reply
  on a still page just by being painted (26.3 against 6.6 with the pane
  off; hidden with CSS 6.6). The map's frames through a 2D canvas on the
  page: 6.8 (text only), 7.4 (the map moves), with the caret's blink on
  7.1 / 17. Being built (ADR 0190). The price: the map's own picture
  leaves later (4 → 42 ms in default Firefox). Nothing gained after a
  command (20–23 ms either way) or with the weather on (14–17).
- **Idea 5: closed.** The flush in the message task, verified active, moves
  no picture in any browser.
- **Idea 12: answered.** Text was later on the still page because the
  still page paid the map canvas's cold start on every reply; a page that
  is already drawing does not. A compositor-only animation kept alive is
  no cure (27–28 ms). With the canvas fixed the still page is the fast
  one: 7 against 14–17 with the weather on.
- **Idea 6 (the Enter path): explained, not improved.** The key's own
  picture puts Firefox's compositor on vsync for about 200 ms; the reply
  45 ms later takes the vsync after its paint: 20–23 ms (kitty 5.8). The
  map plays no part. Only `layout.frame_rate` 0 removes it (6.3–7.1).
- **Idea 1** (two pictures per reply): they are the map's and the text's;
  with ADR 0190 the text's comes first.
- **Idea 3** (a "fast text" preset) now has its number: in default Firefox
  the weather costs unprompted text about 7–10 ms (14–17 against 7), the
  caret's blink the slow tenth (17 against 8). For the owner to decide.
- **New leads, not tried:**
  13. With the map pane off, the other three side panes cost default
      Firefox 3 ms (6.6 against 3.6 with all off); with `frame_rate` 0
      the character pane alone 1.6 of 3. Where it goes is not known (the
      card's noise texture is not it: no difference).
  14. The weather's two page-sized canvases are placeholders of a
      worker's canvas too. While they animate it does not matter; a
      weather that draws nothing for a while (clear sky?) would bring the
      cold start back. Check whether a still weather keeps its canvases.
  15. Every text paint damages the whole window in Firefox, with all
      panes off too (Chromium damages the output pane only). Cause not
      found.
  16. The skipped composite looks like a Firefox bug worth reporting
      upstream (a symbolicated profile is needed first).

## Stage 93, 2026-12-05: at rest, and what the night added

The figures in the section above are from a busy machine (differences
hold, levels are about 5 ms too low for the browsers). At rest, reviewed
(`review/r4-method.md`): default Firefox on a still page 31.7 → 12.2 ms
with ADR 0190, slow tenth 22–27 → 14–15 with ADR 0191; tt++ in kitty
7.3, so the text is about 5 ms behind it, not level. Idea 3's numbers at
rest: the weather costs default Firefox 1–3 ms typical for text, 4 with
the map moving, and the slow tenth (26–27 against 15); with
`frame_rate` 0 it costs nothing (text comes sooner).

- **New leads:**
  17. **The machine asleep is the largest cost left.** On the laptop's
      `performance` profile default Firefox hands unprompted text over at
      5.8 ms (12 on `balanced`), level with tt++ in kitty; `frame_rate` 0
      after a command 6.0 (14); Chromium 8.6 (14.5). A busy machine and a
      weather that draws show the same sign. Try: can the page keep the
      machine awake while a session is live without the profile (a worker
      that spins or wakes often, an audio context, a WebSocket ping
      rhythm), what does it cost in watts, and is the gain the same? What
      is the gain on a desktop computer? Where do the 6 ms go (the DOM
      mark itself comes 2–2.5 ms sooner)?
  18. Chromium paints its own text caret 1.7 times a second on a page at
      rest. Not shown to cost anything; a `caret-color: transparent`
      with our own caret is already the design, so find what blinks.
  19. The weather's "clear day" has spells of 60 pictures a second
      (probably the birds, `src/weather/worker/daylife.ts`); a quiet sky
      draws 3–10. A cap would make the weather's cost predictable.
  20. The group pane's bars animate 0.4 s after every change (the owner's
      decision: visible if removed). Not measured.
  21. The map's own picture is later since ADR 0190 (at rest: Firefox
      7.7 → 48 ms, `frame_rate` 0 8 → 24, Chromium 8.5 → 25). Half of
      Firefox's 48 is the same cold compositor; lead 17 may shorten it.

## Stage 94 (2026-12-05): what became of leads 13–21, and what is new

Log and numbers: `docs/stages/94-text-as-fast-as-a-terminal.md` (M11–M18);
review: `review/r5-method.md` (M11–M18; M19–M20 came after it). Profile `balanced` unless said; median ms.

- **Lead 17 (the machine asleep): answered.**
  - It is the processor's frequency, not its deep idle states: holding
    the cores in C1 gives 1 ms of the 6; the `performance` profile gives
    the rest (M11). The profile costs 1–2.5 W and moves the terminals
    too (tt++ through MMapper 7.7–8.2 → 6.3–7.2).
  - The page can do the same only with real busy time: a worker busy
    about 46 % of one core or more gives all of it (Firefox 11.8 → 6.3,
    Chromium 14.7 → 9.2), 40 % gives nothing. Timers, an audio context,
    a worklet, pings: nothing (M12, M13). Cost about +10 W while on.
  - The machine falls back within milliseconds, so the busy time must
    cover the reply. From a key until 0.3 s after it is enough for the
    reply to a command (about 3 J per command): `frame_rate` 0
    13 → 7, Chromium 22 → 12, default Firefox 24 → 14 (M13, M17).
  - It works the same on a page that is not cross-origin isolated,
    as the deployed site (M20b; the worker sleeps on a shared wasm
    memory).
  - Not tried (needs root): the uncore's minimum frequency; whether a
    desktop computer shows any of this.
- **Idea 6 (the Enter path): half answered.** Painting the echo with the
  reply instead of at the key (so the key gives no picture of its own)
  takes a macro key in default Firefox from 23 to 12.8, and with the
  burst to 6.9 (tt++ through MMapper 7.3–9.1). A typed command keeps
  the line's own pictures and stays at 14 (M14, M17). Visible: the echo
  arrives with the reply. The owner's decision.
- **Leads 14 and 19 (the weather): the largest cost on the default
  page, cure not ready.** The first reading (a capped sky is the best
  state) was wrong: the review and M19 showed that with the weather's
  placeholder canvases on the page Firefox's early commit does not hold
  the text. The text comes in the whole-window commit: 21–24 ms with
  the weather on against 12 off in default Firefox, 20 against 12 with
  `frame_rate` 0, and later still the less the sky draws (33 at a
  picture every 5 s). It is ADR 0190's mechanism again. Stage 93's
  weather rows were 5–10 ms too low (report corrected). The frames
  through the page (M20a, not reviewed): 14.6–16 on a quiet sky at the
  same power, but on a busy sky +10 W and no gain. A cap alone cures
  nothing.
- **Lead 18 (Chromium's caret): found and built.** Blink blinks the
  transparent native caret; `caret-animation: manual` stops it (1.66 →
  0 commits a second at rest). No latency effect. ADR 0193.
- **Chromium (M18, the trace):** it starts a frame at once when idle;
  a reply waits for the tick only after a BeginFrame already used. Own
  compositor layers for the Character card and the input slot: 1 ms and
  2–4 in the slow tenth, but pixels change (not built). Tail chunk
  without containment, no second caret frame after Enter: nothing.
- **Leads 13, 15, 16, 20, 21: not touched** in this stage.
- **New leads:**
  22. A "performance mode" in Settings (the owner's decision): the
      burst around a command, optionally the continuous half-busy
      worker; and a line in the help that the laptop's own
      `performance` profile does more for less.
  23. The typed command in default Firefox (14 / 21 with everything
      on): the caret's and the refilled line's pictures before the
      reply. Not yet tried: holding the line's refill until the reply.
  24. **The weather without placeholder canvases** (the largest gain in
      sight for the default page: about 8 ms in default Firefox). Needs
      a sky the bench controls (seeded quiet and busy spells) and a
      path that stays cheap when the sky is busy: only the layer that
      changed, a smaller picture scaled up, or drawing the sky on the
      page's own thread.
  25. A screen capture with times in the bench, so "which commit holds
      the text" is read from pixels.

**The owner's decisions, 2026-12-06:** lead 22 is closed without a
build: the laptop's `performance` profile is the answer to the slow
clock (a line in the report and About), no keep-awake of any kind, no
echo held back until the reply (a sent command echoes at once), no own
layers in Chromium. Lead 24 (the weather) is stage 95
(`docs/stages/95-weather-without-the-delay.md`), with the balloons in
scope. Lead 23 (the typed command in default Firefox) stays open; first
measure it on `performance` with and without `layout.frame_rate` 0.

## Where this stands (2026-12-08, review r22 F12)

This file ends at stage 94–95; its opening line ("None is decided or
built") is as of 2026-12-04, and the entries above record what became of
each lead. Later leads and their outcomes are in the stage files
`docs/stages/95-weather-without-the-delay.md` to
`100-the-last-latency-pass.md`, the decisions in ADRs 0189–0199
(0185–0188 are not latency work), the reviews in `review/` (r22 covers
the whole work) and the overview in `README.md` ("Where this stands").
