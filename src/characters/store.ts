// The character records in the current space's database (stage 84, ADR
// 0180): store `characters`, out-of-line keys, the name in lower case, one
// `CharacterItem` each (src/gmcp/character-record.ts). Filled only in an
// account's space (the collector's `enabled`); logging out removes it with
// the space's database.
//
// - `update` reads, applies and writes in one transaction, so a pulled
//   record the sync wrote meanwhile is merged, never overwritten: the sync's
//   adapter (src/cloud/space/local.ts) merges its puts the same way.
// - Every write notes `character` (src/core/store-events.ts): the sync
//   pushes it on its play schedule.
// - Without a database (private mode, a dead space) nothing is kept.

import { STORE, idbDone, idbRequest } from '../core/db';
import { noteStored } from '../core/store-events';
import { type CharacterItem, type CharacterStorePort, characterFields } from '../gmcp/character-record';

export type OpenDb = () => Promise<IDBDatabase>;

/** The records as stored, read from a transaction's store. */
async function readAll(os: IDBObjectStore): Promise<CharacterItem[]> {
  const rows = (await idbRequest(os.getAll())) as unknown[];
  const out: CharacterItem[] = [];
  for (const r of rows) {
    const it = characterFields(r);
    if (it) out.push(it);
  }
  return out;
}

export class CharacterStore implements CharacterStorePort {
  constructor(private readonly open: OpenDb) {}

  /** Every readable record. */
  async list(): Promise<CharacterItem[]> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readonly');
      const done = idbDone(t);
      const out = await readAll(t.objectStore(STORE.characters));
      await done;
      return out;
    } catch {
      return [];
    }
  }

  /** How many records there are (the start menu's row); 0 without a database. */
  async count(): Promise<number> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readonly');
      const done = idbDone(t);
      const n = await idbRequest(t.objectStore(STORE.characters).count());
      await done;
      return n;
    } catch {
      return 0;
    }
  }

  async get(key: string): Promise<CharacterItem | null> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readonly');
      const done = idbDone(t);
      const raw = await idbRequest(t.objectStore(STORE.characters).get(key));
      await done;
      return characterFields(raw);
    } catch {
      return null;
    }
  }

  async update(key: string, fn: (cur: CharacterItem | null) => CharacterItem): Promise<CharacterItem | null> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readwrite');
      const done = idbDone(t);
      const os = t.objectStore(STORE.characters);
      const next = fn(characterFields(await idbRequest(os.get(key))));
      os.put(next, key);
      await done;
      noteStored('character');
      return next;
    } catch {
      return null;
    }
  }

  /**
   * Changes a record that is there (the page's notes, part D): `fn` gets
   * it and returns the new one; a record that is gone (removed on another
   * device meanwhile) is not made again. Resolves to what was written, or
   * null.
   */
  async edit(key: string, fn: (cur: CharacterItem) => CharacterItem): Promise<CharacterItem | null> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readwrite');
      const done = idbDone(t);
      const os = t.objectStore(STORE.characters);
      const cur = characterFields(await idbRequest(os.get(key)));
      const next = cur ? fn(cur) : null;
      if (next) os.put(next, key);
      await done;
      if (next) noteStored('character');
      return next;
    } catch {
      return null;
    }
  }

  /** REMOVE (part D): the record goes; the sync pushes its tombstone. */
  async remove(key: string): Promise<void> {
    try {
      const t = (await this.open()).transaction(STORE.characters, 'readwrite');
      const done = idbDone(t);
      t.objectStore(STORE.characters).delete(key);
      await done;
      noteStored('character');
    } catch {
      // Nothing kept to remove.
    }
  }
}
