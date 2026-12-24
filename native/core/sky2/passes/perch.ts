// Now and then a bird comes down on a pane's upper edge: a robin, a sparrow,
// a tit, a raven by a forest or a height, an owl at night. It looks about,
// preens, hops a little, ducks when a line of text moves near it, and leaves
// when much happens, when the weather turns, or when it has seen enough.
// It is drawn from the side, in parts (SITTING); in the air it is one of the
// birds (life/birdgl.ts).

import { type Draw, FAST, type Name, type Pass } from '../pass';
import { type Later, type Quads, full, later } from '../gl';
import type { Rgb, SkyState } from '../state';
import { clamp, ease, lerp, sst } from '../../../../src/weather/worker/env';
import { birdQuads, edgeOf, putBird } from '../life/birdgl';
import { type Bird, type Kind, SPECIES, type Species, at, eyeOf, seenAt } from '../life/flocks';
import { type Seat, clear, seated, seats } from '../life/clear';
import type { Life } from '../life/life';

const SITTING = `
uniform vec4 uAt;      // its feet (px), its height, which way it faces (1 right)
uniform vec4 uHead;    // which way the head looks (radians: 0 at you, 1.57 ahead), up or down, tilt, how shut the eyes are
uniform vec4 uBody;    // crouch, how puffed up, the tail's flick, preening (0 to 1)
uniform vec4 uKind;    // robin 0, sparrow 1, tit 2, raven 3, owl 4; of its own; how much is seen; hop
uniform vec3 uBack, uBreast, uCap;
uniform vec4 uEdge;
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * sat(dot(w, e) / max(dot(e, e), 1e-5))); }
float cone(vec2 p, vec2 a, vec2 b, float ra, float rb) { vec2 e = b - a, w = p - a; float t = sat(dot(w, e) / dot(e, e)); return length(w - e * t) - mix(ra, rb, t); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float egg(vec2 p, vec2 c, vec2 r, float a) { p -= c; float s = sin(a), k = cos(a); p = vec2(k * p.x + s * p.y, -s * p.x + k * p.y); float l = length(p / r); return (l - 1.0) * min(r.x, r.y); }
float px;
float in_(float d) { return sat(0.5 - d / px); }
void main() {
  float S = uAt.z;
  px = 1.0 / (S * uScale);
  vec2 p = vec2((P.x - uAt.x) * uAt.w, uAt.y - P.y) / S;    // up is up, it faces +x, 1 is its height
  bool owl = uKind.x > 3.5, raven = uKind.x > 2.5 && !owl;
  float crouch = uBody.x, puff = uBody.y;
  float legs = in_(min(seg(p, vec2(-0.01, 0.0), vec2(-0.05, 0.34 - crouch * 0.12)), seg(p, vec2(0.09, 0.0), vec2(0.05, 0.34 - crouch * 0.12))) - (owl ? 0.030 : 0.013));
  // Toes round the edge.
  for (float i = 0.0; i < 2.0; i++) { vec2 f = vec2(-0.01 + i * 0.10, 0.0); legs = max(legs, in_(min(seg(p, f, f + vec2(0.075, -0.012)), seg(p, f, f + vec2(-0.05, -0.012))) - 0.015)); }
  p.y += crouch * 0.12;
  vec2 rump = owl ? vec2(-0.10, 0.28) : vec2(-0.24, 0.36), chest = owl ? vec2(0.02, 0.50) : vec2(0.10, 0.50);
  float rR = (owl ? 0.17 : 0.125) * (1.0 + 0.10 * puff), rC = (owl ? 0.225 : raven ? 0.185 : 0.205) * (1.0 + 0.12 * puff);
  // The head: beside the breast when it looks ahead, turned back to the wing when it preens.
  vec2 hp = owl ? vec2(0.045, 0.80) : raven ? vec2(0.27, 0.80) : vec2(0.215, 0.765);
  hp += vec2(0.0, -0.05) * crouch + vec2(-0.13, -0.10) * uBody.w;
  float rH = owl ? 0.205 : raven ? 0.118 : 0.142;
  float yaw = uHead.x, lx = sin(yaw), lz = cos(yaw);
  float pitch = uHead.y - 1.25 * uBody.w;
  vec2 fwd = normalize(vec2(cos(pitch), sin(pitch))), upw = vec2(-fwd.y, fwd.x);
  // Tail.
  vec2 tr = rump + vec2(-0.03, 0.01), td = normalize(vec2(-0.86, -0.38 + uBody.z * 0.7));
  float tl = owl ? 0.24 : raven ? 0.46 : uKind.x > 1.5 ? 0.40 : 0.36;
  vec2 tq = p - tr; float ta = dot(tq, td), tb = abs(dot(tq, vec2(-td.y, td.x)));
  float dT = max(tb - mix(0.075, raven ? 0.085 : 0.046, sat(ta / tl)) * (1.0 + 0.4 * uBody.z), max(-ta - 0.05, ta - tl + tb * 0.5));
  float dB = cone(p, rump, chest, rR, rC);
  float dH = length((p - hp) * vec2(1.0, owl ? 1.08 : 1.03)) - rH;
  float d = smin(dB, dH, owl ? 0.10 : 0.13);
  if (raven) d = min(d, cone(p, vec2(0.17, 0.62), hp + vec2(0.0, -0.06), 0.13, 0.085) + 0.008 * sin(p.y * 90.0 + p.x * 40.0));
  // (Which way its side turns: before any place is left out, or the card's differences are wrong at the edge.)
  vec2 g = normalize(vec2(dFdx(d) * uAt.w, -dFdy(d) * (dFdy(P.y) > 0.0 ? 1.0 : -1.0)) + 1e-6);
  float body = in_(d), tail = in_(dT);
  float cover = max(max(body, tail), legs);
  // The beak, which way the head looks.
  float bl = owl ? 0.055 : raven ? 0.235 : uKind.x > 1.5 ? 0.075 : 0.105, bw = raven ? 0.050 : owl ? 0.035 : 0.036;
  vec2 b0 = hp + (fwd * lx * rH * 0.82) + vec2(0.0, -0.015), b1 = b0 + fwd * lx * bl + (raven ? -upw * 0.035 * abs(lx) : vec2(0.0)) - vec2(0.0, (owl ? 0.07 : 0.035) * lz);
  float dK = cone(p, b0, b1, bw, 0.006);
  float beak = in_(dK);
  cover = max(cover, beak);
  if (cover < 0.004) { o = vec4(0.0); return; }
  // Its coat: back over breast, the wing laid over both, with its feathers.
  float n = noise(p * vec2(0.9, 0.5) * 0.6 + uKind.y).r - 0.5;
  float side = smoothstep(-0.07, 0.07, dot(p - vec2(0.06, 0.52), normalize(vec2(0.62, -0.78))) + n * 0.06);
  vec3 c = mix(uBack, uBreast, side);
  if (owl) c = mix(c, uBack, 0.55 * smoothstep(0.1, 0.6, sin(p.x * 60.0 + sin(p.y * 30.0) * 1.6) * smoothstep(0.62, 0.45, p.y)) * side);
  if (uKind.x < 1.5 || raven) c = mix(c, uCap, uKind.x < 0.5 ? smoothstep(0.03, -0.03, length((p - vec2(0.225, 0.62)) * vec2(1.0, 0.72)) - 0.165) * smoothstep(-0.06, 0.03, p.x - hp.x + 0.06 + (0.30 - 0.3 * lx)) : 0.0);
  if (uKind.x < 0.5) c = mix(c, vec3(0.62, 0.58, 0.52), smoothstep(0.45, 0.36, p.y) * side * 0.8);
  vec2 h = p - hp; float hx = dot(h, fwd) , hy = dot(h, upw);
  if (uKind.x > 0.5 && uKind.x < 2.5) {
    float inH = smoothstep(0.02, -0.02, dH);
    c = mix(c, uCap, inH * smoothstep(0.035, 0.065, hy));                                                   // the crown
    if (uKind.x > 1.5) { c = mix(c, vec3(0.90, 0.92, 0.92), inH * smoothstep(0.045, 0.02, hy) * smoothstep(-0.10, -0.06, hy)); c = mix(c, vec3(0.05, 0.07, 0.13), inH * smoothstep(0.022, 0.010, abs(hy - 0.008))); }
    else c = mix(c, vec3(0.05), inH * smoothstep(0.06, 0.03, length(h - fwd * lx * 0.10 + upw * 0.075)));   // a sparrow's bib
  }
  float dW = egg(p, owl ? vec2(-0.105, 0.44) : vec2(-0.115, 0.455), vec2(owl ? 0.30 : 0.315, owl ? 0.115 : 0.118) * (1.0 + 0.05 * puff), owl ? 1.12 : 0.47);
  dW = max(dW, d - 0.02);
  float w = in_(dW);
  vec2 wq = p - vec2(0.10, 0.58); vec2 wd = owl ? normalize(vec2(-0.42, -0.90)) : normalize(vec2(-0.89, -0.45)); float wa = dot(wq, wd), wb = dot(wq, vec2(-wd.y, wd.x));
  float quill = smoothstep(0.25, 0.9, abs(sin((wb + wa * 0.10) * (raven ? 70.0 : 82.0)))) * smoothstep(0.14, 0.30, wa);
  vec3 wing = uBack * (0.78 + 0.32 * quill) * (1.0 - 0.35 * smoothstep(0.30, 0.52, wa));
  if (uKind.x > 0.5 && uKind.x < 2.5) wing = mix(wing, vec3(0.80, 0.80, 0.76), 0.75 * smoothstep(0.017, 0.008, abs(wa - 0.20 - wb * 0.5)));   // the bar on it
  if (owl) wing = mix(wing, vec3(0.75, 0.66, 0.5), 0.5 * smoothstep(0.75, 0.95, noise(p * vec2(6.0, 9.0) + 0.4).r + 0.25));
  c = mix(c, wing, w);
  c *= 1.0 - 0.35 * smoothstep(0.03, 0.0, abs(dW)) * smoothstep(0.0, -0.03, d);
  c = mix(uBack * 0.72 * (0.9 + 0.2 * step(0.0, sin(tb * 150.0))), c, body);
  float round_ = d;
  // The face.
  vec3 eyeC = vec3(0.02, 0.018, 0.016);
  float glint = 0.0;
  if (owl) {
    vec2 f = h - vec2(lx * rH * 0.42, -0.005);
    float sq = 1.0 - 0.35 * abs(lx);
    for (float i = -1.0; i <= 1.0; i += 2.0) {
      vec2 g = f - vec2(i * 0.082 * sq, 0.0); g.x /= sq; float r = length(g), in2 = smoothstep(0.02, -0.02, dH + 0.02);
      c = mix(c, vec3(0.74, 0.65, 0.50) * (0.80 + 0.20 * sin(r * 170.0)), in2 * smoothstep(0.105, 0.085, r));
      c = mix(c, uBack * 0.55, in2 * smoothstep(0.016, 0.006, abs(r - 0.104)));
      float open = smoothstep(0.006, -0.006, abs(g.y) - 0.046 * (1.0 - uHead.w));
      c = mix(c, vec3(0.95, 0.60, 0.16), smoothstep(0.046, 0.038, r) * open * in2); c = mix(c, eyeC, smoothstep(0.028, 0.022, r) * open * in2);
      glint += open * exp(-dot(g - vec2(0.012, 0.014), g - vec2(0.012, 0.014)) / 0.00009) * in2 + 0.25 * open * smoothstep(0.046, 0.036, r) * in2 * (1.0 - uAmbient.b);
    }
  } else {
    for (float i = -1.0; i <= 1.0; i += 2.0) {
      float a = yaw + i * 1.05, z = cos(a);
      if (z < 0.05) continue;
      vec2 e = h - (fwd * sin(a) * rH * 0.80 + upw * 0.030); e.x /= mix(0.5, 1.0, z);
      float r = length(e), R = raven ? 0.020 : 0.027, open = smoothstep(0.006, -0.006, abs(e.y) - R * (1.0 - uHead.w));
      c = mix(c, eyeC, smoothstep(R + 0.004, R - 0.004, r) * open);
      glint += open * exp(-dot(e - vec2(0.008, 0.010), e - vec2(0.008, 0.010)) / 0.00007);
    }
  }
  vec3 beakC = raven ? vec3(0.055, 0.055, 0.065) : owl ? vec3(0.55, 0.47, 0.30) : uKind.x > 0.5 && uKind.x < 1.5 ? vec3(0.20, 0.17, 0.14) : vec3(0.10, 0.085, 0.08);
  c = mix(c, beakC * (1.0 + 0.8 * smoothstep(0.0, 0.03, dot(p - b0, upw))), beak * (1.0 - body * 0.35 * (1.0 - lz)));
  c = mix(c, owl ? vec3(0.60, 0.52, 0.40) : vec3(0.24, 0.15, 0.11), legs * (1.0 - body) * (1.0 - tail));
  // Light: the sky from above, the sun or the moon from its side, a fringe of it through the down.
  vec2 to = normalize((uLight.xy - P) * vec2(uAt.w, -1.0) + 1e-3);
  float bulge = smoothstep(-0.16, 0.0, round_) * body;
  float form = 0.62 + 0.38 * g.y * bulge + 0.20 * (1.0 - bulge);
  float lit = 0.35 + 0.65 * max(0.0, mix(0.55, dot(g, to), bulge));
  c = c * (uAmbient * 1.05 * form + (owl ? vec3(0.17, 0.16, 0.16) : vec3(0.055)) + uLightCol * uLight.z * 0.85 * lit);
  float rim = smoothstep(-0.055, -0.005, round_) * body * max(0.0, dot(g, to));
  c += (uLightCol * uLight.z * 0.5 + uEdge.rgb * uEdge.a) * rim * (0.35 + 0.65 * noise(p * 0.9).g);
  if (raven) c += vec3(0.10, 0.13, 0.22) * (uLight.z * 0.6 + uAmbient.b * 0.3) * quill * w;
  c += glint * (0.25 + 0.75 * max(uLight.z, uAmbient.b));
  o = vec4(min(c, vec3(1.0)), 1.0) * cover * uKind.z;
}`;

type Name2 = 'robin' | 'sparrow' | 'tit' | 'raven' | 'owl';
interface Sort { no: number; kind: Kind; /** px tall. */ tall: number; back: Rgb; breast: Rgb; cap: Rgb; /** How shy: lines a second that are too much. */ shy: number }
const SORTS: Readonly<Record<Name2, Sort>> = {
  robin: { no: 0, kind: 'finch', tall: 29, back: [0.34, 0.27, 0.18], breast: [0.74, 0.70, 0.62], cap: [0.86, 0.34, 0.10], shy: 6 },
  sparrow: { no: 1, kind: 'finch', tall: 29, back: [0.42, 0.27, 0.15], breast: [0.60, 0.55, 0.48], cap: [0.40, 0.25, 0.17], shy: 5 },
  tit: { no: 2, kind: 'finch', tall: 26, back: [0.30, 0.42, 0.46], breast: [0.88, 0.78, 0.26], cap: [0.16, 0.36, 0.66], shy: 5 },
  raven: { no: 3, kind: 'raven', tall: 45, back: [0.07, 0.075, 0.095], breast: [0.055, 0.058, 0.07], cap: [0.06, 0.06, 0.07], shy: 9 },
  owl: { no: 4, kind: 'owl', tall: 44, back: [0.40, 0.29, 0.18], breast: [0.72, 0.62, 0.47], cap: [0.5, 0.4, 0.3], shy: 9 },
};
interface Guest {
  sort: Sort;
  own: number;
  /** Comes, sits, crouches to go, has gone. */
  is: 'comes' | 'sits' | 'goes';
  t: number;
  stay: number;
  x: number;
  y: number;
  seat: Seat;
  face: 1 | -1;
  yaw: number; yawTo: number;
  pitch: number; pitchTo: number;
  blink: number;
  crouch: number;
  puff: number;
  tail: number;
  preen: number; preenTo: number;
  hop: { t: number; from: number; to: number } | null;
  /** When it does the next thing, s. */
  next: number;
  bird: Bird;
  /** Where it comes from or goes to: a side, and how steep. */
  way: number;
}

export class Perch implements Pass {
  readonly id = 'perch';
  private readonly sitP = later('sitting', SITTING);
  private airQ: Quads | null = null;
  private guest: Guest | null = null;
  /** Lines of text of the last seconds. */
  private stir = 0;
  private moving = 0;
  /** When it is looked again whether its place is still free, s. */
  private look = 0;
  constructor(private readonly life: Life, private readonly airP: Later) {}

  event(s: SkyState, name: Name, data?: unknown): void {
    const g = this.guest;
    if (!g) return;
    if (name === 'strike' || name === 'gust' && Math.random() < 0.35) return this.fly(s, g);
    if (name !== 'text') return;
    const n = Number(data) || 1;
    this.stir += n;
    if (g.is !== 'sits') return;
    if (this.stir > g.sort.shy * 2.2) return this.fly(s, g);
    // A line or two: it starts, and looks.
    if (n > 0 && Math.random() < 0.5) {
      g.crouch = Math.min(1, g.crouch + 0.35);
      [g.yawTo, g.preenTo, g.next] = [Math.random() * 0.8 - 0.2, 0, 0.5 + Math.random()];
    }
  }
  lay(s: SkyState): void {
    const g = this.guest;
    if (g && g.is !== 'goes' && !seated(s, g.seat, g.x, 14, g.sort.tall)) this.fly(s, g);
  }

  private come(s: SkyState): void {
    const r = Math.random;
    // Never before the map or a word (the owner's rule): only where nothing is.
    const free = seats(s, 26, 50, 20);
    if (!free.length) return;
    const seat = free[Math.floor(r() * free.length)]!;
    const night = s.day < 0.4;
    const names: Name2[] = night ? ['owl'] : s.placeTo === 'heights' ? ['raven', 'raven', 'robin'] : s.placeTo === 'city' ? ['sparrow', 'sparrow', 'tit', 'raven'] : this.life.year.cold > 0.4 ? ['robin', 'tit', 'robin', 'raven'] : ['robin', 'tit', 'sparrow', 'raven'];
    const sort = SORTS[names[Math.floor(r() * names.length)]!];
    const x = lerp(seat.x0, seat.x1, 0.1 + 0.8 * r());
    const way = r() < 0.5 ? -1 : 1;
    this.guest = {
      sort, own: r() * 9, is: 'comes', t: 0, stay: lerp(25, 75, r()), x, y: seat.y, seat, face: way > 0 ? -1 : 1, yaw: 1.4, yawTo: 1.2, pitch: 0, pitchTo: 0, blink: 0, crouch: 0.6, puff: 0, tail: 0, preen: 0, preenTo: 0,
      hop: null, next: 0.6, way, bird: { p: [0, 0, 0], v: [0, 0, 0], up: [0, 1, 0], ph: 0, amp: 1, shut: 0, hz: 1, size: 1, beating: true, turn: 0, seed: r() * 99, slot: [0, 0, 0] },
    };
  }
  private fly(_s: SkyState, g: Guest): void {
    if (g.is === 'goes') return;
    // (One that has not landed yet turns off where it is.)
    g.way = Math.random() < 0.75 ? g.face : (-g.face as 1 | -1);
    [g.is, g.t] = ['goes', g.is === 'comes' ? 0.16 : 0];
  }

  /** Its place in the air, `u` seconds from the edge: drawn at the depth where a bird of its kind is as tall as the one that sits. */
  private air(s: SkyState, g: Guest, u: number, dt: number): void {
    const eye = eyeOf(s.geom.W, s.geom.H);
    const sp = SPECIES[g.sort.kind];
    const z = this.depth(s, g);
    const k = g.sort.tall / 29;
    // Out from the edge with a dip, then up and away, faster and faster.
    const sx = g.x + g.way * k * (26 * u + 150 * u ** 1.75), sy = g.y - k * 14 - k * (30 * u + 62 * u ** 1.6) + k * 9 * Math.sin(Math.min(u, 0.5) * 6.28) * (g.is === 'goes' ? 1 : 0);
    const was = g.bird.p;
    const p = at(eye, sx, sy, z);
    const out = u > 0.02 ? 0.35 : 0;
    p[2] += u * z * 0.22;
    p[0] *= p[2] / z;
    p[1] *= p[2] / z;
    if (was[2] > 0 && dt > 0) g.bird.v = [(p[0] - was[0]) / dt, (p[1] - was[1]) / dt, (p[2] - was[2]) / dt + out];
    g.bird.p = p;
    const n = Math.hypot(...g.bird.v) || 1;
    const rear = sst(0.5, 0, u) * 0.7;
    // It stands up against the air as it lands and as it starts.
    g.bird.v = [g.bird.v[0] / n, g.bird.v[1] / n + (g.is === 'comes' ? rear + 0.5 : rear), g.bird.v[2] / n + (g.is === 'comes' ? -0.1 : 0.1)];
    g.bird.up = [-0.25 * g.bird.v[0], 1, 0.35];
    g.bird.amp = sp.shape === 'owl' ? 0.9 : 1;
    g.bird.shut = 0;
    g.bird.ph += dt * Math.PI * 2 * sp.hz * (1 + 0.6 * sst(1, 0, u));
  }
  private depth(s: SkyState, g: Guest): number {
    // Half its span in px: a small bird's wings reach about its own height to each side.
    const half = g.sort.tall * (g.sort.no === 4 ? 1.35 : g.sort.no === 3 ? 1.3 : 1.05);
    return (SPECIES[g.sort.kind].span / 2 * eyeOf(s.geom.W, s.geom.H).f) / half;
  }

  step(s: SkyState, dt: number): void {
    if (this.life.has('perch') && !this.guest) this.come(s);
    this.stir *= Math.exp(-dt / 1.6);
    const g = this.guest;
    if (!g) return;
    const r = Math.random;
    g.t += dt;
    this.life.plan.wait(12);
    this.moving -= dt;
    this.look -= dt;
    if (this.look < 0) {
      this.look = 0.5;
      this.lay(s);
    }
    if (s.out < 0.05) return void (this.guest = null);
    if (g.is === 'comes') {
      const u = 1.5 * (1 - g.t / 1.25);
      if (u > 0) this.air(s, g, u, dt);
      else [g.is, g.t, g.crouch, this.moving] = ['sits', 0, 0.9, 0.6];
      return;
    }
    if (g.is === 'goes') {
      g.crouch = ease(g.crouch, 1, dt, 0.05);
      if (g.t > 0.16) this.air(s, g, g.t - 0.16, dt);
      if (g.t > 3.2) this.guest = null;
      return;
    }
    if (g.t > g.stay || s.mix.rain * s.out > 0.55 || s.mix.heavy > 0.3 || s.out < 0.5 || s.spell > 0.3) return this.fly(s, g);
    const owl = g.sort.no === 4;
    g.next -= dt;
    if (g.next <= 0) {
      this.moving = 0.5;
      const k = r();
      g.preenTo = 0;
      if (k < 0.62) {
        // A look: the head jerks from one thing to the next, and is still between.
        [g.yawTo, g.pitchTo, g.next] = [owl ? lerp(-1.3, 1.3, r()) : lerp(-0.7, 1.9, r()), lerp(-0.25, 0.3, r()), owl ? lerp(1.5, 5, r()) : lerp(0.35, 2.2, r() ** 1.5)];
      } else if (k < 0.74 && !owl) [g.preenTo, g.yawTo, g.next, this.moving] = [1, -1.2, lerp(1.4, 3, r()), 3];
      else if (k < 0.84) [g.tail, g.next] = [1, lerp(0.4, 1.4, r())];
      else if (k < 0.93 && !owl) {
        const to = clamp(g.x + (r() < 0.7 ? g.face : -g.face) * lerp(7, 17, r()), g.seat.x0, g.seat.x1);
        if (Math.abs(to - g.x) > 4) {
          g.face = to > g.x ? 1 : -1;
          g.hop = { t: 0, from: g.x, to };
        }
        g.next = lerp(0.4, 1.6, r());
      } else [g.puff, g.next, this.moving] = [1, lerp(1, 2.5, r()), 1.6];
      if (r() < 0.3 || owl) g.blink = 1;
    }
    const fast = owl ? 0.10 : 0.028;
    g.yaw = ease(g.yaw, g.yawTo, dt, fast);
    g.pitch = ease(g.pitch, g.pitchTo, dt, fast);
    g.crouch = ease(g.crouch, 0, dt, 0.13);
    g.puff = ease(g.puff, s.mix.snow > 0.2 ? 0.7 : 0, dt, 0.7);
    g.tail = ease(g.tail, 0, dt, 0.09);
    g.blink = ease(g.blink, 0, dt, 0.09);
    g.preen = ease(g.preen, g.preenTo, dt, 0.12);
    if (g.hop) {
      g.hop.t += dt / 0.2;
      this.moving = 0.3;
      g.x = lerp(g.hop.from, g.hop.to, Math.min(1, g.hop.t));
      if (g.hop.t >= 1) [g.hop, g.crouch] = [null, 0.45];
    }
  }

  wants(): number {
    const g = this.guest;
    return !g ? 0 : g.is !== 'sits' || this.moving > 0 || g.crouch > 0.05 ? FAST : 5;
  }
  /** Over what is written in a pane it is a shadow that flits by. */
  private dim = 1;
  private veil(s: SkyState, eye: ReturnType<typeof eyeOf>, g: Guest): number {
    const [x, y] = seenAt(eye, g.bird.p);
    const near = g.is === 'comes' && Math.hypot(x - g.x, y - g.y) < 40;
    this.dim += ((near || clear(s, x - 14, y - 14, x + 14, y + 14) ? 1 : 0.25) - this.dim) * 0.35;
    return this.dim;
  }
  front(d: Draw): boolean {
    const { s } = d;
    const g = this.guest;
    const [sit, air] = [this.sitP.get(), this.airP.get()];
    if (!g || !sit || !air) return false;
    d.blend('over');
    const flies = g.is === 'comes' || (g.is === 'goes' && g.t > 0.16);
    if (flies) {
      if (!g.bird.p[2]) return false;
      const eye = eyeOf(s.geom.W, s.geom.H);
      const q = (this.airQ ??= birdQuads(1));
      q.clear();
      const sp: Species = { ...SPECIES[g.sort.kind], color: [lerp(g.sort.back[0], g.sort.breast[0], 0.15) * 0.8, lerp(g.sort.back[1], g.sort.breast[1], 0.15) * 0.8, lerp(g.sort.back[2], g.sort.breast[2], 0.15) * 0.8] };
      const u = g.is === 'comes' ? 1.5 * (1 - g.t / 1.25) : g.t - 0.16;
      putBird(q, g.bird, sp, s.out * (1 - sst(1.6, 2.8, u)) * this.veil(s, eye, g));
      air.use(d, { uEye: [eye.cx, eye.hy, eye.f, 0], uHide: [900, 999], uAir: [0, 0.05], uEdge: edgeOf(s) }, [d.noise]);
      q.draw();
      return true;
    }
    const up = g.hop ? Math.sin(Math.PI * Math.min(1, g.hop.t)) * g.sort.tall * 0.16 : 0;
    const breath = 0.12 * Math.sin(s.T * 2.4 + g.own);
    sit.use(d, {
      uAt: [g.x, g.y + 0.5 - up, g.sort.tall, g.face],
      uHead: [g.yaw, g.pitch, 0, clamp(g.blink * 1.4, 0, 1)],
      uBody: [clamp(g.crouch, 0, 1), g.puff + breath, g.tail - 0.4 * g.crouch, g.preen * (0.88 + 0.12 * Math.sin(s.T * 17))],
      uKind: [g.sort.no, g.own, s.out, up],
      uBack: g.sort.back, uBreast: g.sort.breast, uCap: g.sort.cap, uEdge: edgeOf(s),
    });
    const R = g.sort.tall * 1.2;
    full(d.to, [g.x - R, g.y - up - R * 1.1, R * 2, R * 1.5]);
    return true;
  }
}
