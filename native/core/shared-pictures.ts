// Other players' shared images, kept on this machine as a browser keeps
// them in its cache: a picture never changes under its id (ADR 0176). A
// database of its own, beside the account's and the device's.

import { LOOK_SHARED_IMAGE_MAX_BYTES } from '../../shared/cloud/api';

const DB = 'mumecockpit-shared-looks';
const STORE = 'pictures';
export const KEPT = 200;

const ask = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

interface Row {
  at: number;
  bytes: Uint8Array;
}

export class SharedPictures {
  private db: Promise<IDBDatabase> | null = null;
  private open(): Promise<IDBDatabase> {
    return (this.db ??= new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => void r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }));
  }

  /** The picture, from here or by `fetch`; null: not to be had now. */
  async get(id: string, fetch: () => Promise<Uint8Array | null>): Promise<Uint8Array | null> {
    const db = await this.open();
    const row = (await ask(db.transaction(STORE).objectStore(STORE).get(id))) as Row | undefined;
    if (row) return row.bytes;
    const bytes = await fetch();
    if (!bytes || bytes.length === 0 || bytes.length > LOOK_SHARED_IMAGE_MAX_BYTES) return null;
    const os = db.transaction(STORE, 'readwrite').objectStore(STORE);
    await ask(os.put({ at: Date.now(), bytes } satisfies Row, id));
    const keys = await ask(os.getAllKeys());
    if (keys.length > KEPT) {
      // The ones fetched first go.
      const rows = (await ask(os.getAll())) as Row[];
      const old = keys.map((key, i) => ({ key, at: rows[i]!.at })).sort((a, b) => a.at - b.at);
      for (const { key } of old.slice(0, keys.length - KEPT)) os.delete(key);
    }
    return bytes;
  }

  async clear(): Promise<void> {
    const db = await this.open();
    await ask(db.transaction(STORE, 'readwrite').objectStore(STORE).clear());
  }
}
