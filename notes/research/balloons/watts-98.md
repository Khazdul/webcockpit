# The balloons' watts in default Firefox (stage 98 goal 4; stage 97 lead 4)

Analysis and trial design only: nothing was built or run for this note (another
agent was measuring on the machine). Figures come from stored data:
stage 96 M32–M34 (`docs/stages/96-night-clouds-and-balloons.md`) and the four
Gecko profiles of M34p (`~/.cache/webcockpit-latency/s96/m34p/*.profile.json`,
build `dist-t96d` = trial/96 c687461e, Firefox 161.0.1 headed, mains, quiet day,
the passenger a human, about 37.6 s each). The profile numbers were read with
small scratch scripts in the manner of `notes/research/latency/gecko-prof-96.mjs`
(CPU by `threadCPUDelta`, label inclusive time, marker counts and durations).
Line numbers are main's (45a65b0e).

## 1. What the stored data say

**Renderer.** Hardware WebRender: the profile's thread filter includes
`SwComposite` and no such thread appears; RAPL "graphics" goes 0.20 W (none) →
1.09 (dot) → 1.33 (balloons). (Headless runs are software WR; see the pixel
check.)

**Watts without a profiler** (M32–M34, default Firefox, package W, client CPU):
none 5.5–6.1 W / 20 %; one 12 px dot flown by a compositor animation
7.9–8.0 W / 45 %; `bal:10` 12.5–13.1 W / 114–120 %; `bal-noparts` (no
`skin.frame`) 11.3–12.7 W / 97 %; balloons hidden, everything running 14.8 W
(one run). Chromium: none 3.9–4.3, dot 5.4–5.6, `bal:10` 8.5–9.2,
`noparts` 7.1–7.3 W.

**Threads, ms of CPU per profile** (about 37.6 s; the profiler adds about a
quarter of a core to every state):

| thread | none | dot | `bal:10` | `bal:10` hidden |
|---|---|---|---|---|
| content GeckoMain | 3105 | 3864 | **15299** | 14274 |
| parent GeckoMain | 3437 | 3889 | 3472 | 3553 |
| Renderer | 1053 | 3366 | 3797 | 3700 |
| WRRenderBackend | 710 | 3122 | 3228 | 2921 |
| WRSceneBuilder | 288 | 320 | **1335** | 1332 |
| Compositor | 438 | 647 | 1164 | 890 |
| all profiled threads, share of a core | 27 % | 43 % | 78 % | 74 % |
| client CPU in the same run (bench, its 19 s of sends) | 44 % | 76 % | 147 % | 121 % |
| **not in any profiled thread** | 18 % | 33 % | **69 %** | 47 % |

**Paints and frames** (content main thread markers):

| | none | dot | `bal:10` |
|---|---|---|---|
| refresh driver ticks | 646 | 2125 | 2078 |
| paints (`ViewManagerFlush`) | 529, median 2.49 ms | 538, 2.55 ms | **2055, 5.22 ms** |
| display list building per paint | 0.61 ms | 0.72 | **2.50** |
| WebRender display list per paint | 1.67 ms | 1.75 | **2.38** |
| style flushes; elements styled (median) | 601; 2 | 612; 2 | 3494; **12** (p90 27) |
| scene builds (SceneBuilder) | 1470, 316 ms | 1508, 358 ms | **6374, 1566 ms** |
| texture uploads (Renderer) | 335, 401 ms | 345, 422 ms | **1927, 1676 ms** |
| blob rasterizations | 22 | 24 | 20 |

Per 2 s of the `bal:10` profile the median paint grows from about 3.8 ms (one
balloon with live parts) to 5.3–6.5 ms (two): about 1.3–1.5 ms per live
balloon per paint on top of the page's own 2.5 ms. Blob rasterization does not
grow (20 against 22): the art is not redrawn per frame; nor are the SVG filters
(`SVGFEGraph` 136 against 144). The weather stayed at 3 frames a second in
every run (`byRate` unchanged over the run), so it is not the weather.

**Every CSS animation of the rig runs on the compositor.** The profile has 8
(`rig-eb` ×2, `rig-fk` ×4, `human-br` ×2), each marked `oncompositor: true`.
M33's "transforms of SVG and HTML parts that Firefox runs on the main thread"
is wrong for the CSS ones (see section 2 for what does run there).

## 2. Why a flight repaints the whole page

A dot on a compositor animation ticks the refresh driver at every vsync (2125
ticks) but the main thread paints only for the text (538 paints): WebRender
moves it by an animated property, no new display list. A flying balloon makes
the main thread paint **at every vsync** (2055 paints) because something in
the rig changes by style or attribute every frame. Gecko has no cheap path for
that: the retained display list is updated for the changed frames, and then
the **whole page** is turned into a WebRender display list again (2.4 ms),
sent, and its scene rebuilt (SceneBuilder ×4.7, the GPU cache and resources
uploaded again: texture-upload time ×4). `contain: strict` on the layers
(`balloons.css:25`) limits layout and style, not that. Hiding the balloons
changes nothing (M33): hidden frames still change and are still walked.

What changes on the main thread each frame (per balloon):

| where | what | property | compositable? |
|---|---|---|---|
| `rig.ts:642–643` | envelope, car | inline `transform` (lean, swing) | no: script-written |
| `rig.ts:652, 660, 670` | ropes, sign cords, extra cords | SVG `d` of a `<defs>` path drawn by 2–4 `<use>` each | no; every `<use>` re-clones its shadow tree |
| `rig.ts:658` | sign | inline `transform` (spring, dt-integrated) | no |
| `rig.ts:663–667` | flame, halo, mouth and envelope glow | inline `transform`, `opacity` | no: script-written |
| `human.ts:629–631` (each passenger's `frame`) | embers, plait, waterskin | inline `opacity`, `transform` | no |
| `human.ts:572–584` (life, every 1–6 s) | lids, pupils, brows: SVG `<g>` | Web Animations of `transform` | no: SVG elements stay on the main thread |
| `human.ts:117`, `rig.ts:536` | SVG eye parts, envelope glow | CSS transitions, `clip-path` | on a mood change only |

On the compositor, not painting: the flight (`balloons.ts:367`, transform and
opacity, keyframes 4 s ahead at 1/12 s), `rig-eb` (`rig.ts:217`, keyframes
`:267`, `transform`), `rig-fk` ×2 (`rig.ts:223–224`, `:268`, `transform`),
the passenger's `@keyframes` on HTML boxes (`human.ts:104` heave, `:107`
`human-pu` glow, `:112` `human-br`, `:136` tears: `transform`, tears also
`opacity`), the look and nod boxes (`human.ts:584, 608`), the sign's strike
(`rig.ts:714`). None animates `left`, `top`, `background-position` or
`filter`.

Why `bal-noparts` (M32) kept most of the watts, an inference: it stopped
`skin.frame` only. The lives' Web Animations on SVG `<g>` (blink 150–650 ms
every 1.7–5.3 s, glance 170–620 ms every 1.1–3.7 s, brow 340 ms every
2.4–6 s: about a fifth of the time per balloon, half of it with two or three
up) kept the page painting most frames. `bal-ceil` below tests this.

**Where `bal:10`'s +7 W over no balloon go** (default Firefox):

- about +2–2.4 W is any moving thing at 60 Hz (the dot: compositor frames,
  Renderer and render backend). It cannot go while a balloon moves.
- about +4.5–5 W is a main-thread paint at every vsync: content main
  +0.30 core, scene building and uploads, and **+0.37 core in threads the
  profile did not record** (not blob raster: its count is flat; candidates are
  `WRWorker`, `StyleThread`, IPC I/O for a full display list 60 times a
  second, the GL driver). Of the main thread's 5.2 ms a paint, about 2.5 ms is
  what any paint of this page costs and about 2.7 ms is the balloons' own
  (display list +1.9, WebRender list +0.7, styles and script).

So no invisible change can remove the paints: the ropes and the sign's spring
are geometry made each frame from the parts' angles and from state. An
invisible change can only make each paint cheaper, at most the balloons' own
2.7 ms (about 0.16 core, 1–1.5 W), realistically part of it.

## 3. Ideas, and why most are out

- `contain: strict` on the layer: already there. `contain: paint` / `layout`
  on the rig's boxes: they are zero-size boxes (`.rig-a`, `.rig-z`), paint
  containment would clip everything: visible.
- `will-change: transform` on the moving parts: already on every part the
  frame loop moves (`rig.ts:216, 222, 238`, the passengers' dangling parts),
  `will-change: opacity` on the glows. What is *not* its own stacking context
  is the static art next to them. That is trial 1.
- The rig on the compositor (lean, swing, flame, glows as keyframes like the
  flight): the ropes, cords and sign spring stay per frame, so the paints
  stay; only with the ropes as transformed strips and the sign's spring at a
  fixed step would the paints go (about −4 W, down to the dot), and that is a
  visible change (dash pattern, caps, resampled bitmaps). For the closing
  report with pictures, with `bal-ceil`'s figure as its ceiling.
- Merging the CSS animations: they are compositor animations and cost no
  paint; nothing to gain.
- `content-visibility`: skips only off-screen content.
- An OffscreenCanvas sprite: canvas frames go by the async image path without a
  new display list, but the rig would be drawn again in canvas (raster
  differs, a rewrite). Out.
- A cross-site iframe for the balloon layers (Fission: its own process,
  refresh driver and WebRender pipeline, the page not repainted): invisible
  and the only invisible way to stop the page's paints, but it needs a second
  site to host it, the layers' interleaving with the page kept by two
  iframes, and messaging. Same-site or sandboxed frames stay in the page's
  process and display list. A later lead at most.
- Fewer flight keyframes (`KEYS_AHEAD` 4 → 1.5 s): resent with each paint,
  but about 50 keys a balloon at about 1 µs each (ADR 0168's table) is
  0.1–0.2 ms a paint: below the noise. Not built.
- Skipping unchanged writes: Gecko already ignores a same-value inline style
  or attribute write. Nothing to gain.

## 4. Trial flags on `trial/98b`

Branch `trial/98b` from `bench/98-feat` (dca9627c): 2b513cfc and a671462a.
Not built or type-checked yet. Flags go in `localStorage['wc-trial']` as the
bench's others (`WC_TRIAL`), read once per page.

| rank | flag | what it changes | why invisible | expected (default Firefox) | risk |
|---|---|---|---|---|---|
| 1 | `bal-sc` | `will-change: transform` on every art SVG of the rig (`.rig-s`, not the rope SVGs), `.rig-burner`, `.rig-flc`, `.rig-clip`, `.rig-in` (`rig.ts`, `SC98B`) | identity transforms; already inside the balloon's will-change layers (local raster space, no snapping, no subpixel text); no z-index or blend mode in the rig; the boxes are already containing blocks. The Numenorean is left out (`mix-blend-mode: screen`, `numenorean.ts:109, 111`) | the display list rebuild for a changed part stops at its own box instead of taking in the static art around it: up to −1 ms a paint for each live balloon, about −0.3 to −0.8 W | low in Firefox (pass-through stacking contexts); Chromium gets more composited layers (watts may rise, pixels may differ at layer edges) |
| 2 | `bal-sc:rig` | the same on the rig's own boxes only (`.rig-burner`, `.rig-lip`, `.rig-flc`, `.rig-clip`) | as above | part of 1; tells the rig's boxes from the passenger's art | lower: four boxes a balloon |
| 3 | `bal-nouse` | each cord stroke a `<path class="cN">` of its own instead of a `<use>` of one `<defs>` path; the frame loop writes `d` on each (`setD98B`); `.rig-cord>path{fill:none;stroke-linecap:round}` as `.rig-cord use` had | a `<use>` with no x, y or transform draws the path with the use's style, which the path with the same class draws | no `<use>` re-clone per frame: fewer elements styled (12 → about 4 a flush), no frame construction (`ContentRangeInserted`, 105 ms a profile): −1 to −2 % CPU, −0.1 to −0.2 W | very low |
| tool | `bal-ceil` | every rig at rest from the launch (no per-frame writes, the life stopped), its CSS animations playing (`balloons.ts`, `place`) | **visible** (the parts stand): a measuring tool, never a candidate | what a rig flown wholly by the compositor could cost: about the dot's 8 W if section 2 is right | vsync browsers only: under `frame_rate` 0 the resting parts' CSS animations are not stepped (ADR 0196) and run free |

`bal-sc,bal-nouse` combine.

## 5. Measurement plan (for whoever runs it)

Build `dist-t98b` from `trial/98b` (its own folder under `s98`, the dev
server on its own port, never 5173; `node_modules` linked, never added).
Machine at rest, mains, `balanced`, screen unlocked, power status noted
(CLAUDE.md "Measuring smoothness").

**Watts and text** (a series in the manner of `series-98-m43.sh`: 80
unprompted sends, then `WC_IDLE=60` with nothing sent; weather on,
`WC_TRIAL=wx-sky:quiet,bal:10[,flag]`, the trial's `bal` count in the verify
line):

- default Firefox: none, `bal:10`, `+bal-sc`, `+bal-sc:rig`, `+bal-nouse`,
  `+bal-sc,bal-nouse`, `+bal-ceil`;
- Chromium: none, `bal:10`, `+bal-sc`, `+bal-sc,bal-nouse`, `+bal-ceil`;
- Firefox `frame_rate` 0 (control; ADR 0196 steps at 60 Hz, so the same
  per-paint saving should show): `bal:10`, `+bal-sc`, `+bal-sc,bal-nouse`.

Two runs a state, ABBA: round 1 in the order above, round 2 reversed, per
client (one build: the order is what balances drift). Read the idle phase's
package W and client CPU, and the text by rule W (Firefox) and S3
(Chromium). A flag is a candidate if it saves watts beyond the pairs' spread
(about 0.3–0.4 W in M32) and moves no browser's median by 1 ms or more (the
owner's rules: a watts-only change costs the text nothing measurable).
About 30 runs, 90 minutes.

**Where the CPU goes**, once, default Firefox, `bal:10` and
`bal:10,bal-sc`: per-thread CPU of the content and parent processes from
`/proc/<pid>/task/*/stat` (utime + stime by `comm`) at the start and the end of
the idle phase, no profiler; and one profile each with
`WC_PROFILE_FILTERS=GeckoMain,Compositor,Renderer,WRRenderBackend,WRSceneBuilder,WRWorker,StyleThread,IPC I/O`
read with `gecko-prof-96.mjs`: "DisplayList building" and "WebRender display
list" per `ViewManagerFlush`, and the threads that hold the 0.37 core the M34p
profiles missed.

**Pixel check** (before any watts count): headless Playwright Firefox and
Chromium (as `notes/research/balloons/pacing/snap.mjs`), 1728 × 1080, scale 2
and 1, `?replay`, weather and balloons on, no trial flag set, `Math.random`
seeded by an init script. `#weather balloon great` (and `death`, `superb`) with
the human, the goblin and the elf; day, and night (`data-sky=night` on the rig:
the rim's drop-shadow). At 2.5 s (arriving), 7.6 s (readable) and 14 s
(leaving, in the sky layer): stop the page's clocks
(`requestAnimationFrame = () => 0`, every animation paused), wait 300 ms, take
screenshot A; apply the flag in place on the same frozen page (`bal-sc`: add
`SC98B`'s rule in a `<style>`; `bal-nouse`: swap each `g.rig-cord`'s `<use>`
for paths with the defs path's `d`, add the `.rig-cord>path` rule), wait
300 ms, take B; remove it again and take A'. Compare with sharp on raw RGBA:
**zero differing pixels** in A/B and A/A', or the flag is out for that browser.
Headless Firefox is software WR; if `bal-sc` passes there, repeat one moment in
the headed system Firefox (hardware WR) with Marionette screenshots before
anything is built. A Firefox-only `bal-sc` (Chromium failing on pixels or
watts) would need a Gecko-only rule, a second path to test.
