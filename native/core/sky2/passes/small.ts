// Small things that happen by themselves: a snail on the iron after rain, a
// ladybird, a butterfly that rests, a dragonfly by water, a mouse indoors, a
// bat asleep in a cave, eyes in the dark, smoke rings, a feather, fires on a
// far hill, a light that goes round the irons. What comes when is life/plan.ts's;
// none stands before what is written or before the map (life/clear.ts), all
// of them mind the text that comes, and all have the light of where they are.

import { type Draw, FAST, type Name, type Pass, SLOW } from '../pass';
import { type Later, type Quads, type Value, full } from '../gl';
import { type Rgb, type SkyState, mix3 } from '../state';
import { clamp, ease, lerp, sst } from '../../../../src/weather/worker/env';
import { type Seat, type Wall, clear, seated, seats, wall } from '../life/clear';
import { birdQuads, putBird } from '../life/birdgl';
import { type Bird, SPECIES, at, eyeOf } from '../life/flocks';
import { type Life, openSky } from '../life/life';
import type { LifeWord } from '../life/plan';
import { type Drawing, drawings } from '../life/smallgl';

const R = (a: number, b: number): number => a + (b - a) * Math.random();
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;
/** A soft wandering between -1 and 1. */
const sway = (t: number, own: number): number => 0.6 * Math.sin(t + own) + 0.4 * Math.sin(t * 2.17 + own * 3.1);

/** The light on something small: from everywhere, and the one that is strongest there. */
export function lightAt(s: SkyState, x: number, y: number): { amb: Rgb; key: Rgb; to: [number, number] } {
  const { light: l } = s;
  const dir = (dx: number, dy: number): [number, number] => {
    const n = Math.hypot(dx, dy) || 1;
    return [dx / n, dy / n];
  };
  let [k, to, color]: [number, [number, number], Readonly<Rgb>] = [l.k * 0.85, dir(l.x - x, l.y - y), l.color];
  const amb: Rgb = [s.ambient[0] * 0.95 + 0.055, s.ambient[1] * 0.95 + 0.055, s.ambient[2] * 0.95 + 0.065];
  for (const p of s.sparks) {
    const d = Math.hypot(p.x - x, p.y - y) / p.r;
    const own = p.k * (p.calm ? 1.7 : 1) * Math.exp(-d * d * 0.35) * (p.calm ? 1 : 0.8);
    for (let i = 0; i < 3; i++) amb[i]! += own * 0.16 * p.color[i]!;
    if (own > k) [k, to, color] = [own, dir(p.x - x, p.y - y), p.color];
  }
  // (Under a roof the flame's light is in all of the room, and mostly from the right: passes/house.ts, cave.ts.)
  const room = Math.max(s.place.building, s.place.cave * 0.75) * (0.25 + 0.75 * s.look.flame);
  if (room > 0.02) {
    for (let i = 0; i < 3; i++) amb[i]! += 0.26 * room * [1, 0.72, 0.46][i]!;
    if (k < 0.62 * room) [k, to, color] = [0.62 * room, dir(0.8, -0.6), [1, 0.70, 0.40]];
  }
  if (s.flash.k > 0.01) for (let i = 0; i < 3; i++) amb[i]! += s.flash.k * 0.7;
  return { amb, key: [color[0] * k, color[1] * k, color[2] * k], to };
}

interface Look { size: number; seen: number; along: readonly [number, number]; out: readonly [number, number]; a: readonly number[]; b?: readonly number[]; cut?: readonly number[]; more?: Record<string, Value>; box: readonly [number, number, number, number] }
interface Thing {
  readonly what: LifeWord;
  /** Pictures a second it needs now. */
  fps: number;
  /** False: it is gone. */
  step(s: SkyState, dt: number): boolean;
  /** Lines of text have come. */
  text?(n: number): void;
  back?(d: Draw, pen: Pen): void;
  front?(d: Draw, pen: Pen): void;
}
export class Pen {
  readonly made = drawings();
  constructor(readonly bird: Later) {}
  air: Quads | null = null;
  put(d: Draw, what: Drawing, x: number, y: number, o: Look): void {
    const p = this.made[what].get();
    if (!p || o.seen < 0.004) return;
    const l = lightAt(d.s, x, y);
    d.blend('over');
    p.use(d, { uAt: [x, y, o.size, o.seen], uAxes: [...o.along, ...o.out], uA: o.a, uB: o.b ?? [0, 0, 0, 0], uCut: o.cut ?? [0, 0, 0, 0], uAmb: l.amb, uKey: l.key, uTo: l.to, ...o.more });
    full(d.to, o.box);
  }
}
const round = (x: number, y: number, r: number): readonly [number, number, number, number] => [x - r, y - r, r * 2, r * 2];

/** Up (or down) the dock's iron: it pulls, waits, feels about, and goes into its shell when much is said. */
class Snail implements Thing {
  readonly what = 'snail';
  fps = 12;
  private t = 0;
  private y: number;
  private from: number;
  private v = 0;
  private wave = 0;
  private horns = 0;
  private hides = 0.9;
  private hideTo = 0.9;
  private wait = 2.5;
  private look = 0;
  private gone = 0;
  private readonly dir: 1 | -1;
  private readonly own = R(0, 9);
  private readonly life = R(70, 110);
  constructor(private readonly w: Wall) {
    this.dir = Math.random() < 0.75 ? -1 : 1;
    const long = w.y1 - w.y0;
    this.y = this.from = this.dir < 0 ? w.y1 - 26 - long * R(0, 0.25) : w.y0 + 26 + long * R(0, 0.25);
  }
  text(n: number): void {
    if (n > 5) [this.hideTo, this.wait] = [1, R(2.5, 5)];
    else this.horns *= 0.55;
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    this.wait -= dt;
    this.look -= dt;
    if (this.look < 0) {
      this.look = 0.7;
      if (!clear(s, this.w.x - 24, this.y - 20, this.w.x - 1, this.y + 20)) this.gone ||= this.t;
    }
    const edge = this.dir < 0 ? this.y - this.w.y0 : this.w.y1 - this.y;
    if (this.t > this.life || edge < 16) this.gone ||= this.t;
    if (this.wait < 0) {
      this.hideTo = 0;
      // (Now and then it stops, and thinks.)
      if (Math.random() < dt * 0.10) this.wait = R(1.5, 4);
    }
    const goes = this.wait < 0 && this.hides < 0.15;
    // It goes in pulls: the wave under its foot is what carries it.
    this.v = ease(this.v, goes ? 3.4 + 1.6 * Math.sin(this.wave * Math.PI * 2) : 0, dt, 0.5);
    this.y += this.dir * this.v * dt;
    this.wave += dt * (0.12 + this.v * 0.11);
    this.hides = ease(this.hides, this.hideTo, dt, this.hideTo > this.hides ? 0.12 : 1.6);
    this.horns = ease(this.horns, this.hides < 0.3 ? 1 : 0, dt, this.hides < 0.3 ? 1.1 : 0.1);
    this.fps = this.hides > 0.02 && this.hides < 0.95 ? 24 : 12;
    return !this.gone || this.t - this.gone < 5;
  }
  front(d: Draw, pen: Pen): void {
    const seen = sst(0, 3, this.t) * (this.gone ? 1 - sst(0, 4.5, this.t - this.gone) : 1);
    const { x } = this.w;
    const l = { size: 15, seen, along: [0, this.dir] as const, out: [-1, 0] as const };
    if (Math.abs(this.y - this.from) > 3) pen.put(d, 'trail', x, this.y, { ...l, a: [0, 0, 0, this.own], more: { uWay: [x + this.w.b * 0.4, this.from, x + this.w.b * 0.4, this.y - this.dir * 8] }, box: [x - 2, Math.min(this.y, this.from), 8, Math.abs(this.y - this.from)] });
    pen.put(d, 'snail', x + 0.6, this.y, { ...l, a: [this.horns, this.wave, this.hides, this.own], box: [x - 16, this.y - 20, 18, 40] });
  }
}

/** Walks along an edge as its kind does: off, stop, a turn, on again; at the end it opens its cases and is gone. */
class Beetle implements Thing {
  readonly what = 'beetle';
  fps = FAST;
  private t = 0;
  private x: number;
  private y: number;
  private a: number;
  private go: number;
  private v = 0;
  private ph = 0;
  private open = 0;
  private wait = 0.4;
  private off = 0;
  private vx = 0;
  private vy = 0;
  private look = 0;
  private readonly own = R(0, 9);
  private readonly life = R(26, 46);
  constructor(private readonly at: Seat) {
    this.go = Math.random() < 0.5 ? -1 : 1;
    this.a = this.go > 0 ? 0 : Math.PI;
    this.x = lerp(at.x0, at.x1, this.go > 0 ? R(0, 0.3) : R(0.7, 1));
    this.y = at.y - 60;
    this.open = 1;
  }
  text(n: number): void {
    if (n > 6) this.leave();
    else this.wait = Math.max(this.wait, R(0.3, 1));
  }
  private leave(): void {
    this.off ||= this.t + 0.01;
  }
  private line(): number {
    return this.at.y + (this.at.ledge.b > 2 ? this.at.ledge.b * 0.5 : -2.2);
  }
  step(s: SkyState, dt: number): boolean {
    const y0 = this.line();
    this.t += dt;
    this.fps = FAST;
    if (this.t < 1.1) {
      // It comes down in a bow, and shuts its cases when it stands.
      const u = this.t / 1.1;
      this.y = y0 - 62 * (1 - u) ** 1.6 - 3 * Math.sin(u * 14) * (1 - u);
      return true;
    }
    if (!this.off) {
      this.y = y0;
      this.open = ease(this.open, 0, dt, 0.22);
      this.look -= dt;
      if (this.look < 0) {
        this.look = 0.6;
        if (!seated(s, this.at, this.x, 8, 9)) this.leave();
      }
      this.wait -= dt;
      const to = this.wait > 0 ? 0 : 15;
      if (this.wait < 0 && Math.random() < dt * 0.35) this.wait = R(0.5, 2.6);
      if ((this.go > 0 ? this.at.x1 - this.x : this.x - this.at.x0) < 4 || (this.wait > 0 && Math.random() < dt * 0.12)) this.go = (this.x > (this.at.x0 + this.at.x1) / 2 ? -1 : 1);
      const want = this.go > 0 ? 0 : Math.PI;
      const turn = want - this.a;
      this.a += clamp(turn, -dt * 3.4, dt * 3.4);
      this.v = ease(this.v, to * (Math.abs(turn) > 0.4 ? 0.25 : 1), dt, 0.10);
      this.x = clamp(this.x + Math.cos(this.a) * this.v * dt, this.at.x0 - 2, this.at.x1 + 2);
      this.ph += (this.v + Math.min(5, Math.abs(turn) * 4)) * dt * 0.30;
      if (this.wait > 0.3 && this.v < 0.3 && this.open < 0.02) this.fps = 12;
      if (this.t > this.life || s.mix.rain > 0.5 || s.out < 0.4) this.leave();
      return true;
    }
    const u = this.t - this.off;
    this.open = ease(this.open, 1, dt, 0.12);
    if (u < 0.55) return true;
    this.vx = ease(this.vx, this.go * 95 + s.wind.v, dt, 0.35);
    this.vy = ease(this.vy, -74 + 46 * Math.sin(u * 7), dt, 0.25);
    this.a = ease(this.a, Math.atan2(this.vy, this.vx) + (this.go < 0 && this.vy > 0 ? 0 : this.go < 0 ? Math.PI * 2 : 0), dt, 0.3);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    return u < 3 && this.x < s.geom.W + 20 && this.y > -20;
  }
  front(d: Draw, pen: Pen): void {
    const seen = sst(0, 0.5, this.t) * (this.off ? 1 - sst(1.3, 2.4, this.t - this.off) : 1);
    pen.put(d, 'beetle', this.x, this.y, { size: 5.4, seen, along: [Math.cos(this.a), Math.sin(this.a)], out: [Math.sin(this.a), -Math.cos(this.a)], a: [this.ph, Math.min(1, this.v / 6), this.open, this.own], box: round(this.x, this.y, 12) });
  }
}

/** A butterfly, or a dragonfly by water: comes on its own crooked way, rests on an edge, opens and shuts, and is off when something moves. */
class Winged implements Thing {
  fps = FAST;
  private t = 0;
  private is: 'comes' | 'sits' | 'goes' = 'comes';
  private since = 0;
  private x: number;
  private y: number;
  private vx = 0;
  private vy = 0;
  private ph = R(0, 6);
  private th = 1;
  private beat = 1;
  private to = 1.35;
  private next = 1;
  private look = 0;
  private face: 1 | -1;
  private lean = 0.3;
  private dart = { x: 0, y: 0, t: 0 };
  private visits: number;
  private readonly spot: { x: number; y: number };
  private readonly own = R(0, 9);
  private readonly color: Rgb;
  private readonly size: number;
  private readonly stay = R(14, 30);
  constructor(readonly what: 'butterfly' | 'dragonfly', private readonly at: Seat, s: SkyState) {
    const fly = what === 'dragonfly';
    this.face = Math.random() < 0.5 ? -1 : 1;
    this.size = fly ? 19 : R(13.5, 16);
    this.color = fly ? pick<Rgb>([[0.16, 0.42, 0.78], [0.20, 0.55, 0.36]]) : pick<Rgb>([[0.86, 0.36, 0.09], [0.86, 0.36, 0.09], [0.88, 0.78, 0.28], [0.80, 0.84, 0.86]]);
    this.spot = { x: lerp(at.x0, at.x1, Math.random()), y: at.y - 0.5 };
    this.x = s.geom.W + 20;
    this.y = clamp(this.spot.y - R(20, 160), 30, s.geom.H * 0.8);
    this.vx = -60;
    this.visits = fly ? 2 : 1;
  }
  private get fly(): boolean {
    return this.what === 'dragonfly';
  }
  text(n: number): void {
    if (this.is === 'sits' && (n > 2 || Math.random() < 0.25)) this.go();
  }
  private go(): void {
    if (this.is === 'goes') return;
    [this.is, this.since] = ['goes', this.t];
    this.vy = -50;
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    this.look -= dt;
    const u = this.t - this.since;
    if (this.look < 0) {
      this.look = 0.5;
      if (this.is !== 'goes' && (!seated(s, this.at, this.spot.x, 14, 20) || s.mix.rain > 0.4 || s.wind.gust > 0.75 || s.out < 0.4)) this.go();
    }
    if (this.is === 'sits') {
      this.fps = 12;
      this.beat = ease(this.beat, 0, dt, 0.12);
      this.next -= dt;
      if (this.next < 0) {
        // Shut, open to the sun, a quick close, and long still.
        const k = Math.random();
        if (this.fly) [this.to, this.next] = [k < 0.3 ? -0.18 : 0.06, R(1, 4)];
        else if (k < 0.55) [this.to, this.next] = [this.to > 0.8 ? R(0.1, 0.35) : 1.42, R(1.2, 3.4)];
        else [this.to, this.next] = [this.to > 0.8 ? 0.9 : 0.55, R(0.35, 0.8)];
      }
      if (Math.abs(this.to - this.th) > 0.02) this.fps = 24;
      this.th = ease(this.th, this.to, dt, this.fly ? 0.12 : 0.28);
      this.lean = ease(this.lean, this.fly ? 0.12 : 0.26, dt, 0.2);
      if (u > this.stay) {
        // (A dragonfly is off after something, and back in the same place.)
        if (--this.visits > 0) [this.is, this.since, this.x, this.dart.t] = ['comes', this.t, this.x + 0.1, 0], this.hunt = 5;
        else this.go();
      }
      return true;
    }
    this.fps = FAST;
    this.beat = ease(this.beat, 1, dt, 0.08);
    let [tx, ty] = [this.spot.x, this.spot.y];
    if (this.is === 'goes') [tx, ty] = [s.geom.W + 260, this.at.y - 320];
    const far = Math.hypot(tx - this.x, ty - this.y);
    if (this.fly) {
      // It stands in the air, and is all at once somewhere else.
      this.dart.t -= dt;
      if (this.dart.t < 0) {
        const near = this.is === 'comes' && u > this.hunt && (far < 130 || u > 7);
        this.dart = near ? { x: tx, y: ty, t: 2 } : { x: this.x + clamp(tx - this.x, -190, 190) + R(-46, 46), y: this.y + clamp(ty - 60 - this.y, -90, 90) + R(-30, 30), t: R(0.5, 1.3) };
        // (Never over the lines.)
        this.dart.x = Math.max(this.dart.x, s.reach.at(this.dart.y) + 60, s.geom.W * 0.47);
      }
      const k = this.is === 'comes' && this.dart.x === tx ? 3.2 : 6.5;
      this.vx = ease(this.vx, (this.dart.x - this.x) * k, dt, 0.07);
      this.vy = ease(this.vy, (this.dart.y - this.y) * k + 5 * Math.sin(this.t * 8), dt, 0.07);
      this.th = 0.10;
    } else {
      // Each beat throws it up and to some side it had not thought of.
      const was = Math.sin(this.ph);
      this.ph += dt * Math.PI * 2 * 5.6;
      const near = sst(24, 150, far);
      if (was <= 0 && Math.sin(this.ph) > 0) {
        this.vy -= R(40, 95) * (0.35 + 0.65 * near);
        this.vx += R(-55, 55) * near;
      }
      const pace = this.is === 'goes' ? 85 : 66;
      this.vx = ease(this.vx, ((tx - this.x) / Math.max(far, 1)) * pace * (0.25 + 0.75 * near) + s.wind.v * 0.4 * near, dt, 0.55);
      // (What a beat lifts, it sinks again before the next.)
      this.vy += 378 * (0.35 + 0.65 * near) * dt;
      this.vy = ease(this.vy, ((ty - this.y) / Math.max(far, 1)) * pace * (0.4 + 0.6 * near), dt, 0.5);
      this.th = 0.62 + 0.86 * Math.sin(this.ph);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.is === 'comes') this.y = Math.min(this.y, this.at.y - 0.5 - 3 * sst(10, 40, far));
    if (Math.abs(this.vx) > 12 && far > 20) this.face = this.vx > 0 ? 1 : -1;
    this.lean = ease(this.lean, clamp(0.45 - this.vy * 0.006, -0.2, 1.0) * (this.fly ? 0.4 : 1), dt, 0.15);
    if (this.is === 'comes' && far < 3.2 && u > Math.max(0.8, this.hunt)) {
      [this.is, this.since, this.x, this.y, this.vx, this.vy] = ['sits', this.t, this.spot.x, this.spot.y, 0, 0];
      [this.to, this.next] = [this.fly ? 0.06 : 1.42, 1.2];
    }
    return this.is !== 'goes' || (this.x < s.geom.W + 40 && this.y > -40 && u < 12);
  }
  /** So long it is out before it rests again, s. */
  private hunt = 0;
  front(d: Draw, pen: Pen): void {
    const { s } = d;
    // (What is written or painted in a pane it passes behind.)
    const over = this.is === 'sits' || Math.abs(this.y - this.at.y) < 34 || clear(s, this.x - 10, this.y - 10, this.x + 10, this.y + 10) ? 1 : 0;
    this.ink = ease(this.ink, over, 1 / 30, 0.15);
    const breath = this.is === 'sits' ? 0.03 * Math.sin(this.t * 2.2) : 0;
    const spread = this.beat * (this.fly ? 1.1 : 0.55 * Math.abs(Math.cos(this.ph)));
    const z = this.size;
    pen.put(d, 'insect', this.x, this.y - z * (this.fly ? 0.17 : 0.05), {
      size: z, seen: this.ink * sst(0, 0.4, this.t) * s.out, along: [this.face, 0], out: [0, -1], a: [this.th + breath, spread, this.fly ? 1 : 0, this.own], b: [this.lean, this.is === 'sits' ? 0 : 0.22, 0, 0], more: { uCol: this.color }, box: round(this.x, this.y - z * 0.3, z * 1.5),
    });
  }
  private ink = 1;
}

/** Looks up from behind an edge, runs, sits up and washes, listens, and is down again at the first noise. */
class Mouse implements Thing {
  readonly what = 'mouse';
  fps = FAST;
  private t = 0;
  private is: 'peeps' | 'up' | 'sits' | 'runs' | 'down' = 'peeps';
  private left = R(2.2, 4.5);
  private x: number;
  private rise = 0;
  private face: 1 | -1;
  private sit = 0;
  private head = 0;
  private headTo = 0;
  private run = 0;
  private ph = 0;
  private tail = 0;
  private ear = 0;
  private blink = 0;
  private wash = 0;
  private next = 0.8;
  private to = 0;
  private look = 0;
  private trips = 2 + Math.floor(R(0, 3));
  private hush = 0;
  constructor(private readonly at: Seat) {
    this.x = lerp(at.x0, at.x1, R(0.1, 0.9));
    this.face = this.x < (at.x0 + at.x1) / 2 ? 1 : -1;
  }
  text(n: number): void {
    this.ear = 1;
    this.hush += n;
    if (this.hush > 5) this.hide();
    else [this.wash, this.next] = [0, 1];
  }
  private hide(): void {
    if (this.is !== 'down') [this.is, this.left] = ['down', 1.2];
  }
  step(s: SkyState, dt: number): boolean {
    const r = Math.random;
    this.t += dt;
    this.left -= dt;
    this.next -= dt;
    this.look -= dt;
    this.hush *= Math.exp(-dt / 2);
    if (this.look < 0) {
      this.look = 0.5;
      if (!seated(s, this.at, this.x, 16, 18) || s.placeTo !== 'building' && this.t > 40) this.hide();
    }
    const up = this.is === 'peeps' ? 0.62 : this.is === 'down' ? 0 : 1;
    this.rise = ease(this.rise, up, dt, this.is === 'down' ? 0.07 : 0.16);
    if (this.next < 0) {
      // A look about in jerks, and still between.
      [this.headTo, this.next] = [R(-0.35, 0.45), R(0.35, 1.8)];
      if (r() < 0.4) this.ear = 1;
      if (r() < 0.3) this.blink = 1;
      if (this.is === 'peeps' && r() < 0.35) this.face = -this.face as 1 | -1;
    }
    if (this.is === 'peeps' && this.left < 0) [this.is, this.left] = ['up', R(0.5, 1.4)];
    else if (this.is === 'up' && this.left < 0) {
      if (this.trips-- <= 0) this.hide();
      else if (r() < 0.45) [this.is, this.left, this.wash] = ['sits', R(2.5, 5.5), r() < 0.75 ? 1 : 0];
      else {
        const far = lerp(this.at.x0, this.at.x1, r());
        if (Math.abs(far - this.x) > 18) [this.is, this.to, this.face] = ['runs', far, far > this.x ? 1 : -1];
        else this.left = R(0.4, 1);
      }
    } else if (this.is === 'sits' && this.left < 0) [this.is, this.left, this.wash] = ['up', R(0.4, 1.2), 0];
    else if (this.is === 'runs') {
      this.x += this.face * 125 * this.run * dt;
      if ((this.to - this.x) * this.face < 5) [this.is, this.left] = ['up', R(0.5, 1.8)];
    }
    this.run = ease(this.run, this.is === 'runs' ? 1 : 0, dt, 0.07);
    this.ph += dt * 5.2 * this.run;
    this.tail += dt * (0.8 + 7 * this.run);
    this.sit = ease(this.sit, this.is === 'sits' ? 1 : 0, dt, 0.14);
    this.head = ease(this.head, this.is === 'runs' ? 0 : this.headTo, dt, 0.05);
    this.ear = ease(this.ear, 0, dt, 0.16);
    this.blink = ease(this.blink, 0, dt, 0.07);
    this.fps = this.is === 'peeps' && Math.abs(this.head - this.headTo) < 0.02 && this.rise > 0.6 ? 15 : FAST;
    return this.is !== 'down' || this.left > 0;
  }
  front(d: Draw, pen: Pen): void {
    const z = 17;
    const y = this.at.y + 0.6 + (1 - this.rise) * z * 0.95;
    // (The whiskers go all the time.)
    pen.put(d, 'mouse', this.x, y, {
      size: z, seen: 1, along: [this.face, 0], out: [0, -1], a: [this.sit, this.head + 0.02 * Math.sin(this.t * 17), this.ph, this.run], b: [this.ear, this.blink, this.wash * this.sit, this.tail], cut: this.rise < 0.995 ? [0, this.at.y, 0, 1] : [0, 0, 0, 0], box: [this.x - z * 1.75, y - z * 1.25, z * 3.5, z * 1.35],
    });
  }
}

/** Asleep under the roof, wrapped in its wings; it stirs, looks when something is said, and goes when it is too much. */
class Roost implements Thing {
  readonly what = 'roost';
  fps = 10;
  private t = 0;
  private x: number;
  private drop = 1;
  private open = 0;
  private openTo = 0;
  private eyes = 0;
  private eyesTo = 0;
  private ears = 0;
  private turn = 0;
  private next = R(3, 6);
  private off = 0;
  private stir = 0;
  private readonly life = R(60, 100);
  private readonly own = R(0, 9);
  private readonly bird: Bird = { p: [0, 0, 0], v: [0, 0, 0], up: [0, 1, 0], ph: 0, amp: 1, shut: 0, hz: 7, size: 1, beating: true, turn: 0, seed: 1, slot: [0, 0, 0] };
  constructor(x: number) {
    this.x = x;
  }
  text(n: number): void {
    this.stir += n;
    [this.eyesTo, this.next] = [1, R(1.5, 3.5)];
    this.ears = 1;
    if (this.stir > 14) this.off ||= this.t;
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    this.stir *= Math.exp(-dt / 5);
    this.next -= dt;
    if (this.next < 0) {
      const k = Math.random();
      this.next = R(2.5, 7);
      this.eyesTo = k < 0.25 ? 1 : 0;
      if (k > 0.55) this.ears = 1;
      // (Now and then it stretches a wing.)
      if (k > 0.8) [this.openTo, this.next] = [R(0.4, 0.8), 1.3];
      else this.openTo = 0;
    }
    if (this.t > this.life || s.placeTo !== 'cave' && this.t > 45) this.off ||= this.t;
    this.drop = ease(this.drop, 0, dt, 0.8);
    this.open = ease(this.open, this.off ? 1 : this.openTo, dt, this.off ? 0.12 : 0.35);
    this.eyes = ease(this.eyes, this.off ? 1 : this.eyesTo, dt, 0.10);
    this.ears = ease(this.ears, 0, dt, 0.25);
    this.turn = 0.035 * sway(this.t * 0.6, this.own);
    this.fps = this.off || this.t < 4 ? FAST : Math.abs(this.open - this.openTo) > 0.02 || this.ears > 0.05 ? 24 : 10;
    if (!this.off) return true;
    const u = this.t - this.off - 0.35;
    if (u < 0) return true;
    // It lets go, falls, and the air takes it.
    const eye = eyeOf(s.geom.W, s.geom.H);
    const z = (SPECIES.bat.span * eye.f) / 62;
    const px = this.x + 210 * Math.max(0, u - 0.12) ** 1.4 + 9 * Math.sin(u * 9), py = 26 + 260 * u * Math.exp(-u * 2.6) - 70 * u * u + 6 * Math.sin(u * 12);
    const p = at(eye, px, py, z);
    const b = this.bird;
    if (b.p[2]) b.v = [(p[0] - b.p[0]) / Math.max(dt, 1e-3), (p[1] - b.p[1]) / Math.max(dt, 1e-3) + 0.4, -1.2];
    b.p = p;
    b.ph += dt * Math.PI * 2 * 8;
    b.up = [0, 1, -0.5];
    return u < 1.9;
  }
  front(d: Draw, pen: Pen): void {
    const z = 34;
    const u = this.off ? this.t - this.off - 0.35 : -1;
    if (u < 0) {
      const y = -this.drop * z * 1.3;
      pen.put(d, 'roost', this.x, y, { size: z, seen: 1, along: [Math.cos(this.turn), Math.sin(this.turn)], out: [Math.sin(this.turn), -Math.cos(this.turn)], a: [this.open, this.eyes, this.ears, this.own], b: [Math.sin(this.t * 1.5), 0, 0, 0], box: [this.x - z * 0.55, 0, z * 1.1, z * 1.35] });
      return;
    }
    const air = pen.bird.get();
    if (!air || !this.bird.v[0]) return;
    const { s } = d;
    const eye = eyeOf(s.geom.W, s.geom.H);
    const q = (pen.air ??= birdQuads(1));
    const l = lightAt(s, this.x, 60);
    q.clear();
    putBird(q, this.bird, { ...SPECIES.bat, color: [0.30 * (l.amb[0] + l.key[0]) / 0.5, 0.21 * (l.amb[1] + l.key[1]) / 0.5, 0.16 * (l.amb[2] + l.key[2]) / 0.5] }, 1 - sst(1.2, 1.9, u));
    d.blend('over');
    air.use(d, { uEye: [eye.cx, eye.hy, eye.f, 0], uHide: [900, 999], uAir: [0, 0.5], uEdge: [0, 0, 0, 0] }, [d.noise]);
    q.draw();
  }
}

/** Something stands far off in the dark and looks this way. */
class Eyes implements Thing {
  readonly what = 'eyes';
  fps = 12;
  private t = 0;
  private open = 0;
  private lids = 1;
  private turn = 0;
  private turnTo = 0;
  private next = 2;
  private shy = false;
  private x: number;
  private readonly y: number;
  private vx = 0;
  private goes = 0;
  private readonly cat = Math.random() < 0.5;
  private readonly color: Rgb;
  private readonly life = R(22, 38);
  constructor(s: SkyState) {
    const [from, to] = openSky(s);
    this.x = lerp(from, to, R(0.25, 0.8));
    this.y = s.geom.H * R(0.6, 0.8);
    this.color = this.cat ? [0.62, 0.95, 0.48] : [1, 0.72, 0.36];
  }
  text(n: number): void {
    if (n > 3) this.shy = true;
    else [this.turnTo, this.next] = [0, R(1.5, 3)];
  }
  step(_s: SkyState, dt: number): boolean {
    this.t += dt;
    this.next -= dt;
    if (this.next < 0) {
      const k = Math.random();
      this.next = R(1.2, 4.5);
      if (k < 0.55) this.lids = 0;
      else if (k < 0.85) this.turnTo = Math.random() < 0.5 ? 0 : R(-0.8, 0.8);
      else [this.goes, this.turnTo] = [R(0.6, 1.4), Math.random() < 0.5 ? -0.75 : 0.75];
    }
    this.goes -= dt;
    this.vx = ease(this.vx, this.goes > 0 ? Math.sign(this.turnTo) * 17 : 0, dt, 0.25);
    this.x += this.vx * dt;
    const end = this.shy || this.t > this.life;
    if (end && this.t < 900) [this.t, this.turnTo] = [900, 0.95];
    // It blinks; it comes with its eyes shut and goes with a look aside.
    this.lids = ease(this.lids, 1, dt, this.lids < 0.3 ? 0.10 : 0.07);
    this.turn = ease(this.turn, this.turnTo, dt, 0.18);
    this.open = this.t >= 900 ? 1 - sst(900.5, 900.75, this.t) : sst(0.4, 0.9, this.t);
    this.fps = this.lids < 0.97 || Math.abs(this.turn - this.turnTo) > 0.02 || Math.abs(this.vx) > 0.5 || this.t > 900 || this.t < 1 ? FAST : 8;
    return this.t < 901;
  }
  back(d: Draw, pen: Pen): void {
    const { s } = d;
    const near = (1 - s.reach.k(this.x, this.y)) * s.out;
    pen.put(d, 'eyes', this.x, this.y + (this.vx ? Math.sin(this.t * 9) * Math.min(0.8, Math.abs(this.vx) * 0.06) : 0), { size: 2.7, seen: near * 0.92, along: [1, 0], out: [0, -1], a: [this.turn, this.open * this.lids, this.cat ? 1 : 0, 0], more: { uCol: this.color }, box: round(this.x, this.y, 46) });
  }
}

/** A pipe-smoker's: one after the other, and once a small one that goes through a great one. */
class Rings implements Thing {
  readonly what = 'rings';
  fps = SLOW;
  private t = 0;
  private readonly list: { at: number; x: number; y: number; v: number; r: number; grow: number; life: number; own: number; tilt: number; thick: number }[] = [];
  constructor(s: SkyState) {
    const [from, to] = openSky(s);
    const { H } = s.geom;
    const [x, y] = [lerp(from, to, R(0.35, 0.65)), H * R(0.66, 0.74)];
    let when = 0;
    const n = 3 + Math.floor(R(0, 2.6));
    for (let i = 0; i < n; i++) {
      this.list.push({ at: when, x: x + R(-14, 14), y, v: R(24, 29), r: R(11, 14), grow: R(3.2, 4), life: R(11, 14), own: R(0, 9), tilt: R(0.24, 0.32), thick: R(3.6, 4.4) });
      when += R(3, 5);
    }
    // The trick: slow and wide, then quick and small, and they meet.
    const meet = when;
    this.list.push({ at: meet, x, y, v: 19, r: 17, grow: 3.4, life: 14, own: R(0, 9), tilt: 0.30, thick: 4.6 });
    this.list.push({ at: meet + 3.1, x, y: y + 4, v: 47, r: 6.5, grow: 1.3, life: 9, own: R(0, 9), tilt: 0.30, thick: 2.7 });
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    if (s.placeTo !== 'building' && this.t > 60) return false;
    return this.list.some((r) => this.t < r.at + r.life);
  }
  back(d: Draw, pen: Pen): void {
    const { s } = d;
    for (const r of this.list) {
      const a = this.t - r.at;
      if (a <= 0 || a >= r.life) continue;
      const u = a / r.life;
      // It is blown, and then only rises; the room's air takes it to one side.
      const y = r.y - r.v * (a - 0.35 * a * u) - 7 * (1 - Math.exp(-a * 3));
      const x = r.x + 9 * sway(this.t * 0.35, 1) * u + 16 * u * u;
      const wide = r.r * sst(-0.35, 0.7, a) + r.grow * a;
      const seen = 0.46 * sst(0, 0.5, a) * (1 - sst(0.45, 1, u)) ** 1.2 * (1 - 0.8 * s.reach.k(x, y));
      const tilt = r.tilt * (1 + 0.16 * Math.sin(a * 0.9 + r.own));
      pen.put(d, 'ring', x, y, { size: 1, seen, along: [1, 0], out: [0, -1], a: [wide, r.thick * (0.85 + 1.5 * u), tilt, u], b: [r.own, r.own * 0.37, 0, 0], box: [x - wide * 1.7 - 12, y - wide * tilt * 1.8 - 16, wide * 3.4 + 24, wide * tilt * 3.6 + 32] });
    }
  }
}

/** Sails down after a flock has gone over: from side to side, slow when it lies flat on the air. */
class Feather implements Thing {
  readonly what = 'feather';
  fps = FAST;
  private t = 0;
  private x: number;
  private y = -24;
  private ph = R(0, 6);
  private a = 0;
  private broad = 1;
  private readonly own = R(0, 9);
  private readonly color: Rgb = pick<Rgb>([[0.86, 0.87, 0.90], [0.30, 0.29, 0.32], [0.55, 0.43, 0.32]]);
  constructor(s: SkyState) {
    const [from, to] = openSky(s);
    this.x = lerp(from, to, R(0.45, 0.8));
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    this.ph += dt * 1.55;
    const swing = Math.sin(this.ph);
    const side_ = Math.cos(this.ph) * 58 + s.wind.v * 0.55;
    this.x += side_ * dt;
    this.y += (15 + 34 * Math.cos(this.ph) ** 2 - 60 * s.wind.gust) * dt;
    this.a = 0.52 * Math.cos(this.ph) + 0.10 * Math.sin(this.t * 0.7 + this.own);
    this.broad = 0.80 + 0.20 * swing * Math.sin(this.t * 0.45 + this.own);
    return this.y < s.geom.H + 30 && this.x > s.geom.W * 0.4 && this.x < s.geom.W + 40 && s.out > 0.1 && s.mix.heavy < 0.5;
  }
  back(d: Draw, pen: Pen): void {
    const { s } = d;
    const seen = s.out * (1 - 0.75 * s.reach.k(this.x, this.y));
    pen.put(d, 'feather', this.x, this.y, { size: 31, seen, along: [Math.cos(this.a), Math.sin(this.a)], out: [Math.sin(this.a), -Math.cos(this.a)], a: [this.broad, 0.17 + 0.09 * Math.cos(this.ph * 2), this.own, 0], more: { uCol: this.color }, box: round(this.x, this.y, 20) });
  }
}

/** Somebody sits by a fire, far off; and by another. One of them goes out. */
class Fires implements Thing {
  readonly what = 'fires';
  fps = 14;
  private t = 0;
  private readonly x: number;
  private readonly y: number;
  private readonly wide: number;
  private readonly list: { u: number; z: number; from: number; to: number; own: number }[];
  private readonly own = R(0, 9);
  private readonly life = R(70, 100);
  constructor(s: SkyState) {
    const [from, to] = openSky(s);
    this.wide = Math.max(200, (to - from) * 0.75);
    this.x = lerp(from, to, 0.55);
    this.y = s.geom.H * 0.74;
    let u = R(-0.32, -0.12);
    this.list = Array.from({ length: 2 + Math.floor(R(0, 1.9)) }, (_, i) => {
      const f = { u, z: R(1.2, 1.8), from: 4 + i * R(3, 7), to: this.life - (i === 1 ? R(18, 30) : R(4, 9)), own: R(0, 9) };
      u += R(0.10, 0.24);
      return f;
    });
  }
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    if (s.day > 0.5 || s.mix.heavy > 0.4) this.t = Math.max(this.t, this.life - 4);
    return this.t < this.life && s.out > 0.05;
  }
  back(d: Draw, pen: Pen): void {
    const { s } = d;
    const fire = new Float32Array(16);
    this.list.forEach((f, i) => {
      const hill = 0.2 * this.wide * Math.exp(-f.u * f.u * 3.4);
      const burn = sst(f.from, f.from + 5, this.t) * (1 - sst(f.to - 5, f.to, this.t));
      fire.set([this.x + f.u * this.wide, this.y - hill + 7, f.z * (0.7 + 0.3 * burn), burn * (0.86 + 0.14 * sway(this.t * 5, f.own))], i * 4);
    });
    const seen = sst(0, 5, this.t) * (1 - sst(this.life - 5, this.life, this.t)) * s.out * (1 - 0.8 * s.reach.k(this.x, this.y));
    pen.put(d, 'fires', this.x, this.y, { size: this.wide, seen, along: [1, 0], out: [0, -1], a: [0, 0, 0, this.own], more: { 'uFire[0]': fire }, box: [this.x - this.wide, this.y - this.wide * 0.42, this.wide * 2, this.wide * 0.8] });
  }
}

/** Something has gone well: a golden light runs down the irons and is gone. */
class Gleam implements Thing {
  readonly what = 'gleam';
  fps = 0;
  private t = 0;
  step(s: SkyState, dt: number): boolean {
    this.t += dt;
    const { W, H } = s.geom;
    const walls = s.geom.panes.filter((p) => p.rims || (p.floating && p.border > 2)).slice(0, 2);
    const color: Rgb = [1, 0.74, 0.34];
    walls.forEach((p, i) => {
      for (const lag of [0, 0.42]) {
        const u = (this.t - i * 0.25 - lag) / 1.9;
        if (u <= 0 || u >= 1) continue;
        // (Quick at first, and slower: as one draws a finger down it.)
        const y = p.y + p.h * (1 - (1 - u) ** 1.8);
        s.sparks.push({ x: p.x + 1, y: Math.min(y, H), r: 95 * (1 - lag * 0.6), k: (lag ? 0.45 : 1.05) * sst(0, 0.12, u) * (1 - sst(0.75, 1, u)), color });
      }
    });
    if (!walls.length && this.t < 1.6) s.sparks.push({ x: W * 0.8, y: 0, r: 200, k: 1 - this.t / 1.6, color });
    return this.t < 3.2;
  }
}

export class Small implements Pass {
  readonly id = 'small';
  private list: Thing[] = [];
  private readonly pen: Pen;
  constructor(private readonly life: Life, bird: Later) {
    this.pen = new Pen(bird);
  }

  event(_s: SkyState, name: Name, data?: unknown): void {
    if (name === 'text') for (const x of this.list) x.text?.(Number(data) || 1);
    if (name === 'jump') this.list = [];
  }
  private make(w: LifeWord, s: SkyState): Thing | null {
    const seat = (half: number, tall: number, long: number): Seat | null => {
      const all = seats(s, half, tall, long);
      return all.length ? pick(all) : null;
    };
    switch (w) {
      case 'snail': {
        const on = wall(s);
        return on && new Snail(on);
      }
      case 'beetle': {
        const on = seat(9, 10, 40);
        return on && new Beetle(on);
      }
      case 'butterfly':
      case 'dragonfly': {
        const on = seat(16, 22, 0);
        return on && new Winged(w, on, s);
      }
      case 'mouse': {
        const on = seat(17, 20, 20);
        return on && new Mouse(on);
      }
      case 'roost': {
        const [from, to] = openSky(s);
        const x = Math.max(lerp(from, to, R(0.3, 0.8)), s.reach.at(20) + 60);
        return x < to - 24 ? new Roost(x) : null;
      }
      case 'eyes': return new Eyes(s);
      case 'rings': return new Rings(s);
      case 'feather': return new Feather(s);
      case 'fires': return new Fires(s);
      case 'gleam': return new Gleam();
      default: return null;
    }
  }
  step(s: SkyState, dt: number): void {
    for (const w of this.life.plan.due) {
      if (this.list.some((x) => x.what === w)) continue;
      const x = this.make(w, s);
      if (x) this.list.push(x);
    }
    if (!this.list.length) return;
    // (One at a time: what is here now is let alone.)
    this.life.plan.wait(14);
    this.list = this.list.filter((x) => x.step(s, dt));
  }
  wants(): number {
    return Math.max(0, ...this.list.map((x) => x.fps));
  }
  back(d: Draw): void {
    for (const x of this.list) x.back?.(d, this.pen);
  }
  front(d: Draw): boolean {
    let drew = false;
    for (const x of this.list) if (x.front) x.front(d, this.pen), (drew = true);
    return drew;
  }
}
