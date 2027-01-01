// The ways up and down as things in the land (../stairs.ts says which, where
// and of what): staircases, ladders, steps in a hill, a tree with a platform;
// and downwards stairwells, hatches, holes, a cave's mouth. What goes down is
// no hole in the ground: its lid is drawn as what an eye would see through it.
//
// For any style of the landscape: `new StairThings(gl, glsl)`, `make`, then
// `draw` with a program that has been given what `glsl` asks for.

import { folkOf, landOf } from '../atlas';
import { type GL, Floats, Mesh, Program } from '../gl';
import { groundless } from './rift';
import { HALF, MADE, type Stair, type Way, stairsOf } from '../stairs';
import { BUILDING, type World, inRock, isWet, OUTSIDE, T, terrainOf } from '../world';
import { CHUNK } from './grow';
import { STUFF } from './dusk/matter';
import { type Rank, STEPS, type Seen, type Trio, joined, trio } from './rank';
import { Shape, type V } from './shapes';

/** What a part is made of; MADE: what the way is made of. */
const Q = { MADE: 0, WOOD: 1, TURF: 2, BARK: 3, LEAF: 4, ROPE: 5, ROCK: 6, FLIGHT: 7, SHAFT: 8, DARK: 9 } as const;
/** Half the size of what one goes down through. */
const [HX, HY] = HALF;
/** Numbers a way: x, y, seed + 2 x its size in hundredths, made + 4 when hidden + 8 of the Elves' pale stone, where (0 open, 1 house, 2 rock), the house it shows in or 0, daylight (a tree: its leaves), goes down. */
const EACH = 8;

/** Steps that rise towards +x; `solid`: down to the ground. */
function flight(s: Shape, n: number, high: number, part: number, solid = true, [y0, y1] = [-HY, HY]): Shape {
  const w = (2 * HX) / n;
  for (let i = 0; i < n; i++) {
    const z = (high * (i + 1)) / n;
    const x = -HX + i * w;
    // Front and back, the tread, the riser; the last one's far side.
    const foot = solid ? -0.12 : z - high / n;
    s.quad([x, y0, foot], [x + w, y0, foot], [x + w, y0, z], [x, y0, z], part).quad([x + w, y1, foot], [x, y1, foot], [x, y1, z], [x + w, y1, z], part);
    s.quad([x - 0.006, y0 - 0.006, z], [x + w, y0 - 0.006, z], [x + w, y1 + 0.006, z], [x - 0.006, y1 + 0.006, z], part).quad([x, y1, z - high / n], [x, y0, z - high / n], [x, y0, z], [x, y1, z], part);
  }
  return s.quad([HX, y0, -0.12], [HX, y1, -0.12], [HX, y1, high], [HX, y0, high], part);
}
/** A slanting bar from a to b, `r` thick. */
function rod(s: Shape, a: V, b: V, r: number, part: number): Shape {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(...d);
  const side: V = Math.abs(d[2]!) > 0.9 * l ? [r, 0, 0] : [(-d[1]! / Math.hypot(d[0]!, d[1]!)) * r, (d[0]! / Math.hypot(d[0]!, d[1]!)) * r, 0];
  const n: V = [(d[1]! * side[2] - d[2]! * side[1]) / l, (d[2]! * side[0] - d[0]! * side[2]) / l, (d[0]! * side[1] - d[1]! * side[0]) / l];
  const at = (p: V, u: number, v: number): V => [p[0] + side[0] * u + n[0] * v, p[1] + side[1] * u + n[1] * v, p[2] + side[2] * u + n[2] * v];
  for (const [u, v, p, q] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]] as const) s.quad(at(a, u, v), at(a, p, q), at(b, p, q), at(b, u, v), part);
  return s;
}
/** A ladder that leans northwards: its foot, its top. */
function ladder(s: Shape, x: number, y0: number, z0: number, y1: number, z1: number, rungs: number, part: number = Q.WOOD, half = 0.05, thick = 0.009): Shape {
  for (const k of [-1, 1]) rod(s, [x + k * half, y0, z0], [x + k * half, y1, z1], thick, part);
  for (let i = 0; i < rungs; i++) {
    const t = (i + 0.7) / rungs;
    const [y, z] = [y0 + (y1 - y0) * t, z0 + (z1 - z0) * t];
    rod(s, [x - half, y, z], [x + half, y, z], thick * 0.8, part);
  }
  return s;
}
/** What is under it is seen through this. */
function lid(s: Shape, part: number, z = 0.014, n = 2, hx = HX, hy = HY): Shape {
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [x0, x1, y0, y1] = [-hx + (2 * hx * i) / n, -hx + (2 * hx * (i + 1)) / n, -hy + (2 * hy * j) / n, -hy + (2 * hy * (j + 1)) / n];
    s.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], part);
  }
  return s;
}
/** Stones on a ring round the opening; those at `gap` (a side: x) are left out. */
function stones(s: Shape, n: number, size: number, seed: number, part: number, gap = 0): Shape {
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.3 * Math.sin(seed + i * 5)) / n) * 2 * Math.PI;
    const [x, y] = [Math.cos(a) * (HX + 0.012), Math.sin(a) * (HY + 0.016)];
    if (gap && x * gap > HX * 0.72) continue;
    const r = size * (0.8 + 0.45 * Math.abs(Math.sin(seed * 3 + i * 7)));
    s.lump([x, y, r * 0.25], [r * 1.25, r, r * (y > 0 ? 1.15 : 0.7)], 0, 0.22, seed + i, part, true);
  }
  return s;
}
/** A kerb round three sides (not towards +x), or all four. */
function kerb(s: Shape, high: number, wide: number, part: number, all = false): Shape {
  s.box(-HX - wide, HX + (all ? wide : 0), HY, HY + wide, -0.12, high, part).box(-HX - wide, HX + (all ? wide : 0), -HY - wide, -HY, -0.12, high, part);
  s.box(-HX - wide, -HX, -HY, HY, -0.12, high, part);
  return all ? s.box(HX, HX + wide, -HY, HY, -0.12, high, part) : s;
}

const dark = (): Float32Array => lid(new Shape(), Q.DARK, 0.03, 1).data;
/** A slope that rises towards +x: a flight of steps from afar. */
const wedge = (high: number, part: number): Float32Array => new Shape().quad([-HX, -HY, 0], [HX, -HY, high], [HX, HY, high], [-HX, HY, 0], part).flat([-HX, -HY, 0], [HX, -HY, 0], [HX, -HY, high], part).data;

/** Every way's shape: near, further off, from afar. */
export function stairShapes(): Readonly<Record<Stair, Trio<Float32Array>>> {
  const S = (): Shape => new Shape();
  // Up.
  const stair = flight(S(), 6, 0.33, Q.MADE);
  for (const x of [-HX + 0.02, 0, HX - 0.015]) stair.box(x - 0.009, x + 0.009, HY - 0.012, HY + 0.006, 0, ((x + HX) / (2 * HX)) * 0.33 + 0.16, Q.MADE);
  rod(stair, [-HX, HY - 0.003, 0.17], [HX, HY - 0.003, 0.5], 0.011, Q.MADE);
  const up = ladder(S(), 0, -0.07, -0.02, 0.075, 0.5, 7);
  // (A crag, wider than it is high, with grass on it: no tower.)
  const cliff = S().lump([0.03, 0.07, 0.08], [0.15, 0.115, 0.41], 1, 0.2, 71, Q.ROCK, true).lump([-0.12, 0.06, 0.02], [0.115, 0.1, 0.25], 1, 0.22, 75, Q.ROCK, true).lump([0.155, 0.07, 0.0], [0.085, 0.09, 0.33], 0, 0.2, 73, Q.ROCK, true);
  cliff.lump([-0.03, -0.05, 0.0], [0.05, 0.035, 0.05], 0, 0.2, 77, Q.ROCK, true).lump([0.05, 0.085, 0.44], [0.095, 0.075, 0.05], 0, 0.15, 72, Q.TURF).lump([-0.12, 0.075, 0.23], [0.075, 0.065, 0.04], 0, 0.15, 74, Q.TURF);
  rod(cliff, [0.03, -0.075, 0.02], [0.03, -0.052, 0.3], 0.009, Q.ROPE);
  rod(cliff, [0.03, -0.052, 0.3], [0.035, 0.0, 0.47], 0.009, Q.ROPE);
  cliff.lump([0.03, -0.078, 0.02], [0.03, 0.022, 0.018], 0, 0.1, 78, Q.ROPE).box(0.02, 0.05, -0.005, 0.02, 0.42, 0.53, Q.WOOD);
  const bank = S().lump([0.075, 0.07, -0.02], [0.17, 0.11, 0.33], 1, 0.08, 61, Q.TURF);
  for (let i = 0; i < 5; i++) {
    const x = -HX + 0.02 + i * 0.047;
    const y = -0.055 + 0.012 * i + 0.012 * Math.sin(i * 2.3);
    bank.box(x - 0.012, x + 0.05, y - 0.05, y + 0.06, -0.12, 0.05 + i * 0.05, Q.MADE);
  }
  const tree = S().stem(0.055, 0.04, 0.72, Q.BARK, 0, 0, 7);
  for (let i = 0; i < 8; i++) {
    // The platform: boards round the trunk, and what it rests on.
    const [a, b] = [(i / 8) * 2 * Math.PI, ((i + 1) / 8) * 2 * Math.PI];
    const p = (t: number, r: number, z: number): V => [Math.cos(t) * r, Math.sin(t) * r, z];
    tree.flat([0, 0, 0.52], p(a, 0.15, 0.52), p(b, 0.15, 0.52), Q.WOOD).quad(p(a, 0.15, 0.49), p(b, 0.15, 0.49), p(b, 0.15, 0.52), p(a, 0.15, 0.52), Q.WOOD);
    if (i % 2) rod(tree, p(a, 0.04, 0.36), p(a, 0.13, 0.5), 0.008, Q.WOOD);
    // (No rail where the ladder comes up.)
    if (i !== 5 && i !== 6) rod(tree, p(a, 0.145, 0.6), p(b, 0.145, 0.6), 0.005, Q.WOOD);
    rod(tree, p(a, 0.145, 0.52), p(a, 0.145, 0.605), 0.005, Q.WOOD);
  }
  ladder(tree, 0, -0.17, -0.02, -0.14, 0.58, 8, Q.WOOD, 0.036, 0.007);
  // (Clumps, like the other crowns; near by the tufts of `bower` in woods.ts lie round them.)
  tree.lump([0.02, 0.03, 0.93], [0.11, 0.105, 0.095], 0, 0.13, 64, Q.LEAF).lump([-0.08, 0.06, 0.84], [0.1, 0.1, 0.085], 0, 0.13, 65, Q.LEAF).lump([0.08, -0.045, 0.85], [0.105, 0.1, 0.085], 0, 0.13, 67, Q.LEAF)
    .lump([0.1, 0.08, 0.77], [0.095, 0.095, 0.08], 0, 0.13, 66, Q.LEAF).lump([-0.05, -0.08, 0.82], [0.085, 0.085, 0.07], 0, 0.13, 68, Q.LEAF);
  const tree2 = S().stem(0.055, 0.045, 0.7, Q.BARK, 0, 0, 4).box(-0.13, 0.13, -0.13, 0.13, 0.49, 0.53, Q.WOOD).lump([0, 0.02, 0.85], [0.18, 0.17, 0.17], 0, 0.12, 64, Q.LEAF);
  ladder(tree2, 0, -0.17, -0.02, -0.14, 0.58, 4, Q.WOOD, 0.036, 0.01);

  // Down.
  const well = lid(S(), Q.FLIGHT);
  kerb(well, 0.022, 0.014, Q.MADE, true);
  for (const x of [-HX, 0, HX]) well.box(x - 0.008, x + 0.008, HY, HY + 0.014, 0, 0.15, Q.WOOD);
  well.box(-HX - 0.012, -HX, -HY - 0.004, -HY + 0.01, 0, 0.15, Q.WOOD);
  rod(well, [-HX, HY + 0.007, 0.15], [HX, HY + 0.007, 0.15], 0.009, Q.WOOD);
  rod(well, [-HX - 0.006, -HY, 0.15], [-HX - 0.006, HY, 0.15], 0.009, Q.WOOD);
  const hatch = lid(S(), Q.SHAFT);
  kerb(hatch, 0.024, 0.018, Q.WOOD, true);
  // Its leaf stands open behind it; the ladder's ends come up.
  hatch.quad([-HX, HY + 0.014, 0.02], [HX, HY + 0.014, 0.02], [HX, HY + 0.05, 0.19], [-HX, HY + 0.05, 0.19], Q.WOOD).quad([HX, HY + 0.034, 0.02], [-HX, HY + 0.034, 0.02], [-HX, HY + 0.068, 0.19], [HX, HY + 0.068, 0.19], Q.WOOD)
    .quad([-HX, HY + 0.05, 0.19], [HX, HY + 0.05, 0.19], [HX, HY + 0.068, 0.19], [-HX, HY + 0.068, 0.19], Q.WOOD);
  for (const z of [0.06, 0.15]) hatch.box(-HX + 0.01, HX - 0.01, HY + 0.008 + z * 0.2, HY + 0.02 + z * 0.2, z - 0.009, z + 0.009, Q.ROPE);
  for (const k of [-1, 1]) rod(hatch, [k * 0.05, HY - 0.008, -0.01], [k * 0.05, HY - 0.002, 0.1], 0.009, Q.WOOD);
  const steps = kerb(lid(S(), Q.FLIGHT), 0.07, 0.034, Q.MADE);
  for (const s of [-1, 1]) steps.box(HX - 0.02, HX + 0.03, s * (HY + 0.017) - 0.024, s * (HY + 0.017) + 0.024, -0.12, 0.11, Q.MADE);
  const pit = stones(lid(S(), Q.FLIGHT), 11, 0.05, 81, Q.ROCK, 1);
  const drop = stones(lid(S(), Q.SHAFT), 11, 0.048, 95, Q.ROCK);
  drop.box(HX - 0.03, HX - 0.008, HY + 0.02, HY + 0.042, -0.05, 0.17, Q.WOOD);
  rod(drop, [HX - 0.02, HY + 0.018, 0.12], [0.02, HY - 0.01, 0.02], 0.007, Q.ROPE);
  // The mouth: a hump of rock whose front is open towards -y.
  const mouth = S();
  const arch = 9;
  const rim = (i: number, r: number, y: number): V => {
    const a = (i / arch) * Math.PI;
    const k = r * (1 + 0.09 * Math.sin(i * 2.7 + 1));
    // (Its front leans back: one looks into it from above.)
    return [Math.cos(a) * k, y + (y < 0 ? 0.12 * Math.sin(a) : 0), Math.max(-0.05, Math.sin(a) * k * 1.12 - (i === 0 || i === arch ? 0.05 : 0))];
  };
  for (let i = 0; i < arch; i++) {
    const [f, g, h, k] = [0.108, 0.155, 0.175, 0.1].map((r, j) => [r, [-0.125, -0.115, 0.03, 0.12][j]!] as const) as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
    mouth.flat([0, -0.1, -0.03], rim(i, 0.112, -0.1), rim(i + 1, 0.112, -0.1), Q.DARK);
    for (const [a, b] of [[f, g], [g, h], [h, k]] as const) mouth.quad(rim(i, a[0], a[1]), rim(i, b[0], b[1]), rim(i + 1, b[0], b[1]), rim(i + 1, a[0], a[1]), Q.ROCK);
    mouth.flat(rim(i, k[0], k[1]), [0, 0.12, -0.05], rim(i + 1, k[0], k[1]), Q.ROCK);
  }
  mouth.lump([-0.14, -0.1, 0.01], [0.045, 0.04, 0.05], 0, 0.2, 84, Q.ROCK, true).lump([0.135, -0.11, 0.0], [0.05, 0.035, 0.04], 0, 0.2, 86, Q.ROCK, true);
  const mouth2 = S();
  for (let i = 0; i < 4; i++) {
    const p = (j: number, r: number, y: number): V => [Math.cos((j / 4) * Math.PI) * r, y + (y < 0 ? 0.12 * Math.sin((j / 4) * Math.PI) : 0), Math.sin((j / 4) * Math.PI) * r * 1.12];
    mouth2.flat([0, -0.1, 0], p(i, 0.105, -0.1), p(i + 1, 0.105, -0.1), Q.DARK).quad(p(i, 0.1, -0.1), p(i, 0.17, 0.03), p(i + 1, 0.17, 0.03), p(i + 1, 0.1, -0.1), Q.ROCK).flat(p(i, 0.17, 0.03), [0, 0.13, 0], p(i + 1, 0.17, 0.03), Q.ROCK);
  }
  const trail = lid(S(), Q.FLIGHT);
  for (const [i, x] of [-0.12, -0.05, 0.03, 0.1].entries()) for (const s of [-1, 1]) trail.lump([x + 0.012 * Math.sin(i * 3 + s), s * (HY + 0.012), 0.012], [0.042, 0.026, 0.034], 0, 0.2, 50 + i * 2 + s, s > 0 ? Q.TURF : Q.ROCK, s < 0);
  trail.lump([-HX - 0.008, 0, 0.012], [0.026, 0.09, 0.036], 0, 0.18, 47, Q.TURF);

  const plain = (part: number, of: number, high: number): Float32Array => kerb(lid(S(), part, 0.02, 1), high, 0.03, of).data;
  return {
    stair: trio(stair.data, flight(S(), 4, 0.33, Q.MADE).data, wedge(0.33, Q.MADE)),
    ladder: trio(up.data, ladder(S(), 0, -0.07, -0.02, 0.075, 0.5, 4, Q.WOOD, 0.055, 0.014).data, wedge(0.33, Q.WOOD)),
    cliff: trio(cliff.data, S().lump([0.03, 0.07, 0.08], [0.16, 0.11, 0.41], 0, 0.2, 71, Q.ROCK, true).lump([-0.12, 0.06, 0.02], [0.115, 0.1, 0.25], 0, 0.2, 75, Q.ROCK, true).lump([0.05, 0.085, 0.44], [0.095, 0.075, 0.05], 0, 0.15, 72, Q.TURF).data, wedge(0.4, Q.ROCK)),
    bank: trio(bank.data, flight(S(), 4, 0.25, Q.MADE).lump([0.08, 0.1, -0.02], [0.17, 0.08, 0.32], 0, 0.08, 61, Q.TURF).data, wedge(0.25, Q.MADE)),
    tree: trio(tree.data, tree2.data, S().box(-0.13, 0.13, -0.13, 0.13, 0.46, 0.53, Q.WOOD).data),
    well: trio(well.data, plain(Q.FLIGHT, Q.MADE, 0.03), dark()), hatch: trio(hatch.data, plain(Q.SHAFT, Q.WOOD, 0.03), dark()), steps: trio(steps.data, plain(Q.FLIGHT, Q.MADE, 0.07), dark()),
    pit: trio(pit.data, plain(Q.FLIGHT, Q.ROCK, 0.05), dark()), drop: trio(drop.data, plain(Q.SHAFT, Q.ROCK, 0.05), dark()), mouth: trio(mouth.data, mouth2.data, mouth2.data), trail: trio(trail.data, plain(Q.FLIGHT, Q.TURF, 0.02), dark()),
  };
}

/** Where a style keeps a way from being seen: the house whose roof is over it (its number), or 0. */
export type Under = (w: Way) => number;

/** What a tree's leaves are like, by its land: 0 green, 1 golden, 2 dark. */
function leaf(o: World, r: number): number {
  const { woods } = landOf(o.atlas, r);
  return woods === 'golden' ? 1 : woods === 'dark' || woods === 'old' || woods === 'ancient' ? 2 : 0;
}

function fair(o: World, r: number): boolean {
  const folk = folkOf(o.atlas, r);
  return folk === 'elves' || folk === 'galadhrim' || landOf(o.atlas, r).walls === 'white stone';
}

/** Is the ground there rock: a knoll in it is of rock too? */
export const rocky = (o: World, r: number): boolean => !inRock(o.inside[r]!) && terrainOf(o, r) === T.MOUNTAINS;
const ROUND = 3;
/** For what grows on a rock in the water: the nearest dry ground, no street, as 1 + (dx + ROUND) + (dy + ROUND) * (2 * ROUND + 1); 0: none so near. */
export function dryBy(o: World, r: number): number {
  const [x, y] = [o.map.x[r]! - o.x0, o.map.y[r]! - o.y0];
  let [best, at] = [Infinity, 0];
  for (let j = -ROUND; j <= ROUND; j++) for (let i = -ROUND; i <= ROUND; i++) {
    const [u, v, far] = [x + i, y + j, i * i + j * j];
    if (far >= best || u < 0 || v < 0 || u >= o.w || v >= o.h) continue;
    const c = v * o.w + u, t = o.room[c]!;
    if (isWet(o.kind[c]!) || (t >= 0 && (o.inside[t] !== OUTSIDE || o.kind[c] === T.CITY || o.kind[c] === T.ROAD || groundless(o, t)))) continue;
    [best, at] = [far, 1 + i + ROUND + (j + ROUND) * (2 * ROUND + 1)];
  }
  return at;
}
/** All ways of a kind, block by block (rank.ts). Not those on other layers or on the water: `skip`; `house`: in the rock, but shown as in a house (a hobbit's hole). */
export function stairLists(o: World, under: Under, skip: (w: Way) => boolean, house: (w: Way) => boolean = () => false): Map<Stair, { data: Float32Array; start: Int32Array }> {
  const cols = Math.ceil(o.w / CHUNK);
  const chunks = cols * Math.ceil(o.h / CHUNK);
  const lists = new Map<Stair, Map<number, Floats>>();
  for (const w of stairsOf(o).all) {
    // (Nor where there is no ground to stand on.)
    if (!w.what || o.map.z[w.room] !== 0 || skip(w) || groundless(o, w.room)) continue;
    const [x, y] = [o.map.x[w.room]!, o.map.y[w.room]!];
    const c = Math.floor((y - o.y0) / CHUNK) * cols + Math.floor((x - o.x0) / CHUNK);
    let of = lists.get(w.what);
    if (!of) lists.set(w.what, (of = new Map()));
    let l = of.get(c);
    if (!l) of.set(c, (l = new Floats()));
    const inside = o.inside[w.room]!;
    l.push(x + w.x, y + w.y, ((x * 7919 + y * 104729) & 255) / 256 + 2 * Math.round(w.size * 100), MADE[w.made] + (w.hidden ? 4 : 0) + (fair(o, w.room) ? 8 : 0), house(w) ? 1 : inRock(inside) ? 2 : inside === BUILDING ? 1 : 0, under(w), w.what === 'tree' ? leaf(o, w.room) : w.sky ? 1 : 0, (w.up ? 0 : 1) + (rocky(o, w.room) ? 2 : 0) + 4 * dryBy(o, w.room));
  }
  const out = new Map<Stair, { data: Float32Array; start: Int32Array }>();
  for (const [what, of] of lists) {
    const start = new Int32Array(chunks + 1);
    for (let c = 0; c < chunks; c++) start[c + 1] = start[c]! + (of.get(c)?.n ?? 0) / EACH;
    const data = new Float32Array(start[chunks]! * EACH);
    for (const [c, l] of of) data.set(l.data, start[c]! * EACH);
    out.set(what, { data, start });
  }
  return out;
}

const VS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec3 aN;
layout(location = 2) in float aPart;
layout(location = 3) in vec4 aI; // x, y, seed, made (+ 4: hidden, + 8: pale)
layout(location = 4) in vec4 aJ; // where, the house it shows in, daylight, goes down (+ 2: on rock, + 4 * dryBy)
uniform mat4 uView;
uniform float uOpen; // the house one is in, or -1
${glsl}
out vec3 vP;
out vec3 vL;
out vec3 vN;
flat out float vPart;
flat out vec4 vHow;
flat out vec4 vAt;
void main() {
  float size = floor(aI.z * 0.5) * 0.01;
  vL = aAt;
  vN = aN;
  vPart = aPart;
  vHow = vec4(aI.w, fract(aI.z), aJ.z, aJ.w);
  vAt = vec4(aI.xy, aJ.x, 0.0);
  vec3 p = vec3(aI.xy + aAt.xy * size, aAt.z * size * risen(aI.xy));
  // In the rock it is there when one is; under a roof only when one is under it.
  float dug = max(uAjar, dugOf(aJ.y));
  if (aJ.x > 1.5) p.z = p.z * dug - 0.4 * (1.0 - dug);
  p.z += groundOf(p.xy).r;
  if (aJ.x < 1.5 && aJ.y > 0.5 && abs(aJ.y - uOpen) > 0.5) p.z = -99.0;
  if (risen(aI.xy) <= 0.0) p.z = -99.0;
  vP = p;
  gl_Position = uView * vec4(p, 1.0);
}`;

const FS = (glsl: string): string => /* glsl */ `#version 300 es
precision highp float;
${glsl}
uniform float uHouses;
in vec3 vP;
in vec3 vL;
in vec3 vN;
flat in float vPart;
uniform sampler2D uPaint;
flat in vec4 vHow; // made (+ 4: hidden, + 8: pale), seed, daylight, goes down (+ 2: on rock, + 4 * dryBy)
flat in vec4 vAt;
out vec4 o;
const vec2 HALF = vec2(${HX}, ${HY});

// Of the same stuffs as the houses (dusk/matter.ts): laid stone, sawn wood, rubble, trodden earth.
vec3 of(int layer, vec3 c, vec3 p, inout vec3 n) {
  vec3 w = abs(n);
  vec2 u = w.z > 0.6 ? p.xy : w.x > w.y ? p.yz : p.xz;
  vec4 t = texture(uStuff, vec3(u * TILE[layer].x + vHow.y, float(layer)));
  vec3 T = w.z > 0.97 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-n.y, n.x, 0.0));
  n = normalize(n + (T * (t.r - 0.5) + cross(n, T) * (t.g - 0.5)) * 1.7 * TILE[layer].y * smoothstep(16.0, 52.0, uPx));
  return c * (0.36 + 0.95 * t.b) * (0.80 + 0.40 * t.a);
}
vec3 made(int m, vec3 q, vec3 g, inout vec3 n) {
  if (m == 0) return of(${STUFF.PLANK}, vec3(0.215, 0.140, 0.080), q, n);
  if (m == 1) return of(${STUFF.ASHLAR}, vHow.x > 7.5 ? vec3(0.50, 0.480, 0.420) : vec3(0.285, 0.268, 0.235), q, n);
  if (m == 2) return of(${STUFF.RUBBLE}, vec3(0.215, 0.200, 0.175), q, n);
  return of(${STUFF.EARTH}, vec3(0.235, 0.185, 0.125), q, n);
}
// What a knoll and the tufts on a rock are of: the ground they rise from, as it is painted just there.
vec3 grown_(bool rocky, vec3 g, inout vec3 n) {
  float up = n.z;
  vec4 c = textureLod(uPaint, (vP.xy - uGrid.xy) / uGrid.zw, 1.5);
  vec3 soil = c.rgb * c.rgb;
  if (c.a > 0.02) {
    // (Out in the water: of the nearest dry ground, or a dull moss.)
    int by = int(vHow.w + 0.5) >> 2;
    vec3 moss = vec3(0.060, 0.070, 0.030);
    if (by > 0) {
      vec4 d = textureLod(uPaint, (floor(vAt.xy) + vec2((by - 1) % 7, (by - 1) / 7) - 2.5 - uGrid.xy) / uGrid.zw, 1.5);
      moss = mix(d.rgb * d.rgb, moss, smoothstep(0.02, 0.2, d.a));
    }
    soil = mix(soil, moss, smoothstep(0.02, 0.2, c.a));
  }
  if (rocky) {
    // Bare rock at its sides, a little of the ground's own colour in it; on top what lies on the ground: earth, or snow.
    float grey = dot(soil, vec3(0.3, 0.59, 0.11));
    vec3 cut = tiled(vec2(vP.x + vP.y, vP.z * 2.0) * 1.9 + vHow.y).rgb;
    n = normalize(n + (cut - 0.5) * vec3(1.5, 1.5, 0.7));
    vec3 rock = (0.55 + 0.9 * cut.b) * of(${STUFF.PLASTER}, mix(vec3(0.150, 0.144, 0.136), vec3(0.235, 0.215, 0.185), g.x) * mix(vec3(1.0), soil / max(grey, 1e-3), 0.45), vP, n);
    return mix(rock, soil * (0.8 + 0.4 * g.x), smoothstep(0.45, 0.8, up + (g.z - 0.5) * 0.3));
  }
  // (As the ground itself is told apart: ground.ts.)
  float ratio = (soil.g - soil.r) / (soil.g + soil.r + 1e-3);
  return ratio > -0.06 ? of(${STUFF.GRASS}, soil * 1.35, vP, n) : of(${STUFF.EARTH}, soil * 1.35, vP, n);
}
// What is seen through a lid at q, along d: a flight that goes down towards -x, or a shaft with a ladder or a rope on its north side.
vec4 within(vec3 q, vec3 d, bool flight, int m) {
  float best = 9.0, light = 0.0;
  d.z = min(d.z, -0.05);
  vec3 at = q, n = vec3(0.0, 0.0, 1.0);
  // Its sides.
  float ty = ((d.y > 0.0 ? HALF.y : -HALF.y) - q.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  float tx = ((d.x > 0.0 ? HALF.x : -HALF.x) - q.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
  float extra = 0.0;
  if (ty < best) { best = ty; n = vec3(0.0, -sign(d.y), 0.0); }
  if (tx < best) { best = tx; n = vec3(-sign(d.x), 0.0, 0.0); if (flight && d.x < 0.0) extra = 1.0; }
  if (flight) {
    float w = HALF.x * 0.4, h = 0.048;
    for (int k = 0; k < 5; k++) {
      float x1 = HALF.x - float(k) * w, z = -float(k + 1) * h;
      float t = (z - q.z) / d.z;
      vec3 p = q + d * t;
      if (t < best && p.x <= x1 && p.x >= x1 - w) { best = t; n = vec3(0.0, 0.0, 1.0); extra = 0.0; }
      t = (x1 - q.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
      p = q + d * t;
      if (t > 0.0 && t < best && p.z <= z + h && p.z >= z) { best = t; n = vec3(-1.0, 0.0, 0.0); extra = 0.0; }
    }
  }
  at = q + d * best;
  if (!flight && n.y < -0.5) {
    // What one climbs by.
    float x = at.x, z = -at.z;
    float ladder = max(step(abs(abs(x) - 0.046), 0.010), step(abs(x), 0.05) * step(abs(fract(z * 17.0) - 0.5), 0.17));
    float rope = step(abs(x + 0.012 * sin(z * 21.0)), 0.011);
    extra = m == 0 || m == 1 ? -ladder : -rope;
  }
  return vec4(at.xy, at.z, extra) + vec4(0.0, 0.0, 0.0, n.z > 0.5 ? 10.0 : n.x < -0.5 ? 20.0 : 0.0);
}

void main() {
  int part = int(vPart + 0.5), m = int(vHow.x + 0.5) & 3;
  bool hidden = (int(vHow.x + 0.5) & 4) != 0, down = (int(vHow.w + 0.5) & 1) != 0, rocky = (int(vHow.w + 0.5) & 2) != 0;
  if (rocky && m == 3 && !down) m = 2; // (its steps are hewn in it)
  vec3 n = normalize(vN), v = normalize(uEye.xyz - vP);
  vec4 g1 = tiled(vP.xy * 2.3 + vP.z * 1.7 + vHow.y), g2 = tiled(vP.xy * 7.0 + vP.zz * 5.0 + vHow.y);
  vec3 g = vec3(mix(g1.b, g2.b, 0.6), g1.b, g2.a);
  vec3 flat_ = n, a = vec3(0.2);
  if (part == 0) a = made(m, vP, g, n);
  float ao = 1.0, glow = 0.0, deep = 0.0;
  if (part == ${Q.WOOD}) a = made(0, vP, g, n) * 0.85;
  else if (part == ${Q.TURF} && vAt.z > 1.5) a = vec3(0.21, 0.195, 0.17) * (0.6 + 0.7 * g.x); // (no grass grows in the rock)
  else if (part == ${Q.TURF}) a = grown_(rocky, g, n);
  else if (part == ${Q.BARK}) a = of(${STUFF.BARK}, vec3(0.125, 0.092, 0.062), vP, n);
  else if (part == ${Q.LEAF}) {
    // (Leaves as on the crowns in ./index.ts.)
    vec3 w = abs(n);
    vec4 l = texture(uStuff, vec3((w.z > 0.5 ? vP.xy : w.x > w.y ? vP.yz : vP.xz) * 2.6 + vHow.y, ${STUFF.LEAF}.0));
    a = (vHow.z > 1.5 ? vec3(0.034, 0.052, 0.034) : vHow.z > 0.5 ? vec3(0.340, 0.200, 0.033) : vec3(0.070, 0.105, 0.028)) * mix(0.45, 1.5, mix(0.58, smoothstep(0.08, 0.72, l.b), smoothstep(16.0, 52.0, uPx)));
    n = normalize(n + vec3((g2.rg - 0.5) * 0.8 + (l.rg - 0.5) * 0.8, 0.0));
    ao = mix(0.5, 1.0, smoothstep(0.7, 1.0, vL.z));
  }
  else if (part == ${Q.ROPE}) a = vec3(0.42, 0.34, 0.20) * (0.7 + 0.5 * step(0.5, fract(vL.z * 40.0 + vL.x * 30.0)));
  else if (part == ${Q.ROCK}) { a = of(${STUFF.PLASTER}, mix(vec3(0.150, 0.144, 0.136), vec3(0.235, 0.215, 0.185), g.b), vP, n) * (0.8 + 0.4 * g.z); ao = 0.6 + 0.4 * smoothstep(0.0, 0.2, vL.z); }
  if (part == ${Q.FLIGHT} || part == ${Q.SHAFT}) {
    bool rough = m >= 2;
    if (rough) {
      // Its edge is broken.
      vec2 e = abs(vL.xy) / HALF;
      if (pow(e.x, 3.5) + pow(e.y, 3.5) > 0.86 + 0.5 * (g2.b - 0.5)) discard;
    }
    vec4 w = within(vec3(vL.xy, 0.0), -v, part == ${Q.FLIGHT}, m);
    float side = floor((w.w + 5.0) / 10.0);
    float extra = w.w - side * 10.0;
    vec3 in_ = side > 1.5 ? vec3(-1.0, 0.0, 0.0) : side > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    a = made(m, w.xyz + vec3(vAt.xy, 0.0), vec3(0.5), in_) * 1.3;
    if (extra < -0.5) a = m == 2 ? vec3(0.44, 0.35, 0.2) : vec3(0.34, 0.21, 0.1);
    // The treads catch the light, one less than the other; all else is dark, and it ends in the dark.
    float fall = m == 3 ? 7.0 : m == 2 ? 13.0 : 9.5;
    deep = exp(w.z * fall) * (side > 1.5 ? 0.42 : side > 0.5 ? 1.25 : extra < -0.5 ? 1.35 : 0.36);
    if (extra > 0.5) deep = m == 3 ? 0.05 : 0.0;
    n = vec3(0.0, 0.0, 1.0);
    ao = deep;
  } else if (part == ${Q.DARK}) {
    // The dark within, a little of its floor and sides at the edge.
    a = made(2, vP, g, n);
    ao = 0.30 * smoothstep(0.045, 0.105, length(vec2(vL.x, max(0.0, vL.z)))) + 0.22 * smoothstep(0.035, -0.01, vL.z) * step(0.5, abs(n.y));
  } else {
    // Each tread is worn pale at its edge; what stands on the ground is darker at its foot.
    if (part == ${Q.MADE} && flat_.z > 0.7) a *= 1.12;
    else a *= mix(0.62, 1.0, smoothstep(-0.02, 0.1, vL.z));
  }
  // A hidden one, violet as everywhere on the map: a runner of cloth on the steps, a tinge in the wood; the rest is what it is.
  if (hidden && part != ${Q.DARK} && part != ${Q.LEAF} && part != ${Q.TURF}) {
    float cloth = part == ${Q.MADE} && !down ? step(abs(vL.y), 0.046) * step(-0.01, vL.z) : part == ${Q.FLIGHT} ? step(abs(vL.y), 0.046) : 0.0;
    vec3 violet = vec3(0.200, 0.096, 0.275) * (0.5 + 1.0 * g2.b) * (part == ${Q.FLIGHT} ? 1.5 : 1.0);
    a = mix(mix(a, vec3(0.23, 0.12, 0.42) * (0.35 + 2.0 * dot(a, vec3(0.33))), part == ${Q.WOOD} || part == ${Q.ROPE} || down ? 0.24 : 0.05), violet, cloth);
  }

  vec3 col;
  bool sunk = part == ${Q.FLIGHT} || part == ${Q.SHAFT} || part == ${Q.DARK};
  if (vAt.z > 1.5) {
    vec3 l = vec3(0.62, 0.68, 0.80) * (0.40 + 0.60 * max(0.0, dot(n, normalize(vec3(-0.35, 0.4, 0.8)))));
    // Daylight falls on what leads out of the rock.
    if (vHow.z > 0.5 && !down) l += (uSkyCol * 2.6 + uSunCol * 0.55) * (0.3 + 0.7 * smoothstep(0.0, 0.35, vL.z)) * (0.35 + 0.65 * max(0.0, n.z));
    col = a * (l + lantern(vP, n)) * ao;
  } else {
    float sh = sunk ? 0.75 : sunAt(vP, flat_) * cloudy(vP.xy);
    if (!sunk) a = whitened(soaked(a, 0.85), n, g1.b * 0.5 + g2.b * 0.3 + 0.2, vAt.z > 0.5 ? 0.0 : 0.95);
    col = lit(a, n, vP, sh, 1.0) * ao + flashed(a, n, vP) * ao;
    // The light of the windows beside it.
    vec2 uv = (vP.xy - uGrid.xy) / uGrid.zw;
    if (vAt.z < 0.5) col += a * WARM * (lamplight(texture(uTouch, uv), uv) * 1.9 * exp(-max(0.0, vL.z) * 2.5) * ao);
    // In a house a lamp hangs in the evening.
    if (vAt.z > 0.5) col += a * ao * vec3(1.5, 0.75, 0.3) * uNow.x * 0.5;
    col = mix(uMist.rgb * 0.16 + col * 0.06, col, vAt.z > 0.5 ? uHouses : uOutside);
  }
  o = vec4(ended(col, vP), 1.0);
}`;

/** What `glsl.fs` must have: LIGHT_GLSL, sunAt, cloudy, tiled, soaked, whitened, flashed and `ended` (the colour as the screen has it, with the mist), DUSK_GLSL (the near view's stuffs, its lamps). `glsl.vs`: groundOf. */
export interface StairGlsl { vs: string; fs: string }

export class StairThings {
  readonly prog: Program;
  /** For the sun's shadows. */
  readonly dark: Program;
  private made = new Map<Stair, { meshes: Trio<Mesh>; start: Int32Array }>();
  constructor(private readonly gl: GL, glsl: StairGlsl) {
    this.prog = new Program(gl, 'stairs', VS(glsl.vs), FS(glsl.fs));
    this.dark = new Program(gl, 'stairs shadows', VS(glsl.vs), '#version 300 es\nprecision mediump float;\nvoid main() {}');
  }
  make(o: World, under: Under, skip: (w: Way) => boolean, house?: (w: Way) => boolean): void {
    this.clear();
    const of = stairShapes();
    for (const [what, { data, start }] of stairLists(o, under, skip, house)) {
      let first: Mesh | null = null;
      const mesh = (d: Float32Array): Mesh => {
        const { data: at, index } = joined(d, 7);
        const m = new Mesh(this.gl, [[0, 3], [1, 3], [2, 1]], at, index, [[3, 4], [4, 4]]);
        if (first) m.like(first);
        else first = m.give(data);
        return m;
      };
      this.made.set(what, { meshes: [mesh(of[what][0]), mesh(of[what][1]), mesh(of[what][2])], start });
    }
  }
  draw(view: Seen, from?: Rank): void {
    for (const { meshes, start } of this.made.values()) view.each(start, STEPS.inside, 1, (rank, first, n) => meshes[rank].draw(first, n), from);
  }
  clear(): void {
    for (const { meshes } of this.made.values()) for (const m of [...meshes].reverse()) m.dispose();
    this.made.clear();
  }
  dispose(): void {
    this.clear();
    this.prog.dispose();
    this.dark.dispose();
  }
}

