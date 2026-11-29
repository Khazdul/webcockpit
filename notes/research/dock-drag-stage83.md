# Dock resize: what was slow, stage 83 part H

2026-11-29. The owner's report on stage 82: "Resizing a dock lags. It
trails the pointer noticeably when you drag the dock, and it stutters
considerably, above all with several docks holding several panes."

Short version: **in Firefox a dock's resize ran at 2–5 frames a second**,
because the surface textures of Iron and Braid (and Braid's strands) were
CSS masks made of an SVG filter. They are background images now, and the
resize runs at the display's rate. In Chromium nothing was measurably
slow before or after. MUME was told a window size at every step of the
drag; it gets one now, after the release.

## The bench

`bench/dock-drag-bench.ts` (beside `bench/dock-bench.ts`; its header has
the options). Per page: 1728 × 1000 CSS px at ratio 2, a fake session
with a GMCP login, the map demo walk (the real map loads, 5.8 MB) and
3000 rows of a real log in the game text, weather pinned to rain by day,
Iron on glass unless said. Two layouts: `default` (the right dock: map,
Spells, Group, Comm) and `four` (left: Character, Timers; right: Map,
Group; top: UI; bottom: Comm, Statistics: 7 panes). Three drags: the
`right` dock's edge 280 px toward the game and back, the `bottom`
dock's edge 140 px and back, and `split`, a pane boundary inside the
right dock.

`--input synthetic` (used for every number here) makes the pointer
events in the page on a 1 ms timer, 4 px per 8 ms of the clock (500
px/s: a new cell about every frame), so a late frame does not slow the
pointer down, as a hand would not. Playwright's own mouse waits about a
frame per move.

What is recorded per drag: the rAF intervals; a frame's work (its first
rAF callback → after it was rendered, by a MessageChannel message);
**lag**: a pointer move's event time → after the first frame that began
once its handler had run was rendered; `relayoutNow`'s own time; the
main thread's holds (gaps of a 1 ms heartbeat); the sizes the session
was told. `--profile 1` adds a Chromium CPU profile (with the callers of
native calls) and the trace's style, layout and paint totals. `--css`
and `--css-file` add rules to the page: every cause below was found by
taking one thing away and measuring again.

Headed numbers: `cat /sys/class/power_supply/BAT*/status` read `Full`
(mains) before and after every run, `LockedHint=no`. The bench prints a
**floor** per browser window (the rAF pace with nothing painted, and
with one small box moving): 16.7 ms and no late frame in both browsers
for the runs below. Twice during the work the headed Firefox window
held 33.3 ms for anything painted at all (the floor showed it; probably
the window was covered): those runs are not used.

## Numbers

Headed (real windows; Chromium on the GPU, Firefox with hardware
WebRender), mains, rain, Iron on glass, synthetic input, the median over
3 drags of each drag's statistic. `base` is `stage-83` before this part
(`cdb74a5e`), `h` this part.

| browser | build | layout | drag | relayouts / frames in the drag | frame interval median / p95 / max ms | frames > 25 / > 50 ms | lag median / p95 / max ms | sizes told in the drag + after |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| firefox | base | default | right | 9 / 8 | 208.9 / 225.0 / 225.0 | 5 / 5 | 113.3 / 210.1 / 239.1 | 7 + 0 |
| firefox | h | default | right | 55 / 67 | 16.7 / 17.2 / 29.2 | 1 / 0 | 13.6 / 19.7 / 30.6 | 0 + 1 |
| firefox | base | four | right | 6 / 5 | 393.4 / 418.7 / 418.7 | 2 / 2 | 249.8 / 409.7 / 439.1 | 5 + 0 |
| firefox | h | four | right | 55 / 67 | 16.6 / 17.3 / 31.3 | 1 / 0 | 15.1 / 21.0 / 26.3 | 0 + 1 |
| firefox | base | four | bottom | 3 / 5 | 16.8 / 449.9 / 449.9 | 1 / 1 | 221.0 / 435.9 / 452.3 | 2 + 1 |
| firefox | h | four | bottom | 16 / 34 | 16.7 / 17.2 / 17.2 | 0 / 0 | 12.8 / 22.5 / 25.0 | 0 + 1 |
| firefox | base | four | split | 16 / 34 | 16.7 / 17.1 / 17.1 | 0 / 0 | 12.7 / 18.8 / 22.3 | 0 + 0 |
| firefox | h | four | split | 16 / 34 | 16.7 / 17.0 / 17.1 | 0 / 0 | 12.6 / 19.2 / 23.3 | 0 + 0 |
| chromium | base | default | right | 57 / 68 | 16.6 / 17.5 / 30.9 | 1 / 0 | 13.7 / 20.3 / 31.2 | 57 + 0 |
| chromium | h | default | right | 55 / 65 | 16.7 / 23.8 / 32.7 | 3 / 0 | 13.2 / 24.0 / 39.4 | 0 + 1 |
| chromium | base | four | right | 54 / 67 | 16.8 / 17.7 / 18.4 | 0 / 0 | 13.9 / 21.9 / 27.7 | 54 + 0 |
| chromium | h | four | right | 54 / 67 | 16.7 / 18.1 / 19.1 | 0 / 0 | 14.0 / 21.0 / 24.9 | 0 + 1 |
| chromium | base | four | bottom | 18 / 34 | 16.7 / 17.2 / 19.2 | 0 / 0 | 11.2 / 20.9 / 27.0 | 17 + 0 |
| chromium | h | four | bottom | 18 / 34 | 16.7 / 17.2 / 17.2 | 0 / 0 | 11.3 / 21.1 / 25.6 | 0 + 1 |
| chromium | base | four | split | 16 / 34 | 16.7 / 17.1 / 17.1 | 0 / 0 | 10.9 / 20.0 / 22.4 | 0 + 0 |
| chromium | h | four | split | 16 / 34 | 16.7 / 17.2 / 17.6 | 0 / 0 | 11.1 / 21.2 / 23.3 | 0 + 0 |

The same with **Braid** (four docks):

| browser | build | drag | frame interval median / p95 / max ms | frames > 25 / > 50 ms | lag median / p95 / max ms |
| --- | --- | --- | --- | --- | --- |
| firefox | base | right | 417.2 / 423.3 / 423.3 | 2 / 2 (of 5) | 256.2 / 414.7 / 440.4 |
| firefox | h | right | 16.7 / 21.8 / 35.2 | 2 / 0 (of 64) | 16.1 / 22.0 / 32.0 |
| firefox | base | bottom | 17.2 / 465.9 / 465.9 | 1 / 1 (of 4) | 241.1 / 458.9 / 478.2 |
| firefox | h | bottom | 16.7 / 30.3 / 34.2 | 2 / 0 (of 32) | 12.7 / 24.7 / 26.3 |
| chromium | base | right | 16.7 / 18.3 / 28.8 | 1 / 0 | 16.0 / 26.2 / 28.7 |
| chromium | h | right | 16.7 / 27.9 / 30.2 | 5 / 0 | 15.4 / 26.9 / 32.7 |
| chromium | base | bottom | 16.7 / 21.1 / 21.5 | 0 / 0 | 12.2 / 23.6 / 26.9 |
| chromium | h | bottom | 16.7 / 17.6 / 23.2 | 0 / 0 | 11.6 / 22.0 / 25.5 |

**Light** was never slow (it has no mask on its surface): Firefox,
headed, four docks, right: 16.7 / 17.3 ms before, 16.7 / 21.9 after.

Main thread, the same headed runs (`relayoutNow` median / p95 ms, then
a frame's work median / p95 ms):

| browser | theme, layout, drag | base | h |
| --- | --- | --- | --- |
| chromium | Iron, default, right | 3.1 / 5.2, 6.3 / 8.5 | 0.7 / 1.5, 5.8 / 8.8 |
| chromium | Iron, four, right | 4.1 / 6.6, 7.7 / 11.0 | 0.9 / 1.6, 7.5 / 10.0 |
| chromium | Braid, four, right | 6.5 / 9.9, 10.2 / 14.0 | 1.3 / 2.2, 7.9 / 9.7 |
| firefox | Iron, four, right | 8.0 / 10.1, 17.6 / 19.3 | 1.7 / 2.6, 8.2 / 9.8 |
| firefox | Braid, four, right | 10.7 / 15.0, 18.8 / 24.4 | 2.1 / 3.2, 8.9 / 13.0 |

(`relayoutNow` fell mostly because the style and layout it forced now
run after it, in the same frame: the frame's work is the honest number.
Iron's did not change in Chromium; Braid's fell by a fifth.)

Headless (Chromium `--enable-gpu --use-angle=vulkan`; Firefox software
WebRender, which rasters every resized surface on the CPU at 3456 × 2000
device px, so its frame times say little about a real window): see
"Headless" at the end.

## The causes

1. **Masks made of an SVG filter on layers that resize with a dock
   (Firefox).** Iron's and Braid's surface has two layers, the fibres
   and the wash: a flat colour under `mask: url("data:image/svg+xml,…
   feTurbulence …")`. Firefox rasters a masked layer again whenever its
   box changes, and runs the filter over the tile each time (a 900 px
   tile at ratio 2 is 3.2 M px of two-octave noise). Measured by taking
   things away (headless Firefox, default layout, right drag, Playwright's
   mouse, weather off, median frame interval): as is 219–234 ms; `mask: none` on the two layers 17 ms;
   the same noise as a `background-image` (PNG or the SVG) 17 ms; a
   bitmap as the mask 52 ms; glass or themed alike, clear (no surface)
   25 ms; the layers kept at a fixed size and only the surface's clip
   moved: no better (253 ms). The work is off the main thread (its
   longest hold was 15 ms in a 200 ms frame), so a profile of the page's
   script shows nothing. The same held for Braid's strands (`mask:
   var(--braid-band)` on every strip, the corners and the elbow): with
   the textures fixed, Braid in Firefox still lost 19 of 44 frames, 4
   with `mask: none` on the strips.
2. **MUME was told a window size at every step.** The game text's
   ResizeObserver reported each new width and the session sent each one
   (NAWS): 55–57 in one drag of the right dock's edge.
3. **Smaller, main thread.** The dock's box (`--dock-x/y/w/h`) was
   written on `.wc-dock` at every step; a custom property is inherited,
   so every strip, joint and separator of the dock was restyled (67
   elements a step in Chromium, 58 after; style 89 → 70 ms over a drag).
   Braid's contour clip was built from two points per CSS px along
   every strip (85 ms of 155 ms of `relayoutNow` over a drag in
   Chromium). The float holes read the cockpit's box at every relayout,
   float or no float, which forced style and layout inside the relayout.

What the profile showed **not** to be the cost (Chromium, four docks):
the allocation (2.6 ms over a whole drag of some 50 steps), the
largest `render` of a pane (2.5 ms), the handles (4–5 ms), the weather's
remeasure (4–8 ms), every pane's `place` (6–7 ms), the game
text's re-wrap (a layout of 47 dirty objects of 1847, 1.5–2.8 ms a
step: the scrollback's `content-visibility` chunks keep it small), the
`JSON.stringify` compare of previews (the pointer handler: 0.05 ms).
A preview never writes the settings (the profile has one store update,
at the release). So the game text and the panes follow every step;
nothing had to be deferred to the release.

## What changed

- `src/layout/dock-themes/texture.ts` (new): the noise as an SVG image
  in a given colour (`feFlood` in at the noise's alpha), and Braid's
  generated drawings inked the same way. The dock layer
  (`dock-layer.ts` `syncInk`) reads the colours a theme declares
  (`--dock-fibres-ink`, `--dock-wash-ink`, `--dock-orn-ink`; docks.css
  makes them the `color` of the surface and its layers so the browser
  resolves `var(--lamp)`), when the look changes and never per layout,
  and sets `--dock-fibres`, `--dock-wash` and `--braid-*-ink`; iron.css
  and braid.css tile them as backgrounds. Pixels: the old and the new
  page differ by at most 2 of 255 a channel in Firefox and 4 in
  Chromium (Iron and Braid, the dark page and Paper, a tint).
- **The rule that follows: no `mask` with an SVG filter (and better no
  mask at all) on anything whose box changes when a dock is resized.**
  `tests/e2e/dock-resize.spec.ts` holds it for the surface in all three
  themes on both pages.
- The dock's box variables are on `.wc-dock-surface`.
- `braid-path.ts` `keptSamples`: the contour's samples thinned to those
  a polyline needs to stay within 0.04 px of all of them (about a
  third).
- `cockpit.ts`: the game's size report is held while a dock's edge, a
  lane, a span or a pane boundary is dragged, and the last one goes out
  two frames after the release (the phone's gate, `holdSize`).
- `float-holes.ts`: the cockpit's box is read only when there is a
  float.

## Left

- **Braid in Firefox with four docks still loses a few frames** in the
  right dock's drag (0–9 of about 60 in single drags, 2 at the median).
  Its main thread sits at 9–13 ms a step there; the contour clip (a long
  `clip-path: path()`, cut again at each step) and the strands' tile
  (its size follows the run's length, so it is rastered again) cost
  about 3 ms each. Not done: a clip that waits for the pointer to rest
  would pop, and a tile scaled by a transform would blur.
- **Chromium loses 0–5 frames of 67 in some four-dock drags, in both
  builds** (6 drags each: base 5, 0, 1, 0, 0, 5; h 0, 1, 0, 1, 4, 5).
  Its main thread is at 7.5 ms a step at the median (style about 1.5,
  layout 1.5, paint 3, layerize and commit 2); a step restyles about 58
  elements at some 25 µs each, because the panes and docks carry many
  relative-colour custom properties that are resolved again when their
  inline box changes. A wrapper element for the box would spare that;
  it is a restructure for parts I1/I2 to weigh, not a fix here.
- **The edge moves a cell at a time** (the layout is a grid of cells):
  the pointer leads it by up to a cell however fast the frames are.
- The weather gets the new geometry one frame after the layout, once a
  step (it was not a measured cost on the main thread; what the worker
  does with it was not measured).
- **Part J** landed on `stage-83` while this was built and is not in
  these numbers. It replaced Iron's fibres and wash with the lantern's
  light (gradients and an inset shadow: no mask), so Iron's surface has
  no texture image after the merge and Braid's is the one that needs
  this fix. J's grip texture on a hovered docked heading is a mask with
  an SVG filter on a row as wide as its pane; the row is hidden while a
  drag's shield is up, so it should cost nothing in a resize (read in
  the CSS, not measured). The bench should be run again on the merged
  branch. A floating pane's own resize was not measured.
- Real-pointer runs (Playwright's mouse) and battery power were not
  measured; nor was a tint other than Plain or the Paper page in the
  bench (the pixels were compared, the pace was not).

## Headless

The same bench without windows, 3 drags each, power Full. The floor of
the headless Firefox itself: nothing painted 17.0 / 17.3 / 29.2 ms; one
small box moving 19.6 / 38.6 / 55.2 ms, 17 of 66 frames over 25 ms. So
its frame times are the software compositor's; the before and after are
still far apart.

| browser | build | layout | drag | relayouts / frames | frame interval median / p95 / max ms | frames > 25 / > 50 ms | work median / p95 ms | lag median / p95 / max ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| chromium | base | default | right | 54 / 67 | 16.7 / 17.3 / 17.7 | 0 / 0 | 4.7 / 7.6 | 12.4 / 20.7 / 24.5 |
| chromium | h | default | right | 55 / 67 | 16.7 / 17.1 / 17.7 | 0 / 0 | 4.7 / 8.8 | 12.9 / 20.5 / 24.5 |
| chromium | base | four | right | 55 / 67 | 16.7 / 17.4 / 17.5 | 0 / 0 | 6.2 / 10.1 | 13.4 / 21.5 / 24.3 |
| chromium | h | four | right | 56 / 67 | 16.7 / 17.3 / 17.7 | 0 / 0 | 6.0 / 9.5 | 13.2 / 20.1 / 24.1 |
| chromium | base | four | bottom | 18 / 34 | 16.7 / 17.0 / 17.3 | 0 / 0 | 3.9 / 9.4 | 11.5 / 21.9 / 24.1 |
| chromium | h | four | bottom | 18 / 33 | 16.7 / 16.9 / 18.8 | 0 / 0 | 2.6 / 9.1 | 11.7 / 21.3 / 25.3 |
| chromium | base | four | split | 16 / 33 | 16.7 / 17.2 / 17.5 | 0 / 0 | 2.0 / 8.4 | 10.8 / 21.1 / 24.1 |
| chromium | h | four | split | 16 / 34 | 16.7 / 17.0 / 17.3 | 0 / 0 | 1.7 / 7.1 | 10.6 / 20.5 / 22.2 |
| firefox | base | default | right | 7 / 7 | 240.2 / 465.5 / 465.5 | 3 / 3 | 9.0 / 15.9 | 153.3 / 324.0 / 458.2 |
| firefox | h | default | right | 22 / 23 | 50.5 / 99.5 / 108.5 | 15 / 11 | 5.6 / 8.1 | 35.3 / 89.2 / 107.2 |
| firefox | base | four | right | 5 / 5 | 432.7 / 630.8 / 630.8 | 2 / 2 | 16.5 / 18.8 | 306.0 / 610.1 / 795.2 |
| firefox | h | four | right | 14 / 13 | 101.1 / 198.9 / 198.9 | 8 / 8 | 8.5 / 12.8 | 62.8 / 170.5 / 201.6 |
| firefox | base | four | bottom | 3 / 3 | 26.0 / 26.0 / 26.0 | 1 / 0 | 10.0 / 11.1 | 376.2 / 621.4 / 641.9 |
| firefox | h | four | bottom | 8 / 9 | 107.3 / 131.0 / 131.0 | 5 / 4 | 8.6 / 11.1 | 60.2 / 124.6 / 137.7 |
| firefox | base | four | split | 11 / 13 | 45.1 / 103.1 / 103.1 | 8 / 5 | 5.6 / 7.2 | 30.4 / 91.9 / 103.1 |
| firefox | h | four | split | 13 / 15 | 35.7 / 83.2 / 83.2 | 10 / 4 | 5.8 / 8.7 | 26.5 / 59.1 / 86.6 |

In headless Firefox with the weather on the main thread is held for up
to 100–180 ms now and then during a drag, in both builds, with no
callback of the page running longer than 8 ms (timers, animation
frames, observers and message handlers were wrapped and timed): the
browser's own work while the weather's canvas is composited in
software. A real window does not show it.

Commands (the two builds served with `vite preview` on ports of their
own, never 5173):

```
npx vite build --outDir <dist-base>   # stage-83 at cdb74a5e
npx vite build --outDir <dist-h>      # stage-83-h
npx vite preview --outDir <dist-base> --port 5231 --strictPort &
npx vite preview --outDir <dist-h> --port 5233 --strictPort &
node bench/dock-drag-bench.ts --url base=http://localhost:5231,h=http://localhost:5233 --runs 3 --input synthetic --headed 1
node bench/dock-drag-bench.ts --url … --runs 3 --input synthetic --headed 1 --layouts four --drags right,bottom --theme braid
node bench/dock-drag-bench.ts --url … --runs 3 --input synthetic
node bench/dock-drag-bench.ts --url h=http://localhost:5233 --browsers chromium --runs 0 --profile 1 --layouts four --drags right --input synthetic
```
