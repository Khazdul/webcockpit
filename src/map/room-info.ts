// What the box of a room on the map says (the app: native/core/views/map-box.ts shows it): the
// room itself, and what its signs stand for with the map's own note at the one
// that it is about. A sign alone says "Herbs"; the note says which.

import { DIR_COUNT, DIR_NAMES, EXIT_FLAG, type MapData } from './model';
import { hoverInfo } from './hover';
import { FLAGS, type Flag, SAYS, badgesOf } from './signs';
import type { RoomKey } from './own-notes';
import type { Rect } from './view';

/** What lies under a point of the map: whose room, and what of it was hit. */
export interface Under {
  room: number;
  /** The sign. */
  flag?: Flag;
  /** The names of those who stand there. */
  who?: readonly string[];
}
/** The room to show: at a place of the picture (CSS px), by its number, or the player's own. */
export type BoxFor = { x: number; y: number } | { room: number } | 'here';
export type ToBox =
  | { t: 'box'; n: number; at: BoxFor }
  | { t: 'unbox' }
  /** The box covers its room: the view gives way, till the room is in the middle of `free`. */
  | { t: 'boxFree'; free: Rect };

/** One line: a sign's picture, what it stands for, and the map's words about it. */
export interface Fact {
  /** `map`: words that belong to none of the room's signs. */
  icon: Flag | 'map' | 'who';
  says: string;
  /** '': the sign says it all. */
  text: string;
}
/** Of an exit with several targets, and of a way with such a one on it: the player may come to another room. */
export const ELSEWHERE = 'may lead elsewhere';
/** The way there from where the player stands. */
export interface WayThere {
  steps: number | null;
  dirs: string | null;
  deadly: boolean;
  /** There is no certain way: an exit of this one may lead elsewhere. */
  unsure: boolean;
}
export interface RoomInfo extends WayThere {
  room: number;
  name: string;
  area: string;
  key: RoomKey;
  /** Nobody has seen it (fog of war): nothing else is told. */
  hidden: boolean;
  desc: string;
  /** Who and what the map has there. */
  lay: readonly string[];
  exits: string;
  facts: readonly Fact[];
}
export type FromBox =
  /** `moving`: the map is on its way, or the room is not in the picture. */
  | { t: 'box'; n: number; info: RoomInfo | null; rect: Rect; moving: boolean; /** The player's own room, when it is another and in the picture. */ you?: Rect }
  /** Its room is here now; null: no longer in the picture. */
  | { t: 'boxAt'; rect: Rect | null; you?: Rect; /** The player has come to another room. */ way?: WayThere };

const lines = (text: string): string[] => text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);

/** Notes that name their kind (the map writes `Hebr:` too), and the sign that is theirs. */
const NAMED: readonly [RegExp, Flag][] = [[/^(?:herb|hebr)s?\s*:\s*/i, 'herb'], [/^quests?\s*:\s*/i, 'quest_mob']];
/** Signs that a note without such a name is about when it stands at one of them: "reveal key", "pull lever". */
const ABOUT = new Set<Flag>(['attention', 'key', 'treasure', 'weapon', 'armour', 'equipment', 'boat', 'horse']);
/** One word that says what kind of thing the words are: the sign has said it. */
const REPEATS = /^(?:item|eq|equipment|load|hidden)\s*:\s*/i;

/** What a room's signs say, the map's note at its own. `first`: the one that was pressed, which stands first. */
export function factsOf(note: string, kinds: readonly Flag[], first?: Flag): Fact[] {
  const told = new Map<Flag | 'map', string[]>();
  const put = (k: Flag | 'map', words: string): void => void told.set(k, [...(told.get(k) ?? []), words]);
  const order = first && kinds.includes(first) ? [first, ...kinds.filter((k) => k !== first)] : [...(first ? [first] : []), ...kinds];
  const about = order.find((k) => ABOUT.has(k));
  for (const l of lines(note)) {
    const named = NAMED.find(([is]) => is.test(l));
    if (named) for (const w of l.replace(named[0], '').split(/\s*;\s*/).filter(Boolean)) put(named[1], w);
    else put(about ?? 'map', about ? l.replace(REPEATS, '') : l);
  }
  const fact = (k: Flag): Fact => ({ icon: k, says: SAYS[k], text: (told.get(k) ?? []).join(', ') || (k === 'herb' ? 'the map does not say which' : '') });
  const out = order.map(fact);
  // (A note about a herb where the map has no herb's sign.)
  for (const [k, words] of told) if (k === 'map') out.push({ icon: 'map', says: 'Map note', text: words.join('\n') });
  else if (!order.includes(k)) out.push(fact(k));
  // What was pressed, then what has words, then what only is there.
  return out.map((f, i) => ({ f, at: (first && f.icon === first ? 0 : f.text ? 1 : 2) * 100 + i })).sort((a, b) => a.at - b.at).map(({ f }) => f);
}

/** The room as the map knows it, but for the way there. */
export function roomInfo(map: MapData, room: number, under: Omit<Under, 'room'> = {}): Pick<RoomInfo, 'name' | 'area' | 'desc' | 'lay' | 'exits' | 'facts'> {
  const h = hoverInfo(map, room, true);
  const facts = factsOf(h.note, badgesOf(map.mobFlags[room]!, map.loadFlags[room]!).map((k) => FLAGS[k]!), under.flag);
  if (under.who?.length) facts.unshift({ icon: 'who', says: under.who.join(', '), text: '' });
  return { name: h.name, area: map.areas[room]!, desc: lines(h.desc ?? '').join(' '), lay: [...new Set(lines(h.contents ?? ''))], exits: withHarm(map, room, (h.exits ?? '').replace(/^Exits:\s*|\.$/g, '')), facts };
}

/** What else the map knows of a way out of the room, as the signs on the maps say it. (Of the exit itself: nothing of where it leads.) */
const HARM: readonly [number, string][] = [[EXIT_FLAG.DAMAGE, 'damage'], [EXIT_FLAG.FALL, 'a fall'], [EXIT_FLAG.RANDOM, 'at random'], [EXIT_FLAG.GUARDED, 'guarded'], [EXIT_FLAG.SPECIAL, 'special'], [EXIT_FLAG.NO_FLEE, 'no flee']];
const withHarm = (map: MapData, room: number, exits: string): string =>
  exits.split(', ').map((w) => {
    const d = DIR_NAMES.indexOf(w.replace(/[^a-z]/gi, '') as (typeof DIR_NAMES)[number]);
    const more = d < 0 ? [] : HARM.filter(([f]) => map.exitFlags[room * DIR_COUNT + d]! & f).map(([, says]) => says);
    return more.length ? `${w} (${more.join('; ')})` : w;
  }).join(', ');

/** MMapper's marks round a way out, in words. (Not its sun: under the open sky every one has it.) */
export function exitWords(exits: string): { name: string; more: string }[] {
  return exits.split(/\s*,\s*/).filter(Boolean).map((w) => ({
    name: w.replace(/\(.*\)/, '').replace(/[^a-z]/gi, ''),
    more: [w.includes('{') ? 'door' : '', w.includes('|') ? 'climb' : '', w.includes('~') ? 'water' : '', ...(/\((.*)\)/.exec(w)?.[1]!.split('; ') ?? [])].filter(Boolean).join(', '),
  }));
}
/** How far it is; '': it is not told. */
export const farWords = (i: Pick<RoomInfo, 'hidden' | 'steps'>): string => (i.hidden ? '' : i.steps === null ? 'no known way' : i.steps === 0 ? 'you are here' : i.steps === 1 ? '1 step' : `${i.steps} steps`);
