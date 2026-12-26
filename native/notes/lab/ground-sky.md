# The sky's ground: how to write a pass

The app's own weather is `core/sky2/`, on a dark page. It has the web engine's messages and one more, `{ t: 'place', kind }`. It runs in the weather's thread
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
  wants(s: SkyState): number { return s.place.forest > 0.01 ? SLOW : 0; }   // pictures a second; 0: it is not drawn; STILL: there, but only a change draws it
  back(d: Draw): void { this.prog.use(d, { uK: d.s.place.forest * d.s.out }); full(d.to); }   // or front(d): over the panes; full(d.to, [x, y, w, h]): only a box
}
```

- `step(s, dt)` runs always (move things there), `lay(s)` when the window or the panes change, `event(s, name)` at `birds`,
  `strike`, `gust` … `before(d)` draws into pictures of your own: `d.picture(name, k)` at `k` px a logical px, `d.into(it, true)`;
  read it back with `soft()` (`SOFT` in `glsl.ts`) and it looks whole at a quarter. What others may read goes in `d.left` (`clouds`, `rays` are there).
- In a shader: `P` the place in logical px (y down), `uSize`, `uTime`, `uLight` (x, y, strength), `uLightCol`, `uAmbient`, `uWind`
  (px/s, gust 0 to 1, how far it has blown), `uFlash` (x, y, strength), `uDark`; `noise(p)` (512 px, tiles at 1: r and g soft, b ridges, a
  cells), `uVolume` (3D), `hash`, `grain`, `band(x)`. Colours leave premultiplied; alpha 0 with a colour adds light.
- Under a roof nothing of the weather is drawn (`s.roof`); a pass with `inside = true` is, for what befalls the character.
- **Times `s.out`** what belongs outdoors, `band(x)` what may be bright or moves: the left, where the game's text begins, stays the page.
  `dithered()` last on every wide soft light. `s.place.<kind>` is 0 to 1, eased; `s.quality` 1 on mains, less on the battery or
  when the card is slow: fewer steps, fewer things, never another look.
- Something bright of yours makes the iron gleam: `s.sparks.push({ x, y, r, k, color })` in `step`.
- Many small things: `new Quads([4, 3])` with a vertex shader (`passes/heaven.ts`, the stars).
- **The text comes first** (the owner: weather behind the text must not make it hard to read, it shall complement it). The window
  tells how far the text reaches on each row; the sky gives way to a new line in a tenth of a second and comes back over some
  seconds (`reach.ts`). In a shader `text(P)` is 1 behind it and 0 well to the right of it; on the core's side `s.reach.k(x, y)`:
  what you place at random, place where that is 0. Whatever a pass draws behind the text, the engine brings all of it down to one dim, even
  light there, at every moment (a flash too), and takes four fifths away of what comes over it in front. So the richness belongs
  beside the lines, behind the panes, on the iron. `node tools/sky-sheet.mjs` prints what every shot does to the plain, dim, dark green and
  dark blue text and **fails** when a word keeps under three quarters of its contrast on the bare page, or more than a quarter of it is
  covered, or when something lies at large over the panes with more than half. `"line": [500, 1180]` in a shot puts a long line there. Give it your worst moment.

## To look

`node tools/sky-sheet.mjs shots.json out/ --over text.png --sheet 3` (its head says what a shot can be; `text.png`: a picture of
the app after `#weather off`). In the app: `tools/lab-shot.sh`, where `snap <absolute path>` in the steps takes a picture and goes on.
`gl-shim.js` holds the constants, `app/src/map.rs` `gl_functions` the calls there are: one that is not there is `undefined` in the app and works in the browser.

`"film": { "seconds": 12 }` in a shot makes an mp4 of its end, `"costs": true` tells what each pass takes the card.

## The state of it

In: the sky's colours, sunrise and sunset, stars, moon, clouds, rays, the light on the iron, rain, snow, fog, lightning, darkness, the
character's effects. Shared besides: `bits.ts` (small things that fly from an edge), `ledges.ts` (the panes' upper edges and the docks'
sides), `s.air` (the colour of what is in the air). Track `life` has birds, shooting stars, drops on the panes.
