// Where the painted water goes (bake.ts `landAt`, `waterAt`): its edge is bent
// by a noise, so what stands on the land asks here if it would stand in the
// river. The same sums as the shader's, in its small floats. Pure.

import { SHORE } from './wet';
import { CAVE, OUTSIDE, SIDE, T, type World, isWet } from '../world';

const f = Math.fround;
const fract = (x: number): number => f(x - Math.floor(x));
/** bake.ts `hash`, dot for dot: in doubles it comes out otherwise here and there. */
export function hash(x: number, y: number): number {
  let [u, v] = [fract(f(x * f(0.1031))), fract(f(y * f(0.103)))];
  const d = f(f(u * f(v + f(33.33))) + f(v * f(u + f(33.33))));
  [u, v] = [f(u + d), f(v + d)];
  return fract(f(f(f(u + v) * u) * f(7.13)));
}
export function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [x - i, y - j].map((t) => t * t * t * (t * (t * 6 - 15) + 10)) as [number, number];
  const top = hash(i, j) * (1 - a) + hash(i + 1, j) * a;
  return top * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export function fbm(x: number, y: number): number {
  let [s, a] = [0, 0.5];
  for (let i = 0; i < 5; i++) {
    s += a * noise(x, y);
    [x, y] = [1.6 * x - 1.2 * y + 3.7, 1.2 * x + 1.6 * y + 3.7];
    a *= 0.5;
  }
  return s / 0.97;
}
const spline = (t: number): readonly number[] => {
  const g = 1 - t;
  return [g * g * g, 3 * t * t * t - 6 * t * t + 4, 3 * g * g * g - 6 * g * g + 4, t * t * t].map((v) => v / 6);
};

/** Where one walks beside water the ground stays above it: of a room its middle and its ways to others on land (bits 0 to 3: N S E W; bit 4: its middle; bit 5: nearly all of it, for the water beside is none that the map has: waters.ts). */
export function keptDry(o: World, r: number, over: (room: number) => boolean): number {
  if (r < 0 || o.map.z[r] !== 0 || o.inside[r] !== OUTSIDE || isWet(o.map.terrain[r]!) || over(r)) return 0;
  const c = (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
  let near = false;
  for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2 && !near; i++) {
    const q = c + j * o.w + i;
    near = isWet(o.kind[q] ?? 0) || ((o.room[q] ?? -1) >= 0 && over(o.room[q]!));
  }
  if (!near) return 0;
  let bits = 16;
  for (let d = 0; d < 4; d++) {
    const to = o.room[c + [o.w, -o.w, 1, -1][d]!] ?? -1;
    if ((o.side[r * 4 + d]! & 7) !== SIDE.WALL && to >= 0 && (over(to) || !isWet(o.map.terrain[to]!))) bits |= 1 << d;
  }
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = c + j * o.w + i; if (o.room[q] === -1 && isWet(o.kind[q]!)) bits |= 32; }
  return bits;
}
/** How much of the water is left so far from where one walks, rooms. */
const KEEP = { least: 0.4, from: 0.15, to: 0.40 } as const;
/** Of a room by the sea that was poured round it: how far out one is, as `away`, in a square with round corners. */
const WHOLE = { near: 0.38, wide: 0.24 } as const;
export const WHOLE_GLSL = `(sqrt(sqrt(q.x * q.x * q.x * q.x + q.y * q.y * q.y * q.y)) - ${WHOLE.near}) * ${WHOLE.wide} / 0.12 + ${KEEP.from}`;
export const KEEP_GLSL = `mix(${KEEP.least}, 1.0, smoothstep(${KEEP.from}, ${KEEP.to}, away))`;
function keep(bits: number, u: number, v: number): number {
  if (!bits) return 1;
  let away = Math.hypot(u, v);
  for (let d = 0; d < 4; d++) {
    if (!(bits >> d & 1)) continue;
    const [along, across] = d < 2 ? [d ? -v : v, u] : [d === 2 ? u : -u, v];
    if (along > 0) away = Math.min(away, Math.abs(across));
  }
  if (bits & 32) away = Math.min(away, ((u ** 4 + v ** 4) ** 0.25 - WHOLE.near) * WHOLE.wide / 0.12 + KEEP.from);
  const t = Math.min(1, Math.max(0, (away - KEEP.from) / (KEEP.to - KEEP.from)));
  return KEEP.least + (1 - KEEP.least) * t * t * (3 - 2 * t);
}

/** How much water there is at a place: from SHORE.from on it begins, from SHORE.to on it is all water. `marsh`: which cells are marsh: that is no water. `over`: rooms the river goes on under; `known`: kept for the next to ask, by cell: 1: no water near, 2: some. */
export function waterNear(o: World, x: number, y: number, over: (room: number) => boolean, known?: Uint8Array, marsh: (cell: number) => boolean = () => false): number {
  const [cx, cy] = [Math.floor(x - o.x0), Math.floor(y - o.y0)];
  const wet = (i: number, j: number): boolean => {
    const c = Math.min(o.h - 1, Math.max(0, j)) * o.w + Math.min(o.w - 1, Math.max(0, i));
    const r = o.room[c]!;
    if (o.kind[c] === T.SHALLOW && !(r >= 0 && over(r)) && marsh(c)) return false;
    return r >= 0 && over(r) ? true : isWet(o.kind[c]!) && !(r >= 0 && o.inside[r] === CAVE);
  };
  // (Asked some hundred thousand times while a wood grows, and most of the land has no water near.)
  const cell = cx >= 0 && cy >= 0 && cx < o.w && cy < o.h ? cy * o.w + cx : -1;
  let any = cell >= 0 && known?.[cell] ? known[cell] === 2 : null;
  if (any === null) {
    any = false;
    for (let j = -2; j <= 2 && !any; j++) for (let i = -2; i <= 2 && !any; i++) any = wet(cx + i, cy + j);
    if (known && cell >= 0) known[cell] = any ? 2 : 1;
  }
  if (!any) return 0;
  const [ox, oy] = shifted(x, y);
  const [u, v] = [ox - o.x0 - 0.5, oy - o.y0 - 0.5];
  const [i0, j0] = [Math.floor(u), Math.floor(v)];
  const [wx, wy] = [spline(u - i0), spline(v - j0)];
  let sum = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (wet(i0 + i - 1, j0 + j - 1)) sum += wx[i]! * wy[j]!;
  if (sum <= 0) return 0;
  const r = cx < 0 || cy < 0 || cx >= o.w || cy >= o.h ? -1 : o.room[cy * o.w + cx]!;
  const [a, b] = [x - o.x0 - cx - 0.5, y - o.y0 - cy - 0.5];
  const ease = (t: number): number => ((t = Math.min(1, Math.max(0, t))), t * t * (3 - 2 * t));
  // (And from one room in the water to the next it is water all the way.)
  const own = r >= 0 && wet(cx, cy);
  let away = Math.hypot(a, b);
  if (own && wet(cx + (a < 0 ? -1 : 1), cy)) away = Math.min(away, Math.abs(b));
  if (own && wet(cx, cy + (b < 0 ? -1 : 1))) away = Math.min(away, Math.abs(a));
  const far = ease((away - SHORE.mine[0]) / (SHORE.mine[1] - SHORE.mine[0]));
  sum += (noise(x * 1.9 + 71, y * 1.9 + 71) - SHORE.lean) * SHORE.spit * far;
  // (A room keeps its middle: bake.ts `landAt`.)
  if (r >= 0) sum = own ? Math.max(sum, 0.62 - 0.5 * far) : sum * (0.45 + 0.55 * far);
  return Math.max(0, sum * keep(keptDry(o, r, over), a, b));
}
/** Where the water at a place is asked for: aside from it, by slow bends and small coves. */
function shifted(x: number, y: number): [number, number] {
  const { bend, curl } = SHORE;
  return [x + (noise(x * 0.62 + 3, y * 0.62 + 3) - 0.5) * bend + (noise(x * 1.9 + 13, y * 1.9 + 13) - 0.5) * curl,
    y + (noise(x * 0.62 + 43, y * 0.62 + 43) - 0.5) * bend + (noise(x * 1.9 + 53, y * 1.9 + 53) - 0.5) * curl];
}
