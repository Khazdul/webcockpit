// The light that comes through the air: the sun's rays in a sunrise and a
// sunset, slow and faint ones by day, the moon's now and then. They come
// where the clouds let them. Leaves `rays` (r: how much light there is at a
// place): the iron and the glass gleam by it (rims.ts).

import { type Draw, type Pass, SLOW, STILL } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type SkyState, mix3 } from '../state';
import { TURN_RAY_N, turnBeamOn, turnRayOn, turnReach } from '../../../../src/weather/sunturn';
import { BEAMS, type Beam, rayHash, rayTier, sunBeams, turnFan, turnRayAngle } from '../../../../src/weather/worker/beams';
import { DAY_RAYS, dayRayAngle, pulseStrength } from '../../../../src/weather/worker/daylife';
import { sunMid } from '../../../../src/weather/worker/beams';
import { sst } from '../../../../src/weather/worker/env';

const N = 16;
/** The day's own rays swell for ten seconds and fade for ten: so often no dot but one in two thousand goes by more than one of the screen's 256 steps (check.ts `steps`). */
const SWELL = 5;
const RAYS = `
uniform vec2 uFrom;
uniform vec4 uRay[${N}];      // angle, half its width (radians), strength, softness
uniform vec4 uHow;            // how many, how far they reach (px), the air's own light, have the clouds a say
uniform sampler2D uClouds;
uniform float uPart, uLooks;
void main() {
  vec2 p = P, v = p - uFrom;
  float r = length(v), a = atan(v.y, v.x);
  float l = 0.0;
  // Dust and mist in the light: it moves along the rays, slowly.
  float dust = 0.72 + 0.56 * noise(vec2(a * 1.1, r / uSize.x * 0.35 - uTime * 0.004)).r;
  for (int i = 0; i < int(uHow.x); i++) {
    vec4 q = uRay[i];
    float d = abs(mod(a - q.x + PI, 2.0 * PI) - PI);
    float w = d / q.y;
    if (w > 5.0) continue;
    // A soft wide glow, the body, a thin bright core.
    l += q.z * (0.22 * exp(-w * w * 0.30) + 0.50 * exp(-w * w * 1.3) + 0.42 * exp(-w * w * 9.0) * (1.0 - q.w));
  }
  l *= dust;
  l += uHow.z * (0.6 + 0.6 * noise(vec2(a * 0.55, uTime * 0.003)).r) * exp(-r / uSize.x * 1.6);
  float fall = 1.0 - smoothstep(uHow.y * 0.45, uHow.y, r);
  l *= fall;
  if (uHow.w > 0.0 && l > 0.002) {
    // Back along the ray to the sun: what of it do the clouds hold? Openings in them make rays of their own.
    vec2 st = -v / uLooks; vec2 q = p + st * grain(gl_FragCoord.xy);
    float held = 0.0, open = 0.0, n = 0.0;
    for (float i = 0.0; i < uLooks; i++) {
      vec2 uv = q / uSize / vec2(1.0, uPart); q += st;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
      float c = textureLod(uClouds, uv, 0.0).a; held += c; open += 1.0 - c; n += 1.0;
    }
    if (n > 0.0) { float k = held / n; l *= mix(1.0, pow(1.0 - k, 1.3) * 1.9, uHow.w); }
  }
  o = vec4(sat(l * band(p.x)), 0.0, 0.0, 1.0);
}`;
const LAY = `${SOFT}
uniform sampler2D uRays;
uniform vec3 uCol; uniform float uK;
void main() { float l = soft(uRays, P / uSize).r * uK; l = l / (1.0 + l * 0.8); o = dithered(vec4(uCol * l, l * 0.35)); }`;

export class Rays implements Pass {
  readonly id = 'rays';
  private readonly make = new Program('rays', RAYS, undefined, ['uClouds']);
  private readonly put = new Program('rays laid on', LAY, undefined, ['uRays']);
  private readonly fan = new Float32Array(2);
  private readonly beams: Beam[] = [];
  private readonly ray = new Float32Array(N * 4);
  private pulse = 0;
  private asked = -100;

  event(s: SkyState, name: string): void {
    if (name === 'glimpse') this.asked = s.T;
  }
  step(s: SkyState): void {
    const { T } = s;
    const open = s.out * s.day * (1 - s.grey) * (1 - 0.35 * s.cover) * (1 - 0.6 * s.mix.fog) * (1 - s.spell);
    this.pulse = s.turn || s.turnNear ? 0 : open * (pulseStrength((T / 20) % 1, s.settled.sunU) * 2.2 + 1.1 * sst(0, 4, T - this.asked) * (1 - sst(6, 14, T - this.asked)));
  }
  wants(s: SkyState): number {
    if (s.turn && s.turn.rays + s.turn.glow > 0.004) return SLOW;
    return this.pulse > 0.01 ? (this.pulse > 0.3 ? (s.T - this.asked < 14 ? SLOW : SWELL) : STILL) : 0;
  }
  before(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    const { sun, turn: t, T } = s;
    const R = this.ray;
    let n = 0;
    const put = (a: number, hw: number, k: number, soft: number): void => {
      if (n < N && k > 0.002) R.set([a, hw, k, soft], 4 * n++);
    };
    let reach = Math.hypot(W, H) * 1.3;
    let air = 0;
    if (t) {
      turnFan(sun.psi, sun.x, sun.y, W, H, this.fan);
      const [a0, a1] = [this.fan[0]!, this.fan[1]!];
      const k = t.rays * (1 - 0.6 * s.grey) * (1 - 0.5 * s.mix.fog);
      sunBeams(T, a0, a1, this.beams, sst(-60, -30, t.s));
      for (let i = 0; i < BEAMS; i++) put(this.beams[i]!.a, this.beams[i]!.hw * 2.3, k * this.beams[i]!.k * turnBeamOn(t.kind, i, t.s), 0);
      for (let i = 0; i < TURN_RAY_N; i++) {
        const h = rayHash(i);
        put(turnRayAngle(i, a0, a1, T), 0.012 + 0.016 * h, k * (rayTier(i) === 'm' ? 0.62 : 0.34) * turnRayOn(t.kind, i, t.s) * (0.88 + 0.12 * Math.sin(T * 0.45 + i * 2.1)), 0.65);
      }
      reach *= turnReach(t.kind, t.s);
      air = t.glow * 0.16;
    } else {
      const mid = sunMid(sun.x, sun.y, W, H);
      for (let i = 0; i < DAY_RAYS; i++) put(dayRayAngle(i, mid, T), 0.02 + 0.028 * rayHash(i), this.pulse * (0.35 + 0.65 * rayHash(i + 5)), 0.8);
    }
    const pic = d.picture('rays', 0.25 + 0.11 * s.quality);
    const clouds = d.left.clouds;
    d.into(pic, true);
    d.blend('none');
    this.make.use(d, { uFrom: [sun.x, sun.y], 'uRay[0]': R, uHow: [n, reach, air, clouds ? sst(0.05, 0.5, s.cover) : 0], uPart: clouds ? clouds.h / clouds.k / H : 1, uLooks: Math.round(8 + 10 * s.quality) }, [clouds?.tex ?? d.noise]);
    full(pic);
    d.left.rays = pic;
  }
  back(d: Draw): void {
    const { s } = d;
    if (!d.left.rays) return;
    d.blend('over');
    this.put.use(d, { uCol: mix3(s.sun.color, [1, 0.97, 0.9], s.turn ? 0.12 : 0.4), uK: s.turn ? 0.42 : 0.2 }, [d.left.rays.tex]);
    full(d.to);
  }
}
