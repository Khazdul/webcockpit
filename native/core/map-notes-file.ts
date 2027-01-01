// The notes and pins on rooms that 0.2.0 kept in `map-notes.json` in the
// app's folder, taken once into the store the account carries
// (src/map/map-notes-store.ts; stage 109 session 7, ADR 0220).
//
// - A note's uid is a hash of its room and words and its time is 1, the oldest
//   there is. So the same file on two computers, or taken in twice, is the same
//   notes; and what has been changed or removed in the account since stands.
// - The file is one for the folder, not for an account. The one who is there at
//   the first start gets it (`taken.json`), and nobody else.
// - That it is in is also said in the space's own database: an account that is
//   logged out leaves the computer with its notes, and as long as the app does
//   not send them they would be gone. At its next login here they come again.
// - The file is not changed, and `map-notes.unread.json` not touched.

import { STORE, idbDone, idbRequest } from '../../src/core/db';
import { noteStored } from '../../src/core/store-events';
import { readMeta, writeMeta } from '../../src/cloud/space/local';
import { MAP_NOTES_KEY, type MapNote, mergeMapNotes, parseMapNotes } from '../../src/map/map-notes';
import { PIN_COLORS } from '../../src/map/own-notes';
import type { Taken } from './taken';

const FILE = 'map-notes.json';
/** In the space's `syncMeta`. */
const IN = 'nativeMapNotes';
/** Older than every change that is made by hand. */
const OLDEST = 1;

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** MUME's id is left out: the app may have learned it on one computer and not yet on another. */
async function uidOf(n: Omit<MapNote, 'uid'>): Promise<string> {
  const said = new TextEncoder().encode(JSON.stringify(['map-notes.json', n.hash, n.name, n.x, n.y, n.z, n.text]));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', said)).subarray(0, 16);
  return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The notes of the file's text; null: it does not read. */
export async function notesOf(text: string): Promise<MapNote[] | null> {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return null;
  }
  const all = (read as { notes?: unknown } | null)?.notes;
  if (!Array.isArray(all)) return null;
  const out: MapNote[] = [];
  for (const v of all as (Record<string, unknown> | null)[]) {
    if (!v || typeof v !== 'object') continue;
    const n = { at: OLDEST, text: str(v.text), pin: str(v.pin) || 'note', color: num(v.color) || PIN_COLORS[0], server: num(v.server), hash: num(v.hash), name: str(v.name), x: num(v.x), y: num(v.y), z: num(v.z) };
    out.push({ ...n, uid: await uidOf(n) });
  }
  return out;
}

export interface TakeNotes {
  /** The file's text, or null. */
  read(): string | null;
  openDb(): Promise<IDBDatabase>;
  taken: Taken;
  /** taken.ts `spaceName`. */
  space: string;
  /** The account's name; null: none is logged in. */
  account: string | null;
  /** What is written here goes to the account. */
  sent: boolean;
  /** To the player; `short`: for the start page. */
  say(text: string, short: string): void;
}

/** What the player is told, once. */
export function takenWords(n: number, account: string | null, sent: boolean): string {
  const [notes, it, has] = n === 1 ? ['note', 'it', 'is'] : ['notes', 'them', 'are'];
  const left = 'The old file, map-notes.json, is left as it was.';
  if (account === null) return `Your ${n} ${notes} on rooms ${has} kept with the app's other data on this computer now. ${left}`;
  if (sent) return `Your ${n} ${notes} on rooms ${has} with the account ${account} now, also on the web. ${left}`;
  return `Your ${n} ${notes} on rooms ${has} with the account ${account} now, in this app: it does not send ${it} to the account yet. ${left}`;
}

/** Takes the file in, unless that is done or it is another's. */
export async function takeNotes(o: TakeNotes): Promise<void> {
  const by = o.taken.by(FILE);
  if (by.length && !by.includes(o.space)) return;
  if ((await readMeta(o.openDb, [IN]))[IN]) return;
  const text = o.read();
  if (text === null) return;
  const notes = await notesOf(text);
  if (!notes) return o.say('map-notes.json, with your notes on rooms, could not be read. It is left as it is, and is tried again at the next start.', 'Your notes on rooms could not be read.');
  if (notes.length) {
    const t = (await o.openDb()).transaction(STORE.mapNotes, 'readwrite');
    const done = idbDone(t);
    const os = t.objectStore(STORE.mapNotes);
    os.put(mergeMapNotes(parseMapNotes(await idbRequest(os.get(MAP_NOTES_KEY))), { notes, gone: [] }), MAP_NOTES_KEY);
    await done;
    // (The store reads again, and the sync hears of it.)
    noteStored('mapNotes');
    if (!by.length) o.say(takenWords(notes.length, o.account, o.sent), `Your ${notes.length === 1 ? 'note' : `${notes.length} notes`} on rooms: now ${o.account === null ? "with the app's other data" : `with the account ${o.account}`}.`);
  }
  await writeMeta(o.openDb, { [IN]: true });
  o.taken.note(FILE, o.space);
}
