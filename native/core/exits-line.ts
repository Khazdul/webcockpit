// SPDX-License-Identifier: GPL-2.0-or-later
// Copyright (C) 2026 The WebCockpit Authors
// Derived from MMapper 26.06.0 (https://github.com/MUME/MMapper),
// Copyright (C) 2019-2026 The MMapper Authors. Modified for WebCockpit
// (2026-12-24): rewritten in TypeScript over typed arrays; see
// THIRD_PARTY_NOTICES.md "MMapper-derived code".
//
// What the map knows of a room's exits and MUME does not say, after the
// exits line: `Exits: north, east. - W:trapdoor(noflee).` (map/Map.cpp
// `getExitKeywords`, `enhanceExits`). `exitHints` runs on the map's thread;
// the rest in the core.
//
// Unlike MMapper: two switches; a hidden door without a name says `hidden`;
// the words are coloured by how much they may hurt.
//
// The words go straight to the window (`append`), as a room's note does: no
// bus event, so no rule, capture or recorded run sees them.

import { parseRoomInfo } from '../../src/map/locate';
import { DIR_COUNT, DOOR_FLAG, type Dir, EXIT_FLAG, LOAD_FLAGS, MOB_FLAGS, type MapData, OPPOSITE, TERRAIN, exitTargets } from '../../src/map/model';
import type { Lab } from './lab';
import { type OwnColor, ownColor } from './look';
import type { WireLink } from './links';

export interface ExitHint {
  dir: number;
  door: string;
  hidden: boolean;
  words: string[];
}

const LETTERS = 'NSEWUD';
const NAMES = ['north', 'south', 'east', 'west', 'up', 'down'];
const LOAD = (f: (typeof LOAD_FLAGS)[number]): number => 1 << LOAD_FLAGS.indexOf(f);
const MOB = (f: (typeof MOB_FLAGS)[number]): number => 1 << MOB_FLAGS.indexOf(f);
const OF_EXIT: readonly (readonly [number, string])[] = [
  [EXIT_FLAG.NO_FLEE, 'noflee'],
  [EXIT_FLAG.RANDOM, 'random'],
  [EXIT_FLAG.SPECIAL, 'special'],
  [EXIT_FLAG.DAMAGE, 'damage'],
  [EXIT_FLAG.FALL, 'fall'],
  [EXIT_FLAG.GUARDED, 'guarded'],
];

function exitWords(map: MapData, room: number, d: Dir): string[] {
  const flags = map.exitFlags[room * DIR_COUNT + d]!;
  const words = OF_EXIT.filter(([bit]) => flags & bit).map(([, w]) => w);
  const to = exitTargets(map, room, d);
  if (to.includes(room)) return [...words, 'loop'];
  const next = to[0];
  if (next === undefined) return words;
  let exits = 0;
  let noFlee = false;
  let back = exitTargets(map, next, OPPOSITE[d]!).includes(room);
  for (let j = 0; j < 6; j++) {
    const f = map.exitFlags[next * DIR_COUNT + j]!;
    if (!(f & EXIT_FLAG.EXIT)) continue;
    exits++;
    // (Rooms may lead back in another direction.)
    back ||= exitTargets(map, next, j as Dir).includes(room);
    noFlee ||= (f & EXIT_FLAG.NO_FLEE) !== 0;
  }
  if (!back) words.push('oneway');
  // One way out, and none to flee by: mostly a mob trap.
  if (noFlee && exits === 1) words.push('hasnoflee');
  const load = map.loadFlags[next]!;
  if (load & LOAD('attention')) words.push('attention');
  else if (load & LOAD('deathtrap')) return ['deathtrap'];
  const mobs = map.mobFlags[next]!;
  if (mobs & MOB('super_mob')) words.push('smob');
  if (mobs & MOB('rattlesnake')) words.push('rattlesnake');
  if (TERRAIN[map.terrain[next]!] === 'underwater') words.push('underwater');
  return words;
}

/** The room's exits that there is something to say of. */
export function exitHints(map: MapData, room: number): ExitHint[] {
  const out: ExitHint[] = [];
  for (let d = 0; d < 6; d++) {
    const slot = room * DIR_COUNT + d;
    const flags = map.exitFlags[slot]!;
    if (!(flags & EXIT_FLAG.EXIT)) continue;
    const hidden = (flags & EXIT_FLAG.DOOR) !== 0 && (map.doorFlags[slot]! & DOOR_FLAG.HIDDEN) !== 0;
    const words = exitWords(map, room, d as Dir);
    if (hidden || words.length > 0) out.push({ dir: d, door: map.doorNames.get(slot) ?? '', hidden, words });
  }
  return out;
}

// ---------------------------------------------------------------- the words

/** What may kill, what may cost, and what is only good to know. */
const COLOR: Record<string, OwnColor> = { deathtrap: 'err', fall: 'err', damage: 'err', noflee: 'note', hasnoflee: 'note', attention: 'note', smob: 'note', rattlesnake: 'note', underwater: 'note', hidden: 'yellow' };
const BOLD = 1;

/** An address that goes to the input line, not to the browser (app/src/main.rs `open`). None of the game's can be one (links.ts `safeHref`). */
export const INPUT = 'input:';

/** Text for the end of a line, its colours and what can be clicked in it. */
export interface Tail {
  text: string;
  runs: [number, number, number, number, number][];
  links: WireLink[];
}

/** After the exits line; null: nothing to say. `seen`: the exits MUME names there, as bits. */
export function exitTail(hints: readonly ExitHint[], on: Lab['text'], seen: number): Tail | null {
  const t: Tail = { text: '', runs: [], links: [] };
  const put = (text: string, color: OwnColor, flags = 0): void => {
    const at = t.text.length;
    t.text += text;
    t.runs.push([at, t.text.length, ownColor(color), -1, flags]);
  };
  for (const h of hints) {
    // (A door the player does not want told is not told by its warnings either.)
    if (h.hidden && !on.hiddenExits && !(seen & (1 << h.dir))) continue;
    const words = on.exitWarnings ? [...h.words] : [];
    const tell = h.hidden && on.hiddenExits;
    // A map file is the player's own: a name is one line here, whatever it holds.
    const door = tell || (!h.hidden && words.length > 0) ? h.door.replace(/[^\x20-\x7e]+/g, ' ').trim() : '';
    if (tell && !door) words.unshift('hidden');
    if (!door && words.length === 0) continue;
    put(`${t.text ? ' ' : ' - '}${LETTERS[h.dir]}:`, 'body');
    if (door) {
      const at = t.text.length;
      put(door, 'yellow');
      if (/^[A-Za-z][A-Za-z' -]*$/.test(door)) t.links.push([at, t.text.length, `${INPUT}open ${door} ${NAMES[h.dir]}`]);
    }
    words.forEach((w, i) => {
      put(i ? ',' : '(', 'body');
      put(w, COLOR[w] ?? 'item', w === 'deathtrap' ? BOLD : 0);
    });
    if (words.length) put(')', 'body');
  }
  if (!t.text) return null;
  put('.', 'body');
  return t;
}

// ------------------------------------------------------------- the right line

/**
 * An exits line and what the map says of its room find each other by the
 * Room.Info both belong to, whichever comes first (src/map/notes.ts pairs
 * the line with it).
 */
export class ExitsLine {
  private readonly open = new WeakMap<object, { anchor?: number; hints?: readonly ExitHint[] } | 'done'>();
  /** Puts it after the line with that anchor (text.ts). */
  append: (anchor: number, t: Tail) => void = () => {};

  constructor(private readonly on: () => Lab['text']) {}

  /** Whether the map is asked at all. */
  wanted(): boolean {
    const on = this.on();
    return on.hiddenExits || on.exitWarnings;
  }
  /** `info`: the bus payload of the Room.Info. */
  line(info: object, anchor: number): void {
    this.take(info, { anchor });
  }
  hints(info: object, hints: readonly ExitHint[]): void {
    this.take(info, { hints });
  }

  private take(info: object, part: { anchor: number } | { hints: readonly ExitHint[] }): void {
    const was = this.open.get(info);
    if (was === 'done') return;
    const now: { anchor?: number; hints?: readonly ExitHint[] } = { ...was, ...part };
    if (now.anchor === undefined || !now.hints) return void this.open.set(info, now);
    this.open.set(info, 'done');
    const t = exitTail(now.hints, this.on(), parseRoomInfo((info as { data?: unknown }).data)?.exits ?? 0);
    if (t) this.append(now.anchor, t);
  }
}
