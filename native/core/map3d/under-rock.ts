// Which rooms lie in the rock though their terrain is that of open land (a road in Moria, an underground river, a dwarven city of old): the scenery
// has a cave there, never a land with a sky over it. By what the map says of them, and rather too few than one that lies under the sky. Pure, in pieces.

import { DIR_COUNT, LIGHT, type MapData, SUNDEATH } from '../../../src/map/model';
import { areasSlowly } from './areas';
import type { Slow } from './slow';
import { T, inRock } from './world';

const WET: readonly number[] = [T.SHALLOW, T.WATER, T.RAPIDS];
/** Rooms that say it by their name; and those that lie before it. */
const NAMED = /\b(underground|subterranean|catacombs?|caverns?|grotto|tunnel|chute|inside)\b/i;
const SURELY = /\b(underground|subterranean|catacombs?)\b/i;
const BEFORE = /\b(entrance|mouth|before|outside|near|above|emergence)\b/i;
/** Whatever their terrain, a slope or a wood: a cave or a burrow by its own name, or a tunnel of webs. Not one of leaves or brush, not what is only like a cave, nor where one stands at it. */
const CAVE = /\b(caves?|caverns?|grotto|tunnels?|burrows?|crack)\b(?!-)|\bwebbed junction\b/i;
const NO_CAVE = /\b(entrance|mouth|before|outside|near|above|emergence|opening|overlooking)\b|\b(at|edge of|east of|west of|north of|south of) (an?|the)\b|\b(brush|bramble|branches|trees|thatched)\b/i;
/** More rooms together that are dark and wet or built than this are no cave's: a river under trees. */
const MANY = 40;

/** Of each room 1: in the rock, and its terrain does not say so. `inside`: `World.inside` of the whole map. */
export function* underRock(map: MapData, inside: Uint8Array): Slow<Uint8Array> {
  const n = map.roomCount, out = new Uint8Array(n), { terrain, light, sundeath, names, outStart, outTo } = map;
  const open = (r: number): boolean => ![T.INDOORS, T.TUNNEL, T.CAVERN, T.UNDERWATER].includes(terrain[r]! as never) && terrain[r]! !== 0;
  const sunny = (r: number): boolean => sundeath[r] === SUNDEATH.SUNDEATH;
  const next = function* (r: number): Generator<number, void> {
    for (let k = outStart[r * DIR_COUNT]!; k < outStart[r * DIR_COUNT + 6]!; k++) yield outTo[k]!;
  };
  // A place that lies in the rock, all of it but where the sun comes in: its gates, its ledges.
  const areas = yield* areasSlowly(map);
  for (const { place, rooms } of areas.list) if (place.deep) for (const r of rooms) if (open(r) && !(sunny(r) && light[r] === LIGHT.LIT)) out[r] = 1;
  yield;
  // Elsewhere water, and what is built. (A ledge or a meadow that only a tunnel leads to lies under the sky.)
  const may = (r: number): boolean => (WET.includes(terrain[r]!) || terrain[r] === T.CITY || terrain[r] === T.ROAD) && !sunny(r) && !((terrain[r] === T.ROAD || light[r] !== LIGHT.DARK) && BEFORE.test(names[r]!));
  const stone = (r: number): boolean => inRock(inside[r]!) && terrain[r] !== T.UNDERWATER;
  for (let r = 0; r < n; r++) {
    if (r % 4096 === 4095) yield;
    if (out[r] || areas.of[r]! >= 0 || !may(r)) continue;
    const wet = WET.includes(terrain[r]!), name = names[r]!;
    if (wet && SURELY.test(name)) out[r] = 1;
    else if (inRock(inside[r]!) && (wet ? light[r] !== LIGHT.LIT || NAMED.test(name) || [...next(r)].some(stone) : (terrain[r] === T.ROAD || light[r] !== LIGHT.LIT) && [...next(r)].some(stone))) out[r] = 1; // (A street between high walls is called a dark road too: it has no rock beside it.)
  }
  yield;
  // And the dark rooms of the same kind that go on from those, when there are few and hardly a way leads out of them.
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (!out[s] || seen[s] || areas.of[s]! >= 0) continue;
    const own = [s];
    let [ins, outs] = [0, 0];
    seen[s] = 1;
    for (let q = 0; q < own.length && own.length <= MANY; q++) for (const to of next(own[q]!)) {
      if (seen[to]) continue;
      if (out[to] || (may(to) && light[to] === LIGHT.DARK)) seen[to] = 1, own.push(to);
      else if (open(to) && !inRock(inside[to]!)) outs++;
      else ins++;
    }
    if (own.length <= MANY && outs <= ins) for (const r of own) out[r] = 1;
  }
  yield;
  // Last the rooms of any terrain that are caves by their own name, where the map has them dark, sunless or in the rock (or tells no light, and there is rock beside).
  const named: number[] = [];
  for (let r = 0; r < n; r++) if (!out[r] && open(r) && !sunny(r) && CAVE.test(names[r]!) && !NO_CAVE.test(names[r]!)
    && (light[r] === LIGHT.DARK || sundeath[r] === SUNDEATH.NO_SUNDEATH || inRock(inside[r]!) || (light[r] !== LIGHT.LIT && [...next(r)].some(stone)))) out[r] = 1, named.push(r);
  // What is dark and has no way out but through one of those is its inner part, whatever its name; and so is the middle that three of them lie around.
  for (const s of named) for (const r of next(s)) {
    if (out[r] || !open(r) || sunny(r) || light[r] !== LIGHT.DARK) continue;
    const ways = [...next(r)], free = ways.filter((to) => !out[to]).length;
    if (!free || (free === 1 && ways.length > 3)) out[r] = 1;
  }
  return out;
}
