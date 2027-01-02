// "What the player changes is not being saved" (ADR 0224). The stores say so
// here; the notices tell it (src/app/notices-wiring.ts). Dependency free but
// for db.ts: the stores are on the start-up path.
//
// Not told: a database that a newer tab has taken over (it has a notice of
// its own, `onDbSuperseded`) and an account's that a log out deleted.

import { NoSuchSpaceDb, isDbSuperseded } from './db';

/** The stores that tell: `settings` tries again by itself, the others keep what is changed in memory until the page is loaded again. */
export type TroubledStore = 'settings' | 'profiles' | 'scripts';

const now = new Set<TroubledStore>();
const listeners = new Set<(stores: ReadonlySet<TroubledStore>) => void>();

const tell = (): void => {
  for (const fn of [...listeners]) {
    try {
      fn(now);
    } catch {
      /* a listener's problem */
    }
  }
};

/** `store` could not save, for the reason `err`. */
export function storageFailed(store: TroubledStore, err: unknown): void {
  if (now.has(store) || isDbSuperseded() || err instanceof NoSuchSpaceDb) return;
  now.add(store);
  tell();
}

/** `store` has saved again. */
export function storageWorks(store: TroubledStore): void {
  if (now.delete(store)) tell();
}

/** Calls `fn` with the stores that cannot save, at every change, and at once when there are any. Returns the unsubscribe. */
export function onStorageTrouble(fn: (stores: ReadonlySet<TroubledStore>) => void): () => void {
  listeners.add(fn);
  if (now.size > 0) fn(now);
  return () => void listeners.delete(fn);
}

/** Tests. */
export function resetStorageTroubleForTests(): void {
  now.clear();
  listeners.clear();
}
