// What lies over the rooms that are not under the sky and in no house, as one
// sees it from outside: rock over a cave and over Moria, but a hobbit's hole is
// a green mound with a door, and over a cellar, a crypt or a tunnel under a
// town or a field the ground goes on as if nothing were there. Pure.

import { DIR_COUNT, type MapData } from '../../../src/map/model';
import type { Slow } from './slow';
import { DEEP_AREA, DWARVES, HALLS, SMIAL, smialSaid } from './halls';

/** `World.earth`: 0 for rock (and for a room that is in none), COVERED: the ground goes on over it, MOUND: a hobbit's hole. */
export const COVERED = 1;
export const MOUND = 2;

/** Dug by somebody under what is there, however the map calls its ground. */
const UNDER = /\b(cellar|basement|crypts?|tombs?|graves?|vault|prison|cells?|dungeons?|under|beneath|below|inside|storage|cache|hidden|secret|shaft|well|excavation|dugout)\b/i;
const NATURAL = /\b(caves?|caverns?|den|lair|cleft|crevice|crack|cliff|ledge|grotto|nest)\b/i;
/** So much hill, mountain and other caves about it, and it is in the rock. */
const ROUGH = 0.34;
/** No cellar is so many rooms. */
const LARGE = 60;
/** So far one looks for what lies around, and until there is so much of it. */
const [REACH, ENOUGH] = [3, 4];
const [INDOORS, CITY, HILLS, MOUNTAINS, TUNNEL, CAVERN] = [1, 2, 5, 6, 13, 14];

/** `hall`, `cave`: by room; `room`: the room drawn at a place, or -1. */
export function* earthOver(map: MapData, hall: (r: number) => boolean, cave: (r: number) => boolean, room: (x: number, y: number) => number): Slow<Uint8Array> {
  const n = map.roomCount;
  const out = new Uint8Array(n);
  const inIt = (r: number): boolean => hall(r) || cave(r);
  // Hobbits' holes, all through.
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (s % 4096 === 0) yield;
    if (seen[s] || !hall(s)) continue;
    const all = [s];
    seen[s] = 1;
    for (let q = 0; q < all.length; q++) {
      for (let k = map.outStart[all[q]! * DIR_COUNT]!; k < map.outStart[all[q]! * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (!seen[to] && hall(to)) (seen[to] = 1), all.push(to);
      }
    }
    const holes = all.filter((r) => isSmial(map, r));
    for (const r of holes.length * 8 >= all.length ? all : holes) out[r] = MOUND;
  }
  // The rest by what lies around those that are drawn as one; twice, as cellars lie beside cellars.
  for (let go = 0; go < 2; go++) {
    seen.fill(0);
    for (let s = 0; s < n; s++) {
      if (s % 1024 === 0) yield;
      if (seen[s] || map.z[s] !== 0 || !inIt(s) || out[s]) continue;
      const all = [s];
      seen[s] = 1;
      for (let q = 0; q < all.length; q++) {
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
          const to = room(map.x[all[q]!]! + dx, map.y[all[q]!]! + dy);
          if (to >= 0 && !seen[to] && inIt(to) && !out[to]) (seen[to] = 1), all.push(to);
        }
      }
      const mine = new Set(all);
      let [rough, town, rock, sum] = [0, 0, 0, 0];
      for (let far = 1; far <= REACH && sum < ENOUGH; far++) {
        const met = new Set<number>();
        for (const r of all) {
          for (let i = -far; i <= far; i++) {
            for (const [x, y] of [[i, far], [i, -far], [far, i], [-far, i]] as const) {
              const to = room(map.x[r]! + x, map.y[r]! + y);
              if (to >= 0 && !mine.has(to)) met.add(to);
            }
          }
        }
        for (const r of met) {
          const t = map.terrain[r]!;
          sum++;
          if (inIt(r) && !out[r]) rock++;
          else if (t === HILLS || t === MOUNTAINS) rough++;
          else if (t === CITY || t === INDOORS) town++;
        }
      }
      const open = sum - rock;
      if (!open || rough / open > ROUGH) continue;
      const dug = all.filter((r) => hall(r) || (UNDER.test(map.names[r]!) && !NATURAL.test(map.names[r]!))).length > all.length * 0.4;
      // (Other caves close by are a sign of rock, but over what is dug and in the middle of a town.)
      if (!dug && rock / sum > ROUGH && !(town >= 3 && town / open > 0.5)) continue;
      // Under the mountains, however far off they are drawn.
      if (all.length > LARGE || all.filter((r) => HALLS.test(map.names[r]!) || DEEP_AREA.test(map.names[r]!) || DEEP_AREA.test(map.areas[r]!) || DWARVES.test(map.descs[r]!)).length * 10 > all.length) continue;
      const wild = all.every((r) => NATURAL.test(map.names[r]!) && (map.terrain[r] === TUNNEL || map.terrain[r] === CAVERN));
      if (dug || (town / open > 0.4 && !wild)) for (const r of all) out[r] = COVERED;
    }
  }
  return out;
}
export const isSmial = (map: MapData, r: number): boolean => SMIAL.test(map.names[r]!) || smialSaid(map.descs[r]!);
