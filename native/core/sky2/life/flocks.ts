// Birds in the air: how flocks move. Everything is in metres in front of an
// eye that looks at the horizon (x to the right, y up, z away), so that near
// and far, big and small, fast and slow come out right by themselves; the
// speeds are a little under nature's, for the calm. Each bird has a will: its
// place in a wedge, its neighbours in a flock (Reynolds' three rules), the
// circle it soars in, the insect it is after. Pure.

import { clamp, lerp, sst } from '../../../../src/weather/worker/env';

export type V3 = [number, number, number];
/** The view: the window's middle, the horizon's height and the focal length, px. */
export interface Eye {
  W: number;
  H: number;
  cx: number;
  hy: number;
  f: number;
}
export const eyeOf = (W: number, H: number): Eye => ({ W, H, cx: W / 2, hy: H * 0.56, f: W * 0.55 });
export const at = (e: Eye, sx: number, sy: number, z: number): V3 => [((sx - e.cx) / e.f) * z, ((e.hy - sy) / e.f) * z, z];
export const seenAt = (e: Eye, p: Readonly<V3>): [number, number] => [e.cx + (e.f * p[0]) / p[2], e.hy - (e.f * p[1]) / p[2]];

/** The shapes, in the order of the shader's table (passes/birds.ts). */
export const SHAPES = ['goose', 'crow', 'gull', 'swallow', 'eagle', 'songbird', 'bat', 'owl', 'moth'] as const;
export type Shape = (typeof SHAPES)[number];

export interface Species {
  shape: Shape;
  /** Wing tip to wing tip, m; m a second; wing beats a second. */
  span: number;
  speed: number;
  hz: number;
  /** How far the wings go, radians either way; how much higher than its shape has them they are held in a glide (birdgl.ts `pose`). */
  amp: number;
  lift: number;
  /** Seconds of beats and of gliding, about. */
  beat: number;
  glide: number;
  /** Glides with its wings shut (small birds bound through the air). */
  bound?: true;
  color: Readonly<V3>;
}
export const SPECIES = {
  goose: { shape: 'goose', span: 1.7, speed: 4.4, hz: 2.3, amp: 0.5, lift: 0, beat: 9, glide: 0.8, color: [0.2, 0.17, 0.15] },
  crow: { shape: 'crow', span: 0.95, speed: 4.2, hz: 2.5, amp: 0.62, lift: 0, beat: 3.5, glide: 1.6, color: [0.05, 0.055, 0.07] },
  raven: { shape: 'crow', span: 1.3, speed: 5.5, hz: 2, amp: 0.55, lift: 0, beat: 2.2, glide: 3.5, color: [0.045, 0.05, 0.065] },
  gull: { shape: 'gull', span: 1.35, speed: 5, hz: 1.7, amp: 0.45, lift: 0, beat: 2, glide: 4.5, color: [0.86, 0.88, 0.92] },
  dove: { shape: 'songbird', span: 0.68, speed: 5.6, hz: 4.2, amp: 0.75, lift: 0.18, beat: 3, glide: 0.9, color: [0.42, 0.44, 0.5] },
  finch: { shape: 'songbird', span: 0.34, speed: 4.6, hz: 6.2, amp: 0.8, lift: 0, beat: 0.55, glide: 0.4, bound: true, color: [0.24, 0.19, 0.14] },
  starling: { shape: 'songbird', span: 0.4, speed: 8, hz: 5.5, amp: 0.6, lift: 0, beat: 1.6, glide: 0.5, color: [0.07, 0.07, 0.09] },
  swallow: { shape: 'swallow', span: 0.36, speed: 7.5, hz: 5, amp: 0.65, lift: 0, beat: 0.8, glide: 1.3, color: [0.07, 0.09, 0.17] },
  eagle: { shape: 'eagle', span: 2.3, speed: 4.8, hz: 1.25, amp: 0.42, lift: 0, beat: 1.8, glide: 14, color: [0.17, 0.115, 0.07] },
  greatEagle: { shape: 'eagle', span: 15, speed: 15, hz: 0.5, amp: 0.4, lift: 0, beat: 4, glide: 16, color: [0.2, 0.135, 0.075] },
  bat: { shape: 'bat', span: 0.32, speed: 2.9, hz: 4.4, amp: 0.8, lift: 0, beat: 2.2, glide: 0.3, color: [0.165, 0.15, 0.15] },
  owl: { shape: 'owl', span: 0.95, speed: 3.4, hz: 1.7, amp: 0.5, lift: 0, beat: 1.8, glide: 2.8, color: [0.33, 0.265, 0.2] },
  moth: { shape: 'moth', span: 0.06, speed: 0.8, hz: 6.5, amp: 0.95, lift: 0, beat: 1.6, glide: 0.12, color: [0.62, 0.56, 0.46] },
} as const satisfies Record<string, Species>;
export type Kind = keyof typeof SPECIES;

export interface Bird {
  p: V3;
  v: V3;
  /** Which way is up for it, eased: it leans into its turns. */
  up: V3;
  /** The beat's phase, radians; how much it beats (0 glides); how shut the wings are. */
  ph: number;
  amp: number;
  shut: number;
  hz: number;
  size: number;
  beating: boolean;
  turn: number;
  /** Of its own: a slow uneasiness, a place in the wedge. */
  seed: number;
  slot: V3;
}
export type Rand = () => number;
const TAU = Math.PI * 2;

/** The way of a whole flock: a soft curve through three places, one way, at an even pace. */
interface Way {
  a: V3;
  b: V3;
  c: V3;
  t: number;
  len: number;
}
type Mode = 'wedge' | 'flock' | 'soar' | 'dart' | 'pass';

export class Flock {
  readonly birds: Bird[] = [];
  readonly sp: Species;
  age = 0;
  /** 0 to 1: the whole flock comes and goes softly where it begins or ends in plain sight. */
  show = 1;
  done = false;
  private readonly way: Way;
  private readonly home: V3 = [0, 0, 0];
  private readonly wind: V3 = [0, 0, 0];
  /** How far to the sides those go that hunt, m. */
  private across = 12;
  private orbit = { r: 12, a: 0, dir: 1, climb: 0 };
  private life = 60;
  /** Where the text begins to cover them, a part of the width; the open sky of a great flock, px. */
  private edge = 0.36;
  private open: readonly [number, number] | null = null;
  private lead = 0;
  private leadIn = 14;

  constructor(readonly kind: Kind, readonly mode: Mode, n: number, private readonly eye: Eye, private readonly rand: Rand, o: { z?: number; ltr?: boolean; life?: number; y?: number; /** Where its middle is, or what it passes, a part of the width. */ x?: number; radius?: number; /** Where the open sky is, px: soarers keep to it, and a great flock. */ over?: readonly [number, number] } = {}) {
    const sp = (this.sp = SPECIES[kind]);
    const { W, H } = eye;
    const R = (a: number, b: number): number => a + (b - a) * rand();
    const ltr = o.ltr ?? rand() < 0.5;
    const z = o.z ?? 90;
    const y = o.y ?? R(0.1, 0.3);
    if (mode === 'soar' || mode === 'dart') {
      const x = o.x ?? (o.over ? (o.over[0] + (o.over[1] - o.over[0]) * R(0.35, 0.8)) / W : R(0.56, 0.8));
      const own = o.radius ?? 12;
      // (In a narrow sky it keeps to that: small ones wholly, a wide circle as far as it can still be flown.)
      const wide = o.over ? ((o.over[1] - o.over[0]) / eye.f) * z : Infinity;
      const r = mode === 'dart' ? own : Math.max(own * 0.55, Math.min(own, wide * 0.5));
      this.across = Math.min(r, wide * 0.36);
      const c = at(eye, x * W, y * H, z);
      this.way = { a: c, b: c, c: [c[0] + (ltr ? 1 : -1) * Math.min(r * 1.6, wide * 0.25), c[1] + r * 0.4, z * 1.25], t: 0, len: 1 };
      this.orbit = { r, a: rand() * TAU, dir: ltr ? 1 : -1, climb: R(0.1, 0.3) };
      this.life = o.life ?? 45;
      this.show = 0;
    } else {
      // In from beyond the window's right, or from far off; out over the text, where it fades, or up and away.
      const off = (60 + (sp.span * eye.f) / z) / W;
      // (Not from deep under the text: they would be a long time on their way before anyone saw them.)
      const edge = this.edge = o.over ? clamp(o.over[0] / W - 0.07, 0.32, 0.62) : 0.36;
      const [x0, x1] = ltr ? [edge, 1 + off] : [1 + off, edge - 0.04];
      const a = at(eye, x0 * W, H * (y + R(-0.04, 0.1)), z * R(0.85, 1.35));
      const b = at(eye, (o.x ?? R(0.55, 0.8)) * W, H * (y + R(-0.05, 0.05)), z);
      const c = at(eye, x1 * W, H * (y - R(-0.04, 0.12)), z * R(0.85, 1.5));
      this.way = { a, b, c, t: 0, len: 1 };
      if (n > 60 && o.over) {
        // It comes from behind the dock, turns over the open sky, and goes the same way, higher and farther.
        const [from, to] = o.over;
        const put = (u: number, h: number, zz: number): V3 => at(eye, from + (to - from) * u, H * h, zz);
        this.open = o.over;
        this.way = { a: put(1.35, y + 0.1, z), b: put(0.42, y, z), c: put(1.5, y - 0.1, z * 1.3), t: 0, len: 1 };
      }
      this.way.len = (dist(this.way.a, this.way.b) + dist(this.way.b, this.way.c) + (n > 60 && o.over ? 0 : dist(a, c))) / 2;
      // (A great flock takes its time: it is on its way to its trees, and in no hurry.)
      this.life = this.way.len / (sp.speed * (n > 60 ? 0.17 : 1));
      this.show = ltr ? 0 : 1;
    }
    this.along(0, this.home);
    const d = this.heading();
    const gap = sp.span * (mode === 'wedge' ? 1.15 : 1.7);
    for (let i = 0; i < n; i++) {
      const s = this.slotOf(i, n, gap);
      const spread = Math.cbrt(n) * gap * (n > 60 ? 0.9 : 1.15);
      const from: V3 = mode === 'wedge' ? this.place(s, d) : [this.home[0] + R(-1, 1) * spread * 1.4, this.home[1] + R(-0.6, 0.6) * spread, this.home[2] + R(-1, 1) * spread];
      this.birds.push({
        p: from, v: [d[0] * sp.speed, d[1] * sp.speed, d[2] * sp.speed], up: [0, 1, 0], ph: rand() * TAU, amp: 1, shut: 0, hz: sp.hz * R(0.9, 1.1), size: R(0.93, 1.07),
        beating: true, turn: R(0.2, 1) * sp.beat, seed: rand() * 1000, slot: s,
      });
    }
    if (mode === 'soar') this.birds.forEach((b, i) => { b.beating = false; b.amp = 0; b.turn = R(2, sp.glide); b.seed = i; });
  }

  private along(t: number, out: V3): void {
    const { a, b, c } = this.way;
    const u = 1 - t;
    for (let i = 0; i < 3; i++) {
      // (Through b in the middle, not only near it.)
      const m = 2 * b[i]! - (a[i]! + c[i]!) / 2;
      out[i] = u * u * a[i]! + 2 * u * t * m + t * t * c[i]!;
    }
  }
  private heading(): V3 {
    const p: V3 = [0, 0, 0], q: V3 = [0, 0, 0];
    const t = clamp(this.way.t, 0, 0.99);
    this.along(t, p);
    this.along(t + 0.01, q);
    return unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
  }
  /** A place in the wedge: behind and beside the one before, one arm longer than the other, never ruler straight. */
  private slotOf(i: number, n: number, gap: number): V3 {
    if (!i) return [0, 0, 0];
    const short = Math.round(n * 0.38);
    const [side, k] = i <= short * 2 ? [i % 2 ? 1 : -1, Math.ceil(i / 2)] : [-1, i - short];
    return [side * k * gap * 0.92, Math.sin(k * 1.3 + side) * gap * 0.12, -k * gap * 1.02 + Math.sin(k * 0.9 + side * 2) * gap * 0.16];
  }
  private place(s: Readonly<V3>, d: Readonly<V3>): V3 {
    const n = Math.hypot(d[0], d[2]) || 1;
    const [rx, rz] = [d[2] / n, -d[0] / n];
    return [this.home[0] + s[0] * rx + s[2] * d[0], this.home[1] + s[1] + s[2] * d[1] * 0.4, this.home[2] + s[0] * rz + s[2] * d[2]];
  }

  /** The weather turns: they make for the edge. */
  leave(): void {
    if (this.mode === 'soar' || this.mode === 'dart') this.life = Math.min(this.life, this.age + 5);
  }

  step(dt: number): void {
    this.age += dt;
    const { sp, birds, mode, way, eye } = this;
    way.t = this.age / this.life;
    if (mode === 'soar' || mode === 'dart') {
      this.show = sst(0, mode === 'dart' ? 1.6 : 5, this.age) * (1 - sst(this.life - (mode === 'dart' ? 2.5 : 7), this.life, this.age));
      this.done = this.age > this.life;
      this.along(clamp(way.t, 0, 1), this.home);
    } else {
      this.along(way.t, this.home);
      if (this.show < 1) this.show = sst(0, 3, this.age);
      // Gone when the last of them is: a long tail takes its time.
      if (way.t > 1) this.done = way.t > 1.6 || birds.every((b) => { const [x] = seenAt(eye, b.p); return b.p[2] < 2 || x > eye.W + 60 || x < eye.W * (this.edge + 0.02); });
    }
    if (mode === 'wedge') this.wedge(dt);
    else if (mode === 'flock') this.flock(dt);
    else if (mode === 'soar') this.soar(dt);
    else if (mode === 'dart') this.dart(dt);
    else this.single(dt);
    for (const b of birds) this.beat(b, dt, sp);
  }

  private wedge(dt: number): void {
    const d = this.heading();
    const T = this.age;
    this.leadIn -= dt;
    if (this.leadIn <= 0 && this.birds.length > 6) {
      // The one in front is tired: it falls back a place or two, and another takes the lead.
      this.leadIn = 16 + 14 * this.rand();
      const k = 1 + Math.floor(this.rand() * 2);
      const [a, b] = [this.birds[this.lead]!, this.birds.find((x) => x.slot === this.birds[(this.lead + k) % this.birds.length]!.slot)!];
      [a.slot, b.slot] = [b.slot, a.slot];
      this.lead = this.birds.indexOf(b);
    }
    for (const b of this.birds) {
      const s = b.slot;
      // A wave runs back through the arms: each one follows the one before.
      const back = -s[2];
      const wave: V3 = [s[0] + Math.sin(T * 0.55 - back * 0.16) * back * 0.055, s[1] + Math.sin(T * 0.7 - back * 0.22 + 1) * back * 0.03 + Math.sin(T * 0.9 + b.seed) * 0.22, s[2] + Math.sin(T * 0.43 + b.seed) * 0.35];
      const to = this.place(wave, d);
      this.towards(b, (to[0] - b.p[0]) * 1.1 + d[0] * this.sp.speed, (to[1] - b.p[1]) * 1.1 + d[1] * this.sp.speed, (to[2] - b.p[2]) * 1.1 + d[2] * this.sp.speed, dt, 2.2);
    }
  }

  private flock(dt: number): void {
    const { birds, sp, home } = this;
    const n = birds.length;
    const many = n > 60;
    const near = sp.span * (many ? 5.5 : 6);
    const own = sp.span * (many ? 4.2 : 4);
    const d = this.heading();
    const T = this.age;
    // A great flock is a cloud that folds and pours: its heart wanders, and turns run through it.
    const w = many ? Math.cbrt(n) * sp.span * 1.9 : 0;
    const heart: V3 = [home[0] + Math.sin(T * 0.42) * w * 1.7 + Math.sin(T * 0.23 + 2) * w, home[1] + Math.sin(T * 0.57 + 1) * w * 0.75, home[2] + Math.cos(T * 0.37) * w * 1.2];
    if (this.open) {
      // It turns before the text, not under it: the nearer, the more it gives way.
      const [from, to] = this.open;
      const [x] = seenAt(this.eye, heart);
      const least = from + (to - from) * 0.42;
      const soft = (to - from) * 0.25;
      if (x < least + soft) heart[0] += ((least + soft * Math.exp((x - least - soft) / soft) - x) / this.eye.f) * heart[2];
    }
    const wide = Math.cbrt(n) * sp.span * 2.6;
    // (Neighbours by a grid of cells, all in arrays that stay: hundreds of birds in a fraction of a ms.)
    const { at, heads, next, want } = (this.room ??= { at: new Float64Array(n * 6), heads: new Int32Array(CELLS), next: new Int32Array(n), want: new Float64Array(n * 3) });
    heads.fill(-1);
    const c = (v: number): number => Math.floor(v / near);
    const key = (x: number, y: number, z: number): number => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & (CELLS - 1);
    for (let i = 0, k = 0; i < n; i++) {
      const { p, v } = birds[i]!;
      const cell = key(c(p[0]), c(p[1]), c(p[2]));
      [next[i], heads[cell]] = [heads[cell]!, i];
      at[k++] = p[0]; at[k++] = p[1]; at[k++] = p[2]; at[k++] = v[0]; at[k++] = v[1]; at[k++] = v[2];
    }
    const s = sp.speed;
    const ax: V3 = many ? [0.25 * Math.sin(T * 0.3), 1, 0.4 * Math.cos(T * 0.21)] : [0, 0, 0];
    // (In a great flock each bird thinks again at every second step, half of them at a time; it flies on in between.)
    const [first, by] = many && this.thought ? [(this.turn ^= 1), 2] : [0, 1];
    this.thought = true;
    for (let i = first; i < n; i += by) {
      const b = birds[i]!;
      const o = i * 6;
      const [px, py, pz] = [at[o]!, at[o + 1]!, at[o + 2]!];
      const cx = c(px), cy = c(py), cz = c(pz);
      let m = 0, mx = 0, my = 0, mz = 0, vx = 0, vy = 0, vz = 0, ox = 0, oy = 0, oz = 0;
      search: for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) {
        for (let j = heads[key(x, y, z)]!; j >= 0; j = next[j]!) {
          if (j === i) continue;
          const q = j * 6;
          const dx = at[q]! - px, dy = at[q + 1]! - py, dz = at[q + 2]! - pz;
          const r2 = dx * dx + dy * dy + dz * dz;
          if (r2 > near * near || r2 < 1e-8) continue;
          m++;
          mx += dx; my += dy; mz += dz;
          vx += at[q + 3]!; vy += at[q + 4]!; vz += at[q + 5]!;
          if (r2 < own * own) { const r = Math.sqrt(r2), k = (1 - r / own) / r; ox -= dx * k; oy -= dy * k; oz -= dz * k; }
          // (A bird minds only the few around it: that is what makes the turns run.)
          if (m > 9) break search;
        }
      }
      // Round the heart of a great flock; else the way of all.
      const hx = px - heart[0], hy = py - heart[1], hz = pz - heart[2];
      let sx = d[0], sy = d[1], sz = d[2];
      if (many) {
        [sx, sy, sz] = [ax[1] * hz - ax[2] * hy, ax[2] * hx - ax[0] * hz, ax[0] * hy - ax[1] * hx];
        const l = Math.hypot(sx, sy, sz) || 1;
        sx /= l; sy /= l; sz /= l;
      }
      const will = (a: number, off: number, v: number, vel: number, mid: number, away: number, swirl: number): number => {
        // (Inside the great cloud nothing pulls; at its edge they turn back in.)
        const pull = many ? clamp(Math.sign(-off) * Math.max(0, Math.abs(off) - wide * (a === 1 ? 0.55 : 1)) * 1.1, -1.4 * s, 1.4 * s) : clamp(-off * 0.28, -s, s);
        const uneasy = Math.sin(T * (0.9 + a * 0.3) + b.seed * (a + 1)) * (many ? 0.14 : 0.3) * s * (a === 1 ? 0.5 : 1);
        return (m ? vel / m : v) * (many ? 0.9 : 0.5) + swirl * s * (many ? 0.3 : 0.5) + pull + (m ? (mid / m) * (many ? 0.06 : 0.35) : 0) + away * s * 0.9 + uneasy;
      };
      let wx = will(0, hx, b.v[0], vx, mx, ox, sx), wy = will(1, hy, b.v[1], vy, my, oy, sy) * 0.8, wz = will(2, hz, b.v[2], vz, mz, oz, sz);
      // Small birds bound: down with shut wings, up with the next beats.
      if (sp.bound) wy += b.beating ? 1.7 : -2.1;
      const l = Math.hypot(wx, wy, wz) || 1;
      const k = clamp(l, s * 0.75, s * 1.35) / l;
      want[i * 3] = wx * k; want[i * 3 + 1] = wy * k; want[i * 3 + 2] = wz * k;
    }
    for (let i = 0; i < n; i++) this.towards(birds[i]!, want[i * 3]!, want[i * 3 + 1]!, want[i * 3 + 2]!, dt, many ? 3.4 : 2.4);
  }
  private room: { at: Float64Array; heads: Int32Array; next: Int32Array; want: Float64Array } | null = null;
  private turn = 0;
  private thought = false;

  private soar(dt: number): void {
    const { orbit: o, home, sp, age: T } = this;
    if (dt <= 0) return;
    // An eagle keeps to its circle, and its mate to the other side of it; gulls go each their own way round the same water.
    const loose = this.kind === 'gull';
    this.birds.forEach((b, i) => {
      const [u, w] = [b.hz * 97 + i * 2.4, b.size * 61 + i * 1.7];
      const dir = loose && i % 3 === 1 ? -o.dir : o.dir;
      const r = loose ? o.r * (0.75 + 0.5 * frac(u)) : o.r * (1 + 0.25 * i);
      const wide = r * (1 + 0.22 * Math.sin(T * 0.11 + (loose ? u : 0)));
      const a0 = i && !loose ? Math.PI * 0.8 + 0.5 * Math.sin(T * 0.17 + i) : loose ? u * 4 + 0.35 * Math.sin(T * 0.31 + w) : 0;
      const a = o.a + (dir * sp.speed * T) / o.r / (loose ? 0.75 + 0.5 * frac(u) : 1) + a0;
      const off: V3 = loose ? [Math.sin(T * 0.07 + u) * r * 0.7 + (frac(w) - 0.5) * o.r * 1.6, Math.sin(T * 0.23 + w) * o.r * 0.09 + (frac(w * 3) - 0.5) * o.r * 0.42, (frac(u * 5) - 0.5) * o.r * 1.4] : [0, i * 2, 0];
      const p: V3 = [home[0] + off[0] + Math.cos(a) * wide, home[1] + off[1] + (loose ? 0 : o.climb * T * 0.5) + Math.sin(a * 0.5 + i) * wide * 0.05, home[2] + off[2] + Math.sin(a) * wide * 0.6];
      const first = T <= dt * 1.5;
      b.v = first ? [-Math.sin(a) * dir * sp.speed, 0, Math.cos(a) * dir * sp.speed * 0.6] : [(p[0] - b.p[0]) / dt, (p[1] - b.p[1]) / dt, (p[2] - b.p[2]) / dt];
      b.p = p;
      // It leans in towards the circle's middle, by its speed and the circle's width; the air rocks it a little.
      const lean = Math.min(0.75, (sp.speed * sp.speed) / (wide * 9.8) + 0.28) + 0.07 * Math.sin(T * 0.9 + w) + 0.05 * Math.sin(T * 1.7 + u);
      const to = unit([-Math.cos(a) * lean, 1, -Math.sin(a) * lean]);
      b.up = unit(lerp3(b.up, to, first ? 1 : 1 - Math.exp(-dt * 2)));
    });
  }

  private dart(dt: number): void {
    const { home, orbit: o, sp, rand } = this;
    const [bat, moth] = [this.kind === 'bat', this.kind === 'moth'];
    for (const b of this.birds) {
      // After one insect and then another: a place near by, soon given up for the next.
      b.slot[2] -= dt;
      const [tx, ty, tz] = [home[0] + b.slot[0], home[1] + b.slot[1], home[2] + ((b.seed % 1) - 0.5) * (moth ? 1.5 : 6)];
      if (b.slot[2] <= 0 || Math.hypot(tx - b.p[0], ty - b.p[1]) < (moth ? 0.1 : 0.8)) {
        const a = rand() * TAU;
        b.slot = [Math.cos(a) * this.across * (0.35 + 0.65 * rand()) * 1.5, Math.sin(a) * o.r * (moth ? 0.7 : 0.5) * rand(), bat ? 0.9 + rand() * 1.5 : moth ? 0.35 + rand() * 0.9 : 0.9 + rand() * 1.7];
        b.seed = rand() * 1000;
      }
      const w = unit([tx - b.p[0], ty - b.p[1], (tz - b.p[2]) * 0.4]);
      const s = sp.speed * (0.8 + 0.45 * Math.sin(this.age * 1.7 + b.size * 40));
      // (They flutter: up with a beat, and to a side. By the clock, not by the picture.)
      const [T, u, j] = [this.age, b.size * 400 + b.hz * 90, bat ? 0.4 : moth ? 0.95 : 0.12];
      this.towards(b, w[0] * s + flutter(T, u) * j * s, w[1] * s + flutter(T * 1.13, u + 40) * j * s, w[2] * s + flutter(T * 0.8, u + 80) * j * s * 0.6, dt, bat ? 3.6 : moth ? 5.5 : 3);
    }
  }

  private single(dt: number): void {
    const d = this.heading();
    const T = this.age;
    this.birds.forEach((b, i) => {
      const to = this.place([i * 1.6 * this.sp.span, Math.sin(T * 0.8 + b.seed) * 0.5 + i * 0.6, -i * 3], d);
      this.towards(b, (to[0] - b.p[0]) * 0.9 + d[0] * this.sp.speed, (to[1] - b.p[1]) * 0.9 + d[1] * this.sp.speed, (to[2] - b.p[2]) * 0.9 + d[2] * this.sp.speed, dt, 2);
    });
  }

  /** Goes over to a new speed, leaning into the turn. */
  private towards({ p, v, up }: Bird, wx: number, wy: number, wz: number, dt: number, quick: number): void {
    const k = 1 - Math.exp(-dt * quick);
    const [ax, az] = [(wx - v[0]) * quick * 0.5, (wz - v[2]) * quick * 0.5];
    const [a, b, c, was] = [v[0], v[1], v[2], Math.hypot(v[0], v[1], v[2]) || 1];
    v[0] += (wx - v[0]) * k;
    v[1] += (wy - v[1]) * k;
    v[2] += (wz - v[2]) * k;
    // Nothing turns on the spot: it flies on through the turn, and only so sharply.
    const now = Math.hypot(v[0], v[1], v[2]) || 1e-6;
    const most = quick * 2.2 * dt;
    let cos = (a * v[0] + b * v[1] + c * v[2]) / (was * now);
    const pace = Math.max(now, this.sp.speed * 0.6);
    if (cos < Math.cos(most)) {
      let [sx, sy, sz] = [v[0] / now - (cos * a) / was, v[1] / now - (cos * b) / was, v[2] / now - (cos * c) / was];
      let side = Math.hypot(sx, sy, sz);
      if (side < 1e-3) [sx, sy, sz, side] = [-c, 0, a, Math.hypot(a, c) || 1];
      cos = Math.cos(most);
      const sin = Math.sin(most) / side;
      v[0] = pace * ((a / was) * cos + sx * sin);
      v[1] = pace * ((b / was) * cos + sy * sin);
      v[2] = pace * ((c / was) * cos + sz * sin);
    } else if (pace > now) {
      v[0] *= pace / now;
      v[1] *= pace / now;
      v[2] *= pace / now;
    }
    p[0] += (v[0] + this.wind[0]) * dt;
    p[1] += (v[1] + this.wind[1]) * dt;
    p[2] += (v[2] + this.wind[2]) * dt;
    const l = Math.hypot(ax, 9.8, az);
    const e = Math.min(1, dt * 4);
    up[0] += (ax / l - up[0]) * e;
    up[1] += (9.8 / l - up[1]) * e;
    up[2] += (az / l - up[2]) * e;
    const n = Math.hypot(up[0], up[1], up[2]) || 1;
    up[0] /= n;
    up[1] /= n;
    up[2] /= n;
  }

  private beat(b: Bird, dt: number, sp: Species): void {
    b.turn -= dt;
    if (b.turn <= 0) {
      b.beating = !b.beating;
      b.turn = (b.beating ? sp.beat : sp.glide) * (0.6 + 0.8 * this.rand());
    }
    // It climbs with more beats, and sinks on still wings.
    const climbs = b.v[1] / sp.speed;
    const on = b.beating || climbs > 0.35;
    b.amp += ((on ? 1 : 0) - b.amp) * Math.min(1, dt * (sp.bound ? 14 : 5));
    const shut = sp.bound && !on ? 1 : clamp(-climbs * 1.4 - 0.25, 0, 0.6);
    b.shut += (shut - b.shut) * Math.min(1, dt * 9);
    b.ph += TAU * b.hz * (0.92 + 0.35 * clamp(climbs, 0, 1)) * dt * lerp(0.25, 1, b.amp);
    if (b.ph > 1e4) b.ph -= TAU * 1500;
  }
}
/** Cells of the grid (a power of two). */
const CELLS = 1024;
/** Uneasy, about -1 to 1. */
const flutter = (t: number, u: number): number => (Math.sin(t * 5.3 + u) + Math.sin(t * 8.9 + u * 1.7) * 0.8 + Math.sin(t * 3.1 + u * 2.3)) / 2;
const frac = (v: number): number => v - Math.floor(v);
const dist = (a: Readonly<V3>, b: Readonly<V3>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const unit = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
export const cross = (a: Readonly<V3>, b: Readonly<V3>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a: Readonly<V3>, b: Readonly<V3>, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
