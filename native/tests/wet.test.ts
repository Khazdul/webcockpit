// A board's water (land/wet.ts) as what grows there asks for it (land/shore.ts): the shores bend, and a room is still its own kind.
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { readMm2 } from '../../src/map/mm2';
import { LAY, layOf } from '../core/map3d/land/lay';
import { flowOf } from '../core/map3d/land/flow';
import { fbm, hash, noise, waterNear } from '../core/map3d/land/shore';
import { SHORE } from '../core/map3d/land/wet';
import { whole } from '../core/map3d/slow';
import { OUTSIDE, T, type World, isWet, worldOf } from '../core/map3d/world';

let o: World;
let lay: Uint8Array;
beforeAll(async () => {
  o = worldOf(await readMm2(new Uint8Array(readFileSync('public/map/arda.mm2'))));
  lay = whole(layOf(o));
});

it('keeps the middle of a room its own, and most of the rest', () => {
  const known = new Uint8Array(o.w * o.h);
  const mid = (SHORE.from + SHORE.to) / 2;
  let shut = 0;
  const n = { wet: 0, dry: 0, middleDry: 0, middleWet: 0, muchDry: 0, muchWet: 0 };
  for (let c = 0; c < o.w * o.h; c++) {
    const r = o.room[c]!;
    if (r < 0 || o.inside[r] !== OUTSIDE) continue;
    const t = o.map.terrain[r]!, bog = t === T.SHALLOW && lay[c] === LAY.MARSH, wet = isWet(t) && !bog;
    const [x, y] = [o.x0 + (c % o.w), o.y0 + Math.floor(c / o.w)];
    const at = (u: number, v: number): boolean => waterNear(o, x + u, y + v, () => false, known, (q) => lay[q] === LAY.MARSH) > mid;
    const near = [-1, 0, 1].some((j) => [-1, 0, 1].some((i) => isWet(o.kind[c + j * o.w + i] ?? 0)));
    if (!near) continue;
    let much = 0;
    for (let j = 0; j < 10; j++) for (let i = 0; i < 10; i++) if (at((i + 0.5) / 10, (j + 0.5) / 10)) much++;
    n[wet ? 'wet' : 'dry']++;
    // (From one room in the water to the next there is water all the way.)
    for (const [i, j] of [[1, 0], [0, 1]] as const) if (wet && isWet(o.kind[c + i + j * o.w] ?? 0) && o.inside[o.room[c + i + j * o.w] ?? -1] === OUTSIDE && lay[c + i + j * o.w] !== LAY.MARSH && !at(0.5 + i / 2, 0.5 + j / 2)) shut++;
    if (wet) (n.middleDry += at(0.5, 0.5) ? 0 : 1, n.muchDry += much < 60 ? 1 : 0);
    else (n.middleWet += at(0.5, 0.5) ? 1 : 0, n.muchWet += much > 33 ? 1 : 0);
  }
  expect(n.wet).toBeGreaterThan(1500);
  expect(n.middleWet / n.dry).toBeLessThan(0.002);
  expect(n.middleDry / n.wet).toBeLessThan(0.01);
  expect(shut).toBe(0);
  expect(n.muchDry / n.wet).toBeLessThan(0.05);
  expect(n.muchWet / n.dry).toBeLessThan(0.05);
});

// Where one wades (land/wet.ts BED_GLSL `barAt`, the same sums): never all sand, never none.
it('gives every stream that is waded both a bar and more water than that', () => {
  const { data } = whole(flowOf(o));
  const fr = (v: number): number => v - Math.floor(v);
  const hash2 = (x: number, y: number): [number, number] => [hash(x, y), hash(x + 71.7, y + 71.7)];
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const over = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const wades = (x: number, y: number): boolean => { const c = y * o.w + x, r = o.room[c] ?? -1; return o.kind[c] === T.SHALLOW && lay[c] !== LAY.MARSH && (r < 0 || o.inside[r] === OUTSIDE); };
  const wetAt = (x: number, y: number): boolean => { const c = y * o.w + x, r = o.room[c] ?? -1; return x >= 0 && y >= 0 && x < o.w && y < o.h && isWet(o.kind[c]!) && lay[c] !== LAY.MARSH && (r < 0 || o.inside[r] === OUTSIDE); };
  const lone = (x: number, y: number): boolean => !(wetAt(x + 1, y) || wetAt(x - 1, y) || wetAt(x, y + 1) || wetAt(x, y - 1));
  const flowAt = (x: number, y: number, k: number): number => {
    const [u, v] = [x - 0.5, y - 0.5], [i, j] = [Math.floor(u), Math.floor(v)];
    const at = (p: number, q: number): number => data[(Math.min(o.h - 1, Math.max(0, q)) * o.w + Math.min(o.w - 1, Math.max(0, p))) * 4 + k]! / 255;
    return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j) * 2 - 1;
  };
  const barAt = (x: number, y: number): number => {
    const [ax, ay] = [x - o.x0 + (fbm(x * 1.9 + 7, y * 1.9 + 7) - 0.5) * 0.42, y - o.y0 + (fbm(x * 1.9 + 23, y * 1.9 + 23) - 0.5) * 0.42];
    let [wx, wy] = [0, 0];
    for (const i of [-1, 1]) for (const j of [-1, 1]) wx += flowAt(x - o.x0 + 1.1 * i, y - o.y0 + 1.1 * j, 0), wy += flowAt(x - o.x0 + 1.1 * i, y - o.y0 + 1.1 * j, 1);
    wx += 0.25 * Math.cos(x * 0.31 + 2 * Math.sin(y * 0.23)), wy += 0.25 * Math.sin(y * 0.29 + 2 * Math.sin(x * 0.19));
    const n = Math.hypot(wx, wy);
    [wx, wy] = [wx / n, wy / n];
    const lens = (dx: number, dy: number, far: number, wide: number): number => {
      const e = (dx * wx + dy * wy) / far, f = (-dx * wy + dy * wx) / wide / (1 - 0.45 * Math.min(1, Math.max(-1, e)));
      return (1 - Math.hypot(e, f)) * wide;
    };
    let up = -0.5;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const [p, q] = [Math.floor(ax) + i, Math.floor(ay) + j];
      if (!wades(p, q) || lone(p, q)) continue;
      const [h, l] = [hash2(p + 3, q + 3), hash2(p + 19, q + 19)], to = h[0] < 0.5 ? -1 : 1, [dx, dy] = [ax - p - 0.5, ay - q - 0.5];
      const put = (side: number, way: number, far: number, wide: number): number => lens(dx + wy * side - wx * way, dy - wx * side - wy * way, far, wide);
      up = over(up, put(to * mix(0.1, 0.32, l[1]), (h[1] - 0.5) * 0.45, mix(0.36, 0.74, l[0]), mix(0.1, 0.2, h[1])), 0.06);
      if (l[1] > 0.45) up = over(up, put(-to * mix(0.2, 0.38, l[0]), -(h[1] - 0.5) * 0.9, mix(0.22, 0.42, h[0]), 0.085), 0.06);
    }
    return up + (fbm(x * 2.3 + 60, y * 2.3 + 60) - 0.5) * 0.17 + (noise(x * 9, y * 9) - 0.5) * 0.035;
  };
  const dry: number[] = [];
  for (let c = 0; c < o.w * o.h; c++) {
    const [x, y] = [c % o.w, Math.floor(c / o.w)];
    if (o.room[c]! < 0 || !wades(x, y) || lone(x, y)) continue;
    let n = 0;
    for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) if (barAt(o.x0 + x + (i + 0.5) / 12, o.y0 + y + (j + 0.5) / 12) > 0) n++;
    dry.push(n / 144);
  }
  // (A pond of one room is water and nothing else: Bree's.)
  expect(lone(239 - o.x0, -107 - o.y0)).toBe(true);
  dry.sort((a, b) => a - b);
  expect(dry.length).toBeGreaterThan(300);
  expect(dry.at(-1)).toBeLessThan(0.65);
  expect(dry[0]).toBeGreaterThan(0.02);
});

it('takes a stray pool with a stream\'s name for the marsh that it lies in', () => {
  const at = (x: number, y: number): number => lay[(y - o.y0) * o.w + x - o.x0]!;
  const lone = [[478, -78], [481, -78]] as const;
  for (const [x, y] of lone) expect([x, y, o.map.names[o.room[(y - o.y0) * o.w + x - o.x0]!], at(x, y)]).toEqual([x, y, expect.any(String), LAY.MARSH]);
});
