// The player's own notes and pins on rooms (`map-notes.json` in the data
// folder; never in the account). Each says how its room is known, so that
// it finds it again in another map file: MUME's id, else the name and
// description, and the place where several rooms look alike.

import { type MapData, nameDescHash, normalizeText } from '../../src/map/model';
import type { ScenePin } from '../../src/map/scene';
import type { StyledRow } from '../../src/ui/output-pane';

export const PINS = ['note', 'star', 'flag', 'danger', 'chest', 'herb', 'home', 'person'] as const;
export type PinKind = (typeof PINS)[number];
export const PIN_NAMES: Record<PinKind, string> = { note: 'Pin', star: 'Star', flag: 'Flag', danger: 'Danger', chest: 'Treasure', herb: 'Herb', home: 'Home', person: 'Someone' };
/** The lantern's gold first; then what is told apart on every tileset. */
export const PIN_COLORS = [0xf0b84f, 0xe4572e, 0x7fbf5a, 0x57a6e8, 0xb68ae6, 0xefe6d2] as const;
/** What a kind is when nobody has chosen a colour. */
export const PIN_COLOR: Record<PinKind, number> = { note: 0xf0b84f, star: 0xf0b84f, flag: 0x57a6e8, danger: 0xe4572e, chest: 0xf0b84f, herb: 0x7fbf5a, home: 0xefe6d2, person: 0xb68ae6 };
export const NOTE_MAX = 300;

/** How a room is known. */
export interface RoomKey {
  /** MUME's id; 0: it hides it from us. */
  server: number;
  /** `nameDescHash` of its name and description. */
  hash: number;
  name: string;
  x: number;
  y: number;
  z: number;
}
export interface OwnNote extends RoomKey {
  id: number;
  text: string;
  pin: PinKind;
  /** 0xRRGGBB. */
  color: number;
}

export function roomKey(map: MapData, room: number, server = 0): RoomKey {
  return { server: map.serverId[room] || server, hash: nameDescHash(map.names[room]!, map.descs[room]!), name: map.names[room]!, x: map.x[room]!, y: map.y[room]!, z: map.z[room]! };
}

/** The note's room in `map`, or null. `learned`: ids the locator has learned. */
export function findRoom(map: MapData, k: RoomKey, learned?: ReadonlyMap<number, number>): number | null {
  if (k.server) {
    const r = map.byServerId.get(k.server) ?? learned?.get(k.server);
    if (r !== undefined) return r;
  }
  const away = (r: number): number => Math.abs(map.x[r]! - k.x) + Math.abs(map.y[r]! - k.y) + 8 * Math.abs(map.z[r]! - k.z);
  const nearest = (list: readonly number[]): number | null => list.reduce<number | null>((a, r) => (a === null || away(r) < away(a) ? r : a), null);
  const same = map.byNameDesc.get(k.hash);
  // (A room with another id is another room, however alike.)
  const alike = same?.filter((r) => !k.server || !map.serverId[r]);
  if (alike?.length) return nearest(alike);
  // Its description was written anew: the one of that name where it was.
  const name = normalizeText(k.name);
  if (!name) return null;
  const at: number[] = [];
  for (let r = 0; r < map.roomCount; r++) if (map.x[r] === k.x && map.y[r] === k.y && map.z[r] === k.z && normalizeText(map.names[r]!) === name) at.push(r);
  return nearest(at);
}

export const pinOf = (n: OwnNote, room: number): ScenePin => ({ room, pin: n.pin, color: n.color });

/** The note under a room's exits line, marked as the player's own (src/map/notes.ts `noteRows`). */
export function ownRows(n: Pick<OwnNote, 'text'> | undefined): StyledRow[] {
  if (!n?.text) return [];
  return [{ cls: 'wc-note', segs: [{ text: 'My note:', cls: 'wc-own-label' }, { text: ' ' }, { text: n.text, cls: 'wc-own-text' }] }];
}

const isPin = (v: unknown): v is PinKind => PINS.includes(v as PinKind);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export class OwnNotes {
  private list: OwnNote[] = [];
  /** Room by note, and note by room, in the map that is shown. */
  private readonly rooms = new Map<number, number>();
  private readonly byRoom = new Map<number, OwnNote>();
  /** The notes have changed: the map is to know them. */
  changed: () => void = () => {};

  /** `text`: the file. `save` writes it whole. */
  constructor(text: string | null, private readonly save: (text: string) => void) {
    let read: unknown = null;
    try {
      read = JSON.parse(text ?? 'null');
    } catch {
      // Not ours to throw away: it is kept beside the new one.
      this.spoilt = text;
    }
    const all = (read as { notes?: unknown } | null)?.notes;
    if (Array.isArray(all)) this.list = all.flatMap((v: Partial<OwnNote> | null, i) => (v && typeof v === 'object' ? [{ id: i + 1, text: typeof v.text === 'string' ? v.text : '', pin: isPin(v.pin) ? v.pin : 'note', color: num(v.color) || PIN_COLORS[0], server: num(v.server), hash: num(v.hash), name: typeof v.name === 'string' ? v.name : '', x: num(v.x), y: num(v.y), z: num(v.z) }] : []));
    this.seq = this.list.length;
  }
  /** What the file held when it could not be read. */
  readonly spoilt: string | null = null;
  private seq = 0;

  all(): readonly OwnNote[] {
    return this.list;
  }
  /** Where the map found them. */
  placed(rooms: readonly (readonly [number, number])[]): void {
    this.rooms.clear();
    this.byRoom.clear();
    const known = new Map(this.list.map((n) => [n.id, n]));
    for (const [id, room] of rooms) {
      const n = known.get(id);
      if (!n) continue;
      this.rooms.set(id, room);
      this.byRoom.set(room, n);
    }
  }
  in(room: number | null | undefined): OwnNote | undefined {
    return room === null || room === undefined ? undefined : this.byRoom.get(room);
  }
  set(room: number, key: RoomKey, what: { text?: string; pin?: PinKind; color?: number }): OwnNote {
    const was = this.in(room);
    const pin = what.pin ?? was?.pin ?? 'note';
    // A colour nobody chose follows the kind.
    const plain = !was || was.color === PIN_COLOR[was.pin];
    const n: OwnNote = { ...key, id: was?.id ?? ++this.seq, text: (what.text ?? was?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX), pin, color: what.color ?? (plain ? PIN_COLOR[pin] : was.color) };
    this.list = was ? this.list.map((o) => (o.id === n.id ? n : o)) : [...this.list, n];
    this.rooms.set(n.id, room);
    this.byRoom.set(room, n);
    this.store();
    return n;
  }
  remove(room: number): boolean {
    const n = this.in(room);
    if (!n) return false;
    this.list = this.list.filter((o) => o.id !== n.id);
    this.byRoom.delete(room);
    this.rooms.delete(n.id);
    this.store();
    return true;
  }
  private store(): void {
    this.save(`${JSON.stringify({ version: 1, notes: this.list.map(({ id: _, ...n }) => n) }, null, 1)}\n`);
    this.changed();
  }
}
