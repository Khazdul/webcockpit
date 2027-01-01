// Which rooms with a building's terrain are halls in the rock, not houses: the
// map says "indoors" of a cottage and of Durin's guardrooms alike. Read from
// what lies beside and where the ways lead (caves or the sky), from the
// name, the area and the words of the room, and then from its fellows: rooms
// that hang together are mostly of a kind. Pure.

import type { Slow } from './slow';
import { DIR_COUNT, type MapData } from '../../../src/map/model';
import { type Told, tells } from './told';

/** Names that are in the rock or the earth, whatever is beside. */
const ROCK = /\b(tunnels?|caves?|caverns?|mines?|miners'?|mineshaft|shaft|chasm|grotto|cairn|burrows?|barrows?|(burial )?mound|tombs?|crypts?|catacombs?|underground|subterranean|hewn|lairs?|den|dungeons?|pits?|hollow(ed)?|crevice|cistern|hole|(in|inside|within|beneath|under) the (rock|mountain|earth))\b/i;
/** Hobbits' holes: in a hill, round and warm. */
export const SMIAL = /\b(smials?|hobbit (hole|home)|lockholes)\b/i;
/** Its words say that one stands in one. */
export const smialSaid = (desc: string): boolean =>
  /\b(you (are in|enter)|this (is )?|inside|home in)\b[^.]{0,30}\b(smial|hobbit[- ]hole)\b|\bthis hole is a\b/i.test(desc) || (SMIAL.test(desc) && /\b(earthen|round\w*|hobbit\w*)\b/i.test(desc));
/** Under a house, or under nothing that is left. */
const BELOW = /\b(cellar|basement|vaults?|prison|escape)\b/i;
/** Names that stand under the sky; the first are so even with a word of the others in them. */
const BUILT = /\b(house|farm\w*|cottage|huts?|inn|tavern|tents?|barn|stables?|(watch|guard|bell)?-?tower|cabin|shack|shops?|store|mill|castle|loft|attic|treehouse|balcony|battlements?|roof|buildings?|lodge|camp|guardhouse|gatehouse|outhouse|chapel|mansion|citadel|wooden|building|street|plank|bridge|shanty|floorboards|oak|tree|stump|sheepfold|garden|above)\b/i;
/** The peoples' great places under the mountains, by the map's areas. */
const DEEP_AREA = /\b(moria|khazad|goblin-town)\b/i;
const HALLS = /\b(avenue|dark road|durin|mahal|fror|thror|thrain|khazad|mandos|muranog|uruk|burzruth|durghash)\b/i;

/** Before a cave, not in it. */
const AT_IT = /\b(entrance|outside|mouth|before a|path|between|through)\b/i;

const CARVED = /\b(hewn|carved|dug|cut|chisel\w*|hollowed|excavated|mined|tunnel\w*)\b[^.]{0,40}\b(rock|stone|mountain|earth|cliff|hill\w*|granite|ground)\b/i;
const DEEP = /\b(underground|subterranean|cavern\w*|caves?|tunnels?|bedrock|living rock|solid rock|natural rock|rock (walls?|ceiling|floor)|rocky (walls?|ceiling|floor)|(heart|roots|depths|bowels) of the (mountain|earth)|earthen (walls?|floor|ceiling)|burrow\w*|smials?|stalactites?|stalagmites?|miners?)\b/i;
/** Told of in the words of a room that is there. */
const DWARVES = /\b(moria|khazad\W?d[uû]m|narvi|naurond|mithril|ered luin|obsidian pillars?|living stone)\b/i;
const WINDOW = /\b(windows?|curtains?|rulers? of the castle|this building|winding building|sunlight|thatch\w*|plaster\w*|bricks?|outside wall|view of the (town|village|city|street|garden)|canvas)\b/i;
const TIMBER = /\b(wooden (walls?|floors?|planks?|house|building|beams?|boards?)|planks|timbers?|floorboards|logs)\b/i;
/** A building is a house until something says otherwise. */
const PRIOR = -0.06;
/** How much a room speaks for the rock (over 0) or for a house, by itself. */
const SAYS = [[CARVED, 1], [DEEP, 1], [DWARVES, 1.2], [WINDOW, -1.2], [TIMBER, -0.8]] as const;
/** What a description says of it: a bit for each of SAYS, and HOLE. */
const HOLE = 1 << SAYS.length;
const rockSaid = (desc: string): number => SAYS.reduce<number>((all, [re], i) => all | (re.test(desc) ? 1 << i : 0), smialSaid(desc) ? HOLE : 0);
const said = tells('rock', rockSaid);
/** A hobbit's hole, by its name or its words. */
export const isHole = (map: Told, r: number): boolean => SMIAL.test(map.names[r]!) || (said(map, r) & HOLE) !== 0;
/** `says`: the room's description, or what it says (`rockSaid`). */
export function rockiness(name: string, area: string, says: string | number): number {
  const is = typeof says === 'string' ? rockSaid(says) : says;
  let k = PRIOR;
  if (ROCK.test(name)) k += 2.5;
  if (SMIAL.test(name) || is & HOLE) k += 4;
  if (BELOW.test(name)) k += 1.5;
  if (BUILT.test(name)) k -= 3.5;
  if (DEEP_AREA.test(area)) k += 2;
  if (HALLS.test(name)) k += 1.5;
  SAYS.forEach(([, much], i) => { if (is & (1 << i)) k += much; });
  return k;
}

/** Of a cave beside, and of the open beside (each by the place on the map and by a way there). */
const CAVE_BY = 0.7;
const SKY_BY = -0.8;
const SWEEPS = 12;
const [CITY, SHALLOW, UNDERWATER, ROAD] = [2, 7, 10, 11];
/** How much of its fellows a room is. */
const FELLOWS = 0.8;
/** Open rooms that only rooms with a roof lead to are no sky: a road in Moria, a castle's yard. At most so many. */
const YARD = 60;

/** When most are of a kind, and when a room is sure. */
const [MOST, SURE] = [0.74, 2];

export const HALL_HERE = 1;
export const CAVE_HERE = 2;
/**
 * `roof`: 1 indoors, 2 a cave, 0 under the sky, by room; `beside`: the room drawn towards N S E W, or -1.
 * Gives HALL_HERE for a hall, CAVE_HERE for what lies among such and is wet or wild, 0 for all that stays as it is.
 */
export function* hallsOf(map: MapData, roof: ArrayLike<number>, beside: (r: number, d: number) => number): Slow<Uint8Array> {
  const n = map.roomCount;
  const own = new Float32Array(n);
  const fellows: number[][] = [];
  const at: number[] = [];
  const open = skies(map, roof);
  const no = new Int32Array(n).fill(-1);
  for (let r = 0; r < n; r++) if (roof[r] === 1 || (roof[r] === 0 && !open[r])) (no[r] = at.length), at.push(r), fellows.push([]);
  for (const r of at) {
    if ((no[r]! & 127) === 127) yield;
    let k = rockiness(map.names[r]!, map.areas[r]!, said(map, r));
    const met = new Set<number>();
    let [cave, sky] = [0, 0];
    const meet = (to: number): void => {
      if (roof[to] === 2) cave++;
      else if (open[to]) sky++;
    };
    for (let q = map.outStart[r * DIR_COUNT]!; q < map.outStart[r * DIR_COUNT + 6]!; q++) {
      const to = map.outTo[q]!;
      if (met.has(to) || to === r) continue;
      met.add(to);
      meet(to);
      if (no[to]! >= 0) fellows[no[r]!]!.push(to), fellows[no[to]!]!.push(r);
    }
    // (Beside one another on the map without a way: half as much.)
    for (let d = 0; d < 4; d++) {
      const to = beside(r, d);
      if (to < 0 || met.has(to)) continue;
      if (roof[to] === 2) cave += 0.5;
      else if (open[to]) sky += 0.35;
    }
    k += CAVE_BY * Math.min(3, cave) + SKY_BY * Math.min(3, sky) + (cave >= 1 && !sky ? 1.2 : 0);
    own[r] = k;
  }
  let now = own.slice();
  for (let s = 0; s < SWEEPS; s++) {
    if (s % 3 === 0) yield;
    const next = own.slice();
    at.forEach((r, i) => {
      const f = fellows[i]!;
      if (f.length) next[r]! += (FELLOWS * f.reduce((m, q) => m + now[q]!, 0)) / f.length;
    });
    now = next;
  }
  agree(map, roof, at, fellows, no, own, now);
  const out = new Uint8Array(n);
  for (const r of at) {
    if (now[r]! <= 0) continue;
    const t = map.terrain[r]!;
    if (roof[r] === 1) out[r] = HALL_HERE;
    // A road, a square or water with no sky over it: the ways of Moria, a lake in the dark. (A garden or a wood needs a name for it.)
    else if (now[r]! > 1) out[r] = (t === ROAD || t === CITY) && !AT_IT.test(map.names[r]!) ? HALL_HERE : (t >= SHALLOW && t <= UNDERWATER) || (ROCK.test(map.names[r]!) && !AT_IT.test(map.names[r]!)) ? CAVE_HERE : 0;
  }
  // (Water beside a bridge or a bank that stays open stays with it.)
  for (const r of at) {
    if (out[r] !== CAVE_HERE) continue;
    for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) if (roof[map.outTo[k]!] === 0 && !out[map.outTo[k]!]) out[r] = 0;
  }
  return out;
}

/** Of rooms on a floor that hang together a few do not differ from the rest, but for one that is sure by itself. */
function agree(map: MapData, roof: ArrayLike<number>, at: readonly number[], fellows: readonly (readonly number[])[], no: Int32Array, own: Float32Array, now: Float32Array): void {
  const seen = new Uint8Array(at.length);
  for (const s of at) {
    if (seen[no[s]!]) continue;
    const all = [s];
    seen[no[s]!] = 1;
    for (let q = 0; q < all.length; q++) {
      for (const to of fellows[no[all[q]!]!]!) if (!seen[no[to]!] && map.z[to] === map.z[s]) (seen[no[to]!] = 1), all.push(to);
    }
    // (Where no cave is near nothing is mixed: a castle with a gloomy wing is a castle.)
    const caves = all.some((r) => {
      for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) if (roof[map.outTo[k]!] === 2) return true;
      return false;
    });
    // (Of a hobbit's hole every room is one, with its windows and its panels.)
    const holes = all.filter((r) => own[r]! > SURE && isHole(map, r)).length;
    if (holes && all.length <= holes * 12) {
      for (const r of all) now[r] = Math.max(now[r]!, 0.01);
      continue;
    }
    for (const r of all) if (isHole(map, r)) own[r] = now[r] = Math.max(own[r]!, SURE + 1);
    const share = all.filter((r) => now[r]! > 0).length / all.length;
    if (share > MOST) for (const r of all) now[r] = own[r]! < -SURE ? now[r]! : Math.max(now[r]!, 0.01);
    else if (share < 1 - MOST || !caves) for (const r of all) now[r] = own[r]! > SURE ? now[r]! : Math.min(now[r]!, 0);
  }
}

/** 1 for the open rooms that are truly under the sky. */
function skies(map: MapData, roof: ArrayLike<number>): Uint8Array {
  const out = new Uint8Array(map.roomCount);
  const seen = new Uint8Array(map.roomCount);
  for (let s = 0; s < map.roomCount; s++) {
    if (seen[s] || roof[s] !== 0) continue;
    const own = [s];
    seen[s] = 1;
    for (let q = 0; q < own.length; q++) {
      for (let k = map.outStart[own[q]! * DIR_COUNT]!; k < map.outStart[own[q]! * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (roof[to] === 0 && !seen[to]) (seen[to] = 1), own.push(to);
      }
    }
    if (own.length > YARD) for (const r of own) out[r] = 1;
  }
  return out;
}
