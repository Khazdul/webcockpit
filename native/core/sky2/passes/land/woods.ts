// The woods one stands in, in depths of air as the other lands: Mirkwood, a spider's part of it, and the light wood. The near
// trunks are sharp and dark (or pale), the far ones go into a still mist, and what is over them is the sky itself, with its stars and its moon.

import type { Draw } from '../../pass';
import { Program, full } from '../../gl';
import { type Rgb, type SkyState, mix3, times } from '../../state';
import { clamp, lerp, sst } from '../../../../../src/weather/worker/env';
import type { Lit } from './air';
import type { WoodScene } from './zones/zone';
import { GRASS, type Grown, LEAVES, type Maker, type Off, Stand, THREAD, WALKED, WEB, dice, grownProgram } from './grown';

const WOODS = `
uniform sampler2D uLand;
uniform vec4 uK;            // all of it, threads, how far leaves sway (px), how much of the sky the crowns take
uniform vec4 uHaze;         // where it begins and where it is all there (px), how thick, how much its light gathers in one place
uniform vec4 uWithin;       // the light within: where (px), how wide (px)
uniform vec3 uFar, uNear, uLit, uLeaf, uGlow, uThread;
uniform float uWay;         // how much of that is so
uniform vec4 uEyes[2];      // x, y, how open, half of what is between them
uniform vec4 uLamps[6];     // x, y, how large (px), how much
uniform vec3 uLamp;
void main() {
  vec2 p = P; float u = uSize.y / 1440.0;
  vec4 l = textureLod(uLand, p / uSize, 0.0);
  if (uK.z > 0.0 && p.y < uSize.y * 0.52) {
    // Only what is leaves moves, each part of a crown by itself; and they are all up there.
    float s = noise(vec2(p.x / u * 0.0017 + uTime * 0.0036, p.y / u * 0.0013 - uTime * 0.0029)).r + noise(vec2(p.x / u * 0.0068 - uTime * 0.0083, p.y / u * 0.0050)).g - 1.0;
    vec4 m = textureLod(uLand, (p + vec2(s, s * 0.35) * uK.z) / uSize, 0.0); l = mix(l, m, step(0.5, max(m.b / max(m.a, 0.01), l.b / max(l.a, 0.01))));
  }
  // (High up there is no mist to be uneven.)
  float mist = p.y > uSize.y * 0.22 ? (noise(vec2(p.x / u * 0.00033 + uTime * 0.0006, p.y / u * 0.00110 - uTime * 0.0003)).r - 0.5) * smoothstep(0.22, 0.34, p.y / uSize.y) : 0.0, a = l.a, air = l.r / max(a, 0.004);
  // Not the same all along: it is lightest in one place, and goes down to both sides.
  vec2 w = (p - uWithin.xy) / uWithin.zw; float in_ = exp(-dot(w, w));
  float over = smoothstep(uHaze.x, uHaze.y, p.y + mist * 150.0 * u); over = pow(over, 1.4) * uHaze.z * (1.0 - uHaze.w + uHaze.w * exp(-w.x * w.x * 0.7));
  vec3 far = uFar * (1.0 + 0.30 * mist) + uGlow * in_;
  vec4 c = vec4(far * over, over); float veil = uK.w * smoothstep(uSize.y * 0.95, uSize.y * 0.25, p.y);
  c.a = 1.0 - (1.0 - c.a) * (1.0 - veil);
  for (int i = 0; i < 2; i++) {
    vec4 e = uEyes[i]; if (e.z <= 0.01) continue;
    // Something looks: two dull lights, a little aslant, that a lid closes over.
    vec2 g = p - e.xy; float s = sign(g.x); g.x = abs(g.x) - e.w; g.y += g.x * 0.28; g /= u;
    float d = length(g * vec2(0.62, 1.0 / max(e.z, 0.12)));
    c.rgb += vec3(0.44, 0.38, 0.12) * (smoothstep(3.1, 1.0, d) * 0.62 * (1.0 - 0.75 * smoothstep(1.0, 0.3, abs(g.x))) + 0.045 * exp(-dot(g, g) / 120.0)) * e.z;
  }
  // The air before a thing is what one sees of what is behind it: so it holds over the haze too, against the sky.
  air = clamp(air + mist * 0.5 * air * (1.0 - air) * 2.0, 0.0, 1.0);
  float leaf = l.b / max(a, 0.004), lit = l.g / max(a, 0.004), here = a * (1.0 - air);
  // (What stands far off has its crown in the mist too: no pale stripes over the sky and the moon.)
  here *= mix(1.0, smoothstep(0.20, 0.52, p.y / uSize.y), smoothstep(0.10, 0.40, air) * uWay);
  if (uK.y >= 0.0) leaf = 0.0;
  vec3 body = mix(uNear + uLit * lit * (0.55 + 0.9 * in_), uLeaf * lit * (0.50 + 0.9 * in_), sat(leaf));
  c = c * (1.0 - here) + vec4(body, 1.0) * here;
  if (uK.y > 0.0 && l.b > 0.0) {
    // The threads: seen where the light just now runs along them.
    float run = smoothstep(0.42, 0.78, noise(vec2(p.x / u * 0.0016 + uTime * 0.0022, p.y / u * 0.0021 + uTime * 0.0013)).g);
    c.rgb += uThread * uK.y * l.b * (0.22 + 0.78 * run);
  }
  if (uLamp.r > 0.0) for (int i = 0; i < 6; i++) {
    // A lamp in a tree: a small flame in its glass, and its light on the leaves and the bark about it.
    vec4 e = uLamps[i]; if (e.w <= 0.0) continue;
    vec2 g = (p - e.xy) / e.z; float r = dot(g, g);
    c.rgb += uLamp * e.w * (0.95 * smoothstep(1.3, 0.35, length(g * vec2(1.0, 0.72))) + 0.16 * exp(-r / 14.0) + (0.035 + 0.16 * lit * a) * exp(-r / 160.0));
  }
  o = dithered(c * uK.x);
}`;

/** An old tree of the dark wood, with its roots and its dead boughs. `rich`: how many of them. */
export function old(o: Grown, f: Off, X: number, y: number, w: number, r: () => number, rich: number): (t: number) => [number, number, number] {
  const tall = y + 60, crook = w * (0.55 + 0.7 * r());
  const lean = (r() - 0.5) * 150 * (0.4 + w / 70);
  for (let i = 0; i < 6 && rich > 1; i++) {
    // Roots, out and down over the ground, the thick ones first.
    const side = i % 2 ? 1 : -1, long = w * (1.5 + 2.4 * r());
    o.bough(f, X - side * w * (0.55 + 0.3 * r()), y - 24 - w * (0.62 - 0.08 * i), side * long, w * (0.55 + 0.35 * r()), w * (0.42 - 0.035 * i), w * 0.05, side * w * (0.18 + 0.22 * r()), w * 0.10, r());
  }
  const at = o.trunk(f, X, y, tall, w, crook, w * 0.75, 0, lean, r);
  if (rich <= 0) return at;
  const n = Math.round(3 + rich * 2.5 * (0.7 + 0.6 * r()));
  o.behind(1, () => {
  for (let i = 0; i < n; i++) {
    const t = 0.36 + 0.62 * ((i + r()) / n), side = (i % 2 ? 1 : -1) * (r() < 0.85 ? 1 : -1);
    const [x, yy, ww] = at(t);
    branch(o, f, x, yy, side * (0.15 + 0.35 * r()) + (side > 0 ? 0 : Math.PI), w * (4 + 6 * r()), ww * (0.22 + 0.24 * r()), r, rich > 1 ? 3 : 2, side);
  }
  });
  return at;
}
/** A dead bough and what grows out of it; `an`: its way, radians from the right, downwards. */
function branch(o: Grown, f: Off, X: number, y: number, an: number, long: number, w: number, r: () => number, deep: number, side: number): void {
  // (First a little up, then its weight takes it down.)
  const up = -side * (0.30 + 0.5 * r()), way = an + up * 0.8;
  const at = o.bough(f, X, y, Math.cos(way) * long, Math.sin(way) * long, w, Math.max(0.35, w * 0.16), side * long * (0.05 + 0.13 * r()), long * 0.045, r());
  if (deep <= 1 || w < 0.8) return;
  const n = 2 + Math.floor(3 * r());
  o.behind(1, () => {
  for (let i = 0; i < n; i++) {
    const t = 0.28 + 0.66 * ((i + 0.8 * r()) / n), [x, yy] = at(t);
    branch(o, f, x, yy, way + (i % 2 ? 1 : -1) * (0.45 + 0.7 * r()) - up * 0.4, long * (0.26 + 0.30 * r()) * (1.15 - 0.5 * t), w * (0.34 + 0.20 * r()), r, deep - 1, side);
  }
  });
}

/** Earth and grass over the foot of a tree `w` px to each side. */
export function heap(o: Grown, f: Off, X: number, y: number, w: number, seed: number, green: number): void {
  o.put(f, GRASS, X, y + 12, w * 2.6 + 20, w * 0.42 + 34, seed, [(w * 0.42 + 8) * o.u, 3.4 * o.u, green]);
}
/** Grass along a line of ground, here and there. */
export function tufts(o: Grown, f: Off, y: (X: number) => number, r: () => number, step: number, tall: number, green: number): void {
  for (let X = step * r(); X < o.wide * 0.72; X += step * (0.3 + 1.4 * r())) {
    const wide = tall * (1.0 + 1.8 * r());
    o.put(f, GRASS, X, y(X) + 12, wide, tall * (0.7 + 0.6 * r()) + 12, r(), [10 * o.u, 3 * o.u, green]);
  }
}

export function* mirkwood(o: Grown): Generator<void, void> {
  const row = (f: Off, seed: number, step: number, w: number, rich: number, skip: (X: number) => boolean = () => false): void => {
    const r = dice(seed);
    for (let X = step * 0.3; X < o.wide * 0.72; X += step * (0.45 + 1.1 * r())) if (!skip(X)) old(o, f, X, f.foot + 26 * (r() - 0.5), w * (0.6 + 0.85 * r() * r() + 0.2 * r()), r, rich);
  };
  row({ air: 0.86, low: 1, foot: 1170, pool: 330, soft: 2.6 }, 3, 62, 9, 0);
  yield;
  row({ air: 0.72, low: 1, foot: 1215, pool: 330, soft: 1.9 }, 11, 120, 14, 0.6);
  yield;
  row({ air: 0.48, low: 0.99, foot: 1290, pool: 330, soft: 1.25 }, 29, 250, 23, 0.9);
  yield;
  // Nearer, by hand: where one looks between them it is open.
  const mid: Off = { air: 0.20, low: 0.86, foot: 1365, pool: 270, soft: 0.9 }, r = dice(91);
  const slope = [2.9, 1.2, 0.3] as const, ym = o.line(1352, 24, 1.2, slope);
  old(o, mid, 640, ym(640) + 28, 33, r, 1.4);
  old(o, mid, 1085, ym(1085) + 28, 27, r, 1.3);
  if (o.wide > 1900) old(o, mid, 1590, ym(1590) + 28, 36, r, 1.3);
  o.ground(mid, 1352, 24, 1.2, 26, slope);
  tufts(o, mid, ym, r, 210, 18, 0);
  yield;
  const near: Off = { air: 0.02, low: 0.16, foot: 1440, pool: 120, soft: 0.75 };
  const turns = [2.2, 0.8, 4.0] as const, y = o.line(1388, 26, 1.5, turns);
  const n = dice(57);
  const [a, b] = [old(o, near, 262, y(262) + 34, 60, n, 1.8), old(o, near, 1330, y(1330) + 30, 41, n, 1.7)];
  o.ground(near, 1388, 26, 1.5, 34, turns);
  heap(o, near, 262, y(262) + 6, 34, n(), 0), heap(o, near, 1330, y(1330) + 6, 25, n(), 0);
  tufts(o, near, y, n, 130, 26, 0);
  yield;
  // Threads, from tree to tree and from bough to bough; and one old wheel.
  const k = dice(23);
  const line = (x0: number, y0: number, x1: number, y1: number, sag: number, much: number): void => o.put(near, THREAD, x0, y0, Math.abs(sag) + 2, 0, k(), [(x0 - x1) * o.u, (y1 - y0) * o.u, (x0 > x1 ? -sag : sag) * o.u, much * 0.8]);
  const [ax, ay, aw] = a(0.40), [bx, by] = b(0.46);
  const wheel: [number, number] = [ax + aw + 122, ay - 14];
  o.put(near, WEB, wheel[0], wheel[1], 88, 88, 0.37, [11.5 * o.u, 0, 0, 0.46]);
  for (const [t, dx, dy] of [[0.50, 62, -62], [0.44, 84, -22], [0.35, 78, 38], [0.31, 40, 78]] as const) line(a(t)[0] + a(t)[2] * 0.8, a(t)[1], wheel[0] - dx, wheel[1] + dy, 3, 0.8);
  line(wheel[0] + 74, wheel[1] - 48, 640, 690, 10, 0.8), line(wheel[0] + 80, wheel[1] + 36, 636, 985, 14, 0.7), line(wheel[0] + 10, wheel[1] - 87, 560, 520, 8, 0.6);
  line(a(0.62)[0] + 30, a(0.62)[1], 655, 560, 34, 0.7), line(655, 700, 1080, 640, 52, 0.55), line(1090, 600, bx - 20, by, 30, 0.5), line(650, 910, 1075, 870, 66, 0.4);
  for (let i = 0; i < 9; i++) {
    // Loose ends that hang.
    const t = 0.38 + 0.4 * k(), [x, yy] = (i % 3 ? a : b)(t);
    line(x + (k() - 0.3) * 240, yy, x + (k() - 0.3) * 240 + 4, yy + 50 + 130 * k(), 2, 0.45);
  }
}

/** A slender tree of the light wood: long thin boughs that go up and out, and from them twigs that hang, with loose leaves all down them. */
export function slender(o: Grown, f: Off, X: number, y: number, w: number, r: () => number, rich: number): void {
  for (let i = 0; i < 6 && rich >= 1; i++) {
    // Roots, that spread and go down into the earth.
    const side = i % 2 ? 1 : -1, long = w * (2.6 + 2.6 * r());
    o.bough(f, X - side * w * (0.9 + 0.3 * r()), y - 14 - w * (1.75 - 0.16 * i), side * long, w * (1.3 + 0.5 * r()), w * (0.50 - 0.04 * i), w * 0.08, side * w * (0.25 + 0.25 * r()), w * 0.12, r(), 0.55);
  }
  const at = o.trunk(f, X, y, y + 60, w, w * (0.5 + 0.6 * r()), w * 1.25, 1, (r() - 0.5) * 90, r);
  const n = Math.round(rich * (6 + 3 * r())), leaf = Math.max(3.0, 3.2 + w * 0.22);
  o.behind(1, () => {
    for (let i = 0; i < n; i++) {
      const t = 0.50 + 0.49 * ((i + r()) / n), side = i % 2 ? 1 : -1, [x, yy, ww] = at(t);
      const long = (70 + w * 10) * (0.55 + 0.8 * r()) * (1.25 - 0.4 * t), an = 0.25 + 0.55 * r();
      const end = o.bough(f, x, yy, side * Math.cos(an) * long, -Math.sin(an) * long, ww * 0.24, 0.5, side * long * (0.14 + 0.12 * r()), long * 0.03, r(), 1);
      for (let k = 0.34 + 0.2 * r(); k < 1.02; k += 0.10 + 0.12 * r()) {
        const [bx, by] = end(k), l = long * (0.16 + 0.44 * r() * (1.3 - 0.5 * k)), out = side * l * (0.05 + 0.35 * r());
        const twig = o.bough(f, bx, by, out, l, 0.8 + w * 0.02, 0.35, side * l * 0.12, l * 0.03, r(), 1), [ex, ey] = twig(0.55);
        o.put(f, LEAVES, ex, ey, 9 + l * (0.24 + 0.14 * r()), 12 + l * 0.62, r(), [leaf * o.u, 0.85]);
      }
    }
  });
}
export function* lightwood(o: Grown): Generator<void, void> {
  const row = (f: Off, seed: number, step: number, w: number, rich: number): void => {
    const r = dice(seed);
    for (let X = step * 0.2; X < o.wide * 0.72; X += step * (0.35 + 1.3 * r())) slender(o, f, X, f.foot + 24 * (r() - 0.5), w * (0.7 + 0.6 * r()), r, rich);
  };
  row({ air: 0.86, low: 1, foot: 1180, pool: 300, soft: 2.4 }, 5, 46, 5, 0);
  yield;
  row({ air: 0.70, low: 1, foot: 1230, pool: 300, soft: 1.7 }, 19, 84, 8, 0.4);
  yield;
  const third: Off = { air: 0.46, low: 0.94, foot: 1330, pool: 290, soft: 1.15 };
  row(third, 41, 190, 11, 0.7);
  o.ground(third, 1310, 24, 1.1, 12, [2.0, 0.5, 3.1], 0.4);
  yield;
  // The near ones, on two lines of ground, one before the other.
  const r = dice(77);
  for (const [f, base, turns, trees] of [
    [{ air: 0.16, low: 0.52, foot: 1400, pool: 170, soft: 0.8 }, 1362, [3.4, 1.0, 5.2], [[1360, 13], [890, 10], [470, 12], [40, 15]]],
    [{ air: 0.05, low: 0.24, foot: 1440, pool: 160, soft: 0.75 }, 1398, [0.6, 2.9, 1.7], [[1130, 16], [330, 19], [172, 25]]],
  ] as const) {
    const y = o.line(base, 24, 1.3, turns);
    for (const [X, w] of trees) {
      slender(o, f, X, y(X) + 30, w, r, 1);
      yield;
    }
    o.ground(f, base, 24, 1.3, 16, turns, 0.42);
    for (const [X, w] of trees) heap(o, f, X, y(X) + 4, w * 1.3, r(), 0.42);
    tufts(o, f, y, r, 95, 24, 0.42);
    yield;
  }
}

export class Woods {
  private readonly prog = new Program('woods', WOODS, undefined, ['uLand']);
  private readonly made = grownProgram();
  private readonly lands = { mirk: new Stand(this.made, 'mirkwood', 0, mirkwood), light: new Stand(this.made, 'light wood', 0, lightwood) };
  /** What looks: where, since when (s; under 0: not yet), for how long. */
  private readonly eyes = [{ x: 0, y: 0, t: -14, life: 7, wide: 0 }, { x: 0, y: 0, t: -47, life: 6, wide: 0 }];

  /** A zone's wood that has them was drawn. */
  private watched = false;

  /** Nobody waits for the next picture (the start, a jump): all of it at once. But who walks in, however long after the start, sees it come: a little of it first (`WALKED`). */
  private atOnce = true;
  jump(): void {
    this.atOnce = true;
  }
  /** One of them is being drawn: then the pictures come close. */
  get making(): boolean {
    return this.lands.mirk.making || this.lands.light.making;
  }
  step(s: SkyState, dt: number): void {
    for (const l of Object.values(this.lands)) l.step(dt);
    if (s.place.forest * s.look.mirk < 0.3 && !this.watched) return;
    this.watched = false;
    const u = s.geom.H / 1440;
    for (const e of this.eyes) {
      e.t += dt;
      const first = e.wide === 0;
      if (e.t < e.life && !first) continue;
      // (Seldom, and where it is open between the trunks.)
      const [from, to] = s.random() < 0.6 ? [390, 560] : [740, 1010];
      Object.assign(e, { t: first ? e.t : -(25 + 50 * s.random()), life: 4 + 5 * s.random(), x: s.geom.W - lerp(from, to, s.random()) * u, y: lerp(1010, 1190, s.random()) * u, wide: (4.5 + 3.5 * s.random()) * u });
    }
  }

  back(d: Draw, much: { mirk: number; light: number }): void {
    for (const which of ['mirk', 'light'] as const) {
      const k = much[which];
      if (k < 0.004) continue;
      const all = this.atOnce && k > WALKED, land = this.lands[which];
      if (all && land.picture(d, true)) land.seen = 1;
      this.wood(d, land, which, k);
    }
    this.atOnce = false;
  }
  /** A picture of a wood of a zone's (zones/); its slot has the name. */
  stand(name: string, make: Maker): Stand {
    return new Stand(this.made, name, 0, make);
  }
  /** `k` of a wood in the light of one of the two; `own`: a zone's, with its own colours. */
  wood(d: Draw, land: Stand, which: 'mirk' | 'light', k: number, own: Pick<WoodScene, 'tint' | 'within' | 'webs' | 'eyes' | 'lamp'> = { eyes: true }, lamps: readonly (readonly [number, number, number])[] = []): Lit | null {
    const { s } = d;
    const { W, H } = s.geom;
    const u = H / 1440, dusk = s.turn?.palette ?? 0, night = 1 - s.day, wet = Math.max(s.mix.rain, s.mix.snow * 0.8, s.mix.heavy), dim = lerp(1, Math.min(1, s.out), s.day) * (1 - 0.6 * s.spell);
    const moon = s.moonlit * (0.3 + 0.7 * s.moon.phase);
    const pic = land.picture(d, false);
    if (!pic) return null;
    const { tint = {}, within } = own, by = (c: readonly number[], t: Rgb | undefined): Rgb => [c[0]! * (t?.[0] ?? 1), c[1]! * (t?.[1] ?? 1), c[2]! * (t?.[2] ?? 1)];
    // (By turns a little brighter and less so, each by itself; under a dark cloud they are seen by day.)
    const hung = new Float32Array(24), lit = (0.10 + 0.80 * night + 0.35 * dusk + 0.20 * s.grey) * dim;
    lamps.slice(0, 6).forEach(([X, y, size], i) => hung.set([W - X * u, y * u, size * u, Math.min(0.9, lit) * (0.92 + 0.08 * Math.sin(s.T * 0.31 + i * 2.1))], i * 4));
    const one = (v: Record<string, number | readonly number[] | Float32Array>): Lit => {
      const { uFar, uNear, uLit, uLeaf, uGlow } = v as Record<string, number[] | undefined>;
      this.prog.use(d, {
        'uEyes[0]': new Float32Array(8), uThread: [0, 0, 0], 'uLamps[0]': hung, uLamp: lamps.length ? (own.lamp ?? [1, 0.93, 0.74]) : [0, 0, 0], ...v, uK: [k * sst(0, 1, land.seen), ...(v.uK as number[])],
        ...(within ? { uWithin: [W - within[0] * u, within[1] * u, within[2] * u, within[3] * u] } : {}),
        uFar: by(uFar!, tint.far), uNear: by(uNear!, tint.far), uLit: by(uLit!, tint.lit), uLeaf: by(uLeaf ?? [0, 0, 0], tint.leaf), uGlow: by(uGlow!, tint.glow),
      }, [pic.tex]);
      full(d.to);
      return { far: by(uFar!, tint.far), near: by(uNear!, tint.far), lit: by(uLit!, tint.lit), lamp: [0, 0, 0] };
    };
    const red = (c: Rgb, k: number): Rgb => mix3(c, times(s.sun.color, 0.30), dusk * k);
    if (which === 'mirk') {
      const eyes = new Float32Array(8);
      this.watched = !!own.eyes;
      if (own.eyes) this.eyes.forEach((e, i) => {
        const shut = Math.max(0, 1 - Math.abs(e.t - e.life * 0.55) / 0.13);
        eyes.set([e.x, e.y, e.t < 0 ? 0 : sst(0, 0.9, e.t) * (1 - sst(e.life - 0.7, e.life, e.t)) * (1 - 0.95 * sst(0, 1, shut)) * dim, e.wide], i * 4);
      });
      const far = times(red(mix3(mix3([0.038, 0.048, 0.052], [0.078, 0.102, 0.114], moon), mix3([0.126, 0.160, 0.145], [0.115, 0.132, 0.132], s.grey), s.day), 0.35), dim * (1 + 0.1 * wet));
      return one({
        uK: [own.webs ?? s.look.web, 0, lerp(0.22, 0.66, s.day)], uWay: 1, uHaze: [H * 0.40, H * 0.80, 0.94, 0.55], uWithin: [W - 830 * u, H * 0.74, 620 * u, 300 * u],
        uFar: far, uNear: times(far, 0.07), uLit: times(far, 0.80), uGlow: times(far, 0.22), uThread: times(mix3(s.air, s.light.color, 0.3), lerp(0.24, 0.42, s.day) * dim), 'uEyes[0]': eyes,
      });
    }
    const breath = 1 + 0.06 * Math.sin(s.T * 0.19) + 0.05 * Math.sin(s.T * 0.117 + 1);
    const far = times(red(mix3(mix3([0.050, 0.062, 0.080], [0.080, 0.102, 0.136], moon), mix3([0.146, 0.174, 0.130], [0.138, 0.156, 0.138], s.grey), s.day), 0.45), dim);
    const glow: Rgb = times(mix3([0.030, 0.037, 0.046], [0.056, 0.062, 0.022], s.day), breath * dim * (1 - 0.35 * s.grey * s.day));
    return one({
      uK: [-1, 3.2 * (1 + 1.2 * clamp(-s.wind.v / 90, 0, 1.6)) * u, lerp(0.06, 0.40, s.day)], uWay: 0.8, uHaze: [H * 0.56, H * 0.88, 0.92, 0.35], uWithin: [W - 430 * u, H * 0.77, 210 * u, 170 * u],
      uFar: far, uNear: times(far, 0.12), uLit: mix3(times([0.62, 0.68, 0.82], 0.22 + 0.22 * moon), [0.31, 0.345, 0.32], s.day).map((c) => c * dim), uGlow: glow,
      uLeaf: mix3(mix3([0.16, 0.17, 0.185], [0.34, 0.37, 0.41], moon), [0.86, 0.82, 0.36], s.day).map((c) => c * dim * lerp(1, 0.8, night)),
    });
  }
}
