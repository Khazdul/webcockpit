// What the map's thread knows of places with a map of their own beside drawing them (map3d/areas.ts, map3d/styled.ts): what
// the other map is called, where one goes in and out, and which room stands for a place by its name. Pure.

import type { MapData } from '../../src/map/model';
import { wayTree } from '../../src/map/search';
import { type Area, type Areas, type Gate, PLACES, areasOf } from './map3d/areas';

/** Which map is drawn and which the character is on: 'land', a place's id, or '' where all is one map. `making`: the one that is to be drawn and is still being made; '': none. */
export interface Sides { shows: string; owns: string; making?: string }
export const placeName = (part: string): string => PLACES.find((p) => p.id === part)?.name ?? '';
/** That map in a word, for somebody who is on it: `Aldor, Moria: Hall of Lore`. */
export const partName = (part: string): string => (part === '' ? '' : placeName(part) || 'Outside');
/** The same after what was found: `in Moria`. */
export const partSays = (part: string): string => (part === '' ? '' : placeName(part) ? `in ${placeName(part)}` : 'outside');

/** What the button does, and the key: `out` from a place to the land, `in` back to the place that the character is in; null: there is nothing to go to (yet). */
export function turnOf({ shows, owns, making }: Sides): 'out' | 'in' | null {
  if (shows === '' || making) return null;
  return shows !== 'land' ? 'out' : owns !== 'land' ? 'in' : null;
}

const least = <T>(all: readonly T[], of: (q: T) => number): T | null => {
  let [best, much] = [null as T | null, Infinity];
  for (const q of all) if (best === null || of(q) < much) [best, much] = [q, of(q)];
  return best;
};
/** The gate of `area` that is the fewest steps from `here`; without a way there, the nearest to `eye` on the place's own map (`where`). Those one can only leave by do not count. */
export function gateFrom(map: MapData, area: Area, here: number | null, eye?: { x: number; y: number; where: MapData }): Gate | null {
  const gates = area.gates.filter((g) => g.both);
  const tree = here === null ? null : wayTree(map, here);
  if (tree && gates.some((g) => tree.cost[g.inside] !== Infinity)) return least(gates, (g) => (tree.cost[g.inside] === Infinity ? Infinity : tree.steps[g.inside]!));
  return eye ? least(gates, (g) => Math.hypot(eye.where.x[g.inside]! + 0.5 - eye.x, eye.where.y[g.inside]! + 0.5 - eye.y)) : (gates[0] ?? null);
}
/** The gate that this room of the land is outside of. */
export function gateAt(areas: Areas, outside: number): Gate | null {
  for (const a of areas.list) for (const g of a.gates) if (g.outside === outside && g.both) return g;
  return null;
}
/** The three places as the search finds them: each by the room where one comes in, the nearest. */
export function placesBy(map: MapData, here: number | null): Map<number, string> {
  const out = new Map<number, string>();
  for (const a of areasOf(map).list) {
    const g = gateFrom(map, a, here);
    if (g) out.set(g.inside, a.place.name);
  }
  return out;
}

const the = (name: string): string => (/^(the|a|an) /i.test(name) ? name.replace(/^\w+ /, (w) => w.toLowerCase()) : name);
/** Where a way out leads, short: the land's name, or the room's where the file has none (`to the Old East Road`, `to Eregion`). */
export function outName(map: MapData, g: Gate, place: string): string {
  const area = map.areas[g.outside]!;
  if (area && area !== place) return `to ${the(area)}`;
  const name = map.names[g.outside]!;
  const river = /\bRiver (\w+)/.exec(name);
  return `to the ${river ? river[1] : name.replace(/^(the|an?) /i, '')}`;
}
