// What stands where in the landscape: trees, bushes, rocks, houses, walls and
// doors, worked out of the world, the same every time. Pure; a row of the map
// at a time (`Grown.step`), as it is made while the flat map shows.
//
// The rule of the map comes first: a room's middle and its ways out stay
// open, and what hides nothing stands at its corners and closed sides.

import { DIR_COUNT, DOOR_FLAG } from '../../../../src/map/model';
import { LANDS, folkOf } from '../atlas';
import { Floats } from '../gl';
import { type Slow, whole } from '../slow';
import { BUILDING, CAVE, HALL, NEXT, OUTSIDE, SIDE, T, type World, inRock, isWet } from '../world';
import { waterNear } from './shore';
import { MOUND } from '../earth';
import { onStairs, stairsOf } from '../stairs';
import { TURN, doorOf, pillarsOf, smial } from './hall';
import { type Bridge, DX, DY, boatAt, bridgeAt, ferryAt } from './crossing';

/** One thing: x, y, turned (radians), size along x, y and z, tone (TONES + 0..0.99), group (houses). */
export const EACH = 8;
export const CHUNK = 16;

export const TONE = {
  oak: 0, beech: 1, pine: 2, spruce: 3, birch: 4, mirk: 5, gold: 6, bush: 7, heather: 8, rock: 9, dark: 10,
  plaster: 11, timber: 12, stone: 13, dry: 14, cave: 15, tunnel: 16, wood: 17, secret: 18, white: 19, hewn: 20, pillar: 21, clay: 22, turf: 23, door: 24, blue: 25,
} as const;

export const KINDS = ['oak', 'pine', 'birch', 'gnarl', 'bush', 'rock', 'house', 'wall', 'crag', 'door', 'slab', 'bridge', 'arches', 'planks', 'boat', 'ferry', 'hewn', 'pillar', 'mound', 'hole'] as const;
export type Kind = (typeof KINDS)[number];

const mix32 = (a: number): number => {
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39);
  return (a ^ (a >>> 15)) >>> 0;
};
/** 0..1, for a cell and a number. */
export const chance = (x: number, y: number, k: number): number => mix32(Math.imul(x + 4096, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(k + 1, 83492791)) / 4294967296;

/** What grows in a wood by the words of its rooms: 0 mixed, 1 needles, 2 birches. (The old, the dark and the golden woods are lands: atlas.ts.) */
const WOODS: readonly (readonly [RegExp, number])[] = [
  [/\b(pines?|firs?|spruces?|larch\w*|conifer\w*|evergreens?|needles)\b/i, 1],
  [/\b(birch\w*|aspens?|poplars?|willows?|alders?)\b/i, 2],
];

/** The wood of each block of 6 x 6 cells, by the rooms' own words, spread to those without. */
function* woods(o: World): Slow<{ of: Uint8Array; w: number }> {
  const w = Math.ceil(o.w / 6);
  const h = Math.ceil(o.h / 6);
  const votes = new Float32Array(w * h * 3);
  const { map } = o;
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 256 === 0) yield;
    if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    const b = Math.floor((map.y[r]! - o.y0) / 6) * w + Math.floor((map.x[r]! - o.x0) / 6);
    let wood = WOODS.find(([re]) => re.test(map.names[r]!));
    let much = 4;
    if (!wood && map.terrain[r] === T.FOREST) [wood, much] = [WOODS.find(([re]) => re.test(map.descs[r]!)), 1];
    if (wood) votes[b * 3 + wood[1]]! += much;
    else if (map.terrain[r] === T.FOREST) votes[b * 3]! += 0.5;
  }
  for (let s = 0; s < 8; s++) {
    yield;
    const was = votes.slice();
    for (let b = 0; b < w * h; b++) {
      for (let k = 0; k < 3; k++) {
        const x = b % w;
        const sum = (x > 0 ? was[(b - 1) * 3 + k]! : 0) + (x < w - 1 ? was[(b + 1) * 3 + k]! : 0) + (was[(b - w) * 3 + k] ?? 0) + (was[(b + w) * 3 + k] ?? 0);
        votes[b * 3 + k]! += sum * 0.06;
      }
    }
  }
  const of = new Uint8Array(w * h);
  for (let b = 0; b < w * h; b++) for (let k = 1; k < 3; k++) if (votes[b * 3 + k]! > votes[b * 3 + of[b]!]!) of[b] = k;
  return { of, w };
}

/** Rooms of a house that belong together. */
function* groups(o: World, home: (r: number) => boolean): Slow<{ of: Int32Array; size: number[] }> {
  const { map } = o;
  const of = new Int32Array(map.roomCount).fill(-1);
  const size: number[] = [];
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (of[r]! >= 0 || !home(r)) continue;
    const id = size.length;
    const todo = [r];
    of[r] = id;
    let n = 0;
    for (let q = todo.pop(); q !== undefined; q = todo.pop()) {
      n++;
      for (let d = 0; d < 4; d++) {
        const to = beside(o, q, d);
        if (to < 0 || of[to]! >= 0 || !home(to) || o.inside[to] !== o.inside[r] || !(o.side[q * 4 + d]! & NEXT)) continue;
        of[to] = id;
        todo.push(to);
      }
    }
    size.push(n);
  }
  return { of, size };
}
const beside = (o: World, r: number, d: number): number => {
  if (o.map.z[r] !== 0) return -1;
  return o.room[(o.map.y[r]! + DY[d]! - o.y0) * o.w + o.map.x[r]! + DX[d]! - o.x0] ?? -1;
};

/** `group` of what rides on the water. */
export const AFLOAT = 1e6;
/** `group` of a door in the rock: it shows only when one is in there. */
const UNDER_ROCK = 0.25;
/** And of what shows only when one is not. */
const ON_TOP = 0.35;
/** The houses of up to so many rooms have a roof; larger ones are open from above. */
const ROOFED = 3;

export class Grown {
  /** Per kind and chunk, the most needed first. */
  private readonly lists = new Map<Kind, Map<number, Floats>>();
  /** Where water is seen (chunks). */
  readonly wet: Uint8Array;
  readonly cols: number;
  readonly rows: number;
  group: Int32Array = new Int32Array(0);
  /** By room. */
  readonly bridges = new Map<number, Bridge>();
  readonly ferries = new Set<number>();
  private size: number[] = [];
  private wood: { of: Uint8Array; w: number } = { of: new Uint8Array(0), w: 0 };
  private y = 0;

  constructor(private readonly o: World, readonly built = true) {
    this.cols = Math.ceil(o.w / CHUNK);
    this.rows = Math.ceil(o.h / CHUNK);
    this.wet = new Uint8Array(this.cols * this.rows);
  }
  /** All of it. */
  *grow(): Slow {
    for (let r = 0; r < this.o.map.roomCount; r++) {
      if (r % 2048 === 0) yield;
      const b = bridgeAt(this.o, r);
      if (b) this.bridges.set(r, b);
      else if (ferryAt(this.o, r)) this.ferries.add(r);
    }
    ({ of: this.group, size: this.size } = yield* groups(this.o, (r) => this.home(r)));
    this.wood = yield* woods(this.o);
    while (!this.step(1)) yield;
  }

  /** In a house of few rooms, which has a roof. */
  small(r: number): boolean {
    return this.group[r]! >= 0 && (this.size[this.group[r]!]! <= ROOFED || this.hole(r));
  }
  /** A hobbit's hole that is made elsewhere (dusk/place.ts): a house among houses. */
  hole(r: number): boolean {
    return !this.built && this.o.earth[r] === MOUND;
  }
  /** A house, or such a hole. */
  home(r: number): boolean {
    return this.o.inside[r] === BUILDING || this.hole(r);
  }
  /** `built` off: houses, walls and gates are made elsewhere (dusk/place.ts). */
  private add(kind: Kind, x: number, y: number, turn: number, sx: number, sy: number, sz: number, tone: number, group = 0): void {
    if (!this.built && (kind === 'house' || kind === 'wall' || kind === 'mound' || kind === 'hole' || (kind === 'door' && group !== UNDER_ROCK))) return;
    let of = this.lists.get(kind);
    if (!of) this.lists.set(kind, (of = new Map()));
    const c = Math.floor((y - this.o.y0) / CHUNK) * this.cols + Math.floor((x - this.o.x0) / CHUNK);
    let l = of.get(c);
    if (!l) of.set(c, (l = new Floats()));
    l.push(x, y, turn, sx, sy, sz, tone, group);
  }

  /** Some rows more; true: all is grown. */
  private step(rows: number): boolean {
    const { o } = this;
    const end = Math.min(o.h, this.y + rows);
    for (; this.y < end; this.y++) for (let i = 0; i < o.w; i++) this.cell(i, this.y);
    if (this.y < o.h) return false;
    if (this.y === o.h) {
      this.y++;
      for (let r = 0; r < o.map.roomCount; r++) if (o.map.z[r] !== 0) this.aloft(r);
    }
    return true;
  }

  private cell(i: number, j: number): void {
    const { o } = this;
    const c = j * o.w + i;
    const r = o.room[c]!;
    const [x, y] = [o.x0 + i, o.y0 + j];
    if (isWet(o.kind[c]!) && r >= 0) this.wet[Math.floor(j / CHUNK) * this.cols + Math.floor(i / CHUNK)] = 1;
    if (r >= 0) this.afloat(r, x, y);
    const b = this.bridges.get(r);
    if (b) return this.add(!b.stone ? 'planks' : b.great ? 'arches' : 'bridge', x + 0.5, y + 0.5, b.north ? Math.PI / 2 : 0, 1, 1, b.arch, (b.stone ? TONE.dry : TONE.wood) + 0.5 + Math.max(-0.49, Math.min(0.49, b.slope / 2)), b.at);
    if (this.ferries.has(r)) return this.add('ferry', x + 0.5, y + 0.5, 0, 0.7, 0.62, 0.3, TONE.wood + 0.5, AFLOAT);
    if (r >= 0 && o.inside[r] === BUILDING) return this.building(r, x, y);
    if (r >= 0 && o.inside[r] === CAVE) return this.cave(r, x, y);
    if (r >= 0 && o.inside[r] === HALL) return this.hole(r) ? undefined : this.hall(r, x, y);
    this.wild(c, r, x, y);
    if (r >= 0) this.fences(r, x, y);
  }

  /** A boat at the shore, or two. */
  private afloat(r: number, x: number, y: number): void {
    const d = boatAt(this.o, r);
    if (d < 0) return;
    for (let k = 0; k < (chance(x, y, 60) < 0.35 ? 2 : 1); k++) {
      // Out from the bank, along it or with its stem to it.
      const v = chance(x, y, 61 + k);
      const out = 0.86 + 0.12 * v;
      const along = (k ? -0.27 : 0.2) + 0.1 * (chance(x, y, 63 + k) - 0.5);
      const turn = (d < 2 ? 0 : Math.PI / 2) + (v < 0.5 ? 0.25 : 1.2) * (chance(x, y, 65 + k) < 0.5 ? 1 : -1);
      const s = 0.4 + 0.07 * v;
      this.add('boat', x + 0.5 + DX[d]! * out + (d < 2 ? along : 0), y + 0.5 + DY[d]! * out + (d < 2 ? 0 : along), turn, s, s, s, TONE.wood + v * 0.99, AFLOAT);
    }
  }

  /** A tree of the wood that is there. */
  private tree(x: number, y: number, k: number, size: number, grove = false): void {
    const { o, wood } = this;
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const b = Math.floor((iy - o.y0) / 6) * wood.w + Math.floor((ix - o.x0) / 6);
    // (Where two lands meet their trees are mixed.)
    const { near, next, land, blend } = o.atlas;
    const r = near[(iy - o.y0) * o.w + ix - o.x0]!;
    const { woods } = LANDS[chance(ix, iy, k + 70) < blend[r]! ? next[r]! : land[r]!]!;
    const [gold, dark] = [woods === 'golden', woods === 'old' || woods === 'dark'];
    const w = wood.of[b] ?? 0;
    const p = chance(ix, iy, k + 50);
    const v = chance(ix, iy, k + 90) * 0.99;
    const turn = p * 6.28;
    // Needles take over as the land rises.
    const high = o.corner[(iy - o.y0) * (o.w + 1) + ix - o.x0]! > 1.7 + p * 1.2;
    const s = size * (0.78 + 0.5 * v);
    if (grove && !gold) this.add(p < 0.55 ? 'birch' : 'oak', x, y, turn, s, s, s * 1.15, (p < 0.55 ? TONE.birch : v > 0.8 ? TONE.gold : TONE.beech) + v);
    else if (high) this.add('pine', x, y, turn, s * 0.92, s * 0.92, s * 1.25, (p < 0.6 ? TONE.pine : TONE.spruce) + v);
    else if (gold) this.add('oak', x, y, turn, s * 0.95, s * 0.95, s * 1.35, TONE.gold + v);
    else if (dark) this.add(p < 0.8 ? 'gnarl' : 'oak', x, y, turn, s * 1.12, s * 1.12, s * 1.05, TONE.mirk + v);
    else if (w === 1) this.add('pine', x, y, turn, s * 0.92, s * 0.92, s * 1.3, (p < 0.6 ? TONE.pine : TONE.spruce) + v);
    else if (w === 2) this.add(p < 0.75 ? 'birch' : 'oak', x, y, turn, s, s, s * 1.15, TONE.birch + v);
    else if (p < 0.62) this.add('oak', x, y, turn, s, s, s, TONE.oak + v);
    else if (p < 0.8) this.add('oak', x, y, turn, s * 0.9, s * 0.9, s * 1.12, TONE.beech + v);
    else if (p < 0.9) this.add('birch', x, y, turn, s, s, s * 1.1, TONE.birch + v);
    else this.add('pine', x, y, turn, s * 0.9, s * 0.9, s * 1.25, TONE.pine + v);
  }

  /** What grows on a cell under the sky. */
  private wild(c: number, r: number, x: number, y: number): void {
    const { o } = this;
    const t = o.kind[c]!;
    const far = o.dist[c]!;
    if (r < 0 && far > 17) return;
    // Elves live among trees: birches and beeches stand round what they have built.
    const grove = !this.built && r < 0 && far < 3 && t === T.FIELD && /^(elves|galadhrim)$/.test(folkOf(o.atlas, o.atlas.near[c]!));
    let trees = 0;
    let bushes = 0;
    let rocks = 0;
    if (t === T.FOREST) [trees, bushes] = [r < 0 ? 7 : 9, 1];
    else if (t === T.BRUSH) [trees, bushes] = [chance(x, y, 1) < 0.2 ? 1 : 0, 5];
    else if (t === T.HILLS) [trees, bushes, rocks] = [chance(x, y, 1) < 0.22 ? 1 : 0, chance(x, y, 2) < 0.5 ? 1 : 0, chance(x, y, 3) < 0.4 ? 1 : 0];
    else if (t === T.MOUNTAINS) [trees, rocks] = [chance(x, y, 1) < 0.3 ? 1 : 0, 1 + Math.floor(chance(x, y, 3) * 2)];
    else if (t === T.FIELD) [trees, bushes] = [grove ? [2, 1, 1, 0][Math.floor(chance(x, y, 1) * 4)]! : chance(x, y, 1) < 0.07 ? 1 : 0, chance(x, y, 2) < (grove ? 0.45 : 0.16) ? 1 : 0];
    else if (t === T.ROAD) bushes = chance(x, y, 2) < 0.25 ? 1 : 0;
    if (t === T.MOUNTAINS && o.corner[c + Math.floor(c / o.w)]! > 4.4) trees = 0;
    if (r >= 0 && (t === T.CITY || isWet(t))) return;
    for (let k = 0; k < trees + bushes + rocks; k++) {
      // (Another place when the first is in the river.)
      const p = [k, k + 31, k + 62].map((n) => this.spot(r, x, y, n, k < trees ? 0.1 : 0.05)).find((q) => q && this.dry(q[0], q[1], k < trees ? 0.2 : 0.3));
      if (!p) continue;
      const v = chance(x, y, k + 20);
      if (k < trees) this.tree(p[0], p[1], k, t === T.FOREST ? (r < 0 ? 0.56 : 0.48) : grove ? 0.66 : 0.44, grove);
      else if (k < trees + bushes) {
        const s = t === T.ROAD ? 0.09 : 0.11 + 0.08 * v;
        this.add('bush', p[0], p[1], v * 6.28, s * 1.2, s * 1.2, s, (t === T.HILLS || (t === T.BRUSH && v > 0.6) ? TONE.heather : TONE.bush) + v * 0.99);
      } else {
        const s = 0.12 + 0.16 * v * v;
        this.add('rock', p[0], p[1], v * 6.28, s, s, s * 1.1, TONE.rock + v * 0.99);
      }
    }
  }

  /** No water there, or less than so much. */
  private dry(x: number, y: number, much = 0.3): boolean {
    return waterNear(this.o, x, y, (r) => this.bridges.has(r) || this.ferries.has(r)) < much;
  }
  /** A place for a thing in the cell that is in nobody's way, or null. */
  private spot(r: number, x: number, y: number, k: number, wide: number): [number, number] | null {
    const { o } = this;
    for (let go = 0; go < 4; go++) {
      let u = chance(x, y, k * 7 + go * 101 + 300);
      let v = chance(x, y, k * 7 + go * 101 + 301);
      if (r < 0) return [x + u, y + v];
      // Out from the middle: most of the room's trees stand at its rim.
      const [a, b] = [u - 0.5, v - 0.5];
      const m = Math.max(Math.abs(a), Math.abs(b)) || 0.1;
      const want = 0.3 + 0.19 * chance(x, y, k * 7 + go * 101 + 302);
      u = 0.5 + (a / m) * want;
      v = 0.5 + (b / m) * want;
      let free = !onStairs(stairsOf(o), r, u, v, wide * 0.6);
      for (let d = 0; d < 4 && free; d++) {
        if ((o.side[r * 4 + d]! & 7) === SIDE.WALL) continue;
        const across = d < 2 ? Math.abs(u - 0.5) : Math.abs(v - 0.5);
        const along = d === 0 ? v - 0.5 : d === 1 ? 0.5 - v : d === 2 ? u - 0.5 : 0.5 - u;
        if (along > 0 && across < 0.17 + wide) free = false;
      }
      if (free) return [x + u, y + v];
    }
    return null;
  }

  /** Between two rooms under the sky with no way from one to the other. */
  private fences(r: number, x: number, y: number): void {
    const { o } = this;
    for (const d of [0, 2] as const) {
      const to = beside(o, r, d);
      const s = o.side[r * 4 + d]!;
      const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
      const [mx, my] = d === 0 ? [x + 0.5, y + 1] : [x + 1, y + 0.5];
      const turn = d === 0 ? 0 : Math.PI / 2;
      if (this.bridges.has(r) || this.bridges.has(to) || (to >= 0 && o.earth[to] === MOUND)) continue;
      if ((s & 7) === SIDE.DOOR || (s & 7) === SIDE.HIDDEN || (to >= 0 && ((back & 7) === SIDE.DOOR || (back & 7) === SIDE.HIDDEN))) {
        this.gate(r, d, mx, my, turn);
        continue;
      }
      if (to < 0 || o.inside[to] !== OUTSIDE || (s & NEXT && (s & 7) !== SIDE.WALL) || (back & NEXT && (back & 7) !== SIDE.WALL)) continue;
      const [a, b] = [o.map.terrain[r]!, o.map.terrain[to]!];
      if (isWet(a) || isWet(b)) {
        // Stones in the stream.
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.07 + 0.05 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.MOUNTAINS || b === T.MOUNTAINS || (a === T.HILLS && b === T.HILLS)) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.15 + 0.1 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.CITY || b === T.CITY) {
        this.add('wall', mx, my, turn, 1.03, 0.07, 0.13, TONE.stone + chance(x, y, d) * 0.9);
      } else if (a === T.FOREST || b === T.FOREST) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'bush', 0.15 + 0.06 * chance(x, y, k + d * 9), TONE.bush);
      } else if (a === T.ROAD || b === T.ROAD || chance(x >> 3, y >> 3, 7) < 0.4) {
        this.add('wall', mx, my, turn, 1.02, 0.055, 0.085, TONE.dry + chance(x, y, d) * 0.9);
      } else for (let k = 0; k < 5; k++) this.on(d, x, y, k, 5, 'bush', 0.1 + 0.03 * chance(x, y, k + d * 9), TONE.bush);
    }
    // (A gate towards the south or west with no room beside is the room's own.)
    for (const d of [1, 3] as const) {
      const s = o.side[r * 4 + d]! & 7;
      if (beside(o, r, d) >= 0 || (s !== SIDE.DOOR && s !== SIDE.HIDDEN)) continue;
      this.gate(r, d, d === 1 ? x + 0.5 : x, d === 1 ? y : y + 0.5, d === 1 ? 0 : Math.PI / 2);
    }
  }
  private on(d: number, x: number, y: number, k: number, n: number, kind: Kind, s: number, tone: number): void {
    const t = (k + 0.5 + (chance(x, y, k * 3 + d) - 0.5) * 0.5) / n;
    const off = (chance(x, y, k * 5 + d + 9) - 0.5) * 0.08;
    const v = chance(x, y, k * 11 + d) * 0.99;
    if (kind === 'bush' && !this.dry(d === 0 ? x + t : x + 1 + off, d === 0 ? y + 1 + off : y + t)) return;
    this.add(kind, d === 0 ? x + t : x + 1 + off, d === 0 ? y + 1 + off : y + t, v * 6.28, s * 1.15, s, s, tone + v);
  }
  /** `side`'s way out has a door. */
  private gate(r: number, d: number, x: number, y: number, turn: number, high = 0.2, group = 0): void {
    const hidden = ((this.o.map.doorFlags[r * DIR_COUNT + d]! & DOOR_FLAG.HIDDEN) !== 0) || (this.o.side[r * 4 + d]! & 7) === SIDE.HIDDEN;
    this.add('door', x, y, turn, 0.36, 0.075, high, (hidden ? TONE.secret : TONE.wood) + 0.5, group);
  }

  private building(r: number, x: number, y: number): void {
    const { o } = this;
    const g = this.group[r]!;
    const small = this.small(r);
    const id = g + 1;
    if (small) {
      // Its door to where one comes in.
      let face = 1;
      for (const d of [2, 3, 0, 1] as const) if ((o.side[r * 4 + d]! & 7) !== SIDE.WALL && beside(o, r, d) >= 0 && o.inside[beside(o, r, d)] === OUTSIDE) face = d;
      const v = chance(g, 3, 5) * 0.99;
      const s = 0.8 + 0.1 * chance(x, y, 6);
      this.add('house', x + 0.5, y + 0.5, [Math.PI, 0, Math.PI / 2, -Math.PI / 2][face]!, s, s, s * (0.86 + 0.2 * v), [TONE.plaster, TONE.plaster, TONE.timber, TONE.stone][Math.floor(chance(x, y, 8) * 4)]! + v, id);
    }
    // The walls, seen when it is open: a small house's only while the character is in it.
    this.walls(r, x, y, 'wall', small ? -id : 0, small ? TONE.plaster : TONE.stone, 0.09, 0.24);
  }
  private cave(r: number, x: number, y: number): void {
    const t = this.o.map.terrain[r]!;
    this.walls(r, x, y, 'crag', 0, t === T.CAVERN ? TONE.cave : TONE.tunnel, 0.2, 0.34);
  }
  /** A hall hewn in the rock. */
  private hall(r: number, x: number, y: number): void {
    this.walls(r, x, y, 'hewn', 0, smial(this.o, r) ? TONE.clay : TONE.hewn, 0.15, 0.36);
    const v = chance(x, y, 78);
    if (this.o.earth[r] === MOUND) this.mound(r, x, y);
    for (const [u, w, s] of pillarsOf(this.o, r, v)) if (!onStairs(stairsOf(this.o), r, u, w, s * 0.5)) this.add('pillar', x + u, y + w, 0, s, s, 0.4, TONE.pillar + v * 0.99);
  }
  /** A hobbit's hole from outside: a green mound, that the next room's runs into, and a round door where one comes in. */
  private mound(r: number, x: number, y: number): void {
    const { o } = this;
    const face = doorOf(o, r);
    const v = chance(x, y, 6) * 0.99;
    // Rooms side by side make one hill: wider, and higher and drawn in towards its middle.
    let [n, dx, dy] = [0, 0, 0];
    for (let d = 0; d < 4; d++) if (beside(o, r, d) >= 0 && o.earth[beside(o, r, d)] === MOUND) (n++, (dx += DX[d]! * 0.2), (dy += DY[d]! * 0.2));
    // (Behind its door, not over it.)
    if (n && face >= 0) [dx, dy] = [DX[face] ? -0.26 * DX[face]! : dx, DY[face] ? -0.26 * DY[face]! : dy];
    const wide = n ? 1.42 : 1;
    this.add('mound', x + 0.5 + dx, y + 0.5 + dy, face < 0 ? v * 6.28 : TURN[face]!, wide, wide, (n ? 0.98 : 0.94) + 0.06 * v + 0.1 * n, TONE.turf + v, ON_TOP);
    if (face >= 0) this.add('hole', x + 0.5, y + 0.5, TURN[face]!, 1, 1, 1, (v < 0.5 ? TONE.door : TONE.blue) + v, ON_TOP);
  }
  /** Round a room with a roof: every closed side, once for two rooms, and pieces beside the openings. */
  private walls(r: number, x: number, y: number, kindHere: Kind, group: number, toneHere: number, wideHere: number, high: number): void {
    const { o } = this;
    for (let d = 0; d < 4; d++) {
      const to = beside(o, r, d);
      const s = o.side[r * 4 + d]!;
      const same = to >= 0 && (o.inside[to] === o.inside[r] || (inRock(o.inside[to]!) && inRock(o.inside[r]!)));
      if (same && (d === 1 || d === 3)) continue;
      // (Between a hall and a cave the wall is the hall's, whichever of them puts it up.)
      const [kind, tone, wide] = same && kindHere === 'crag' && o.inside[to] === HALL ? (['hewn', TONE.hewn, 0.15] as const) : ([kindHere, toneHere, wideHere] as const);
      const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
      const [mx, my] = [x + 0.5 + DX[d]! * 0.5, y + 0.5 + DY[d]! * 0.5];
      const turn = d < 2 ? 0 : Math.PI / 2;
      const v = chance(x, y, d + 40) * 0.99;
      // (Earth lies over it: no wall is seen from outside.)
      if (inRock(o.inside[r]!)) group = o.earth[r] && (to < 0 || !same || o.earth[to]) ? UNDER_ROCK : 0;
      const h = high * (0.92 + 0.16 * v);
      const kindOf = s & 7;
      const open = kindOf !== SIDE.WALL && (s & NEXT || to < 0) ? kindOf : back & NEXT ? back & 7 : SIDE.WALL;
      if (open === SIDE.WALL) {
        this.add(kind, mx, my, turn, 1 + wide, wide, h, tone + v, group);
        continue;
      }
      // An opening, 0.36 wide, with or without a door.
      for (const k of [-1, 1]) this.add(kind, mx + (d < 2 ? k * 0.35 : 0), my + (d < 2 ? 0 : k * 0.35), turn, 0.34, wide, h, tone + v, group);
      if (open === SIDE.DOOR || open === SIDE.HIDDEN) this.gate(kindOf === SIDE.DOOR || kindOf === SIDE.HIDDEN ? r : to, kindOf === SIDE.DOOR || kindOf === SIDE.HIDDEN ? d : d ^ 1, mx, my, turn, high * 0.95, inRock(o.inside[r]!) ? UNDER_ROCK : group);
    }
  }
  /** A room of another layer: a floor in the air. */
  private aloft(r: number): void {
    const { map } = this.o;
    this.add('slab', map.x[r]! + 0.5, map.y[r]! + 0.5, 0, 1, 1, 1, TONE.stone + 0.5, this.o.floor[r]!);
  }

  /** All of a kind, chunk by chunk, and where each begins. */
  of(kind: Kind): { data: Float32Array; start: Int32Array } {
    return whole(this.slowly(kind));
  }
  *slowly(kind: Kind): Slow<{ data: Float32Array; start: Int32Array }> {
    const lists = this.lists.get(kind);
    const chunks = this.cols * this.rows;
    const start = new Int32Array(chunks + 1);
    let n = 0;
    for (let c = 0; c < chunks; c++) {
      start[c] = n;
      n += (lists?.get(c)?.n ?? 0) / EACH;
    }
    start[chunks] = n;
    const data = new Float32Array(n * EACH);
    let some = 0;
    for (let c = 0; c < chunks; c++) {
      const l = lists?.get(c);
      if (!l) continue;
      if ((some += l.n / EACH) > 1500) (some = 0), yield;
      // Shuffled, the same way each time: the first of a chunk are spread over it.
      const m = l.n / EACH;
      const order = Array.from({ length: m }, (_, i) => i).sort((a, b) => mix32(a * 2654435 + 7) - mix32(b * 2654435 + 7));
      order.forEach((from, i) => data.set(l.data.subarray(from * EACH, (from + 1) * EACH), (start[c]! + i) * EACH));
    }
    this.lists.delete(kind);
    return { data, start };
  }
}
