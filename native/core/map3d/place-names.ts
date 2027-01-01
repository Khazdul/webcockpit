// What the map's own marks of places are: a town's or a village's name, a
// feature of the land, or a note that somebody has written. Told by how a mark
// is written and by how the rooms' own words use it, so that it holds for any
// map: what they never write but with a capital is a name.

import { type MapData, TERRAIN } from '../../../src/map/model';
import type { Slow } from './slow';
import { placeWord } from './told';

/** `town`: read from afar; `spot`: a pool, an altar, a way in a cave; `note`: small, and only near. */
export type PlaceKind = 'town' | 'spot' | 'note';

const SMALL = new Set(['of', 'the', 'in', 'on', 'by', 'at', 'and', 'under', 'upon', 'de']);
const words = (s: string): string[] => s.match(/[\p{L}'’]+/gu) ?? [];
/** A mark in two: what it says, and what stands in brackets after it. */
export function parted(text: string): [string, string] {
  const at = /^(.*?)\s*(\([^)]*\)|\[[^\]]*\])$/.exec(text.trim());
  return at?.[1] ? [at[1], at[2]!] : [text.trim(), ''];
}

/** What is seen by the way it is written; null: a name, or a thing called by what it is. */
function written(name: string): PlaceKind | null {
  const all = words(name);
  if (!all.length || /[\d:;?!=/<>[\]()]/.test(name)) return 'note';
  const loud = all.filter((w) => w.length > 1 && w === w.toUpperCase());
  // All in capitals: how the makers of a map write what they have found in a cave. One such word, or some among others, is short for something.
  if (loud.length === all.length) return all.length > 1 ? 'spot' : 'note';
  if (loud.length) return 'note';
  // ("to ...", "spider area", "West Moria gates": told, not called.)
  if (all.some((w, i) => !/^\p{Lu}/u.test(w) && (i === 0 || i === all.length - 1 || !SMALL.has(w)))) return 'note';
  return null;
}

/** How often the rooms' texts have each of these, lower-case: with small letters, and with capitals where no sentence begins. */
export type Used = ReadonlyMap<string, readonly [small: number, capital: number]>;
export function* usedOf(map: MapData, marks: readonly string[]): Slow<Used> {
  const out = new Map<string, [number, number]>();
  const one = marks.map((m) => parted(m)[0]).filter((m) => written(m) === null);
  for (const m of one) for (const w of [m, ...words(m)]) if (!SMALL.has(w)) out.set(w.toLowerCase(), [0, 0]);
  if (!out.size) return out;
  // (Each word is looked for by itself too when it stands in a longer name: hence the second look, inside what was found.)
  const any = (list: string[]): RegExp => new RegExp(`(?<![\\p{L}'’-])(?:${list.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}-])`, 'giu');
  const all = any([...out.keys()]);
  const single = any([...out.keys()].filter((w) => !w.includes(' ')));
  // (Of what the map has only the hash of, the full one was counted.)
  if (map.textHash) for (const [w, n] of out) for (const k of [0, 1] as const) n[k] += placeWord(w)?.[k] ?? 0;
  const read = new Set<string>();
  const count = (found: string): void => {
    const n = out.get(found.toLowerCase());
    if (!n) return;
    const list = words(found).filter((w) => !SMALL.has(w.toLowerCase()));
    const large = list.filter((w) => /^\p{Lu}/u.test(w)).length;
    // ("Maggot's farm" says nothing of the whole.)
    if (large === 0 || large === list.length) n[large ? 1 : 0]++;
  };
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 256 === 0) yield;
    const text = map.descs[r]!;
    if (!text || read.has(text)) continue;
    read.add(text);
    for (const m of text.matchAll(all)) {
      if (!/[\p{L},]\s+$/u.test(text.slice(Math.max(0, m.index - 3), m.index))) continue;
      count(m[0]);
      if (m[0].includes(' ')) for (const w of m[0].match(single) ?? []) count(w);
    }
  }
  return out;
}

/** `near`: what stands about it (`homesAt`). */
export function placeKind(text: string, used: Used, near = { homes: 0, streets: 0 }): PlaceKind {
  const [name] = parted(text);
  const plain = written(name);
  if (plain) return plain;
  const [small, capital] = used.get(name.toLowerCase()) ?? [0, 0];
  if (small || capital) return capital > small ? 'town' : 'spot';
  // Nobody speaks of it: a name if it stands among houses and streets, or if one of its words is one.
  if (near.homes > 0.6 && near.streets > 0.15) return 'town';
  return words(name).some((w) => { const [s, c] = used.get(w.toLowerCase()) ?? [0, 0]; return !SMALL.has(w) && s <= c; }) ? 'town' : 'spot';
}

/** Of the rooms so near a place (rooms each way): what part is within doors or in a town's streets, and what part is streets. */
export function* homesAt(map: MapData, places: readonly { x: number; y: number; floor: number }[], far = 6): Slow<{ homes: number; streets: number }[]> {
  const n = places.map(() => [0, 0, 0]);
  for (let r = 0; r < map.roomCount; r++) {
    if (r % 1024 === 0) yield;
    const [x, y, z, t] = [map.x[r]! + 0.5, map.y[r]! + 0.5, map.z[r]!, TERRAIN[map.terrain[r]!]];
    for (let i = 0; i < places.length; i++) {
      const p = places[i]!;
      if (z !== p.floor || Math.abs(x - p.x) >= far || Math.abs(y - p.y) >= far) continue;
      n[i]![0]!++;
      if (t === 'city' || t === 'indoors') n[i]![1]!++;
      if (t === 'city') n[i]![2]!++;
    }
  }
  return n.map(([all, homes, streets]) => ({ homes: homes! / Math.max(1, all!), streets: streets! / Math.max(1, all!) }));
}
