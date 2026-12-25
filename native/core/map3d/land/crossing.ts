// What people have made by the water and under the rock, read out of the map:
// bridges and what they are of, boats at the shore, ferries, and fires and
// torches in caves. Pure.

import { DIR_COUNT, LOAD_FLAGS, type MapData } from '../../../../src/map/model';
import { BUILDING, CAVE, NEXT, OUTSIDE, SIDE, T, type World, heightAt, inRock, isWet } from '../world';

export const DX = [0, 0, 1, -1] as const;
export const DY = [1, -1, 0, 0] as const;

/** How far a bridge goes from the middle of its room: a little in on the land. */
export const SPAN = 0.76;
export interface Bridge {
  /** It goes north and south (else east and west). */
  north: boolean;
  stone: boolean;
  /** One of the great old ones: of three arches. */
  great: boolean;
  /** Its height in the middle without the arch, how much it rises along its way, and the arch. */
  at: number;
  slope: number;
  arch: number;
}

const BRIDGE = /bridge/i;
/** The room is beside the bridge, or below it; or it is no work of hands. */
const NOT = /\b(under|beneath|below|near|nearing|before|behind|after|by|approaching|(north|south|east|west|end|path|trail|road|foot|top) (of|by|to|near)|overlook|natural|drawbridge)\b|bridgefields|crossing at|trail between|\binn\b/i;
const WOOD = /wood|plank|rope|rickety|log\b|tree|trunk|flimsy|creaking|decrepit|rotten|hastily|web\b/i;
const GREAT = /brandywine|\blast bridge|mitheithel|bruinen|great|mighty/i;
const STONE = /stone|graceful|arched|\blast\b|brandywine|iron|gilded|mountain/i;

/** The room of layer 0 on that side, or -1. */
export function next(o: World, r: number, d: number): number {
  const c = (o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0;
  return o.room[c + [o.w, -o.w, 1, -1][d]!] ?? -1;
}
const wetRoom = (o: World, r: number): boolean => r >= 0 && isWet(o.map.terrain[r]!) && o.inside[r] !== CAVE;

/**
 * Is that room a bridge: a way from land to land with water beside. `joins`: it lies between two that are, so that water on
 * one side is enough when nothing leads out on the other.
 */
export function bridgeAt(o: World, r: number, joins = false): Bridge | null {
  const { map } = o;
  if (map.z[r] !== 0 || o.inside[r] !== OUTSIDE) return null;
  const name = map.names[r]!;
  const named = BRIDGE.test(name) && !NOT.test(name);
  if (!named && (map.terrain[r] !== T.ROAD || /\bford\b/i.test(name))) return null;
  const land = (d: number): boolean => {
    const to = next(o, r, d);
    const s = o.side[r * 4 + d]!;
    return to >= 0 && !!(s & NEXT) && (s & 7) !== SIDE.WALL && !wetRoom(o, to);
  };
  for (const [a, b, c, d] of [[0, 1, 2, 3], [2, 3, 0, 1]] as const) {
    if (!land(a) || !land(b)) continue;
    const wet = Number(wetRoom(o, next(o, r, c))) + Number(wetRoom(o, next(o, r, d)));
    if (wet < (named || (joins && !land(c) && !land(d)) ? 1 : 2)) continue;
    const stone = STONE.test(name) || (!WOOD.test(name) && ![0, 1, 2, 3, 4, 5].some((e) => WOOD.test(map.doorNames.get(r * DIR_COUNT + e) ?? '')) && (map.terrain[r] === T.ROAD || map.terrain[r] === T.CITY));
    const north = a === 0;
    const [x, y] = [map.x[r]! + 0.5, map.y[r]! + 0.5];
    const at = (s: number): number => heightAt(o, x + (north ? 0 : s * SPAN), y + (north ? s * SPAN : 0));
    const [from, to] = [at(-1), at(1)];
    return { north, stone, great: stone && (joins || GREAT.test(name)), at: (from + to) / 2 + 0.02, slope: (to - from) / (2 * SPAN), arch: stone ? 0.13 : 0.06 };
  }
  return null;
}
/** The deck's height so far along from the middle. */
export const deckAt = (b: Bridge, s: number): number => b.at + b.slope * s + b.arch * (1 - Math.min(1, (s / SPAN) ** 2));

/** A ferry that lies in the river is a room of its own in the map. */
export const ferryAt = (o: World, r: number): boolean =>
  o.map.z[r] === 0 && o.inside[r] === BUILDING && /\bferry\b/i.test(o.map.names[r]!) && !/dock|quay|landing|house|inn\b/i.test(o.map.names[r]!) && [0, 1, 2, 3].some((d) => wetRoom(o, next(o, r, d)));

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
export function burns(map: Pick<MapData, 'names' | 'descs' | 'light'>, r: number): 'fire' | 'torch' | null {
  const name = map.names[r]!;
  const desc = map.descs[r]!.replace(/\s+/g, ' ');
  const dead = /burnt|shattered|abandoned|ruin|cold|disused/i.test(name);
  const says = desc.split(/[.;!?] /).filter((s) => !COLD.test(s));
  if (!dead && (CAMP.test(name) || says.some((s) => FIRE.test(s)))) return 'fire';
  if (dead) return null;
  if (TORCH.test(name) || says.some((s) => TORCH.test(s))) return 'torch';
  return map.light[r] === LIT && !DAY.test(name) && !DAY.test(desc) ? 'torch' : null;
}
