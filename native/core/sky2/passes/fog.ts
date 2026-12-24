// Mist and dense fog: banks in three depths that fold into each other and
// roll slowly past, lit from where the light is. A light fog lies low and has
// holes; a dense one closes, and its nearest wisps come before the panes.
// Drawn small, laid on softly.

import { type Draw, type Pass, SLOW } from '../pass';
import { Program, full } from '../gl';
import { SOFT } from '../glsl';
import { type SkyState, mix3, times } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';

const FOG = `
uniform vec4 uHow;      // how much (0.5 light, 1 dense), how far it has rolled, day
uniform vec3 uCol, uDeep;
// One depth: folded twice, so that it curls.
float bank(vec2 q, float t) {
  vec2 a = vec2(noise(q * 0.55 + vec2(t * 0.6, 0.0)).r, noise(q * 0.55 + vec2(0.37, t * 0.45)).g) - 0.5;
  vec2 b = vec2(noise(q * 1.1 + a * 0.55 + vec2(-t * 0.8, 0.2)).g, noise(q * 1.1 + a * 0.55 + vec2(0.6, t * 0.7)).r) - 0.5;
  return noise(q + a * 0.30 + b * 0.16).r * 0.68 + noise(q * 2.3 + b * 0.35 + 0.17).g * 0.32;
}
void main() {
  vec2 p = P, u = p / uSize; float W = uSize.x;
  float k = band(p.x);
  if (k < 0.004) { o = vec4(0.0); return; }
  float dense = smoothstep(0.5, 1.0, uHow.x), some = min(uHow.x * 2.0, 1.0);
  float through = 1.0; vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    // The near ones are larger and go faster.
    float z = float(i), size = 0.62 - 0.17 * z;
    vec2 q = p / W * vec2(size, size * 1.9) + vec2(uHow.y * (0.55 + 0.45 * z), 0.31 * z);
    float n = bank(q, uTime * 0.0045 * (1.0 + 0.4 * z));
    float low = smoothstep(0.02 + 0.10 * z, 0.62, u.y);
    float need = mix(mix(0.62, 0.38, low), mix(0.38, 0.28, low), dense);
    float d = smoothstep(need, need + 0.34, n) * mix(0.50, 0.58, dense) * some;
    d += dense * 0.10;
    // Brighter where it is thin above, deeper in the folds.
    float up = bank(q + vec2(0.0, -0.035), uTime * 0.0045 * (1.0 + 0.4 * z));
    float lit = sat(0.5 + (n - up) * 3.2);
    vec3 e = mix(uDeep, uCol, 0.25 + 0.75 * lit) * mix(0.80, 1.0, z * 0.5);
    float far = length(p - uLight.xy) / W;
    e += uLightCol * uLight.z * 0.30 * exp(-far * 2.6) * (0.5 + 0.5 * lit);
    e += vec3(0.72, 0.8, 1.0) * uFlash.z * 0.38 * exp(-length(p - uFlash.xy) / W * 3.0);
    c = c * (1.0 - d) + e * d; through *= 1.0 - d;
  }
  // It thins out towards the prompt.
  k *= 1.0 - 0.55 * smoothstep(0.72, 1.0, u.y);
  o = vec4(c, 1.0 - through) * k;
}`;
const LAY = `${SOFT}
uniform sampler2D uFog;
uniform vec2 uK;       // how much of it, and only its thickest
void main() { vec4 c = soft(uFog, P / uSize); float k = mix(1.0, smoothstep(0.45, 0.85, c.a), uK.y) * uK.x; o = dithered(c * k); }`;

export class Fog implements Pass {
  readonly id = 'fog';
  private readonly make = new Program('fog', FOG);
  private readonly put = new Program('fog laid on', LAY, undefined, ['uFog']);
  private rolled = 0;

  step(s: SkyState, dt: number): void {
    this.rolled += dt * (0.0032 + 0.000035 * Math.abs(s.wind.v));
  }
  wants(s: SkyState): number {
    return s.mix.fog * s.mix.outdoors > 0.004 ? SLOW : 0;
  }
  before(d: Draw): void {
    const { s } = d;
    const pic = d.picture('fog', lerp(0.12, 0.25, s.quality));
    d.into(pic, true);
    d.blend('none');
    const col = mix3(times(s.air, 0.82), times(s.air, 0.78), s.day);
    this.make.use(d, { uHow: [s.mix.fog * s.mix.outdoors, this.rolled, s.day, 0], uCol: col, uDeep: times(col, 0.56) });
    full(pic);
    d.left.fog = pic;
  }
  back(d: Draw): void {
    if (!d.left.fog) return;
    this.put.use(d, { uK: [0.94, 0] }, [d.left.fog.tex]);
    full(d.to);
  }
  front(d: Draw): boolean {
    const k = sst(0.55, 1, d.s.mix.fog) * d.s.mix.outdoors * 0.13;
    if (!d.left.fog || k < 0.004) return false;
    this.put.use(d, { uK: [k, 1] }, [d.left.fog.tex]);
    full(d.to);
    return true;
  }
}
