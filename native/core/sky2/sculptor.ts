// The workshop of the lone clouds (passes/lone.ts): a cloud is a body of heaped balls with knots on them, walked
// through by rays with fine steps, and kept as two pictures (a key): how much it hides, in what order it grows, how
// deep it is, what the sky all round gives it; and what light from four sides (left, above, right, behind) does to
// it. So any sun can light it live. The body is never at rest: each key is made a little later in its life than the
// last. The work is cut in small tiles (`Body.step`): nobody waits for it and no picture has much of it.

import { Program, type Shared, type Target, free, full, gl, gone, later, made, target, texture } from './gl';
import { clamp } from '../../../src/weather/worker/env';

export type Kind = 'tower' | 'heap';
export type Random = () => number;

/** One ball: middle, radius; how far from the heart it is born, how much flatter than round it is. */
interface Ball {
  x: number; y: number; z: number; r: number; b: number; q: number;
}
const MOST_BALLS = 40;

/** How a kind is made: how rough its knots are, how torn it is, how soft its rim (of its half width), how dense, how level its foot, from how far below it is seen. */
interface Form {
  rough: number; torn: number; soft: number; dense: number; foot: number; tilt: number; fine: number;
}
const FORMS: Record<Kind, Form> = {
  tower: { rough: 0.92, torn: 0.68, soft: 0.036, dense: 34, foot: 1, tilt: 0.13, fine: 0.72 },
  heap: { rough: 0.98, torn: 0.74, soft: 0.038, dense: 30, foot: 1, tilt: 0.16, fine: 0.66 },
};

/** The balls of a cloud: a heart, lobes beside and above it, and smaller ones that sit on what is there. */
function heap(kind: Kind, R: Random): Ball[] {
  const balls: Ball[] = [];
  const u = (a: number, b: number): number => a + (b - a) * R();
  const put = (x: number, y: number, z: number, r: number, q = 1): void => void (balls.length < MOST_BALLS && balls.push({ x, y, z, r, b: -1, q }));
  /** Balls that sit on the upper side of one that is there. */
  const knobs = (n: number, lo: number, hi: number, side: number): void => {
    const on = balls.length;
    for (let i = 0; i < n; i++) {
      const p = balls[Math.floor(R() * on)]!;
      const a = u(-side, side), out = u(-0.8, 0.1);
      // (Its middle is always inside the one it sits on: one that stands free before the body is seen as a round disc.)
      const d = (p.r * u(0.62, 0.90)) / Math.hypot(1, out);
      put(p.x + Math.sin(a) * d, p.y + Math.cos(a) * d * 0.95, p.z + out * d, p.r * u(lo, hi), p.q);
    }
  };
  // One long body, highest off its middle: its foot is whole and level and runs out thin at both ends, its back is uneven. A tower
  // is the same with its middle built up: broad below and narrower upwards, never a stub on a plank.
  const high = kind === 'tower';
  const at = u(-0.38, 0.38), wide = high ? u(0.17, 0.27) : u(0.20, 0.38), tall = high ? u(0.38, 0.50) : u(0.22, 0.38), n = 9;
  // (And a second, lower rise beside it.)
  const by = at + (at > 0 ? -1 : 1) * u(0.42, 0.68), less = u(0.45, 0.75);
  const back = (x: number): number => Math.exp(-((x - at) ** 2) / wide) + less * Math.exp(-((x - by) ** 2) / 0.06);
  for (let i = 0; i < n; i++) {
    const x = -0.86 + (1.72 * i) / (n - 1), e = Math.min(1, back(x)), end = 1 - 0.66 * Math.abs(x) ** 2.4;
    put(x + u(-0.04, 0.04), 0.05 + 0.08 * e, u(-0.10, 0.10), (0.16 + 0.11 * e) * end * u(0.9, 1.1), 1.2);
  }
  for (let i = 0, m = high ? 10 : 7; i < m; i++) {
    // (From below upwards: the higher, the nearer its middle and the smaller.)
    const y = (i + u(0.2, 0.8)) / m, x = at + u(-1, 1) * Math.sqrt(wide) * 1.05 * (1 - 0.72 * y), e = Math.min(1, back(x));
    put(x, 0.10 + tall * y * (0.45 + 0.55 * e), u(-0.12, 0.06), (0.15 + 0.13 * e) * (1 - 0.34 * y) * u(0.85, 1.12), 1.05);
  }
  for (let i = 0; i < 3; i++) put(by + u(-0.14, 0.14), 0.08 + tall * less * u(0.25, 0.75), u(-0.10, 0.06), u(0.13, 0.19), 1.05);
  knobs(high ? 13 : 12, 0.40, 0.62, 1.2);
  // In what order it grows: a few shreds at its foot, not all at once; they spread, join, and only then does it build upwards.
  const low = balls.filter((b) => b.y < 0.18).sort((a, b) => a.x - b.x);
  const first = Math.floor(R() * 5);
  const done: Ball[] = [];
  for (let i = 0; i < 5; i++) {
    const b = low[Math.min(low.length - 1, Math.floor(((i + u(0.15, 0.85)) / 5) * low.length))]!;
    if (done.includes(b)) continue;
    b.b = i === first ? 0 : u(0.03, 0.22);
    done.push(b);
  }
  const wait = balls.filter((b) => !done.includes(b));
  while (wait.length) {
    let best = 0, when = Infinity;
    wait.forEach((b, i) => {
      for (const p of done) {
        const t = p.b + Math.hypot(b.x - p.x, (b.y - p.y) * 1.7, (b.z - p.z) * 0.6);
        if (t < when) [when, best] = [t, i];
      }
    });
    const b = wait.splice(best, 1)[0]!;
    b.b = when;
    done.push(b);
  }
  return balls;
}

const KNOTS = `
uniform float uSlice;
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float value(vec3 p, float n) {
  vec3 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2); vec3 w = mix(1.0 - f, f, c); r += w.x * w.y * w.z * h3(mod(i + c, n) + 7.0); }
  return r;
}
// Round caps with creases between: 1 on top of a knot.
float caps(vec3 p, float n) {
  vec3 i = floor(p), f = p - i; float d = 9.0;
  for (int k = 0; k < 27; k++) {
    vec3 c = vec3(k % 3 - 1, (k / 3) % 3 - 1, k / 9 - 1), v = c + h33(mod(i + c, n) + 3.0) - f; d = min(d, dot(v, v));
  }
  return clamp(1.0 - d, 0.0, 1.0);
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy / 96.0, uSlice);
  float a = 0.5, s = 0.0, n = 4.0;
  for (int i = 0; i < 4; i++) { s += a * value(p * n + float(i) * 5.0, n); a *= 0.5; n *= 2.0; }
  o = vec4(caps(p * 4.0, 4.0), caps(p * 8.0 + 1.7, 8.0), caps(p * 16.0 + 4.1, 16.0), sat((s / 0.9375 - 0.5) * 1.8 + 0.5));
}`;

const BODY = `
uniform vec4 uBall[${MOST_BALLS}];
uniform vec4 uMore[${MOST_BALLS}];
uniform vec4 uForm;    // rough, torn, soft, dense
uniform vec4 uForm2;   // foot, tilt, fine, balls
uniform vec4 uBox;     // half its width, its foot, its height, half its depth
uniform vec3 uSeed; uniform float uPad, uPace;
const vec3 LEFT = vec3(-0.90, 0.27, -0.34), ABOVE = vec3(-0.05, 0.91, -0.41), RIGHT = vec3(0.90, 0.27, -0.34), BEHIND = vec3(0.0, 0.42, 0.91);
// How far outside the plain body a place is; when the growing body reaches it (under 1 inside).
vec3 grad;                      // which way out of the plain body it is there
vec2 body(vec3 p) {
  grad = vec3(0.0, 1.0, 0.0);
  float sd = 9.0, gr = 9.0; int n = int(uForm2.w);
  for (int i = 0; i < ${MOST_BALLS}; i++) {
    if (i >= n) break;
    vec4 b = uBall[i], m = uMore[i];
    vec3 v = p - b.xyz; v.y *= m.y;
    float l = length(v), s = (l - b.w) / mix(1.0, m.y, 0.6), t = (m.x + length(v + vec3(0.0, 0.45 * b.w, 0.0)) - 0.2 * b.w) * uPace;
    float k = 0.10, h = max(k - abs(sd - s), 0.0) / k;
    grad = mix(grad, vec3(v.x, v.y * m.y, v.z) / max(l, 1e-3), smoothstep(-k, k, sd - s)); sd = min(sd, s) - h * h * k * 0.25;
    h = max(k - abs(gr - t), 0.0) / k; gr = min(gr, t) - h * h * k * 0.25;
  }
  // The foot: never a ruled line. It sags and lifts, more in some than in others.
  vec4 w = textureLod(uVolume, vec3(p.xz * 0.42, 0.3) + uSeed.zxy, 0.0);
  float foot = uBox.y + uPad + (w.a - 0.5) * 0.17 + 0.05 * (w.r - 0.5);
  float cut = (foot - p.y) * uForm2.x * 1.6, h = max(0.12 - abs(sd - cut), 0.0) / 0.12;
  if (uForm2.x > 0.0) { grad = mix(grad, vec3(0.0, -1.6, 0.0), smoothstep(-0.12, 0.12, cut - sd)); sd = max(sd, cut) + h * h * 0.03; }
  return vec2(sd, gr);
}
// The same with its knots on; z: how torn it is there, w: how deep in a crease.
vec4 knots(vec3 p, vec2 b, bool near) {
  if (b.x > 0.26) return vec4(b, 0.0, 1.0);
  // (At first it is only shreds: the swelling is full of gaps, long and low.)
  b.y += 0.30 * smoothstep(0.50, 0.02, b.y) * smoothstep(0.36, 0.66, textureLod(uVolume, vec3(p.x * 0.75, p.y * 1.7, 0.21) + uSeed.yzx, 0.0).a);
  vec3 q = p * uForm2.z + uSeed;
  vec4 a = textureLod(uVolume, q, 0.0);
  float high = smoothstep(uBox.y + uPad - 0.05, uBox.y + uPad + 0.30, p.y);
  float torn = sat(uForm.y * (0.35 + 1.5 * smoothstep(0.42, 0.72, a.a)) * mix(2.0, 0.34, high));
  float d = 0.150 * (a.r - 0.62) + 0.074 * (a.g - 0.62) + 0.040 * (a.b - 0.62);
  float crease = smoothstep(0.25, 0.8, a.g * 0.45 + a.b * 0.35 + a.r * 0.2);
  if (near) {
    vec4 f = textureLod(uVolume, q * 3.07 + 0.37, 0.0), e = textureLod(uVolume, q.zxy * 7.3 + 0.11, 0.0);
    // Rounded where it swells, frayed where it is torn.
    float caps = 0.020 * (f.g - 0.6) + 0.010 * (f.b - 0.6) + 0.003 * (e.b - 0.6);
    float frays = mix(0.27, 0.17, high) * (f.a - 0.56) + 0.016 * (e.a - 0.5) - 0.02 * (f.b - 0.5);
    // (Not all of it is full of them: some of its sides are nearly smooth.)
    float calm = textureLod(uVolume, q * 0.43 + 0.61, 0.0).a;
    caps *= mix(0.45, 1.5, smoothstep(0.35, 0.65, calm));
    d += mix(caps, frays, torn);
    crease *= mix(1.0, smoothstep(0.1, 0.8, f.g * 0.6 + f.b * 0.4), 0.5 * (1.0 - torn));
  }
  // (Its underside is torn, its crowns are firm.)
  d *= uForm.x * mix(0.90, 1.0, high);
  return vec4(b.x - d, b.y - d * uPace * 1.05, torn, crease);
}
vec4 knotted(vec3 p, bool near) { return knots(p, body(p), near); }
float dense(vec4 k) { return sat(-k.x / (uForm.z * mix(1.0, 3.2, k.z))); }
`;
const LAMPS = `${BODY}
uniform float uSlice;
// How much light of each side reaches a place of the box.
float through(vec3 p, vec3 to) {
  float s = 0.0, st = 0.035, t = 0.02;
  for (int i = 0; i < 11; i++) { s += dense(knotted(p + to * (t + st * 0.5), false)) * st; t += st; st *= 1.24; }
  return exp(-s * uForm.w * 0.22);
}
void main() {
  vec3 u = vec3(gl_FragCoord.xy / vec2(80.0, 56.0), uSlice);
  vec3 p = vec3((u.x * 2.0 - 1.0) * uBox.x, uBox.y + u.y * uBox.z, (u.z * 2.0 - 1.0) * uBox.w);
  o = body(p).x > 0.35 ? vec4(1.0) : vec4(through(p, LEFT), through(p, ABOVE), through(p, RIGHT), through(p, BEHIND));
}`;
const WALK = `${BODY}
uniform sampler3D uLamps;
layout(location = 1) out vec4 o2;
void main() {
  vec2 u = P / uSize;
  vec3 dir = normalize(vec3(0.0, uForm2.y, 1.0));
  vec3 p = vec3((u.x * 2.0 - 1.0) * uBox.x, uBox.y + (1.0 - u.y) * uBox.z, 0.0) - dir * uBox.w;
  float t = 0.0, end = uBox.w * 2.0, left = 1.0, sky = 0.0, deep = 0.0, first = 9.0;
  vec4 lamps = vec4(0.0);
  float fine = max(0.008, uForm.z * 0.36);
  for (int i = 0; i < 150; i++) {
    if (t > end || left < 0.012) break;
    vec3 q = p + dir * t;
    vec2 b = body(q); vec3 away = grad * 0.014;
    vec4 k = knots(q, b, true);
    first = min(first, k.y + max(k.x, 0.0) * 0.5);
    if (k.x > 0.0) { t += max(fine, k.x * 0.6); continue; }
    float d = dense(k), hide = 1.0 - exp(-d * uForm.w * fine);
    if (hide > 0.0) {
      // Which way the body turns here, from the knots themselves: that is what makes them crisp.
      vec3 n = normalize(vec3(knots(q + vec3(0.014, 0.0, 0.0), b + vec2(away.x, 0.0), true).x, knots(q + vec3(0.0, 0.014, 0.0), b + vec2(away.y, 0.0), true).x, knots(q + vec3(0.0, 0.0, 0.014), b + vec2(away.z, 0.0), true).x) - k.x + 1e-5);
      vec3 at = vec3(q.x / uBox.x * 0.5 + 0.5, (q.y - uBox.y) / uBox.z, q.z / uBox.w * 0.5 + 0.5);
      vec4 s = textureLod(uLamps, at, 0.0);
      vec4 face = vec4(dot(n, LEFT), dot(n, ABOVE), dot(n, RIGHT), dot(n, BEHIND));
      float solid = 1.0 - 0.75 * k.z;
      face = mix(vec4(0.50), clamp(face * 0.80 + 0.22, 0.0, 1.0), solid);
      // Straight through, and thrown about inside: that reaches deeper and is even.
      vec4 straight = s * s * sqrt(s);
      vec4 l = straight * face * 0.90 + sqrt(s) * 0.10 * mix(0.5, 1.0, k.w);
      l.w = straight.w * 0.8 + 0.1 * s.w;
      float open = (s.x + s.z) * 0.22 + s.y * 0.56;
      float g = (0.20 + 0.80 * open) * mix(1.0, 0.60 + 0.40 * k.w, solid) * (0.80 + 0.20 * n.y * solid);
      lamps += left * hide * l; sky += left * hide * g; deep += left * hide * t / end;
      left *= 1.0 - hide;
    }
    t += fine;
  }
  // (Where the ray was stopped by what is before it, the growing heart lies further in: it is sought all the way.)
  for (int i = 0; i < 18; i++) {
    vec4 k = knotted(p + dir * end * (float(i) + 0.5) / 18.0, false);
    first = min(first, k.y + max(k.x, 0.0) * 0.5);
  }
  float a = 1.0 - left, r = 1.0 / max(a, 1e-4);
  float rim = smoothstep(0.0, 0.02, min(min(u.x, 1.0 - u.x), min(u.y, 1.0 - u.y)));
  a *= rim;
  vec2 g = (vec2(grain(gl_FragCoord.xy), grain(gl_FragCoord.xy + 17.0)) - 0.5) / 255.0;
  o = vec4(sqrt(sat(sky * r)) * a, sat(first * 0.7), sat(deep * r) * a, a) + vec4(g.x, g.y, g.x, 0.0);
  o2 = sqrt(clamp(lamps * r, 0.0, 1.0)) * a + g.x;
}`;

const SLICES = 40;
/** The box of lamps, across and up. */
const LAMP = [80, 56] as const;
const none = (): Shared['values'] => ({ uSize: [1, 1], uTime: 0, uBand: 0, uText: [0, 0], uLight: [0, 0, 0], uLightCol: [0, 0, 0], uAmbient: [0, 0, 0], uWind: [0, 0, 0], uFlash: [0, 0, 0], 'uReach[0]': new Float32Array(64), 'uCalm[0]': new Float32Array(64), uClear: 0, uDark: 0 });
function volume(w: number, h: number, n: number, repeat: boolean): WebGLTexture {
  const g = gl();
  const t = made('Texture', g.createTexture()!);
  g.activeTexture(g.TEXTURE1);
  g.bindTexture(g.TEXTURE_3D, t);
  g.texStorage3D(g.TEXTURE_3D, 1, g.RGBA8, w, h, n);
  for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_3D, k, g.LINEAR);
  for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T, g.TEXTURE_WRAP_R]) g.texParameteri(g.TEXTURE_3D, k, repeat ? g.REPEAT : g.CLAMP_TO_EDGE);
  g.activeTexture(g.TEXTURE0);
  return t;
}

/** What all clouds are built with; its programs are made a little at a time (gl.ts `Later`). */
export class Workshop {
  private readonly made = [later('cloud knots', KNOTS), later('cloud lamps', LAMPS), later('cloud walk', WALK, undefined, ['uLamps'])] as const;
  readonly knots = volume(96, 96, 96, true);
  readonly light = volume(LAMP[0], LAMP[1], SLICES, false);
  readonly fbo = made('Framebuffer', gl().createFramebuffer()!);
  /** Where a flat picture is asked for and none is read. */
  readonly any = texture(1, 1);
  private slice = 0;
  get lamps(): Program {
    return this.made[1].get()!;
  }
  get walk(): Program {
    return this.made[2].get()!;
  }
  /** All is there to build with; till then a slice of the knots at a time. */
  ready(): boolean {
    if (!this.made.every((p) => p.get())) return false;
    if (this.slice >= 96) return true;
    this.into(this.knots, this.slice, 96, 96, this.made[0].get()!, { uSlice: (this.slice + 0.5) / 96 }, this.light);
    this.slice++;
    return false;
  }
  into(vol: WebGLTexture, z: number, w: number, h: number, p: Program, v: Parameters<Program['use']>[1], reads: WebGLTexture, box?: readonly [number, number, number, number]): void {
    const g = gl();
    const to = { tex: this.any, fbo: this.fbo, w, h, k: 1 };
    g.disable(g.BLEND);
    g.disable(g.SCISSOR_TEST);
    g.bindFramebuffer(g.FRAMEBUFFER, this.fbo);
    g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, vol, 0, z);
    g.viewport(0, 0, w, h);
    p.use({ no: -1, to, values: none(), noise: this.any, volume: reads }, v);
    full(to, box);
  }
}

/** Two pictures of a cloud at one moment of its life. */
export interface Key {
  a: Target;
  b: WebGLTexture;
}
export const freeKey = (k: Key): void => (gone('Texture', k.b), free(k.a));

/** So many dots of a key are walked at a time (a square). */
const TILE = 16;
/** A slice of the box of lamps is made in so many parts. */
const PARTS = 3;

/** One cloud: its balls, its measures, and the making of its keys. */
export class Body {
  /** Its box, of its half width: half the width, the foot, the height. */
  readonly box: { x: number; y: number; h: number };
  readonly w: number;
  readonly h: number;
  private readonly values: Record<string, number | number[] | Float32Array>;
  private readonly balls: Ball[];
  private readonly sway: number[];
  private readonly seed: [number, number, number];
  /** The tiles there is something in, for this key: the others are only wiped. */
  private tiles: (readonly [number, number])[] = [];
  private at = 0;
  private key: Key | null = null;
  private readonly spare: Key[] = [];

  /** `px`: how many dots wide its body is to be. */
  constructor(readonly kind: Kind, R: Random, px: number) {
    // (A small one has fewer knots, not smaller ones: else it is a stone.)
    const near = clamp(Math.sqrt(px / 480), 0.6, 1);
    const f = { ...FORMS[kind], fine: FORMS[kind].fine * near, soft: FORMS[kind].soft / near };
    const balls = (this.balls = heap(kind, R));
    // (By the balls' own extent: half its width is 1.)
    const x0 = Math.min(...balls.map((b) => b.x - b.r)), x1 = Math.max(...balls.map((b) => b.x + b.r));
    const k = 2 / (x1 - x0), mid = (x0 + x1) / 2;
    for (const b of balls) (b.x = (b.x - mid) * k), (b.y *= k), (b.z *= k), (b.r *= k), (b.b *= k);
    const last = Math.max(...balls.map((b) => b.b + b.r * 1.25));
    const pad = 0.10 + 0.22 * f.rough;
    const y1 = Math.max(...balls.map((b) => b.y + b.r / b.q)) + pad;
    const deepFoot = pad + 0.10;
    const y0 = -0.03 * k + 0.05 * R() - deepFoot;
    const deep = Math.max(...balls.map((b) => Math.abs(b.z) + b.r)) + 0.14;
    this.box = { x: 1 + pad, y: y0, h: y1 - y0 };
    this.w = Math.ceil(px * this.box.x);
    this.h = Math.ceil((px * this.box.h) / 2);
    this.sway = balls.flatMap(() => [R() * 6.28, 0.7 + 0.8 * R()]);
    this.seed = [R(), R(), R()];
    this.values = {
      uForm: [f.rough, f.torn, f.soft, f.dense], uForm2: [f.foot * (0.7 + 0.5 * R()), f.tilt, f.fine, balls.length],
      uBox: [this.box.x, y0, this.box.h, deep], uPad: deepFoot, uPace: 1 / last,
    };
  }
  /** As it is `age` s into its life: its balls swell and sink, each at its own time, and its knots climb. */
  private pose(age: number): void {
    const [ball, more] = [new Float32Array(MOST_BALLS * 4), new Float32Array(MOST_BALLS * 4)];
    this.balls.forEach((b, i) => {
      const a = this.sway[i * 2]! + (age / 95) * 6.28 * this.sway[i * 2 + 1]!, high = clamp(b.y * 1.6, 0.25, 1);
      ball.set([b.x + 0.03 * Math.cos(a * 0.7), b.y + 0.05 * high * Math.sin(a * 0.8 + 1), b.z, b.r * (1 + 0.15 * high * Math.sin(a))], i * 4);
      more.set([b.b, b.q, 0, 0], i * 4);
    });
    this.tiles = [];
    const { box } = this, reach = 0.24, side = (2 * box.x * TILE) / this.w, tall = (box.h * TILE) / this.h, lean = 0.2 * (this.values['uBox'] as number[])[3]!;
    for (let j = 0; j * TILE < this.h; j++)
      for (let i = 0; i * TILE < this.w; i++) {
        const [cx, cy] = [-box.x + (i + 0.5) * side, box.y + box.h - (j + 0.5) * tall];
        const near = this.balls.some((_, n) => {
          const [bx, by, , br] = ball.subarray(n * 4, n * 4 + 4) as unknown as [number, number, number, number];
          return Math.hypot(Math.max(0, Math.abs(bx - cx) - side / 2), Math.max(0, Math.abs(by - cy) - tall / 2 - lean)) < br + reach;
        });
        if (near) this.tiles.push([i, j]);
      }
    const [x, y, z] = this.seed;
    Object.assign(this.values, { 'uBall[0]': ball, 'uMore[0]': more, uSeed: [x + age * 0.0004, y - age * 0.0011, z + age * 0.0007] });
  }
  private picture(): Key {
    const had = this.spare.pop();
    if (had) return had;
    const g = gl();
    const a = target(this.w, this.h, 1), b = texture(this.w, this.h);
    g.bindFramebuffer(g.FRAMEBUFFER, a.fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT1, g.TEXTURE_2D, b, 0);
    g.drawBuffers([g.COLOR_ATTACHMENT0, g.COLOR_ATTACHMENT1]);
    return { a, b };
  }
  /** A key that is no longer shown. */
  back(k: Key): void {
    this.spare.push(k);
  }
  /** Has a key been begun and not ended? (The box of lamps is one for all: whoever has begun goes on.) */
  get busy(): boolean {
    return this.at > 0;
  }
  /** One small piece of a key for `age`; the key, when it is done. */
  step(shop: Workshop, age: number): Key | null {
    const g = gl();
    if (!this.at) this.pose(age);
    if (this.at < SLICES * PARTS) {
      const z = Math.floor(this.at / PARTS), part = Math.ceil(LAMP[0] / PARTS);
      shop.into(shop.light, z, LAMP[0], LAMP[1], shop.lamps, { ...this.values, uSlice: (z + 0.5) / SLICES }, shop.knots, [(this.at % PARTS) * part, 0, part, LAMP[1]]);
      this.at++;
      return null;
    }
    const { a } = (this.key ??= this.picture());
    const n = this.at++ - SLICES * PARTS;
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, a.fbo);
    g.viewport(0, 0, a.w, a.h);
    if (!n) {
      g.clearColor(0, 0, 0, 0);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    shop.walk.use({ no: -1, to: a, values: none(), noise: shop.any, volume: shop.knots }, { ...this.values, uSize: [a.w, a.h] }, [shop.any]);
    g.activeTexture(g.TEXTURE0 + 2);
    g.bindTexture(g.TEXTURE_3D, shop.light);
    g.activeTexture(g.TEXTURE0);
    const [i, j] = this.tiles[n]!;
    full(a, [i * TILE, j * TILE, TILE, TILE]);
    g.activeTexture(g.TEXTURE0 + 2);
    g.bindTexture(g.TEXTURE_3D, null);
    g.activeTexture(g.TEXTURE0);
    if (n + 1 < this.tiles.length) return null;
    const k = this.key;
    [this.key, this.at] = [null, 0];
    return k;
  }
  free(): void {
    if (this.key) this.spare.push(this.key);
    this.spare.splice(0).forEach(freeKey);
    [this.key, this.at] = [null, 0];
  }
}
