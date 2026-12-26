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
import { DOOR_NAMES, EXIT_NAMES, type PathTree, compressDirs, matchRooms, pathTo, pathTree } from '../../src/map/search';
import type { OwnNote } from '../../src/map/own-notes';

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
  stable: { label: 'Stable', mob: 0, load: load('stable') },
  mail: { label: 'Mail', mob: 0, load: load('mail') },
  ferry: { label: 'Ferry', mob: 0, load: load('ferry', 'coach') },
  quest: { label: 'Quest', mob: mob('quest_mob'), load: 0 },
} as const;
export type Pick = keyof typeof PICKS;

const ALSO: Record<string, Pick> = { rent: 'inn', inns: 'inn', shops: 'shop', stables: 'stable', armor: 'armour' };
/** The quick choice that is called so. */
export function pickOf(text: string): Pick | null {
  const word = text.trim().toLowerCase();
  return (Object.keys(PICKS) as Pick[]).find((id) => id === word) ?? (Object.hasOwn(ALSO, word) ? ALSO[word]! : null);
}

/** What a flag is called by those who look for it, beside MMapper's own word. */
const SAID: Record<string, string> = {
  rent: 'rent inn', shop: 'shop', weapon_shop: 'weapon shop weaponshop weaponsmith smith', armour_shop: 'armour shop armourshop armor armourer smith', food_shop: 'food shop foodshop grocer', pet_shop: 'pet shop petshop',
  guild: 'guild guildmaster', scout_guild: 'scout guild scoutguild thief', mage_guild: 'mage guild mageguild', cleric_guild: 'cleric guild clericguild', warrior_guild: 'warrior guild warriorguild', ranger_guild: 'ranger guild rangerguild',
  aggressive_mob: 'aggressive mob aggmob', quest_mob: 'quest mob questmob', passive_mob: 'passive mob passivemob', elite_mob: 'elite mob elitemob', super_mob: 'super mob smob', pack_horse: 'pack horse', trained_horse: 'trained horse', attention: 'attention', tower: 'tower watch', white_word: 'white word whiteword', dark_word: 'dark word darkword', deathtrap: 'death trap deathtrap',
};
const words = (f: string): string => ` ${SAID[f] ?? f.replace(/_/g, ' ')} `;
const FLAGS = [...MOB_FLAGS.map((f, i) => ({ f, said: words(f), bit: 1 << i, mob: true })), ...LOAD_FLAGS.map((f, i) => ({ f, said: words(f), bit: 1 << i, mob: false }))];
const flagName = (f: string): string => (f === 'rent' ? 'inn' : f.replace(/_/g, ' '));

// ------------------------------------------------------------ where to look

/** Where the words are looked for. `text`: what a room says when one stands in it. */
export const SCOPES = { all: 'All', name: 'Names', note: 'Notes', herb: 'Herbs', text: 'Text' } as const;
export type Scope = keyof typeof SCOPES;
const PLACES: Record<string, Scope> = {
  all: 'all', any: 'all', name: 'name', names: 'name', area: 'name', room: 'name', rooms: 'name', note: 'note', notes: 'note', mine: 'note', herb: 'herb', herbs: 'herb',
  text: 'text', desc: 'text', description: 'text', descriptions: 'text', contents: 'text', mob: 'text', mobs: 'text',
};
/** `note:sage`: where, and the words; null when no place is said. */
export function placeOf(text: string): { scope: Scope; text: string } | null {
  const m = /^\s*([a-z]+):\s*/i.exec(text);
  const scope = m && PLACES[m[1]!.toLowerCase()];
  return scope ? { scope, text: text.slice(m[0].length) } : null;
}

// ---------------------------------------------------------------- the search

export type Why = 'own' | 'note' | 'door' | 'contents' | 'flag' | 'desc';
/** One letter is the beginning of a word: what has it says nothing yet. */
export const oneLetter = (text: string): boolean => text.trim().length === 1;
/** So far in the words of MUME's locate life; the last is the app's own. Up to so many steps: the same town, a short walk, a journey; beyond that another land (native/notes/lab/search.md has the spread). */
export const FAR: readonly (readonly [number, string])[] = [[15, 'Very near'], [60, 'Near'], [200, 'Far away'], [Infinity, 'Very far away']];
export const farWord = (steps: number): string => FAR.find(([most]) => steps <= most)![1];
export interface Hit {
  room: number;
  name: string;
  area: string;
  /** Moves; null: no way from here, or nobody knows where the player is. */
  steps: number | null;
  /** What was found besides the name and the area; `at`: the word in it, from and to. */
  why?: { k: Why; text: string; at?: [number, number] };
  /** The way goes through a death trap, or ends in one. */
  deadly?: boolean;
}
export interface Found {
  hits: Hit[];
  total: number;
  here: number | null;
  /** Every room of it, the best first; from `weak` on only a description has the words. */
  rooms: number[];
  weak: number;
  /** How many each place has of the same words; none without words. */
  by: Record<Scope, number> | null;
}

/** For words: folded to ASCII, small, each with a space before it. */
const flat = (s: string): string => ` ${foldAscii(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
/** The notes on the map say what grows in a room: `Herb: sage`. */
const HERB = /^\s*(?:herbs?|hebr)\b/i;
const herbs = (note: string): string => note.split(/\r?\n/).filter((l) => HERB.test(l)).map(flat).join('');
interface Index {
  names: string[];
  areas: string[];
  notes: string[];
  herbs: string[];
  contents: string[];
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
  ix = { names: map.names.map(flat), areas: map.areas.map(area), notes: map.notes.map((n) => (n ? flat(n) : '')), herbs: map.notes.map((n) => (n ? herbs(n) : '')), contents: map.contents.map((n) => (n ? flat(n) : '')), doors };
  INDEX.set(map, ix);
  return ix;
}

/** What a match is worth, in steps: the nearest first, but a name goes before a note in passing a little nearer. */
const PASSING = 25;
/** Only a longer word begins so ("bat" in "battlefield"), or the words are not together. */
const LOOSE = 60;
const MANY = 200;
const TRAP = 1 << LOAD_FLAGS.indexOf('deathtrap');
const HERB_FLAG = load('herb');

/** Where one of `ws` stands in `l`, whole words first. */
function wordAt(l: string, ws: readonly string[]): [number, number] | undefined {
  const low = foldAscii(l).toLowerCase();
  // (A letter that became two: its places are no longer the line's.)
  if (low.length !== l.length) return undefined;
  const phrase = ws.length > 1 ? new RegExp(`\\b${ws.join('[^a-z0-9]+')}`).exec(low) : null;
  if (phrase) return [phrase.index, phrase.index + phrase[0].length];
  for (const re of [(w: string) => `\\b${w}\\b`, (w: string) => `\\b${w}`, (w: string) => w]) {
    for (const w of ws) {
      const m = new RegExp(re(w)).exec(low);
      if (m) return [m.index, m.index + w.length];
    }
  }
  return undefined;
}
/** The line of `text` that has one of `ws`, from a little before it in a long one, and where the word is in it. */
function snippet(text: string, ws: readonly string[]): { text: string; at?: [number, number] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const has = (w: string) => (l: string): boolean => ws.some((q) => flat(l).includes(w + q));
  let l = lines.find(has(' ')) ?? lines.find(has('')) ?? lines[0] ?? '';
  const at = wordAt(l, ws);
  // (A row in a small pane shows some twenty letters.)
  if (at && at[1] > 22) l = `…${l.slice(l.lastIndexOf(' ', at[0] - 8) + 1)}`;
  const now = at && wordAt(l, ws);
  return { text: l, ...(now ? { at: now } : {}) };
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
  scope?: Scope;
  max?: number;
}
// What of a room has a word.
const NAME = 1;
const AREA = 2;
const NOTE = 4;
const PLANT = 8;
const THERE = 16;
const OTHER = 32;
const DESC = 64;
const OWN = 128;
const LOOKS: Record<Scope, number> = { all: 255, name: NAME | AREA, note: NOTE | OWN, herb: PLANT, text: THERE | DESC };
const PLACE_IDS = Object.keys(SCOPES) as Scope[];
/** What is worth as much as the name: the room is this, not only has it. */
const PROPER: Record<Scope, number> = { all: NAME | OTHER | PLANT | OWN, name: NAME, note: 255, herb: 255, text: THERE };

/** Before all others, however far away. */
const FIRST = -1e7;

/** `own`: the player's notes by room. */
export function findRooms(map: MapData, q: Query, here: number | null, own: ReadonlyMap<number, OwnNote>): Found {
  const ix = indexOf(map);
  if (here !== null && !(here >= 0 && here < map.roomCount)) here = null;
  const ws = flat(q.text).trim().split(' ').filter(Boolean);
  const pick = q.pick ? PICKS[q.pick] : null;
  const scope = q.scope ?? 'all';
  // (Its name alone, written: those rooms first, then every other that has the word.)
  const named = pick || scope !== 'all' ? null : pickOf(q.text);
  const quick = named && PICKS[named];
  const nothing: Found = { hits: [], total: 0, here, rooms: [], weak: 0, by: null };
  const rare = !pick && RARE.exec(q.text);
  if (rare) return rarely(map, rare, here, q.max);
  // (Alone, Herbs has every herb and Notes the player's own; the other places need a word.)
  if (!ws.length && !pick && scope !== 'herb' && scope !== 'note') return nothing;
  const mine = new Map([...own].map(([r, n]) => [r, { all: flat(n.text), herbs: herbs(n.text) }]));
  // Per word: the flags that are called so.
  const flags = ws.map((w) => {
    const m = { mob: 0, load: 0 };
    if (w.length > 1) for (const f of FLAGS) if (f.said.includes(` ${w}`)) m[f.mob ? 'mob' : 'load'] |= f.bit;
    return m;
  });
  const by: Record<Scope, number> = { all: 0, name: 0, note: 0, herb: 0, text: 0 };
  let found: Match[] = [];
  const phrase = ws.length > 1 ? ` ${ws.join(' ')}` : null;
  /** `inside`: also in the middle of a word. */
  const look = (inside: boolean): void => {
    found = [];
    for (const k of PLACE_IDS) by[k] = 0;
    // A word stands whole, or only begins one.
    const at = ws.map((w) => (inside ? w : ` ${w}`));
    // (The descriptions are ten megabytes: they are read as they are, and not for a letter or two.)
    const deep = ws.map((w) => (w.length > 2 ? new RegExp(inside ? w : `(?<![a-z0-9])${w}`, 'i') : null));
    const said = ws.map((w) => (w.length > 2 && !inside ? new RegExp(`(?<![a-z0-9])${w}(?:e?s)?(?![a-z0-9])`, 'i') : null));
    for (let r = 0; r < map.roomCount; r++) {
      if (pick && !(map.mobFlags[r]! & pick.mob || map.loadFlags[r]! & pick.load)) continue;
      const [name, note, contents, area, plant] = [ix.names[r]!, ix.notes[r]!, ix.contents[r]!, ix.areas[r]!, ix.herbs[r]!];
      const m = own.size ? mine.get(r) : undefined;
      const door = ix.doors.get(r) ?? '';
      const herb = !!(map.loadFlags[r]! & HERB_FLAG) || !!plant || !!m?.herbs;
      // The fields that have every word, and those that have each of them whole.
      let [every, whole] = [255, 255];
      const first = !!quick && !!(map.mobFlags[r]! & quick.mob || map.loadFlags[r]! & quick.load);
      let [lacks, deeply] = [false, false];
      for (let i = 0; i < ws.length; i++) {
        const w = at[i]!;
        const f = flags[i]!;
        let has = 0;
        if (name.includes(w)) has |= NAME;
        if (area.includes(w)) has |= AREA;
        if (note.includes(w)) has |= NOTE;
        if (m?.all.includes(w)) has |= OWN;
        if (contents.includes(w)) has |= THERE;
        if (herb && (plant || m?.herbs ? plant.includes(w) || !!m?.herbs.includes(w) : contents.includes(w) || note.includes(w))) has |= PLANT;
        if (door.includes(w) || map.mobFlags[r]! & f.mob || map.loadFlags[r]! & f.load) has |= OTHER;
        if (deep[i]?.test(map.descs[r]!)) has |= DESC;
        if (!has) {
          lacks = true;
          break;
        }
        // (Of flags and doors every beginning is as good: they have names of their own.)
        let is = has & OTHER;
        if (inside || !said[i]) is = has;
        else {
          const as = (bit: number, s: string): void => void (has & bit && said[i]!.test(s) && (is |= bit));
          as(NAME, name), as(AREA, area), as(NOTE, note), as(THERE, contents), as(OWN, m?.all ?? '');
          if (has & PLANT && said[i]!.test(plant || m?.herbs || contents + note)) is |= PLANT;
          if (has & DESC && said[i]!.test(map.descs[r]!)) is |= DESC;
        }
        deeply ||= has === DESC;
        every &= has;
        whole &= is;
      }
      if (first) {
        by.all++;
        found.push({ r, more: FIRST, weak: false });
      }
      if (lacks) continue;
      if (!ws.length) {
        if (scope === 'herb' ? !herb : scope === 'note' && !m) continue;
        found.push({ r, more: 0, weak: false });
        continue;
      }
      // Words of two fields ("bree inn") are found in All alone.
      if (!first) by.all++;
      if (every & LOOKS.name) by.name++;
      if (every & LOOKS.note) by.note++;
      if (every & LOOKS.herb) by.herb++;
      if (every & LOOKS.text) by.text++;
      if (first || (scope !== 'all' && !(every & LOOKS[scope]))) continue;
      const of = LOOKS[scope];
      const weak = scope === 'all' && deeply;
      const best = whole & of;
      const more = ((best || every & of) & PROPER[scope] ? 0 : PASSING) + (best ? 0 : LOOSE)
        + (phrase && ![name, m?.all, note, contents, door].some((s) => s?.includes(phrase)) ? LOOSE : 0);
      found.push({ r, more, weak });
    }
  };
  look(false);
  // The middle of a word ("sage" in "passage") only when nothing begins so.
  if (!found.length && ws.some((w) => w.length > 2)) look(true);
  return answer(map, found, here, q.max, ws.length && !pick ? by : null, (r) => reason(map, ix, r, ws, own.get(r), flags, scope, q.pick ?? named));
}

interface Match {
  r: number;
  more: number;
  weak: boolean;
}
/** What was found in its order, with the way to each. */
function answer(map: MapData, found: Match[], here: number | null, max = MANY, by: Found['by'], reason: (r: number) => Hit['why'] | undefined): Found {
  const tree = here === null || !found.length ? null : pathTree(map, here);
  const way = byWay(map, tree, here);
  const worth = new Map(found.map((f) => [f.r, way(f.r) + f.more]));
  found.sort((a, b) => Number(a.weak) - Number(b.weak) || worth.get(a.r)! - worth.get(b.r)! || a.r - b.r);
  const hits = found.slice(0, max).map(({ r }): Hit => {
    const p = tree && pathTo(tree, r);
    const hit: Hit = { room: r, name: map.names[r]!, area: map.areas[r]!, steps: p ? p.steps : null };
    const why = reason(r);
    if (why) hit.why = why;
    if (map.loadFlags[r]! & TRAP || (tree && tree.cost[r] !== Infinity && tree.cost[r]! >= 1000)) hit.deadly = true;
    return hit;
  });
  const weak = found.findIndex((f) => f.weak);
  return { hits, total: found.length, here, rooms: found.map((f) => f.r), weak: weak < 0 ? found.length : weak, by };
}

/** `exit:trapdoor` and `flag:climb`: MMapper's two other places, for those who write them. */
export const RARE = /^\s*(?:(exits?|doors?)|flags?):(.*)$/i;
function rarely(map: MapData, m: RegExpExecArray, here: number | null, max?: number): Found {
  const doors = !!m[1];
  const res = flat(m[2]!).trim().split(' ').filter(Boolean).map((w) => new RegExp(`(?<![a-z0-9])${w}`, 'i'));
  const sets = res.map((re) => new Set(matchRooms(map, re, doors ? 'exits' : 'flags')));
  const found = [...(sets[0] ?? [])].filter((r) => sets.every((s) => s.has(r))).map((r): Match => ({ r, more: 0, weak: false }));
  const names = (list: readonly string[], bits: number): string | undefined => list.find((n, i) => bits & (1 << i) && n !== 'exit' && res.some((re) => re.test(n)));
  return answer(map, found, here, max, null, (r) => {
    for (let s = r * DIR_COUNT; s < (r + 1) * DIR_COUNT; s++) {
      const door = map.doorNames.get(s) ?? '';
      const is = doors ? (res.some((re) => re.test(foldAscii(door))) ? door : undefined) : (names(EXIT_NAMES, map.exitFlags[s]!) ?? names(DOOR_NAMES, map.doorFlags[s]!));
      if (is) return { k: doors ? 'door' : 'flag', text: `${is}, ${DIR_NAMES[s % DIR_COUNT]}` };
    }
    const f = FLAGS.find((g) => (g.mob ? map.mobFlags : map.loadFlags)[r]! & g.bit && res.some((re) => re.test(g.said)));
    return f && { k: 'flag', text: flagName(f.f) };
  });
}

/** What besides the name made it a match (or, of a quick choice, tells the rooms apart). */
function reason(map: MapData, ix: Index, r: number, ws: readonly string[], own: OwnNote | undefined, flags: readonly { mob: number; load: number }[], scope: Scope, pick: Pick | null): Hit['why'] | undefined {
  const all = scope === 'all';
  const looks = LOOKS[scope];
  const says = (s: string | undefined, of = ws): boolean => !!s && of.some((w) => s.includes(` ${w}`));
  const lines = (text: string): string => (scope === 'herb' ? text.split(/\r?\n/).filter((l) => HERB.test(l)).join('\n') : '') || text;
  const notes = looks & (NOTE | PLANT);
  // A note says more than the name does, also when both have the word.
  if (own?.text && notes && (!ws.length || says(flat(own.text)))) return { k: 'own', ...snippet(lines(own.text), ws) };
  if (notes && (says(ix.notes[r]) || (!ws.length && !pick && map.notes[r]))) return { k: 'note', ...snippet(lines(map.notes[r]!), ws) };
  const left = ws.filter((w) => !all || !ix.names[r]!.includes(` ${w}`));
  for (const has of [(s: string | undefined) => says(s, left), (s: string | undefined) => !!s && left.some((w) => s.includes(w))]) {
    if (!left.length) break;
    if (notes && has(ix.notes[r])) return { k: 'note', ...snippet(map.notes[r]!, left) };
    if (all && has(ix.doors.get(r))) {
      for (let s = r * DIR_COUNT; s < (r + 1) * DIR_COUNT; s++) {
        const d = map.doorNames.get(s);
        if (d && has(flat(d))) return { k: 'door', text: `${d}, ${DIR_NAMES[s % DIR_COUNT]}` };
      }
    }
    if (looks & (THERE | PLANT) && has(ix.contents[r])) return { k: 'contents', ...snippet(map.contents[r]!, left) };
    const f = all && FLAGS.find((q) => (q.mob ? map.mobFlags : map.loadFlags)[r]! & q.bit && flags.some((g) => (q.mob ? g.mob : g.load) & q.bit));
    if (f) return { k: 'flag', text: flagName(f.f) };
    if (looks & DESC && !(all && left.every((w) => ix.areas[r]!.includes(w)))) {
      const desc = map.descs[r]!.replace(/\s+/g, ' ');
      if (has(flat(desc))) return { k: 'desc', ...snippet(desc, left) };
    }
  }
  // Which herb, whose guild: the map's note knows.
  if (pick && map.notes[r]) return { k: 'note', ...snippet(map.notes[r]!, []) };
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
