// Which land each room lies in, for any map file. Found out from what the map
// says, never from where a room is drawn, for that differs from map to map:
//
//   1. the area MUME has given the room;
//   2. the room itself: a name that is said only there ("Bag End");
//   3. anchors: rooms that everybody's map has, known by MUME's number for
//      them or by their name and text (atlas-anchors.ts);
//   4. the map's own marks ("Hobbiton" written beside it), and places that a
//      description speaks of, when others near speak of the same;
//   5. from all these outwards, along the ways and to the neighbours, until the
//      lands meet. A river, a mountain or the edge of a wood is dear to cross,
//      so that is where they do.
//
// A border is soft: a room knows the land next to its own and how much of it
// there is in it. What is not reached has no land: it gets a plain one, by its
// terrain, and `how` says so. Pure, and in pieces.

import { ANCHORS } from './atlas-anchors';
import { FOLK, LANDS, type Folk, type Land } from './atlas-lands';
import type { Slow } from './slow';
import { DIR_COUNT, INFOMARK_SCALE, INFOMARK_TYPE, type MapData } from '../../../src/map/model';
import { tells } from './told';

export { FOLK, LANDS, PLAINS, type Folk, type Land } from './atlas-lands';

/** By what a room's land is known. */
export const HOW = { NONE: 0, AREA: 1, SELF: 2, ANCHOR: 3, MARK: 4, HEARD: 5, NEAR: 6 } as const;

export interface Atlas {
  // ---- per room
  /** Its land: an index into LANDS (under PLAINS: none is known). */
  land: Uint8Array;
  /** The land it is nearest to beside its own, and how much of that is in it: 0 none, 0.5 as much as of its own. */
  next: Uint8Array;
  blend: Float32Array;
  /** HOW, and how sure it is (0..1). */
  how: Uint8Array;
  sure: Float32Array;
  /** Who has built what stands there: an index into FOLK. The land's people, but where the room or its house says otherwise. */
  folk: Uint8Array;
  // ---- per cell of the grid (World.room)
  /** The nearest room of layer 0: the ground between the rooms is of that room's land. */
  near: Int32Array;
}

export const landOf = (a: Atlas, r: number): Land => LANDS[a.land[r]!]!;
export const folkOf = (a: Atlas, r: number): Folk => FOLK[a.folk[r]!]!;
/** The land of a cell of the grid. */
export const landAt = (a: Atlas, cell: number): Land => LANDS[a.land[a.near[cell]!] ?? 0]!;

const BY_ID = new Map(LANDS.map((l, i) => [l.id, i]));
export const landNamed = (id: string): number => BY_ID.get(id)!;

/** Costs, in half steps. */
const STEP = 2;
/** Into or out of water, a mountain, a wood; to what is drawn beside without a way there; into a house or a cave (it goes with where its door is). */
const [RIVER, HEIGHT, EDGE, NO_WAY, DOOR] = [5, 3, 3, 10, 0];
/** What each kind of evidence starts at. */
const START = [0, 0, 1, 0, 6, 8, 0] as const;
/** Areas of MUME's that reach over lands it has no name for (or another: the warrens): there the lands' own rooms go first, and the area takes the rest. */
const WIDE = new Set(['the old forest', 'the lhun valley', 'the trollshaws', 'the northern anduin vale', 'eregion']);
const WIDE_START = 12;
/** So far from any evidence a room has no land. */
const FAR = 120;
/** Over so great a difference the lands blend. */
const SOFT = 14;

interface Phrase {
  text: string;
  land: number;
  /** Only a room's own name counts. */
  own: boolean;
}
/** The phrases by their first word, and whether any begins with these two letters (most words end there). */
const WORDS = new Map<string, Phrase[]>();
const BEGINS = new Uint8Array(128 * 128);
LANDS.forEach((l, land) => {
  const heard = new Set(l.heard ?? []);
  for (const text of new Set([...(l.places ?? []), ...heard])) {
    const first = /^[A-Za-z'-]+/.exec(text)![0];
    BEGINS[text.charCodeAt(0) * 128 + text.charCodeAt(1)] = 1;
    (WORDS.get(first) ?? WORDS.set(first, []).get(first)!).push({ text, land, own: !heard.has(text) });
  }
});
for (const l of WORDS.values()) l.sort((a, b) => b.text.length - a.text.length);

const letter = (c: number): boolean => (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || c === 39 || c === 45;
/** Whether `phrase` stands at `i`, whole (a line's end counts as a space). */
function standsAt(s: string, i: number, phrase: string): boolean {
  for (let k = 0; k < phrase.length; k++) {
    const c = s.charCodeAt(i + k);
    if (c !== phrase.charCodeAt(k) && !(c === 10 && phrase.charCodeAt(k) === 32)) return false;
  }
  const after = s.charCodeAt(i + phrase.length);
  return !((after >= 97 && after <= 122) || (after >= 65 && after <= 90));
}
/** The land that a text speaks of: the first of the names in it, or -1. `name`: it is a room's name or a mark. */
export function saidIn(s: string, name: boolean): number {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (!letter(c)) continue;
    let e = i + 1;
    while (e < s.length && letter(s.charCodeAt(e))) e++;
    if (c >= 65 && c <= 90 && BEGINS[c * 128 + (s.charCodeAt(i + 1) & 127)]) {
      const word = s.slice(i, e);
      for (const p of WORDS.get(word) ?? WORDS.get(word.replace(/'s?$/, '')) ?? []) {
        if (!name && p.own) continue;
        // (Where a way leads to is not where one is.)
        if (standsAt(s, i, p.text) && !(name && /\b(to|towards?|from) (the )?$/i.test(s.slice(0, i)))) return p.land;
      }
    }
    i = e;
  }
  return -1;
}

/** The land that a description speaks of, and 1; 0: none. */
const heard = tells('land', (d) => saidIn(d, false) + 1);

/** Said of a house or a hole in a name: whose it is. */
const WHOSE: readonly (readonly [RegExp, Folk])[] = [
  [/\b(hobbit|smials?|halfling)\b/i, 'hobbits'],
  [/\b(orc(s|ish)?|orkish|goblins?|snagas?|uruks?|wargs?)\b/i, 'orcs'],
  [/\btrolls?\b/i, 'trolls'],
  [/\b(flets?|talan|galadhrim)\b/i, 'galadhrim'],
  [/\b(el(f|ves|ven|vish))\b/i, 'elves'],
  [/\b(dwar(f|ves|ven|vish)|khazad)\b/i, 'dwarves'],
  [/\b(dunlend(er|ing)s?|dobac)\b/i, 'dunlendings'],
  [/\bhillmen\b/i, 'northmen'],
];
const folkNo = (f: Folk): number => FOLK.indexOf(f);

const [INDOORS, FOREST, HILLS, MOUNTAINS, SHALLOW, UNDERWATER, TUNNEL, CAVERN] = [1, 4, 5, 6, 7, 10, 13, 14];
const plainOf = (t: number): number => (t === FOREST ? 1 : t === HILLS ? 2 : t === MOUNTAINS || t === TUNNEL || t === CAVERN ? 3 : 0);

/**
 * `room`: the grid of layer 0, `w` cells wide, its first at (x0, y0); `roofed`: a house, a hall or a cave.
 */
export function* atlasOf(map: MapData, room: Int32Array, x0: number, y0: number, w: number, roofed: (r: number) => boolean): Slow<Atlas> {
  const n = map.roomCount;
  const land = new Uint8Array(n);
  const next = new Uint8Array(n);
  const blend = new Float32Array(n);
  const how = new Uint8Array(n);
  const sure = new Float32Array(n);
  /** What the evidence says, before it is weighed. */
  const said = new Int16Array(n).fill(-1);

  // 1. The areas (a few names for thousands of rooms). But MUME counts some lands to another's area (Buckland to
  // the Old Forest, the warrens to the Trollshaws): an anchor there, or a name of a land that no area names, is surer.
  const areas = new Map<string, number>();
  LANDS.forEach((l, i) => l.areas?.forEach((a) => areas.set(a.toLowerCase(), i)));
  const anchored = yield* anchorsIn(map);
  for (let r = 0; r < n; r++) {
    if (r % 256 === 255) yield;
    const a = map.areas[r];
    const l = a ? areas.get(a.toLowerCase()) : undefined;
    if (l === undefined || (anchored.get(r) ?? l) !== l) continue;
    const own = saidIn(map.names[r]!, true);
    if (own < 0 || LANDS[own]!.areas) (said[r] = l), (how[r] = HOW.AREA);
  }
  yield;
  // 3. Anchors (before the names: they are the surer of the two).
  for (const [r, l] of anchored) if (!how[r]) (said[r] = l), (how[r] = HOW.ANCHOR);
  // 2. and 4. What the rooms say.
  for (let r = 0; r < n; r++) {
    if (r % 256 === 255) yield;
    if (how[r]) continue;
    let l = saidIn(map.names[r]!, true);
    if (l >= 0) (said[r] = l), (how[r] = HOW.SELF);
    else if ((l = heard(map, r) - 1) >= 0) (said[r] = l), (how[r] = HOW.HEARD);
  }
  yield;
  marks(map, room, x0, y0, w, (r, l) => how[r] === HOW.NONE || how[r] === HOW.HEARD ? ((said[r] = l), (how[r] = HOW.MARK)) : 0);
  yield;
  yield* weigh(map, said, how);
  yield;

  // 5. Outwards. Every room takes the two lands that come to it first.
  const a1 = new Int32Array(n).fill(-1);
  const d1 = new Int32Array(n);
  const a2 = new Int32Array(n).fill(-1);
  const d2 = new Int32Array(n);
  const queue: number[][] = [];
  const push = (d: number, r: number, l: number): void => void (d < FAR && (queue[d] ??= []).push(r * 64 + l));
  for (let r = 0; r < n; r++) if (how[r]) push(how[r] === HOW.AREA && WIDE.has(map.areas[r]!.toLowerCase()) ? WIDE_START : START[how[r]!]!, r, said[r]!);
  const ground = (r: number): number => {
    const t = map.terrain[r]!;
    return t >= SHALLOW && t <= UNDERWATER ? (t === SHALLOW ? 0 : 1) : t === MOUNTAINS ? 2 : t === FOREST ? 3 : 0;
  };
  const dear = (a: number, b: number): number => (a === b ? 0 : a === 1 || b === 1 ? RIVER : a === 2 || b === 2 ? HEIGHT : EDGE);
  let done = 0;
  for (let d = 0; d < queue.length; d++) {
    for (const q of queue[d] ?? []) {
      const r = Math.floor(q / 64);
      const l = q % 64;
      if (a1[r] === l || a2[r] === l || a2[r] !== -1) continue;
      if (a1[r] === -1) (a1[r] = l), (d1[r] = d);
      else (a2[r] = l), (d2[r] = d);
      if (++done % 1024 === 0) yield;
      const mine = ground(r);
      const under = roofed(r);
      for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (a1[to] === l || a2[to] !== -1) continue;
        push(d + STEP + (under || roofed(to) ? DOOR : dear(mine, ground(to))), to, l);
      }
      if (under || map.z[r] !== 0) continue;
      const c = (map.y[r]! - y0) * w + map.x[r]! - x0;
      for (const to of [room[c + 1] ?? -1, room[c - 1] ?? -1, room[c + w] ?? -1, room[c - w] ?? -1]) {
        if (to >= 0 && a1[to] !== l && a2[to] === -1 && !roofed(to)) push(d + NO_WAY, to, l);
      }
    }
    queue[d] = [];
  }
  for (let r = 0; r < n; r++) {
    const l = a1[r]!;
    if (l < 0) {
      land[r] = next[r] = plainOf(map.terrain[r]!);
      how[r] = HOW.NONE;
      continue;
    }
    // (One whose own words lost to what lies round it: it is near, no more.)
    if (!how[r] || said[r] !== l) how[r] = HOW.NEAR;
    land[r] = l;
    next[r] = a2[r]! < 0 ? l : a2[r]!;
    const t = a2[r]! < 0 ? 1 : Math.min(1, (d2[r]! - d1[r]!) / SOFT);
    blend[r] = 0.5 * (1 - t) * (1 - t);
    sure[r] = (1 - d1[r]! / FAR) * (1 - blend[r]!);
  }
  yield;
  const folk = yield* folks(map, land, roofed);
  return { land, next, blend, how, sure, folk, near: yield* nearest(room, w) };
}

/** The anchors that this map has. */
function* anchorsIn(map: MapData): Slow<Map<number, number>> {
  const out = new Map<number, number>();
  for (const [id, list] of Object.entries(ANCHORS)) {
    const l = landNamed(id);
    if (l % 8 === 0) yield;
    for (const one of list.split(' ')) {
      const [server, hash] = one.split(':');
      const r = server ? map.byServerId.get(parseInt(server, 36)) : undefined;
      if (r !== undefined) out.set(r, l);
      else {
        // (Several with the same name and text: any of them may be the one.)
        const same = map.byNameDesc.get(parseInt(hash!, 36));
        if (same?.length === 1) out.set(same[0]!, l);
      }
    }
  }
  return out;
}

/** What is written on the map, given to the rooms it stands at. */
function marks(map: MapData, room: Int32Array, x0: number, y0: number, w: number, give: (r: number, land: number) => void): void {
  const m = map.infomarks;
  for (let i = 0; i < m.count; i++) {
    if (m.type[i] !== INFOMARK_TYPE.TEXT || m.z1[i] !== 0 || !m.text[i] || /^to /i.test(m.text[i]!)) continue;
    const l = saidIn(m.text[i]!, true);
    if (l < 0) continue;
    const [x, y] = [Math.floor(m.x1[i]! / INFOMARK_SCALE) - x0, Math.floor(m.y1[i]! / INFOMARK_SCALE) - y0];
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 2; k++) {
      const r = x + k >= 0 && x + k < w ? (room[(y + j) * w + x + k] ?? -1) : -1;
      if (r >= 0) give(r, l);
    }
  }
}

/** Drops what a room alone says when those around it say something else, and what is only heard when nobody near says it too. */
function* weigh(map: MapData, said: Int16Array, how: Uint8Array): Slow {
  const drop: number[] = [];
  for (let s = 0; s < map.roomCount; s++) {
    if (s % 1024 === 1023) yield;
    if (how[s]! < HOW.SELF || how[s] === HOW.ANCHOR) continue;
    const met = [s];
    let [same, other] = [0, 0];
    for (let q = 0, end = 1, step = 0; step < 3; step++) {
      for (; q < end; q++) {
        const r = met[q]!;
        for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
          const to = map.outTo[k]!;
          if (met.includes(to)) continue;
          met.push(to);
          if (!how[to] || (how[to] === HOW.AREA && !LANDS[said[s]!]!.areas)) continue;
          const much = how[to] === HOW.HEARD ? 0.5 : 1;
          if (said[to] === said[s]) same += much;
          else other += much;
        }
      }
      end = met.length;
    }
    if (how[s] === HOW.HEARD ? same < 0.5 || same < other : other > 2 && same * 4 < other) drop.push(s);
  }
  for (const r of drop) how[r] = HOW.NONE;
}

/** Whose each room is: rooms under one roof belong together, and are the land's people's unless they say otherwise. */
function* folks(map: MapData, land: Uint8Array, roofed: (r: number) => boolean): Slow<Uint8Array> {
  const n = map.roomCount;
  const out = new Uint8Array(n);
  const own = new Int8Array(n).fill(-1);
  for (let r = 0; r < n; r++) {
    if (r % 2048 === 2047) yield;
    out[r] = folkNo(LANDS[land[r]!]!.folk);
    const s = roofed(r) || map.terrain[r] === INDOORS ? WHOSE.find(([re]) => re.test(map.names[r]!)) : undefined;
    if (s) own[r] = out[r] = folkNo(s[1]);
  }
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (s % 4096 === 4095) yield;
    if (seen[s] || !roofed(s)) continue;
    const all = [s];
    seen[s] = 1;
    const votes = new Float32Array(FOLK.length);
    for (let q = 0; q < all.length; q++) {
      const r = all[q]!;
      if (own[r]! >= 0) votes[own[r]!]!++;
      for (let k = map.outStart[r * DIR_COUNT]!; k < map.outStart[r * DIR_COUNT + 6]!; k++) {
        const to = map.outTo[k]!;
        if (!seen[to] && roofed(to)) (seen[to] = 1), all.push(to);
      }
    }
    const best = votes.indexOf(Math.max(...votes));
    if (votes[best]! * 6 >= all.length && votes[best]) for (const r of all) if (own[r]! < 0) out[r] = best;
  }
  return out;
}

/** The nearest room of each cell (3-4 chamfer), or -1 on an empty map. */
export function* nearest(room: Int32Array, w: number): Slow<Int32Array> {
  const near = room.slice();
  const far = new Uint16Array(room.length);
  for (let c = 0; c < near.length; c++) if (near[c]! < 0) far[c] = 65000;
  for (const way of [1, -1]) {
    yield;
    for (let c = way > 0 ? 0 : near.length - 1; c >= 0 && c < near.length; c += way) {
      if (far[c] === 0) continue;
      const take = (from: number, much: number): void => {
        if (from >= 0 && from < near.length && far[from]! + much < far[c]!) (far[c] = far[from]! + much), (near[c] = near[from]!);
      };
      take(c - way, 3);
      take(c - way * w, 3);
      take(c - way * (w - 1), 4);
      take(c - way * (w + 1), 4);
      if (c % 32768 === 0) yield;
    }
  }
  return near;
}
