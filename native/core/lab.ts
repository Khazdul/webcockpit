// What is being tried in the app alone (notes/lab.md): its switches, in a
// file of their own on this machine (`lab.json`). Never in the account, and
// not among the web client's settings, whose shape is shared.
//
// A track adds its fields to `Lab` and `LAB`, and rows where the player
// looks for them. A field missing in the file has its default.

import type { LevelName, Quality } from './map3d/levels';
import type { Ties } from './map3d/ties';

export type MapStyle = 'flat' | 'land' | 'board' | 'parchment';
/** What may tell the player something while they do something else. */
export type NoticeKind = 'comm' | 'character' | 'group' | 'timers' | 'client';

export interface Lab {
  map: {
    style: MapStyle;
    /** Rooms the character has not seen lie in fog. */
    fog: boolean;
    /** Thin lines between the rooms, on Landscape. */
    grid: boolean;
    /** Land without rooms is greyed, with a rim round the rooms, on Landscape. */
    grey: boolean;
    /** How fine Landscape is drawn (map3d/levels.ts); and what `auto` came to last time: it begins there. */
    quality: Quality;
    auto: LevelName;
    /** Lines between rooms that are joined but not beside each other, for each kind of map. */
    connections: Record<MapStyle, Ties>;
    /** The layers drawn over the map (track 3 names them). */
    layers: string[];
    /** The magnifying glass over the map (`#map` searches without it too). */
    search: boolean;
    /** The player's own pins are drawn on it. */
    pins: boolean;
  };
  text: {
    /** Hidden doors after the exits line. */
    hiddenExits: boolean;
    /** Falls, damage, no flee, one way … after the exits line. */
    exitWarnings: boolean;
  };
  notices: { on: boolean; kinds: Record<NoticeKind, boolean> };
}

export const LAB: Readonly<Lab> = {
  map: { style: 'land', fog: false, grid: true, grey: true, quality: 'auto', auto: 'high', connections: { flat: 'all', board: 'near', parchment: 'near', land: 'near' }, layers: [], search: true, pins: true },
  text: { hiddenExits: true, exitWarnings: true },
  notices: { on: true, kinds: { comm: true, character: true, group: true, timers: true, client: true } },
};

/** What a player of 0.1 is told at the first login: the map is another. (A folder of 0.1 has `settings.json` and no `lab.json`; a new one has neither.) */
export const NEW_MAP = 'The map is now drawn in 3D, as a landscape. The first time it can take a minute to come. #map look flat gives you the old map back, and all looks are in Settings, Mapper.';
export const fromBefore = (read: (file: string) => string | null): boolean => read('lab.json') === null && read('settings.json') !== null;

type Deep<T> = { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? Deep<T[K]> : T[K] };
const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `base` with what `over` says, where it is of the same kind; the rest of `over` is left out. */
export function merged<T>(base: T, over: unknown): T {
  if (plain(base)) {
    const o = plain(over) ? over : {};
    return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, merged(v, o[k])])) as T;
  }
  if (Array.isArray(base)) return (Array.isArray(over) ? [...over] : [...base]) as T;
  return typeof over === typeof base ? (over as T) : base;
}

export class LabStore {
  private now: Lab;
  private readonly told = new Set<(now: Readonly<Lab>, was: Readonly<Lab>) => void>();

  constructor(text: string | null, private readonly save: (text: string) => void) {
    let read: unknown = null;
    try {
      read = JSON.parse(text ?? 'null');
    } catch {
      // (A file that does not read is a file with nothing in it: these are only switches.)
    }
    this.now = merged(LAB as Lab, read);
  }
  get(): Readonly<Lab> {
    return this.now;
  }
  update(patch: Deep<Lab>): void {
    const was = this.now;
    const over = (a: unknown, b: unknown): unknown => (plain(a) && plain(b) ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, over(a[k], v)])) } : b);
    this.now = over(was, patch) as Lab;
    this.save(`${JSON.stringify(this.now, null, 2)}\n`);
    for (const f of [...this.told]) f(this.now, was);
  }
  /** `fn` at every change; gives what ends it. */
  subscribe(fn: (now: Readonly<Lab>, was: Readonly<Lab>) => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }
}
