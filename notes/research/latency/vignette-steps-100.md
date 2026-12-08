# The resting/sleeping vignette at 12 Hz and at 3 Hz (stage 100, M56)

Is `rest-fps:3` invisible? The question is whether the body module's breathing vignette
(`src/weather/worker/body.ts`) can run at 3 Hz (FPS_STILL) instead of FPS_SLOW (12 Hz) without the steps
showing. M56 measures what 12 Hz costs the text (movers-100.md #29). This note covers what 3 Hz would look like.

## The formula

- **The vignette's alpha** (`frame`): `vd = rest · 0.1 · (0.8 + 0.2 · breathe) + sleep · (0.3 + 0.08 · breathe)`.
  Here `breathe = 0.5 + 0.5 · sin(2π t / 5.5)`, and `rest` / `sleep` are the mix values (1 once settled).
  - Resting: vd is 0.080–0.100.
  - Sleeping: vd is 0.300–0.380.
- **How it is drawn:** `vigDark` (`vignette([0,0,0], 0.55, 1.4)`) is a 192 × 120 black picture. Its alpha is
  `(sst(0.55, 1.42, r)^1.4 · 255) | 0`, with `r = √(0.85 u² + v²)` and u, v in −1…1.
  - Its alpha runs from 0 (33 % of its pixels: the middle) to **248** (the corners).
  - It is stretched over the whole screen with `globalAlpha = vd`. The front layer's alpha is therefore
    vd · a, and a pixel under it shows C · (1 − vd · a / 255).
- **The fastest change:** d(vd)/dt is largest at the sine's zero crossing.
  - Resting: 0.1 · 0.2 · 0.5 · 2π / 5.5 = 0.0114 per second.
  - Sleeping: 0.08 · 0.5 · 2π / 5.5 = 0.0457 per second.

## Largest step per frame (analytic, `vignette` reproduced, the corner pixel a = 248)

| | Δvd per step | front alpha, levels | over white (255) | over grey 204 | over a dark bg (26–30) |
|---|---|---|---|---|---|
| resting 12 Hz | 0.00095 | 0.24 | 0.24 | 0.19 | 0.03 |
| resting 3 Hz | 0.0038 | 0.94 | 0.94 | 0.75 | 0.11 |
| sleeping 12 Hz | 0.0038 | 0.94 | 0.94 | 0.75 | 0.11 |
| sleeping 3 Hz | 0.0151 | 3.75 | 3.75 | 3.0 | 0.44 |

The table gives levels of 255, at the darkest point of the vignette. Toward the middle the step shrinks with a,
and is 0 where a is 0.

## Rendered (headless, fixed clock)

`notes/research/latency/vignette-steps-100.mjs` bundles the real `bodyModule` with esbuild. It draws the module's
front layer in a headless browser's 2d canvas (864 × 486, the mix settled at 1) for 11 s, on a fixed clock at
12 Hz and at 3 Hz. For each pair of consecutive frames it takes the largest per-pixel change of the alpha, and of
the pixel composited over white, grey 204 and dark 26. Chromium and Firefox gave identical numbers:

| | frames | frames that changed any pixel | front alpha max | largest step: alpha / over white / over 204 / over 26 | most pixels changed in one step |
|---|---|---|---|---|---|
| resting 12 Hz | 130 | **20** | 25 | 1 / 1 / 1 / 1 | 19 % |
| resting 3 Hz | 31 | 18 | 25 | 1 / 1 / 1 / 1 | 19 % |
| sleeping 12 Hz | 130 | 78 | 94 | 1 / 1 / 1 / 1 | 26 % |
| sleeping 3 Hz | 31 | 27 | 94 | **4 / 4 / 4 / 1** | 49 % |

## Reading

- **Resting: 3 Hz shows the same thing as 12 Hz.** The front layer is 8-bit. At 12 Hz the breathing moves the
  alpha by a quarter of a level per frame, so 110 of 130 frames repaint an identical picture. The 20 that change
  do so by one level. At 3 Hz the steps are still one level, and the number of visible changes is about the same
  (18 against 20 in 11 s). The difference is about when within a quarter second each one-level step lands. The
  12 Hz vignette is already a sequence of one-level steps a few times a second. At 3 Hz it would look the same and
  cost a quarter of the frames. That is ≈ 9 page-path paints a second fewer in Firefox, which is the mover.
- **Sleeping: 3 Hz makes the steps four times larger.** At most 4 levels per step at the corners over bright
  pixels (white or grey text in a corner, a light pane border); 1 level over a dark background. The dark
  background is most of what the corners cover in a default cockpit. A 4-level jump in a smooth dark gradient
  three times a second could be seen as a faint flicker on a bright corner. That is a matter of taste (the
  owner's), not a number. Some options:
  - Sleeping at about 6 Hz gives 2-level steps (the 12 Hz table's figure doubled), half the paints.
  - The trial flag's 3 Hz is what M56 measures.
  - Run the vignette at the rate its 8-bit steps need. That is about 1 level per step: ≈ 3 Hz resting and
    ≈ 12 Hz sleeping, given the 3.75-level step at 3 Hz.
- **Not modelled:**
  - The engine's mask (`applyMask`) fades the front layer out above the command line. It only lowers the alpha
    there, so the steps get smaller.
  - The scaling of the 192 × 120 picture (bilinear) changes neither the per-frame step nor where it is largest.
  - Under `rest-fps:3` in Chromium the sky goes on the page path (content rate 3 = PAGE_MAX_FPS_GPU). The picture
    is the same.

## The engine's time step (added on `feat/100-rest-vignette`, review r24 F2)

The render above calls `frame(env, 1/hz)`: at 3 Hz every frame advances the module by 1/3 s. In the trial
(`trial/100`, `rest-fps:3`) the engine did not: it clamped each module's step to `DT_MAX` 0.25 s
(`src/weather/worker/engine.ts`), so at 3 Hz the body's clock ran at 75 % and one breath took ≈ 7.3 s instead
of 5.5 s. The per-step change was then smaller than in the table (0.75 of it), the tempo slower; the 3 Hz rows
here describe a build without the clamp, not what M56 showed on screen.

The build (`feat/100-rest-vignette`, ADR 0201) lets the body module opt in (`Module.realStep`): at FPS_STILL or
slower it gets a step of up to `DT_MAX_STILL` = 1.5 / FPS_STILL = 0.5 s, so its clock keeps real time (unit
tests in `tests/unit/weather-engine.test.ts`). The render's 3 Hz rows therefore describe the build: one-level
steps, a 5.5 s breath. The same clamp slows a settled day sky at FPS_STILL (its `T`, and with it day life's tufts
and the sun's ray pulse, at 75 %); that is left as on main and recorded in ADR 0201 as a proposal for the owner.
