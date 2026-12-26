// What hangs on the map and the program alone is kept on disk from one start
// to the next (app/src/map.rs `keep`, `kept`; in the system's own folder for such):
// the land about one then stands in a moment. It is only ever a copy: what is
// not there, or is not whole, is made again (styled.ts: so is all of it when a look
// fails with it), and another map or another
// version of the app never reads it.

import type { Slow } from './slow';

/** For one map: something kept by its name, or undefined; to keep it (a copy is taken at once). */
export interface Shelf {
  get(name: string): unknown;
  put(name: string, v: unknown): void;
  /** All of it goes: a look could not be made with it. */
  drop(): void;
}

/** What `make` gives, or the copy of it. Each large field is by itself, so that no piece of the work is long. */
export function* kept<T extends object>(shelf: Shelf | null | undefined, name: string, make: () => Slow<T>): Slow<T> {
  if (!shelf) return yield* make();
  const get = (name: string): unknown => {
    try {
      return shelf.get(name);
    } catch {
      return undefined;
    }
  };
  const head = get(name) as { large: string[]; small: Partial<T> } | undefined;
  if (Array.isArray(head?.large)) {
    const out: Record<string, unknown> = { ...head.small };
    let whole = true;
    for (const k of head.large) {
      yield;
      const v = get(`${name}.${k}`);
      if (v === undefined) {
        whole = false;
        break;
      }
      out[k] = v;
    }
    if (whole) return out as T;
  }
  const made = yield* make();
  const all = Object.entries(made).filter(([, v]) => v !== undefined);
  const large = all.filter(([, v]) => typeof v === 'object' && v !== null);
  for (const [k, v] of large) {
    yield;
    shelf.put(`${name}.${k}`, v);
  }
  yield;
  // (Last: when this is there, all of it is.)
  shelf.put(name, { large: large.map(([k]) => k), small: Object.fromEntries(all.filter((e) => !large.includes(e))) });
  return made;
}
