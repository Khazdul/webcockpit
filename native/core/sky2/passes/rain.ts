// Rain, few and fine: single thin drops in six depths, each with a speed, a
// length, a light and a lean of its own. The near ones are seldom and fall
// from above the window; the farther off, the more, the smaller, slower and
// fainter, and the lower they begin: at the feet of the clouds that stand
// there, whose light they have. A downpour is more of the same drops.
//
// Every drop is a quad (what they cover is all that the card has to do), and
// its whole way follows from its number and the clock: nothing is kept for it
// but what the wind and the rain have been lately (`Past`, `Lately`). So a drop
// always moves the way it is drawn, and once it falls it falls to the end: the
// rain begins from above, and the last drops are gone when they are down.
//
// It falls straight down. Each drop has the least lean of its own, as many to
// one side as to the other: when all of them leaned one way it looked unnatural
// (the owner). Only a gust leans them together, hardly seen and soon over.

import { type Draw, FALL, type Pass } from '../pass';
import { Program, Quads } from '../gl';
import { EVERY, Lately } from '../lately';
import { type SkyState, times } from '../state';
import { sst } from '../../../../src/weather/worker/env';

/** How far off (1: nearest), how many in a downpour (in a window of 2560x1440), how strong, half its width (px). */
const DEPTHS = [
  [1.0, 56, 0.27, 0.80],
  [1.65, 340, 0.36, 0.58],
  [2.7, 1100, 0.36, 0.48],
  [4.3, 2500, 0.30, 0.42],
  [6.6, 5600, 0.28, 0.38],
  [9.5, 8500, 0.24, 0.36],
] as const;
/** The nearest: px a second; a drop is drawn as long as it falls in so many seconds (the far ones longer: too short they are specks). */
const SPEED = 1500;
const LONG_S = 0.056;
/** The clock of the fall begins anew after so many seconds; every drop has fallen a whole number of times by then. */
const AGAIN = 256;
/** What the wind has been lately: so many moments, so far apart, s. */
const PAST = 32;
const APART = 0.19;
/** How far it leans, px sideways a px down: a drop of its own, to either side at the most; all of them in the hardest gust. */
const [OWN, GUST] = [0.045, 0.035];
/** So far outside the window on each side, in its heights, drops fall that lean into it. */
const BESIDE = 0.05;

const DROP_V = `
layout(location=0) in vec4 aOwn;    // its seed, how far off, its rank (the first come in the lightest rain), falls in ${AGAIN} s
layout(location=1) in vec4 aHow;    // strength, half its width, how long (px), px a second
uniform vec4 uPast[${PAST}];        // so long ago: how far the lean has carried since then (s), the lean, how much rain (at the moments of lately.ts)
uniform vec4 uFall;                 // the clock of the fall, its pace, how much of the window the clouds' picture has (0: there is none), by day
uniform vec3 uCol;
uniform vec2 uHaze;                 // how thick the fog is; what an age has added when the rain's moments are asked, s
uniform sampler2D uClouds;
out vec2 q; flat out vec4 c;
vec2 past(float ago) { float i = clamp(ago / ${APART}, 0.0, ${PAST - 1}.0 - 0.001); int k = int(i); return mix(uPast[k].xy, uPast[k + 1].xy, fract(i)); }
float fell(float age) { float i = clamp((age + uHaze.y) / ${EVERY}, 0.0, ${PAST - 1}.0 - 0.001); int k = int(i); return mix(uPast[k].z, uPast[k + 1].z, fract(i)); }
void main() {
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1); c = vec4(0.0);
  gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
  float z = aOwn.y, far = sat((z - 1.0) / 5.6);
  float n = aOwn.x + uFall.x * aOwn.w / ${AGAIN}.0, id = mod(floor(n), aOwn.w), u = fract(n);
  vec2 h = hash2(vec2(id * 1.37 + 5.0, aOwn.x * 977.0)), g = hash2(vec2(id * 2.11 + 1.0, aOwn.x * 613.0 + 7.0));
  float span = ${AGAIN}.0 / aOwn.w * aHow.w;     // px from its beginning to its end
  float age = u * ${AGAIN}.0 / aOwn.w / uFall.y;
  float x0 = mix(-${BESIDE} * uSize.y, uSize.x + ${BESIDE} * uSize.y, h.x);
  float born = uTime - age;
  // The rain is in showers, the clearer the farther off, and they go with the clouds.
  float shower = noise(vec2(x0 * 0.00034 + born * 0.0035 + z * 0.37, born * 0.0016 + z * 0.21)).r;
  float dense = mix(1.0, mix(0.25, 1.35, smoothstep(0.34, 0.64, shower)), 0.45 + 0.55 * far);
  // A gust comes over the land from the right: to each place, and each depth, in its time, and nowhere as hard as beside.
  float late = 1.25 * sat(1.0 - x0 / uSize.x) + 0.45 * far;
  float hard = mix(0.65, 1.30, noise(vec2(x0 * 0.0006 + z * 0.3, born * 0.03)).g);
  vec2 then = past(late + age), at = past(late);
  float there = smoothstep(aOwn.z, aOwn.z + 0.05, fell(age) * dense);
  if (there <= 0.0) return;
  float own = (g.x + h.y - 1.0) * ${OWN};
  float v = aHow.w * uFall.y;
  float lean = at.y * hard + own;
  float x = x0 + ((then.x - at.x) * hard + age * own) * v;
  // The feet of the clouds: over the window for the near ones, low down for the far.
  float foot = (mix(-0.07, 0.40, pow(far, 0.8)) - 0.24 * far * g.y * g.y) * uSize.y + (noise(vec2(x0 * 0.00045 - born * 0.002, z * 0.13)).g - 0.5) * 0.26 * far * uSize.y;
  float y = foot + u * span;
  float k = shown(vec2(x, y)) * there * aHow.x * mix(0.55 + 0.2 * far, 1.15, g.y * g.y + 0.3 * h.y);
  // Far off each is gone at a height of its own, here sooner and there later: low down they thin out one by one, in wide soft patches.
  float wide = noise(vec2(x0 * 0.00055 - born * 0.004 + z * 0.02, born * 0.006 + 0.4)).r;
  float ends = mix(0.52, 0.86, h.y) + 0.60 * (wide - 0.5) - 0.05 * (1.0 - uFall.w);
  k *= mix(1.0, 1.0 - smoothstep(ends - 0.10, ends + 0.03, y / uSize.y), sat(far * 3.5));
  // It comes out of the cloud, and far off it is gone in the haze before it is down.
  k *= mix(1.0, smoothstep(0.0, 0.26, u), min(1.0, far * 4.0)) * mix(1.0, 1.0 - smoothstep(0.55, 1.0, u), min(1.0, far * 3.0));
  // (Below the clouds it is dark, and there is little light for any of them.)
  k *= 1.0 - (0.35 + 0.35 * far) * smoothstep(0.52, 0.85, y / uSize.y) * mix(1.0, 0.8, uFall.w);
  // (In fog the far ones are gone first.)
  k *= 1.0 - uHaze.x * (0.20 + 0.65 * far);
  if (k < 0.003) return;
  float len = aHow.z * mix(0.8, 1.25, h.y), w = max(aHow.y, 0.62 / uScale);
  k *= aHow.y / w;
  vec2 dir = normalize(vec2(lean, 1.0)), side = vec2(-dir.y, dir.x);
  vec2 p = vec2(x, y) - dir * len * (1.0 - q.y) + side * (q.x * 2.0 - 1.0) * (w * 2.4);
  // The light of the clouds behind it: bright before a bright one, all but gone before a dark one.
  float lit = step(0.01, uFall.z);
  vec3 sky = textureLod(uClouds, clamp(vec2(x, (y - len) * 0.8) / (uSize * vec2(1.0, max(uFall.z, 0.1))), 0.0, 1.0), 0.0).rgb * uFall.z;
  float l = luma(sky);
  vec3 col = mix(uCol * mix(1.0, 0.45 + 1.7 * l, 0.75 * uFall.w * lit), sky * 1.75 + uCol * mix(0.38, 0.24, uFall.w), 0.30 + 0.55 * far);
  vec2 a = vec2(x, y);
  col *= 1.0 + 0.8 * uLight.z * exp(-length(a - uLight.xy) / uSize.x * 3.5);
  col += vec3(0.7, 0.8, 1.0) * uFlash.z * 0.8 * exp(-length(a - uFlash.xy) / uSize.x * 2.0);
  c = vec4(col, 0.6) * k;
  gl_Position = vec4(p / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const DROP = `
in vec2 q; flat in vec4 c;
void main() {
  // Thin at both its ends, fullest towards the lower one.
  float x = (q.x * 2.0 - 1.0) * 2.4, y = q.y;
  o = c * exp(-x * x) * y * smoothstep(1.0, 0.86, y) * 1.25;
}`;

/** What the wind has been: a moment of each step, the newest last. */
interface Past {
  t: number;
  /** The lean over time, s. */
  way: number;
  lean: number;
}

export class Rain implements Pass {
  readonly id = 'rain';
  private readonly prog = new Program('rain', DROP, DROP_V, ['uClouds']);
  private readonly drops = new Quads([4, 4], 24576);
  private size = '';
  private past: Past[] = [];
  private readonly rained = new Lately();
  private readonly given = new Float32Array(PAST * 4);
  private fall = 0;
  private pace = 1;
  /** How much rain there is now, 0 to 1. */
  private much = 0;
  private gust = 0;
  private lean = 0;
  private jump = false;

  event(_: SkyState, name: string): void {
    if (name === 'jump') this.jump = true;
  }
  lay(s: SkyState): void {
    const { W, H } = s.geom;
    if (this.size === `${W} ${H}`) return;
    this.size = `${W} ${H}`;
    this.drops.clear();
    // (Always the same drops: an even spread of numbers, no dice.)
    let n = 0;
    const next = (k: number): number => ((n * k) % 1 + 1) % 1;
    for (const [z, many, a, r] of DEPTHS) {
      const all = Math.round((many * (W + 2 * BESIDE * H) * H) / (2990 * 1440));
      for (let i = 0; i < all; i++) {
        n++;
        const own = z * (0.88 + 0.26 * next(0.7548776662));
        const v = (SPEED / own) * (0.9 + 0.2 * next(0.5698402909));
        const far = Math.min(1, (own - 1) / 5.6);
        const way = H * (1.12 - 0.70 * Math.max(0, far) ** 0.7);
        const falls = Math.max(1, Math.round((AGAIN * v) / way));
        this.drops.push(next(0.6180339887), own, ((i + 0.5) / all) * 0.95, falls, a, r, v * LONG_S * (1 + 0.9 * Math.max(0, far)), (way * falls) / AGAIN);
      }
    }
  }
  step(s: SkyState, dt: number): void {
    const m = s.mix;
    const to = m.rain * (0.42 + 0.58 * m.heavy);
    const jump = this.jump || !this.past.length;
    // It thickens over some seconds; the last drops fall out quicker.
    if (this.jump) this.much = to;
    else this.much += (to - this.much) * (1 - Math.exp(-dt / (to > this.much ? 1.4 : 1.7)));
    if (this.much < 0.002 && to === 0) this.much = 0;
    this.pace = 1 + 0.12 * m.heavy;
    this.fall = (this.fall + dt * this.pace) % AGAIN;
    this.gust += (s.wind.gust - this.gust) * (1 - Math.exp(-dt / 0.5));
    // (The wind goes to the left here, as the clouds do.)
    this.lean = -GUST * this.gust * (0.55 + 0.45 * m.heavy);
    const last = this.past.at(-1);
    if (jump) this.past = [{ t: s.T - PAST * APART, way: -PAST * APART * this.lean, lean: this.lean }, { t: s.T, way: 0, lean: this.lean }];
    else if (last) this.past.push({ t: s.T, way: last.way + (dt * (this.lean + last.lean)) / 2, lean: this.lean });
    this.rained.step(dt, this.much);
    if (jump) this.rained.kept.fill(this.much);
    this.jump = false;
    while (this.past.length > 2 && this.past[1]!.t < s.T - PAST * APART) this.past.shift();
  }
  wants(): number {
    return this.much > 0.004 || this.rained.kept.subarray(0, PAST).some((v) => v > 0.02) ? FALL : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    const { past, given } = this;
    const now = past.at(-1)!;
    let at = past.length - 1;
    for (let i = 0; i < PAST; i++) {
      const t = now.t - i * APART;
      while (at > 1 && past[at - 1]!.t > t) at--;
      const [a, b] = [past[Math.max(0, at - 1)]!, past[at]!];
      const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
      given.set([a.way + (b.way - a.way) * k - now.way, a.lean + (b.lean - a.lean) * k, this.rained.kept[i]!, 0], i * 4);
    }
    const clouds = d.left.clouds;
    this.prog.use(d, { 'uPast[0]': given, uHaze: [Math.min(1, s.mix.fog), this.rained.lead], uFall: [this.fall, this.pace, clouds ? clouds.h / clouds.k / s.geom.H : 0, sst(0, 1, s.day)], uCol: times(s.air, (1.35 - 0.35 * s.day) * (1 + 0.35 * s.mix.heavy * (1 - s.day)) * s.out) }, [clouds?.tex ?? d.noise]);
    this.drops.draw();
  }
}
