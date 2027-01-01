// The evening star, whom the Elves call Eärendil: seldom, low in a clear dusk
// or dawn (planner.ts), and gone in two minutes.

import { type Draw, type Pass } from '../pass';
import { full, later } from '../gl';
import type { SkyState } from '../state';
import { sst } from '../../../../src/weather/worker/env';
import type { Planner } from '../planner';
import { spot } from '../clear';

const STAR = `
uniform vec4 uAt;    // where, how bright, how large
uniform vec3 uCol;
void main() {
  vec2 d = P - uAt.xy; float r = length(d), z = uAt.w;
  // It breathes, never twice alike: a slow swell and a quicker shiver in it; each of its rays has a life of its own.
  float slow = noise(vec2(uTime * 0.021, 0.13)).r, quick = noise(vec2(uTime * 0.11, 0.57)).g;
  float tw = 0.62 + 0.62 * smoothstep(0.25, 0.75, slow) + 0.30 * (quick - 0.5);
  vec4 own = 0.35 + 1.1 * vec4(noise(vec2(uTime * 0.034, 0.31)).r, noise(vec2(uTime * 0.029, 0.71)).g, noise(vec2(uTime * 0.041, 0.91)).r, noise(vec2(uTime * 0.037, 0.05)).g);
  float a = atan(d.y, d.x), core = exp(-r * r / (2.2 * z * z));
  // Fine rays that turn very slowly, as through wet lashes.
  float side = mix(own.x, own.y, step(0.0, d.x)) * step(abs(d.y), abs(d.x)) + mix(own.z, own.w, step(0.0, d.y)) * step(abs(d.x), abs(d.y));
  float ray = pow(abs(cos(a * 2.0)), 260.0) * exp(-r / (9.0 * z * side)) * 0.8 + 0.30 * pow(abs(cos(a * 2.0 + 0.785)), 300.0) * exp(-r / (5.0 * z));
  float fine = pow(abs(cos(a * 7.0 + uTime * 0.05)), 30.0) * exp(-r / (5.5 * z)) * 0.22;
  float halo = exp(-r / (9.0 * z)) * 0.22 + exp(-r / (46.0 * z)) * 0.055;
  vec3 c = vec3(1.0) * core * (0.95 + 0.35 * tw) + uCol * (ray * 0.55 + fine + halo) * tw;
  c *= uAt.z * held(P) * smoothstep(150.0 * z, 60.0 * z, r);
  o = dithered(vec4(c, luma(c) * 0.5));
}`;
/** So long it is there, s; how large it is. */
const LASTS = 130;
const SIZE = 1.5;

export class Star implements Pass {
  readonly id = 'star';
  private on: { t: number; a: number; b: number; at: readonly [number, number] | null; laid: number } | null = null;
  private readonly prog = later('star', STAR);
  constructor(private readonly plan: Planner) {}

  step(s: SkyState, dt: number): void {
    if (this.plan.has('star')) this.on = { t: 0, a: Math.random(), b: Math.random(), at: null, laid: -1 };
    if (this.on && ((this.on.t += dt) > LASTS || s.out < 0.02)) this.on = null;
  }
  wants(): number {
    return this.on ? 12 : 0;
  }
  back(d: Draw): void {
    const { s } = d;
    const { on } = this;
    const p = this.prog.get();
    if (!on || !p) return;
    const { H } = s.geom;
    const k = sst(0, 14, on.t) * (1 - sst(LASTS - 18, LASTS, on.t)) * (1 - 0.85 * s.cover) * (1 - s.mix.fog) * s.out;
    if (k < 0.004) return;
    // (In the free sky, and where the map does not hide it: looked for once, or it would jump when a line of the game's comes.)
    if (on.laid !== s.laid) [on.at, on.laid] = [spot(s, 0.35 + 0.4 * on.a, H * (0.30 + 0.05 * on.b), 24 * SIZE), s.laid];
    if (!on.at) return;
    const [x, y] = [on.at[0], on.at[1] - on.t * 0.22];
    d.blend('over');
    p.use(d, { uAt: [x, y, k, SIZE], uCol: [0.78, 0.88, 1] });
    full(d.to, [x - 150 * SIZE, y - 150 * SIZE, 300 * SIZE, 300 * SIZE]);
  }
}
