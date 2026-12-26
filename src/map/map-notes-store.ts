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

import { STORE, idbDone, idbRequest } from '../core/db';
import { noteStored, onStored, onSynced } from '../core/store-events';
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
  /** The room of a uid in the map that is shown. */
  private readonly rooms = new Map<string, number>();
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
  }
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

  /** Changes that are not stored on this device (yet, or because it has no database). */
  get unsaved(): number {
    return this.pending.size;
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
    this.rooms.clear();
    for (const [id, room] of rooms) {
      const uid = uids.get(id);
      if (uid !== undefined) this.rooms.set(uid, room);
    }
    this.tell();
  }
  /**
   * The notes of a room, the newest first: those the guide placed there, and
   * those it left out that say they are on the same room as one of them (it
   * places one a room). `key`: the room's own, for before the guide has answered.
   */
  in(room: number | null | undefined, key?: RoomKey): readonly MapNote[] {
    if (room === null || room === undefined) return [];
    const there: RoomKey[] = this.all().filter((n) => this.rooms.get(n.uid) === room);
    if (key) there.push(key);
    if (!there.length) return [];
    return this.all().filter((n) => (this.rooms.has(n.uid) ? this.rooms.get(n.uid) === room : there.some((t) => sameRoom(t, n))));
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
  private take(doc: MapNotesDoc): void {
    this.doc = this.withPending(doc);
    this.sorted = null;
    this.tell();
  }
  private put(entry: MapNotesDoc, uid: string): void {
    this.pending.set(uid, entry);
    this.take(this.doc);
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
        tries = 0;
      } catch {
        tries++; // A connection that another tab's upgrade closed is opened anew, once.
      }
    }
    return !this.pending.size;
  }
}
