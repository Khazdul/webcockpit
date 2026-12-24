// Northern lights: curtains that hang in the sky over a hundred miles of air,
// folded by a slow wind, with rays that run along them. They come up over
// half a minute, stay some minutes, surge now and then, and sink away.

import { type Draw, type Pass, SLOW } from '../pass';
import { full, later } from '../gl';
import { SOFT } from '../glsl';
import type { SkyState } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';
import type { Life } from '../life/life';

const MARCH = `
uniform vec4 uHow;     // how much there is, the time of its own, the steps, a surge
uniform vec2 uOwn;     // of this one
// Where a curtain runs, seen from above: a long slow curve with folds in it.
float fold(float x, float t, float i) {
  float f = (noise(vec2(x * 0.045 + i * 0.37 + uOwn.x, t * 0.0035 + i * 0.21)).r - 0.5) * 3.4;
  f += (noise(vec2(x * 0.16 + i * 0.7, t * 0.009 + uOwn.y)).g - 0.5) * 1.05;
  return f + sin(x * 1.7 + t * 0.16 + i * 2.0) * 0.14;
}
void main() {
  vec2 p = P;
  float k = mix(0.015, 1.0, band(p.x)) * (1.0 - smoothstep(0.44, 0.62, p.y / uSize.y));
  if (k < 0.004) { o = vec4(0.0); return; }
  vec3 dir = normalize(vec3((p.x - uSize.x * 0.62) / (uSize.x * 0.62), (uSize.y * 0.60 - p.y) / (uSize.x * 0.62), 1.0));
  float t = uHow.y, n = uHow.z;
  vec3 c = vec3(0.0);
  float j = grain(gl_FragCoord.xy);
  for (float i = 0.0; i < n; i++) {
    float a = (i + j) / n; a = a * a * 0.55 + a * 0.45;       // up along the rays, closer below where the edge is sharp
    float h = 1.0 + a * 1.75;
    vec3 q = dir * (h / max(dir.y, 0.05));
    float far = smoothstep(14.0, 4.5, q.z);
    if (far <= 0.0) continue;
    for (float s = 0.0; s < 3.0; s++) {
      float d = q.z - 2.3 - s * 1.7 - fold(q.x, t, s);
      float w = 0.10 + 0.10 * a + 0.05 * s;
      float sheet = exp(-d * d / (w * w));
      if (sheet < 0.01) continue;
      // Rays: they stand along the field, and run sideways through the curtain.
      float x = q.x + fold(q.x, t, s) * 0.35;
      float ray = noise(vec2(x * 0.42 + t * 0.012 * (s - 0.8), s * 0.3 + t * 0.004)).r * 0.65 + noise(vec2(x * 1.35 - t * 0.02, s * 0.5 + 0.2)).g * 0.45;
      ray = smoothstep(0.30, 0.86, ray);
      float part = smoothstep(0.28, 0.62, noise(vec2(x * 0.07 - t * 0.004, s * 0.41 + uOwn.y + t * 0.0016)).g);
      float tall = mix(0.30, 1.0, ray);
      float up = smoothstep(0.0, 0.05, a) * exp(-a / (0.10 + 0.34 * tall));
      float surge = 1.0 + 1.6 * uHow.w * exp(-pow(fract(x * 0.05 - t * 0.055) - 0.5, 2.0) * 30.0);
      float l = sheet * up * (0.30 + 1.0 * ray) * part * far * surge * (1.0 - 0.22 * s);
      vec3 hue = mix(vec3(0.16, 1.0, 0.50), vec3(0.12, 0.70, 0.72), smoothstep(0.10, 0.42, a));
      hue = mix(hue, vec3(0.46, 0.24, 0.90), smoothstep(0.30, 0.80, a));
      hue += vec3(0.85, 0.12, 0.42) * smoothstep(0.075, 0.0, a) * (0.35 + 0.9 * uHow.w);
      c += hue * l;
    }
  }
  c *= 17.0 / n * k * uHow.x;
  // The air round it is lit too, a little.
  c = c / (1.0 + luma(c) * 0.85);
  o = vec4(c, 1.0);
}`;
const LAY = `${SOFT}
uniform sampler2D uLights;
uniform float uK;
void main() { vec3 c = soft(uLights, P / uSize).rgb * uK; o = dithered(vec4(c, luma(c) * 0.4)); }`;

export class Aurora implements Pass {
  readonly id = 'aurora';
  private readonly march = later('northern lights', MARCH);
  private readonly put = later('northern lights laid on', LAY.replace('P / uSize', 'P / uSize / vec2(1.0, 0.7)'), undefined, ['uLights']);
  private t = -1;
  private life_ = 0;
  private surge = 0;
  private surgeAt = 0;
  private own: [number, number] = [0, 0];
  private k = 0;
  constructor(private readonly life: Life) {}

  step(s: SkyState, dt: number): void {
    if (this.life.has('aurora')) {
      if (this.t < 0) this.own = [Math.random() * 10, Math.random() * 10];
      [this.t, this.life_, this.surgeAt] = [Math.max(0, this.t), Math.max(0, this.t) + 170 + 130 * Math.random(), Math.max(0, this.t) + 38];
    }
    if (this.t < 0) return;
    this.t += dt;
    const { t } = this;
    if (t > this.surgeAt + 26) this.surgeAt = t + 25 + 50 * Math.random();
    this.surge = sst(0, 7, t - this.surgeAt) * (1 - sst(11, 25, t - this.surgeAt));
    const comes = sst(0, 26, t) * (1 - sst(this.life_ - 40, this.life_, t));
    const breathes = 0.72 + 0.16 * Math.sin(t * 0.11) + 0.12 * Math.sin(t * 0.043 + 1) + 0.35 * this.surge;
    this.k = comes * breathes * s.out * (s.dark + s.moonlit * (1 - 0.6 * s.moon.phase)) * s.stars * (1 - 0.8 * sst(0.3, 0.9, s.cover)) * (1 - 0.8 * s.mix.fog) * (1 - s.spell);
    if (t > this.life_) this.t = -1;
    else if (this.k > 0.02) {
      const { W, H } = s.geom;
      s.sparks.push({ x: W * (0.76 + 0.1 * Math.sin(t * 0.05)), y: H * 0.1, r: W * 0.3, k: 0.2 * this.k, color: [0.3, 1, 0.62] });
    }
  }
  wants(): number {
    return this.t >= 0 && this.k > 0.003 ? SLOW : 0;
  }
  before(d: Draw): void {
    const march = this.march.get();
    if (!march) return;
    const pic = d.picture('aurora', lerp(0.14, 0.24, d.s.quality), 0.7);
    d.into(pic, true);
    d.blend('none');
    march.use(d, { uHow: [Math.min(1.3, this.k), this.t, Math.round(lerp(16, 30, d.s.quality)), this.surge], uOwn: this.own });
    full(pic);
    d.left.aurora = pic;
  }
  back(d: Draw): void {
    const pic = d.left.aurora;
    const put = this.put.get();
    if (!pic || !put) return;
    d.blend('over');
    put.use(d, { uK: 0.62 }, [pic.tex]);
    full(d.to, [0, 0, d.s.geom.W, d.s.geom.H * 0.7]);
  }
}
