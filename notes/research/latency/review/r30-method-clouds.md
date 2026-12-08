# r30: method review, stage 101 goal 1 (the cloud flicker, rounds 1–3)

**Verdict: not adequate yet, but the conclusion holds for now. Nothing should be merged, and "ask the owner" should not be the only next step.** The three rounds checked the drawing pipeline well, but on a Firefox page path that the measuring tool itself had changed (F1). The real game session's sky states were never on screen (F3), and the premise that Chromium was fine was never checked under the same conditions (F4). A cheap round 4 comes before asking the owner.

**F1 (high) – the measuring tool changes the Gecko-only path it measures.** `cloud-glass-101.mjs:36-53` wraps `CanvasRenderingContext2D.prototype.drawImage`. After every bitmap drawn onto `.wc-weather-back` it calls `getImageData` over half the canvas (`lum()`). `__tapStart()` (line 200) switches this on before every glass recording. So every Firefox page-path picture on the glass, in rounds 1–3, came from a page canvas read back 15 times a second. In Gecko a frequently read 2d canvas is flushed and can be moved off the accelerated or remote backend. That is the one part of Firefox's path that differs from Chromium's, and the owner's session never reads it back. The un-tapped game bench ran at 24.7 frames a second, so it was most likely on the placeholders, not the page path. No measurement exists of Firefox's page path left alone. The glass needs no tap: run it with `__tapPage` off (worker `meta` mode only).

**F2 (high) – the canvas backend was never recorded.** No run records `about:support` (Canvas2D acceleration, the WebRender compositor) or `gfx.canvas.accelerated` / `gfx.canvas.remote`. The session plan's cross-fade probe ("same 8-bit values in Gecko and Blink") was headless, which in Gecko means the software backend only. The deck's cross-fade, `sky.ts:1468`, is the Gecko-sensitive operation:
```
C.globalCompositeOperation = 'copy'; C.globalAlpha = 1 - k; C.drawImage(this.dP, 0, 0);
C.globalCompositeOperation = 'lighter'; C.globalAlpha = k; C.drawImage(this.dN, 0, 0);
```
- If a backend treats `copy` with alpha as a blend over what `dC` already holds, the result depends on the frame before. Over the 1.2 s key frame (`DECK_KEY_S`, 0.7 s in a transition) the deck would grow brighter as k rises and drop back at every swap.
- That would be a periodic brightness blink of exactly the clouds, Gecko-only, and only on the GPU or remote backend.
- I can't confirm from source that Firefox's GPU backend does this; it is a hypothesis. It is the strongest Gecko-only one in the code, and nothing measured so far would have seen it (headless probe; glass runs that may have changed the backend, F1).

**F3 (medium-high) – sky states of a real game session were never on screen.** The tools set the sky with `__weather.jump` / `set`. Not covered:
- **A sunrise or sunset turn.** If MUME's game day runs about 24 real minutes, as I recall, a session of 20 minutes or more very likely meets one.
  - During a turn, `sky.ts:1228` switches the sky cache to quarter resolution (`SKY_TURN_SCALE` 0.25) and rebuilds it every frame on the CPU. Rays and the ray shimmer are drawn over the clouds (owner item 89 already called a shimmer "flicker").
  - The rate goes to 30 frames a second, so Firefox moves to the placeholders and back 1 s after the turn.
  - If the director's `riseS` / `setS` jitter around the edge of the turn's window, `mKind` toggles. Each toggle rebuilds the cache at a new resolution and turns the rays on or off.
- **The almanac's and GMCP's message cadence.** `moonU` / `sunU` updates, `Event.Moon`, and room moves that change `outdoors` or a room without weather. Each can lift the mix floor to 30 and toggle the path in Firefox, at the game's own rhythm rather than the forced 3 s.
- **Moon phases and night clouds lit by the moon.** Only "night" in general was run.

Ranked by how likely each is to give a visible Firefox-only blink:
1. Canvas backend and the tap (F1, F2).
2. A sun turn with clouds, then path switches at the game's cadence.
3. The rest: light theme, a theme change, which rebuilds the sky through `init` with `first` set (`engine.ts:397`); resize or zoom, which re-keys the deck at once; panes over the sky; balloons' sky layer.

Below these and unlikely: 120 % zoom resampling, the 7 % darker picture (constant), and the 3/4/5-refresh cadence (it changes timing, not brightness).

**F4 (medium) – "Chromium looks OK" was not checked under the same conditions.** The owner played in Firefox. Chromium was probably a short look in another state. Some designed changes would read as "brightness blinks" if seen only once, in Firefox: a sun glimpse through the clouds, a turn's ray shimmer, the stars' group twinkle, the deck's mid-fade double exposure at moving cloud edges.

The difference in look between the engines is real, but it is a matter of visibility, not a bug:
- In Firefox (`data-weather-flat`, `weather.css:70`) the borderless game pane shows the sky sharp at 64 % with no blur.
- In Chromium the same sky sits under a 2.5 px blur, which hides fine per-pixel change.
- The glass already shows this: Firefox's change per picture is 3–5 times Chromium's (p95 0.03–0.05 against 0.01).

Round 4 should note which of these designed changes happen in each capture.

**F5 (low-medium) – the worker tap's luma ignores alpha.** `weather.worker.ts` (trial) computes Rec. 601 luma from `getImageData` RGB, which is not premultiplied, and averages alpha separately. A deck whose alpha blinks would show only in A. Its comment ("premultiplied-over-black") is wrong. The glass numbers are not affected; the headless rows 1–2 are weaker evidence than the table suggests.

**F6 (low) – the box placement.** The default glass box `1000,250,400,120` and the 430×165 box at `1000,100` lie on the right. With the owner's four panes docked right (dock glass, 64 % in Firefox), the box may sit partly over the dock rather than open sky. Round 4 should give the box's position against the dock rectangles, and add one box over open sky above the game text.

**F7 (source review, question 2) – nothing alternates between two pictures, and no resolution changes on some frames only.**
- Canvases are in CSS pixels (`index.ts:122` `CANVAS_RATIO = 1`), so 2.4 dpr is the compositor's resampling on both paths. Back and page bitmaps cannot differ by a pixel between frames: `page-frames.ts:95-97` resizes or clears, then draws, in one task.
- `clearFront` and `frontDirty` are correct for the back layer, where the clouds are.
- The cache-or-direct choice (`engine.ts:734`) flips only when the loop rate changes. A 1:1 cache copy makes that harmless.
- Stars drawn one by one on the CPU: static positions, the same twinkle as Chromium's layer copies.
- `skyHalf` changes only at a turn's start and end (but see F3 on `mKind` jitter).
- The `skyCache` redraw rule (`diff > 0.8`, colours truncated with `| 0`) gives the measured one-level steps, in both engines.
- The only Gecko-only operation whose result could depend on the frame before is F2's `copy` with alpha.

**F8 (question 3) – what to do now.** By stage 97's rules, building no fix was right: nothing has been reproduced. But a cheap round 4, after M61 and under the lock, should come before asking for a video:
- (a) Glass with the page tap off (F1), Firefox default and `frame_rate` 0, the owner's profile copy.
- (b) `about:support` graphics recorded, plus arms with `gfx.canvas.accelerated` forced true and false.
- (c) The cross-fade probe headed, on a worker `OffscreenCanvas`, accelerated on and off, k from 0 to 1 across a swap, with alpha recorded.
- (d) A sun turn with `~` clouds (a jump to about 30 s before `riseS` / `setS`), day into night.
- (e) A game-like almanac and GMCP cadence (`moonU` / `sunU` every game minute, a room move every few seconds) so Firefox switches paths at the game's own rhythm.

A safe change to prepare on a branch, not to merge:
- Replace `copy` at 1 − k with `clearRect` followed by `source-over` at 1 − k (`sky.ts:1468-1470`).
- By the canvas spec it gives the same pixels, at the cost of one `clearRect` on a 360×73 canvas.
- A unit test proving equal bytes is cheap.
- Build and measure it only if (b) or (c) shows any Gecko difference. If (c) shows none, it removes no plausible cause and stays unbuilt.
- The flash path's `copy` (`sky.ts:1491`) runs at alpha 1 and needs no change.

Only if round 4 also comes back clean should the stage file ask the owner for his exact steps or a phone video. The questions: time of day in the game, whether a sunrise or sunset was on, which part of the screen, and whether Chromium was looked at in the same state.
