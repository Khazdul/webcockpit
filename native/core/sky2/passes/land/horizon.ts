// What stands farthest off, behind a zone's own land (zones.ts HORIZON says what is seen from where): a picture of its own, so that it stays while the
// land before it changes from fields to a village, and changes itself only when one has come a good way. Its foot goes down into the land's haze.

import type { Far, Horizon } from '../../../zones';
import type { Look } from './air';
import { ALP } from './alp';
import { CROWN, PEAK, type Shape, type Thing } from './draw';
import { type Depth, Drawn, dice } from './scenes';
import { LONE_HILL } from './zones/ruin';

const TOWER = 32, HILL = 33, SUMMITS = 34;
export const SHAPES: readonly Shape[] = [
  { kind: TOWER, name: 'whiteTower', glsl: `vec3 whiteTower() {
    // Slender, a little narrower upwards, a gallery under its point.
    float t = q.y / vBox.w, w = vBox.z * mix(1.0, 0.62, smoothstep(0.0, 0.8, t)), x = abs(q.x);
    w = t > 0.80 ? vBox.z * 0.62 * (1.0 - (t - 0.80) / 0.20) : w; w += vBox.z * 0.34 * smoothstep(0.022, 0.0, abs(t - 0.79));
    float side = sat(0.62 + 0.38 * q.x / max(w, 0.5)); return vec3(cov(min(w - x, vBox.w - q.y)), side * 1.5, 0.0);
  }` },
  { kind: HILL, name: 'loneHill', glsl: LONE_HILL },
  { kind: SUMMITS, name: 'alp', glsl: ALP },
];

/** Where all of them have their foot, px of a window 1440 high: the haze has it. */
const FOOT = 1075;
const MAKE: Readonly<Record<Far, (o: Drawn, high: number) => void>> = {
  mountains(o, high) {
    // Summits of every height behind and beside each other, with snow far down: the farther off the lower and the more even.
    const { u, W } = o, t = 70 + 200 * high, near = 0.62 - 0.24 * high;
    const range = (X: number, half: number, k: number, air: number, seed: number, at: number, l: number, r: number, others = 0.66): void => {
      const tall = t * k + 50;
      o.things.push({ kind: SUMMITS, x: W - X * u, y: (FOOT + 50) * u, half: half * (0.55 + 0.45 * high) * u, tall: tall * u, seed, soft: Math.max(0.8, 1.3 * u), air, low: 0.97, foot: (FOOT - 2) * u, pool: t * k * 0.62 * u, a: [0.8, 0.78, 1, at], b: [l, r, others, 0.36], more: [0, -1, 0, 0] });
    };
    // (Between them one sees no sky all the way down: it is darker than the haze, and would hang there like peaks turned over.)
    o.hill({ base: FOOT - t * 0.30, rise: t * 0.16, waves: 1.6, air: near + 0.24, low: 0.97, pool: t * 0.4, soft: 3, phase: [0.4, 2.0, 1.0], rough: t * 0.2 });
    for (const [X, half, k, seed, at] of [[2300, 700, 0.52, 0.61, 0.1], [1500, 720, 0.58, 0.41, -0.3], [820, 640, 0.60, 0.93, 0.24], [150, 560, 0.62, 0.35, -0.3]] as const) range(X, half, k, near + 0.14, seed, at, 0.8, 0.9, 0.78);
    for (const [X, half, k, seed, at, l, r] of [[1980, 560, 0.72, 0.23, -0.15, 0.9, 1.1], [1230, 520, 0.80, 0.77, 0.2, 1.0, 0.8], [60, 400, 0.70, 0.09, 0.2, 0.9, 1.0]] as const) range(X, half, k, near + 0.07, seed, at, l, r);
    // (The one that everybody knows it by.)
    range(384, 440, 1, near, 0.13, -0.08, 0.92, 1.12, 0.6);
  },
  ridge(o, high) {
    // Lower and older: long backs without snow, one behind the other.
    const { u, W } = o, t = 52 + 120 * high;
    for (const [X, half, k, seed, at, far] of [[1750, 1050, 0.80, 0.52, -0.1, 0.12], [560, 900, 0.92, 0.88, -0.3, 0.12], [1180, 820, 0.62, 0.35, 0.2, 0.02], [250, 640, 0.80, 0.19, -0.24, 0]] as const)
      o.things.push({ kind: PEAK, x: W - X * u, y: (FOOT + 40) * u, half: half * u, tall: (t * k + 40) * 1.1 * u, seed, soft: Math.max(0.9, 2 * u), air: 0.66 - 0.16 * high + far, low: 0.97, foot: FOOT * u, pool: t * 0.8 * u, a: [0.24, 0, 1, at], b: [0.84, 0.80, 0, 0] });
  },
  wood(o, high) {
    // The dark edge of a great wood: no tree by itself, all of them, a wall with an uneven top; behind it the wood goes on over rising ground.
    const d: Depth = { base: FOOT - 8, rise: 22, waves: 0.6, air: 0.56 - 0.18 * high, low: 0.94, pool: 50 + 26 * high, soft: 1.7, phase: [1.0, 2.2, 0.3], rough: 10 };
    const r = dice(311), tall = 40 + 52 * high;
    for (const [k, back] of [[0.66, 40 + 34 * high], [0.8, 18 + 16 * high], [1, 0]] as const) {
      const f = { ...d, base: d.base - back, air: d.air + 0.0032 * back, phase: [1.0 + back * 0.03, 2.2, 0.3] as const };
      o.hill({ ...f, base: f.base - tall * k * 0.30, rough: 16 });
      o.things.at(-1)!.foot = d.base * o.u;
      for (let X = -20; X < o.wide * 0.86; X += tall * k * (0.16 + 0.22 * r())) {
        const all = tall * k * (0.66 + 0.40 * r() + 0.34 * r() * r());
        o.put(f, X, o.ground(f, X) / o.u + 6, { kind: CROWN, half: all * (0.42 + 0.18 * r()), tall: all, seed: r(), foot: d.base * o.u });
      }
    }
  },
  towers(o, high) {
    const d: Depth = { base: FOOT - 26, rise: 62 + 40 * high, waves: 0.75, air: 0.66 - 0.12 * high, low: 0.95, pool: 70, soft: 1.8, phase: [2.6, 0.9, 1.9], rough: 10 };
    o.hill(d);
    // (Three, the outermost the tallest.)
    for (const [X, tall] of [[356, 1.25], [306, 0.92], [262, 0.84]] as const) o.put({ ...d, air: 0.22, low: 0.5, pool: 40 }, X, o.ground(d, X) / o.u + 3, { kind: TOWER, half: 3.0 + 2.8 * high, tall: tall * (52 + 60 * high), seed: 0.4, soft: Math.max(0.7, 0.9 * o.u) });
  },
  crown(o, high) {
    const d: Depth = { base: FOOT - 6, rise: 20, waves: 0.7, air: 0.70 - 0.16 * high, low: 0.95, pool: 70, soft: 1.7, phase: [0.4, 1.1, 2.9] };
    o.put(d, 380, FOOT + 16, { kind: HILL, half: 340 + 210 * high, tall: 108 + 138 * high, seed: 0.5 });
    o.hill(d);
  },
};

/** The first row of its picture: high mountains begin there. */
export const FAR_TOP = 0.5;
/** What is best in it stands so far from its right edge, as in all lands (place.ts). */
export const FAR_BEST = 330;
export const farKey = (h: Horizon): string => `${h.what} ${h.high}`;
export function farThings(h: Horizon, W: number, H: number): Thing[] {
  const o = new Drawn(W, H);
  MAKE[h.what](o, h.high);
  return o.things;
}
/** Its own thin air; mountains have their snow, and white towers stand out as that does. */
const LOOK: Omit<Look, 'make'> = { from: 0.52, nightly: 0.46, to: 0.74, haze: 0.55, tint: [0.96, 1.0, 1.05], night: [0.7, 0.8] };
const SNOWY: Omit<Look, 'make'> = { ...LOOK, snow: 0.85 };
export const farLook = (key: string): Omit<Look, 'make'> => (/^(mountains|towers)/.test(key) ? SNOWY : LOOK);
