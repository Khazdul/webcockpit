// What one stands on up in a tree, over the land (../layer.ts): an elves' flet
// round its trunk, the boughs of an oak or a larch; and the Swan on the
// Celebrant, which the map has there too. It is level, over the highest of the
// ground below it. Pure.

import { DIR_COUNT, EXIT_FLAG } from '../../../../../src/map/model';
import { landOf } from '../../atlas';
import { type World, heightAt } from '../../world';
import { Kit, M, type Model, type V } from './kit';

export type Aloft = 'flet' | 'boughs' | 'swan';
const FLET = /\b(flet|talan|platform in the trees?)\b/i;
const TREE = /\b(tree|oak|larch|yew|elm|bough|branches|tree-?top)\b/i;
/** What there is in a room over the land, or null: a hill's top, a cabin. */
export function aloftAt(o: World, r: number): Aloft | null {
  const { map } = o;
  if (map.z[r]! <= 0) return null;
  const name = map.names[r]!;
  if (/\bswan\b/i.test(name)) return 'swan';
  if (FLET.test(name)) return 'flet';
  return TREE.test(name) || (/\blookout\b/i.test(name) && /\bbranches\b/i.test(map.descs[r]!)) ? 'boughs' : null;
}
/** So far below its place it is while the land has not begun to step back (rooms). */
export const SUNK = 0.9;
export const risenTo = (much: number): number => much * much * (3 - 2 * much);
/** Its floor's top is so much over where it stands. */
const TOP: Readonly<Record<Aloft, number>> = { flet: 0.04, boughs: 0.045, swan: 0.075 };
/** How high it stands. */
export function footAt(o: World, r: number, what: Aloft): number {
  const [x, y] = [o.map.x[r]!, o.map.y[r]!];
  if (what === 'swan') return heightAt(o, x + 0.5, y + 0.5);
  // (Flets with a way between them are one floor.)
  const all = [r];
  for (let i = 0; i < all.length; i++) for (const [d, q] of besideAt(o, all[i]!).entries()) if (d < 4 && q >= 0 && !all.includes(q)) all.push(q);
  return Math.max(...all.map((q) => footOf(o, q)));
}
/** N S E W: the room there that is up in the trees too, or -1. */
export function besideAt(o: World, r: number): number[] {
  const { map } = o;
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy], d) => {
    const slot = r * DIR_COUNT + d;
    for (let k = map.outStart[slot]!; k < map.outStart[slot + 1]!; k++) {
      const q = map.outTo[k]!;
      if (map.z[q] === map.z[r] && map.x[q] === map.x[r]! + dx! && map.y[q] === map.y[r]! + dy! && /flet|boughs/.test(aloftAt(o, q) ?? '')) return q;
    }
    return -1;
  });
}
function footOf(o: World, r: number): number {
  const [x, y] = [o.map.x[r]!, o.map.y[r]!];
  let high = -Infinity;
  for (const j of [0.05, 0.5, 0.95]) for (const i of [0.05, 0.5, 0.95]) high = Math.max(high, heightAt(o, x + i, y + j));
  return high + 0.14;
}
/** How high one stands there. */
export function floorAt(o: World, r: number): number | null {
  const what = aloftAt(o, r);
  return what && footAt(o, r, what) + TOP[what];
}
/** Of N S E W: a way goes out there. */
export const waysAt = (o: World, r: number): boolean[] => [0, 1, 2, 3].map((d) => (o.map.exitFlags[r * DIR_COUNT + d]! & EXIT_FLAG.EXIT) !== 0);
/** Mallorns are golden. */
export const golden = (o: World, r: number): boolean => landOf(o.atlas, r).id === 'lorien' && !/\belm\b/i.test(o.map.descs[r]!);

/** The tree: its trunk by a corner (the middle is the token's), its crown round and below. `boughs`: they are the floor too. */
export function treeModel(boughs: boolean, fine: boolean): Model {
  const k = new Kit();
  const n = fine ? 8 : 5;
  const [tx, ty] = [-0.31, 0.31];
  // Its leaves: high by the trunk, low on the other sides.
  const crown: readonly (readonly [number, number, number, number])[] = [
    [-0.6, 0.46, 0.44, 0.19], [-0.27, 0.68, 0.46, 0.18], [-0.52, 0.7, 0.3, 0.17], [-0.68, 0.18, 0.12, 0.16], [0.08, 0.66, 0.1, 0.17],
    [0.4, 0.62, -0.05, 0.17], [0.66, 0.34, -0.08, 0.16], [0.68, 0, -0.14, 0.15], [0.6, -0.42, -0.1, 0.17], [0.26, -0.66, -0.14, 0.17], [-0.12, -0.67, -0.16, 0.15], [-0.48, -0.58, -0.1, 0.17], [-0.68, -0.2, -0.12, 0.16],
  ];
  // (Made higher up and lowered: a lump leaves out what is under the ground.)
  crown.forEach(([x, y, z, q], i) => {
    k.lump([x, y, z + 1], [q, q, q * 0.78], fine ? 2 : 1, 0.2, i + 3, M.LEAF, 0.2);
    // (In tufts, as the trees about it.)
    if (fine) for (let j = 0; j < 6; j++) {
      const a = j * 1.05 + i * 1.7, up = j % 2 ? 0.35 : -0.2;
      k.lump([x + 0.78 * q * Math.cos(a), y + 0.78 * q * Math.sin(a), z + 1 + up * q], [q * 0.5, q * 0.5, q * 0.4], 1, 0.26, i * 7 + j + 31, M.LEAF, 0.2);
    }
  });
  k.warp(([x, y, z]) => [x, y, z - 1]);
  k.lathe(tx, ty, [[0.11, -0.7], [0.085, -0.2], [0.075, 0.12], [0.06, 0.3], [0, 0.31]], n, M.BARK, 0.5);
  const limb = (a: V, b: V, w: number): void => void k.beam(a, b, w, M.BARK, fine ? 6 : 4);
  limb([tx, ty, 0.24], [-0.56, 0.42, 0.42], 0.055);
  limb([tx, ty, 0.24], [-0.24, 0.62, 0.45], 0.05);
  if (boughs) {
    // One great bough across, others out from it, and withes between them to stand on.
    limb([tx, ty, -0.02], [0.02, 0.0, 0.0], 0.09);
    limb([0.02, 0.0, 0.0], [0.5, -0.34, 0.02], 0.075);
    limb([tx, ty, -0.02], [0.52, 0.3, 0.02], 0.065);
    limb([tx, ty, -0.02], [-0.3, -0.5, 0.01], 0.065);
    limb([-0.02, 0.03, 0.0], [0.16, -0.52, 0.02], 0.05);
    for (let i = 0; i < (fine ? 9 : 5); i++) { const t = i / (fine ? 8 : 4); limb([-0.34 + 0.1 * t, 0.22 - 0.6 * t, 0.03], [0.42 - 0.04 * t, 0.2 - 0.5 * t, 0.032], 0.026); }
  } else {
    // The limbs that bear the floor.
    for (const [x, y] of [[0.36, 0.3], [0.32, -0.34], [-0.33, -0.36]] as const) limb([tx, ty, -0.34], [x, y, -0.05], 0.05);
  }
  return k.done(!fine, 0.7);
}
