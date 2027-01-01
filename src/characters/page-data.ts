// What the Characters pages read (stage 84 parts C and D): the records
// in the current space's database, and the looks that draw their
// portraits. One of each per page load (a change of space reloads the
// page). The start menu's row asks only the count.
//
// - `characterStore()`: the records (src/characters/store.ts).
// - `pageLooks()`: a looks store with the own images, as the game's
//   (src/app/app.ts): the slips and the page resolve each character's look
//   with `resolveSelf` (src/looks/resolve.ts), so they show what the
//   Character pane shows.
// - `onCharactersChanged`: a record was written here (`noteStored`, the
//   notes, a remove) or by the sync (`noteSynced`, a pull in this tab or
//   another): the pages read again.

import { openWebcockpitDb } from '../core/db';
import { currentSpace } from '../core/space';
import { onStored, onSynced } from '../core/store-events';
import { OwnImages } from '../looks/images';
import { LooksStore } from '../looks/store';
import { CharacterStore } from './store';

let open: (() => Promise<IDBDatabase>) | null = null;

/** The current space's database, opened once (and again after it closed). */
function db(): Promise<IDBDatabase> {
  open ??= (() => {
    let p: Promise<IDBDatabase> | null = null;
    return () => {
      if (p) return p;
      const opened = openWebcockpitDb().then(
        (d) => {
          d.addEventListener('close', () => {
            if (p === opened) p = null;
          });
          const was = d.onversionchange;
          d.onversionchange = (ev) => {
            if (p === opened) p = null;
            was?.call(d, ev);
          };
          return d;
        },
        (e: unknown) => {
          if (p === opened) p = null;
          throw e;
        },
      );
      p = opened;
      return opened;
    };
  })();
  return open();
}

let store: CharacterStore | null = null;
let looks: LooksStore | null = null;

export function characterStore(): CharacterStore {
  store ??= new CharacterStore(db);
  return store;
}

export function pageLooks(): LooksStore {
  looks ??= new LooksStore({ openDb: db, images: new OwnImages({ openDb: db, enabled: currentSpace().kind === 'account' }) });
  return looks;
}

/** Calls `fn` after every write of a character record (this page's or the sync's); returns the unsubscribe. */
export function onCharactersChanged(fn: () => void): () => void {
  const a = onStored((k) => k === 'character' && fn());
  const b = onSynced((k) => k === 'character' && fn());
  return () => {
    a();
    b();
  };
}
