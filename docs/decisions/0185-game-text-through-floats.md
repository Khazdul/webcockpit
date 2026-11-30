# 0185 — The game text shows through see-through floats; no veils

- Status: Accepted (2026-11-30), main session, on the owner's report and wish; released 0.29.3, verified live by the owner
- Related: ADR 0091 ("Engine", item 57: holes under floats), ADR 0095
  (clear panes, round 1: "the game text does not show"), ADR 0135 (veils
  in Firefox; its veils and `FloatVeilWatch` are retired here), ADR 0159
  (balloons), `src/layout/float-holes.ts`.

## Context

The owner (2026-11-30, Firefox): floating panes no longer show the
weather, glass or clear; balloons no longer show behind them; and a thin
black strip runs round a float's frame against the weather. He would also
like the game text to show through floats, if that does not slow the
client.

All three symptoms are ADR 0135's veils. `FloatVeilWatch` switches a page
to veils once half its quick frames arrive late for 4 s while the game
text has a hole. It was tuned for software WebRender, but by the look of
the owner's screenshot it now switches his hardware Firefox too (why was
not measured: the client draws more than at stage 50, and a laptop on
battery is slower). A veil is an opaque box in `--term-bg` over the
game text, the weather's back layer and the balloons' layers, the size of
the float's whole element box, and the visible frame sits inset in that
box. Reproduced headless with `useFloatVeils()`: a black interior, glass
and clear, and a black margin outside the frame.

## Decision

- **No hole in the game text or the input line, ever.** A see-through
  float (glass with weather on, clear always) shows the game text under
  it, over the weather and the balloons, as the owner asked. A glass
  float keeps its tinted glass (55 %, 64 % flat), so the text under it
  reads dimmed; a clear one shows it as it is.
- **The veils and `FloatVeilWatch` are removed.** With no clip on the
  text there is nothing for them to replace.
- **Panes, docks and lower floats keep their holes** under glass floats
  with weather on, as before (they are not scrolling text, and their
  clips were never the cost). A clear float cuts nothing, weather on or
  off; weather off, a glass float stays opaque and cuts nothing.

## Why this is not slower

ADR 0135 measured the cost under floats as the path clip on the game
text: with it removed, software WebRender went from 9–14 fps to 60 fps,
and hardware WebRender was unaffected either way. This decision removes
that clip for every user, so it removes the one measured cost, and the
veils' DOM with it. The browser-bench `float` section is the check.

## Consequences

- Text under a float shows through it. If that hurts reading a pane's own
  content, a per-pane or global choice can bring back holes later (a
  setting, not the watch).
- ADR 0095 round 1's "a clear float hides the game text under it" no
  longer holds.
- The `#perf` monitor's `onShown` hook stays, unused by the app.
