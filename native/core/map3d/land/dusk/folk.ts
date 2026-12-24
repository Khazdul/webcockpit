// What the peoples of the atlas (../../atlas.ts) have built: read out of the
// rooms' names, so that a room is never given a house that its people would
// not have made. Pure.

import type { MapData } from '../../../../../src/map/model';
import { type Folk, folkOf, landOf } from '../../atlas';
import { BUILDING, OUTSIDE, type World } from '../../world';

/** The peoples, by how they build. */
export const FOLK = { MEN: 0, HOBBIT: 1, ELF: 2, DWARF: 3, NORTH: 4, ORC: 5, RUIN: 6 } as const;

/** What stands in a room, when it stands alone. */
export const HOMES = [
  'timber', 'gabled', 'cottage', 'shop', 'barn', 'smial', 'burrowed', 'elven', 'pavilion', 'flet', 'dwarven', 'thatched', 'hut', 'tent', 'tower', 'ruin', 'barrow', 'dugout', 'hovel', 'mill', 'wagon',
] as const;
export type Home = (typeof HOMES)[number];
/** How a house of several rooms is roofed (halls.ts); none: it is open from above. */
export const ROOFS = ['tiled', 'straw', 'turf', 'leafed', 'hewn', 'boards'] as const;
export type Roof = (typeof ROOFS)[number];

/** How each people of the atlas builds. */
const BUILDS: Readonly<Record<Folk, number>> = {
  none: FOLK.MEN, men: FOLK.MEN, dunedain: FOLK.MEN, darkmen: FOLK.MEN, hobbits: FOLK.HOBBIT, elves: FOLK.ELF, galadhrim: FOLK.ELF, dwarves: FOLK.DWARF, northmen: FOLK.NORTH, dunlendings: FOLK.NORTH, orcs: FOLK.ORC, trolls: FOLK.ORC,
};
/** Who has built what stands in a room (atlas.ts); men's and elves' lands that lie waste: RUIN. */
export function folkAt(o: World, r: number): number {
  const by = BUILDS[folkOf(o.atlas, r)];
  return by !== FOLK.ORC && by !== FOLK.HOBBIT && by !== FOLK.DWARF && landOf(o.atlas, r).ruin >= 0.6 ? FOLK.RUIN : by;
}

const SAYS = {
  hobbit: /\b(hobbit|smials?)\b/i,
  hole: /\b(hobbit holes?|smials?|burrow|bag end|(?<!watering )hole)\b/i,
  elf: /\b(el(f|ven|vish|ves)|elrond|elostirion|galad\w*)\b/i,
  dwarf: /\bdwar(f|ven|ves|vish)\b/i,
  orc: /\b(orc|orkish|goblins?|trolls?|warg|snaga|chief's hut)\b/i,
  // (A house that is worn is still a house; these have no roof left.)
  ruin: /\b(ruin(s|ed)?|roofless|collapsed|remnants|remains|burn(ed|t)|scorched|razed|broken-?down|crumbled|shattered)\b/i,
  worn: /\b(crumbling|decrepit|abandoned|deserted|decay\w*|dilapidated|rickety|run-?down|shabby|derelict)\b/i,
  under: /\b(cave|cavern|tunnel|mines?|mineshaft|shaft|lair|den|grotto|ravine|crevice|chasm|fissure|pit|under(ground)?|ledge|hollow|crawl|geyser|gully)\b/i,
  below: /\b(cellar|basement|dungeon|crypt|below|beneath|sewer|cistern|vault|hatch|root cellar|well)\b/i,
  tomb: /\b(barrow|tombs?|crypts?|burial|mound|cairn|grave|catacombs?|wight\w*)\b/i,
  tower: /\b(tower|watch ?tower|bell-?tower|lookout|look-out|keep|citadel|fort(ress)?|gate ?house|guard ?(house|post|station)|barracks|castle|turret|battlements?|lighthouse)\b/i,
  tent: /\b(tents?|pavilion|yurt|marquee)\b/i,
  wagon: /\b(wagon|caravan|cart|carriage)\b/i,
  tree: /\b(tree ?(house|top)|in the trees?|tree trunk|flets?|inside the tree|platform)\b/i,
  barn: /\b(barn|stables?|shed|hayloft|cattle|pigsty|kennels?|coop|warehouse|store ?house|granary|boat ?house|pens?|storage|outhouse|loft)\b/i,
  hut: /\b(huts?|shacks?|cabin|shelter|hovel|lodge|shanty|hermit\w*|hunter'?s?|trapper'?s?|woodcutter\w*|charcoal|cramped)\b/i,
  shop: /\b(shop|store|smithy|smith|bakery|market|trader|merchant|forge|butcher\w*|emporium|tavern|inn|pub|bar)\b/i,
  farm: /\b(farm\w*|cottage|mill|dairy|orchard)\b/i,
  mill: /\b(wind)?mill\b/i,
  fine: /\b(hall|manor|mansion|noble|office|town|library|guild|museum|bank|temple|house of)\b/i,
} as const;

/** What a single room under a roof is, by its name and the land it lies in. `v`: 0..1, its own chance. */
export function homeOf(name: string, folk: number, v: number): Home {
  if (SAYS.wagon.test(name)) return 'wagon';
  if (SAYS.tent.test(name)) return folk === FOLK.ELF && /pavilion/i.test(name) ? 'pavilion' : 'tent';
  if (SAYS.tree.test(name)) return 'flet';
  if (SAYS.mill.test(name)) return 'mill';
  if (SAYS.tomb.test(name)) return 'barrow';
  if (SAYS.hole.test(name) && !SAYS.orc.test(name)) return 'smial';
  if (SAYS.under.test(name)) return folk === FOLK.DWARF && !/cave|cavern|crevice|chasm/i.test(name) ? 'dwarven' : 'dugout';
  if (SAYS.below.test(name)) return folk === FOLK.HOBBIT ? 'smial' : 'dugout';
  if (SAYS.ruin.test(name)) return 'ruin';
  if (SAYS.orc.test(name)) return 'hovel';
  if (folk !== FOLK.ELF && SAYS.elf.test(name)) return 'elven';
  if (SAYS.dwarf.test(name)) return 'dwarven';
  if (SAYS.tower.test(name)) return folk === FOLK.ELF ? 'elven' : folk === FOLK.DWARF ? 'dwarven' : folk === FOLK.ORC ? 'hovel' : 'tower';
  if (SAYS.barn.test(name) && folk !== FOLK.DWARF) return 'barn';
  if (folk === FOLK.ELF && (SAYS.hut.test(name) || /\bfarm\w*\b/i.test(name))) return SAYS.hut.test(name) ? 'hut' : 'cottage';
  if (SAYS.hobbit.test(name)) return v < 0.6 ? 'smial' : 'burrowed';
  if (folk === FOLK.ELF) return v < 0.72 ? 'elven' : 'pavilion';
  if (folk === FOLK.DWARF) return 'dwarven';
  if (folk === FOLK.HOBBIT) return SAYS.shop.test(name) || SAYS.farm.test(name) ? 'burrowed' : v < 0.52 ? 'smial' : 'burrowed';
  if (folk === FOLK.ORC) return SAYS.farm.test(name) || SAYS.shop.test(name) ? 'cottage' : v < 0.7 ? 'hovel' : 'hut';
  if (SAYS.hut.test(name)) return 'hut';
  if (folk === FOLK.NORTH) return 'thatched';
  if (folk === FOLK.RUIN && SAYS.worn.test(name)) return v < 0.6 ? 'ruin' : 'cottage';
  if (SAYS.worn.test(name)) return v < 0.5 ? 'hut' : 'cottage';
  if (SAYS.farm.test(name)) return 'cottage';
  if (SAYS.shop.test(name)) return 'shop';
  if (SAYS.fine.test(name)) return 'gabled';
  return v < 0.36 ? 'timber' : v < 0.62 ? 'gabled' : v < 0.85 ? 'cottage' : 'shop';
}

/** The roof over several rooms, or null: caves, corridors and great halls that the map shows as they are inside. */
export function roofOf(names: readonly string[], folk: number): Roof | null {
  const n = names.length;
  const share = (re: RegExp): number => names.filter((s) => re.test(s)).length / n;
  if (n > 14 || share(SAYS.under) > 0.3 || share(SAYS.tomb) > 0.3 || share(/\b(corridor|passage(way)?|stairs?|staircase|cell|prison|rubble|road|avenue|crossing|chamber)\b/i) > 0.45) return null;
  if (share(SAYS.below) > 0.45 || share(SAYS.ruin) > 0.3) return null;
  if (share(SAYS.hole) > 0.2 || names.some((s) => SAYS.hole.test(s)) || (folk === FOLK.HOBBIT && share(SAYS.farm) + share(SAYS.shop) + share(SAYS.barn) < 0.15)) return 'turf';
  if (folk === FOLK.ELF || share(SAYS.elf) > 0.4) return 'leafed';
  if (folk === FOLK.DWARF || share(SAYS.dwarf) > 0.4) return 'hewn';
  if (share(SAYS.tent) > 0.4 || folk === FOLK.ORC) return n > 4 ? null : 'boards';
  if (share(SAYS.barn) > 0.5) return 'boards';
  if (folk === FOLK.HOBBIT || folk === FOLK.NORTH || share(SAYS.farm) > 0.2 || share(SAYS.hut) > 0.3) return 'straw';
  if (folk === FOLK.RUIN && share(SAYS.worn) > 0.2) return null;
  return 'tiled';
}

/** What a room is used for: what stands in it (insides.ts). */
export const USES = ['plain', 'tavern', 'kitchen', 'bedroom', 'barracks', 'study', 'store', 'hall', 'stable', 'smithy', 'parlour', 'shop'] as const;
export type Use = (typeof USES)[number];
const USE: readonly (readonly [RegExp, Use])[] = [
  [/\b(stables?|barn|cattle|pen|kennels?|hayloft|shed)\b/i, 'stable'],
  [/\b(smithy|forge|smelt\w*|ingot|furnace|workshop)\b/i, 'smithy'],
  [/\b(kitchen|bakery|scullery|pantry|larder|cook\w*|butcher\w*)\b/i, 'kitchen'],
  [/\b(common room|tavern|inn|lounge|bar|pub|dining|feast\w*|mess|banquet\w*|game room|refectory|ale\w*)\b/i, 'tavern'],
  [/\b(barracks|guards?|quarters|dormitor\w+|lodging\w*|infirmary)\b/i, 'barracks'],
  [/\b(bed ?rooms?|bed ?chambers?|sleeping|private rooms?|guest\w*|master'?s? (bed)?room)\b/i, 'bedroom'],
  [/\b(study|library|office|archives?|scriptorium|map room|laborator\w+)\b/i, 'study'],
  [/\b(stor(e|age)\w*|cellar|closet|supply|supplies|warehouse|attic|armou?ry|treasur\w*)\b/i, 'store'],
  [/\b(shop|emporium|market|store)\b/i, 'shop'],
  [/\b(hall|temple|throne|chapel|court|council|gallery)\b/i, 'hall'],
  [/\b(living|parlou?r|sitting|foyer|cosy|cozy|house|home|cottage|hole|smial|bag end|room)\b/i, 'parlour'],
];
export const useOf = (name: string): Use => USE.find(([re]) => re.test(name))?.[1] ?? 'plain';

/** A room under the sky that is a place of its own: a shop, a guild, a stable, where the map has it as town and not as a house. */
export const standsOpen = (map: MapData, o: World, r: number): boolean =>
  o.inside[r] === OUTSIDE && /\b(shop|smithy|stables?|guild|hall|library|house|pavilion|kitchen|bakery|temple|armoury|store|inn)\b/i.test(map.names[r]!) && !/\b(before|near|outside|behind|by|in front|entrance|road|street|path|yard|garden|sign|bridge|above|north|south|east|west)\b/i.test(map.names[r]!);
export const isHouse = (o: World, r: number): boolean => o.map.z[r] === 0 && o.inside[r] === BUILDING;
