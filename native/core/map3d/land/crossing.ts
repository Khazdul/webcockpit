// What people have made by the water and under the rock, read out of the map:
// bridges and what they are of, boats at the shore, ferries, and fires and
// torches in caves. Pure.

import { DIR_COUNT, LOAD_FLAGS, type MapData } from '../../../../src/map/model';
import { FOLK, folkAt } from './dusk/folk';
import { BRIDGE, NOT } from '../waters';
import { BUILDING, CAVE, NEXT, OUTSIDE, SIDE, T, type World, heightAt, inRock, isWet } from '../world';
import { type Told, flat, tells } from '../told';

export const DX = [0, 0, 1, -1] as const;
export const DY = [1, -1, 0, 0] as const;

/** How far a bridge goes from the middle of its room: a little in on the land. */
export const SPAN = 0.76;
/** What a bridge is (dusk/bridges.ts makes them). `road`: one of several rooms in a row, on even arches from land to land. */
export const STYLES = ['stone', 'great', 'ruin', 'dwarf', 'elf', 'hobbit', 'slab', 'iron', 'gilded', 'plank', 'old', 'covered', 'rope', 'log', 'logs', 'road'] as const;
export type Style = (typeof STYLES)[number];
/** Of a row: its end on the lower side, its middle, its end on the higher; else it stands alone. */
export type Part = 'alone' | 'from' | 'mid' | 'to';
export interface Bridge {
  /** It goes north and south (else east and west). */
  north: boolean;
  style: Style;
  part: Part;
  /** Its parapet has fallen. */
  worn: boolean;
  /** Its height at its ends, in the middle, and how much it rises along its way. */
  at: number;
  slope: number;
}
/** Not of wood. */
export const ofStone = (s: Style): boolean => STYLES.indexOf(s) < STYLES.indexOf('iron') || s === 'road';

const round = (t: number): number => 1 - t * t;
const PROFILE: Readonly<Record<Style, (t: number) => number>> = {
  stone: (t) => 0.13 * round(t), great: (t) => 0.12 * round(t), ruin: (t) => 0.11 * round(t), dwarf: (t) => 0.1 * (1 - t ** 4), elf: (t) => 0.17 * round(t), hobbit: (t) => 0.13 * round(t),
  slab: (t) => 0.05 * round(t), iron: (t) => 0.08 * (1 - t ** 4), gilded: (t) => 0.025 - 0.01 * round(t), plank: (t) => 0.06 * round(t), old: (t) => 0.045 * round(t), covered: (t) => 0.06 * (1 - t ** 4),
  rope: (t) => 0.025 - 0.04 * round(t), log: (t) => 0.035 * (1 - t ** 4), logs: (t) => 0.03 * (1 - t ** 4), road: () => 0,
};
const ROAD = 0.13;
/** How high the deck is so far along from the middle, over the line between its ends. */
export function rise(style: Style, part: Part, s: number): number {
  if (style !== 'road') return PROFILE[style](Math.min(1, Math.abs(s) / SPAN));
  if (part === 'mid') return ROAD;
  const t = Math.min(1, Math.max(0, ((part === 'to' ? -s : s) + SPAN) / 0.62));
  return ROAD * t * (2 - t);
}

const WOOD = /wood|plank|rope|rickety|log\b|tree|trunk|flimsy|creaking|decrepit|rotten|hastily|web\b/i;
/** Water on that side: a room's, or the land's own (waters.ts). */
const wetBeside = (o: World, r: number, d: number): boolean => {
  const to = next(o, r, d);
  return to >= 0 ? wetRoom(o, to) : isWet(o.kind[(o.map.y[r]! + DY[d]! - o.y0) * o.w + o.map.x[r]! + DX[d]! - o.x0]!);
};
/** What a bridge is of, by its name (first) and by what one sees on it, the most telling first. */
const SAYS: readonly (readonly [Style, RegExp | null, RegExp | null])[] = [
  ['gilded', /suspension/i, null], ['covered', /covered bridge/i, null], ['iron', /\biron\b/i, null],
  ['log', /\b(fallen tree|tree bridge|trunk)\b/i, null], ['logs', null, /\b(logs (have been|are|were)|carved logs)\b/i], ['slab', null, /\brock slab\b/i],
  ['rope', /\brope\b/i, /\brock in the wind|rope[- ]bridge\b/i], ['ruin', /crumbled|ruined|collapsed/i, null], ['great', /brandywine|\blast bridge|great|mighty/i, null],
  ['old', /rickety|flimsy|creaking|decrepit|rotten|rotting/i, /\b(rickety|flimsy|rotten) (wooden )?bridge/i],
];
const TIMBER = /\b(wooden|(solid|sturdy) wood|timbers|planks of wood)\b/i;
const DWARF = /\bdwar(f|ves|ven)\b/i;
const ELVEN = /graceful|slender|gracefully|white stone/i;
const TELLS = { TIMBER: 1 << SAYS.length, DWARF: 2 << SAYS.length } as const;
/** A bit for each of SAYS that the description has, and TELLS. */
const made = tells('bridge', (d) => SAYS.reduce<number>((all, [, , re], i) => all | (re?.test(flat(d)) ? 1 << i : 0), (TIMBER.test(flat(d)) ? TELLS.TIMBER : 0) | (DWARF.test(flat(d)) ? TELLS.DWARF : 0)));
/** `timber`: the map says that it is of wood. `says`: `made`. */
function styleOf(name: string, says: number, folk: number, timber: boolean): Style {
  const said = SAYS.find(([, n], i) => n?.test(name) || says & (1 << i));
  if (said) return said[0];
  if (folk === 2 || ELVEN.test(name)) return 'elf';
  if (folk === 1) return 'hobbit';
  if (timber || says & TELLS.TIMBER) return 'plank';
  return says & TELLS.DWARF || folk === 3 ? 'dwarf' : 'stone';
}

/** The room of layer 0 on that side, or -1. */
export function next(o: World, r: number, d: number): number {
  const c = (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
  return o.room[c + [o.w, -o.w, 1, -1][d]!] ?? -1;
}
const wetRoom = (o: World, r: number): boolean => r >= 0 && isWet(o.map.terrain[r]!) && o.inside[r] !== CAVE;

const CLEFT = /\b(chasm|ravine|gorge|canyon|fissure|gully|crevice|abyss|gulch)\b/i;
const clefts = tells('cleft', (d, name) => /bridge/i.test(name) && CLEFT.test(d));
/**
 * A bridge over a cleft in the dry land, by its own words: which way it goes; `natural`: the rock itself is the bridge.
 * (One up in the trees has no cleft under it.)
 */
export function cleftAt(o: World, r: number): { north: boolean; natural: boolean } | null {
  const { map } = o;
  if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE || isWet(map.terrain[r]!)) return null;
  const name = map.names[r]!;
  const natural = /\bnatural bridge\b/i.test(name);
  if (!natural && !/drawbridge$/i.test(name) && (!BRIDGE.test(name) || NOT.test(name))) return null;
  if (!clefts(map, r) && !CLEFT.test(name)) return null;
  if ([0, 1, 2, 3].some((d) => wetRoom(o, next(o, r, d)))) return null;
  const goes = (d: number): number => ((o.side[r * 4 + d]! & 7) === SIDE.WALL ? 0 : next(o, r, d) < 0 ? 1 : 2);
  const [y, x] = [goes(0) + goes(1), goes(2) + goes(3)];
  return x === y ? null : { north: y > x, natural };
}

/**
 * Is that room a bridge: a way from land to land with water beside. `joins`: it lies between two that are, so that water on
 * one side is enough when nothing leads out on the other.
 */
export function bridgeAt(o: World, r: number, joins = false): Bridge | null {
  const { map } = o;
  if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) return null;
  const name = map.names[r]!;
  const named = BRIDGE.test(name) && !NOT.test(name);
  const cleft = cleftAt(o, r);
  if (cleft) return cleft.natural ? null : { north: cleft.north, style: styleOf(name, made(map, r), folkAt(o, r), WOOD.test(name)), part: 'alone', worn: /ruin|crumbl|decay/i.test(name), ...line(o, r, cleft.north, SPAN, SPAN) };
  if (!named && (map.terrain[r] !== T.ROAD || /\bford\b/i.test(name))) return null;
  const land = (d: number): boolean => {
    const to = next(o, r, d);
    const s = o.side[r * 4 + d]!;
    return to >= 0 && !!(s & NEXT) && (s & 7) !== SIDE.WALL && !wetRoom(o, to);
  };
  // (One that is called a bridge may end at a ford, or where the map has no room beside.)
  const goes = (d: number): boolean => land(d) || (named && (o.side[r * 4 + d]! & 7) !== SIDE.WALL && (next(o, r, d) < 0 || map.terrain[next(o, r, d)] === T.SHALLOW));
  for (const [a, b, c, d] of [[0, 1, 2, 3], [2, 3, 0, 1]] as const) {
    if (!(land(a) && goes(b)) && !(goes(a) && land(b))) continue;
    const wet = Number(wetBeside(o, r, c)) + Number(wetBeside(o, r, d));
    if (wet < (named || (joins && !land(c) && !land(d)) ? 1 : 2)) continue;
    const timber = WOOD.test(name) || [0, 1, 2, 3, 4, 5].some((e) => WOOD.test(map.doorNames.get(r * DIR_COUNT + e) ?? ''));
    const north = a === 0;
    return { north, style: styleOf(name, made(map, r), folkAt(o, r), timber), part: 'alone', worn: /ruin|crumbl/i.test(name), ...line(o, r, north, SPAN, SPAN) };
  }
  return null;
}
/** The line from the land at one end to that at the other, so far from the middle of a room: its height there, its slope. */
function line(o: World, r: number, north: boolean, back: number, on: number): { at: number; slope: number } {
  const [x, y] = [o.map.x[r]! + 0.5, o.map.y[r]! + 0.5];
  const at = (s: number): number => heightAt(o, x + (north ? 0 : s), y + (north ? s : 0));
  const [from, to] = [at(-back), at(on)];
  const slope = (to - from) / (back + on);
  return { at: from + slope * back + 0.02, slope };
}
/** The bridges of the whole land. Those in a row are one, from land to land; what is left between two of them is no island with a bridge's head on each side. */
export function* bridgesOf(o: World): Generator<undefined, Map<number, Bridge>> {
  const all = new Map<number, Bridge>();
  for (let r = 0; r < o.map.roomCount; r++) {
    if (r % 2048 === 0) yield;
    const b = bridgeAt(o, r);
    if (b) all.set(r, b);
  }
  for (const r of [...all.keys()]) for (const d of [0, 2]) {
    const to = next(o, r, d);
    if (to < 0 || all.has(to) || !all.has(next(o, to, d))) continue;
    const b = bridgeAt(o, to, true);
    if (b && b.north === (d === 0)) all.set(to, b);
  }
  for (const [r, b] of all) {
    const on = b.north ? 0 : 2;
    const same = (q: number): boolean => q >= 0 && all.get(q)?.north === b.north && (all.get(q)!.part === 'alone');
    if (b.part !== 'alone' || same(next(o, r, on + 1)) || !same(next(o, r, on))) continue;
    const row = [r];
    for (let q = next(o, r, on); same(q); q = next(o, q, on)) row.push(q);
    row.forEach((q, i) => {
      const [back, to] = [i + SPAN, row.length - 1 - i + SPAN];
      all.set(q, { ...all.get(q)!, style: 'road', part: i === 0 ? 'from' : i === row.length - 1 ? 'to' : 'mid', ...line(o, q, b.north, back, to) });
    });
  }
  return all;
}
/** The deck's height so far along from the middle. */
export const deckAt = (b: Bridge, s: number): number => b.at + b.slope * s + rise(b.style, b.part, s);

/** A pier or a dock out over the water: of boards, of stone, or what the river has left of one. */
export type Pier = 'pier' | 'mole' | 'stumps';
/** `fore` and `aft`: of a ship of two rooms, its bow to the north. */
export type ShipPart = 'mid' | 'deck' | 'quay' | 'fore' | 'aft';
/** The White Ship at its quay, and others: of each of its rooms, what it is there. */
export function shipOf(o: World): Map<number, ShipPart> {
  const is = whiteShip(o);
  // Any other of two rooms: before the mast, and the deck behind.
  const { map } = o;
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || o.inside[r] !== BUILDING || is.has(r) || !/^on the \w+ ship$/i.test(map.names[r]!)) continue;
    const to = next(o, r, 1);
    if (to >= 0 && /deck\b/i.test(map.names[to]!)) is.set(r, 'fore').set(to, 'aft');
  }
  return is;
}
function whiteShip(o: World): Map<number, ShipPart> {
  const { map } = o;
  const is = new Map<number, ShipPart>();
  const mid = map.names.findIndex((n, r) => map.z[r] === 0 && /^(up)?on the white ship$/i.test(n));
  if (mid < 0) return is;
  is.set(mid, 'mid');
  // (The decks lie before and behind; what is below is come to from the side.)
  for (const d of [0, 1]) { const to = next(o, mid, d); if (to >= 0 && /deck/i.test(map.names[to]!)) is.set(to, 'deck'); }
  for (const r of [...is.keys()]) for (const d of [2, 3]) { const to = next(o, r, d); if (to >= 0 && /below deck/i.test(map.names[to]!)) is.set(to, 'quay'); }
  return is.size > 2 ? is : new Map();
}
/** Its deck over the water, amidships and at its ends. */
export const SHIP_UP = [0.13, 0.2] as const;

/** What is under a deck, or is shut. */
const BELOW = /\b(below|under|cabin|hold|galley|hull)\b/i;
/** A deck, a raft or a boat under the open sky; `ship` and `ferry`: what the room is of them. */
export const openDeck = (o: World, r: number, ship: ShipPart | undefined, ferry: boolean): boolean => ((ship !== undefined && ship !== 'quay') || ferry) && !BELOW.test(o.map.names[r]!);

/** Its deck is so much over the land. */
export const PIER_UP = 0.03;
const PIER = /\b(piers?|jetty|docks?)\b/i;
const NOPIER = /\b(near|natural|by a|ship ?yard)\b|lighthouse/i;
/** 1: it stands on posts; 2: it is of wood; 4: of stone. */
const pierSaid = tells('pier', (d, name) => (PIER.test(name) ? (/\bpillars|posts\b/i.test(flat(d)) ? 1 : 0) | (/\b(wood(en)?|planks?|boards|logs)\b/i.test(flat(d)) ? 2 : 0) | (/\bblocks of|natural rocks|the rocks are|stone (pier|jetty|dock|harbour)/i.test(flat(d)) ? 4 : 0) : 0));
export function pierAt(o: World, r: number): Pier | null {
  const name = o.map.names[r]!;
  if (o.map.z[r] !== 0 || o.inside[r] !== OUTSIDE || !PIER.test(name) || NOPIER.test(name)) return null;
  const c = (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
  if (![o.w, -o.w, 1, -1].some((d) => isWet(o.kind[c + d] ?? 0))) return null;
  const is = pierSaid(o.map, r);
  if (isWet(o.map.terrain[r]!) && is & 1) return 'stumps';
  if (is & 2) return 'pier';
  return folkAt(o, r) === FOLK.ELF || is & 4 ? 'mole' : 'pier';
}
/** Does a way go through shallow water there: along x (0), along y (1), or none (-1)? */
export function fordAt(o: World, r: number): number {
  const { map } = o;
  if (map.z[r] !== 0 || map.terrain[r] !== T.SHALLOW || o.inside[r] === CAVE || !/\b(ford|stepping|crossing)\b/i.test(map.names[r]!) || /\b(near|nearing|close to|approaching)\b/i.test(map.names[r]!)) return -1;
  const goes = (d: number): number => {
    const to = next(o, r, d);
    return to < 0 || (o.side[r * 4 + d]! & 7) === SIDE.WALL || wetRoom(o, to) ? 0 : map.terrain[to] === T.ROAD ? 2 : 1;
  };
  const [x, y] = [goes(2) + goes(3), goes(0) + goes(1)];
  return x + y === 0 ? -1 : x > y ? 0 : 1;
}

/** On its way, or at a quay it is only named after. */
const ABOARD = /^aboard the ferry\b/i;
/** 1: a boat; 2: with a sail; 4: along a rope. */
const ferrySaid = tells('ferry', (d, name) => (/\bferry\b/i.test(name) ? (/\b(vessel|boat)\b/i.test(d) ? 1 : 0) | (/\bsailing boat\b|\briding through the waves\b/i.test(d) ? 2 : 0) | (/\brope that\b/i.test(flat(d)) ? 4 : 0) : 0));
/** A ferry that lies in the river is a room of its own in the map. */
export const ferryAt = (o: World, r: number): boolean =>
  o.map.z[r] === 0 && o.inside[r] === BUILDING && /\bferry\b/i.test(o.map.names[r]!) && (ABOARD.test(o.map.names[r]!) || (!/dock|quay|landing|house|inn\b/i.test(o.map.names[r]!) && ([0, 1, 2, 3].some((d) => wetRoom(o, next(o, r, d))) || (ferrySaid(o.map, r) & 1) !== 0)));
/** Where the map has the same boat at its quay too, beside the one that is on its way: a landing stage out to it; which way the boat lies, or -1. */
export function stageAt(o: World, r: number): number {
  const { map } = o;
  if (!ferryAt(o, r) || ABOARD.test(map.names[r]!)) return -1;
  for (let d = 0; d < 4; d++) {
    const q = o.room[(map.y[r]! + [1, -1, 0, 0][d]! - o.y0) * o.w + map.x[r]! + [0, 0, 1, -1][d]! - o.x0] ?? -1;
    if (q >= 0 && ABOARD.test(map.names[q]!) && ferryAt(o, q)) return d;
  }
  return -1;
}
/** What it is: a raft that is pushed, one that goes along a rope, a boat with a sail. */
export const ferryOf = (o: World, r: number): 'ferry' | 'ropeferry' | 'skiff' =>
  ferrySaid(o.map, r) & 2 ? 'skiff' : ferrySaid(o.map, r) & 4 ? 'ropeferry' : 'ferry';

const BOATS = (1 << (LOAD_FLAGS as readonly string[]).indexOf('boat')) | (1 << (LOAD_FLAGS as readonly string[]).indexOf('ferry'));
const HARBOUR = /\b(docks?|quays?|pier|jetty|wharf|hythe|boat ?house)\b/i;
/** On which side of the room a boat rides on the water, or -1. */
export function boatAt(o: World, r: number): number {
  const { map } = o;
  if (map.z[r] !== 0 || inRock(o.inside[r]!) || (!(map.loadFlags[r]! & BOATS) && !HARBOUR.test(map.names[r]!))) return -1;
  for (const d of [1, 3, 2, 0]) {
    const to = next(o, r, d);
    if (wetRoom(o, to) && (map.terrain[to] === T.WATER || map.terrain[to] === T.SHALLOW)) return d;
  }
  return -1;
}

const CAMPS = /\bcamp(fire|site)?\b/i;
/** Nobody is there now, or it is only near by. */
const LEFT = /abandoned|deserted|discarded|empty|ruin|\bold\b|\b(west|east|north|south|edge|outside|before|behind|near|overlooking|above|entrance|leading|path|road|trail|track|front)\b/i;
/** Is there a camp with a fire in that room under the sky? */
export const campAt = (o: World, r: number): boolean => o.map.z[r] === 0 && o.inside[r] === OUTSIDE && CAMPS.test(o.map.names[r]!) && !LEFT.test(o.map.names[r]!) && !isWet(o.map.terrain[r]!);
/** Where in the room it burns. */
export const CAMP_AT = [0.22, 0.7] as const;

const FIRE = /\b(camp ?fire|bonfire|hearth|fireplace|(cooking|central|small|tiny|large|low|crackling|sizzling|roaring) fire|fire (is )?(burning|in the (forge|middle|centre))|fire blazes|forge's fire)\b/i;
const TORCH = /\btorch(es|lit)?\b/i;
/** It burns no more, or is somewhere else, or is only spoken of. */
const COLD = /\b(remains?|remaining|ashes|burn(ed|t)[ -]out|long (since|burnt|ago|for)|ago|scorch\w*|reminders?|destroyed|old|empty|broken|chopped|unlit|recent|at times|a single burnt|holders?|mounts?|stays|your|no torches|materials|light a|a torch or|torch or|of a lamp|have hung|died|as if|to the (north|south|east|west)|in the (north|south|east|west)|from the (north|south|east|west|torches)|holding a|(would|can|could) be seen|one can|opportunity|serv(es|ed)|ready|in case|obvious)\b/i;
const CAMP = /\bcamp( ?site)?\b|\bforges?\b|fireplace/i;
const DAY = /sun|daylight|crystal|glow|star|lava|molten|moon|fung|lichen/i;
/** The map's own word for a room that is lit (`MapData.light`). */
const LIT = 2;

/** What burns in a room under the rock. */
export function burns(map: Told & Pick<MapData, 'light'>, r: number): 'fire' | 'torch' | null {
  // (A room's words are read once: many ask, and it is a lot to read.)
  let had = BURNS.get(map);
  if (!had) BURNS.set(map, (had = []));
  const was = had[r];
  return was === undefined ? (had[r] = read(map, r)) : was;
}
const BURNS = new WeakMap<object, ('fire' | 'torch' | null)[]>();
/** 1: a fire, 2: a torch, 4: another light. (A sentence that has it gone out, or elsewhere, does not count.) */
const lights = tells('light', (d) => {
  const says = flat(d).split(/[.;!?] /).filter((s) => !COLD.test(s));
  return (says.some((s) => FIRE.test(s)) ? 1 : 0) | (says.some((s) => TORCH.test(s)) ? 2 : 0) | (DAY.test(flat(d)) ? 4 : 0);
});
function read(map: Told & Pick<MapData, 'light'>, r: number): 'fire' | 'torch' | null {
  const name = map.names[r]!;
  const is = lights(map, r);
  const dead = /burnt|shattered|abandoned|ruin|cold|disused/i.test(name);
  if (!dead && (CAMP.test(name) || is & 1)) return 'fire';
  if (dead) return null;
  if (TORCH.test(name) || is & 2) return 'torch';
  return map.light[r] === LIT && !DAY.test(name) && !(is & 4) ? 'torch' : null;
}
