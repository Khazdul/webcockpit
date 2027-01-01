// What the rooms' descriptions say, asked in one place. The bundled map has of
// each description only its hash; what the looks want to know of it (a fire
// burns there, something grows there) is read once from the full map by
// scripts/map-public.ts and kept as numbers in told-data.ts. A map that has its
// descriptions is read as it is. Pure.

import { type MapData, hashOnly } from '../../../src/map/model';
import { PLACE_WORDS, TOLD, TOLD_ROOMS } from './told-data';

export type Told = Pick<MapData, 'names' | 'descs' | 'textHash'>;
/** What is read of a description: 0 for nothing (most rooms), else a number below 2^31. Only the two texts may decide it. */
export type Read = (desc: string, name: string) => number | boolean;
/** Everything that is asked, by its key in told-data.ts. */
export const ASKED = new Map<string, Read>();

/** A question to the rooms' descriptions. A new one, or one that is changed: run scripts/map-public.ts again. */
export function tells(key: string, read: Read): (map: Told, r: number) => number {
  ASKED.set(key, read);
  let kept: ReadonlyMap<number, number> | undefined;
  return (map, r) => (hashOnly(map, r) ? ((kept ??= column(key)).get(map.textHash![r]!) ?? 0) : Number(read(map.descs[r] ?? '', map.names[r] ?? '')));
}

/** One line of words: the map breaks its lines anywhere. */
export const flat = (s: string): string => s.replace(/\s+/g, ' ');

let hashes: number[] | undefined;
/** `more` or `more.value`, in base 36: so many rooms on from the one before; the value, when it is not 1. */
function column(key: string): Map<number, number> {
  hashes ??= sums(TOLD_ROOMS);
  const out = new Map<number, number>();
  let at = -1;
  for (const one of (TOLD[key] ?? '').split(' ')) {
    if (!one) continue;
    const [more, value] = one.split('.');
    at += parseInt(more!, 36);
    out.set(hashes[at]!, value ? parseInt(value, 36) : 1);
  }
  return out;
}
function sums(s: string): number[] {
  let sum = 0;
  return s.split(' ').filter(Boolean).map((v) => (sum += parseInt(v, 36)));
}
/** For told-data.ts: the rooms' hashes, and of each question what it says of them. */
export function packTold(says: ReadonlyMap<string, ReadonlyMap<number, number>>): { rooms: string; told: Record<string, string> } {
  const all = [...new Set([...says.values()].flatMap((m) => [...m.keys()]))].sort((a, b) => a - b);
  const no = new Map(all.map((h, i) => [h, i]));
  const told: Record<string, string> = {};
  for (const [key, m] of [...says].sort(([a], [b]) => (a < b ? -1 : 1))) {
    let was = -1;
    told[key] = [...m].map(([h, v]) => [no.get(h)!, v] as const).sort((a, b) => a[0] - b[0]).map(([i, v]) => {
      const more = (i - was).toString(36);
      was = i;
      return v === 1 ? more : `${more}.${v.toString(36)}`;
    }).join(' ');
  }
  return { rooms: all.map((h, i) => (h - (i ? all[i - 1]! : 0)).toString(36)).join(' '), told };
}

/** How often the full map's texts have a word of its marks (place-names.ts): with small letters, and with capitals. */
export const placeWord = (word: string): readonly [number, number] | undefined => PLACE_WORDS[word];
