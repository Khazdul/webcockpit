// The character record (stage 84 parts A and B, ADR 0180): what an account
// keeps about one of its characters, and its collection while you play.
// Pure TS, no DOM: the bus, the game state, the clock, the timers and the
// store are injected.
//
//   CharacterItem   { name, snap, notes, timeline }, the sync kind
//                   `character` (one item per character, keyed by the
//                   lowercase name). `snap` is what the game last said:
//                   never live, every field optional, its own `at`.
//   merge           `snap` and `notes`: the newest `at` wins (a tie: the
//                   second, the pulled one). `timeline`: the union by key,
//                   the newest `at` winning a key, newest first, 200 kept.
//   timeline        derived when a snapshot is written, by comparing it
//                   with the one before (`deriveTimeline`); each entry's key
//                   makes it idempotent across devices.
//
// Collection (`CharacterCollector`) runs only while the injected `enabled()`
// says so (an account's space) and on a live connection (not a replay). It
// asks MUME nothing itself: the login poll's %B, %b and %P (info-answer.ts
// `LOGIN_FIELDS`), `game.info`, GMCP Char.* and Room.Info, the game's sex,
// the played line of a typed `info` and the rent lines.
//
// When a snapshot is written (one write per `WRITE_GAP_MS` at most):
//   - after the login poll's answer (the first complete answer of a
//     character on a connection);
//   - after a later answer or a typed `info`/`stat` that changed a recorded
//     field, no more than once per `CHANGE_GAP_MS` (a change inside it is
//     written when it ends);
//   - at once on a rent (the rent lines, then the keeper storing your
//     things, or a camp finished);
//   - at once on `quit`, on losing the connection and on leaving the
//     character (another Char.Name).
// The draft is rebuilt at every change of the game state, because a lost
// connection resets that state before this module hears of it.
//
// The rent lines (part A, ADR 0180 addendum; tests/fixtures/rent-lines.ts):
//
//   <keeper> tells you 'It will cost you <coins> per day.'
//   You have enough money for <words>!       ("at least twelve years!")
//   You have enough money for <words>.       ("ten months.")
//   <keeper> says '…'                         (some keepers; any lines)
//   <keeper> stores your equipment in a private niche.
//   <keeper> stores your stuff in the safe, and helps you into your chamber.
//
//   Renting will cost you no money per day.   (a camp)
//   You will be able to rent for a very long time.
//   You finish building your camp and crawl into your tent to rest.
//
// `offer` prints the first two lines alone: a quote is dropped at the next
// prompt, so only a rent is recorded.

import type { Bus } from '../core/bus';
import { type Line, gmcpKey } from '../core/types';
import type { Scheduler } from '../script/engine/timers';
import { ABILITIES, AGE_NAMES, type Ability, ageAt, ageInYears } from './age';
import { stripAnsi } from './comm';
import { type InfoAnswer, type LoginAnswer, purseOf } from './info-answer';
import { levelOf, tpForLevel, xpToNextLevel } from './levels';
import { ageFactor } from './race';
import type { Sex } from './sex';

// ------------------------------------------------------------------ types

export type Stats = Record<Ability, number>;

export interface Purse {
  gold: number;
  silver: number;
  copper: number;
}

export interface CharacterSnapshot {
  /** ms, when the game last said it. */
  at: number;
  fullname?: string;
  race?: string;
  subrace?: string;
  subclass?: string;
  sex?: Sex;
  level?: number;
  age?: { years: number; months: number; days: number };
  /** %B, %b and %G. */
  stats?: { base?: Stats; rerolled?: Stats; current?: Stats };
  xp?: number;
  tp?: number;
  toNext?: { xp: number; tp: number };
  /** As MUME words them: "four feet eleven", "eight stone and five pounds". */
  height?: string;
  weight?: string;
  alignment?: string;
  /** %c's words, one town each. */
  citizen?: string[];
  purse?: Purse;
  warFame?: { words: string; wp?: number };
  /** %P's whole hours (the login poll) and a typed `info`'s words ("2 months, 8 days, and 20 hours"). */
  played?: { hours?: number; text?: string; at: number };
  room?: { name: string; area?: string; id?: number; at: number };
  /** The last rent; `camp`: a camp of your own (no keeper). */
  rent?: { room: string; area?: string; perDay: Purse; lasts?: string; camp?: true; at: number };
}

export type TimelineKind = 'first' | 'level' | 'phase' | 'citizen' | 'reroll' | 'trained' | 'rent' | 'fame' | 'alignment';

export const TIMELINE_KINDS: readonly TimelineKind[] = ['first', 'level', 'phase', 'citizen', 'reroll', 'trained', 'rent', 'fame', 'alignment'];

export interface TimelineEntry {
  key: string;
  at: number;
  kind: TimelineKind;
  text: string;
}

export interface CharacterItem {
  /** As GMCP Char.Name gives it ("Rasta"). */
  name: string;
  snap: CharacterSnapshot;
  notes: { text: string; at: number };
  /** Newest first, at most `TIMELINE_MAX`. */
  timeline: TimelineEntry[];
}

export const CHARACTER_VERSION = 1;
export const TIMELINE_MAX = 200;
export const NOTES_MAX = 4000;
/** The longest text kept in a field (a room's name, an alignment, a timeline line). */
const TEXT_MAX = 300;
const CITIZEN_MAX = 20;

/** A character's key: its name in lower case. */
export const characterKey = (name: string): string => name.toLowerCase();

// ---------------------------------------------------------- decode (sync)

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isWhole = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0;
const isText = (x: unknown): x is string => typeof x === 'string' && x !== '' && x.length <= TEXT_MAX;

function statsOf(x: unknown): Stats | null {
  if (!isObj(x)) return null;
  const out = {} as Stats;
  for (const a of ABILITIES) {
    const n = x[a];
    if (typeof n !== 'number' || !Number.isInteger(n) || Math.abs(n) > 1000) return null;
    out[a] = n;
  }
  return out;
}

function purseFields(x: unknown): Purse | null {
  if (!isObj(x)) return null;
  const { gold, silver, copper } = x;
  return isWhole(gold) && isWhole(silver) && isWhole(copper) ? { gold, silver, copper } : null;
}

/**
 * A snapshot from anything (a stored or pulled body), or null without a
 * time. A field that is not of its form is dropped: the rest is kept.
 */
export function snapshotFields(x: unknown): CharacterSnapshot | null {
  if (!isObj(x) || !isTime(x.at)) return null;
  const s: CharacterSnapshot = { at: x.at };
  for (const k of ['fullname', 'race', 'subrace', 'subclass', 'height', 'weight', 'alignment'] as const) if (isText(x[k])) s[k] = x[k];
  if (x.sex === 'male' || x.sex === 'female') s.sex = x.sex;
  if (isWhole(x.level)) s.level = x.level;
  if (isObj(x.age) && isWhole(x.age.years) && isWhole(x.age.months) && isWhole(x.age.days)) s.age = { years: x.age.years, months: x.age.months, days: x.age.days };
  if (isObj(x.stats)) {
    const st: NonNullable<CharacterSnapshot['stats']> = {};
    for (const k of ['base', 'rerolled', 'current'] as const) {
      const v = statsOf(x.stats[k]);
      if (v) st[k] = v;
    }
    if (Object.keys(st).length) s.stats = st;
  }
  if (isWhole(x.xp)) s.xp = x.xp;
  if (isWhole(x.tp)) s.tp = x.tp;
  if (isObj(x.toNext) && isWhole(x.toNext.xp) && isWhole(x.toNext.tp)) s.toNext = { xp: x.toNext.xp, tp: x.toNext.tp };
  if (Array.isArray(x.citizen) && x.citizen.length <= CITIZEN_MAX && x.citizen.every(isText)) s.citizen = [...(x.citizen as string[])];
  const purse = purseFields(x.purse);
  if (purse) s.purse = purse;
  if (isObj(x.warFame) && isText(x.warFame.words) && (x.warFame.wp === undefined || (typeof x.warFame.wp === 'number' && Number.isInteger(x.warFame.wp)))) {
    s.warFame = { words: x.warFame.words, ...(x.warFame.wp !== undefined ? { wp: x.warFame.wp as number } : {}) };
  }
  if (isObj(x.played) && isTime(x.played.at) && (isWhole(x.played.hours) || isText(x.played.text))) {
    s.played = { ...(isWhole(x.played.hours) ? { hours: x.played.hours } : {}), ...(isText(x.played.text) ? { text: x.played.text } : {}), at: x.played.at };
  }
  if (isObj(x.room) && isText(x.room.name) && isTime(x.room.at)) {
    s.room = { name: x.room.name, ...(isText(x.room.area) ? { area: x.room.area } : {}), ...(isWhole(x.room.id) ? { id: x.room.id } : {}), at: x.room.at };
  }
  if (isObj(x.rent) && isText(x.rent.room) && isTime(x.rent.at)) {
    const perDay = purseFields(x.rent.perDay);
    if (perDay) {
      s.rent = {
        room: x.rent.room,
        ...(isText(x.rent.area) ? { area: x.rent.area } : {}),
        perDay,
        ...(isText(x.rent.lasts) ? { lasts: x.rent.lasts } : {}),
        ...(x.rent.camp === true ? { camp: true as const } : {}),
        at: x.rent.at,
      };
    }
  }
  return s;
}

function entryFields(x: unknown): TimelineEntry | null {
  if (!isObj(x)) return null;
  const { key, at, kind, text } = x;
  if (!isText(key) || !isTime(at) || !(TIMELINE_KINDS as readonly unknown[]).includes(kind) || !isText(text)) return null;
  return { key, at, kind: kind as TimelineKind, text };
}

/** A record from anything (the sync's decode, the store's read), or null when it is not one. */
export function characterFields(x: unknown): CharacterItem | null {
  if (!isObj(x)) return null;
  const { name, snap, notes, timeline } = x;
  if (typeof name !== 'string' || !/^\p{L}[\p{L}'-]{0,31}$/u.test(name)) return null;
  const s = snapshotFields(snap);
  if (!s) return null;
  if (!isObj(notes) || typeof notes.text !== 'string' || notes.text.length > NOTES_MAX || !isTime(notes.at)) return null;
  if (!Array.isArray(timeline)) return null;
  const entries: TimelineEntry[] = [];
  for (const e of timeline) {
    const t = entryFields(e);
    if (t) entries.push(t);
  }
  return { name, snap: s, notes: { text: notes.text, at: notes.at }, timeline: mergeTimeline([], entries) };
}

// ------------------------------------------------------------------ merge

const byNewest = (a: TimelineEntry, b: TimelineEntry): number => b.at - a.at || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** The union of two timelines by key (the newest `at` wins a key; a tie: `b`'s), newest first, `TIMELINE_MAX` kept. */
export function mergeTimeline(a: readonly TimelineEntry[], b: readonly TimelineEntry[]): TimelineEntry[] {
  const by = new Map<string, TimelineEntry>();
  for (const e of a) {
    const had = by.get(e.key);
    if (!had || e.at >= had.at) by.set(e.key, e);
  }
  for (const e of b) {
    const had = by.get(e.key);
    if (!had || e.at >= had.at) by.set(e.key, e);
  }
  return [...by.values()].sort(byNewest).slice(0, TIMELINE_MAX);
}

/** Two versions of one record (local `a`, pulled `b`) as one: ADR 0180 point 2. */
export function mergeCharacter(a: CharacterItem, b: CharacterItem): CharacterItem {
  const snapB = b.snap.at >= a.snap.at;
  return {
    name: snapB ? b.name : a.name,
    snap: snapB ? b.snap : a.snap,
    notes: b.notes.at >= a.notes.at ? b.notes : a.notes,
    timeline: mergeTimeline(a.timeline, b.timeline),
  };
}

// --------------------------------------------------------------- timeline

/** The local date `YYYY-MM-DD` of `ms`. */
export function localDay(ms: number): string {
  const d = new Date(ms);
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const SHORT: Readonly<Record<Ability, string>> = { str: 'Str', int: 'Int', wis: 'Wis', dex: 'Dex', con: 'Con', wil: 'Wil', per: 'Per' };
const LONG: Readonly<Record<Ability, string>> = {
  str: 'Strength',
  int: 'Intelligence',
  wis: 'Wisdom',
  dex: 'Dexterity',
  con: 'Constitution',
  wil: 'Willpower',
  per: 'Perception',
};

/** The snapshot's age view (index 0–6, modifiers), or null without an age or a known race. */
export function snapshotAge(s: CharacterSnapshot): ReturnType<typeof ageAt> | null {
  const factor = ageFactor(s.race ?? null, s.subrace ?? null);
  if (!s.age || factor === null) return null;
  return ageAt(ageInYears(s.age.years, s.age.months, s.age.days), factor);
}

/** TRAINED (spec §5): round(%G − the unrounded age modifier), per ability; null without %G or an age. */
export function trainedOf(s: CharacterSnapshot): Stats | null {
  const g = s.stats?.current;
  const age = snapshotAge(s);
  if (!g || !age) return null;
  const out = {} as Stats;
  for (const a of ABILITIES) out[a] = Math.round(g[a] - age.abilities[a]);
  return out;
}

const sameStats = (a: Stats, b: Stats): boolean => ABILITIES.every((k) => a[k] === b[k]);
const fold = (s: string): string => s.toLowerCase();

/** "the Orc Sleeping Warrens", but "The Prancing Pony" and "a camp" as they are. */
function placeWords(room: string, area?: string): string {
  const named = /^(?:the|a|an) /i.test(room) ? room : `the ${room}`;
  return area ? `${named}, ${area}` : named;
}

/**
 * The entries a snapshot write adds (spec §2 "Timeline"), comparing `next`
 * with the snapshot before it (`prev`, null for a new record). `rent`: the
 * write is a rent's.
 */
export function deriveTimeline(prev: CharacterSnapshot | null, next: CharacterSnapshot, o: { rent?: boolean } = {}): TimelineEntry[] {
  const at = next.at;
  const day = localDay(at);
  const out: TimelineEntry[] = [];
  const add = (kind: TimelineKind, key: string, text: string): void => void out.push({ key, at, kind, text: text.slice(0, TEXT_MAX) });
  if (!prev) {
    const parts = ['First seen by MUME Cockpit'];
    if (next.level !== undefined) parts.push(`level ${next.level}`);
    if (next.age) parts.push(`${next.age.years} years old`);
    add('first', 'first', parts.join(', '));
  } else {
    if (prev.level !== undefined && next.level !== undefined && next.level > prev.level) add('level', `level:${next.level}`, `Reached level ${next.level}`);
    const pa = snapshotAge(prev);
    const na = snapshotAge(next);
    if (pa && na && na.index > pa.index) add('phase', `phase:${na.index + 1}`, `Entered the ${AGE_NAMES[na.index]} age`);
    if (prev.citizen && next.citizen) {
      const was = new Set(prev.citizen.map(fold));
      const now = new Set(next.citizen.map(fold));
      for (const t of next.citizen) if (!was.has(fold(t))) add('citizen', `citizen:+${fold(t)}:${day}`, `Became a citizen of ${t}`);
      for (const t of prev.citizen) if (!now.has(fold(t))) add('citizen', `citizen:-${fold(t)}:${day}`, `No longer welcome in ${t}`);
    }
    const pb = prev.stats?.rerolled;
    const nb = next.stats?.rerolled;
    const baseMoved = !!prev.stats?.base && !!next.stats?.base && !sameStats(prev.stats.base, next.stats.base);
    const rerolled = !!pb && !!nb && !sameStats(pb, nb) && !baseMoved;
    if (rerolled) {
      const moved = ABILITIES.filter((a) => pb[a] !== nb[a]).map((a) => `${SHORT[a]} ${pb[a]}→${nb[a]}`);
      add('reroll', `reroll:${day}`, `Rerolled: ${moved.join(', ')}`);
    }
    // Trained: only while %b stands still (a reroll explains its own change), and only up.
    const pt = trainedOf(prev);
    const nt = trainedOf(next);
    const sameRerolled = !pb || !nb || sameStats(pb, nb);
    if (pt && nt && sameRerolled) {
      for (const a of ABILITIES) if (nt[a] >= pt[a] + 1) add('trained', `trained:${a}:${nt[a]}`, `${LONG[a]} trained up to ${nt[a]}`);
    }
    if (prev.warFame && next.warFame && prev.warFame.words !== next.warFame.words) {
      const wp = next.warFame.wp !== undefined ? ` (${next.warFame.wp} wp)` : '';
      add('fame', `fame:${next.warFame.words}`, `War fame: “${next.warFame.words}”${wp}`);
    }
    if (prev.alignment && next.alignment && prev.alignment !== next.alignment) add('alignment', `alignment:${next.alignment}`, `Alignment: ${next.alignment}`);
  }
  if (o.rent && next.rent) {
    const r = next.rent;
    add('rent', `rent:${day}`, `${r.camp ? 'Camped at' : 'Rented at'} ${placeWords(r.room, r.area)}`);
  }
  return out;
}

/** `prev` with what `next` says (a field `next` lacks is kept), at `next.at`. */
export function mergeSnapshot(prev: CharacterSnapshot, next: CharacterSnapshot): CharacterSnapshot {
  const out: Record<string, unknown> = { ...prev };
  for (const [k, v] of Object.entries(next)) if (v !== undefined) out[k] = v;
  if (prev.stats && next.stats) out.stats = { ...prev.stats, ...next.stats };
  if (prev.played && next.played) out.played = { ...prev.played, ...next.played };
  return out as unknown as CharacterSnapshot;
}

/**
 * The record after a snapshot write: a new one (with `first`) when there
 * is none, else the snapshot merged over the one before and the derived
 * entries added. Notes are never touched.
 */
export function withSnapshot(cur: CharacterItem | null, name: string, snap: CharacterSnapshot, o: { rent?: boolean } = {}): CharacterItem {
  const prev = cur?.snap ?? null;
  const merged = prev ? mergeSnapshot(prev, snap) : snap;
  return {
    name,
    snap: merged,
    notes: cur?.notes ?? { text: '', at: 0 },
    timeline: mergeTimeline(cur?.timeline ?? [], deriveTimeline(prev, merged, o)),
  };
}

// ------------------------------------------------------- MUME's words

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 0–999 in English words as MUME writes them ("ninety-five", "one hundred two"); larger as digits. */
export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return UNITS[n]!;
  if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${UNITS[n % 10]}` : '');
  return `${UNITS[Math.floor(n / 100)]} hundred` + (n % 100 ? ` ${numberWords(n % 100)}` : '');
}

/** %h's words from its numbers: "four feet eleven", "five feet". */
export function heightWords(h: { feet: number; inches: number }): string {
  return `${numberWords(h.feet)} ${h.feet === 1 ? 'foot' : 'feet'}${h.inches ? ` ${numberWords(h.inches)}` : ''}`;
}

/** %W's words from its numbers: "eight stone and five pounds", "eight stone", "ninety pounds". */
export function weightWords(w: { stone: number; pounds: number }): string {
  const lb = `${numberWords(w.pounds)} pound${w.pounds === 1 ? '' : 's'}`;
  if (w.stone === 0) return lb;
  return w.pounds ? `${numberWords(w.stone)} stone and ${lb}` : `${numberWords(w.stone)} stone`;
}

// --------------------------------------------------------------- rent

/** A rent's price and how long the money lasts, as the lines gave them. */
export interface RentQuote {
  perDay: Purse;
  lasts?: string;
  camp?: true;
  /** Who quoted it (the keeper's words as the line starts), null for a camp. */
  keeper: string | null;
}

const COST_LINE = /^(.+?) tells you 'It will cost you (.+) per day\.'$/;
const CAMP_COST_LINE = /^Renting will cost you (.+) per day\.$/;
const LASTS_LINE = /^You have enough money for (.+?)[.!]$/;
const CAMP_LASTS_LINE = /^You will be able to rent for (.+?)\.$/;
const STORED_LINE = /^(.+?) stores your (?:equipment|stuff) /;
const CAMP_DONE_LINE = /^You finish building your camp and crawl into your tent to rest\.$/;

/** A price: "16 gold coins, 5 silver pennies, and 50 copper pennies", or "no money". */
export function rentPrice(words: string): Purse | null {
  if (words === 'no money') return { gold: 0, silver: 0, copper: 0 };
  return purseOf(words);
}

/** What a rent line is. */
export type RentLine =
  | { kind: 'cost'; perDay: Purse; keeper: string | null; camp: boolean }
  | { kind: 'lasts'; words: string }
  | { kind: 'stored'; keeper: string }
  | { kind: 'campDone' };

/** One line (ANSI or not) read as a rent line, or null. */
export function parseRentLine(text: string): RentLine | null {
  const t = stripAnsi(text).trim();
  let m = COST_LINE.exec(t);
  if (m) {
    const perDay = rentPrice(m[2]!);
    return perDay ? { kind: 'cost', perDay, keeper: m[1]!, camp: false } : null;
  }
  m = CAMP_COST_LINE.exec(t);
  if (m) {
    const perDay = rentPrice(m[1]!);
    return perDay ? { kind: 'cost', perDay, keeper: null, camp: true } : null;
  }
  m = LASTS_LINE.exec(t) ?? CAMP_LASTS_LINE.exec(t);
  if (m) return { kind: 'lasts', words: m[1]! };
  m = STORED_LINE.exec(t);
  if (m) return { kind: 'stored', keeper: m[1]! };
  if (CAMP_DONE_LINE.test(t)) return { kind: 'campDone' };
  return null;
}

/**
 * Reads the rent lines in order: a quote, then the keeper storing your
 * things (the same keeper) or a camp finished, is a rent. A prompt drops a
 * quote (`offer`).
 */
export class RentReader {
  private quote: RentQuote | null = null;

  /** A line; the rent when this line completed one. */
  line(text: string, prompt = false): RentQuote | null {
    if (prompt) {
      this.quote = null;
      return null;
    }
    const r = parseRentLine(text);
    if (!r) return null;
    if (r.kind === 'cost') {
      this.quote = { perDay: r.perDay, keeper: r.keeper, ...(r.camp ? { camp: true as const } : {}) };
      return null;
    }
    const q = this.quote;
    if (!q) return null;
    if (r.kind === 'lasts') {
      if (q.lasts === undefined) q.lasts = r.words;
      return null;
    }
    if ((r.kind === 'stored' && q.keeper !== null && fold(r.keeper) === fold(q.keeper)) || (r.kind === 'campDone' && q.camp)) {
      this.quote = null;
      return q;
    }
    return null;
  }

  reset(): void {
    this.quote = null;
  }
}

// ------------------------------------------------------------- played

const PLAYED_LINE = /^You have played (.+?) \(real time\)\./;

/** A plain `info`'s "You have played 2 months, 8 days, and 20 hours (real time). …": the words, or null. */
export function parsePlayedLine(text: string): string | null {
  const m = PLAYED_LINE.exec(stripAnsi(text).trim());
  return m ? m[1]! : null;
}

// --------------------------------------------------------- the snapshot

/** What a snapshot is made from (plain values: `CharacterCollector` takes them from the game). */
export interface SnapshotInput {
  at: number;
  fullname: string | null;
  statusVars: ReadonlyMap<string, unknown>;
  /** Char.Vitals' xp and tp. */
  xp: number | null;
  tp: number | null;
  sex: Sex | null;
  answer: InfoAnswer | null;
  login: (LoginAnswer & { at: number }) | null;
  played: CharacterSnapshot['played'] | null;
  room: CharacterSnapshot['room'] | null;
  rent: CharacterSnapshot['rent'] | null;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, TEXT_MAX) : null);
const whole = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);

/** The snapshot of what is known now (nothing invented: an unknown value is left out). */
export function buildSnapshot(i: SnapshotInput): CharacterSnapshot {
  const s: CharacterSnapshot = { at: i.at };
  const a = i.answer;
  const sv = i.statusVars;
  const fullname = str(i.fullname) ?? str(sv.get('fullname'));
  if (fullname) s.fullname = fullname;
  const race = str(sv.get('race'));
  const subrace = str(sv.get('subrace'));
  const subclass = str(sv.get('subclass'));
  if (race) s.race = race;
  if (subrace) s.subrace = subrace;
  if (subclass) s.subclass = subclass;
  if (i.sex) s.sex = i.sex;
  const level = a?.level ?? (i.xp !== null ? levelOf(i.xp, i.tp, race) : null) ?? whole(sv.get('level'));
  if (level !== null && level >= 0) s.level = level;
  if (a && a.years !== null && a.months !== null && a.days !== null) s.age = { years: a.years, months: a.months, days: a.days };
  const stats: NonNullable<CharacterSnapshot['stats']> = {};
  if (i.login?.base) stats.base = { ...i.login.base };
  if (i.login?.rerolled) stats.rerolled = { ...i.login.rerolled };
  if (a && ABILITIES.every((k) => a.abilities[k].unaffected !== null)) {
    const g = {} as Stats;
    for (const k of ABILITIES) g[k] = a.abilities[k].unaffected!;
    stats.current = g;
  }
  if (Object.keys(stats).length) s.stats = stats;
  if (i.xp !== null) s.xp = i.xp;
  if (i.tp !== null) s.tp = i.tp;
  if (i.xp !== null && i.tp !== null) {
    const nextXp = whole(sv.get('next-level-xp'));
    const nextTp = whole(sv.get('next-level-tp'));
    const xp = nextXp !== null ? Math.max(0, nextXp - i.xp) : xpToNextLevel(i.xp, s.level);
    const tpAt = nextTp ?? (s.level !== undefined ? tpForLevel(s.level + 1, race) : null);
    if (xp !== null && tpAt !== null) s.toNext = { xp, tp: Math.max(0, tpAt - i.tp) };
  }
  if (a?.height) s.height = heightWords(a.height);
  if (a?.weight) s.weight = weightWords(a.weight);
  if (a?.alignment) s.alignment = a.alignment.slice(0, TEXT_MAX);
  if (a?.citizen) {
    const towns = a.citizen.split(/\s+/).filter(Boolean).slice(0, CITIZEN_MAX);
    if (towns.length) s.citizen = towns;
  }
  if (a?.purse) s.purse = { ...a.purse };
  if (a?.warFame) s.warFame = { words: a.warFame.word, wp: a.warFame.points };
  const hours = i.login?.playedHours ?? null;
  if (i.played?.text || hours !== null) {
    const at = Math.max(i.played?.text ? i.played.at : 0, hours !== null ? i.login!.at : 0);
    s.played = { ...(hours !== null ? { hours } : {}), ...(i.played?.text ? { text: i.played.text } : {}), at };
  }
  if (i.room) s.room = { ...i.room };
  if (i.rent) s.rent = { ...i.rent };
  return s;
}

/** The recorded fields, for "did a recorded field change" (no times, no room). */
export function snapshotSignature(s: CharacterSnapshot): string {
  const { at: _at, room: _room, played, rent, ...rest } = s;
  return JSON.stringify([rest, played ? { hours: played.hours, text: played.text } : null, rent ? { ...rent, at: 0 } : null]);
}

// ------------------------------------------------------------ collector

/** Where the records are kept (src/characters/store.ts). */
export interface CharacterStorePort {
  get(key: string): Promise<CharacterItem | null>;
  /** Reads the record, applies `fn` and writes the result, in one transaction. */
  update(key: string, fn: (cur: CharacterItem | null) => CharacterItem): Promise<CharacterItem | null>;
}

/** What the collector reads of the game state (src/gmcp/state.ts `GameState`). */
export interface CollectorGame {
  readonly char: {
    readonly name: string | null;
    readonly fullname: string | null;
    readonly statusVars: ReadonlyMap<string, unknown>;
    readonly vitals: ReadonlyMap<string, unknown>;
  };
  readonly info: {
    readonly answer: InfoAnswer | null;
    readonly complete: boolean;
    readonly login: (LoginAnswer & { at: number }) | null;
  };
  readonly sex: Sex | null;
  subscribe(fn: (part: string) => void): () => void;
  seedSex(name: string, sex: Sex): void;
}

/** One write per this at most (spec §2). */
export const WRITE_GAP_MS = 2000;
/** A changed field after the first snapshot is written no more often. */
export const CHANGE_GAP_MS = 5 * 60_000;

export interface CharacterCollectorOptions {
  bus: Bus;
  game: CollectorGame;
  store: CharacterStorePort;
  /** Wall clock in ms (the snapshot's `at`). */
  now(): number;
  scheduler: Scheduler;
  /** Collecting is on (an account's space). */
  enabled(): boolean;
  /** A record was written (tests). */
  written?(item: CharacterItem): void;
}

interface Draft {
  name: string;
  snap: CharacterSnapshot;
}

export class CharacterCollector {
  private readonly offs: (() => void)[] = [];
  private live = false;
  private replay = false;
  private name: string | null = null;
  private draft: Draft | null = null;
  private room: CharacterSnapshot['room'] | null = null;
  private played: CharacterSnapshot['played'] | null = null;
  private rent: CharacterSnapshot['rent'] | null = null;
  private readonly rentReader = new RentReader();
  /** The character's first snapshot of this connection has been written (or is due). */
  private firstDue = false;
  /** When the last write was made (wall clock); -∞ before any. */
  private lastWriteAt = Number.NEGATIVE_INFINITY;
  /** The signature of the last snapshot written. */
  private lastSig: string | null = null;
  /** The next write includes a rent. */
  private rentDue = false;
  private timer: unknown = null;
  private timerAt: number | null = null;
  /** Writes run one after the other. */
  private chain: Promise<unknown> = Promise.resolve();
  private disposed = false;

  constructor(private readonly o: CharacterCollectorOptions) {
    const { bus, game } = o;
    this.offs.push(
      bus.on('conn.state', (s) => {
        if (s.state === 'connecting') this.newConnection();
        if (s.state === 'playing') {
          this.replay = s.replay === true;
          this.live = !this.replay;
          this.refresh();
        } else if (s.state === 'disconnected') {
          // The game state was reset before this: the draft holds the last of it.
          this.flush();
          this.live = false;
        }
      }),
      bus.on('gmcp', (m) => {
        if (!this.collecting() || gmcpKey(m) !== 'room.info') return;
        const d = m.data as { name?: unknown; area?: unknown; id?: unknown } | null | undefined;
        const name = str(d?.name);
        if (!name) return;
        const area = str(d?.area);
        const id = whole(d?.id);
        this.room = { name, ...(area ? { area } : {}), ...(id !== null ? { id } : {}), at: this.o.now() };
        this.refresh();
      }),
      bus.on('text.line', (l: Line) => this.line(l)),
      bus.on('cmd.sent', (c) => {
        if (c.replay || !this.collecting()) return;
        if (/^\s*quit\s*$/i.test(c.text)) this.flush();
      }),
      game.subscribe((part) => {
        if (part === 'char' || part === 'info') this.refresh();
      }),
    );
  }

  dispose(): void {
    this.disposed = true;
    for (const off of this.offs.splice(0)) off();
    this.clearTimer();
  }

  /** Resolves when every write started so far has ended (tests, Exit). */
  settled(): Promise<void> {
    return this.chain.then(() => undefined);
  }

  private collecting(): boolean {
    return this.live && !this.replay && this.o.enabled();
  }

  private newConnection(): void {
    this.flush();
    this.clearTimer();
    this.live = this.replay = false;
    this.name = null;
    this.draft = null;
    this.forgetCharacter();
  }

  private forgetCharacter(): void {
    this.room = this.played = this.rent = null;
    this.rentReader.reset();
    this.firstDue = false;
    this.rentDue = false;
    this.lastWriteAt = Number.NEGATIVE_INFINITY;
    this.lastSig = null;
  }

  private line(l: Line): void {
    if (!this.collecting() || this.name === null) return;
    const text = l.text;
    if (text.startsWith('You have played ')) {
      const words = parsePlayedLine(text);
      if (words) {
        this.played = { ...(this.played ?? {}), text: words, at: this.o.now() };
        this.refresh();
      }
      return;
    }
    const q = this.rentReader.line(text, l.prompt);
    if (!q) return;
    const room = this.room;
    const perDay = q.perDay;
    this.rent = {
      room: room?.name ?? 'an unknown room',
      ...(room?.area ? { area: room.area } : {}),
      perDay,
      ...(q.lasts ? { lasts: q.lasts } : {}),
      ...(q.camp ? { camp: true as const } : {}),
      at: this.o.now(),
    };
    this.rentDue = true;
    this.refresh();
    this.schedule(this.o.now());
  }

  /** The game state changed: the draft follows; a write when one is due. */
  private refresh(): void {
    if (this.disposed || !this.collecting()) return;
    const g = this.o.game;
    const name = g.char.name;
    // A reset (a lost connection, a new one) keeps the last draft for the flush.
    if (name === null) return;
    if (this.name !== null && characterKey(this.name) !== characterKey(name)) {
      // Another character: the one left is written now.
      this.flush();
      this.forgetCharacter();
    }
    if (this.name === null || characterKey(this.name) !== characterKey(name)) {
      this.name = name;
      this.seedSex(name);
    }
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const snap = buildSnapshot({
      at: this.o.now(),
      fullname: g.char.fullname,
      statusVars: g.char.statusVars,
      xp: num(g.char.vitals.get('xp')),
      tp: num(g.char.vitals.get('tp')),
      sex: g.sex,
      answer: g.info.answer,
      login: g.info.login,
      played: this.played,
      room: this.room,
      rent: this.rent,
    });
    this.draft = { name, snap };
    const now = this.o.now();
    if (!this.firstDue) {
      if (g.info.complete) {
        this.firstDue = true;
        this.schedule(now);
      }
      return;
    }
    if (this.lastSig !== null && snapshotSignature(snap) !== this.lastSig) this.schedule(Math.max(now, this.lastWriteAt + CHANGE_GAP_MS));
  }

  /** The record's sex seeds the game's, when it knows none (ADR 0180 point 8). */
  private seedSex(name: string): void {
    if (this.o.game.sex !== null) return;
    void this.o.store
      .get(characterKey(name))
      .then((rec) => {
        const sex = rec?.snap.sex;
        if (sex && this.name === name) this.o.game.seedSex(name, sex);
      })
      .catch(() => {});
  }

  /** A write at `at` (wall clock) or later: no sooner than `WRITE_GAP_MS` after the last; an earlier one wins. */
  private schedule(at: number): void {
    const when = Math.max(at, this.lastWriteAt + WRITE_GAP_MS);
    if (this.timerAt !== null && this.timerAt <= when) return;
    this.clearTimer();
    this.timerAt = when;
    this.timer = this.o.scheduler.set(
      () => {
        this.timer = this.timerAt = null;
        this.write();
      },
      Math.max(0, when - this.o.now()),
    );
  }

  /** Writes the draft now (quit, a lost connection, another character); the next change makes a new one. */
  private flush(): void {
    this.clearTimer();
    if (this.draft && this.o.enabled() && !this.replay) this.write();
    this.draft = null;
  }

  private write(): void {
    const d = this.draft;
    if (!d) return;
    const rent = this.rentDue;
    this.rentDue = false;
    this.firstDue = true;
    this.lastWriteAt = this.o.now();
    this.lastSig = snapshotSignature(d.snap);
    const key = characterKey(d.name);
    this.chain = this.chain
      .then(() => this.o.store.update(key, (cur) => withSnapshot(cur, d.name, d.snap, { rent })))
      .then((item) => {
        if (item) this.o.written?.(item);
      })
      .catch(() => {});
  }

  private clearTimer(): void {
    if (this.timerAt === null) return;
    this.o.scheduler.clear(this.timer);
    this.timer = this.timerAt = null;
  }
}
