// Where the painted water goes (bake.ts `landAt`, `waterAt`): its edge is bent
// by a noise, so what stands on the land asks here if it would stand in the
// river. The same sums as the shader's, in its small floats. Pure.

import { CAVE, type World, isWet } from '../world';

const f = Math.fround;
const fract = (x: number): number => f(x - Math.floor(x));
function hash(x: number, y: number): number {
  let [u, v] = [fract(f(x * f(0.1031))), fract(f(y * f(0.103)))];
  const d = f(f(u * f(v + f(33.33))) + f(v * f(u + f(33.33))));
  [u, v] = [f(u + d), f(v + d)];
  return fract(f(f(f(u + v) * u) * f(7.13)));
}
function noise(x: number, y: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [x - i, y - j].map((t) => t * t * t * (t * (t * 6 - 15) + 10)) as [number, number];
  const top = hash(i, j) * (1 - a) + hash(i + 1, j) * a;
  return top * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
function fbm(x: number, y: number): number {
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

/** How much water there is at a place: from 0.3 on it begins, from 0.46 on it is all water. `over`: rooms the river goes on under. */
export function waterNear(o: World, x: number, y: number, over: (room: number) => boolean): number {
  const [cx, cy] = [Math.floor(x - o.x0), Math.floor(y - o.y0)];
  const wet = (i: number, j: number): boolean => {
    const c = Math.min(o.h - 1, Math.max(0, j)) * o.w + Math.min(o.w - 1, Math.max(0, i));
    const r = o.room[c]!;
    return r >= 0 && over(r) ? true : isWet(o.kind[c]!) && !(r >= 0 && o.inside[r] === CAVE);
  };
  let any = false;
  for (let j = -2; j <= 2 && !any; j++) for (let i = -2; i <= 2 && !any; i++) any = wet(cx + i, cy + j);
  if (!any) return 0;
  const u = x - o.x0 + (fbm(x * 1.3, y * 1.3) - 0.5) * 0.85 - 0.5;
  const v = y - o.y0 + (fbm(x * 1.3 + 40, y * 1.3 + 40) - 0.5) * 0.85 - 0.5;
  const [i0, j0] = [Math.floor(u), Math.floor(v)];
  const [wx, wy] = [spline(u - i0), spline(v - j0)];
  let sum = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (wet(i0 + i - 1, j0 + j - 1)) sum += wx[i]! * wy[j]!;
  return sum;
}
