// What the peoples of the atlas (../../atlas.ts) have built: read out of the
// rooms' names, so that a room is never given a house that its people would
// not have made. Pure.

import { MOB_FLAGS, type MapData } from '../../../../../src/map/model';
import { type Folk, folkOf, landOf } from '../../atlas';
import { BUILDING, OUTSIDE, type World } from '../../world';
import { tells } from '../../told';

/** The peoples, by how they build; what men have left to fall, and what Elves have. */
export const FOLK = { MEN: 0, HOBBIT: 1, ELF: 2, DWARF: 3, NORTH: 4, ORC: 5, RUIN: 6, FALLEN: 7 } as const;

/** What stands in a room, when it stands alone. */
export const HOMES = [
  'timber', 'gabled', 'cottage', 'shop', 'barn', 'smial', 'burrowed', 'elven', 'pavilion', 'flet', 'dwarven', 'thatched', 'hut', 'tent', 'tower', 'ruin', 'barrow', 'dugout', 'hovel', 'mill', 'wagon', 'coach', 'fallen', 'hive',
] as const;
export type Home = (typeof HOMES)[number];
/** How a house of several rooms is roofed (halls.ts); none: it is open from above. */
export const ROOFS = ['tiled', 'straw', 'leafed', 'hewn', 'boards'] as const;
export type Roof = (typeof ROOFS)[number];

/** How each people of the atlas builds. */
const BUILDS: Readonly<Record<Folk, number>> = {
  none: FOLK.MEN, men: FOLK.MEN, dunedain: FOLK.MEN, darkmen: FOLK.RUIN, hobbits: FOLK.HOBBIT, elves: FOLK.ELF, galadhrim: FOLK.ELF, dwarves: FOLK.DWARF, northmen: FOLK.NORTH, dunlendings: FOLK.NORTH, orcs: FOLK.ORC, trolls: FOLK.ORC,
};
/** Who has built what stands in a room (atlas.ts); men's lands that lie waste: RUIN, elves': FALLEN. (Angmar's grim grey stone is as a ruin's.) */
export const isCoach = (name: string): boolean => SAYS.coach.test(name);
export function folkAt(o: World, r: number): number {
  const by = BUILDS[folkOf(o.atlas, r)];
  return by !== FOLK.ORC && by !== FOLK.HOBBIT && by !== FOLK.DWARF && landOf(o.atlas, r).ruin >= 0.6 ? (by === FOLK.ELF ? FOLK.FALLEN : FOLK.RUIN) : by;
}
/** Little stands whole there. */
export const wasteAt = (o: World, r: number): boolean => landOf(o.atlas, r).ruin >= 0.8;

const SAYS = {
  hobbit: /\b(hobbit|smials?)\b/i,
  hole: /\b(hobbit holes?|smials?|burrow|bag end|(?<!watering )hole)\b/i,
  elf: /\b(el(f|ven|vish|ves)|elrond|elostirion|galad\w*|noldor\w*|sindar\w*)\b/i,
  dwarf: /\bdwar(f|ven|ves|vish)\b/i,
  orc: /\b(orc|orkish|goblins?|trolls?|warg|snaga)\b/i,
  // (A house that is worn is still a house; these have no roof left.)
  ruin: /\b(ruin(s|ed)?|roofless|collapsed|remnants|remains|burn(ed|t)|scorched|razed|broken-?down|crumbled|shattered)\b/i,
  worn: /\b(crumbling|decrepit|abandoned|deserted|decay\w*|dilapidated|rickety|run-?down|shabby|derelict)\b/i,
  under: /\b(cave|cavern|tunnel|mines?|mineshaft|shaft|lair|den|grotto|ravine|crevice|chasm|fissure|pit|under(ground)?(?! (a|the) ((\w+ )?trees?|hide))|ledge|hollow|crawl|geyser|gully)\b/i,
  below: /\b(cellar|basement|dungeon|crypt|below|beneath|sewer|cistern|vault|hatch|root cellar|well(?!-| (kept|stocked)))\b/i,
  tomb: /\b(barrow|tombs?|crypts?|burial|mound|cairn|grave|catacombs?|wight\w*)\b/i,
  tower: /\b(tower|watch ?tower|bell-?tower|lookout|look-out|keep|citadel|fort(ress)?|gate ?house|guard ?(house|post|station)|barracks|castle|turret|battlements?|lighthouse)\b/i,
  tent: /\b(tents?|pavilion|yurt|marquee|hide roof)\b/i,
  coach: /\b(in|inside|aboard|within) (an?|the) (\w+ )?coach\b/i,
  wagon: /\b(wagon|caravan|cart|carriage)\b/i,
  tree: /\b(tree ?(house|top)|in the trees?|tree trunk|flets?|(inside|within) (an?|the) (\w+ )?(tree|oak)|(within|branches of) the trees?|tree-top|(?<!stone )platform)\b/i,
  barn: /\b(barn|stables?|shed|hayloft|cattle|pigsty|kennels?|sheepfold|cage|coop|warehouse|store ?house|granary|boat ?house|pens?|storage|outhouse|loft)\b/i,
  hut: /\b(huts?|shacks?|cabin|shelter|hovel|lodge|shanty|hermit\w*|hunter'?s?|trapper'?s?|woodcutter\w*|charcoal|cramped)\b/i,
  shop: /\b(shop|store|smithy|smith|bakery|market|trader|merchant|forge|butcher\w*|emporium|tavern|inn|pub|bar)\b/i,
  farm: /\b(farm\w*|cottage|mill|dairy|orchard)\b/i,
  mill: /\b(wind)?mill\b/i,
  fine: /\b(hall|manor|mansion|noble|office|town|library|guild|museum|bank|temple|house of)\b/i,
} as const;

/** What a single room under a roof is, by its name and the land it lies in. `v`: 0..1, its own chance. */
/** Bees or hornets built it. */
export const HIVE = /\b(bee)?hives?\b|\b(hornet|wasp)s?'? nest\b/i;
export function homeOf(name: string, folk: number, v: number, waste = false): Home {
  if (HIVE.test(name)) return 'hive';
  if (SAYS.coach.test(name)) return 'coach';
  if (SAYS.wagon.test(name)) return 'wagon';
  if (SAYS.tent.test(name)) return folk === FOLK.ELF && /pavilion/i.test(name) ? 'pavilion' : 'tent';
  if (SAYS.tree.test(name)) return 'flet';
  if (SAYS.mill.test(name)) return 'mill';
  if (/\b(shepherd|goatherd)/i.test(name)) return 'cottage';
  if (/\bmathom/i.test(name)) return 'burrowed';
  if (SAYS.tomb.test(name)) return 'barrow';
  if (SAYS.hole.test(name) && !SAYS.orc.test(name)) return 'smial';
  if (SAYS.under.test(name)) return folk === FOLK.DWARF && !/cave|cavern|crevice|chasm/i.test(name) ? 'dwarven' : 'dugout';
  if (SAYS.below.test(name)) return folk === FOLK.HOBBIT ? 'smial' : 'dugout';
  // (What the Elves have left; what others have built there since is as anywhere.)
  if (folk === FOLK.FALLEN && !SAYS.hut.test(name) && !SAYS.farm.test(name) && !SAYS.barn.test(name) && (SAYS.ruin.test(name) || !/\bguard\b/i.test(name))) return 'fallen';
  if (SAYS.ruin.test(name)) return 'ruin';
  if (SAYS.orc.test(name)) return 'hovel';
  if (folk !== FOLK.ELF && SAYS.elf.test(name)) return 'elven';
  if (SAYS.dwarf.test(name)) return 'dwarven';
  if (SAYS.tower.test(name)) return folk === FOLK.ELF ? 'elven' : folk === FOLK.DWARF ? 'dwarven' : folk === FOLK.ORC ? 'hovel' : 'tower';
  if (SAYS.barn.test(name) && folk !== FOLK.DWARF) return 'barn';
  if (folk === FOLK.ELF && (SAYS.hut.test(name) || /\b(farm\w*|cottage)\b/i.test(name))) return SAYS.hut.test(name) ? 'hut' : 'cottage';
  if (SAYS.hobbit.test(name)) return v < 0.6 ? 'smial' : 'burrowed';
  if (folk === FOLK.ELF) return v < 0.72 ? 'elven' : 'pavilion';
  if (folk === FOLK.DWARF) return 'dwarven';
  if (folk === FOLK.HOBBIT) return SAYS.shop.test(name) || SAYS.farm.test(name) ? 'burrowed' : v < 0.52 ? 'smial' : 'burrowed';
  if (folk === FOLK.ORC) return SAYS.farm.test(name) || SAYS.shop.test(name) ? 'cottage' : v < 0.7 ? 'hovel' : 'hut';
  if (SAYS.hut.test(name)) return 'hut';
  if (/\b(stairs?|stair(case|way)|ladder)\b/i.test(name)) return SAYS.worn.test(name) ? 'ruin' : 'tower';
  if (folk === FOLK.NORTH) return /\bstone\b/i.test(name) ? 'cottage' : 'thatched';
  if (folk === FOLK.RUIN && SAYS.worn.test(name)) return v < 0.6 ? 'ruin' : 'cottage';
  if (SAYS.worn.test(name)) return v < 0.5 ? 'hut' : 'cottage';
  if (SAYS.farm.test(name)) return 'cottage';
  if (SAYS.shop.test(name)) return 'shop';
  if (SAYS.fine.test(name)) return 'gabled';
  if (waste) return 'ruin';
  return v < 0.36 ? 'timber' : v < 0.72 ? 'gabled' : 'cottage';
}

/** The roof over several rooms, or null: only what has none, ruins. `turf`: dug into a hill (hobbits.ts). */
export function roofOf(names: readonly string[], folk: number): Roof | 'turf' | null {
  const n = names.length;
  const share = (re: RegExp): number => names.filter((s) => re.test(s)).length / n;
  if (share(SAYS.ruin) > 0.3) return null;
  if (share(folk === FOLK.ELF ? /\btents?\b/i : SAYS.tent) >= 0.3) return 'boards';
  // (What lies under something: low, of stone.)
  if (share(SAYS.under) > 0.3 || share(SAYS.tomb) > 0.3 || (share(SAYS.below) > 0.45 && folk !== FOLK.ELF)) return 'hewn';
  if (share(SAYS.hole) > 0.2 || names.some((s) => SAYS.hole.test(s)) || (folk === FOLK.HOBBIT && share(SAYS.farm) + share(SAYS.shop) + share(SAYS.barn) < 0.15)) return 'turf';
  const byre = share(/\b(barn|stables?|shed|hayloft|cattle|pigsty|kennels?|granary)\b/i);
  if (byre >= 0.5 && folk !== FOLK.DWARF && folk !== FOLK.RUIN) return 'boards';
  if (folk === FOLK.FALLEN) return share(SAYS.worn) > 0.2 ? null : share(/\b(village|dwellings?)\b/i) > 0.3 ? 'straw' : 'leafed';
  if (folk === FOLK.ELF || share(SAYS.elf) > 0.4) return 'leafed';
  if (folk === FOLK.DWARF || share(SAYS.dwarf) > 0.4) return 'hewn';
  if (folk === FOLK.ORC) return 'boards';
  if (share(SAYS.barn) > 0.5) return 'boards';
  if (folk === FOLK.HOBBIT || folk === FOLK.NORTH || share(SAYS.farm) > 0.2 || byre > 0.2 || share(SAYS.hut) > 0.3) return 'straw';
  if (folk === FOLK.RUIN) return share(SAYS.worn) > 0.2 ? null : 'hewn';
  return 'tiled';
}

/** What a room is used for: what stands in it (insides.ts). */
export const USES = [
  'plain', 'tavern', 'kitchen', 'bakery', 'bedroom', 'barracks', 'study', 'library', 'store', 'armoury', 'treasury', 'hall', 'throne', 'chapel', 'stable', 'barn', 'smithy', 'parlour', 'cottage', 'lodge', 'watch', 'prison',
  'shop', 'weapons', 'armour', 'cloth', 'herbs', 'pets', 'mail', 'warriors', 'mages', 'clerics', 'scouts', 'rangers',
] as const;
export type Use = (typeof USES)[number];
/** Read from the top: what is more its own comes first. */
const USE: readonly (readonly [RegExp, Use])[] = [
  [/\b(prisons?|cells?|dungeons?|gaol|jail|torture)\b/i, 'prison'],
  [/\b(post office)\b/i, 'mail'],
  [/\b(throne\w*)\b/i, 'throne'],
  [/\b(temple|chapel|shrine|altar|sanctuary|pray(er|ing)|priest'?s?|healing|awaiting)\b/i, 'chapel'],
  [/\b(clothery|clothes|tailor\w*|weaver\w*|tanner\w*|cloth|cloak room)\b/i, 'cloth'],
  [/\b(pet (store|shop)|kennels?|cages?)\b/i, 'pets'],
  [/\b(herb\w*|pipe\w*|apothecary|druid'?s?)\b/i, 'herbs'],
  [/\b(stables?|stall|corral)\b/i, 'stable'],
  [/\b(barn|cattle|pens?|pig ?sty|hayloft|sheds?|tool ?shed|coop|granary|outhouse)\b/i, 'barn'],
  [/\b(smithy|(black)?smiths?|forges?|smelt\w*|ingot|furnace|kiln|metalworker\w*)\b/i, 'smithy'],
  [/\b(bakery|butcher\w*|grocery|(fish|mushroom) (shop|market))\b/i, 'bakery'],
  [/\b(kitchens?|scullery|pantry|larder|cook\w*)\b/i, 'kitchen'],
  [/\b(common room|tavern|inn|lounge|bar|pub|dining|feast\w*|mess|banquet\w*|game room|refectory|taproom|ale\w*|green dragon|laughing elf|crooked crocus)\b/i, 'tavern'],
  [/\b(armou?ry|weapons-room)\b/i, 'armoury'],
  [/\b(treasur\w*|vault|mathom\S*|bank)\b/i, 'treasury'],
  [/\b(watch ?towers?|guard towers?|guard ?(posts?|shack|station)|gate ?house|look-?out|bell-?tower|top of (the|a) \S* ?tower|castle gate)\b/i, 'watch'],
  [/\b(barracks|guards?'?|guardroom|quarters|dormitor\w+|lodging\w*|infirmary)\b/i, 'barracks'],
  [/\b(bed ?rooms?|bed ?chambers?|sleeping|private rooms?|guest\w*|master'?s? (bed)?room)\b/i, 'bedroom'],
  [/\b(librar\w+|archives?|scriptorium|reading room)\b/i, 'library'],
  [/\b(laborator\w+|sorcerer\S*|magic|magi\S*|arcane|alchem\w+)\b/i, 'mages'],
  [/\b(study|office|map room|war room|lessons)\b/i, 'study'],
  [/\b(general store|supply shop)\b/i, 'shop'],
  [/\b(stor(e|age)\w*|stash|cache|cellar|closet|supply|supplies|warehouse|attic|(wind)?mill)\b/i, 'store'],
  [/\b(shop|emporium|market|store|bazaar|caravanserai)\b/i, 'shop'],
  [/\b(hall|court|council|gallery|rotunda|antechamber)\b/i, 'hall'],
  [/\b(hunter\S*|hunting|trapper\S*|lodge|woodm[ae]n\S*|ranger\S*)\b/i, 'lodge'],
  [/\b(huts?|shacks?|cabin|abode|shelter|dwellings?|farm ?house|farm|hideout|hideaway|shanty|small house|cottage|yurt)\b/i, 'cottage'],
  [/\b(living ?rooms?|parlou?r|sitting|foyer|cosy|cozy|house|home|hole|smial|bag end|room|flet)\b/i, 'parlour'],
];
/** What the map says itself of who keeps it, sooner than its name does (MOB_FLAGS). */
const KEPT: readonly (readonly [(typeof MOB_FLAGS)[number], Use])[] = [
  ['pet_shop', 'pets'], ['mage_guild', 'mages'], ['cleric_guild', 'clerics'], ['warrior_guild', 'warriors'], ['ranger_guild', 'rangers'], ['scout_guild', 'scouts'], ['weapon_shop', 'weapons'], ['armour_shop', 'armour'],
];
const SELLS: ReadonlySet<Use> = new Set<Use>(['tavern', 'kitchen', 'bakery', 'smithy', 'cloth', 'herbs', 'pets', 'stable', 'weapons']);
export function useOf(name: string, mobs = 0): Use {
  const says = USE.find(([re]) => re.test(name))?.[1] ?? 'plain';
  if (!mobs) return says;
  const is = (f: (typeof MOB_FLAGS)[number]): boolean => (mobs & (1 << MOB_FLAGS.indexOf(f))) !== 0;
  if (says === 'smithy' || says === 'cloth' || says === 'stable') return says;
  const kept = KEPT.find(([f]) => is(f));
  if (kept) return kept[1];
  if (is('food_shop')) return says === 'tavern' || says === 'plain' ? 'tavern' : 'bakery';
  if (is('shop')) return SELLS.has(says) ? says : 'shop';
  return is('rent') && !['barracks', 'bedroom', 'prison', 'chapel'].includes(says) ? 'tavern' : says;
}
/** Somebody keeps a shop, an inn or a guild there: it is no ruin within. */
export const keptUp = (mobs: number): boolean => (mobs & 0xfff) !== 0;

/** A room under the sky that is a place of its own: a shop, a guild, a stable, where the map has it as town and not as a house. */
export const standsOpen = (map: MapData, o: World, r: number): boolean =>
  o.inside[r] === OUTSIDE && /\b(shop|smithy|stables?|guild|hall|library|house|pavilion|kitchen|bakery|temple|armoury|store|inn)\b/i.test(map.names[r]!) && !/\b(before|near|outside|behind|by|in front|entrance|road|street|path|yard|garden|sign|bridge|above|north|south|east|west)\b/i.test(map.names[r]!);
/** A floor among the crowns under the open sky: an elves' talan, a hunter's stand in a tree. */
export const isFlet = (map: MapData, o: World, r: number): boolean =>
  o.inside[r] === OUTSIDE && (FLETS.test(map.names[r]!) || aloft(map, r) !== 0) && !UNDER.test(map.names[r]!);
const FLETS = /\b(flet|talan|tree ?house)\b/i;
const UP = /\b(platform|perch|treetops?|(high|up) in (the|a) tree|elven home|house of gold)\b/i;
const ALOFT = /\b(flet|talan|mallorn|tree ?tops?|branches|high in (the|a) trees?)\b/i;
const aloft = tells('aloft', (d, name) => UP.test(name) && ALOFT.test(d));
const UNDER = /\b(beneath|under|below|near|beside|viewing|web\S*|foot of|above a)\b/i;
export const isHouse = (o: World, r: number): boolean => o.map.z[r] === 0 && o.inside[r] === BUILDING;
