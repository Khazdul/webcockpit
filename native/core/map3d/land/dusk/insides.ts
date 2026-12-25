// What a house is within, when it is open from above: a floor, walls cut off
// at breast height, doors, and what people have in their rooms. A room's
// middle and its ways out stay free. Pure.

import { FOLK, type Use } from './folk';
import { Kit, M, type Model, type V } from './kit';
import { DEEPS, type Deep, deepModel } from './deep';
import { WARES, type Ware, wareModel } from './wares';

const OWN = ['floor', 'wallIn', 'wallGap', 'doorIn', 'table', 'round', 'bed', 'hearth', 'barrels', 'shelf', 'books', 'counter', 'rug', 'hay', 'anvil', 'pillar', 'chair', 'chest', 'plant'] as const;
export const INNER = [...OWN, ...WARES, ...DEEPS] as const;
export type Inner = (typeof INNER)[number];
const HIGH = 0.25;

/** A piece of wall along x, `a` to `b`, in lengths, so that it follows the ground. */
function wall(k: Kit, a: number, b: number, n: number): void {
  const t = 0.036;
  for (let i = 0; i < n; i++) {
    const [p, q] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
    k.quad([p, -t, -0.2], [q, -t, -0.2], [q, -t, HIGH], [p, -t, HIGH], M.WALL, { nv: 2 }).quad([q, t, -0.2], [p, t, -0.2], [p, t, HIGH], [q, t, HIGH], M.WALL, { nv: 2 });
    k.quad([p, -t, HIGH], [q, -t, HIGH], [q, t, HIGH], [p, t, HIGH], M.CUT);
    k.quad([p, -t - 0.004, -0.02], [q, -t - 0.004, -0.02], [q, -t - 0.004, 0.035], [p, -t - 0.004, 0.035], M.BEAM).quad([q, t + 0.004, -0.02], [p, t + 0.004, -0.02], [p, t + 0.004, 0.035], [q, t + 0.004, 0.035], M.BEAM);
  }
  k.quad([a, t, -0.2], [a, -t, -0.2], [a, -t, HIGH], [a, t, HIGH], M.WALL).quad([b, -t, -0.2], [b, t, -0.2], [b, t, HIGH], [b, -t, HIGH], M.WALL);
}
const post = (k: Kit, x: number): Kit => k.box(x - 0.024, x + 0.024, -0.046, 0.046, -0.2, HIGH + 0.018, M.BEAM, 'b');
const stool = (k: Kit, x: number, y: number): Kit => k.lathe(x, y, [[0.026, 0], [0.019, 0.022], [0.024, 0.044], [0.033, 0.046], [0.033, 0.06], [0, 0.062]], 8, M.PLANK, 0.8);
const mug = (k: Kit, x: number, y: number, z: number): Kit => k.lathe(x, y, [[0.0135, z], [0.0135, z + 0.026], [0, z + 0.022]], 6, M.IRON, 1);
const candle = (k: Kit, x: number, y: number, z: number): Kit => k.lathe(x, y, [[0.02, z], [0.017, z + 0.007], [0.0095, z + 0.008], [0.0095, z + 0.03]], 6, M.PALE, 1).lathe(x, y, [[0.007, z + 0.03], [0.011, z + 0.042], [0, z + 0.066]], 5, M.LAMP, 1).gleam(x, y, z + 0.035, 0.05);
const barrel = (k: Kit, x: number, y: number, r: number, h: number): Kit => k.lathe(x, y, [[r * 0.82, 0], [r, h * 0.5], [r * 0.82, h], [r * 0.7, h - 0.006], [0, h - 0.006]], 9, M.PLANK, 0.75).lathe(x, y, [[r * 0.93, h * 0.2], [r * 0.97, h * 0.27]], 9, M.IRON, 0.5).lathe(x, y, [[r * 0.98, h * 0.72], [r * 0.94, h * 0.79]], 9, M.IRON, 0.5);

/** Those against a wall have it behind them, at +y; those of a corner have the corner at (+x, +y) of their middle. */
export function innerModel(what: Inner): Model {
  if ((DEEPS as readonly string[]).includes(what)) return deepModel(what as Deep);
  if ((WARES as readonly string[]).includes(what)) return wareModel(what as Ware).done(what === 'hide');
  const k = new Kit();
  k.foot = [0, 0];
  switch (what) {
    case 'floor': k.quad([-0.5, -0.5, 0.012], [0.5, -0.5, 0.012], [0.5, 0.5, 0.012], [-0.5, 0.5, 0.012], M.FLOOR, { nu: 4, nv: 4 }); return k.done(true);
    case 'wallIn': wall(k, -0.5, 0.5, 4); post(post(k, -0.5), 0.5); break;
    case 'wallGap': wall(k, -0.5, -0.18, 2); wall(k, 0.18, 0.5, 2); post(post(post(post(k, -0.5), -0.17), 0.17), 0.5); break;
    case 'doorIn':
      k.box(-0.19, 0.19, -0.03, 0.03, HIGH - 0.01, HIGH + 0.025, M.BEAM, '');
      k.put(-0.15, 0, 0, 0.5, () => { k.box(0, 0.28, -0.011, 0.011, -0.02, HIGH - 0.015, M.DOOR, 'b').box(0.24, 0.255, -0.02, 0.02, 0.1, 0.118, M.GOLD, ''); });
      break;
    case 'table':
      k.box(-0.205, 0.205, -0.075, 0.075, 0.078, 0.097, M.PLANK, '').box(-0.16, 0.16, -0.012, 0.012, 0.022, 0.04, M.BEAM, '');
      for (const x of [-0.17, 0.17]) k.box(x - 0.019, x + 0.019, -0.052, 0.052, 0, 0.078, M.BEAM, 'tb');
      for (const y of [-0.125, 0.125]) { k.box(-0.19, 0.19, y - 0.027, y + 0.027, 0.04, 0.056, M.PLANK, ''); for (const x of [-0.15, 0.15]) k.box(x - 0.016, x + 0.016, y - 0.022, y + 0.022, 0, 0.04, M.BEAM, 'tb'); }
      candle(k, 0.0, 0, 0.094); mug(k, -0.12, -0.025, 0.094); mug(k, 0.1, 0.025, 0.094); mug(k, 0.14, -0.02, 0.094);
      k.lathe(-0.06, 0.02, [[0.03, 0.095], [0.034, 0.102], [0, 0.099]], 8, M.PALE, 1).lump([-0.06, 0.02, 0.106], [0.018, 0.015, 0.01], 0, 0.1, 3, M.HAY);
      break;
    case 'round':
      k.lathe(0, 0, [[0.088, 0.074], [0.092, 0.092], [0, 0.092]], 14, M.PLANK, 0.9).lathe(0, 0, [[0.055, 0], [0.026, 0.022], [0.022, 0.05], [0.034, 0.074]], 8, M.BEAM, 0.5);
      for (const [x, y] of [[-0.12, 0.04], [0.11, 0.06], [0.03, -0.125]] as const) stool(k, x, y);
      candle(k, 0.01, 0.01, 0.09); mug(k, -0.045, 0.02, 0.09); mug(k, 0.045, -0.03, 0.09);
      break;
    case 'bed':
      k.box(-0.072, 0.072, -0.13, 0.13, 0.02, 0.05, M.PLANK, 'b').box(-0.08, 0.08, 0.13, 0.145, 0, 0.13, M.BEAM, 'b').box(-0.08, 0.08, -0.145, -0.13, 0, 0.08, M.BEAM, 'b');
      k.quad([-0.07, -0.128, 0.076], [0.07, -0.128, 0.076], [0.07, 0.05, 0.08], [-0.07, 0.05, 0.08], M.CLOTH, { nu: 3, nv: 3, soft: 0.2 }).quad([-0.074, 0.05, 0.03], [-0.074, -0.128, 0.03], [-0.07, -0.128, 0.076], [-0.07, 0.05, 0.08], M.CLOTH).quad([0.074, -0.128, 0.03], [0.074, 0.05, 0.03], [0.07, 0.05, 0.08], [0.07, -0.128, 0.076], M.CLOTH);
      k.box(-0.07, 0.07, 0.05, 0.128, 0.05, 0.074, M.PALE, 'b').lump([0, 0.09, 0.082], [0.052, 0.028, 0.016], 1, 0.05, 2, M.PALE);
      break;
    case 'hearth':
      // Its back to the wall; the fire looks into the room.
      for (const x of [-1, 1]) k.box(x * 0.105 - 0.028, x * 0.105 + 0.028, -0.055, 0.05, 0, 0.17, M.STONE, 'b', 2);
      k.box(-0.15, 0.15, -0.07, 0.05, 0.155, 0.19, M.STONE, '').box(-0.085, 0.085, -0.02, 0.05, 0.19, 0.36, M.STONE, 'b', 2).box(-0.07, 0.07, -0.01, 0.045, 0.355, 0.362, M.DARK, 'b');
      k.quad([-0.08, 0.03, 0], [0.08, 0.03, 0], [0.08, 0.03, 0.155], [-0.08, 0.03, 0.155], M.EMBER);
      k.box(-0.15, 0.15, -0.12, 0.05, -0.1, 0.014, M.STONE, 'b').quad([-0.07, -0.055, 0.017], [0.07, -0.055, 0.017], [0.07, 0.03, 0.017], [-0.07, 0.03, 0.017], M.EMBER);
      k.beam([-0.06, -0.02, 0.024], [0.055, -0.005, 0.034], 0.02, M.BARK, 5).beam([-0.05, 0.005, 0.03], [0.06, -0.03, 0.03], 0.018, M.BARK, 5);
      for (const [x, h] of [[-0.035, 0.075], [0.005, 0.11], [0.04, 0.07]] as const) k.lathe(x, -0.01, [[0.014, 0.03], [0.022, 0.052], [0.013, 0.03 + h * 0.62], [0, 0.03 + h]], 6, M.FLAME, 0.2);
      k.gleam(0, -0.06, 0.07, 0.2);
      break;
    case 'barrels': barrel(k, 0.03, 0.03, 0.05, 0.12); barrel(k, -0.075, 0.045, 0.045, 0.105); barrel(k, 0.045, -0.075, 0.042, 0.1); k.box(-0.1, -0.03, -0.08, -0.02, 0, 0.055, M.PLANK, 'b'); break;
    case 'shelf':
      for (const x of [-0.15, 0.15]) k.box(x - 0.008, x + 0.008, -0.02, 0.05, 0, 0.23, M.BEAM, 'b');
      for (const z of [0.045, 0.115, 0.185]) { k.box(-0.15, 0.15, -0.02, 0.05, z, z + 0.01, M.PLANK, ''); for (let i = 0; i < 5; i++) { const x = -0.12 + i * 0.058 + 0.01 * Math.sin(i * 7 + z * 90); if ((i + Math.round(z * 100)) % 4 === 0) continue; if (i % 2) k.lathe(x, 0.012, [[0.016, z + 0.01], [0.021, z + 0.03], [0.012, z + 0.045], [0, z + 0.043]], 6, i % 3 ? M.CLOTH : M.STONE, 0.4); else k.box(x - 0.02, x + 0.02, -0.008, 0.035, z + 0.01, z + 0.042, M.PLANK, 'b'); } }
      break;
    case 'books':
      k.box(-0.15, 0.15, 0.028, 0.05, 0, 0.24, M.BEAM, 'b');
      for (const x of [-0.15, 0.15]) k.box(x - 0.008, x + 0.008, -0.012, 0.05, 0, 0.24, M.BEAM, 'b');
      for (const z of [0.01, 0.085, 0.16]) k.box(-0.15, 0.15, -0.012, 0.045, z - 0.008, z, M.BEAM, '').quad([-0.142, 0.0, z], [0.142, 0.0, z], [0.142, 0.0, z + 0.058], [-0.142, 0.0, z + 0.058], M.PAGES).quad([-0.142, 0, z + 0.058], [0.142, 0, z + 0.058], [0.142, 0.03, z + 0.058], [-0.142, 0.03, z + 0.058], M.PALE);
      k.box(-0.15, 0.15, -0.014, 0.05, 0.236, 0.246, M.BEAM, '');
      break;
    case 'counter':
      k.box(-0.18, 0.18, -0.035, 0.035, 0, 0.095, M.PLANK, 'b').box(-0.195, 0.195, -0.05, 0.05, 0.095, 0.107, M.BEAM, '');
      candle(k, 0.14, 0.01, 0.107); mug(k, -0.05, -0.01, 0.107); mug(k, 0.02, 0.012, 0.107); k.lathe(-0.13, 0.0, [[0.026, 0.108], [0.032, 0.14], [0.018, 0.155], [0, 0.152]], 7, M.CLOTH, 0.4);
      break;
    case 'rug':
      // (In small pieces, as the floor under it is, or that comes through.)
      k.quad([-0.23, -0.16, 0.02], [0.23, -0.16, 0.02], [0.23, 0.16, 0.02], [-0.23, 0.16, 0.02], M.CLOTH, { nu: 4, nv: 3 }).quad([-0.2, -0.13, 0.024], [0.2, -0.13, 0.024], [0.2, 0.13, 0.024], [-0.2, 0.13, 0.024], M.PAGES, { nu: 4, nv: 3 });
      k.quad([-0.17, -0.1, 0.028], [0.17, -0.1, 0.028], [0.17, 0.1, 0.028], [-0.17, 0.1, 0.028], M.CLOTH, { nu: 4, nv: 2 });
      return k.done(true);
    case 'hay':
      k.lump([0.02, 0.02, 0.01], [0.11, 0.1, 0.09], 1, 0.2, 4, M.HAY).lump([-0.08, -0.05, 0.005], [0.06, 0.05, 0.035], 1, 0.3, 9, M.HAY);
      for (const y of [-0.13]) { k.box(-0.13, 0.13, y - 0.008, y + 0.008, 0.045, 0.06, M.PLANK, '').box(-0.13, 0.13, y - 0.008, y + 0.008, 0.095, 0.11, M.PLANK, ''); for (const x of [-0.125, 0.125]) k.box(x - 0.016, x + 0.016, y - 0.016, y + 0.016, 0, 0.14, M.BEAM, 'b'); }
      break;
    case 'anvil':
      k.lathe(0, 0, [[0.045, 0], [0.04, 0.05], [0, 0.05]], 8, M.BARK, 0.8).box(-0.016, 0.016, -0.02, 0.02, 0.05, 0.075, M.IRON, 'b').box(-0.04, 0.03, -0.02, 0.02, 0.075, 0.095, M.IRON, '').tri([0.03, -0.018, 0.094], [0.075, 0, 0.09], [0.03, 0.018, 0.094], M.IRON).tri([0.03, 0.018, 0.077], [0.075, 0, 0.09], [0.03, -0.018, 0.077], M.IRON);
      barrel(k, 0.1, 0.08, 0.04, 0.085); k.beam([-0.09, 0.07, 0.01], [-0.02, 0.1, 0.13], 0.01).box(-0.035, -0.005, 0.085, 0.115, 0.125, 0.15, M.IRON, '');
      break;
    case 'pillar': k.box(-0.045, 0.045, -0.045, 0.045, 0, 0.035, M.STONE, 'b').lathe(0, 0, [[0.036, 0.035], [0.03, 0.05], [0.028, 0.28], [0.045, 0.32], [0.045, 0.335], [0, 0.335]], 8, M.WALL, 0.6); break;
    case 'chair':
      k.box(-0.045, 0.045, -0.04, 0.045, 0.02, 0.05, M.CLOTH, 'b').box(-0.05, 0.05, 0.035, 0.055, 0.02, 0.13, M.BEAM, 'b').quad([-0.042, 0.033, 0.055], [0.042, 0.033, 0.055], [0.042, 0.033, 0.122], [-0.042, 0.033, 0.122], M.CLOTH);
      for (const x of [-1, 1]) k.box(x * 0.05 - 0.008, x * 0.05 + 0.008, -0.045, 0.045, 0, 0.075, M.BEAM, 'b');
      break;
    case 'chest':
      k.box(-0.065, 0.065, -0.038, 0.038, 0, 0.05, M.PLANK, 'b');
      for (let i = 0; i < 5; i++) { const at = (t: number): V => [0, Math.cos((t / 5) * Math.PI) * 0.04, 0.05 + Math.sin((t / 5) * Math.PI) * 0.03]; const [a, b] = [at(i), at(i + 1)]; k.quad([0.067, a[1], a[2]], [0.067, b[1], b[2]], [-0.067, b[1], b[2]], [-0.067, a[1], a[2]], M.PLANK, { soft: 0.4 }); }
      k.box(-0.01, 0.01, -0.044, -0.036, 0.035, 0.06, M.GOLD, '');
      break;
    case 'plant': k.lathe(0, 0, [[0.03, 0], [0.042, 0.05], [0.045, 0.055], [0.036, 0.052], [0, 0.048]], 8, M.STONE, 0.5).lump([0, 0, 0.1], [0.055, 0.055, 0.06], 1, 0.25, 7, M.LEAF).lump([0.01, 0.01, 0.145], [0.03, 0.03, 0.025], 0, 0.3, 8, M.BLOOM); break;
  }
  return k.done();
}

/** What stands in a room: against a wall ('w'), in a corner ('c') or in the middle, the most needed first: the first says what the room is. */
export const FURNISH: Readonly<Record<Use, readonly (readonly [Inner, 'w' | 'c' | 'm'])[]>> = {
  plain: [['chest', 'c'], ['barrels', 'c']],
  tavern: [['kegs', 'w'], ['round', 'c'], ['hearth', 'w'], ['rug', 'm'], ['round', 'c'], ['counter', 'w'], ['round', 'c']],
  kitchen: [['hearth', 'w'], ['dresser', 'w'], ['loaves', 'w'], ['sacks', 'c'], ['barrels', 'c']],
  bakery: [['loaves', 'w'], ['hearth', 'w'], ['sacks', 'c'], ['dresser', 'w'], ['sacks', 'c'], ['barrels', 'c']],
  bedroom: [['bed', 'c'], ['rug', 'm'], ['chest', 'c'], ['hearth', 'w'], ['bed', 'c'], ['shelf', 'w']],
  barracks: [['bed', 'c'], ['arms', 'w'], ['bed', 'c'], ['bed', 'c'], ['chest', 'c']],
  study: [['desk', 'w'], ['books', 'w'], ['rug', 'm'], ['chair', 'c'], ['maps', 'w'], ['chest', 'c']],
  library: [['books', 'w'], ['desk', 'w'], ['books', 'w'], ['rug', 'm'], ['chair', 'c'], ['books', 'w'], ['chair', 'c']],
  store: [['barrels', 'c'], ['shelf', 'w'], ['sacks', 'c'], ['barrels', 'c'], ['chest', 'c']],
  armoury: [['arms', 'w'], ['armour', 'c'], ['bow', 'w'], ['armour', 'c'], ['arms', 'w'], ['chest', 'c']],
  treasury: [['hoard', 'c'], ['chest', 'c'], ['shelf', 'w'], ['hoard', 'c'], ['desk', 'w']],
  hall: [['banner', 'w'], ['rug', 'm'], ['pillar', 'c'], ['pillar', 'c'], ['pillar', 'c'], ['pillar', 'c'], ['hearth', 'w'], ['banner', 'w']],
  throne: [['throne', 'w'], ['rug', 'm'], ['brazier', 'c'], ['brazier', 'c'], ['banner', 'w'], ['pillar', 'c'], ['pillar', 'c'], ['banner', 'w']],
  chapel: [['altar', 'w'], ['rug', 'm'], ['bench', 'w'], ['plant', 'c'], ['plant', 'c'], ['bench', 'w']],
  stable: [['stall', 'w'], ['hay', 'c'], ['stall', 'w'], ['barrels', 'c']],
  barn: [['hay', 'c'], ['hay', 'c'], ['sacks', 'c'], ['barrels', 'c']],
  smithy: [['forge', 'w'], ['anvil', 'c'], ['arms', 'w'], ['barrels', 'c']],
  parlour: [['hearth', 'w'], ['rug', 'm'], ['chair', 'c'], ['round', 'c'], ['books', 'w'], ['chest', 'c']],
  cottage: [['hearth', 'w'], ['bed', 'c'], ['round', 'c'], ['shelf', 'w'], ['chest', 'c']],
  lodge: [['antlers', 'w'], ['hide', 'm'], ['hearth', 'w'], ['bed', 'c'], ['bow', 'w'], ['barrels', 'c']],
  watch: [['brazier', 'c'], ['bow', 'w'], ['arms', 'w'], ['chest', 'c']],
  prison: [['chains', 'w'], ['pallet', 'c'], ['chains', 'w'], ['pallet', 'c']],
  shop: [['counter', 'w'], ['shelf', 'w'], ['sacks', 'c'], ['shelf', 'w'], ['barrels', 'c'], ['chest', 'c']],
  weapons: [['arms', 'w'], ['counter', 'w'], ['armour', 'c'], ['bow', 'w'], ['chest', 'c']],
  armour: [['armour', 'c'], ['arms', 'w'], ['armour', 'c'], ['counter', 'w'], ['armour', 'c']],
  cloth: [['bolts', 'w'], ['rug', 'm'], ['counter', 'w'], ['bolts', 'w'], ['chest', 'c']],
  herbs: [['herbs', 'w'], ['counter', 'w'], ['plant', 'c'], ['shelf', 'w'], ['plant', 'c'], ['sacks', 'c']],
  pets: [['cages', 'w'], ['hay', 'c'], ['counter', 'w'], ['cages', 'w'], ['sacks', 'c']],
  mail: [['letters', 'w'], ['counter', 'w'], ['letters', 'w'], ['chest', 'c'], ['sacks', 'c']],
  warriors: [['dummy', 'c'], ['arms', 'w'], ['banner', 'w'], ['rug', 'm'], ['dummy', 'c'], ['armour', 'c'], ['brazier', 'c']],
  mages: [['orrery', 'c'], ['cauldron', 'c'], ['books', 'w'], ['rug', 'm'], ['books', 'w'], ['brazier', 'c'], ['desk', 'w']],
  clerics: [['altar', 'w'], ['rug', 'm'], ['basin', 'c'], ['books', 'w'], ['bench', 'w'], ['plant', 'c']],
  scouts: [['maps', 'w'], ['hoard', 'c'], ['round', 'c'], ['bow', 'w'], ['barrels', 'c'], ['chest', 'c']],
  rangers: [['bow', 'w'], ['hide', 'm'], ['antlers', 'w'], ['herbs', 'w'], ['cauldron', 'c'], ['chest', 'c']],
};
/** What a people has in its place; null: nothing. */
const OTHERS: Partial<Record<number, Partial<Record<Inner, Inner | null>>>> = {
  [FOLK.ELF]: { barrels: 'plant', hay: 'plant', sacks: 'plant', antlers: 'herbs', brazier: 'lantern', chest: 'lantern', pillar: 'pillar' },
  [FOLK.DWARF]: { round: 'slab', plant: 'brazier', chair: 'slab', bow: 'arms', chest: 'hoard' },
  [FOLK.NORTH]: { hearth: 'longfire', rug: 'hide', plant: 'barrels' },
  [FOLK.ORC]: { hearth: 'spit', books: 'chains', rug: 'hide', chair: 'bones', counter: 'barrels', bed: 'pallet', plant: 'bones', chest: 'bones', dresser: null, altar: 'cauldron', banner: 'bones', desk: 'maps', loaves: 'spit', kegs: 'spit', letters: null, round: 'bones', cages: 'chains', antlers: 'bones' },
  [FOLK.RUIN]: { rug: null, books: null, chair: null, hearth: null, dresser: null, loaves: null, desk: null, banner: null, lantern: null, cages: null, bolts: null, letters: null, herbs: null, orrery: null, cauldron: null, basin: null, brazier: null, longfire: null, hide: null, maps: null, dummy: null, hoard: 'chest', armour: null, kegs: 'barrels', forge: null },
};
/** (An elves' room has one or two lamps, not one in every corner: the second time it is flowers.) */
export function instead(what: Inner, folk: number, had: ReadonlySet<Inner> = new Set()): Inner | null {
  const it = OTHERS[folk === FOLK.FALLEN ? FOLK.RUIN : folk]?.[what];
  const now = it === undefined ? what : it;
  // (What one people has for several things it has once; but each Orc has something to lie on.)
  if (now && now !== 'pallet' && it !== undefined && had.has(now) && now !== what) return folk === FOLK.ELF ? 'plant' : folk === FOLK.RUIN || folk === FOLK.FALLEN || folk === FOLK.ORC ? null : what;
  return now;
}
