// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Uses the search and the shortest paths derived from MMapper 26.06.0
// (https://github.com/MUME/MMapper), Copyright (C) 2019-2026 The MMapper
// Authors; see ../../src/map/search.ts and THIRD_PARTY_NOTICES.md
// "MMapper-derived code".
//
// The Map pane's own search: names, contents, notes, area, flags, door
// names and the player's own notes at once, every word of the query in any
// of them. And the way to a room, step by step. Pure; in the map's thread.

import { DIR_COUNT, DIR_NAMES, DOOR_FLAG, EXIT_FLAG, LOAD_FLAGS, MOB_FLAGS, TERRAIN, type MapData, foldAscii } from '../../src/map/model';
import { type PathTree, compressDirs, pathTo, pathTree } from '../../src/map/search';
import type { OwnNote } from './own-notes';

// ------------------------------------------------------------- quick choices

const mob = (...f: (typeof MOB_FLAGS)[number][]): number => f.reduce((m, n) => m | (1 << MOB_FLAGS.indexOf(n)), 0);
const load = (...f: (typeof LOAD_FLAGS)[number][]): number => f.reduce((m, n) => m | (1 << LOAD_FLAGS.indexOf(n)), 0);

/** What is looked for every day, in the order the player sees it. */
export const PICKS = {
  inn: { label: 'Inn', mob: mob('rent'), load: 0 },
  shop: { label: 'Shop', mob: mob('shop', 'pet_shop'), load: 0 },
  food: { label: 'Food', mob: mob('food_shop'), load: load('food') },
  weapons: { label: 'Weapons', mob: mob('weapon_shop'), load: 0 },
  armour: { label: 'Armour', mob: mob('armour_shop'), load: 0 },
  guild: { label: 'Guild', mob: mob('guild', 'scout_guild', 'mage_guild', 'cleric_guild', 'warrior_guild', 'ranger_guild'), load: 0 },
  water: { label: 'Water', mob: 0, load: load('water') },
  herb: { label: 'Herb', mob: 0, load: load('herb') },
  stable: { label: 'Stable', mob: 0, load: load('stable') },
  mail: { label: 'Mail', mob: 0, load: load('mail') },
  ferry: { label: 'Ferry', mob: 0, load: load('ferry', 'coach') },
  quest: { label: 'Quest', mob: mob('quest_mob'), load: 0 },
  mine: { label: 'My notes', mob: 0, load: 0 },
} as const;
export type Pick = keyof typeof PICKS;

/** What a flag is called by those who look for it, beside MMapper's own word. */
const SAID: Record<string, string> = {
  rent: 'rent inn', shop: 'shop', weapon_shop: 'weapon shop weaponshop weaponsmith smith', armour_shop: 'armour shop armourshop armor armourer smith', food_shop: 'food shop foodshop grocer', pet_shop: 'pet shop petshop',
  guild: 'guild guildmaster', scout_guild: 'scout guild scoutguild thief', mage_guild: 'mage guild mageguild', cleric_guild: 'cleric guild clericguild', warrior_guild: 'warrior guild warriorguild', ranger_guild: 'ranger guild rangerguild',
  aggressive_mob: 'aggressive mob aggmob', quest_mob: 'quest mob questmob', passive_mob: 'passive mob passivemob', elite_mob: 'elite mob elitemob', super_mob: 'super mob smob', pack_horse: 'pack horse', trained_horse: 'trained horse', attention: 'attention', tower: 'tower watch', white_word: 'white word whiteword', dark_word: 'dark word darkword', deathtrap: 'death trap deathtrap',
};
const words = (f: string): string => ` ${SAID[f] ?? f.replace(/_/g, ' ')} `;
const FLAGS = [...MOB_FLAGS.map((f, i) => ({ f, said: words(f), bit: 1 << i, mob: true })), ...LOAD_FLAGS.map((f, i) => ({ f, said: words(f), bit: 1 << i, mob: false }))];
const flagName = (f: string): string => (f === 'rent' ? 'inn' : f.replace(/_/g, ' '));

// ---------------------------------------------------------------- the search

export type Why = 'own' | 'note' | 'door' | 'contents' | 'flag' | 'desc';
export interface Hit {
  room: number;
  name: string;
  area: string;
  /** Moves; null: no way from here, or nobody knows where the player is. */
  steps: number | null;
  /** `3e n 2u`; '' where the player stands. */
  dirs: string | null;
  /** What was found besides the name and the area. */
  why?: { k: Why; text: string };
  /** The way goes through a death trap, or ends in one. */
  deadly?: boolean;
}
export interface Found {
  hits: Hit[];
  total: number;
  here: number | null;
}

/** For words: folded to ASCII, small, each with a space before it. */
const flat = (s: string): string => ` ${foldAscii(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
interface Index {
  names: string[];
  areas: string[];
  notes: string[];
  contents: string[];
  descs: string[] | null;
  doors: Map<number, string>;
}
const INDEX = new WeakMap<MapData, Index>();
function indexOf(map: MapData): Index {
  let ix = INDEX.get(map);
  if (ix) return ix;
  const doors = new Map<number, string>();
  for (const [slot, name] of map.doorNames) {
    const r = Math.floor(slot / DIR_COUNT);
    doors.set(r, `${doors.get(r) ?? ''}${flat(name)}`);
  }
  // (Many rooms share an area's name.)
  const seen = new Map<string, string>();
  const area = (a: string): string => seen.get(a) ?? (seen.set(a, flat(a)), seen.get(a)!);
  ix = { names: map.names.map(flat), areas: map.areas.map(area), notes: map.notes.map((n) => (n ? flat(n) : '')), contents: map.contents.map((n) => (n ? flat(n) : '')), descs: null, doors };
  INDEX.set(map, ix);
  return ix;
}

/** What a match is worth, in steps: the nearest first, but a name goes before a note in passing a little nearer. */
const TIER = [0, 25, 80, 1000] as const;
const MANY = 200;
const TRAP = 1 << LOAD_FLAGS.indexOf('deathtrap');

/** The line of `text` that has one of `ws`, cut to what a row can show. */
function snippet(text: string, ws: readonly string[], most = 80): string {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const l = lines.find((q) => ws.some((w) => flat(q).includes(w))) ?? lines[0] ?? '';
  const low = l.toLowerCase();
  const at = Math.max(0, ...ws.map((w) => low.indexOf(w)));
  if (l.length <= most || at < most - 20) return l;
  return `…${l.slice(l.lastIndexOf(' ', at - 12) + 1)}`;
}

function byWay(map: MapData, tree: PathTree | null, here: number | null): (r: number) => number {
  if (!tree || here === null) return (r) => r * 1e-6;
  const [x, y, z] = [map.x[here]!, map.y[here]!, map.z[here]!];
  // One without a way comes after all that have one, by the straight line.
  // Counted in steps, as the player reads them; of as many, the easiest way. Through a death trap is no way.
  return (r) => (tree.cost[r] !== Infinity ? tree.steps[r]! + tree.cost[r]! * 1e-3 + (tree.cost[r]! >= 1000 ? 1e5 : 0) : 1e6 + Math.hypot(map.x[r]! - x, map.y[r]! - y, 8 * (map.z[r]! - z)));
}

export interface Query {
  text: string;
  pick?: Pick | null;
  max?: number;
}
/** `own`: the player's notes by room. */
export function findRooms(map: MapData, q: Query, here: number | null, own: ReadonlyMap<number, OwnNote>): Found {
  const ix = indexOf(map);
  if (here !== null && !(here >= 0 && here < map.roomCount)) here = null;
  const ws = flat(q.text).trim().split(' ').filter(Boolean);
  const pick = q.pick ? PICKS[q.pick] : null;
  if (!ws.length && !pick) return { hits: [], total: 0, here };
  const mine = new Map([...own].map(([r, n]) => [r, flat(n.text)]));
  // Per word: the flags that are called so.
  const flags = ws.map((w) => {
    const m = { mob: 0, load: 0 };
    if (w.length > 1) for (const f of FLAGS) if (f.said.includes(` ${w}`)) m[f.mob ? 'mob' : 'load'] |= f.bit;
    return m;
  });
  const found: { r: number; tier: number }[] = [];
  const look = (deep: boolean): void => {
    for (let r = 0; r < map.roomCount; r++) {
      if (pick) {
        if (q.pick === 'mine' ? !own.has(r) : !(map.mobFlags[r]! & pick.mob || map.loadFlags[r]! & pick.load)) continue;
      }
      let tier = 0;
      for (let i = 0; i < ws.length && tier < 4; i++) {
        const w = ws[i]!;
        const at = ` ${w}`;
        const [name, note, contents, area] = [ix.names[r]!, ix.notes[r]!, ix.contents[r]!, ix.areas[r]!];
        const m = mine.get(r) ?? '';
        const door = ix.doors.get(r) ?? '';
        const f = flags[i]!;
        const t = name.includes(at) || m.includes(at) || map.mobFlags[r]! & f.mob || map.loadFlags[r]! & f.load
          ? 0
          : area.includes(at) || note.includes(at) || door.includes(at) || contents.includes(at) || name.includes(w)
            ? 1
            : w.length > 2 && (note.includes(w) || door.includes(w) || area.includes(w) || contents.includes(w) || m.includes(w))
              ? 2
              : deep && ix.descs![r]!.includes(at)
                ? 3
                : 4;
        tier = Math.max(tier, t);
      }
      if (tier < 4) found.push({ r, tier });
    }
  };
  look(false);
  // What stands in the descriptions only when nothing else has it.
  if (!found.length && ws.some((w) => w.length > 2)) {
    ix.descs ??= map.descs.map(flat);
    look(true);
  }
  const tree = here === null ? null : pathTree(map, here);
  const way = byWay(map, tree, here);
  const worth = new Map(found.map((f) => [f.r, way(f.r) + TIER[f.tier as 0 | 1 | 2 | 3]]));
  found.sort((a, b) => worth.get(a.r)! - worth.get(b.r)! || a.r - b.r);
  const hits = found.slice(0, q.max ?? MANY).map(({ r }): Hit => {
    const p = tree && pathTo(tree, r);
    const hit: Hit = { room: r, name: map.names[r]!, area: map.areas[r]!, steps: p ? p.steps : null, dirs: p ? p.dirs : null };
    const why = reason(map, ix, r, ws, own.get(r), flags, q.pick ?? null);
    if (why) hit.why = why;
    if (map.loadFlags[r]! & TRAP || (tree && tree.cost[r] !== Infinity && tree.cost[r]! >= 1000)) hit.deadly = true;
    return hit;
  });
  return { hits, total: found.length, here };
}

/** What besides the name made it a match (or, of a quick choice, tells the rooms apart). */
function reason(map: MapData, ix: Index, r: number, ws: readonly string[], own: OwnNote | undefined, flags: readonly { mob: number; load: number }[], pick: Pick | null): Hit['why'] | undefined {
  if (own?.text && (pick === 'mine' || !ws.length || ws.some((w) => flat(own.text).includes(w)))) return { k: 'own', text: own.text };
  const left = ws.filter((w) => !ix.names[r]!.includes(` ${w}`));
  const has = (s: string | undefined): boolean => !!s && left.some((w) => s.includes(w));
  if (left.length) {
    if (has(ix.notes[r])) return { k: 'note', text: snippet(map.notes[r]!, left) };
    if (has(ix.doors.get(r))) {
      for (let s = r * DIR_COUNT; s < (r + 1) * DIR_COUNT; s++) {
        const d = map.doorNames.get(s);
        if (d && has(flat(d))) return { k: 'door', text: `${d}, ${DIR_NAMES[s % DIR_COUNT]}` };
      }
    }
    if (has(ix.contents[r])) return { k: 'contents', text: snippet(map.contents[r]!, left) };
    const f = FLAGS.find((q) => (q.mob ? map.mobFlags : map.loadFlags)[r]! & q.bit && flags.some((g) => (q.mob ? g.mob : g.load) & q.bit));
    if (f) return { k: 'flag', text: flagName(f.f) };
    if (ix.descs && !left.every((w) => ix.areas[r]!.includes(w)) && has(ix.descs[r])) return { k: 'desc', text: snippet(map.descs[r]!.replace(/\s+/g, ' '), left) };
  }
  // Which herb, whose guild: the map's note knows.
  if (pick && map.notes[r]) return { k: 'note', text: snippet(map.notes[r]!, []) };
  return undefined;
}

// ------------------------------------------------------------------- the way

export interface Step {
  /** DIR order: n s e w u d. */
  dir: number;
  /** The door's name; '' for one without. */
  door?: string;
  hidden?: boolean;
  climb?: boolean;
  /** Into deep water. */
  swim?: boolean;
}
export interface Way {
  to: number;
  name: string;
  area: string;
  /** From the player's room to the goal, both of them. */
  rooms: number[];
  dirs: string;
  steps: Step[];
  deadly: boolean;
}

export function stepOf(map: MapData, from: number, to: number): Step | null {
  let best: Step | null = null;
  for (let d = 0; d < DIR_COUNT - 1; d++) {
    const s = from * DIR_COUNT + d;
    const f = map.exitFlags[s]!;
    if (!(f & EXIT_FLAG.EXIT) || map.outStart[s + 1]! - map.outStart[s]! !== 1 || map.outTo[map.outStart[s]!] !== to) continue;
    const step: Step = { dir: d };
    if (f & EXIT_FLAG.DOOR) {
      step.door = map.doorNames.get(s) ?? '';
      if (map.doorFlags[s]! & DOOR_FLAG.HIDDEN) step.hidden = true;
    }
    if (f & EXIT_FLAG.CLIMB) step.climb = true;
    if (['water', 'rapids', 'underwater'].includes(TERRAIN[map.terrain[to]!]!)) step.swim = true;
    // Of two exits to the same room, the one without a door.
    if (!best || (best.door !== undefined && step.door === undefined)) best = step;
  }
  return best;
}
const LETTERS = 'nsewud';
export const lettersOf = (steps: readonly { dir: number }[]): string => steps.map((s) => LETTERS[s.dir] ?? '?').join('');

function told(map: MapData, rooms: number[]): Way {
  const steps = rooms.slice(1).map((r, i) => stepOf(map, rooms[i]!, r) ?? { dir: 6 });
  const to = rooms.at(-1)!;
  return { to, name: map.names[to]!, area: map.areas[to]!, rooms, dirs: compressDirs(lettersOf(steps)), steps, deadly: rooms.slice(1).some((r) => (map.loadFlags[r]! & TRAP) !== 0) };
}
/** The way from `from` to `to`, or null when there is none. */
export function wayTo(map: MapData, from: number, to: number): Way | null {
  const tree = pathTree(map, from);
  if (tree.cost[to] === undefined || tree.cost[to] === Infinity) return null;
  const rooms = [to];
  while (rooms.at(-1) !== from) rooms.push(tree.prev[rooms.at(-1)!]!);
  return told(map, rooms.reverse());
}
/** The way when the player has come to `room`: what is left of it, or a new one from there; null: there is none. */
export function wayFrom(map: MapData, way: Way, room: number): Way | null {
  const at = way.rooms.indexOf(room);
  return at === 0 ? way : at > 0 ? told(map, way.rooms.slice(at)) : wayTo(map, room, way.to);
}
