// Where a land stands in the window, and how much of it shows: it is drawn as if the window were its own (air.ts,
// woods.ts, deep.ts), into a picture, and that is laid here. What is best in it, the church, the summit, the lone
// tree, comes to the free strip between the game's lines and the panes; and it shows where nothing is written, by
// how far the lines reach just now, not by how far one of 80 letters would.

import { type Draw } from '../../pass';
import { Program, full } from '../../gl';
import { MOST } from '../../glsl';
import { type SkyState, times } from '../../state';
import { clamp, lerp } from '../../../../../src/weather/worker/env';
import type { Which } from './which';

/** What is best in each land: so far from its right edge, px of a window 1440 high. */
export const BEST: Readonly<Record<Which, number>> = { town: 292, foul: 300, elven: 300, shire: 300, heights: 330, wood: 400, water: 300, field: 372, mirkwood: 640, lightwood: 380, under: 500 };
/** How light a land may be where nothing is written (its colour's square), and behind the panes, which let a tenth of it through or less. */
const OPEN = 0.095, PANES = 0.2;

const LAY = `
uniform sampler2D uScene;
uniform vec3 uPut;          // how far it is moved: to the left and up, px; does it fill the window (under water)
uniform vec2 uGain;         // more light where nothing is written; how much of the light there is, on the way in or out at a door
void main() {
  float b = open(P), much = max(b, band(P.x));
  if (max(much, uPut.z) < 0.004) { o = vec4(0.0); return; }
  vec2 q = P + uPut.xy;
  vec4 c = textureLod(uScene, min(q, uSize) / uSize, 0.0);
  // Behind the panes, past its own right edge, it goes on with what it has far to the left, that is nowhere else in the window; the one goes over into the other behind them.
  float over = clamp(uSize.x - uPut.x - uText.y, 40.0, 200.0), next = uPut.x > 0.0 ? smoothstep(uSize.x - over, uSize.x, q.x) : 0.0;
  if (next > 0.0) c = mix(c, textureLod(uScene, vec2(q.x - 0.72 * uSize.x, min(q.y, uSize.y)) / uSize, 0.0), next);
  if (max(c.a, max(c.r, max(c.g, c.b))) < 0.002) { o = vec4(0.0); return; }
  // (Squares for the light: near enough, and it is asked of every dot.)
  float pane = smoothstep(0.0, 60.0, P.x - uText.y), most = mix(${MOST.lines}, mix(${OPEN}, ${PANES}, pane), b); vec3 l = c.rgb * c.rgb * mix(0.2, uGain.x * (1.0 + 1.6 * pane), b);
  c.rgb = sqrt(l * most / (most + luma(l)));
  o = dithered(vec4(c.rgb * uGain.y * mix(uPut.z * 0.10, 1.0, much), c.a * max(much, uPut.z)));
}`;

/** (A zone's picture says itself what is best in it, px as in BEST.)
 *  How far a land is moved to the left, px, when its best is to stand at `at` and the panes begin at `end`: never so far that its own right edge comes out from behind them. */
export const moved = (which: Which | number, W: number, H: number, at: number, end: number): number => {
  const best = typeof which === 'number' ? which : BEST[which];
  return clamp(W - (best * H) / 1440 - Math.max(at, end - ((best - 130) * H) / 1440), 0, W * 0.45);
};
/** Where the panes begin, or the window ends. */
export const endAt = ({ geom: { W, out } }: SkyState): number => (out.x + out.w > W * 0.4 ? Math.min(W, out.x + out.w) : W);
/** The place for it: in the middle of what is free beside lines of 80, but by the panes when that is wide or hardly there. */
export function bestAt(s: SkyState): number {
  const { H, out, cell } = s.geom, u = H / 1440;
  return endAt(s) - clamp((endAt(s) - out.x - 82 * cell.w) / 2, 150 * u, 320 * u);
}

/** Behind nothing: a land is drawn whole, whoever draws it, and what is to be dark of it is made so when it is laid. */
const BARE = { uBand: 0, uClear: 0, uText: [-1e6, -1e6], 'uReach[0]': new Float32Array(64), 'uCalm[0]': new Float32Array(64) };

/** It glides to where it is to be when a pane is moved: no jump. */
export class Glide {
  now = -1;
  speed = 0;
  step(to: number, dt: number, seen: boolean): void {
    if (this.now < 0 || !seen) return void ([this.now, this.speed] = [to, 0]);
    const w = 2.6, t = Math.min(dt, 0.1), x = this.now - to, k = Math.exp(-w * t), v = this.speed + w * x;
    this.now = to + (x + v * t) * k;
    this.speed = (this.speed - w * v * t) * k;
    if (Math.abs(this.now - to) < 0.05 && Math.abs(this.speed) < 0.5) [this.now, this.speed] = [to, 0];
  }
  /** Pictures a second it needs: none of its steps is over half a px, as far as that goes. */
  get fps(): number {
    return Math.min(60, Math.abs(this.speed) * 2);
  }
}

export class Lay {
  private readonly prog = new Program('a land is laid', LAY, undefined, ['uScene']);
  private readonly at = new Glide();
  private readonly end = new Glide();
  get fps(): number {
    return Math.max(this.at.fps, this.end.fps);
  }

  step(s: SkyState, dt: number, seen: boolean): void {
    this.at.step(bestAt(s), dt, seen);
    this.end.step(endAt(s), dt, seen);
  }
  /** `draw` puts the land into a picture of its own; it begins at the height `top` (part of it), but `above` that there is something between these x, px. */
  one(d: Draw, which: Which | number, top: number, above: readonly (readonly [number, number])[], draw: () => void): void {
    const { s, values, to } = d;
    const { W, H, protect } = s.geom;
    // (Whole px when it stands, or it would be a little blurred.)
    const k = to.k, fine = this.at.speed || this.end.speed ? 1e3 : k, x = Math.round(moved(which, W, H, this.at.now, this.end.now) * fine) / fine;
    // (Its foot stands on the rows below, that are kept clear.)
    const up = Math.round(clamp(H - (protect.fadeTop + protect.solidTop) / 2, 0, H * 0.08) * k) / k;
    // (To the left of the first of its own places nobody looks: that is not drawn.)
    const x0 = which === 'under' ? 0 : 0.34 * s.band, from = x > 0 ? Math.min(x0 + x, Math.max(0, 0.28 * W - 202)) : x0;
    const whole = d.picture('land laid', 1), scene = { ...whole, only: [from, 0, W - from, H] as const };
    d.into(scene, true);
    // (Lit as out of doors: what a door takes of the light it takes of the picture, as of the sky, its lamps too.)
    const shut = which === 'under' ? 1 : Math.max(s.lit, 1e-3), light = { ...s.light, x: s.light.x + x, k: s.light.k / shut };
    d.s = Object.create(s, { light: { value: light }, ambient: { value: times(s.ambient, 1 / shut) }, ...(which === 'under' ? {} : { out: { value: 1 } }), band: { value: 0 } }) as SkyState;
    d.values = { ...values, ...BARE, uLight: [light.x, light.y, light.k] };
    d.blend('over');
    // (A program that the driver refuses throws here, at every picture: what comes after draws with the sky's own again.)
    try {
      draw();
    } finally {
      [d.s, d.values] = [s, values];
      d.into(to);
    }
    d.blend('over');
    this.prog.use(d, { uPut: [x, up, which === 'under' ? 1 : 0], uGain: [lerp(2.7, 1.3, s.day), which === 'under' ? 1 : s.out] }, [scene.tex]);
    const y0 = Math.max(0, Math.floor(H * top - up));
    full(to, [x0, y0, W - x0, H - y0]);
    for (const [a, b] of above) full(to, [Math.max(x0, a - x), 0, b - Math.max(x0 + x, a), y0]);
  }
}
