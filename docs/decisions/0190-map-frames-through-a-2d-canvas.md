# 0190 — The map's frames go through a 2D canvas in the page

- Status: Accepted (2026-12-04), stage 93. The weather, out of scope here
  (Consequences, last bullet), took the same path in ADR 0194 (stage 95).
- Amends: ADR 0020 ("the main thread only transfers the canvas"; the
  `init` message's transferred OffscreenCanvas).
- Related: ADR 0085 (the map's alpha), ADR 0189 (the latency report),
  `docs/stages/93-latency-improvements.md` (trial log M1–M6, dead ends),
  `notes/research/latency/review/r3-method.md` (the method review),
  `src/map/client.ts`, `src/map/worker/core.ts`, `src/map/protocol.ts`.

## Context

Since ADR 0020 the map pane's `<canvas>` was handed to the map worker
(`transferControlToOffscreen`): the worker drew on it with WebGL2 and the
browser showed its frames without the page's main thread. What stayed in
the page was a placeholder of the worker's canvas.

Stage 93 measured what that placeholder costs the game text (reply → the
frame with the new text handed over; medians, ms; the owner's laptop,
Linux, 60 Hz; the stage file has the runs and the method):

- Default Firefox, a still page, an unprompted reply: **26** with the
  placeholder in the page, **7** with the map shown through a 2D canvas,
  which is level with tt++ in kitty. It is enough that the canvas is
  painted with the page; the map need not change. A Firefox profile
  suggests why: every paint of the page sends an update for the canvas
  over the image bridge, which makes the compositor run its one immediate
  composite too early, and the real one waits for a cold vsync.
- Firefox with `layout.frame_rate` 0, and Chromium when the reply moves
  the map: the text 1–2 ms sooner.

The price is the map's own picture. It now takes a paint of the page:

| The map's picture after a reply, ms | placeholder | 2D canvas |
|---|---|---|
| Firefox | 4 | 42 |
| Firefox, `layout.frame_rate` 0 | 5 | 15 |
| Chromium | 5 | 20 |

The owner's direction (2026-12-04): "text is always more important than
the map."

## Decision

1. **The worker keeps a canvas of its own.** `init` carries no canvas;
   the worker makes `new OffscreenCanvas(w, h)` in device px and draws on
   it with WebGL2 exactly as before (same context attributes, same sizes,
   same rAF scheduling, on demand only).
2. **Each drawn frame is posted.** After a render the worker takes the
   frame with `transferToImageBitmap()` and posts
   `{ t: 'frame', bitmap }` with the bitmap transferred, before the
   `drawn` / `tilesDrawn` / `tokensDrawn` the same frame causes. Nothing
   is drawn or posted while the pane is hidden or the WebGL context is
   lost.
3. **The page draws it at once.** The pane's
   `<canvas class="wc-map-canvas">` has a 2D context. `MapClient` draws
   the frame in the message handler itself (no rAF of its own): the canvas
   takes the frame's size when it differs, else `clearRect` (the map may
   be transparent, ADR 0085), then `drawImage`, then `bitmap.close()`.
   The frame is closed whatever happens: a draw that throws, a frame that
   arrives after `dispose`. The frames do not reach the pane's message
   handler.
4. **One path for every browser.** No flag and no detection of the
   browser: the gain is Firefox's, the others lose a little of the map's
   picture and nothing else, and two paths would have to be tested twice.
5. **Resize.** The page sends `resize`; the worker resizes its canvas and
   draws; the page's canvas takes the new size only when a frame of that
   size arrives, in the same task as the draw. Until then the old picture
   is stretched by CSS, as the placeholder was. There is no blank frame.
6. **Support.** The pane asks the page for `Worker`, `OffscreenCanvas`
   with `transferToImageBitmap`, and `CanvasRenderingContext2D`; the
   worker reports a missing `OffscreenCanvas` or WebGL2 of its own at
   `init`. Either way the pane shows the same notice as before.
   `MAP_PROTOCOL_VERSION` is 2.
7. **Context loss.** A lost WebGL context is the worker's, handled as
   before (`error` / `restored`, the renderer rebuilt). When the page's
   2D canvas gets its context back (`contextrestored`), the client sends
   the last size again, which makes the worker draw a frame.

## Consequences

- The map's picture reaches the screen later (the table above), most in
  default Firefox. A drag or a zoom of the map lags the pointer by as
  much.
- One more copy per map frame: the bitmap is drawn into the page's canvas
  on the main thread (one `drawImage` of the pane's size), where the
  placeholder cost the main thread nothing.
- Jank on the main thread now delays the map's picture; before, the
  worker's frames were shown whatever the main thread did. The map's
  work itself (parsing, meshes, WebGL) is still all in the worker.
- The page canvas can be read (`getImageData`, `drawImage` from it),
  which a placeholder could not: `tests/e2e/map-frames.spec.ts` reads it.
- The film's frame clock (ADR 0133, `video/record/lib/frame-clock.ts`)
  waits for the workers' canvases to be committed before a frame is
  taken. The map's picture now also needs the page to have handled the
  `frame` message; the film was not re-recorded for this change.
- The weather keeps its two transferred canvases (ADR 0091): out of
  scope here, and not measured as a cost to the text in the way the map
  was.

## Alternatives rejected

Medians in default Firefox, a still page, an unprompted reply, unless
said otherwise (stage 93, M3–M6; "Dead ends" in the stage file):

- **A `bitmaprenderer` canvas** (`transferFromImageBitmap`, no copy):
  8.7 against 6.8 for the 2D canvas; about 2 ms slower per paint in
  Firefox.
- **WebGL on the page's main thread** (no worker canvas at all): as fast
  for the text, 6.8, but it moves the map's drawing to the main thread,
  which ADR 0020 keeps free.
- **`will-change` / `contain` on the placeholder canvas:** no effect,
  26.3.
- **Flushing the output in the message task** (instead of the frame):
  no effect.
- **The worker drawing from a timer instead of its rAF**, to get the
  map's picture out sooner: no effect on it, 42.8 against 42.7. The wait
  is the page's second paint, not the worker.
- **The new path for Firefox only:** two paths to keep and test for a
  difference of the map's picture that the owner ranks below the text.

## Addendum, 2026-12-05: the figures above are from a busy machine

The series this ADR quotes ran while another program used more than one
core. The differences hold; the levels do not. On a machine at rest
(series M7, `docs/stages/93-latency-improvements.md`), default Firefox on
a still page hands an unprompted reply over at 31.7 ms before the change
and 12.2 after it; tt++ in kitty at 7.3. So the change gains about 19.5 ms
and the text is **not** level with tt++ in kitty: it is about 5 ms behind.
The map's own picture times (4 and 42 ms) have not been measured at rest.
