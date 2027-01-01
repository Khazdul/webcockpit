// The player's own notes and pins on rooms as the account keeps them (stage
// 109 session 6a, ADR 0220): the sync kind `mapNotes`, one item for the
// account. Pure and small, no map: the sync reads it. The store is
// src/map/map-notes-store.ts; how a note finds its room is own-notes.ts
// `findRoom`.
//
//   MapNotesDoc   { notes, gone }: each uid is in one of them, once, both
//                 sorted by uid. A field this client does not know, of a
//                 note or of the whole, is kept, as is a pin it does not.
//   merge         by uid, the newest `at`; at the same `at` a note beats a
//                 deletion, and of two notes the greater as canonical JSON.
//                 That is a total order, so the merge is the same whoever
//                 merges, in any order and any number of times. It knows no
//                 clock and drops nothing.
//   limits        `NOTES_MAX` is asked before a new note is made, `tidyGone`
//                 runs when this device writes: neither is part of the
//                 merge (ADR 0220 says why).
//   `at`          `nextAt`: this device's clock, but always after the
//                 version it replaces. So a note from a clock that is years
//                 ahead can be changed and deleted by whoever has seen it.

import { canonicalJson } from '../core/canonical-json';
import type { RoomKey } from './own-notes';

export const MAP_NOTES_VERSION = 1;
/** The one record's key: in the store `mapNotes` and in the sync. */
export const MAP_NOTES_KEY = 'notes';
/** No new note is made here when there are so many. */
export const NOTES_MAX = 1000;
/** So many deletions are remembered, the newest. */
export const GONE_MAX = 1000;
const UID = /^[A-Za-z0-9_-]{1,64}$/;

export interface MapNote extends RoomKey {
  /** Random, base64url of 16 bytes. */
  uid: string;
  /** When it was last changed, ms (`nextAt`). */
  at: number;
  text: string;
  /** One of own-notes.ts `PINS`, or one of a newer client's. */
  pin: string;
  /** 0xRRGGBB. */
  color: number;
}
/** A deleted note: its uid and when. */
export type GoneNote = [uid: string, at: number];

export interface MapNotesDoc {
  notes: MapNote[];
  gone: GoneNote[];
}

export const emptyMapNotes = (): MapNotesDoc => ({ notes: [], gone: [] });

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) ? x + 0 : 0);
/** A time as a whole number from 0 up, or null. */
const timeOf = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? Math.min(Math.max(0, Math.floor(x)), Number.MAX_SAFE_INTEGER) : null);

function noteFields(x: unknown): MapNote | null {
  if (!isObj(x)) return null;
  const at = timeOf(x.at);
  if (typeof x.uid !== 'string' || !UID.test(x.uid) || at === null || typeof x.text !== 'string') return null;
  return {
    ...x,
    uid: x.uid,
    at,
    text: x.text,
    pin: typeof x.pin === 'string' && x.pin ? x.pin : 'note',
    color: num(x.color),
    server: num(x.server),
    hash: num(x.hash),
    name: typeof x.name === 'string' ? x.name : '',
    x: num(x.x),
    y: num(x.y),
    z: num(x.z),
  };
}

function goneFields(x: unknown): GoneNote | null {
  if (!Array.isArray(x)) return null;
  const at = timeOf(x[1]);
  return typeof x[0] === 'string' && UID.test(x[0]) && at !== null ? [x[0], at] : null;
}

/** What is known of one uid: the note, or that it is deleted. */
type Entry = { at: number; note: MapNote | null };

/** Whether `a` is to be kept over `b` (see the file header). */
function beats(a: Entry, b: Entry): boolean {
  if (a.at !== b.at) return a.at > b.at;
  if (!a.note || !b.note) return !!a.note && !b.note;
  return canonicalJson(a.note) > canonicalJson(b.note);
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The union of `docs`, by uid; the fields of the whole that are not known here by their greater value. */
function union(docs: readonly MapNotesDoc[]): MapNotesDoc {
  const by = new Map<string, Entry>();
  const rest = new Map<string, unknown>();
  const take = (uid: string, e: Entry): void => {
    const had = by.get(uid);
    if (!had || beats(e, had)) by.set(uid, e);
  };
  for (const { notes, gone, ...more } of docs) {
    for (const n of notes) take(n.uid, { at: n.at, note: n });
    for (const [uid, at] of gone) take(uid, { at, note: null });
    for (const [k, v] of Object.entries(more)) {
      if (v !== undefined && (!rest.has(k) || canonicalJson(v) > canonicalJson(rest.get(k)))) rest.set(k, v);
    }
  }
  const out = emptyMapNotes();
  for (const [uid, e] of [...by].sort((a, b) => byText(a[0], b[0]))) {
    if (e.note) out.notes.push(e.note);
    else out.gone.push([uid, e.at]);
  }
  return { ...Object.fromEntries(rest), ...out };
}

/**
 * A doc from anything, or null when it is not one. A note or a deletion
 * that cannot be read (no uid, no time, no text) makes the whole null: the
 * sync then leaves the account's item alone. `lenient` leaves it out
 * instead: what this device has stored.
 */
export function mapNotesFields(raw: unknown, o: { lenient?: boolean } = {}): MapNotesDoc | null {
  if (!isObj(raw)) return null;
  const { v: _v, notes: ns, gone: gs, ...more } = raw;
  if (!Array.isArray(ns) || !(Array.isArray(gs) || gs === undefined)) return null;
  const notes = ns.map(noteFields);
  const gone = (gs ?? []).map(goneFields);
  if (!o.lenient && (notes.includes(null) || gone.includes(null))) return null;
  return union([{ ...more, notes: notes.filter((n) => n !== null), gone: gone.filter((g) => g !== null) }]);
}

/** What is stored on this device; empty when nothing is, or nothing that can be read. */
export const parseMapNotes = (raw: unknown): MapNotesDoc => mapNotesFields(raw, { lenient: true }) ?? emptyMapNotes();

/** Two versions as one (see the file header). */
export const mergeMapNotes = (a: MapNotesDoc, b: MapNotesDoc): MapNotesDoc => union([a, b]);

/** The time of a change made now to what was last changed at `seen` (0: nothing). */
export const nextAt = (now: number, seen: number): number => Math.min(Math.max(timeOf(now) ?? 0, seen + 1), Number.MAX_SAFE_INTEGER);

/** `doc` with only the `GONE_MAX` newest deletions. By number, not by age: a clock a year ahead would forget them all. */
export function tidyGone(doc: MapNotesDoc): MapNotesDoc {
  if (doc.gone.length <= GONE_MAX) return doc;
  const gone = [...doc.gone]
    .sort((a, b) => b[1] - a[1] || byText(a[0], b[0]))
    .slice(0, GONE_MAX)
    .sort((a, b) => byText(a[0], b[0]));
  return { ...doc, gone };
}

/** Newest first: how the notes of one room are shown. */
export const newestFirst = (a: MapNote, b: MapNote): number => b.at - a.at || byText(a.uid, b.uid);

/** Whether two notes are on one room by what they say of it, without a map. */
export const sameRoom = (a: RoomKey, b: RoomKey): boolean =>
  a.server && b.server ? a.server === b.server : a.hash === b.hash && a.x === b.x && a.y === b.y && a.z === b.z;
