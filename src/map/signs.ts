// What the map's own marks of a room are called and which of them tells most:
// shops, guilds, keys, water, dangers. Each client draws them its own way
// (the desktop app: native/core/map3d/badges.ts). Pure.

import { LOAD_FLAGS, MOB_FLAGS } from './model';

export type Flag = (typeof MOB_FLAGS)[number] | (typeof LOAD_FLAGS)[number];
/** What a room's box calls it, the most telling first: a room shows the first of them, or the first few. */
export const SAYS: Readonly<Record<Flag, string>> = {
  deathtrap: 'Death trap',
  super_mob: 'Very dangerous foe',
  elite_mob: 'Dangerous foe',
  aggressive_mob: 'Attacks on sight',
  rattlesnake: 'Rattlesnake',
  attention: 'Take care here',
  rent: 'Inn, rent here',
  warrior_guild: "Warriors' guild",
  mage_guild: "Mages' guild",
  cleric_guild: "Clerics' guild",
  scout_guild: "Scouts' guild",
  ranger_guild: "Rangers' guild",
  guild: 'Guild',
  shop: 'Shop',
  weapon_shop: 'Weapon shop',
  armour_shop: 'Armour shop',
  food_shop: 'Food shop',
  pet_shop: 'Pet shop',
  stable: 'Stable',
  coach: 'Coach',
  ferry: 'Ferry',
  mail: 'Mail',
  water: 'Water',
  key: 'Key',
  treasure: 'Treasure',
  quest_mob: 'Quest',
  herb: 'Herbs',
  boat: 'Boat',
  horse: 'Horse',
  trained_horse: 'Trained horse',
  pack_horse: 'Pack horse',
  rohirrim: 'Horse of the Rohirrim',
  mule: 'Mule',
  warg: 'Warg',
  weapon: 'Weapon',
  armour: 'Armour',
  equipment: 'Equipment',
  food: 'Food',
  milkable: 'Can be milked',
  tower: 'Watchtower',
  clock: 'Clock',
  white_word: 'White word',
  dark_word: 'Dark word',
  passive_mob: 'Somebody is here',
};
export const FLAGS = Object.keys(SAYS) as Flag[];
/** The bit of a flag, and whose. */
const BITS = FLAGS.map((f) => {
  const i = (MOB_FLAGS as readonly string[]).indexOf(f);
  return i >= 0 ? { mob: 1 << i, load: 0 } : { mob: 0, load: 1 << (LOAD_FLAGS as readonly string[]).indexOf(f) };
});
/** The last that matter from afar, where a room shows one only. */
export const MATTERS = FLAGS.indexOf('treasure');

/** What a room is marked with (indexes of FLAGS), the most telling first; what another says already is left out. */
export function badgesOf(mob: number, load: number): number[] {
  const has = BITS.flatMap((b, i) => ((mob & b.mob) | (load & b.load) ? [i] : []));
  const any = (...f: Flag[]): boolean => f.some((k) => has.includes(FLAGS.indexOf(k)));
  const said: Flag[] = [];
  if (any('weapon_shop', 'armour_shop', 'food_shop', 'pet_shop')) said.push('shop');
  if (any('warrior_guild', 'mage_guild', 'cleric_guild', 'scout_guild', 'ranger_guild')) said.push('guild');
  if (any('super_mob')) said.push('elite_mob');
  if (any('super_mob', 'elite_mob')) said.push('aggressive_mob');
  return has.filter((i) => !said.includes(FLAGS[i]!));
}
