// What one tells of afterwards: very seldom, and only where it belongs
// (life/plan.ts, life/world.ts). A dragon goes before the moon; the fireworks of the Old Took's
// kind on a summer night in the Shire; the evening star, whom the Elves call
// Eärendil; and near Dol Guldur something without a shape that puts out the
// stars as it goes by. Quiet, far away, and gone in a minute.

import { type Draw, FAST, type Pass, SLOW } from '../pass';
import { type Later, Quads, full, later } from '../gl';
import type { Rgb, SkyState } from '../state';
import { clamp, lerp, sst } from '../../../../src/weather/worker/env';
import { birdQuads, putBird } from '../life/birdgl';
import { type Bird, SPECIES, at, eyeOf } from '../life/flocks';
import { type Life, openSky } from '../life/life';

const STAR = `
uniform vec4 uAt;    // where, how bright, how large
uniform vec3 uCol;
void main() {
  vec2 d = P - uAt.xy; float r = length(d), z = uAt.w;
  float tw = 0.90 + 0.10 * sin(uTime * 2.3) * sin(uTime * 3.7 + 1.0);
  float a = atan(d.y, d.x), core = exp(-r * r / (2.2 * z * z));
  // Fine rays that turn very slowly, as through wet lashes.
  float ray = pow(abs(cos(a * 2.0)), 90.0) * exp(-r / (15.0 * z)) + 0.55 * pow(abs(cos(a * 2.0 + 0.785)), 120.0) * exp(-r / (8.0 * z));
  float fine = pow(abs(cos(a * 7.0 + uTime * 0.05)), 30.0) * exp(-r / (6.5 * z)) * 0.35;
  float halo = exp(-r / (9.0 * z)) * 0.22 + exp(-r / (46.0 * z)) * 0.055;
  vec3 c = vec3(1.0) * core * 1.25 + uCol * (ray * 0.55 + fine + halo) * tw;
  c *= uAt.z * band(P.x) * smoothstep(150.0 * z, 60.0 * z, r);
  o = dithered(vec4(c, luma(c) * 0.5));
}`;
const SHADOW = `
uniform vec4 uAt;    // its middle, how far it reaches, how dark
void main() {
  vec2 p = (P - uAt.xy) / uAt.z; p.y *= 1.9;
  float t = uTime * 0.02;
  vec2 w = vec2(noise(p * 0.10 + vec2(t, 0.2)).r, noise(p * 0.10 + vec2(0.7, -t)).g) - 0.5;
  p += w * 1.1; p += (noise(p * 0.32 - t).rg - 0.5) * 0.42;
  float r = length(p), arms = noise(vec2(atan(p.y, p.x) * 0.16 + 0.5, r * 0.12 - t * 1.4)).r;
  float a = smoothstep(1.05, 0.12, r + (arms - 0.5) * 0.7);
  a *= uAt.w * smoothstep(0.0, 0.3, band(P.x));
  o = vec4(vec3(0.004, 0.003, 0.006) * a, a);
}`;
const EMBER_V = `
layout(location=0) in vec4 aWay;    // from, to
layout(location=1) in vec4 aCol;
layout(location=2) in float aR;
out vec2 q; flat out vec4 col; flat out vec2 rr;
void main() {
  vec2 e = aWay.zw - aWay.xy; float n = length(e); vec2 dir = n > 0.01 ? e / n : vec2(1.0, 0.0);
  float w = aR * 4.5; vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  q = vec2(mix(-w, n + w, k.x), mix(-w, w, k.y)); col = aCol; rr = vec2(aR, n);
  gl_Position = vec4((aWay.xy + dir * q.x + vec2(-dir.y, dir.x) * q.y) / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
const EMBER = `
in vec2 q; flat in vec4 col; flat in vec2 rr;
void main() {
  float u = rr.y > 0.0 ? sat(q.x / rr.y) : 1.0; vec2 d = vec2(q.x - u * rr.y, q.y);
  float r2 = dot(d, d) / (rr.x * rr.x), w = mix(0.12, 1.0, u);
  vec3 c = mix(col.rgb, vec3(1.0), 0.55 * exp(-r2 * 2.5) * u) * (exp(-r2 * 1.6) + 0.16 * exp(-r2 * 0.28)) * w * col.a * band(P.x);
  o = vec4(c, luma(c) * 0.35);
}`;

/** One spark: `drag`, `fall`; `trail` s of its way behind it. */
interface Ember { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; drag: number; fall: number; trail: number; c: Rgb; to: Rgb; wink: number }
type Bloom = 'lily' | 'willow' | 'ring' | 'wheel' | 'butterflies' | 'dragonet';
interface Rocket { x: number; y: number; vx: number; vy: number; t: number; fuse: number; bloom: Bloom; c: Rgb }
const GOLD: Rgb = [1, 0.7, 0.26];
const FIRES: readonly Rgb[] = [GOLD, [0.45, 1, 0.5], [0.5, 0.72, 1], [1, 0.4, 0.3], [0.86, 0.6, 1], [1, 0.92, 0.75]];
const MOST = 1100;

interface Going { t: number; life: number; a: number; b: number; own: number }
type What = 'dragon' | 'star' | 'shadow';
const LIVES: Readonly<Record<What, number>> = { dragon: 26, star: 130, shadow: 70 };

export class Wonders implements Pass {
  readonly id = 'wonders';
  private readonly on = new Map<What, Going>();
  private readonly p = { star: later('star', STAR), shadow: later('shadow', SHADOW), embers: later('embers', EMBER, EMBER_V) };
  private airQ: Quads | null = null;
  private emberQ: Quads | null = null;
  private readonly dragon: Bird = { p: [0, 0, 0], v: [-1, 0, 0], up: [0, 1, 0], ph: 0, amp: 1, shut: 0, hz: 0.42, size: 1, beating: true, turn: 0, seed: 1, slot: [0, 0, 0] };
  private embers: Ember[] = [];
  private rockets: Rocket[] = [];
  /** The rockets still to come, s from now. */
  private plan: { in: number; bloom: Bloom }[] = [];
  constructor(private readonly life: Life, private readonly air: Later) {}

  step(s: SkyState, dt: number): void {
    const r = Math.random;
    for (const w of ['dragon', 'star', 'shadow'] as const) if (this.life.has(w)) this.on.set(w, { t: 0, life: LIVES[w], a: r(), b: r(), own: r() * 9 });
    if (this.life.has('fireworks')) {
      let t = 0.3;
      const kinds: Bloom[] = ['lily', 'willow', 'ring', 'butterflies', 'lily', 'wheel', 'willow'];
      this.plan = [];
      for (let i = 0; i < 7 + r() * 4; i++) {
        this.plan.push({ in: t, bloom: kinds[Math.floor(r() * kinds.length)]! });
        t += r() < 0.3 ? 0.5 : 1.8 + 3 * r();
      }
      for (let i = 0; i < 5; i++) this.plan.push({ in: t + 1 + i * 0.35, bloom: i === 4 ? 'dragonet' : 'lily' });
    }
    for (const [w, g] of this.on) if ((g.t += dt) > g.life || s.out < 0.02) this.on.delete(w);
    if (this.plan.length || this.rockets.length || this.embers.length) this.fire(s, dt);
    const d = this.on.get('dragon');
    if (d) this.fly(s, d, dt);
  }

  /** Before the moon if it is up, on a long flat bow. */
  private fly(s: SkyState, g: Going, dt: number): void {
    const { W, H } = s.geom;
    const eye = eyeOf(W, H);
    const m = s.moon;
    const [mx, my] = m.show > 0.05 ? [m.x, m.y] : [lerp(...openSky(s), 0.55), H * 0.2];
    const u = g.t / g.life;
    const dir = g.a < 0.5 ? -1 : 1;
    // It is before the moon in the middle of its way.
    const x = mx + dir * (u - 0.5) * W * 0.95;
    const y = my + (0.12 * H * (g.b - 0.5) * 2 + 24) * (u - 0.5) * 2 + 34 * (u - 0.5) ** 2 * 4 - 3 * Math.sin(this.dragon.ph);
    const b = this.dragon;
    const p = at(eye, x, y, 300 + 60 * (u - 0.5));
    if (g.t > dt * 1.5) b.v = [p[0] - b.p[0], (p[1] - b.p[1]) * 0.6, p[2] - b.p[2] + dir * 0 - 0.12];
    b.p = p;
    // (Turned a little to us, so that the wings are seen.)
    b.up = [0.12 * dir, 1, -1.25];
    b.amp = 0.35 + 0.65 * sst(-0.4, 0.5, Math.sin(g.t * 0.5 + g.own));
    b.ph += dt * Math.PI * 2 * SPECIES.dragon.hz * (0.6 + 0.4 * b.amp);
  }

  private fire(s: SkyState, dt: number): void {
    const { H } = s.geom;
    const r = Math.random;
    for (const p of this.plan) p.in -= dt;
    for (const p of this.plan.filter((q) => q.in <= 0)) {
      const [from, to] = openSky(s);
      const x = lerp(from, to, 0.18 + 0.64 * r());
      const top = H * (0.12 + 0.2 * r());
      const fuse = 1.5 + 0.4 * r();
      this.rockets.push({ x, y: H * 0.62, vx: (r() - 0.5) * 36, vy: (-2 * (H * 0.62 - top)) / fuse, t: 0, fuse, bloom: p.bloom, c: FIRES[Math.floor(r() * FIRES.length)]! });
    }
    this.plan = this.plan.filter((q) => q.in > 0);
    for (const k of this.rockets) {
      k.t += dt;
      k.vy -= (k.vy / Math.max(0.05, k.fuse - k.t + dt)) * dt;
      k.x += k.vx * dt;
      k.y += k.vy * dt;
      for (const back of [0, 0.5]) this.spark({ x: k.x - k.vx * dt * back, y: k.y - k.vy * dt * back, vx: (r() - 0.5) * 14, vy: 20 + 20 * r(), life: 0.35 + 0.4 * r(), r: 0.8, c: GOLD, to: [0.7, 0.2, 0.05], fall: 20, trail: 0.05 });
      if (k.t >= k.fuse) this.burst(s, k);
    }
    this.rockets = this.rockets.filter((k) => k.t < k.fuse);
    for (const e of this.embers) {
      e.t += dt;
      const k = Math.exp(-e.drag * dt);
      e.vx = e.vx * k + s.wind.v * 0.012 * dt * 20;
      e.vy = e.vy * k + e.fall * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
    this.embers = this.embers.filter((e) => e.t < e.life);
    this.glow = this.glow.filter((g) => (g.t += dt) < 1.4);
    for (const g of this.glow.slice(-3)) s.sparks.push({ x: g.x, y: g.y, r: 520, k: 0.75 * (1 - g.t / 1.4) ** 2 * s.out, color: g.c });
  }
  private glow: { x: number; y: number; t: number; c: Rgb }[] = [];
  private spark(e: Partial<Ember> & Pick<Ember, 'x' | 'y' | 'vx' | 'vy' | 'life' | 'c'>): void {
    if (this.embers.length < MOST) this.embers.push({ t: 0, r: 1.1, drag: 1.4, fall: 26, trail: 0.12, to: e.c, wink: 0, ...e });
  }
  private burst(s: SkyState, k: Rocket): void {
    const r = Math.random;
    const TAU = Math.PI * 2;
    const { x, y, c } = k;
    const z = clamp(s.geom.H / 1080, 0.7, 1.3);
    this.glow.push({ x, y, t: 0, c });
    /** A place on a ball, seen flat. */
    const ball = (v: number): [number, number] => {
      const [u, a] = [2 * r() - 1, TAU * r()];
      const q = Math.sqrt(1 - u * u);
      return [Math.cos(a) * q * v, Math.sin(a) * q * v];
    };
    switch (k.bloom) {
      case 'lily': {
        // Petals: sheaves of sparks that bend out and down, and a golden heart.
        const n = 7 + Math.floor(r() * 3);
        const off = r() * TAU;
        for (let i = 0; i < n; i++) for (let j = 0; j < 13; j++) {
          const a = off + (i / n) * TAU + (r() - 0.5) * 0.2 * (1 - j / 13);
          const v = z * (95 + 14 * j);
          this.spark({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.86, life: 1.7 + 0.9 * r(), r: 1.1, drag: 1.5, fall: 34, trail: 0.22, c, to: [c[0] * 0.6, c[1] * 0.35, c[2] * 0.4] });
        }
        for (let i = 0; i < 22; i++) {
          const [vx, vy] = ball(z * 52);
          this.spark({ x, y, vx, vy, life: 1.3 + r(), r: 1, c: GOLD, to: [0.8, 0.25, 0.05], wink: 1 });
        }
        break;
      }
      case 'willow':
        for (let i = 0; i < 90; i++) {
          const [vx, vy] = ball(z * (90 + 60 * r()));
          this.spark({ x, y, vx, vy: vy - 25, life: 2.6 + 1.5 * r(), r: 0.95, drag: 1.1, fall: 48, trail: 0.42, c: GOLD, to: [0.75, 0.24, 0.05], wink: 0.6 });
        }
        break;
      case 'ring': {
        const tilt = 0.25 + 0.5 * r(), turn = r() * TAU, d = FIRES[Math.floor(r() * FIRES.length)]!;
        for (let i = 0; i < 56; i++) {
          const a = (i / 56) * TAU;
          const [u, v] = [Math.cos(a) * 150 * z, Math.sin(a) * 150 * z * tilt];
          this.spark({ x, y, vx: u * Math.cos(turn) - v * Math.sin(turn), vy: u * Math.sin(turn) + v * Math.cos(turn), life: 1.9 + 0.4 * r(), r: 1.15, fall: 20, trail: 0.1, c });
        }
        for (let i = 0; i < 60; i++) {
          const [vx, vy] = ball(z * 78);
          this.spark({ x, y, vx, vy, life: 1.8 + 0.8 * r(), r: 1, fall: 22, c: d, wink: 0.8 });
        }
        break;
      }
      case 'wheel':
        for (let i = 0; i < 84; i++) {
          const a = (i % 6) / 6 * TAU + i * 0.055;
          const v = z * (30 + i * 1.8);
          this.spark({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.5 + i * 0.012, r: 1.05, fall: 16, trail: 0.16, c: i % 2 ? c : GOLD });
        }
        break;
      case 'butterflies':
        // Each spark flutters off on its own way.
        for (let i = 0; i < 46; i++) {
          const [vx, vy] = ball(z * (60 + 70 * r()));
          this.spark({ x, y, vx, vy, life: 2.6 + 1.6 * r(), r: 1.5, drag: 0.9, fall: 5, trail: 0.05, c: FIRES[i % FIRES.length]!, wink: 2 });
        }
        break;
      case 'dragonet': {
        // The last: red-gold wings, a neck, a long tail, open for a breath in the sky.
        const put = (u: number, v: number, cc: Rgb): void => this.spark({ x, y, vx: u * 330 * z, vy: v * 330 * z, life: 2.5 + 0.5 * r(), r: 1.15, drag: 2.3, fall: 9, trail: 0.05, c: cc, to: [0.6, 0.08, 0.03], wink: 0.4 });
        const RED: Rgb = [1, 0.36, 0.14];
        for (let i = 0; i <= 26; i++) {
          const t = i / 26;
          put(lerp(-0.62, 0.72, t), 0.10 * Math.sin(t * 7) * (0.4 + t) - 0.10 * (1 - t), GOLD);
          for (const f of [1, -1]) {
            put(f * 0.62 * t + 0.02, -0.52 * Math.sin(t * 2.0) ** 0.8 - 0.02, RED);
            put(f * 0.62 * t + 0.02, -0.06 - 0.42 * t * t - 0.09 * Math.abs(Math.sin(t * 9.4)), RED);
          }
        }
        for (let i = 0; i < 26; i++) put(-0.66 - 0.4 * r(), -0.12 + 0.24 * (r() - 0.5) * r(), [1, 0.85, 0.4]);
      }
    }
  }

  wants(): number {
    if (this.embers.length || this.plan.length || this.rockets.length || this.on.has('dragon')) return FAST;
    return this.on.has('shadow') ? SLOW : this.on.has('star') ? 12 : 0;
  }

  back(d: Draw): void {
    const { s } = d;
    const { W, H } = s.geom;
    const [from, to] = openSky(s);
    const clear = (1 - 0.85 * s.cover) * (1 - s.mix.fog) * s.out;
    const shadow = this.on.get('shadow');
    if (shadow) {
      const u = shadow.t / shadow.life;
      d.blend('over');
      const R = H * 0.42;
      const [x, y] = [lerp(W * 1.25, W * 0.35, u), H * (0.16 + 0.12 * shadow.a) + 20 * Math.sin(u * 5)];
      this.p.shadow.get()?.use(d, { uAt: [x, y, R, 0.96 * sst(0, 0.15, u) * (1 - sst(0.8, 1, u)) * s.out] });
      full(d.to, [x - R * 1.6, y - R, R * 3.2, R * 2]);
    }
    const star = this.on.get('star');
    if (star) {
      const k = sst(0, 14, star.t) * (1 - sst(star.life - 18, star.life, star.t)) * clear;
      this.star(d, lerp(from, to, 0.35 + 0.4 * star.a), H * (0.30 + 0.05 * star.b) - star.t * 0.22, k, 1.5, [0.78, 0.88, 1]);
    }
    const dragon = this.on.get('dragon');
    if (dragon) {
      const eye = eyeOf(W, H);
      const q = (this.airQ ??= birdQuads(1));
      q.clear();
      const u = dragon.t / dragon.life;
      putBird(q, this.dragon, SPECIES.dragon, 0.97 * sst(0, 0.1, u) * (1 - sst(0.9, 1, u)) * s.out);
      d.blend('over');
      const m = s.moon;
      this.air.get()?.use(d, { uEye: [eye.cx, eye.hy, eye.f, 0], uHide: [900, 999], uAir: [0, 0.02], uEdge: [0.5, 0.6, 0.85, 0.16 * m.show] }, [d.noise]);
      q.draw();
    }
    const embers = this.p.embers.get();
    if (!this.embers.length || !embers) return;
    const q = (this.emberQ ??= new Quads([4, 4, 1], MOST));
    q.clear();
    for (const e of this.embers) {
      const u = e.t / e.life;
      const [vx, vy] = [e.vx * e.trail, e.vy * e.trail];
      // (Some of them glitter as they go out.)
      const wink = e.wink ? 1 - Math.min(1, e.wink) * (u > 0.4 || e.wink > 1 ? 0.5 + 0.5 * Math.sin(e.t * 23 + e.x) : 0) : 1;
      const flit = e.wink > 1 ? 5 * Math.sin(e.t * 7 + e.life * 40) : 0;
      const k = Math.sqrt(u);
      q.push(e.x - vx, e.y - vy + flit, e.x, e.y + flit, lerp(e.c[0], e.to[0], k), lerp(e.c[1], e.to[1], k), lerp(e.c[2], e.to[2], k), (1 - u * u) * wink * s.out * (1 - 0.6 * s.cover), e.r * 1.2 * (1 - 0.3 * u));
    }
    d.blend('add');
    embers.use(d);
    q.draw();
  }
  private star(d: Draw, x: number, y: number, k: number, z: number, c: Rgb): void {
    const p = this.p.star.get();
    if (k < 0.004 || !p) return;
    d.blend('over');
    p.use(d, { uAt: [x, y, k, z], uCol: c });
    full(d.to, [x - 150 * z, y - 150 * z, 300 * z, 300 * z]);
  }
}
