// What a room over open land stands on (aloft.ts): a hill or a crag that comes
// up out of the ground, a hollow in one that is seen from above, a hut on its
// footing, a lookout on its posts, a stump of a tower, a wet shelf in a
// waterfall. z = 0 is what one stands on; what lies BODY below it, or deeper, is
// the ground, wherever that is under each corner (glsl.ts, uDrape 3). Pure.

import { Kit, M, type Model, type V, rand } from './kit';
import { sheet } from './bridges';

export const BODIES = ['hill', 'crag', 'hollow', 'spout', 'hut', 'ruined', 'post', 'tower'] as const;
export type Body = (typeof BODIES)[number];
export const isBody = (what: string): what is Body => (BODIES as readonly string[]).includes(what);
/** So far under the floor the ground is in a model. */
export const BODY = 0.4;
const DEEP = -BODY;
type Detail = 0 | 1 | 2;

/** N S E W, bits of `joined`: the room there is on the same body, which goes on straight to it. */
const E_ = 4, W_ = 8, N_ = 1, S_ = 2;
/** A ring round a room, out to `r`, that is open where the body goes on. */
function around(a: number, r: number, joined: number): readonly [number, number] {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  let [x, y] = [c * r, s * r];
  const ew = c > 0 ? joined & E_ : joined & W_, ns = s > 0 ? joined & N_ : joined & S_;
  // (A quarter that is joined on one side is a box there: out to the border, and as wide as the body.)
  if (ew) { x = Math.sign(c) * Math.min(0.5, Math.abs(c) * 1.2); if (!ns) y = Math.sign(s) * r * Math.min(1, Math.abs(s) * 1.7); }
  if (ns) { y = Math.sign(s) * Math.min(0.5, Math.abs(s) * 1.2); if (!ew) x = Math.sign(c) * r * Math.min(1, Math.abs(c) * 1.7); }
  return [x, y];
}

/** `stony`: it is stone that one stands on, not turf. `v`: two shapes of each. */
export function bodyModel(what: Body, stony: boolean, joined: number, v: number, d: Detail): Model {
  const k = new Kit();
  k.foot = [0, 0];
  if (what === 'hut' || what === 'ruined') return hut(k, what === 'ruined', d);
  if (what === 'post') return post(k, d);
  if (what === 'tower') return tower(k, d);
  return rock(k, what, stony, joined, v, d);
}

/** Its sides go out all the way down: nothing of it is wider above than below. */
const SIDES: Readonly<Record<'hill' | 'crag' | 'hollow' | 'spout', readonly (readonly [number, number])[]>> = {
  hill: [[0.4, 0], [0.47, -0.05], [0.56, -0.17], [0.64, -0.29], [0.74, DEEP]],
  crag: [[0.4, 0], [0.47, -0.05], [0.5, -0.17], [0.57, -0.23], [0.61, -0.33], [0.71, DEEP]],
  hollow: [[0.42, 0], [0.55, 0.0], [0.6, -0.14], [0.65, -0.27], [0.75, DEEP]],
  spout: [[0.4, 0], [0.46, -0.05], [0.5, -0.17], [0.57, -0.24], [0.68, DEEP]],
};
function rock(k: Kit, what: keyof typeof SIDES, stony: boolean, joined: number, v: number, d: Detail): Model {
  const [wet, soft] = [what === 'spout', what === 'hill'];
  const next = rand((wet ? 23 : soft ? 37 : 11) + v * 101);
  const side = soft ? M.TURF : wet ? M.WET : M.ROCK;
  const top = what === 'hollow' || wet ? M.WET : stony ? M.ROCK : M.TURF;
  const rings = d > 1 ? [SIDES[what][0]!, SIDES[what].at(-1)!] : SIDES[what];
  const n = [soft ? 24 : 16, 12, 7][d]!;
  // Stones, each half in what it lies on. (Made higher up and lowered: a lump leaves out what is under the ground.)
  const stone = (x: number, y: number, z: number, r: number, h: number, seed: number, of: number = wet ? M.WET : M.ROCK): Kit => k.lump([x, y, z + 1], [r, r * 0.85, h], d ? 0 : 1, 0.2, seed, of, of === M.LEAF ? 0.3 : 0.85);
  const free = (x: number, y: number): boolean => !(x > 0.3 && joined & E_) && !(x < -0.3 && joined & W_) && !(y > 0.3 && joined & N_) && !(y < -0.3 && joined & S_);
  const put = (x: number, y: number, z: number, r: number, h: number, seed: number, of?: number): void => { if (free(x, y)) stone(x, y, z, r, h, seed, of); };
  if (what === 'hollow') {
    // The rock goes up round it, and is open towards -y.
    const m = d > 1 ? 5 : 9;
    for (let i = 0; i < m; i++) { const a = -0.24 * Math.PI + (i / (m - 1)) * 1.48 * Math.PI; const h = 0.13 + 0.12 * Math.max(0, Math.sin(a)) + 0.04 * next(); put(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.01, d > 1 ? 0.25 : 0.205, h, i + 3 + v); }
  } else if (soft) {
    if (d < 2) for (const [x, y, z, r] of [[-0.55, -0.18, -0.2, 0.07], [0.43, -0.38, -0.2, 0.08], [0.56, 0.2, -0.2, 0.06], [-0.3, 0.42, -0.03, 0.06]] as const) put(v ? -x : x, y, z, r, r * 0.8, Math.round(r * 100));
    if (d < 2 && stony) for (const [x, y, r] of [[-0.36, 0.26, 0.09], [0.34, 0.31, 0.11], [0.42, 0.12, 0.06], [-0.4, -0.2, 0.05]] as const) put(v ? -x : x, y, 0, r, r * 0.9, Math.round(r * 300));
  } else {
    // Low rocks behind, that stand well in over the foot.
    for (const [x, y, r, h] of wet ? [[-0.36, 0.3, 0.14, 0.2], [0.37, 0.28, 0.13, 0.17]] as const : [[-0.3, 0.3, 0.13, 0.13], [0.03, 0.4, 0.14, 0.17], [0.33, 0.28, 0.11, 0.1]] as const) put(v ? -x : x, y, -0.02, r, h, Math.round(r * 100));
  }
  // What has come off it lies round its foot.
  if (d < 2 && !soft) for (let i = 0; i < (d ? 6 : 12); i++) {
    const [t, q] = [(i / (d ? 6 : 12)) * 2 * Math.PI + 0.4 * next(), 0.045 + 0.055 * next()];
    if (!wet || Math.abs(Math.cos(t)) > 0.5) put(Math.cos(t) * (0.68 + 0.09 * next()), Math.sin(t) * (0.68 + 0.09 * next()), DEEP + 0.01, q, q * 1.2, i + 60);
  }
  if (!d && !wet && what !== 'hollow') for (const [x, y, z, r] of [[-0.52, 0.12, -0.12, 0.07], [0.54, -0.1, -0.15, 0.075], [-0.14, -0.55, -0.16, 0.06], [0.2, -0.64, -0.28, 0.07]] as const) put(v ? -x : x, y, z, r, r * 0.7, Math.round(x * 90 + 150), M.LEAF);
  k.warp((p) => [p[0], p[1], p[2] - 1]);
  const out = Array.from({ length: n }, () => (soft ? 0.95 + 0.1 * next() : 0.9 + 0.2 * next()));
  const at = (i: number, j: number): V => {
    const [r, z] = rings[j]!;
    const w = joined ? 1 : out[(i + (soft ? 0 : j * 3)) % n]!;
    const [x, y] = around(((i % n) / n) * 2 * Math.PI, r * w, joined);
    return [x, y, z + (j && j + 1 < rings.length && !soft ? 0.04 * (next2(i, j) - 0.5) : 0)];
  };
  const next2 = (i: number, j: number): number => { const s = Math.sin((i % n) * 12.9 + j * 78.2 + v * 3.1) * 437.5; return s - Math.floor(s); };
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i, 0), at(i + 1, 0)];
    k.tri([0, 0, 0.004], a, b, top, undefined, 0.6);
    // (Between two rooms of one body there is no side.)
    const c = at(i, rings.length - 1), e = at(i + 1, rings.length - 1);
    if ([0, 1].some((q) => Math.abs(c[q]!) > 0.499 && Math.abs(c[q]!) < 0.501 && Math.abs(c[q]! - e[q]!) < 1e-6 && joined)) continue;
    for (let j = 0; j + 1 < rings.length; j++) k.quad(at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j), side, { soft: soft ? -1 : 0.35 });
  }
  if (wet) {
    // The water: down from above between the rocks behind, over the shelf's edge and on down.
    const curtain = (x: number, w: number, line: readonly (readonly [number, number])[]): void => sheet(k, [8, 4, 2][d]!, line, 1, (q, j) => [x + (q - 0.5) * w, line[j]![0] + 0.03 * Math.cos((q - 0.5) * 5), line[j]![1]], []);
    curtain(0, 0.4, [[0.34, 0.012], [-0.38, 0.014], [-0.49, -0.04], [-0.57, -0.17], [-0.65, -0.27], [-0.72, DEEP]]);
  }
  return k.done(d > 1, BODY);
}

/** Four walls that are cut as a house's are, on a footing of stones; the way in is towards -y. */
function hut(k: Kit, ruined: boolean, d: Detail): Model {
  const [w, t] = [0.45, 0.05];
  k.box(-w - 0.02, w + 0.02, -w - 0.02, w + 0.02, DEEP, -0.03, M.STONE, 'bt', d ? 1 : 3);
  k.box(-w - 0.02, w + 0.02, -w - 0.02, w + 0.02, -0.03, 0, ruined ? M.FLAG : M.PLANK, 'b');
  const next = rand(ruined ? 5 : 9);
  // N, E, W whole, S on both sides of the way in.
  const walls: readonly (readonly [number, number, number, number])[] = [[-w, w, w - t, w], [w - t, w, -w, w], [-w, -w + t, -w, w], [-w, -0.16, -w, -w + t], [0.16, w, -w, -w + t]];
  for (const [x0, x1, y0, y1] of walls) {
    const along = x1 - x0 > y1 - y0;
    if (ruined) {
      const n = d ? 2 : 4;
      for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n]; k.box(along ? x0 + (x1 - x0) * a : x0, along ? x0 + (x1 - x0) * b : x1, along ? y0 : y0 + (y1 - y0) * a, along ? y1 : y0 + (y1 - y0) * b, 0, 0.05 + 0.15 * next(), M.STONE, 'b'); }
    } else if (d) k.box(x0, x1, y0, y1, 0, 0.17, M.PLANK, 'b');
    else for (let i = 0; i < 3; i++) { const z = 0.03 + i * 0.055; k.beam(along ? [x0 - 0.02, (y0 + y1) / 2, z] : [(x0 + x1) / 2, y0 - 0.02, z], along ? [x1 + (x1 === w ? 0.02 : 0), (y0 + y1) / 2, z] : [(x0 + x1) / 2, y1 + 0.02, z], 0.058, M.BARK, 6); }
  }
  if (!d && !ruined) for (const s of [-1, 1]) k.box(s * 0.17 - 0.02, s * 0.17 + 0.02, -w - 0.005, -w + t + 0.005, 0, 0.2, M.BEAM, 'b');
  return k.done(d > 0, BODY);
}
/** A lookout: planks on four posts that stand wide, braced, with a rail and a ladder. */
function post(k: Kit, d: Detail): Model {
  const [w, b] = [0.41, 0.56];
  const n = d ? 3 : 8;
  for (let i = 0; i < n; i++) k.box(-w + (2 * w * i) / n, -w + (2 * w * (i + (d ? 1 : 0.93))) / n, -w, w, -0.03, 0, M.PLANK, '');
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  c.forEach(([x, y], i) => {
    const [x1, y1] = c[(i + 1) % 4]!;
    k.beam([x * b, y * b, DEEP], [x * w, y * w, 0.02], 0.045, M.BEAM, d ? 4 : 6).beam([x * w, y * w, 0], [x * w, y * w, 0.17], 0.032, M.BEAM);
    if (d > 1) return;
    k.beam([x * b * 0.99, y * b * 0.99, DEEP + 0.05], [x1 * w * 1.02, y1 * w * 1.02, -0.05], 0.022, M.BEAM).beam([x1 * b * 0.99, y1 * b * 0.99, DEEP + 0.05], [x * w * 1.02, y * w * 1.02, -0.05], 0.022, M.BEAM);
    // (The rail is open where the ladder comes up.)
    for (const z of [0.09, 0.165]) if (i) k.beam([x * w, y * w, z], [x1 * w, y1 * w, z], 0.017, M.PLANK);
    else for (const s of [-1, 1]) k.beam([s * w, -w, z], [s * 0.13, -w, z], 0.017, M.PLANK);
  });
  if (d > 1) return k.done(true, BODY);
  for (const s of [-1, 1]) k.beam([s * 0.09, -0.66, DEEP], [s * 0.09, -w - 0.01, 0.12], 0.02, M.BEAM);
  for (let i = 1; i < 6; i++) { const t = i / 6; k.beam([-0.09, -0.66 + 0.24 * t, DEEP + 0.5 * t], [0.09, -0.66 + 0.24 * t, DEEP + 0.5 * t], 0.013, M.PLANK); }
  return k.done(d > 0, BODY);
}
/** What is left of a round tower: courses of stone, wider below, a parapet with gaps. */
function tower(k: Kit, d: Detail): Model {
  const n = [18, 10, 7][d]!;
  k.lathe(0, 0, [[0.58, DEEP], [0.52, -0.3], [0.49, -0.12], [0.485, 0]], n, M.BLOCK, 0.3).lathe(0, 0, [[0.485, 0], [0, 0.001]], n, M.FLAG, 1);
  const next = rand(31);
  const ring = (i: number, r: number, z: number): V => [Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r, z];
  for (let i = 0; i < n; i++) {
    const h = next() < 0.25 ? 0.03 : 0.08 + 0.13 * next();
    const [a, b, c, e] = [ring(i, 0.485, 0), ring(i + 1, 0.485, 0), ring(i + 1, 0.42, 0), ring(i, 0.42, 0)];
    const up = (p: V): V => [p[0], p[1], h];
    k.quad(a, b, up(b), up(a), M.BLOCK).quad(c, e, up(e), up(c), M.BLOCK).quad(up(a), up(b), up(c), up(e), M.BLOCK).quad(b, c, up(c), up(b), M.BLOCK).quad(e, a, up(a), up(e), M.BLOCK);
  }
  if (!d) for (const [x, y, r] of [[-0.2, 0.24, 0.05], [0.26, 0.1, 0.04]] as const) k.box(x - r, x + r, y - r * 0.7, y + r * 0.7, 0, r, M.BLOCK, 'b');
  return k.done(d > 0, BODY);
}
