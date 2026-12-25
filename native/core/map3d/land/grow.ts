// What stands where in the landscape: trees, bushes, rocks, houses, walls and
// doors, worked out of the world, the same every time. Pure; a row of the map
// at a time (`Grown.step`), as it is made while the flat map shows.
//
// The rule of the map comes first: a room's middle and its ways out stay
// open, and what hides nothing stands at its corners and closed sides.

import { RIFT, rifts } from './rift';
import { heightAt, terrainOf } from '../world';
import { DIR_COUNT, DOOR_FLAG } from '../../../../src/map/model';
import { LANDS, folkOf } from '../atlas';
import { Floats } from '../gl';
import { type Slow, whole } from '../slow';
import { BUILDING, CAVE, NEXT, OUTSIDE, SIDE, T, type World, inRock, isWet } from '../world';
import { LAY, REEDS, ROWS, edgeOf, layOf, tilled } from './lay';
import { type Fall, fallsOf, plunges } from './flow';
import { burning, gapes, perils, stirring } from './peril';
import { waterNear } from './shore';
import { MOUND } from '../earth';
import { onStairs, stairsOf } from '../stairs';
import { isHall, pillarsOf, smial } from './hall';
import { ROCKS, isTunnel, lookOf } from './rock';
import { type Bridge, DX, DY, type Pier, boatAt, bridgesOf, ferryAt, pierAt, shipOf } from './crossing';

/** One thing: x, y, turned (radians), size along x, y and z, tone (TONES + 0..0.99), group (houses). */
export const EACH = 8;
export const CHUNK = 16;

export const TONE = {
  oak: 0, beech: 1, pine: 2, spruce: 3, birch: 4, mirk: 5, gold: 6, bush: 7, heather: 8, rock: 9, dark: 10,
  plaster: 11, timber: 12, stone: 13, dry: 14, cave: 15, tunnel: 16, wood: 17, secret: 18, white: 19, hewn: 20, pillar: 21, clay: 22, turf: 23, door: 24, blue: 25,
  murk: 26, lichen: 27, old: 28, holly: 29, dead: 30, log: 31, fern: 32, willow: 33, web: 34, reed: 35,
} as const;

export const KINDS = ['oak', 'pine', 'birch', 'gnarl', 'bush', 'rock', 'crag', 'door', 'boat', 'hewn', 'pillar', 'murk', 'elder', 'willow', 'mallorn', 'snag', 'log', 'fern', 'web', 'bower', 'reed'] as const;
export type Kind = (typeof KINDS)[number];
/** Those of woods.ts. */
export type Wood = 'murk' | 'elder' | 'willow' | 'mallorn' | 'snag' | 'log' | 'fern' | 'web' | 'bower';
export const TREES = ['oak', 'pine', 'birch', 'gnarl', 'murk', 'elder', 'willow', 'mallorn', 'snag'] as const satisfies readonly Kind[];
type Corner = 0 | 1 | 2 | 3;
const [WOOD, GIANT, THICKET, GLADE] = [0, 1, 2, 3] as const;

const mix32 = (a: number): number => {
  a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
  a = Math.imul(a ^ (a >>> 12), 0x297a2d39);
  return (a ^ (a >>> 15)) >>> 0;
};
/** 0..1, for a cell and a number. */
export const chance = (x: number, y: number, k: number): number => mix32(Math.imul(x + 4096, 73856093) ^ Math.imul(y + 4096, 19349663) ^ Math.imul(k + 1, 83492791)) / 4294967296;

/** 0..1, going softly from cell to cell. */
const drift = (x: number, y: number, k: number): number => {
  const [i, j] = [Math.floor(x * 0.4), Math.floor(y * 0.4)];
  const [a, b] = [x * 0.4 - i, y * 0.4 - j].map((t) => t * t * (3 - 2 * t)) as [number, number];
  const at = (p: number, q: number): number => chance(i + p, j + q, k + 900);
  return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
};

/** What grows in a wood by the words of its rooms: 0 mixed, 1 needles, 2 birches. (The old, the dark and the golden woods are lands: atlas.ts.) */
const WOODS: readonly (readonly [RegExp, number])[] = [
  [/\b(pines?|firs?|spruces?|larch\w*|conifer\w*|evergreens?|needles)\b/i, 1],
  [/\b(birch\w*|aspens?|poplars?|willows?|alders?)\b/i, 2],
];

/** What a room says itself that grows there: needles, birches, willows, holly, broad leaves (oaks and the like), beeches; a bit each. */
const OWN = { needles: 1, birch: 2, willow: 4, holly: 8, broad: 16, beech: 32 } as const;
const OWNS: readonly (readonly [RegExp, number])[] = [
  [/\b(pines?|firs?|spruces?|larch\w*|conifer\w*|evergreens?)\b(?![ -](?:needles|low|plants?|shrubs?|bush\w*|ivy|moss\w*)\b)/i, OWN.needles], // (needles lie on the ground, too)
  [/\b(birch\w*|aspens?|poplars?)\b/i, OWN.birch],
  [/\b(willows?|alders?)\b/i, OWN.willow],
  [/\b(holly|hollies)\b/i, OWN.holly],
  [/\b(oaks?|elms?|maples?|chestnuts?|lindens?)\b/i, OWN.broad],
  [/\bbeech\w*/i, OWN.beech],
];
/** (Their own trees are broad-leaved already: only what is another sort altogether is seen among them.) */
const OTHER = OWN.needles | OWN.birch | OWN.willow | OWN.holly;
const AWAY = /\b(north|south|east|west)|\bdistan|\bbeyond\b|\bhorizon\b|\bfar (off|away)\b/i;
/** Trees that are not there: "no oaks, beeches", "like in a pine forest". (Only just before the tree: "no underbrush, but elms" has elms.) */
const SORT = `(?:${OWNS.map(([re]) => re.source).join('|')})`;
const NOT = new RegExp(`\\b(?:(?:no|nor|neither|without|not)\\s+(?:[\\w-]+\\s+){0,2}?|(?<!-|trees, )\\b(?:un)?like\\s+(?:(?!among|between)[\\w-]+\\s+){0,4}?)${SORT}(?:\\s*,?\\s*(?:(?:or|and|nor)\\s+)?${SORT})*`, 'gi');
const sayings = (words: string): number => OWNS.reduce((all, [re, bit]) => (re.test(words) ? all | bit : all), 0);
/** A name counts before what is told in a wood, and of that not what is told of another place. NAMED: it is in the name. */
const NAMED = 64;
export function saysOf(name: string, desc: string, forest: boolean): number {
  const named = sayings(name);
  if (named) return named | NAMED;
  if (!forest || !sayings(desc)) return 0;
  return sayings(desc.split(/[.;!?]/).filter((l) => !AWAY.test(l)).join('.').replace(NOT, ''));
}

/** The wood of each block of 6 x 6 cells, by the rooms' own words, spread to those without. */
function* woods(o: World): Slow<{ of: Uint8Array; w: number; own: Uint8Array }> {
  const w = Math.ceil(o.w / 6);
  const h = Math.ceil(o.h / 6);
  const votes = new Float32Array(w * h * 3);
  const own = new Uint8Array(o.map.roomCount);
  const { map } = o;
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 256 === 0) yield;
    if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) continue;
    own[r] = saysOf(map.names[r]!, map.descs[r]!, map.terrain[r] === T.FOREST);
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
  return { of, w, own };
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

export type GrownKept = Pick<Grown, 'wet' | 'group' | 'cave' | 'bridges' | 'ferries' | 'falls' | 'ship' | 'plunges' | 'piers' | 'lay'> & { size: number[] };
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
  private wood: { of: Uint8Array; w: number; own: Uint8Array } = { of: new Uint8Array(0), w: 0, own: new Uint8Array(0) };
  private y = 0;
  /** By cell (lay.ts). */
  lay: Uint8Array = new Uint8Array(0);

  /** `was`: what `kept` gave of one that has grown. */
  constructor(private readonly o: World, was?: GrownKept) {
    this.cols = Math.ceil(o.w / CHUNK);
    this.rows = Math.ceil(o.h / CHUNK);
    this.wet = new Uint8Array(this.cols * this.rows);
    if (was) Object.assign(this, was);
  }
  /** What it is asked for once its things are handed out (`slowly`): only facts, no functions. */
  kept(): GrownKept {
    const { wet, group, cave, bridges, ferries, falls, ship, plunges, piers, size, lay } = this;
    return { wet, group, cave, bridges, ferries, falls, ship, plunges, piers, size, lay };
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
    // The leaves of the trees one climbs (stairs.ts has the trees).
    for (const w of stairsOf(this.o).all) {
      if (w.what !== 'tree' || this.o.map.z[w.room] !== 0 || this.o.inside[w.room] !== OUTSIDE || this.bridges.has(w.room)) continue;
      const wood = LANDS[this.o.atlas.land[w.room]!]!.woods;
      const tone = wood === 'golden' ? TONE.gold : wood === 'dark' ? TONE.murk : wood === 'old' ? TONE.old : wood === 'ancient' ? TONE.lichen : TONE.oak;
      this.add('bower', this.o.map.x[w.room]! + w.x, this.o.map.y[w.room]! + w.y, 0, w.size, w.size, w.size, tone + 0.55, 1);
    }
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
  readonly over = (r: number): boolean => (this.bridges.has(r) && !this.gone(r)) || this.ferries.has(r) || this.piers.has(r) || this.plunges.has(r) || this.ship.has(r);
  /** No ground there, or a cleft (rift.ts): nothing grows. */
  gone(r: number): boolean {
    return r >= 0 && rifts(this.o)[r]! > 0;
  }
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
    if (r >= 0 && (isWet(o.kind[c]!) || stirring(perils(o)[r]!))) this.wet[Math.floor(j / CHUNK) * this.cols + Math.floor(i / CHUNK)] = 1;
    if (r >= 0) this.afloat(r, x, y);
    if (this.gone(r)) return this.brink(r, x, y);
    if (this.over(r)) return; // (dusk/place.ts)
    if (r >= 0 && o.inside[r] === BUILDING) return; // (dusk/place.ts)
    if (r >= 0 && isHall(o, r)) return this.hole(r) ? undefined : this.hall(r, x, y);
    if (r >= 0 && o.inside[r] === CAVE) return this.dig(r, x, y);
    this.wild(c, r, x, y);
    if (r >= 0) this.fences(r, x, y);
  }

  /** Boulders along the edge of a drop, where it goes on as land: larger and more of them on the side that is higher. */
  private brink(r: number, x: number, y: number): void {
    const { o } = this;
    if (rifts(o)[r] !== RIFT.DROP) return;
    const mid = heightAt(o, x + 0.5, y + 0.5);
    for (let d = 0; d < 4; d++) {
      const to = beside(o, r, d);
      if (this.gone(to) || (to >= 0 && (o.side[r * 4 + d]! & 7) === SIDE.OPEN && terrainOf(o, to) === T.ROAD)) continue;
      const up = Math.max(0, Math.min(1, (heightAt(o, x + 0.5 + DX[d]! * 0.6, y + 0.5 + DY[d]! * 0.6) - mid) * 3));
      const n = 2 + Math.round(3 * up + 1.4 * chance(x, y, 300 + d));
      for (let k = 0; k < n; k++) {
        const v = chance(x, y, 310 + d * 8 + k);
        const along = (k + 0.2 + 0.6 * chance(x, y, 350 + d * 8 + k)) / n - 0.5;
        const out = 0.52 + 0.1 * chance(x, y, 390 + d * 8 + k) - 0.16 * Math.max(0, Math.abs(along) - 0.25);
        const s = (0.06 + 0.12 * v * v) * (1 + 0.9 * up);
        this.add('rock', x + 0.5 + DX[d]! * out + (d < 2 ? along : 0), y + 0.5 + DY[d]! * out + (d < 2 ? 0 : along), v * 6.28, s * 1.25, s, s * (1 + 0.8 * up), TONE.rock + v * 0.99);
      }
    }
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

  /** A tree of the wood that is there. `size`: a grown one's; `much`: how large this one is of that. */
  private tree(x: number, y: number, k: number, size: number, much = 1, grove = false): void {
    const { o, wood } = this;
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const b = Math.floor((iy - o.y0) / 6) * wood.w + Math.floor((ix - o.x0) / 6);
    // (Where two lands meet their trees are mixed.)
    const { near, next, land, blend } = o.atlas;
    const r = near[(iy - o.y0) * o.w + ix - o.x0]!;
    const { woods } = LANDS[chance(ix, iy, k + 70) < blend[r]! ? next[r]! : land[r]!]!;
    const w = wood.of[b] ?? 0;
    const p = chance(ix, iy, k + 50);
    // Light and dark by the place, so that they lie in drifts over the wood, and by the tree.
    const v = Math.min(0.99, Math.max(woods === 'golden' ? 0.25 : 0, 0.5 * chance(ix, iy, k + 90) + 0.5 * drift(x * 0.31, y * 0.31, 5)));
    const turn = p * 40;
    // Needles take over as the land rises.
    const high = o.corner[(iy - o.y0) * (o.w + 1) + ix - o.x0]! > 1.7 + p * 1.2;
    // Nobody is as wide, as deep and as high as their neighbour.
    const s = size * much;
    const [sx, sy, up] = [s * (0.88 + 0.24 * chance(ix, iy, k + 110)), s * (0.88 + 0.24 * chance(ix, iy, k + 150)), s * (0.86 + 0.34 * chance(ix, iy, k + 190))];
    const put = (kind: Kind, tone: number, wide = 1, tall = 1): void => this.add(kind, x, y, turn, sx * wide, sy * wide, up * tall, tone + v);
    const great = much > 1.4;
    // What the room itself says comes before its land and its neighbours. (Some others stand among them, more where it is only told of.)
    const here = o.room[(iy - o.y0) * o.w + ix - o.x0]!;
    const old = woods === 'golden' || woods === 'dark' || woods === 'ancient' || woods === 'old';
    const all = here < 0 ? 0 : wood.own[here]!, own = all & (old ? OTHER : 63);
    if (own && chance(ix, iy, k + 230) < (all & NAMED ? 0.92 : old ? 0.45 : 0.7) * (own === (all & 63) ? 1 : 0.5)) {
      const kinds = [1, 2, 4, 8, 16, 32].filter((bit) => own & bit);
      const kind = kinds[Math.floor(chance(ix, iy, k + 250) * kinds.length)]!;
      if (kind === OWN.needles) return put('pine', p < 0.6 ? TONE.pine : TONE.spruce, 0.92, 1.3);
      if (kind === OWN.birch) return put('birch', woods === 'golden' ? TONE.gold : woods === 'old' ? TONE.old : TONE.birch, 1, 1.15);
      if (kind === OWN.willow) return put('willow', TONE.willow, 1.15, 1.1);
      if (kind === OWN.holly) return put('birch', TONE.holly, 1.1, 0.92);
      return kind === OWN.beech ? put('oak', TONE.beech, 0.92, 1.35) : put('oak', TONE.oak);
    }
    if (woods === 'golden') return great || p > 0.9 ? put('mallorn', TONE.gold, great ? 0.86 : 0.95, 1.2) : p < 0.72 ? put('oak', TONE.gold, 0.95, 1.35) : put('birch', TONE.gold, 1.15, 1.12);
    if (grove) return p < 0.55 ? put('birch', TONE.birch, 1, 1.15) : put('oak', p > 0.91 ? TONE.gold : TONE.beech, 1, 1.15);
    if (woods === 'dark') {
      if (p < (high ? 0.3 : 0.14)) return put('snag', TONE.dead, great ? 0.8 : 1.05, great ? 0.9 : 1.2);
      return high && p < 0.8 ? put('pine', TONE.spruce, 0.92, 1.35) : put('murk', TONE.murk, 1.36, 1.4);
    }
    if (woods === 'ancient') return p < 0.05 ? put('snag', TONE.lichen, 1.1, 1.1) : much > 0.7 ? put('elder', TONE.lichen, 1.12, 1.12) : put('oak', TONE.lichen);
    if (woods === 'old') {
      const water = !this.dry(x, y, 0.02) || !this.dry(x + 0.7, y, 0.1) || !this.dry(x - 0.7, y, 0.1) || !this.dry(x, y + 0.7, 0.1) || !this.dry(x, y - 0.7, 0.1);
      if (water ? p < 0.65 : p < 0.05) return put('willow', TONE.willow, 1.15, 1.1);
      return p < 0.66 ? put('gnarl', TONE.old, 1.12, 1.08) : p < 0.9 ? put('oak', TONE.old, 0.95, 1.2) : put('birch', TONE.old, 1.1, 1.2);
    }
    const needle = (): void => put('pine', p < 0.6 ? TONE.pine : TONE.spruce, 0.92, 1.3);
    if (high || (w === 1 && (!own || own & OWN.needles))) return needle();
    if (w === 2 && (!own || own & (OWN.birch | OWN.willow))) return p < 0.75 ? put('birch', TONE.birch, 1, 1.15) : put('oak', TONE.beech, 1, 1.15);
    if (woods === 'needles' && p < 0.7) return needle();
    if (woods === 'birch' && p < 0.7) return put('birch', TONE.birch, 1, 1.15);
    if (woods === 'beech' && p < 0.7) return put('oak', TONE.beech, 0.92, 1.35);
    if (woods === 'holly' && p < 0.5) return put('birch', TONE.holly, 1.1, 0.92);
    if (p < 0.62) return put('oak', TONE.oak);
    if (p < 0.8) return put('oak', TONE.beech, 0.9, 1.15);
    if (p < 0.9) return put('birch', TONE.birch, 1, 1.1);
    put('pine', TONE.pine, 0.9, 1.25);
  }

  /** What is where four cells meet: there no way goes, so a wood has its giants, thickets and glades there. */
  private corner(x: number, y: number): Corner {
    const p = chance(x, y, 210);
    // (Glades and thickets keep together.)
    const open = drift(x, y, 7);
    if (p < 0.13) return GIANT;
    if (open > 0.62 ? p > 0.55 : p > 0.94) return GLADE;
    return open < 0.38 ? (p > 0.6 ? THICKET : WOOD) : p > 0.84 ? THICKET : WOOD;
  }
  /** What stands in the middle of such a corner (the south-west one of the cell). */
  private standsAt(x: number, y: number): void {
    const { o } = this;
    const [i, j] = [x - o.x0, y - o.y0];
    if (i < 1 || j < 1) return;
    let woods = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const c = (j - b) * o.w + i - a;
      const t = o.kind[c]!;
      if (t === T.ROAD || t === T.CITY || isWet(t) || o.dist[c]! > 17 || (o.room[c]! >= 0 && o.inside[o.room[c]!] !== OUTSIDE)) return;
      if (t === T.FOREST) woods++;
      // (Where stairs come up or go down in one of the two southern cells is just beside.)
      if (o.room[c]! >= 0 && onStairs(stairsOf(o), o.room[c]!, a, b, 0.12)) return;
    }
    if (woods < 3 || !this.dry(x, y, 0.1)) return;
    const what = this.corner(x, y);
    const [u, v] = [(chance(x, y, 211) - 0.5) * 0.18, (chance(x, y, 212) - 0.5) * 0.18];
    if (what === GIANT) this.tree(x + u, y + v, 0, 0.5, 1.5 + 0.4 * chance(x, y, 213));
    else if (what === GLADE && chance(x, y, 214) < 0.5) {
      const s = 0.42 + 0.1 * chance(x, y, 215);
      this.add('log', x + u * 0.3, y + v * 0.3, chance(x, y, 216) * 6.28, s, s * 1.1, s * 1.1, TONE.log + chance(x, y, 217) * 0.99);
    }
  }

  /** What grows on a cell under the sky. */
  private wild(c: number, r: number, x: number, y: number): void {
    const { o } = this;
    const t = o.kind[c]!;
    const far = o.dist[c]!;
    if (r < 0 && far > 17) return;
    this.reeds(c, r, x, y);
    if (r >= 0 && tilled(this.lay[c]!)) return this.crops(r, x, y, this.lay[c]!);
    // Elves live among trees: birches and beeches stand round what they have built.
    const grove = r < 0 && far < 3 && t === T.FIELD && /^(elves|galadhrim)$/.test(folkOf(o.atlas, o.atlas.near[c]!));
    let trees = 0;
    let bushes = 0;
    let rocks = 0;
    if (t === T.FOREST) [trees, bushes] = [r < 0 ? 9 : 12, 1];
    else if (t === T.BRUSH) [trees, bushes] = [chance(x, y, 1) < 0.2 ? 1 : 0, 5];
    else if (t === T.HILLS) [trees, bushes, rocks] = [chance(x, y, 1) < 0.22 ? 1 : 0, chance(x, y, 2) < 0.5 ? 1 : 0, chance(x, y, 3) < 0.4 ? 1 : 0];
    else if (t === T.MOUNTAINS) {
      // Stones lie in heaps where it is steep, and hardly any on a smooth slope: sown evenly they were pebbles on a dune.
      const i = c + Math.floor(c / o.w);
      const q = [o.corner[i]!, o.corner[i + 1]!, o.corner[i + o.w + 1]!, o.corner[i + o.w + 2]!];
      const steep = Math.max(...q) - Math.min(...q);
      [trees, rocks] = [chance(x, y, 1) < 0.3 ? 1 : 0, steep > 0.15 ? 4 : steep > 0.06 ? 1 : chance(x, y, 3) < 0.12 ? 1 : 0];
    }
    else if (t === T.FIELD) [trees, bushes] = [grove ? [2, 1, 1, 0][Math.floor(chance(x, y, 1) * 4)]! : chance(x, y, 1) < 0.07 ? 1 : 0, chance(x, y, 2) < (grove ? 0.45 : 0.16) ? 1 : 0];
    else if (t === T.ROAD) bushes = chance(x, y, 2) < 0.25 ? 1 : 0;
    if (t === T.MOUNTAINS && o.corner[c + Math.floor(c / o.w)]! > 4.4) trees = 0;
    this.standsAt(x, y);
    if (r >= 0 && (t === T.CITY || isWet(t))) return;
    for (let k = 0; k < trees + bushes + rocks; k++) {
      // (Another place when the first is in the river.)
      const p = [k, k + 31, k + 62].map((n) => this.spot(r, x, y, n, k < trees ? 0.1 : 0.05)).find((q) => q && this.dry(q[0], q[1], k < trees ? 0.2 : 0.3));
      if (!p) continue;
      const v = chance(x, y, k + 20);
      if (k < trees && t === T.FOREST) this.wooded(p[0], p[1], k, r < 0 ? 0.56 : 0.48);
      else if (k < trees) this.tree(p[0], p[1], k, grove ? 0.66 : 0.44, 0.74 + 0.6 * v, grove);
      else if (k < trees + bushes) {
        const s = t === T.ROAD ? 0.09 : 0.11 + 0.08 * v;
        this.add('bush', p[0], p[1], v * 6.28, s * 1.2, s * 1.2, s, (t === T.HILLS || (t === T.BRUSH && v > 0.6) ? TONE.heather : TONE.bush) + v * 0.99);
      } else {
        const nth = k - trees - bushes;
        const s = t === T.MOUNTAINS ? (rocks < 4 ? 0.13 + 0.1 * v : [0.24, 0.15, 0.08, 0.07][nth]! * (0.85 + 0.4 * v)) : 0.12 + 0.16 * v * v;
        this.add('rock', p[0], p[1], v * 6.28, s, s, s * 1.1, TONE.rock + v * 0.99);
      }
    }
    if (t === T.FOREST ? r >= 0 || far < 4 : t === T.FIELD || t === T.BRUSH || t === T.HILLS) this.under(c, r, x, y, t === T.FOREST);
  }
  /** One of a wood's trees, by what the nearest corner is. */
  private wooded(x: number, y: number, k: number, size: number): void {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    const what = this.corner(cx, cy);
    const [ix, iy] = [Math.floor(x), Math.floor(y)];
    const [p, q] = [chance(ix, iy, k + 230), chance(ix, iy, k + 250)];
    const near = Math.hypot(x - cx, y - cy);
    if (what === GLADE && p < 0.85) return;
    // (Little grows under a giant.)
    if (what === GIANT && near < 0.4 && p < 0.7) return;
    const young = what === GIANT ? near < 0.45 : what === GLADE ? true : what === THICKET ? q < 0.75 : q < 0.2;
    this.tree(x, y, k, size, young ? 0.42 + 0.3 * p : 0.78 + 0.62 * p * p);
  }
  /** Ferns under the trees; and where a wood meets the open land, young trees and bushes that go out from it. */
  private under(c: number, r: number, x: number, y: number, forest: boolean): void {
    const { o } = this;
    if (forest) {
      const { woods } = LANDS[o.atlas.land[o.atlas.near[c]!]!]!;
      if (woods === 'dark' && r >= 0 && (/web/i.test(o.map.names[r]!) || /\b(cob)?webs?\b/i.test(o.map.descs[r]!))) {
        for (let k = 0; k < 4; k++) {
          const [a, b] = [k & 1, k >> 1];
          const v = chance(x, y, k + 760);
          if (v < 0.53 || onStairs(stairsOf(o), r, a, b, 0.12)) continue;
          const s = 0.33 + 0.16 * v;
          this.add('web', x + a + (0.5 - a) * 0.16, y + b + (0.5 - b) * 0.16, v * 60, s, s, s * 1.15, TONE.web + v * 0.99);
        }
      }
      const most = woods === 'dark' ? 1 : woods === 'needles' ? 2 : 3;
      for (let k = 0; k < most; k++) {
        const p = this.spot(r, x, y, k + 700, 0.02);
        if (!p || chance(x, y, k + 710) < 0.25 || !this.dry(p[0], p[1], 0.1)) continue;
        const [v, open] = [chance(x, y, k + 720), this.corner(Math.round(p[0]), Math.round(p[1])) === GLADE];
        const s = (open ? 0.13 : 0.09) + 0.06 * v;
        this.add('fern', p[0], p[1], v * 40, s, s, s * 1.1, TONE.fern + chance(x, y, k + 730) * 0.99);
      }
      return;
    }
    for (let d = 0; d < 4; d++) {
      if (o.kind[c + [o.w, -o.w, 1, -1][d]!] !== T.FOREST) continue;
      for (let k = 0; k < 3; k++) {
        const [a, v] = [chance(x, y, d * 9 + k + 740), chance(x, y, d * 9 + k + 780)];
        const out = 0.5 - 0.3 * v * v;
        const [u, w] = [0.5 + (d < 2 ? a - 0.5 : DX[d]! * out), 0.5 + (d < 2 ? DY[d]! * out : a - 0.5)];
        const young = v < 0.4;
        if (chance(x, y, d * 9 + k + 820) < 0.3 || (r >= 0 && !this.open(r, u, w, young ? 0.08 : 0.05, 0.29)) || !this.dry(x + u, y + w, 0.15)) continue;
        if (young) this.tree(x + u, y + w, d * 3 + k + 9, 0.48, 0.42 + 0.7 * v);
        else {
          const s = 0.09 + 0.09 * chance(x, y, d * 9 + k + 860);
          this.add('bush', x + u, y + w, a * 40, s * 1.2, s * 1.2, s, TONE.bush + a * 0.99);
        }
      }
    }
  }

  /** Vines on their rows, fruit trees in lines. (Corn, furrows and cabbages are painted: dusk/paint.ts.) */
  private crops(r: number, x: number, y: number, lay: number): void {
    const [vines, orchard] = [tilled(lay) === LAY.VINES, tilled(lay) === LAY.ORCHARD];
    if (!vines && !orchard) return;
    const n = vines ? 5 : 2;
    for (let i = 0; i < ROWS; i++) for (let k = 0; k < n; k++) {
      if (orchard && i === 1) continue;
      const [a, b] = [(i + 0.5) / ROWS, (k + 0.5) / n];
      const [u, v] = lay & LAY.ALONG ? [a, b] : [b, a];
      if (Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) < 0.19 || !this.open(r, u, v, vines ? 0.02 : 0.06) || !this.dry(x + u, y + v)) continue;
      const q = chance(x, y, 230 + i * 8 + k) * 0.99;
      const s = vines ? 0.075 + 0.015 * q : 0.25 + 0.05 * q;
      if (vines) this.add('bush', x + u, y + v, q * 6.28, s * 1.25, s * 1.25, s * 1.7, TONE.bush + 0.35 * q);
      else this.add('oak', x + u, y + v, q * 6.28, s * 1.05, s * 1.05, s, (q > 0.8 ? TONE.beech : TONE.oak) + 0.5 * q);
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

  /** Where there is water near (shore.ts `known`): from when it is known what the river goes on under. */
  private damp: Uint8Array | null = null;
  /** No water there, or less than so much. */
  dry(x: number, y: number, much = 0.3): boolean {
    return waterNear(this.o, x, y, this.over, (this.damp ??= new Uint8Array(this.o.w * this.o.h))) < much;
  }
  /** Nobody walks there: off the middle, the ways out and the stairs. */
  private open(r: number, u: number, v: number, wide: number, middle = 0): boolean {
    const { o } = this;
    if (Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) < middle || onStairs(stairsOf(o), r, u, v, wide * 0.6)) return false;
    for (let d = 0; d < 4; d++) {
      if ((o.side[r * 4 + d]! & 7) === SIDE.WALL) continue;
      const across = d < 2 ? Math.abs(u - 0.5) : Math.abs(v - 0.5);
      const along = d === 0 ? v - 0.5 : d === 1 ? 0.5 - v : d === 2 ? u - 0.5 : 0.5 - u;
      if (along > 0 && across < 0.17 + wide) return false;
    }
    return true;
  }
  /** A place for a thing in the cell that is in nobody's way, or null. */
  private spot(r: number, x: number, y: number, k: number, wide: number): [number, number] | null {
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
      if (this.open(r, u, v, wide)) return [x + u, y + v];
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
      if (this.over(r) || this.over(to) || this.gone(to) || (to >= 0 && o.earth[to] === MOUND)) continue;
      if ((s & 7) === SIDE.DOOR || (s & 7) === SIDE.HIDDEN || (to >= 0 && ((back & 7) === SIDE.DOOR || (back & 7) === SIDE.HIDDEN))) continue;
      if (to < 0 || o.inside[to] !== OUTSIDE || (s & NEXT && (s & 7) !== SIDE.WALL) || (back & NEXT && (back & 7) !== SIDE.WALL)) continue;
      const [a, b] = [terrainOf(o, r), terrainOf(o, to)];
      if (isWet(a) || isWet(b)) {
        // Stones in the stream; in the middle of the water a few that stand together, somewhere along the side: three in a row on every side were beads on a string.
        if (isWet(a) && isWet(b)) {
          const at = 0.22 + 0.56 * chance(x, y, 60 + d);
          for (let k = 0; k < 3; k++) {
            const t = at + (k ? (k - 1.5) * 0.22 + 0.08 * (chance(x, y, k + d * 9 + 62) - 0.5) : 0);
            const off = (chance(x, y, k * 5 + d + 9) - 0.5) * 0.18;
            const s = [0.11, 0.05, 0.07][k]! * (0.75 + 0.6 * chance(x, y, k + d * 9));
            const v = chance(x, y, k * 11 + d) * 0.99;
            this.add('rock', d === 0 ? x + t : x + 1 + off, d === 0 ? y + 1 + off : y + t, v * 6.28, s * 1.25, s, s * 0.8, TONE.rock + v);
          }
        } else for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.07 + 0.05 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.MOUNTAINS || b === T.MOUNTAINS || (a === T.HILLS && b === T.HILLS)) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'rock', 0.15 + 0.1 * chance(x, y, k + d * 9), TONE.rock);
      } else if (a === T.CITY || b === T.CITY) continue;
      else if (a === T.FOREST || b === T.FOREST) {
        for (let k = 0; k < 3; k++) this.on(d, x, y, k, 3, 'bush', 0.15 + 0.06 * chance(x, y, k + d * 9), TONE.bush);
      } else if (a === T.ROAD || b === T.ROAD || chance(x >> 3, y >> 3, 7) < 0.4) continue;
      else {
        const edge = edgeOf(o, r);
        const v = chance(x, y, 170 + d);
        // (A way may go out there and not to the room beside.)
        const way = (s & 7) !== SIDE.WALL || (back & 7) !== SIDE.WALL;
        if (edge === 'grass') for (let k = 0; k < 5; k++) this.on(d, x, y, k, 5, 'reed', 0.17 + 0.06 * chance(x, y, k + d * 9), TONE.reed, way);
        // Some bushes, each of its own size: no string of beads. (A bank has a gorse here and there, or none.)
        const [n, large] = edge === 'hedge' ? [0, 0] : edge === 'bank' ? [v < 0.35 ? 0 : v < 0.8 ? 1 : 2, 0.10] : edge === 'grass' ? [1, 0.07] : [v < 0.5 ? 2 : 3, 0.08];
        for (let k = 0; k < n; k++) {
          const s = chance(x, y, 180 + k + d * 9);
          this.on(d, x, y, n === 1 ? Math.floor(v * 40) % 3 : k, Math.max(3, n), 'bush', large + 0.09 * s * s, edge === 'bushes' ? TONE.bush : s < 0.5 ? TONE.heather : TONE.bush, way);
        }
      }
    }
  }
  private on(d: number, x: number, y: number, k: number, n: number, kind: Kind, s: number, tone: number, way = false): void {
    const t = (k + 0.5 + (chance(x, y, k * 3 + d) - 0.5) * 0.5) / n;
    if (way && Math.abs(t - 0.5) < 0.2) return;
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
    this.walls(r, x, y, 'crag', ROCKS.ROUGH + lookOf(this.o, r), 0.2, isTunnel(this.o, r) ? 0.33 : 0.36);
  }
  /** A hall hewn in the rock. */
  private hall(r: number, x: number, y: number): void {
    this.walls(r, x, y, 'hewn', smial(this.o, r) ? TONE.clay : ROCKS.HEWN + lookOf(this.o, r), 0.15, 0.36);
    const v = chance(x, y, 78);
    for (const [u, w, s] of pillarsOf(this.o, r, v)) if (!onStairs(stairsOf(this.o), r, u, w, s * 0.5)) this.add('pillar', x + u, y + w, 0, s, s, 0.4, ROCKS.PILLAR + lookOf(this.o, r) + v * 0.99, this.cave[r]! + 1);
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
      const [kind, tone, wide] = same && kindHere === 'crag' && isHall(o, to) ? (['hewn', ROCKS.HEWN + lookOf(o, to), 0.15] as const) : ([kindHere, toneHere, wideHere] as const);
      const back = to < 0 ? 0 : o.side[to * 4 + (d ^ 1)]!;
      const [mx, my] = [x + 0.5 + DX[d]! * 0.5, y + 0.5 + DY[d]! * 0.5];
      const turn = d < 2 ? 0 : Math.PI / 2;
      const v = chance(x, y, d + 40) * 0.99;
      const h = high * (0.92 + 0.16 * v);
      const [mine, its] = [perils(o)[r]!, to < 0 ? 0 : perils(o)[to]!];
      // (The light of lava lies on the walls round it.)
      const lit = burning(mine) || burning(its) ? tone + ROCKS.HOT : tone;
      const kindOf = s & 7;
      const open = kindOf !== SIDE.WALL && (s & NEXT || to < 0) ? kindOf : back & NEXT ? back & 7 : SIDE.WALL;
      if (open === SIDE.WALL) {
        this.add(kind, mx, my, turn, 1 + wide, wide, h, lit + v, group);
        continue;
      }
      // (Nothing stands between a bridge and what it goes over.)
      if (gapes(mine) && gapes(its)) continue;
      // An opening, 0.36 wide, with or without a door.
      for (const k of [-1, 1]) this.add(kind, mx + (d < 2 ? k * 0.35 : 0), my + (d < 2 ? 0 : k * 0.35), turn, 0.34, wide, h, lit + v, group);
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
    const tree = (TREES as readonly Kind[]).includes(kind);
    for (let c = 0; c < chunks; c++) {
      const l = lists?.get(c);
      if (!l) continue;
      if ((some += l.n / EACH) > 1500) (some = 0), yield;
      // Shuffled, the same way each time: the first of a chunk are spread over it; the giants first, the young trees last.
      const m = l.n / EACH;
      const size = (i: number): number => l.data[i * EACH + 3]!;
      const low = (i: number): number => (!tree || size(i) > 0.62 ? 0 : size(i) > 0.33 ? 1 : 2);
      const order = Array.from({ length: m }, (_, i) => i).sort((a, b) => low(a) - low(b) || mix32(a * 2654435 + 7) - mix32(b * 2654435 + 7));
      order.forEach((from, i) => data.set(l.data.subarray(from * EACH, (from + 1) * EACH), (start[c]! + i) * EACH));
    }
    this.lists.delete(kind);
    return { data, start };
  }
}
