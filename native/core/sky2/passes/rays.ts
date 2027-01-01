// The light that comes through the air: the sun's in a sunrise and a sunset,
// and now and then a little by day. No bars laid out one by one: how much
// light goes each way from the sun is an uneven, slowly changing thing, and
// clouds take of it what they hide, so that it comes out between them and
// behind them. Quiet: the text has the word. Leaves `rays` (r: how much light
// there is at a place): the iron and the glass gleam by it (rims.ts).

import { type Draw, type Pass, SLOW } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type SkyState, mix3 } from '../state';
import { turnReach } from '../../../../src/weather/sunturn';
import { pulseStrength } from '../../../../src/weather/worker/daylife';
import { ease, sst } from '../../../../src/weather/worker/env';
import type { Planner } from '../planner';

const RAYS = `
uniform vec2 uFrom;
uniform vec4 uHow;            // how strong, how far they reach (px), the air's own light, have the clouds a say
uniform sampler2D uClouds;
uniform float uPart, uLooks, uWay;
void main() {
  vec2 p = P, v = p - uFrom;
  // (From where the sun stands to the middle is the way they are counted from: no seam, for that is behind it.)
  float r = length(v), a = atan(v.y * cos(uWay) - v.x * sin(uWay), v.x * cos(uWay) + v.y * sin(uWay)), far = r / uSize.x;
  // Broad ones and fine ones in them, each with its own slow change; none is there all the way.
  float wide = noise(vec2(a * 0.42 + 0.1, uTime * 0.0016 + 0.2)).r, body = noise(vec2(a * 1.05 + 0.6, uTime * 0.0023 + far * 0.05)).g;
  float fine = noise(vec2(a * 2.6 - 0.3, uTime * 0.0035 + far * 0.10)).r;
  float l = smoothstep(0.34, 0.86, wide * 0.42 + body * 0.40 + fine * 0.18 + 0.02);
  l = l * l * 1.5 * uHow.x * (0.55 + 0.9 * noise(vec2(a * 0.7 + 0.4, far * 0.45 - uTime * 0.002)).g);
  l += uHow.z * exp(-far * 1.6);
  l *= 1.0 - smoothstep(uHow.y * 0.30, uHow.y, r);
  if (uHow.w > 0.0 && l > 0.002) {
    // Back along the ray to the sun: what of it do the clouds hold? Openings in them make rays of their own.
    vec2 st = -v / uLooks; vec2 q = p + st * grain(gl_FragCoord.xy);
    float open = 0.0, n = 0.0;
    for (float i = 0.0; i < uLooks; i++) {
      vec2 uv = q / uSize / vec2(1.0, uPart); q += st;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
      float c = textureLod(uClouds, uv, 0.0).a; open += (1.0 - c) * (1.0 - c); n += 1.0;
    }
    if (n > 0.0) l *= mix(1.0, smoothstep(0.15, 0.95, open / n) * 1.35, uHow.w);
  }
  o = vec4(sat(l * shown(p)), 0.0, 0.0, 1.0);
}`;
const LAY = `${SOFT}
uniform sampler2D uRays, uClouds;
uniform vec3 uCol; uniform float uK, uPart;
void main() {
  vec2 p = P;
  float l = soft(uRays, p / uSize).r * uK;
  // They come from behind the clouds: before one there is only a breath of them.
  if (uPart > 0.0 && p.y < uSize.y * uPart) l *= 1.0 - 0.85 * textureLod(uClouds, p / uSize / vec2(1.0, uPart), 0.0).a;
  o = dithered(vec4(uCol * l, l * 0.35));
}`;

export class Rays implements Pass {
  readonly id = 'rays';
  private readonly make = new Program('rays', RAYS, undefined, ['uClouds']);
  private readonly put = new Program('rays laid on', LAY, undefined, ['uRays', 'uClouds']);
  private pulse = 0;
  private asked = -100;

  constructor(private readonly plan: Planner) {}

  event(s: SkyState, name: string): void {
    if (name === 'glimpse') this.asked = s.T;
  }
  step(s: SkyState, dt: number): void {
    const { T } = s;
    // (For the dust in them: dust.ts.)
    if (this.plan.has('dust')) this.asked = T;
    const open = s.out * s.day * (1 - s.grey) * (1 - 0.35 * s.cover) * (1 - 0.6 * s.mix.fog) * (1 - s.spell);
    const to = s.turn || s.turnNear ? 0 : open * (pulseStrength((T / 20) % 1, s.settled.sunU) * 2.2 + 1.1 * sst(0, 4, T - this.asked) * (1 - sst(6, 14, T - this.asked)));
    // (It never begins in the middle of a swell.)
    this.pulse = s.turn ? 0 : ease(this.pulse, to, dt, 2);
  }
  wants(s: SkyState): number {
    return (s.turn && s.turn.rays + s.turn.glow > 0.004) || this.pulse > 0.004 ? SLOW : 0;
  }
  before(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    const { sun, turn: t } = s;
    const k = t ? t.rays * (1 - 0.6 * s.grey) * (1 - 0.5 * s.mix.fog) : this.pulse;
    const pic = d.picture('rays', 0.25 + 0.11 * s.quality);
    const clouds = d.left.clouds;
    d.into(pic, true);
    d.blend('none');
    this.make.use(d, {
      uFrom: [sun.x, sun.y], uWay: Math.atan2(H * 0.5 - sun.y, W * 0.5 - sun.x), uHow: [k, Math.hypot(W, H) * 1.3 * (t ? turnReach(t.kind, t.s) : 1), t ? t.glow * 0.14 : 0, clouds ? sst(0.05, 0.5, s.cover) : 0],
      uPart: clouds ? clouds.h / clouds.k / H : 1, uLooks: Math.round(10 + 12 * s.quality),
    }, [clouds?.tex ?? d.noise]);
    full(pic);
    d.left.rays = pic;
  }
  back(d: Draw): void {
    const { s } = d;
    const { rays, clouds } = d.left;
    if (!rays) return;
    d.blend('over');
    this.put.use(d, { uCol: mix3(s.sun.color, [1, 0.97, 0.9], s.turn ? 0.25 : 0.4), uK: s.turn ? (s.turn.kind === 'rise' ? 0.13 : 0.17) : 0.13, uPart: clouds ? clouds.h / clouds.k / s.geom.H : 0 }, [rays.tex, clouds?.tex ?? d.noise]);
    full(d.to);
  }
}
