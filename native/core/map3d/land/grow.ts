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
import { LAY, REEDS, layOf } from './lay';
import { type Fall, fallsOf, plunges } from './flow';
import { waterNear } from './shore';
import { MOUND } from '../earth';
import { onStairs, stairsOf } from '../stairs';
import { pillarsOf, smial } from './hall';
import { type Bridge, DX, DY, type Pier, boatAt, bridgesOf, ferryAt, pierAt, shipOf } from './crossing';

/** One thing: x, y, turned (radians), size along x, y and z, tone (TONES + 0..0.99), group (houses). */
export const EACH = 8;
export const CHUNK = 16;

export const TONE = {
  oak: 0, beech: 1, pine: 2, spruce: 3, birch: 4, mirk: 5, gold: 6, bush: 7, heather: 8, rock: 9, dark: 10,
  plaster: 11, timber: 12, stone: 13, dry: 14, cave: 15, tunnel: 16, wood: 17, secret: 18, white: 19, hewn: 20, pillar: 21, clay: 22, turf: 23, door: 24, blue: 25, reed: 26,
} as const;

export const KINDS = ['oak', 'pine', 'birch', 'gnarl', 'bush', 'rock', 'crag', 'door', 'boat', 'hewn', 'pillar', 'reed'] as const;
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
/** Which cave a room in the rock is in, `from` and up; -1 for all others. What lies side by side in the rock is one, and what a way joins. */
function* cavesOf(o: World, inIt: (r: number) => boolean, from: number): Slow<Int32Array> {
  const { map } = o;
  const of = new Int32Array(map.roomCount).fill(-1);
  const up = new Int32Array(map.roomCount).map((_, r) => r);
  const top = (r: number): number => {
    while (up[r] !== r) r = up[r] = up[up[r]!]!;
    return r;
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    if (map.z[r] !== 0 || !inIt(r)) continue;
    for (const d of [0, 2]) if (beside(o, r, d) >= 0 && inIt(beside(o, r, d))) up[top(beside(o, r, d))] = top(r);
    for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) if (map.z[map.outTo[k]!] === 0 && inIt(map.outTo[k]!)) up[top(map.outTo[k]!)] = top(r);
  }
  let n = from;
  for (let r = 0; r < map.roomCount; r++) if (map.z[r] === 0 && inIt(r)) of[r] = of[top(r)]! >= 0 ? of[top(r)]! : (of[top(r)] = n++);
  return of;
}
const beside = (o: World, r: number, d: number): number => {
  if (o.map.z[r] !== 0) return -1;
  return o.room[(o.map.y[r]! + DY[d]! - o.y0) * o.w + o.map.x[r]! + DX[d]! - o.x0] ?? -1;
};

/** `group` of what rides on the water. */
export const AFLOAT = 1e6;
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
  /** By room: its cave, numbered on from the houses; -1: not in the rock. */
  cave: Int32Array = new Int32Array(0);
  /** By room. */
  bridges: ReadonlyMap<number, Bridge> = new Map();
  readonly ferries = new Set<number>();
  falls: readonly Fall[] = [];
  /** The White Ship's rooms. */
  ship: ReturnType<typeof shipOf> = new Map();
  /** The rooms that are a fall themselves. */
  readonly plunges = new Set<number>();
  readonly piers = new Map<number, Pier>();
  private size: number[] = [];
  private wood: { of: Uint8Array; w: number } = { of: new Uint8Array(0), w: 0 };
  private y = 0;
  /** By cell (lay.ts). */
  lay: Uint8Array = new Uint8Array(0);

  constructor(private readonly o: World) {
    this.cols = Math.ceil(o.w / CHUNK);
    this.rows = Math.ceil(o.h / CHUNK);
    this.wet = new Uint8Array(this.cols * this.rows);
  }
  /** All of it. */
  *grow(): Slow {
    this.lay = yield* layOf(this.o);
    this.bridges = yield* bridgesOf(this.o);
    this.falls = fallsOf(this.o);
    this.ship = shipOf(this.o);
    for (let r = 0; r < this.o.map.roomCount; r++) {
      if (r % 2048 === 0) yield;
      if (this.bridges.has(r)) continue;
      if (plunges(this.o, r)) this.plunges.add(r);
      else if (ferryAt(this.o, r)) this.ferries.add(r);
      else {
        const p = pierAt(this.o, r);
        if (p) this.piers.set(r, p);
      }
    }
    ({ of: this.group, size: this.size } = yield* groups(this.o, (r) => this.home(r)));
    this.cave = yield* cavesOf(this.o, (r) => inRock(this.o.inside[r]!) && !this.hole(r), this.size.length);
    this.wood = yield* woods(this.o);
    while (!this.step(1)) yield;
  }

  /** So many houses there are: higher numbers are caves. */
  get houses(): number {
    return this.size.length;
  }
  /** What opens when one is in a room: its house or its cave, from 1; or -1. */
  within(r: number): number {
    return Math.max(this.home(r) ? this.group[r]! : -1, this.cave[r] ?? -1) + 1 || -1;
  }
  /** In a house of few rooms, which has a roof. */
  small(r: number): boolean {
    return this.group[r]! >= 0 && (this.size[this.group[r]!]! <= ROOFED || this.hole(r));
  }
  /** A hobbit's hole that is made elsewhere (dusk/place.ts): a house among houses. */
  hole(r: number): boolean {
    return this.o.earth[r] === MOUND && !this.ferries.has(r);
  }
  /** What the river goes on under: a bridge, a ferry, a pier. */
  readonly over = (r: number): boolean => this.bridges.has(r) || this.ferries.has(r) || this.piers.has(r) || this.plunges.has(r) || this.ship.has(r);
  /** A house, or such a hole. */
  home(r: number): boolean {
    return !this.ferries.has(r) && !this.plunges.has(r) && !this.ship.has(r) && (this.o.inside[r] === BUILDING || this.hole(r));
  }
  private add(kind: Kind, x: number, y: number, turn: number, sx: number, sy: number, sz: number, tone: number, group = 0): void {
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
    if (this.over(r)) return; // (dusk/place.ts)
    if (r >= 0 && o.inside[r] === BUILDING) return; // (dusk/place.ts)
    if (r >= 0 && o.inside[r] === CAVE) return this.dig(r, x, y);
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
    this.reeds(c, r, x, y);
    // Elves live among trees: birches and beeches stand round what they have built.
    const grove = r < 0 && far < 3 && t === T.FIELD && /^(elves|galadhrim)$/.test(folkOf(o.atlas, o.atlas.near[c]!));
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

  /** Reeds in a marsh, thick at its rim, and some along a still shore that is told to have them. */
  private reeds(c: number, r: number, x: number, y: number): void {
    const { o } = this;
    const marsh = this.lay[c] === LAY.MARSH;
    const n = marsh ? (isWet(o.kind[c]!) ? 5 + Math.floor(chance(x, y, 110) * 4) : 2) : r >= 0 && isWet(o.kind[c]!) && REEDS.test(o.map.descs[r]!) ? 2 : 0;
    for (let k = 0; k < n; k++) {
      const p = this.spot(r, x, y, k + 111, 0.03);
      if (!p) continue;
      const v = chance(x, y, k + 130) * 0.99;
      const s = 0.2 + 0.1 * v;
      this.add('reed', p[0], p[1], v * 40, s, s, 0.24 + 0.12 * chance(x, y, k + 150), TONE.reed + v);
    }
  }

  /** No water there, or less than so much. */
  dry(x: number, y: number, much = 0.3): boolean {
    return waterNear(this.o, x, y, this.over) < much;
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

  /** Between two rooms under the sky with no way from one to the other. (Walls and gates: dusk/place.ts.) */
  private fences(r: number, x: number, y: number): void {
    const { o } = this;
    for (const d of [0, 2] as const) {
      const to = beside(o, r, d);
      const s = o.side[r * 4 + d]!;
      const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
      if (this.over(r) || this.over(to) || (to >= 0 && o.earth[to] === MOUND)) continue;
      if ((s & 7) === SIDE.DOOR || (s & 7) === SIDE.HIDDEN || (to >= 0 && ((back & 7) === SIDE.DOOR || (back & 7) === SIDE.HIDDEN))) continue;
      if (to < 0 || o.inside[to] !== OUTSIDE || (s & NEXT && (s & 7) !== SIDE.WALL) || (back & NEXT && (back & 7) !== SIDE.WALL)) continue;
      const [a, b] = [o.map.terrain[r]!, o.map.terrain[to]!];
      if (isWet(a) || isWet(b)) {
        // Stones in the stream.
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.07 + 0.05 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.MOUNTAINS || b === T.MOUNTAINS || (a === T.HILLS && b === T.HILLS)) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.15 + 0.1 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.CITY || b === T.CITY) continue;
      else if (a === T.FOREST || b === T.FOREST) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'bush', 0.15 + 0.06 * chance(x, y, k + d * 9), TONE.bush);
      } else if (a === T.ROAD || b === T.ROAD || chance(x >> 3, y >> 3, 7) < 0.4) continue;
      else for (let k = 0; k < 5; k++) this.on(d, x, y, k, 5, 'bush', 0.1 + 0.03 * chance(x, y, k + d * 9), TONE.bush);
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

  private dig(r: number, x: number, y: number): void {
    const t = this.o.map.terrain[r]!;
    this.walls(r, x, y, 'crag', t === T.CAVERN ? TONE.cave : TONE.tunnel, 0.2, 0.34);
  }
  /** A hall hewn in the rock. */
  private hall(r: number, x: number, y: number): void {
    this.walls(r, x, y, 'hewn', smial(this.o, r) ? TONE.clay : TONE.hewn, 0.15, 0.36);
    const v = chance(x, y, 78);
    for (const [u, w, s] of pillarsOf(this.o, r, v)) if (!onStairs(stairsOf(this.o), r, u, w, s * 0.5)) this.add('pillar', x + u, y + w, 0, s, s, 0.4, TONE.pillar + v * 0.99, this.cave[r]! + 1);
  }
  /** Round a room with a roof: every closed side, once for two rooms, and pieces beside the openings. */
  private walls(r: number, x: number, y: number, kindHere: Kind, toneHere: number, wideHere: number, high: number): void {
    const { o } = this;
    // (Below 0 for a door: a thing of a house has its house's number.)
    const group = this.cave[r]! + 1;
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
      const h = high * (0.92 + 0.16 * v);
      const kindOf = s & 7;
      const open = kindOf !== SIDE.WALL && (s & NEXT || to < 0) ? kindOf : back & NEXT ? back & 7 : SIDE.WALL;
      if (open === SIDE.WALL) {
        this.add(kind, mx, my, turn, 1 + wide, wide, h, tone + v, group);
        continue;
      }
      // An opening, 0.36 wide, with or without a door.
      for (const k of [-1, 1]) this.add(kind, mx + (d < 2 ? k * 0.35 : 0), my + (d < 2 ? 0 : k * 0.35), turn, 0.34, wide, h, tone + v, group);
      if (open === SIDE.DOOR || open === SIDE.HIDDEN) this.gate(kindOf === SIDE.DOOR || kindOf === SIDE.HIDDEN ? r : to, kindOf === SIDE.DOOR || kindOf === SIDE.HIDDEN ? d : d ^ 1, mx, my, turn, high * 0.95, -group);
    }
  }
  /** Where all of a kind stand, only to look at: `of` hands them out once, and then they are gone from here. */
  *places(kind: Kind): Generator<[x: number, y: number]> {
    for (const l of this.lists.get(kind)?.values() ?? []) for (let i = 0; i < l.n; i += EACH) yield [l.data[i]!, l.data[i + 1]!];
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
