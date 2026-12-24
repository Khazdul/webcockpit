# The sky's ground: how to write a pass

The app's own weather is `core/sky2/`, on while `weather.fresh` is (`core/lab.ts`; off: the web's engine; switched
live). It has the web engine's messages and one more, `{ t: 'place', kind }`. It runs in the weather's thread
(`core/sky.ts`), draws with WebGL2 right into the two pictures the window shows, one behind the text and one over the
panes, premultiplied, and is asked for a picture only when the window has shown the last. A light page has the web's
engine always.

| File | What |
|---|---|
| `state.ts` | `SkyState`: all that is so, eased; read it, do not change it |
| `pass.ts` | `Pass` and `Draw`, the two things a pass knows |
| `passes/index.ts` | the list, the farthest first: add yours in its place |
| `glsl.ts`, `gl.ts` | the head of every shader; `Program`, `Quads`, `full`, `texture` |
| `engine.ts` | steps, pace, quality, the rows at the bottom that stay clear |
| `check.ts`, `../../tools/sky-sheet.mjs` | pictures of any moment, without the app, in seconds |

## A pass

```ts
export class Embers implements Pass {
  readonly id = 'embers';
  private readonly prog = new Program('embers', `
    uniform float uK;
    void main() { float a = uK * band(P.x) * smoothstep(0.5, 0.8, noise(P * 0.002 + vec2(0.0, uTime * 0.02)).r); o = dithered(vec4(vec3(1.0, 0.5, 0.2) * a, 0.0)); }`);
  wants(s: SkyState): number { return s.place.cave > 0.01 ? SLOW : 0; }   // pictures a second; 0: it is not drawn; STILL: there, but only a change draws it
  back(d: Draw): void { this.prog.use(d, { uK: d.s.place.cave }); full(d.to); }   // or front(d): over the panes; full(d.to, [x, y, w, h]): only a box
}
```

- `step(s, dt)` runs always (move things there), `lay(s)` when the window or the panes change, `event(s, name)` at `birds`,
  `strike`, `gust` … `before(d)` draws into pictures of your own: `d.picture(name, k)` at `k` px a logical px, `d.into(it, true)`;
  read it back with `soft()` (`SOFT` in `glsl.ts`) and it looks whole at a quarter. What others may read goes in `d.left` (`clouds`, `rays` are there).
- In a shader: `P` the place in logical px (y down), `uSize`, `uTime`, `uLight` (x, y, strength), `uLightCol`, `uAmbient`, `uWind`
  (px/s, gust 0 to 1, how far it has blown), `uFlash` (x, y, strength), `uDark`; `noise(p)` (512 px, tiles at 1: r and g soft, b ridges, a
  cells), `uVolume` (3D), `hash`, `grain`, `band(x)`. Colours leave premultiplied; alpha 0 with a colour adds light.
- **Times `s.out`** what belongs outdoors, `band(x)` what may be bright or moves: the left, where the game's text begins, stays the page.
  `dithered()` last on every wide soft light. `s.place.<kind>` is 0 to 1, eased; `s.quality` 1 on mains, less on the battery or
  when the card is slow: fewer steps, fewer things, never another look.
- Something bright of yours makes the iron gleam: `s.sparks.push({ x, y, r, k, color })` in `step`.
- Many small things: `new Quads([4, 3])` with a vertex shader (`passes/heaven.ts`, the stars).
- The text must stay easy to read: `sky-sheet.mjs` prints the light behind it (left, middle, panes).

## To look

`node tools/sky-sheet.mjs shots.json out/ --over text.png --sheet 3` (its head says what a shot can be; `text.png`: a picture of
the app after `#weather off`). In the app: `tools/lab-shot.sh`, where `snap <absolute path>` in the steps takes a picture and goes on.
`gl-shim.js` holds the constants, `app/src/map.rs` `gl_functions` the calls there are: one that is not there is `undefined` in the app and works in the browser.

## The state of it

In: the sky's colours, sunrise and sunset, stars, moon, clouds, rays, the light on the iron. Coming (track sky): rain, snow, fog,
lightning, birds and shooting stars as today, darkness, the character's effects. Until then `fresh` off has them.
