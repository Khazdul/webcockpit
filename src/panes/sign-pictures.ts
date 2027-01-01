// Where each of the map's signs (src/map/signs.ts) is in MMapper's pictures
// (public/map/pixmaps/, 128 px squares with the sign in a corner, as it lies
// in its room): the file, and the square round the sign in it. A room's box
// shows the sign alone, as large as its text (ADR 0218).

import type { Flag } from '../map/signs';

/** File without its ending; left, top and side of the square, px of the picture. */
const AT: Readonly<Record<Flag, readonly [file: string, x: number, y: number, side: number]>> = {
  rent: ['mob-rent', 34, 21, 93],
  shop: ['mob-shop', 34, 19, 95],
  weapon_shop: ['mob-weaponshop', 33, 15, 99],
  armour_shop: ['mob-armourshop', 34, 19, 95],
  food_shop: ['mob-foodshop', 32, 14, 100],
  pet_shop: ['mob-petshop', 34, 19, 95],
  guild: ['mob-guild', 34, 19, 95],
  scout_guild: ['mob-scoutguild', 26, 4, 110],
  mage_guild: ['mob-mageguild', 26, 4, 110],
  cleric_guild: ['mob-clericguild', 26, 4, 110],
  warrior_guild: ['mob-warriorguild', 26, 4, 110],
  ranger_guild: ['mob-rangerguild', 26, 4, 110],
  aggressive_mob: ['mob-aggmob', 38, 32, 84],
  quest_mob: ['mob-questmob', 8, 4, 111],
  passive_mob: ['mob-passivemob', 78, 61, 53],
  elite_mob: ['mob-elitemob', 34, 35, 91],
  super_mob: ['mob-smob', 6, 22, 116],
  milkable: ['mob-milkable', -2, -2, 68],
  rattlesnake: ['mob-rattlesnake', 6, 4, 115],
  treasure: ['load-treasure', 11, 7, 55],
  armour: ['load-armour', 7, 11, 50],
  weapon: ['load-weapon', 10, 6, 52],
  water: ['load-water', 16, 13, 48],
  food: ['load-food', 9, 6, 54],
  herb: ['load-herb', 1, 9, 57],
  key: ['load-key', 12, 11, 55],
  mule: ['load-mule', 0, 6, 48],
  horse: ['load-horse', 0, 6, 47],
  pack_horse: ['load-pack', 6, -5, 69],
  trained_horse: ['load-trained', 6, -4, 68],
  rohirrim: ['load-rohirrim', 6, -4, 68],
  warg: ['load-warg', 0, 6, 48],
  boat: ['load-boat', 6, -2, 63],
  attention: ['load-attention', 34, 14, 59],
  tower: ['load-watch', 0, 6, 47],
  clock: ['load-clock', 9, 9, 48],
  mail: ['load-mail', 2, 6, 63],
  stable: ['load-stable', 3, 3, 63],
  white_word: ['load-whiteword', 25, 25, 78],
  dark_word: ['load-darkword', 25, 25, 78],
  equipment: ['load-equipment', 9, 2, 60],
  coach: ['load-coach', 19, 18, 95],
  ferry: ['load-ferry', 25, 25, 78],
  deathtrap: ['load-deathtrap', 0, 0, 128],
};
const PICTURE = 128;

/** The picture's path under the map's assets. */
export const signPath = (flag: Flag): string => `pixmaps/${AT[flag][0]}.png`;

/** Shows only the sign of `url` in a square element, whatever its size (percentages: its text decides that). */
export function cropSign(el: HTMLElement, flag: Flag, url: string): void {
  const [, x, y, side] = AT[flag];
  // (A place in per cent is of what the picture is larger than its element.)
  const at = (v: number): string => `${(side === PICTURE ? 0 : (100 * v) / (PICTURE - side)).toFixed(2)}%`;
  el.style.backgroundImage = `url("${url}")`;
  el.style.backgroundSize = `${((100 * PICTURE) / side).toFixed(2)}%`;
  el.style.backgroundPosition = `${at(x)} ${at(y)}`;
}
