// The clouds: a layer of them that a ray goes through step by step, so that
// they have a body, lit by the sun or the moon from where it stands, by the
// sky all round and by lightning from within; and over them thin high streaks.
//
// The walk through them is costly and they move slowly: a whole picture of
// them (a key) is made in strips over half a second, and what is shown goes
// softly from the last key to the next, both moved on to where the wind has
// them now. A key has no colours, only how much light of each kind reaches a
// place, so that a sunset or a flash is never late. Leaves `clouds`
// (premultiplied; its alpha: how much of the sky they hide) for the rays.

import { type Draw, type Pass, SLOW } from '../pass';
import { Program, type Target, full } from '../gl';
import { SOFT } from '../glsl';
import { type Rgb, type SkyState, mix3, times } from '../state';
import { lerp, sst } from '../../../../src/weather/worker/env';

const VIEW = `
uniform vec2 uHorizon;  // where the horizon is (px), the focal length (px)
const float LOW = 1.0, TOP = 1.8, MID = 1.3;
vec3 look(vec2 p) { return vec3((p.x - uSize.x * 0.5) / uHorizon.y, (uHorizon.x - p.y) / uHorizon.y, 1.0); }
`;
const KEY = `${VIEW}
uniform vec4 uCover;    // how much is covered, how heavy, how grey
uniform vec2 uDrift;    // how far they have gone
uniform vec3 uSunDir;
uniform float uSteps, uFar;
float cut(float v, float lo) { return sat((v - lo) / (1.0 - lo)); }
// How much cloud is at a place; near: how close to look.
float shape(vec3 p, float near) {
  float h = (p.y - LOW) / (TOP - LOW);
  if (h < 0.0 || h > 1.0) return 0.0;
  // Where there are clouds at all: great patches with openings between, and smaller ones in them.
  vec2 w = p.xz * 0.060 + 0.13;
  float map = textureLod(uNoise, w, 0.0).r * 0.62 + textureLod(uNoise, w * 2.3 + 0.31, 0.0).g * 0.38;
  float need = mix(0.70, 0.30, min(uCover.x / 0.88, 1.0)) - 0.55 * smoothstep(0.86, 1.0, uCover.x);
  float here = smoothstep(need - 0.06, need + 0.24, map);
  if (here <= 0.0) return 0.0;
  // Flat below, heaped above; the higher the thicker they are.
  float tall = mix(0.22, 1.0, here * here) * mix(0.85, 1.15, uCover.y);
  float rise = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(tall * 0.45, tall, h));
  vec4 v = textureLod(uVolume, p * vec3(0.21, 0.26, 0.21) + vec3(0.0, uTime * 0.0012, 0.0), 0.0);
  float d = cut(v.r * 0.80 + v.g * 0.32, 1.0 - rise * mix(0.34, 0.80, here) - 0.12 * uCover.y);
  if (d <= 0.0) return 0.0;
  if (near > 0.0) {
    // The knots and the frayed edges: rounded above, torn below.
    vec4 f = textureLod(uVolume, p * vec3(0.72, 0.85, 0.72) + vec3(uTime * 0.0026, 0.3, 0.0), 0.0);
    vec4 e = textureLod(uVolume, p * vec3(2.10, 2.40, 2.10) + vec3(uTime * 0.004, 0.1, uTime * 0.002), 0.0);
    float knots = f.b * 0.62 + e.b * 0.38;
    d = cut(d, mix(1.0 - knots, knots, smoothstep(0.0, 0.35, h)) * 0.46 * near * (1.0 - 0.45 * d));
  }
  return d;
}
float hg(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }
void main() {
  vec2 p = P;
  vec3 dir = look(p);
  if (dir.y < 0.012 || band(p.x) < 0.004) { o = vec4(0.0); return; }
  float len = length(dir); dir /= len;
  vec3 off = vec3(uDrift.x, 0.0, uDrift.y);
  float c = dot(dir, uSunDir);
  float t0 = LOW / dir.y, t1 = min(TOP / dir.y, t0 + 6.0);
  float n = uSteps, dt = (t1 - t0) / n;
  float t = t0 + dt * grain(gl_FragCoord.xy);
  float through = 1.0, seen = 0.0, depth = 0.0, sun = 0.0, sky = 0.0;
  float dense = mix(15.0, 20.0, uCover.y);
  // Forward: the silver round a cloud before the light; back: the bright side of one across from it.
  float fwd = min(hg(c, 0.80) * 0.16, 1.9), wide = hg(c, 0.15) * 0.55 + 0.35;
  float near = 1.0 - smoothstep(5.0, 14.0, t0);
  for (float i = 0.0; i < n; i++) {
    vec3 q = dir * t + off;
    float d = shape(q, near);
    if (d > 0.002) {
      float a = 0.0, st = 0.035;
      vec3 l = q;
      for (int k = 0; k < 5; k++) { l += uSunDir * st; a += shape(l, k < 2 ? 0.6 : 0.0) * st; st *= 1.9; }
      float h = sat((q.y - LOW) / (TOP - LOW));
      float s = a * dense;
      // What goes straight through, and what is thrown about inside: that reaches far deeper.
      float beer = exp(-s) , soft_ = exp(-s * 0.24) * 0.42;
      float powder = 1.0 - 0.75 * exp(-d * dense * 0.16);
      float e = (beer * (fwd + wide * powder) + soft_ * wide);
      float amb = mix(0.40, 1.0, sat(h * 1.5)) * (0.65 + 0.35 * powder) * mix(1.0, 0.55 + 0.45 * exp(-d * 2.2), uCover.y);
      float step_ = 1.0 - exp(-d * dense * dt);
      sun += through * step_ * e; sky += through * step_ * amb;
      depth += through * step_ * t; seen += through * step_;
      through *= 1.0 - step_;
      if (through < 0.02) break;
    }
    t += dt;
  }
  float a = 1.0 - through;
  if (a < 0.002) { o = vec4(0.0); return; }
  float far = smoothstep(uFar * 0.18, uFar, depth / max(seen, 1e-3));
  a *= 1.0 - smoothstep(uFar * 0.45, uFar * 1.25, t0);
  // (By the share that is hidden, and as roots: eight bits are enough so.)
  o = vec4(sqrt(sat(sun / seen / 2.4)) * a, sqrt(sat(sky / seen)) * a, far * a, a);
  o += (grain(gl_FragCoord.xy + 31.0) - 0.5) / 255.0;
}`;

const SHOWN = `${VIEW}
uniform sampler2D uWas, uNow;
uniform vec4 uGone;      // how far the wind has moved them since each key (x, z)
uniform float uMix, uPart, uAll, uMost, uFoot;
uniform vec3 uLit, uShade, uAir;
vec4 key(sampler2D s, vec3 q, vec2 gone) {
  vec3 r = q - vec3(gone.x, 0.0, gone.y);
  vec2 px = vec2(r.x / r.z * uHorizon.y + uSize.x * 0.5, uHorizon.x - r.y / r.z * uHorizon.y);
  vec2 uv = px / uSize / vec2(1.0, uPart);
  return textureLod(s, clamp(uv, 0.001, 0.999), 0.0);
}
void main() {
  vec2 p = P;
  vec3 d = look(p);
  float b = band(p.x);
  if (d.y < 0.012 || b < 0.004) { o = vec4(0.0); return; }
  vec3 q = d * MID / d.y;
  vec4 k = mix(key(uWas, q, -uGone.xy), key(uNow, q, -uGone.zw), uMix);
  // Where they cover all they thin out downwards, ragged, into the falling rain and snow: no level line with nothing under it.
  float low = (uHorizon.x - p.y) / uHorizon.x + (noise(vec2(p.x * 0.0011 - uWind.z * 0.0003, p.y * 0.0006 + 0.3)).r - 0.5) * 0.55;
  k *= 1.0 - uFoot * (1.0 - smoothstep(0.02, 0.62, low));
  if (k.a < 0.003) { o = vec4(0.0); return; }
  vec3 v = k.rgb / k.a;
  float sun = v.r * v.r * 2.4, sky = v.g * v.g;
  vec3 c = uLit * sun + uShade * sky;
  c = mix(c, uAir, v.b * 0.72);
  if (uFlash.z > 0.0) {
    // The flash is inside: near it all of the cloud glows, further off only what sees it.
    vec2 g = (p - uFlash.xy) / uSize.x * vec2(1.0, 1.35); float r = dot(g, g);
    c += vec3(0.74, 0.82, 1.0) * uFlash.z * (1.25 * exp(-r * 55.0) + 0.60 * exp(-r * 8.0) + 0.10) * (0.08 + 1.35 * sky * sky);
  }
  // Never above what the text can bear.
  float l = luma(c); c *= min(1.0, (l < uMost * 0.6 ? l : uMost * (1.0 - 0.4 * exp(-(l - uMost * 0.6) / (uMost * 0.4)))) / max(l, 1e-4));
  o = dithered(vec4(c, 1.0) * k.a * b * uAll);
}`;

const LAY = `${SOFT}
uniform sampler2D uClouds;
uniform vec4 uHigh;   // the streaks: strength, how far gone, where the horizon is, the clouds' part of the height
uniform vec3 uHighCol;
void main() {
  vec2 p = P;
  vec4 c = vec4(0.0);
  float up = (uHigh.z - p.y) / uHigh.z;
  if (uHigh.x > 0.002 && up > 0.02) {
    // Thin and very high: long threads that the wind has drawn out, in fields.
    vec2 q = vec2((p.x / uSize.x - 0.5) / (up + 0.22), 0.62 / (up + 0.22)) * 0.5 + vec2(uHigh.y, uHigh.y * 0.35);
    float w = noise(q * 0.5).r - 0.5;
    vec2 r = mat2(0.94, 0.34, -0.34, 0.94) * q + w * 0.12;
    float threads = noise(r * vec2(0.35, 2.4)).b * 0.6 + noise(r * vec2(0.9, 5.2) + 0.4).b * 0.4;
    float field = smoothstep(0.46, 0.78, noise(q * 0.42 + 0.61).g);
    float a = field * smoothstep(0.42, 0.86, threads) * smoothstep(0.02, 0.25, up) * band(p.x) * uHigh.x;
    c = vec4(uHighCol * a, a * 0.5);
  }
  vec4 k = p.y < uSize.y * uHigh.w ? soft(uClouds, p / uSize / vec2(1.0, uHigh.w)) : vec4(0.0);
  o = dithered(k + c * (1.0 - k.a));
}`;

/** The clouds are drawn in this much of the height. */
const PART = 0.6;
/** A key is made in so many strips, one a picture. */
const STRIPS = 12;
/** What of a cloud's brightest places is let through (linear to the eye, 0 to 1), by day. */
const MOST = 0.58;

interface Key {
  pic: Target;
  x: number;
  z: number;
}

export class Clouds implements Pass {
  readonly id = 'clouds';
  private readonly march = new Program('clouds', KEY);
  private readonly shown = new Program('clouds shown', SHOWN, undefined, ['uWas', 'uNow']);
  private readonly put = new Program('clouds laid on', LAY, undefined, ['uClouds']);
  private readonly far = { x: 3.7, z: 11.2, high: 0 };
  /** The last key, the one that is gone to, and the one being made. */
  private keys: Key[] = [];
  private strip = 0;

  step(s: SkyState, dt: number): void {
    // Towards us and to the left, faster in bad weather.
    const w = 1 + s.grey * 0.7 + s.mix.heavy * 0.9 + s.wind.gust * 0.5;
    this.far.x += 0.013 * w * dt;
    this.far.z += 0.022 * w * dt;
    this.far.high += 0.0009 * dt;
  }
  event(_: SkyState, name: string): void {
    if (name === 'jump') this.keys = [];
  }
  private high(s: SkyState): number {
    return s.out * (1 - sst(0.35, 0.8, s.cover)) * (1 - 0.8 * s.mix.fog) * (1 - 0.7 * s.spell);
  }
  private low(s: SkyState): boolean {
    return s.cover > 0.01 && s.out > 0.003;
  }
  wants(s: SkyState): number {
    if (this.low(s)) return SLOW;
    this.keys = [];
    return this.high(s) > 0.01 ? (s.turn ? SLOW : 1) : 0;
  }

  before(d: Draw): void {
    const { s } = d;
    if (!this.low(s)) return;
    const { W, H } = s.geom;
    const k = lerp(0.3, 0.55, sst(0.4, 1, s.quality));
    const pics = [0, 1, 2].map((i) => d.picture(`clouds ${i}`, k, PART)) as [Target, Target, Target];
    if (this.keys.some((q) => !pics.includes(q.pic))) this.keys = [];
    const [hy, f] = [H * 0.56, W * 0.55];
    const horizon = [hy, f] as const;
    const t = s.turn;
    const l = s.light;
    const g = s.grey;
    const v: Rgb = [(l.x - W * 0.5) / f, (hy - l.y) / f, 1];
    const len = Math.hypot(...v);
    // (A light a little over the clouds' feet at least: they are lit from beside, not through the ground.)
    const to: Rgb = [v[0] / len, Math.max(v[1] / len, t ? 0.06 : 0.2), v[2] / len];
    const n = Math.hypot(...to);
    const key = (): Key => ({ pic: pics.find((p) => !this.keys.some((q) => q.pic === p))!, x: this.far.x, z: this.far.z });
    const strips = (q: Key, from: number, to_: number): void => {
      d.into(q.pic, from === 0);
      d.blend('none');
      this.march.use(d, {
        uCover: [s.cover, Math.min(1, s.mix.heavy * 0.8 + s.mix.snow * 0.35 + s.mix.rain * 0.25), g, 0],
        uDrift: [q.x, q.z], uSunDir: times(to, 1 / n), uSteps: Math.round(lerp(22, 44, s.quality)), uHorizon: horizon, uFar: 14,
      });
      full(q.pic, [0, (H * PART * from) / STRIPS, W, (H * PART * (to_ - from)) / STRIPS]);
    };
    if (!this.keys.length) {
      const q = key();
      strips(q, 0, STRIPS);
      this.keys = [q, q];
      this.strip = 0;
    }
    if (this.strip === 0) this.keys[2] = key();
    strips(this.keys[2]!, this.strip, ++this.strip);
    const [was, now] = this.keys as [Key, Key, Key];

    const pic = d.picture('clouds', k, PART);
    d.into(pic, true);
    d.blend('none');
    // Under a grey sky less comes straight and more from all round.
    const dayLit = s.day * lerp(0.60, 0.24, g) + (t ? t.glow * 0.62 * (1 - 0.5 * g) : 0);
    const nightLit = s.moon.show * (0.15 + 0.85 * s.moon.phase) * 0.30 * (1 - 0.4 * g);
    let shade = mix3(mix3([0.035, 0.043, 0.07], [0.075, 0.095, 0.15], s.moonlit * (0.25 + 0.75 * s.moon.phase)), mix3([0.38, 0.45, 0.57], [0.50, 0.54, 0.60], g), s.day);
    if (t) shade = mix3(shade, mix3(t.kind === 'rise' ? [0.36, 0.24, 0.34] : [0.33, 0.22, 0.27], times(shade, 0.8), t.kind === 'rise' ? sst(0.55, 1, t.p) : sst(0.7, 1, t.p)), t.palette * 0.9);
    shade = mix3(shade, [0.13, 0.02, 0.03], s.spell * 0.7);
    // Bad weather is darker below.
    shade = times(shade, 1 - 0.32 * s.mix.heavy + 0.16 * s.mix.snow * s.day);
    const air: Rgb = t ? mix3(times(s.ambient, 0.5), times(s.sun.color, 0.5), t.palette * 0.45) : times(s.ambient, 0.55);
    this.shown.use(d, {
      uHorizon: horizon, uGone: [this.far.x - was.x, this.far.z - was.z, this.far.x - now.x, this.far.z - now.z], uMix: sst(0, STRIPS, this.strip), uPart: PART,
      uAll: s.out * (1 - 0.3 * s.mix.fog) * sst(0.01, 0.12, s.cover), uLit: times(t ? s.light.color : mix3(s.light.color, [1, 1, 1], 0.6 * s.day), Math.max(dayLit, nightLit)), uShade: shade, uAir: air, uMost: MOST, uFoot: sst(0.45, 0.9, g),
    }, [was.pic.tex, now.pic.tex]);
    full(pic);
    d.left.clouds = pic;
    if (this.strip === STRIPS) [this.keys, this.strip] = [[now, this.keys[2]!], 0];
  }

  back(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    const pic = d.left.clouds;
    const k = this.high(s);
    if (!pic && k < 0.003) return;
    const t = s.turn;
    const col = t ? mix3(times(s.ambient, 0.7), times(s.sun.color, 0.95), 0.75) : mix3(times([0.75, 0.85, 1], 0.05 + 0.16 * s.moon.show * s.moon.phase), [0.8, 0.86, 0.94], s.day);
    this.put.use(d, { uHigh: [k * (pic ? 0.5 : 1) * (0.34 + (t ? 0.4 * t.glow : 0)), this.far.high, H * 0.6, pic ? PART : 0], uHighCol: col }, [pic?.tex ?? d.noise]);
    full(d.to, [0, 0, W, H * 0.6]);
  }
}
