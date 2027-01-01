// What stands in Bree and nowhere else, made by hand, and where it stands.

import { Kit, M, type Model, type V, rand } from '../land/dusk/kit';
import { SPOT } from '../land/dusk/touch';
import { OUTSIDE, SIDE, type World } from '../world';
import { yardModel } from '../land/dusk/yards';
import { BREE_ROOMS } from './bree-rooms';
import { PARTS, fountain, sign } from './bree-pony';
import { STAND, YARDS, still } from './bree-yards';
import type { Hand } from './place';
import { HALF, HEDGE, LAID, LEDGES, OPEN, PIECE, TROD, WALL, WATERWAY, WET, WHOLE, laid, lot, soft, townOf } from './bree-ground';

type Detail = 0 | 1 | 2;

/** The great hedge, a piece of it along x: as wide as a cart, clipped, and round on top. Every piece ends as every other begins. */
const hedge = (seed: number) => (d: Detail): Model => {
  const k = new Kit();
  const half = PIECE * 0.62;
  const n = [7, 4, 2][d]!, m = [9, 6, 4][d]!;
  const next = rand(seed), bump = Array.from({ length: (n + 1) * (m + 1) }, () => next() - 0.5);
  const at = (i: number, j: number): V => {
    const t = (j / m) * Math.PI, end = i === 0 || i === n;
    const [c, s] = [-Math.cos(t), Math.sin(t)];
    // (Nearly a box, with soft shoulders.)
    const r = 1 / (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (1 / 3.4);
    const q = end || d > 1 ? 0 : bump[i * (m + 1) + j]! * (j === 0 || j === m ? 0.3 : 1);
    const w = 1 + 0.17 * q;
    return [((2 * i) / n - 1) * half + (end ? 0 : 0.03 * q), c * r * 0.225 * w * (1 - 0.14 * s), s * r * 0.36 * (1 + 0.15 * q) - (j === 0 || j === m ? 0.12 : 0)];
  };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), M.LEAF, { soft: d ? 0.2 : 0.55 });
  // Shoots that the shears have missed.
  if (d === 0) for (let i = 0; i < 5; i++) { const [p, q, r] = [next(), next(), next()]; k.lump([(p - 0.5) * PIECE, (q - 0.5) * 0.34, 0.345], [0.05 + 0.03 * r, 0.045, 0.03 + 0.02 * q], 0, 0.3, seed * 9 + i, M.LEAF, 0.4); }
  return k.done(d > 0);
};
/** Where it ends (at 0; it comes from -x). */
function end(d: Detail): Model {
  const k = new Kit();
  k.lump([0, 0, 0.13], [0.2, 0.215, 0.235], d > 1 ? 1 : 2, d ? 0.03 : 0.06, 4, M.LEAF, 0.4);
  return k.done(true);
}
/** A post of oak at the end of the hedge, with a stone at its foot and a cap. */
function post(d: Detail): Model {
  const k = new Kit();
  k.box(-0.042, 0.042, -0.042, 0.042, -0.2, 0.52, M.BEAM, 'b');
  if (d < 2) k.box(-0.06, 0.06, -0.06, 0.06, -0.2, 0.06, M.STONE, 'b').box(-0.056, 0.056, -0.056, 0.056, 0.52, 0.545, M.BEAM, '');
  k.lathe(0, 0, [[0.06, 0.545], [0, 0.61]], 4, M.ROOF, 1, Math.PI / 4);
  return k.done(true);
}
/** Where the dike begins: stones and rushes round its end (it goes on along +x). */
function mouth(d: Detail): Model {
  const k = new Kit(), next = rand(8);
  for (let i = 0; i < 9; i += d > 1 ? 3 : 1) { const t = Math.PI * (0.4 + (1.2 * i) / 8), r = 0.024 + 0.02 * next(); k.lump([Math.cos(t) * WET * 1.15, Math.sin(t) * WET * 1.06, 0.004], [r * 1.3, r, r * 0.7], 0, 0.25, i, M.STONE); }
  if (!d) for (let i = 0; i < 7; i++) { const [x, y] = [-0.06 - 0.1 * next(), (next() - 0.5) * 0.2]; k.beam([x, y, 0], [x + 0.02, y + 0.01, 0.12 + 0.05 * next()], 0.007, i % 3 ? M.LEAF : M.HAY, 3); }
  return k.done(true);
}
/** Rock in the hill's side, a piece of it along x: steep to the south (-y), grown over behind. */
const ledge = (seed: number) => (d: Detail): Model => {
  const k = new Kit(), next = rand(seed), n = d > 1 ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const [p, q] = [next(), next()], x = ((i + 0.5) / n - 0.5) * 0.44, r = (0.07 + 0.025 * p) * (4 / n) ** 0.7;
    k.lump([x, 0.03 * (q - 0.5), 0.045], [r, 0.075, 0.075 + 0.045 * q], d ? 0 : 1, 0.3, seed + i, M.STONE, 0.1);
    k.lump([x, 0.085, 0.055], [r * 1.2, 0.09, 0.06 + 0.03 * q], d ? 0 : 1, 0.15, seed + i + 9, M.TURF);
  }
  return k.done(true);
};
/** A flat stone across a path that climbs, along x. */
function step(d: Detail): Model {
  const k = new Kit();
  k.box(-0.15, 0.15, -0.038, 0.038, -0.06, 0.03, M.BLOCK, 'b', d ? 1 : 2);
  return k.done(true);
}

/** A leaf of a gate that hangs at (x, y) and stands open by `a`: boards, or bars of iron. */
function leaf(k: Kit, x: number, a: number, w: number, z1: number, iron: boolean, d: Detail): void {
  k.put(x, 0, 0, a, () => {
    if (d > 1) return void k.box(0, w, -0.012, 0.012, 0.03, z1, iron ? M.IRON : M.DOOR, 'b');
    if (iron) {
      for (const z of [0.035, z1 * 0.55, z1 - 0.03]) k.box(0, w, -0.008, 0.008, z, z + 0.018, M.IRON, '');
      const n = d ? 4 : 7;
      for (let i = 0; i <= n; i++) k.beam([(w * i) / n, 0, 0.03], [(w * i) / n, 0, z1 + (i % 2 ? 0.03 : 0.01)], 0.011, M.IRON, d ? 3 : 4);
      return;
    }
    const n = d ? 2 : 4;
    for (let i = 0; i < n; i++) k.box((w * i) / n + 0.002, (w * (i + 1)) / n - 0.002, -0.011, 0.011, 0.025, z1 - 0.012 * (i % 2), M.DOOR, 'b');
    for (const z of [0.075, z1 - 0.085]) k.box(0, w * 0.86, -0.017, 0.017, z, z + 0.02, M.IRON, '');
  });
}
/** The west gate (its wall lies along x): stakes of oak, two tall posts with a cap each, and two broad leaves that stand open. Nothing goes over the road: it is a way in, from any side. */
function westGate(d: Detail): Model {
  const k = new Kit();
  const post = 0.285, high = 0.68;
  for (const s of [-1, 1]) {
    const n = d > 1 ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const w = 0.40 / n, x = s * (0.33 + (i + 0.5) * w), h = 0.42 - 0.05 * (i / n) + (i % 2 ? 0.016 : 0);
      if (d > 1) { k.box(x - w / 2, x + w / 2, -0.022, 0.022, -0.2, h, M.PLANK, 'b'); continue; }
      k.beam([x, 0, -0.2], [x, 0, h], w * 0.68, M.PLANK, d ? 4 : 6);
      k.lathe(x, 0, [[w * 0.47, h - 0.002], [0, h + 0.05]], d ? 4 : 6, M.PLANK, 0.6);
    }
    if (d < 2) k.box(Math.min(s * 0.3, s * 0.7), Math.max(s * 0.3, s * 0.7), -0.034, 0.034, 0.235, 0.262, M.BEAM, '');
    const x = s * post;
    k.box(x - 0.036, x + 0.036, -0.036, 0.036, -0.25, high, M.BEAM, 'b');
    if (d < 2) k.box(x - 0.05, x + 0.05, -0.05, 0.05, -0.2, 0.05, M.STONE, 'b');
    k.lathe(x, 0, [[0.062, high], [0.07, high + 0.02], [0, high + 0.1]], 4, M.ROOF, 1, Math.PI / 4);
    leaf(k, s * (post - 0.035), s < 0 ? 1.25 : Math.PI - 1.25, 0.235, 0.42, false, d);
  }
  return k.done(d > 0);
}
/** The east gate: piers of stone with a flat arch over them, leaves of iron, and north of it (+x) the round tower. */
function eastGate(d: Detail): Model {
  const k = new Kit();
  const top = 0.42;
  for (const s of [-1, 1]) {
    const x = s * 0.27;
    k.box(x - 0.055, x + 0.055, -0.065, 0.065, -0.25, top, M.STONE, 'b', d ? 1 : 3);
    k.box(x - 0.07, x + 0.07, -0.08, 0.08, top, top + 0.032, M.BLOCK, '');
    if (d < 2) k.lump([x, 0, top + 0.062], [0.036, 0.036, 0.036], 1, 0.0, 3, M.BLOCK, 0.2);
    k.box(Math.min(x + s * 0.05, s * 0.56), Math.max(x + s * 0.05, s * 0.56), -0.042, 0.042, -0.25, 0.32, M.STONE, 'b', d ? 1 : 3);
    k.box(Math.min(x + s * 0.05, s * 0.56), Math.max(x + s * 0.05, s * 0.56), -0.054, 0.054, 0.32, 0.342, M.BLOCK, '');
    leaf(k, s * 0.212, s < 0 ? 0.42 : Math.PI - 0.42, 0.2, 0.31, true, d);
  }
  const n = [16, 10, 7][d]!, [x, y, r] = [0.47, 0.06, 0.15];
  k.lathe(x, y, [[r * 1.12, -0.25], [r * 1.08, 0.05], [r, 0.09], [r * 0.95, 0.66], [r * 1.16, 0.7], [r * 1.16, 0.765], [r * 1.05, 0.765]], n, M.STONE, 0.6);
  k.lathe(x, y, [[r * 1.3, 0.75], [r * 0.7, 0.92], [0, 1.12]], n, M.ROOF, 0.5);
  if (d < 2) {
    k.lathe(x, y, [[0.012, 1.1], [0.004, 1.19]], 5, M.IRON, 0.4);
    // Slits that look both ways along the road.
    for (const t of [0, Math.PI, Math.PI / 2]) k.put(x, y, 0, t, () => { k.quad([-0.017, -r - 0.004, 0.44], [0.017, -r - 0.004, 0.44], [0.017, -r - 0.004, 0.55], [-0.017, -r - 0.004, 0.55], M.WINDOW, { unit: true }).gleam(0, -r - 0.01, 0.5, 0.07); });
  }
  return k.done(d > 0);
}
/** The wall on both sides of it, along x. */
function wall(d: Detail): Model {
  const k = new Kit();
  k.box(-0.26, 0.26, -0.04, 0.04, -0.25, 0.32, M.STONE, 'b', d ? 1 : 3).box(-0.262, 0.262, -0.052, 0.052, 0.32, 0.342, M.BLOCK, '');
  return k.done(d > 0);
}

/** White stones along a lane of gravel: its edge lies along x. */
function stones(d: Detail): Model {
  const k = new Kit();
  const next = rand(21), n = d > 1 ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const [p, q] = [next(), next()], x = (i + 0.5) / n - 0.5 + 0.03 * (p - 0.5), r = (d > 1 ? 0.045 : 0.03) + 0.008 * q;
    k.lump([x, 0.012 * (q - 0.5), 0.006], [r, r * 0.8, r * 0.72], d ? 0 : 1, 0.12, i + 3, M.PALE, 0.4);
  }
  return k.done(true);
}
const lamp = (d: Detail): Model => yardModel('lamp', d === 0);

export const MODELS: Readonly<Record<string, (d: Detail) => Model>> = { hedge1: hedge(3), hedge2: hedge(8), hedge3: hedge(15), end, post, mouth, step, ledge1: ledge(4), ledge2: ledge(17), stones, lamp, fountain, sign, westGate, eastGate, wall, ...YARDS, ...Object.fromEntries(PARTS.map((p) => [p.name, p.make])) };

/** Slates (land/dusk/glsl.ts SKINS). */
const SLATE = 1;

/** Its ends: by the last tower, at the wall, and on both sides of the west gate. */
const ENDS = [[242.45, -97.02, -Math.PI / 2], [240.94, -102.36, 0], [230.92, -98.32, 0], [230.92, -96.68, 0], [229.35, -98.32, 0], [229.35, -96.68, 0]] as const;

export function builds(o: World, hand: Hand): void {
  if (!townOf(o.map)) return;
  HEDGE.forEach(({ x, y, turn }, i) => {
    hand.add(`hedge${1 + (i % 3)}`, x, y, turn + (i % 2 ? Math.PI : 0), 'lies', { size: 1, high: 0.94 + 0.12 * lot(i, 0, 1), seed: 0.3 + 0.012 * lot(i, 0, 2) });
    // (Where it bends sharply the corner is filled.)
    const b = HEDGE[i + 1];
    if (b && Math.hypot(b.x - x, b.y - y) < PIECE * 1.3 && Math.abs(Math.sin(b.turn - turn)) > 0.3) hand.add('end', (x + b.x) / 2, (y + b.y) / 2, turn, 'lies', { size: 0.98, seed: 0.3 });
    hand.spot(x, y, turn, PIECE * 0.5, 0.2, SPOT.BOX, 0.75);
  });
  for (const [x, y, turn] of ENDS) hand.add('end', x, y, turn, 'lies', { seed: 0.3 });
  for (const s of [-1, 1]) hand.add('post', OPEN.x, OPEN.y + s * OPEN.half, 0, 'stands', { seed: 0.3 });
  hand.add('mouth', WATERWAY[0]!.x, WATERWAY[0]!.y, WATERWAY[0]!.turn, 'lies', { seed: 0.3 });
  for (const line of LEDGES) soft(line, 0.4).forEach(({ x, y, turn }, i) => hand.add(`ledge${1 + (i % 2)}`, x, y, turn, 'lies', { size: 0.85 + 0.35 * lot(i, y, 6), seed: 0.3 }));
  // Stone steps where the ways up the hill leave the town.
  for (const line of TROD.slice(0, 2)) for (const { x, y, turn } of soft(line, 0.3)) hand.add('step', x, y, turn + Math.PI / 2 + 0.12 * Math.sin(y * 9), 'lies', { seed: 0.3 });
  streets(o, hand);
  // The square before the Pony: its fountain, and the sign beside the door.
  hand.add('fountain', 237.27, -96.73, 0, 'stands');
  hand.spot(237.27, -96.73, 0, 0.36, 0.36, SPOT.ROUND, 0.8);
  hand.add('sign', SIGN.x, SIGN.y, Math.PI, 'stands', { seed: 1, size: SIGN.size, high: SIGN.size });
  hand.spot(SIGN.x, SIGN.y + 0.1, 0, 1.25, 1.25, SPOT.GLOW, 0.95, 1);
  for (const [from, to] of WALL.runs) {
    const n = Math.round((to - from) / 0.5);
    for (let i = 0; i < n; i++) hand.add('wall', WALL.x, from + ((i + 0.5) * (to - from)) / n, Math.PI / 2, 'lies', { skin: SLATE });
    hand.spot(WALL.x, (from + to) / 2, Math.PI / 2, (to - from) / 2, 0.04, SPOT.BOX, 0.7);
  }
}

/** The Pony's sign: on its own post on the far side of the street, where neither the inn's icons nor its roof have it. */
const SIGN = { x: 236.86, y: -96.9, size: 1.75 } as const;
/** The square before the Pony, where its sign hangs on the lamp by the fountain. */
const SQUARE = 117078;
const [DX, DY] = [[0, 0, 1, -1], [1, -1, 0, 0]] as const;
/** The floors of its streets, and what stands along them. */
function streets(o: World, hand: Hand): void {
  const { map } = o;
  const at = (x: number, y: number): number => o.room[(y - o.y0) * o.w + x - o.x0] ?? -1;
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    const ext = map.extId[r]!, mark = laid(ext), of = mark & 15;
    const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
    const ways = [0, 1, 2, 3].map((d) => (o.side[r * 4 + d]! & 7) !== SIDE.WALL);
    const half = HALF[of] ?? 0;
    const house = (d: number): boolean => { const q = at(map.x[r]! + DX[d]!, map.y[r]! + DY[d]!); return q >= 0 && o.inside[q] !== OUTSIDE; };
    if (of === LAID.PAVING || of === LAID.SLABS || of === LAID.BRICK || of === LAID.COBBLES) {
      const flags = of === LAID.COBBLES ? 0 : 1;
      const pave = (px: number, py: number, a: number, b: number): void => hand.spot(px, py, 0, a, b, SPOT.PAVED, 1, flags);
      if (mark >= WHOLE) pave(x, y, 0.66, 0.66);
      else {
        pave(x, y, half * 1.16, half * 1.16);
        for (let d = 0; d < 4; d++) if (ways[d]) {
          const w = (house(d) ? 0.16 : half) * 1.16;
          pave(x + DX[d]! * 0.33, y + DY[d]! * 0.33, DX[d] ? 0.37 : w, DY[d] ? 0.37 : w);
        }
      }
    }
    if (of === LAID.GRAVEL && (mark < WHOLE || ext === 117728)) for (let d = 0; d < 4; d++) {
      // (Where the lane goes on there are none; there its sides have them.)
      if (!ways[d]) hand.add('stones', x + DX[d]! * half, y + DY[d]! * half, DX[d] ? Math.PI / 2 : 0, 'lies', { size: half * 2 });
    }
    for (const [what, room, dx, dy, turn, how = 'stands', size = 1] of STAND) if (room === ext) {
      hand.add(what, x + dx, y + dy, turn, how, { size, seed: what === 'graves' || what === 'coals' ? 1 : 0.3 });
      if (what === 'pen' || what === 'logs' || what === 'fountain') hand.spot(x + dx, y + dy, turn, 0.4, 0.24, SPOT.ROUND, 0.6);
      if (what === 'graves') for (const [a, b] of [[-0.29, -0.14], [0.16, -0.46]] as const) hand.spot(x + a, y + b, 0, 0.3, 0.3, SPOT.GLOW, 0.5, 1);
      if (what === 'coals') hand.spot(x + dx, y + dy, 0, 0.55, 0.55, SPOT.GLOW, 0.6, 1);
    }
    if (ext === SQUARE) continue;
    if (BREE_ROOMS.get(ext)?.[2] === 'lamp' || ext === 117724) {
      // (In the north, where it hides nothing of the street; on the side that has no door.)
      const s = !ways[3] || (ways[2] && lot(x, y, 5) < 0.5) ? -1 : 1;
      const [lx, ly] = [x + s * 0.43, y + 0.42];
      hand.add('lamp', lx, ly, s < 0 ? Math.PI * 0.25 : Math.PI * 0.75, 'stands', { seed: 1 });
      hand.spot(lx - s * 0.08, ly - 0.08, 0, 0.95, 0.95, SPOT.GLOW, 0.8, 1);
    }
  }
}

/** The gates of the town, where the Landscape would put gates like any other. */
export function instead(o: World, key: string, x: number, y: number): string {
  if (!townOf(o.map)) return key;
  if (key.startsWith('yard:gate')) {
    if (x === WALL.x && y === -100.5) return 'own:bree:eastGate';
    if (x === 231 && y === -97.5) return 'own:bree:westGate';
  }
  if (key === 'home:hut' && x === 236.5 && y === -87.5) return 'own:bree:dark1';
  if (key === 'home:hut:2' && x === 232.5 && y === -106.5) return 'own:bree:dark2';
  // The Pony is one house, in the place of what would be five roofs.
  if (PONY.test(key) && (y < -95.4 ? y > -95.6 && x > 235 && x < 238 : y < -94.4 && x > 236 && x < 238)) {
    const part = key.startsWith('hall') && PARTS.find((p) => p.x === x && p.y === y);
    return part ? `own:bree:${part.name}` : '';
  }
  return key;
}
const PONY = /^(hall|fill|porch|inn|stack|valley|tip)(On)?:/;
