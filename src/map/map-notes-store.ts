// The player's own notes and pins on this device (stage 109 session 6a, ADR
// 0220): store `mapNotes` of the current space's database, one record under
// `MAP_NOTES_KEY` (src/map/map-notes.ts). Logged out: the device's, which
// Create account copies; logged in: the account's, which the sync carries.
//
// - Read at once from memory; `ready` when the stored record has been read.
// - A change is an entry (a note, or a deletion) put into what is stored, in
//   one transaction: what the sync or another tab has written meanwhile
//   stays. It waits in `pending` until it is stored, and is tried again at
//   the next write or read; without a database it lives as long as the page.
// - A pulled change is read at once, also in play (`onSynced`).
// - The map's thread finds the rooms: it is given `forGuide()` and its
//   answer goes to `placed()` (guide.ts `own` and `owned`, as the app does).
//   `all()` is the same array until a note has changed.
// - Every tab of the space hears of a write in another, and reads it.
// - `refused`: this browser did not store what was written last; the box
//   says so (src/panes/room-own.ts).

import { STORE, idbDone, idbRequest } from '../core/db';
import { noteStored, onStored, onSynced } from '../core/store-events';
import { spaceId } from '../core/space';
import {
  type MapNote,
  type MapNotesDoc,
  MAP_NOTES_KEY,
  NOTES_MAX,
  emptyMapNotes,
  mergeMapNotes,
  newestFirst,
  nextAt,
  parseMapNotes,
  sameRoom,
  tidyGone,
} from './map-notes';
import { NOTE_MAX, type OwnNote, PINS, PIN_COLOR, type PinKind, type RoomKey } from './own-notes';

export interface MapNotesOptions {
  /** The current space's database (`PaneContext.openDb`); absent or rejecting: in memory. */
  openDb?: (() => Promise<IDBDatabase>) | null;
  now?: () => number;
}
/** What a change says; what is left out stays as it was. */
export interface NoteChange {
  text?: string;
  pin?: PinKind;
  /** 0xRRGGBB. A colour nobody chose follows the pin. */
  color?: number;
}

/** A new note's uid: 16 random bytes as base64url. */
export function newNoteUid(): string {
  let s = '';
  for (const x of crypto.getRandomValues(new Uint8Array(16))) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A note's words as they are kept: one line, `NOTE_MAX` characters. */
export const noteText = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX).replace(/[\ud800-\udbff]$/, '');

/** The same versions of the same notes (both sorted by uid). */
const sameNotes = (a: readonly MapNote[], b: readonly MapNote[]): boolean => a.length === b.length && a.every((n, i) => n.uid === b[i]!.uid && n.at === b[i]!.at && n.text === b[i]!.text && n.pin === b[i]!.pin && n.color === b[i]!.color);

const isPin = (p: string): p is PinKind => (PINS as readonly string[]).includes(p);

export class MapNotes {
  private doc: MapNotesDoc = emptyMapNotes();
  /** The newest first; made when asked for. */
  private sorted: MapNote[] | null = null;
  /** Changes not stored yet, by uid: a doc of one entry each. */
  private readonly pending = new Map<string, MapNotesDoc>();
  private saving: Promise<void> | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly offs: (() => void)[] = [];
  private readonly now: () => number;
  private readonly openDb: (() => Promise<IDBDatabase>) | null;
  /** The guide's number of a uid, the same as long as the page lives. */
  private readonly ids = new Map<string, number>();
  /** The room of a uid in the map that is shown, and the uids of a room. */
  private readonly rooms = new Map<string, number>();
  private readonly there = new Map<number, Set<string>>();
  private answered: ReadonlySet<string> = new Set();
  private failed = false;
  /** Resolves when the stored record has been read (or could not be). */
  readonly ready: Promise<void>;
  /** Bumped on every change. */
  version = 0;

  constructor(o: MapNotesOptions = {}) {
    this.now = o.now ?? Date.now;
    this.openDb = o.openDb ?? null;
    this.ready = this.load();
    if (!this.openDb) return;
    this.offs.push(onSynced((kind) => kind === 'mapNotes' && void this.load()));
    // (Another store of this tab wrote; one's own write is known already.)
    this.offs.push(onStored((kind) => kind === 'mapNotes' && !this.own && void this.load()));
    // (Another tab, also logged out: a note that is changed here is then the newest, and none is written over unseen.)
    if (typeof BroadcastChannel !== 'function') return;
    const tabs = (this.tabs = new BroadcastChannel(`webcockpit-map-notes@${spaceId()}`));
    tabs.onmessage = () => void this.load();
    this.offs.push(() => tabs.close());
  }
  private readonly tabs: BroadcastChannel | null = null;
  private own = false;

  // ------------------------------------------------------------- reading

  /** Every note, the newest first. Not to be changed. */
  all(): readonly MapNote[] {
    return (this.sorted ??= [...this.doc.notes].sort(newestFirst));
  }
  get(uid: string): MapNote | undefined {
    return this.doc.notes.find((n) => n.uid === uid);
  }
  /** No new note can be made; those that are there can be changed and removed. */
  get full(): boolean {
    return this.doc.notes.length >= NOTES_MAX;
  }

  // ------------------------------------------------------------ changing

  /**
   * Writes a note on the room `key` (own-notes.ts `roomKey`): the one of
   * `uid`, or a new one. Null when there is no room for a new one (`full`).
   * One that was deleted elsewhere while the player wrote on it comes back.
   */
  set(key: RoomKey, what: NoteChange, uid?: string): MapNote | null {
    const was = uid === undefined ? undefined : this.get(uid);
    if (!was && this.full) return null;
    const pin = what.pin ?? was?.pin ?? 'note';
    const plain = !was || (isPin(was.pin) && was.color === PIN_COLOR[was.pin]);
    const color = what.color ?? (plain && isPin(pin) ? PIN_COLOR[pin] : (was?.color ?? PIN_COLOR.note));
    const { server, hash, name, x, y, z } = key;
    const next: MapNote = { ...was, uid: uid ?? newNoteUid(), at: was?.at ?? 0, text: what.text === undefined ? (was?.text ?? '') : noteText(what.text), pin, color, server: server || (was?.server ?? 0), hash, name, x, y, z };
    if (was && (Object.keys(next) as (keyof MapNote)[]).every((k) => next[k] === was[k])) return was;
    const gone = this.doc.gone.find(([u]) => u === next.uid)?.[1] ?? 0;
    next.at = nextAt(this.now(), Math.max(next.at, gone));
    this.put({ notes: [next], gone: [] }, next.uid);
    return next;
  }

  /** False when there is no such note. */
  remove(uid: string): boolean {
    const was = this.get(uid);
    if (!was) return false;
    this.put({ notes: [], gone: [[uid, nextAt(this.now(), was.at)]] }, uid);
    return true;
  }

  /**
   * A note that was removed is there again as it was, with all that its
   * version had. False when there is one with its uid.
   */
  restore(note: MapNote): boolean {
    if (this.get(note.uid)) return false;
    const gone = this.doc.gone.find(([u]) => u === note.uid)?.[1] ?? 0;
    this.put({ notes: [{ ...note, at: nextAt(this.now(), Math.max(note.at, gone)) }], gone: [] }, note.uid);
    return true;
  }

  /** Changes that are not stored on this device (yet, or because it has no database). */
  get unsaved(): number {
    return this.pending.size;
  }
  /** There are such changes, and the browser has refused them (no database, no room on the disk): they live as long as the page. */
  get refused(): boolean {
    return this.failed && this.pending.size > 0;
  }

  /** Resolves when every change so far is stored, or could not be. */
  async stored(): Promise<void> {
    await this.ready;
    await this.saving;
  }

  /** Called after every change, here or pulled, and when the rooms are found. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  dispose(): void {
    for (const off of this.offs.splice(0)) off();
    this.listeners.clear();
  }

  // --------------------------------------------------------- their rooms

  /** For guide.ts `{t: 'own'}`: the newest first (it keeps the first of a room); a pin not known here as the plain one. */
  forGuide(): OwnNote[] {
    return this.all().map((n) => {
      let id = this.ids.get(n.uid);
      if (id === undefined) this.ids.set(n.uid, (id = this.ids.size + 1));
      return { id, text: n.text, pin: isPin(n.pin) ? n.pin : 'note', color: n.color, server: n.server, hash: n.hash, name: n.name, x: n.x, y: n.y, z: n.z };
    });
  }
  /** The guide's answer (`{t: 'owned'}`): the number of a note and its room. */
  placed(rooms: readonly (readonly [number, number])[]): void {
    const uids = new Map([...this.ids].map(([uid, id]) => [id, uid]));
    this.answered = new Set(this.ids.keys());
    this.rooms.clear();
    this.there.clear();
    for (const [id, room] of rooms) {
      const uid = uids.get(id);
      if (uid === undefined) continue;
      this.rooms.set(uid, room);
      const s = this.there.get(room);
      if (s) s.add(uid);
      else this.there.set(room, new Set([uid]));
    }
    this.tell();
  }
  /**
   * The notes of a room, the newest first: those the guide placed there.
   * `key`: the room's own; with it also those that say they are on it and
   * that the guide has not answered for yet.
   */
  in(room: number | null | undefined, key?: RoomKey): readonly MapNote[] {
    if (room === null || room === undefined) return [];
    const there = this.there.get(room);
    if (!there && !key) return [];
    return this.all().filter((n) => there?.has(n.uid) || (key !== undefined && !this.rooms.has(n.uid) && sameRoom(key, n)));
  }
  /** So many notes are on rooms that the map that is shown does not have, by the guide's last answer. */
  get lost(): number {
    return this.doc.notes.reduce((k, n) => k + Number(this.answered.has(n.uid) && !this.rooms.has(n.uid)), 0);
  }

  // ------------------------------------------------------------- storing

  private tell(): void {
    this.version++;
    for (const fn of [...this.listeners]) fn();
  }
  /** `doc` with what waits to be stored. */
  private withPending(doc: MapNotesDoc): MapNotesDoc {
    if (!this.pending.size) return doc;
    let out = doc;
    for (const p of this.pending.values()) out = mergeMapNotes(out, p);
    return tidyGone(out);
  }
  /** What was read. */
  private take(doc: MapNotesDoc): void {
    this.become(this.withPending(doc));
  }
  private become(doc: MapNotesDoc): void {
    const old = this.doc;
    this.doc = doc;
    // (Stored, and read again: mostly what is known already.)
    if (sameNotes(old.notes, this.doc.notes)) return;
    this.sorted = null;
    this.tell();
  }
  private put(entry: MapNotesDoc, uid: string): void {
    this.pending.set(uid, entry);
    this.become(tidyGone(mergeMapNotes(this.doc, entry)));
    void this.save();
  }

  private async load(): Promise<void> {
    if (!this.openDb) return;
    try {
      const db = await this.openDb();
      this.take(parseMapNotes(await idbRequest(db.transaction(STORE.mapNotes, 'readonly').objectStore(STORE.mapNotes).get(MAP_NOTES_KEY))));
    } catch {
      return; // No database: the notes live in memory for this page.
    }
    if (this.pending.size) await this.save();
  }

  /** One write at a time; what comes during one is in the next. */
  private save(): Promise<void> {
    return (this.saving ??= this.write().then((ok) => {
      this.saving = null;
      const was = this.failed;
      this.failed = !ok;
      if (was !== this.failed) this.tell();
      return ok && this.pending.size ? this.save() : undefined;
    }));
  }
  /** Whether it is stored. Never rejects. */
  private async write(): Promise<boolean> {
    if (!this.openDb) return false;
    for (let tries = 0; this.pending.size && tries < 2; ) {
      const going = [...this.pending];
      try {
        const t = (await this.openDb()).transaction(STORE.mapNotes, 'readwrite');
        const done = idbDone(t);
        const os = t.objectStore(STORE.mapNotes);
        let next = parseMapNotes(await idbRequest(os.get(MAP_NOTES_KEY)));
        for (const [, p] of going) next = mergeMapNotes(next, p);
        next = tidyGone(next);
        os.put(next, MAP_NOTES_KEY);
        await done;
        for (const [uid, p] of going) if (this.pending.get(uid) === p) this.pending.delete(uid);
        this.take(next);
        this.own = true;
        noteStored('mapNotes');
        this.own = false;
        this.tabs?.postMessage(null);
        tries = 0;
      } catch {
        tries++; // A connection that another tab's upgrade closed is opened anew, once.
      }
    }
    return !this.pending.size;
  }
}
