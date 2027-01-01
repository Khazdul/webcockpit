// Northern lights, far off and faint: one curtain with a slow fold in it, two
// fainter ones behind it, with soft rays standing in them. They come up over half a
// minute, stay some minutes, swell now and then, and sink away.
//
// Each curtain is a strip of the sky, from its foot up, along a line on the
// ground that bends in space: where it runs away from us the curtain is seen
// from its side, in a fold. No steps through the air, no grain.

import { type Draw, type Pass, SLOW } from '../pass';
import { Quads, full, later } from '../gl';
import { SOFT } from '../glsl';
import type { SkyState } from '../state';
import { sst } from '../../../../src/weather/worker/env';
import type { Planner } from '../planner';
import { openSky } from '../clear';
import { milkyAt } from './heaven';

/** How many hang behind each other, and in how many steps each bends. */
const CURTAINS = 3;
const STEPS = 200;
const CURTAIN = `
layout(location=0) in vec2 aStep;   // which curtain (0: the near one, with the fold), which step along it
uniform vec2 uHow;     // the time of its own, a surge
uniform vec2 uOwn;     // of this one
uniform float uFold;   // where along it the fold is
out vec4 q;            // over its foot, along it, how far it is turned to us, how wide it lies there
flat out float nth;
const float STEPS = ${STEPS}.0;
// The line it hangs over: the direction one looks in (a), how far away it is there.
vec2 line(float s, float i, float t) {
  float side = uOwn.y < 5.0 ? 1.0 : -1.0, p = uOwn.x * 6.283 + i * 2.1;
  if (i < 0.5) {
    // One slow fold, that wanders and opens and closes: there the curtain runs away from us, and is seen from its side.
    // (It never turns quite back on itself: that is a hard edge from the foot to the top.)
    float at = s - uFold - 0.20 * sin(t * 0.021 + p), near = exp(-at * at / 1.1);
    float turn = at * 2.7 + 0.35 * sin(t * 0.033 + p);
    return vec2(s / 3.6 - near * (0.064 + 0.012 * sin(t * 0.047 + p * 2.0)) * sin(turn),
      3.4 - 0.16 * side * s - side * near * (0.74 + 0.16 * sin(t * 0.040 + p)) * sin(turn * 0.86) + 0.16 * sin(s * 1.7 - t * 0.030 + p));
  }
  return vec2(s / 3.6, 4.2 + 1.2 * i + 0.30 * side * s * (i - 1.4) + 0.42 * sin(s * 1.5 + t * 0.023 + p) + 0.12 * sin(s * 3.7 - t * 0.031 + p * 2.0));
}
void main() {
  float i = aStep.x, t = uHow.x, f = uSize.x * 0.62, high = float(gl_VertexID >> 1);
  float s = mix(-2.6, 3.4, (aStep.y + float(gl_VertexID & 1)) / STEPS);
  vec2 g = line(s, i, t), e = (line(s + 0.01, i, t) - line(s - 0.01, i, t)) * 50.0;
  // How squarely it stands to the eye: 0 where one looks along it.
  float face = e.x * g.y / length(vec2(e.x * g.y, e.y));
  float h = mix(-0.32, 2.1, high), up = (0.98 + 0.05 * sin(s * 1.9 + t * 0.018 + i) + h) / g.y;
  // The rays lean together towards the top of the sky.
  float a = (g.x + 0.05 * up) * (1.0 - 0.22 * up);
  q = vec4(h, s * 1.55 + uOwn.y * 4.0 + i * 17.0, face, e.x * 3.6); nth = i;
  vec2 p = vec2(uSize.x * 0.66 + a * f, uSize.y * 0.62 - up * f);
  gl_Position = vec4(p.x / uSize.x * 2.0 - 1.0, p.y / (uSize.y * 0.7) * 2.0 - 1.0, 0.0, 1.0);
}`;
const LIGHT = `
uniform vec2 uHow;
uniform vec2 uOwn;
uniform vec4 uMilky;   // the Milky Way: the point it turns about (px), its angle, how much of it shows
in vec4 q; flat in float nth;
// Soft noise: one wave, no grain in it.
float wave(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
void main() {
  vec2 p = P;
  float k = held(p) * (1.0 - smoothstep(0.46, 0.68, p.y / uSize.y)), t = uHow.x, h = q.x, x = q.y;
  // Rays stand in it, broad ones and fine ones, and come and go where they are.
  float ray = 0.56 * wave(vec2(x * 3.6 + t * 0.010, t * 0.040 + nth)) + 0.32 * mix(0.5, wave(vec2(x * 10.0 - t * 0.016, t * 0.060)), smoothstep(0.12, 0.45, q.w)) + 0.12 * mix(0.5, wave(vec2(x * 24.0, t * 0.08)), smoothstep(0.4, 0.9, q.w));
  ray = smoothstep(0.12, 0.94, ray);
  float part = smoothstep(0.16, 0.74, wave(vec2(x * 0.75 + t * 0.006, t * 0.011 + nth * 3.0)));
  part = nth < 0.5 ? 0.48 + 0.52 * part : part;
  float tall = (0.13 + 0.40 * mix(0.35, 1.0, ray) * (0.6 + 0.4 * part)) * (nth < 0.5 ? 1.15 : 0.9);
  float l = smoothstep(-0.055, 0.085, h) * exp(-max(h, 0.0) / tall) + 0.11 * exp(-h * h / 0.018) * smoothstep(0.12, -0.02, h);
  l *= (1.0 - smoothstep(1.5, 2.1, h)) * (0.36 + 0.64 * ray) * part * (nth < 0.5 ? 1.0 : 0.46 - 0.10 * (nth - 1.0));
  // Where one looks along it there is more light behind light.
  l *= 1.15 / (q.z + 0.36);
  l *= 1.0 + 0.4 * uHow.y * sin(x * 0.9 - t * 0.16);
  vec3 c = mix(vec3(0.20, 0.92, 0.52), vec3(0.16, 0.66, 0.68), smoothstep(0.04, 0.34, h));
  c = mix(c, vec3(0.38, 0.28, 0.80), smoothstep(0.22, 0.78, h));
  // It gives way to the Milky Way (as heaven.ts lays it): two lights on each other are only murky.
  vec2 v = p - uMilky.xy; float ca = cos(uMilky.z), sa = sin(uMilky.z), w = uSize.x / uSize.y;
  vec2 m = (uMilky.xy + vec2(ca * v.x + sa * v.y, ca * v.y - sa * v.x)) / uSize.y - vec2(w * 0.50, -0.12), dir = normalize(vec2(w * 0.52, 0.98));
  float across = dot(m, vec2(-dir.y, dir.x)), along = (dot(m, dir) - 0.55) / 0.5;
  k *= 1.0 - uMilky.w * exp(-across * across / 0.032) * (0.42 + 0.30 * exp(-along * along));
  o = vec4(c * l * k * 0.5, 1.0);
}`;
const LAY = `${SOFT}
uniform sampler2D uLights;
uniform float uK;
void main() { vec3 c = soft(uLights, P / uSize).rgb * 2.0; c *= uK / (1.0 + luma(c) * 0.9); o = dithered(vec4(c, luma(c) * 0.4)); }`;

/** Its picture, px a logical px (read softly); how much of it is seen at its best. */
const PIC = 0.25;
const MUCH = 0.46;

export class Aurora implements Pass {
  readonly id = 'aurora';
  private strips: Quads | null = null;
  private readonly sheets = later('northern lights', LIGHT, CURTAIN);
  private readonly put = later('northern lights laid on', LAY.replace('P / uSize', 'P / uSize / vec2(1.0, 0.7)'), undefined, ['uLights']);
  private t = -1;
  private life_ = 0;
  private surge = 0;
  private surgeAt = 0;
  private own: [number, number] = [0, 0];
  private fold = 0;
  private k = 0;
  constructor(private readonly plan: Planner) {}

  step(s: SkyState, dt: number): void {
    if (this.plan.has('aurora')) {
      if (this.t < 0) [this.own, this.t, this.surgeAt] = [[Math.random() * 10, Math.random() * 10], 0, 38];
      if (this.t === 0) {
        // (Beside the Milky Way, where the open sky has room: right of it, or left of it when panes stand there.)
        const { W } = s.geom;
        const [from, to] = openSky(s);
        this.fold = (((from + (to - from) * (to > W * 0.9 ? 0.72 : 0.3) + Math.min(W * 0.08, (to - from) * 0.5) * Math.random()) / W - 0.66) / 0.62) * 3.6;
      }
      this.life_ = this.t + 170 + 130 * Math.random();
    }
    if (this.t < 0) return;
    this.t += dt;
    const { t } = this;
    if (t > this.surgeAt + 41) this.surgeAt = t + 30 + 50 * Math.random();
    this.surge = sst(0, 14, t - this.surgeAt) * (1 - sst(16, 40, t - this.surgeAt));
    const comes = sst(0, 26, t) * (1 - sst(this.life_ - 40, this.life_, t));
    const breathes = 0.80 + 0.10 * Math.sin(t * 0.06) + 0.10 * Math.sin(t * 0.027 + 1) + 0.18 * this.surge;
    // (Asked for again while it sinks, or a roof: it turns softly.)
    const now = comes * breathes * s.out * (s.dark + s.moonlit * (1 - 0.6 * s.moon.phase)) * s.stars * (1 - 0.8 * sst(0.3, 0.9, s.cover)) * (1 - 0.8 * s.mix.fog) * (1 - s.spell);
    this.k += (now - this.k) * (1 - Math.exp(-dt / 1.5));
    if (t > this.life_ + 8) this.t = -1;
    else if (this.k > 0.02) {
      const { W, H } = s.geom;
      s.sparks.push({ x: W * (0.76 + 0.1 * Math.sin(t * 0.05)), y: H * 0.1, r: W * 0.3, k: 0.1 * this.k, color: [0.3, 1, 0.62] });
    }
  }
  wants(): number {
    return this.t >= 0 && this.k > 0.003 ? SLOW : 0;
  }
  before(d: Draw): void {
    const sheets = this.sheets.get();
    if (!sheets) return;
    const pic = d.picture('aurora', PIC, 0.7);
    d.into(pic, true);
    if (!this.strips) {
      this.strips = new Quads([2], CURTAINS * STEPS);
      for (let i = CURTAINS - 1; i >= 0; i--) for (let k = 0; k < STEPS; k++) this.strips.push(i, k);
    }
    d.blend('add');
    sheets.use(d, { uHow: [this.t, this.surge], uOwn: this.own, uFold: this.fold, uMilky: [...milkyAt.turn, Math.min(1, milkyAt.k / 0.3)] });
    this.strips.draw();
    d.left.aurora = pic;
  }
  back(d: Draw): void {
    const pic = d.left.aurora;
    const put = this.put.get();
    if (!pic || !put) return;
    d.blend('over');
    put.use(d, { uK: MUCH * Math.min(1.2, this.k) }, [pic.tex]);
    full(d.to, [0, 0, d.s.geom.W, d.s.geom.H * 0.7]);
  }
}
