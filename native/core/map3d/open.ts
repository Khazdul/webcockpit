// Rooms that the map calls indoors and that lie under the sky by their own
// words: a castle's yard, a garden, a glade, the air beside a cliff. No house
// is built on them. Pure.

import { DIR_COUNT, LOAD_FLAGS, MOB_FLAGS, type MapData, RIDABLE } from '../../../src/map/model';
import { flat, tells } from './told';

const T = { INDOORS: 1, CITY: 2, FIELD: 3, FOREST: 4, HILLS: 5, MOUNTAINS: 6, ROAD: 11, BRUSH: 12 } as const;
const DEATH = 1 << LOAD_FLAGS.indexOf('deathtrap');
/** What each is, by its name; the first that fits. 0: as the land beside it. */
const OPEN: readonly (readonly [RegExp, number])[] = [
  [/\b(courtyard|castle yard|duelling yard|fountain court|terrace)$/i, T.CITY],
  [/\b(garden|garden of (the )?\w+|glade|beach)$/i, T.FIELD], [/^(an? |the )?(\w+ )*dark forest$/i, T.FOREST],
  [/^path (towards|to)\b/i, T.ROAD], [/^(on (the|an?) |an? |the )?([\w,'-]+ )*bridge( over \w+)?$/i, T.ROAD],
  [/^(below|beneath|on) (an?|the) (ledge|cliff)$|^off the\b/i, 0],
];
/** It is only near such a place, or in a house there. */
const NEAR = /\b(under|below the|beside|behind|inside|last bridge|storage|shed)\b/i;
const HOUSED = /\b(humble home|cottage|this (small |large |cosy )?(room|hut|house|chamber|hall)|ceiling|under ?ground|below the surface)\b/i;

const housed = tells('housed', (d, name) => OPEN.some(([re]) => re.test(name)) && HOUSED.test(flat(d)));

/** Is a room of an indoors terrain under the sky; and if so of what terrain it is (0: as what lies round it), else -1. A waterfall is one of its own (land/flow.ts). */
export function openAs(map: MapData, r: number): number {
  if (map.terrain[r] !== T.INDOORS || map.z[r] !== 0) return -1;
  const name = map.names[r]!;
  if (map.loadFlags[r]! & DEATH) return /^(the |a )?(roaring )?waterfall$/i.test(name) ? -1 : 0;
  const is = OPEN.find(([re]) => re.test(name));
  return !is || NEAR.test(name) || housed(map, r) ? -1 : is[1];
}
/** Of those that are as the land round them: the commonest of the lands beside. */
export function landBeside(beside: readonly number[]): number {
  const wild = [T.MOUNTAINS, T.HILLS, T.FOREST, T.BRUSH, T.FIELD];
  const n = wild.map((t) => beside.filter((b) => b === t).length);
  const most = Math.max(...n);
  return most ? wild[n.indexOf(most)]! : T.MOUNTAINS;
}

// And the other way: in the cities a shop, an inn, a guild or somebody's home is of the same terrain as the street before it. Where the map says that
// nobody rides in, or that somebody sells there, and the name is not one of a place under the sky, it is a house; then the streets are seen between them.
const KEPT = ['rent', 'shop', 'weapon_shop', 'armour_shop', 'food_shop', 'pet_shop', 'guild', 'scout_guild', 'mage_guild', 'cleric_guild', 'warrior_guild', 'ranger_guild'] as const;
const KEPT_BITS = KEPT.reduce((n, f) => n | (1 << MOB_FLAGS.indexOf(f)), 0);
const ROOM = /\b(shop|inn|tavern|stables?|librar(y|ies)|(bed|living|bath|dining|store) ?room|bedchamber|study|foyer|workshop|smithy|forge|bookshelves|laboratory|barracks|quarters|kitchen|office|bakery|temple)$/i;
const SKY = /\b(streets?|roads?|lanes?|alleys?|square|market|markets|gardens?|parks?|orchard|yards?|fore ?court|courtyard|terrace|portico|balcony|walkway|bridge\w*|stream|spring|docks?|piers?|quays?|jetty|wharf|shipyard|flets?|talan|platform|pavilion|pits|landing|excavat\w+|ledge|precipice|spray|steps|archway|battlements?|roofs?|rooftops?|wall|gates?|fountain|statue|ruined|under the|before|beneath)\b/i;
/** So many rooms of that sort side by side at most: more of them are a city within (the halls in the Blue Mountains, the House of the Mírdain). */
const SOME = 8;
/** By room: 1 where a room of the town is a house. `beside`: the room N S E W of one, or -1. */
export function housedOf(map: MapData, open: (r: number) => boolean, beside: (r: number, d: number) => number): Uint8Array {
  const out = new Uint8Array(map.roomCount);
  const walls = (r: number): number => [0, 1, 2, 3].filter((d) => map.outStart[r * DIR_COUNT + d] === map.outStart[r * DIR_COUNT + d + 1]).length;
  for (let r = 0; r < map.roomCount; r++) {
    if (map.z[r] !== 0 || map.terrain[r] !== T.CITY || !open(r)) continue;
    const name = map.names[r]!, kept = (map.mobFlags[r]! & KEPT_BITS) !== 0;
    if (SKY.test(name) && !/\b(workshop|shop|above the gate|top of the \w+ ?tower|tower at the gate)\b/i.test(name)) continue;
    if (map.ridable[r] === RIDABLE.NOT_RIDABLE || ((kept || ROOM.test(name)) && walls(r) > 1)) out[r] = 1;
  }
  const seen = new Uint8Array(map.roomCount);
  for (let s = 0; s < map.roomCount; s++) {
    if (!out[s] || seen[s]) continue;
    seen[s] = 1;
    const all = [s];
    for (const r of all) for (let d = 0; d < 4; d++) {
      const to = beside(r, d);
      if (to < 0 || !out[to] || seen[to]) continue;
      let joined = false;
      for (let k = map.outStart[r * DIR_COUNT + d]!; k < map.outStart[r * DIR_COUNT + d + 1]!; k++) joined ||= map.outTo[k] === to;
      if (joined) seen[to] = 1, all.push(to);
    }
    if (all.length > SOME) for (const r of all) out[r] = 0;
  }
  return out;
}
