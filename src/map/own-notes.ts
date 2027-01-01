// The player's own notes and pins on rooms: how a note says its room, so that it
// finds it again in another map file (MUME's id, else the name and
// description, and the place where several rooms look alike), the pins, and the
// note's row in the game's text. For the web and the app, which keep the
// notes in the account (map-notes.ts, map-notes-store.ts).

import { type MapData, normalizeText, roomHash } from './model';
import type { ScenePin } from './scene';
import type { StyledRow } from '../ui/output-pane';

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
  return { server: map.serverId[room] || server, hash: roomHash(map, room), name: map.names[room]!, x: map.x[room]!, y: map.y[room]!, z: map.z[room]! };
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
