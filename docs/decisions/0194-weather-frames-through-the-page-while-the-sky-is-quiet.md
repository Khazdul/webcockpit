# 0194 — The weather's frames go through the page while the sky is quiet

- Status: Accepted (2026-12-06), stage 95. **The figures below await the
  method review r6** (`notes/research/latency/review/`); they are the
  stage's own reading.
- Amends: ADR 0091 (the weather's two canvases transferred to the worker,
  "no per-frame work on the main thread").
- Related: ADR 0190 (the map's frames through a 2D canvas: the same
  mechanism), ADR 0133 (the film's frame clock), ADR 0159/0168 (the
  balloons), `docs/stages/95-weather-without-the-delay.md` (trial log
  M21–M28), `src/weather/page-frames.ts`, `src/weather/worker/engine.ts`
  (`present`, `postFrame`, `swap`), `src/weather/index.ts`.

## Context

Since ADR 0091 the weather's back and front canvases were transferred to
the weather worker: the page held placeholders of the worker's
OffscreenCanvases. ADR 0190 found that such a placeholder makes default
Firefox composite once too early on every paint of the page (the
canvas's update over the image bridge), so the picture with the new game
text waits for the next, cold, screen refresh; it moved the map off its
placeholder and left the weather's two, unmeasured. Stage 94 (M19)
measured them: with the weather on (the default) default Firefox showed
a line of game text 21–24 ms after it reached the machine, against 12
with the weather off.

Stage 95 made the sky controllable in the bench (a seeded quiet sky that
settles at 3 frames a second, a busy one with a flock always up at
60, and a mixed one alternating 8 s busy and 12 s quiet) and measured
(the owner's laptop, Linux, 60 Hz, `balanced`, the machine at rest;
median / slowest tenth, ms; Firefox read by the commit that covers the
whole window where placeholders show, "rule W"):

- **The delay is a quiet sky's** (M21): default Firefox, unprompted text,
  quiet sky 23.3–24.0 / 32 with the placeholders, busy 15.1–18.8 (a busy
  sky keeps the compositor warm). Weather off 11.9–12.5.
- **The page path always** (the worker posts each frame as bitmaps,
  shown on page canvases, `wx-page`): quiet 16.7–19.1, but busy
  28.3–29.8 and +12 W. Where the watts go (M22, busy sky, Firefox):
  drawing 2 W, taking each frame out of the worker canvas
  (`transferToImageBitmap`) 8 W, posting it nothing, showing it on the
  page 9 W more; Chromium under 0.5 W for all three steps.
- **The switch** (M23, `wx-page:auto`): the page path while the loop
  runs at 12 frames a second or slower, the placeholders while it runs
  faster, back 1 s after the last fast frame. Quiet 23–24 → 17.6–18.3,
  busy level, mixed 21 → 18; +0.5–0.8 W. Every run switched as expected
  (quiet 2, busy 1, mixed 6); a screen capture of 26 switches found no
  blank or out-of-order frame.
- **What remained** (M24, M25): not the posts and not the weather's
  CSS; showing a page canvas at all costs 2.5–3 ms (the back canvas),
  and `bitmaprenderer` 3–5 ms more than a 2d canvas with `drawImage`.
  A hidden pair (`display: none`) costs nothing.
- **The switch with a 2d show** (M26): default Firefox quiet
  24.2–25.1 / 32 → **14.8–14.9 / 26–29**, busy 16.2–17.9 → 16.6–17.2,
  mixed 19.7–20.9 → **15.9–16.9**; watts +0.4–0.5 on a quiet or mixed
  sky, none on a busy one. Firefox with `layout.frame_rate` 0: quiet
  20.6–20.9 → **12.2–12.3 / 14**, mixed 17.1–17.7 → 12.4–12.8, level
  with the weather off (12.0–12.1). Chromium within 1 ms on every sky.
  After a typed command default Firefox gains nothing on a quiet sky
  (24.4–25.3 against 24.7–25.9 with the weather off: the command's own
  delay), 3 ms on a mixed one; `frame_rate` 0 19.2–20.1 → 13.9–14.0.
  The text's commit was checked with the canvases moved off the output
  pane (S3 = rule W within 1 ms).
- **On the `performance` profile** (M28): with `frame_rate` 0 the
  weather costs nothing (6.1–6.3 / 7 in both scenes, level with the
  weather off and with tt++ through MMapper).
- **The balloons** (M27): while two or three fly, the text is late with
  or without this change (default Firefox 30 → 28, Chromium within the
  runs' spread): their cost is their own. Their flight is as smooth
  (60 fps headed, no frame lost, Firefox and Chromium).

## Decision

1. **Two pairs of canvases in the cockpit.** The placeholders
   (`wc-weather-ph wc-weather-ph-back|front`) are transferred to the
   worker as before; the page's own pair (`wc-weather-layer
   wc-weather-back|front`, the classes the rest of the client knows) has
   2d contexts. One pair is shown, the other has `hidden`
   (`display: none`). DOM order: the placeholder's back, the page's back
   (the balloons' sky layer goes right after it, over both), …, the
   page's front, the placeholder's front; the fronts share z-index 90
   (the phone's 5).
2. **The worker starts on a pair of its own** (`new OffscreenCanvas`,
   `init.page`), sized with the layout like the placeholders. After each
   drawn frame (`present`):
   - on its own pair it posts `{ t: 'frame', back, front, clearFront,
     show }` with the bitmaps transferred: the back always (drawn whole
     every frame), the front only when drawn, else one clear when the
     page shows a front;
   - on the placeholders it posts nothing, except `placeholders` once
     after the first frame drawn there.
   Then it picks the pair for the next frame: the placeholders when the
   loop's rate is above `PAGE_MAX_FPS` (12, `FPS_SLOW`), its own pair
   again `PAGE_HOLD_MS` (1000) after the last such frame. The first
   frame after a swap is drawn whole on the new pair (the front cleared,
   the caches redrawn); the first page frame after the placeholders has
   `show` and a front clear. Every frame of the page path is posted: no
   still frames are skipped (that was not what was measured).
3. **The page draws in the message handler** (`PageFrames`): the canvas
   takes the bitmap's size when it differs, else `clearRect`; then
   `drawImage`; `show` swaps the pairs' visibility in the same task;
   `placeholders` swaps them the other way. The bitmaps are closed
   whatever happens: a draw that throws (warned once), a frame after
   `destroy`. The frames do not reach any other handler.
4. **No flag, no browser detection** (as ADR 0190 §4): Chromium neither
   gains nor loses. The page path is off only where the page's canvases
   have no 2d context (the placeholders are then shown, as before).
5. **Resize** as ADR 0190 §5: the worker resizes all four canvases; a
   page canvas takes the new size with the first frame of that size.
6. **Context loss.** A page canvas that gets its 2d context back
   (`contextrestored`) asks for a whole frame (`redraw`): the engine
   draws one at once and posts it with `show`. A worker canvas (either
   pair) whose context is restored gets its transform back and the next
   frame drawn at once.
7. **Stats.** `FrameStats.path` carries the pair drawn on, the switches
   and the frames posted; the page adds the frames shown and the pair it
   shows. `tests/e2e/weather-frames.spec.ts` reads it.

## Consequences

- Default Firefox shows game text about 10 ms sooner on a quiet sky and
  about 4 ms sooner on a mixed one with the weather on; with
  `frame_rate` 0 the weather no longer costs the text anything on a
  quiet or mixed sky. Default Firefox is still about 3 ms behind the
  weather off on a quiet sky (14.8 against 12.0) and its slowest tenth
  is 26–29 against 15–16: a page frame's `drawImage` of the whole window
  takes about 3 ms of Firefox's main thread (Chromium 0.1), so a reply
  that lands on one waits for it; and the shown back canvas is part of
  the text's paint (M25). Not tried: the back canvas on a layer of its
  own, a smaller picture.
- The main thread now does per-frame work for the weather on a quiet
  sky: about 6 frames a second, 3 ms each in Firefox (1.8 % of the main
  thread); none on a busy sky. Jank on the main thread delays a quiet
  sky's picture (before, the worker's frames were shown whatever the
  main thread did).
- +0.4–0.5 W on a quiet or mixed sky; nothing on a busy one.
- The page's back canvas can be read (`getImageData`) while the page
  path is shown; the placeholders still cannot.
- The film's frame clock (ADR 0133) waits for the workers' canvases to
  be committed; on the page path the weather's picture also needs the
  page to have handled the `frame` message. The film was not
  re-recorded for this change (as for ADR 0190).
- Four canvases in the cockpit instead of two; anything that looked for
  `canvas.wc-weather-back` now finds the page's pair, which is hidden
  while the sky is busy. The research tools that read it
  (`bench/weather-smooth.ts`) see the page path only.

## Alternatives rejected

Default Firefox, unprompted text, unless said otherwise (stage 95):

- **The page path always** (`wx-page`, the stage 94 trial): busy sky
  28.3–29.8 against 15.1–18.8 with the placeholders, +12 W.
- **`bitmaprenderer`** (`transferFromImageBitmap`, no copy): 3–5 ms
  slower than the 2d canvas on a quiet sky (M24), as for the map (ADR
  0190); its own cost on the main thread is 0.03 ms a frame.
- **Only the changed layer or rectangles** (`wx-page:layer`, `:dirty`):
  the sun's pulse every 20 s sweeps most of the window with a changing
  alpha, so most frames' changed region is most of the window; a quiet
  sky posted almost every frame anyway.
- **A smaller picture scaled up by CSS** (`wx-scale`), **a lower top
  rate** (`wx-maxfps`): visible changes, and the switch already leaves
  a busy sky level with today at no cost; not measured further.
- **`desynchronized` contexts on the placeholders** (`wx-desync`): not
  supported by Firefox's worker 2d context (it has no
  `getContextAttributes`; probably a no-op).
- **Stopping the page path at a step** (`wx-split`, M22): a measuring
  tool, not a candidate (nothing reaches the screen).
- **Skipping still frames** (`wx-page:still`, `:freeze`): `freeze` made
  the quiet slow tenth better (19.5 against 26) but leaves a stale sky
  on the page; not in the measured candidate, not built.
