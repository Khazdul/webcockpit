// What one stands on up in a tree, over the land (../layer.ts): an elves' flet
// round its trunk, the boughs of an oak or a larch; and the Swan on the
// Celebrant, which the map has there too. It is level, over the highest of the
// ground below it. What is no tree stands on
// a body of its own that comes up out of the land: a hill, a crag, a hut's
// footing (crags.ts). Pure.

import { DIR_COUNT, EXIT_FLAG } from '../../../../../src/map/model';
import { landOf } from '../../atlas';
import { placeOf } from '../../areas';
import { T, type World, heightAt, isWet } from '../../world';
import { type Body } from './crags';
import { Kit, M, type Model, type V } from './kit';
import { tells } from '../../told';

export type Aloft = 'flet' | 'boughs' | 'swan' | 'rope' | Body;
const FLET = /\b(flet|talan|platform in the trees?)\b/i;
const TREE = /\b(tree|oak|larch|yew|elm|bough|branches|tree-?top)\b/i;
const CRAG = /\b(steep|rugged|rocky|boulders|precipitous|cliff|jumping|carrock)\b/i;
const branches = tells('lookout', (d, name) => /\blookout\b/i.test(name) && /\bbranches\b/i.test(d));
const elm = tells('elm', (d) => /\belm\b/i.test(d));
/** What there is in a room over the land, or null: a hill's top, a cabin. */
export function aloftAt(o: World, r: number): Aloft | null {
  const { map } = o;
  if (map.z[r]! <= 0) return null;
  const name = map.names[r]!;
  if (/\bswan\b/i.test(name)) return 'swan';
  if (FLET.test(name)) return 'flet';
  return TREE.test(name) || branches(map, r) ? 'boughs' : bodyAt(o, r);
}
/** The room of the land below it, or -1. */
const under = (o: World, r: number): number => o.room[(o.map.y[r]! - o.y0) * o.w + o.map.x[r]! - o.x0] ?? -1;
/** What it stands on over open land; none over a house, or where nothing would do. */
function bodyAt(o: World, r: number): Body | 'rope' | null {
  const { map } = o;
  const [name, t] = [map.names[r]!, map.terrain[r]!];
  // (Bree, Moria and Rivendell have a look of their own.)
  if (placeOf(map) || (under(o, r) >= 0 && map.terrain[under(o, r)] === T.INDOORS)) return null;
  if (/\brope-?bridge\b/i.test(name)) return 'rope';
  if (t === T.TUNNEL || t === T.CAVERN) return /\b(cave|cavern|overhang|grotto)\b/i.test(name) ? 'hollow' : null;
  if (t === T.INDOORS) {
    if (/\b(above|atop)\b/i.test(name)) return 'hill';
    return /\btower\b/i.test(name) ? 'tower' : /\b(outlook|lookout|platform)\b/i.test(name) ? 'post' : /\b(decaying|ruined|crumbling)\b/i.test(name) ? 'ruined' : /\b(cabin|hut|shelter)\b/i.test(name) ? 'hut' : null;
  }
  if (isWet(t)) return /\bwaterfall\b/i.test(name) ? 'spout' : null;
  if (CRAG.test(name)) return 'crag';
  if (t === T.MOUNTAINS) return /\bhill\b/i.test(name) ? 'hill' : 'crag';
  return t === T.FIELD || t === T.HILLS || t === T.FOREST ? 'hill' : null;
}
/** One stands on stone there. */
export const stonyAt = (o: World, r: number): boolean => o.map.terrain[r] === T.MOUNTAINS || /\b(rocky|rock|boulders)\b/i.test(o.map.names[r]!);
/** So high over the land's middle its floor is. */
const HIGH: Readonly<Record<Body, number>> = { hill: 0.36, crag: 0.42, hollow: 0.24, spout: 0.34, hut: 0.1, ruined: 0.1, post: 0.5, tower: 0.62 };
/** How far it is there, by how far the land has stepped back. */
export const risenTo = (much: number): number => much * much * (3 - 2 * much);
/** Its floor's top is so much over where it stands. */
const TOP: Readonly<Record<Aloft, number>> = { flet: 0.04, boughs: 0.045, swan: 0.075, rope: 0, hill: 0, crag: 0, hollow: 0, spout: 0, hut: 0, ruined: 0, post: 0, tower: 0 };
/** How high it stands. */
export function footAt(o: World, r: number, what: Aloft): number {
  const [x, y] = [o.map.x[r]!, o.map.y[r]!];
  if (what === 'swan') return heightAt(o, x + 0.5, y + 0.5);
  if (what === 'rope') return heightAt(o, x + 0.5, y + 0.5) + 0.16;
  if (what !== 'flet' && what !== 'boughs') {
    // (Several rooms on one body: one floor.)
    const all = [r];
    for (let i = 0; i < all.length; i++) for (const [d, q] of bodyBeside(o, all[i]!).entries()) if (d < 4 && q >= 0 && !all.includes(q)) all.push(q);
    return Math.max(...all.map((q) => { const [i, j] = [o.map.x[q]!, o.map.y[q]!]; return Math.max(heightAt(o, i + 0.5, j + 0.5) + HIGH[what], footOf(o, q) - 0.08); }));
  }
  // (Flets with a way between them are one floor.)
  const all = [r];
  for (let i = 0; i < all.length; i++) for (const [d, q] of besideAt(o, all[i]!).entries()) if (d < 4 && q >= 0 && !all.includes(q)) all.push(q);
  return Math.max(...all.map((q) => footOf(o, q)));
}
/** N S E W: the room there that is up in the trees too, or -1. */
export const besideAt = (o: World, r: number): number[] => nextTo(o, r, (q) => /flet|boughs/.test(aloftAt(o, q) ?? ''));
/** The same of what stands on one body with it. */
export function bodyBeside(o: World, r: number): number[] {
  const what = aloftAt(o, r);
  return what === 'hill' || what === 'crag' ? nextTo(o, r, (q) => aloftAt(o, q) === what) : [-1, -1, -1, -1];
}
function nextTo(o: World, r: number, is: (q: number) => boolean): number[] {
  const { map } = o;
  return [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy], d) => {
    const slot = r * DIR_COUNT + d;
    for (let k = map.outStart[slot]!; k < map.outStart[slot + 1]!; k++) {
      const q = map.outTo[k]!;
      if (map.z[q] === map.z[r] && map.x[q] === map.x[r]! + dx! && map.y[q] === map.y[r]! + dy! && is(q)) return q;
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
export const golden = (o: World, r: number): boolean => landOf(o.atlas, r).id === 'lorien' && !elm(o.map, r);

/** The tree: its trunk by a corner (the middle is the token's), its crown round and below. `boughs`: they are the floor too. */
export function treeModel(boughs: boolean, fine: boolean): Model {
  const k = new Kit();
  const n = fine ? 8 : 5;
  const [tx, ty] = [-0.31, 0.31];
  // Its leaves: high by the trunk, low on the other sides.
  const crown: readonly (readonly [number, number, number, number])[] = [
    [-0.6, 0.46, 0.44, 0.22], [-0.25, 0.7, 0.46, 0.18], [-0.5, 0.74, 0.28, 0.19], [-0.72, 0.24, 0.1, 0.15], [0.24, 0.68, 0.0, 0.14],
    [0.5, 0.6, -0.04, 0.2], [0.68, 0.36, -0.16, 0.14], [0.62, -0.46, -0.14, 0.18], [0.4, -0.64, -0.26, 0.13],
    [-0.56, -0.56, -0.1, 0.19], [-0.72, -0.3, -0.24, 0.13], [-0.34, -0.7, -0.3, 0.12],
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
