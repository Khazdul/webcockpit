// What the Characters pages show of a record (stage 84 §4–§5, ADR 0180):
// the overview's slips and the character page's sections, as plain words
// and numbers. Pure TS, no DOM: the pages (src/chrome/frames/characters.tsx)
// draw them, the unit tests hold them.
//
// - Nothing here is live: every value is the snapshot's, and a missing one
//   is "—" (never invented).
// - The order is the level, highest first (no level: last), then the name.
// - TRAINED is what training moved: %G − the unrounded age modifier −
//   REROLLED (BASE without a reroll), rounded to a whole point, signed,
//   "·" for 0. Training moves fractions but %G is rounded, so a decimal
//   would claim a precision the game does not give (owner, 2026-12-01).
//   AGE is the modifier with one decimal, "·" for 0.
// - The citizen names are `%c`'s words, as the Character pane shows them
//   ("GoblinTown"), joined with " · ".

import { ABILITIES, AGE_NAMES, type Ability } from '../gmcp/age';
import { type CharacterItem, type CharacterSnapshot, type Purse, snapshotAge } from '../gmcp/character-record';
import { tpForLevel, xpForLevel } from '../gmcp/levels';
import { raceLine } from '../gmcp/race';

export const NONE = '—';
const MINUS = '−';

export const ABILITY_SHORT: Readonly<Record<Ability, string>> = { str: 'Str', int: 'Int', wis: 'Wis', dex: 'Dex', con: 'Con', wil: 'Wil', per: 'Per' };
export const ABILITY_LONG: Readonly<Record<Ability, string>> = {
  str: 'Strength',
  int: 'Intelligence',
  wis: 'Wisdom',
  dex: 'Dexterity',
  con: 'Constitution',
  wil: 'Willpower',
  per: 'Perception',
};

/** Level, highest first (none: last); then the name. */
export function orderCharacters(items: readonly CharacterItem[]): CharacterItem[] {
  return [...items].sort((a, b) => (b.snap.level ?? -1) - (a.snap.level ?? -1) || a.name.localeCompare(b.name, 'en'));
}

// ------------------------------------------------------------ words

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number): string => String(n).padStart(2, '0');

/** "29 Nov" (local). */
export function dayWords(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "As of 29 Nov 16:57" (local). */
export function asOfWords(ms: number): string {
  const d = new Date(ms);
  return `As of ${dayWords(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

const startOfDay = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0);

/** How long ago, for the slip: "12 min ago", "1 h ago", "yesterday", "3 days ago", then the date "19 Nov". */
export function agoWords(at: number, now: number): string {
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 20) return `${h} h ago`;
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86_400_000);
  if (days <= 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return dayWords(at);
}

/** 82,669,258. */
export const grouped = (n: number): string => n.toLocaleString('en-US');

/** `+2`, `−1`, `±0` with `digits` decimals. */
export function signed(v: number, digits = 0): string {
  const r = Number(Math.abs(v).toFixed(digits));
  return `${r === 0 ? '±' : v > 0 ? '+' : MINUS}${r.toFixed(digits)}`;
}

export type Dir = 'up' | 'down' | '';
const dirOf = (v: number, digits: number): Dir => {
  const r = Number(v.toFixed(digits));
  return r > 0 ? 'up' : r < 0 ? 'down' : '';
};

/** "Tarkhnarb orc", or null without a race. */
export function raceOf(s: CharacterSnapshot): string | null {
  return raceLine(s.race ?? null, s.subrace ?? null);
}

// ------------------------------------------------------------ the age

export interface AgeSection {
  years: number;
  months: number;
  days: number;
  /** "2nd age", or "" when the race's brackets are not known. */
  phase: string;
  /** "3rd at 64", or "". */
  next: string;
  /** 0–6, or -1 when not known. */
  index: number;
  /** 0–1 into the current age (the marker on its cell). */
  into: number;
  /** POINTS and REGEN for HP, MANA, MOVES; null without a known race. */
  mods: { points: { text: string; dir: Dir }[]; regen: { text: string; dir: Dir }[] } | null;
}

export function ageSection(s: CharacterSnapshot): AgeSection | null {
  if (!s.age) return null;
  const at = snapshotAge(s);
  const out: AgeSection = { ...s.age, phase: '', next: '', index: -1, into: 0, mods: null };
  if (!at) return out;
  out.phase = `${AGE_NAMES[at.index]} age`;
  if (at.next) out.next = `${AGE_NAMES[at.next.index]} at ${at.next.year}`;
  out.index = at.index;
  out.into = Math.max(0, Math.min(1, at.position * 7 - at.index));
  const row = (m: Record<'hp' | 'mana' | 'mp', number>, d: number): { text: string; dir: Dir }[] =>
    (['hp', 'mana', 'mp'] as const).map((k) => ({ text: signed(m[k], d), dir: dirOf(m[k], d) }));
  out.mods = { points: row(at.points, 0), regen: row(at.regen, 1) };
  return out;
}

/** "58, 2nd age", "58" without the race's brackets, or null without an age. */
export function ageShort(s: CharacterSnapshot): string | null {
  const a = ageSection(s);
  if (!a) return null;
  return a.phase ? `${a.years}, ${a.phase}` : String(a.years);
}

// ------------------------------------------------------------ the stats

export interface StatRow {
  key: Ability;
  label: string;
  base: string;
  rerolled: string;
  trained: string;
  age: string;
  current: string;
  /** REROLLED differs from BASE; TRAINED from REROLLED: a little brighter. */
  rerolledMoved: boolean;
  trainedMoved: boolean;
}

/** One decimal, "·" for 0: "+1.0", "+0.3", "−0.5". */
export function ageMod(v: number): string {
  return Math.abs(v) < 0.05 ? '·' : signed(v, 1);
}


/** Whole points, "·" for 0: "+2", "−1". */
export function trainedMod(v: number): string {
  return v === 0 ? '·' : signed(v);
}

export function statRows(s: CharacterSnapshot): StatRow[] {
  const b = s.stats?.base;
  const r = s.stats?.rerolled;
  const g = s.stats?.current;
  const ref = r ?? b;
  /** %G less age less REROLLED (BASE), whole points (never −0); null without them. */
  const trained = (k: Ability): number | null => (g && age && ref ? Math.round(g[k] - age.abilities[k] - ref[k]) || 0 : null);
  const age = snapshotAge(s);
  const num = (st: Record<Ability, number> | null | undefined, k: Ability): string => (st ? String(st[k]) : NONE);
  return ABILITIES.map((k) => ({
    key: k,
    label: ABILITY_SHORT[k],
    base: num(b, k),
    rerolled: num(r, k),
    trained: trained(k) === null ? NONE : trainedMod(trained(k)!),
    age: age ? ageMod(age.abilities[k]) : NONE,
    current: num(g, k),
    rerolledMoved: !!b && !!r && b[k] !== r[k],
    trainedMoved: !!trained(k),
  }));
}

/** The slip's ruled strip: %G per ability, "—" without it. */
export function stripOf(s: CharacterSnapshot): { key: Ability; label: string; title: string; value: string }[] {
  const g = s.stats?.current;
  return ABILITIES.map((k) => ({ key: k, label: ABILITY_SHORT[k], title: ABILITY_LONG[k], value: g ? String(g[k]) : NONE }));
}

// ------------------------------------------------------------ the level ring

/** The ring's arcs, 0–1: xp through the level (gold) and tp toward the next (teal); null without a level. */
export function ringOf(s: CharacterSnapshot): { level: number; xp: number; tp: number; tip: string } | null {
  if (s.level === undefined) return null;
  const lv = s.level;
  const clamp = (x: number): number => Math.max(0, Math.min(1, x));
  let xp = 0;
  let tp = 0;
  if (lv >= 100) xp = tp = 1;
  else {
    const xlo = xpForLevel(lv);
    const xhi = xpForLevel(lv + 1);
    if (s.toNext && xhi > xlo) xp = clamp(1 - s.toNext.xp / (xhi - xlo));
    else if (s.xp !== undefined && xhi > xlo) xp = clamp((s.xp - xlo) / (xhi - xlo));
    const tlo = tpForLevel(lv, s.race);
    const thi = tpForLevel(lv + 1, s.race);
    if (s.toNext && thi > tlo) tp = clamp(1 - s.toNext.tp / (thi - tlo));
    else if (s.tp !== undefined && thi > tlo) tp = clamp((s.tp - tlo) / (thi - tlo));
  }
  const parts = [`Level ${lv}`];
  if (s.toNext) parts.push(`${grouped(s.toNext.xp)} xp and ${grouped(s.toNext.tp)} tp to the next`);
  return { level: lv, xp, tp, tip: parts.join(': ') };
}

// ------------------------------------------------------------ life and whereabouts

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** MUME's number words back to a number ("ninety-five", "one hundred two"); null when they are not one. */
export function wordsNumber(w: string): number | null {
  const parts = w.trim().toLowerCase().split(/[\s-]+/).filter((x) => x !== 'and');
  if (parts.length === 0) return null;
  let n = 0;
  let cur = 0;
  for (const p of parts) {
    const u = UNITS.indexOf(p);
    const t = TENS.indexOf(p);
    if (u >= 0) cur += u;
    else if (t >= 2) cur += t * 10;
    else if (p === 'hundred') cur = (cur || 1) * 100;
    else if (/^\d+$/.test(p)) cur += Number(p);
    else return null;
  }
  n += cur;
  return n;
}

/** "four feet eleven" → 4′11″; anything else as it is. */
export function heightShort(w: string): string {
  const m = /^(.+?) (?:feet|foot)(?: (.+))?$/.exec(w.trim());
  const ft = m ? wordsNumber(m[1]!) : null;
  const inch = m?.[2] ? wordsNumber(m[2]) : 0;
  return ft !== null && inch !== null ? `${ft}′${inch}″` : w;
}

/** "eight stone and five pounds" → 8 st 5 lb; "ninety pounds" → 90 lb; anything else as it is. */
export function weightShort(w: string): string {
  const t = w.trim();
  const m = /^(?:(.+?) stone)?(?:(?: and)? ?(.+?) pounds?)?$/.exec(t);
  if (!m || (!m[1] && !m[2])) return w;
  const st = m[1] ? wordsNumber(m[1]) : 0;
  const lb = m[2] ? wordsNumber(m[2]) : 0;
  if (st === null || lb === null) return w;
  const out: string[] = [];
  if (st) out.push(`${st} st`);
  if (lb || !st) out.push(`${lb} lb`);
  return out.join(' ');
}

/** An alignment that reads as evil (reddish on the page). */
export const isEvil = (a: string): boolean => /\b(evil|evilness|corrupt|corrupted|wicked|malicious|morgoth|sauron|dark)\b/i.test(a);

export type LeadValue = { kind: 'text'; text: string } | { kind: 'purse'; purse: Purse } | { kind: 'none' };

export interface Lead {
  key: string;
  label: string;
  value: LeadValue;
  /** The alignment row: italic, `evil` reddish. */
  tone?: 'align' | 'evil';
  /** Money lasts days or weeks only. */
  warn?: boolean;
  /** A tooltip (Played: the hours of %P beside MUME's words). */
  title?: string;
}

const text = (t: string | null | undefined): LeadValue => (t ? { kind: 'text', text: t } : { kind: 'none' });

export function lifeLeads(s: CharacterSnapshot): Lead[] {
  const hw = s.height || s.weight ? [s.height ? heightShort(s.height) : NONE, s.weight ? weightShort(s.weight) : NONE].join(' · ') : null;
  // Played (the owner, 2026-11-29): MUME's words when known, else %P's hours; never one converted into the other.
  const hours = s.played?.hours !== undefined ? `${grouped(s.played.hours)} hours` : null;
  const played = s.played?.text ?? hours;
  const fame = s.warFame ? (s.warFame.wp !== undefined ? `${s.warFame.words} · ${s.warFame.wp} wp` : s.warFame.words) : null;
  return [
    { key: 'alignment', label: 'Alignment', value: text(s.alignment), tone: s.alignment && isEvil(s.alignment) ? 'evil' : 'align' },
    { key: 'purse', label: 'Purse', value: s.purse ? { kind: 'purse', purse: s.purse } : { kind: 'none' } },
    { key: 'citizen', label: 'Citizen', value: text(s.citizen?.join(' · ')) },
    { key: 'size', label: 'Height · weight', value: text(hw) },
    { key: 'played', label: 'Played', value: text(played), ...(s.played?.text && hours ? { title: hours } : {}) },
    { key: 'xp', label: 'Experience', value: text(s.xp !== undefined ? grouped(s.xp) : null) },
    { key: 'tp', label: 'Travel points', value: text(s.tp !== undefined ? grouped(s.tp) : null) },
    { key: 'fame', label: 'War fame', value: text(fame) },
  ];
}

export function whereLeads(s: CharacterSnapshot): Lead[] {
  const r = s.rent;
  const nothing = (p: Purse): boolean => p.gold === 0 && p.silver === 0 && p.copper === 0;
  return [
    { key: 'room', label: 'Last room', value: text(s.room?.name) },
    { key: 'area', label: 'Area', value: text(s.room?.area) },
    { key: 'rented', label: 'Rented at', value: text(r ? (r.camp ? `a camp, ${r.area ?? r.room}` : [r.room, r.area].filter(Boolean).join(', ')) : null) },
    { key: 'perday', label: 'Rent a day', value: r ? (nothing(r.perDay) ? { kind: 'text', text: 'nothing' } : { kind: 'purse', purse: r.perDay }) : { kind: 'none' } },
    { key: 'lasts', label: 'Money lasts', value: text(r?.lasts), warn: !!r?.lasts && /\b(day|days|week|weeks)\b/.test(r.lasts) && !/year|month/.test(r.lasts) },
  ];
}

// ------------------------------------------------------------ the head and the slip

/** "male Tarkhnarb orc · Champion" (what is known of it), or null. */
export function whoLine(s: CharacterSnapshot): string | null {
  const race = raceOf(s);
  const first = [s.sex, race].filter(Boolean).join(' ');
  const line = [first, s.subclass].filter(Boolean).join(' · ');
  return line || null;
}

export interface SlipView {
  key: string;
  name: string;
  level: string;
  /** "Tarkhnarb orc · 58, 2nd age" (what is known). */
  line: string;
  strip: ReturnType<typeof stripOf>;
  played: string;
  /** The last area, else the first citizenship, else "". */
  place: string;
}

export function slipView(it: CharacterItem, now: number): SlipView {
  const s = it.snap;
  return {
    key: it.name.toLowerCase(),
    name: it.name,
    level: s.level !== undefined ? String(s.level) : NONE,
    line: [raceOf(s), ageShort(s)].filter(Boolean).join(' · ') || NONE,
    strip: stripOf(s),
    played: `played ${agoWords(s.at, now)}`,
    place: s.room?.area ?? s.citizen?.[0] ?? '',
  };
}

/** The count's words: "1 character", "10 characters". */
export const countWords = (n: number): string => `${n} character${n === 1 ? '' : 's'}`;

/** The overview's foot: "122 runs in History · kept with your account". */
export function footWords(runs: number | null): string {
  return runs === null ? 'Kept with your account' : `${runs} run${runs === 1 ? '' : 's'} in History · kept with your account`;
}

/** The REMOVE question (spec §5). */
export function removeWords(name: string): string {
  return `Remove ${name} from your characters? The notes and the timeline go. Your runs stay in History. ${name} comes back if you play it again while logged in.`;
}

export const EMPTY_WORDS = 'Play a character while logged in and it shows up here.';
