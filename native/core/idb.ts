// The browser's storage for the shared core: IndexedDB in memory
// (fake-indexeddb) with SQLite behind it, and localStorage. A database is read whole when it
// is first opened; what a transaction changed is written when it ends, on
// the storage thread (app/src/store.rs), so nothing here waits for a disk.
// Recorded runs (`ON_DISK`) keep only their keys in memory; a value is read
// when it is asked for.

import 'fake-indexeddb/auto';
import FDBFactory from '../../node_modules/fake-indexeddb/build/esm/FDBFactory.js';
import RawDatabase from '../../node_modules/fake-indexeddb/build/esm/lib/Database.js';
import RawIndex from '../../node_modules/fake-indexeddb/build/esm/lib/Index.js';
import RawStore from '../../node_modules/fake-indexeddb/build/esm/lib/ObjectStore.js';

/* The parts of fake-indexeddb 6's inside this file relies on. */
interface Raw {
  name: string;
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  keyGenerator: { num: number } | null;
  rawDatabase: RawDb;
  records: { get(key: unknown): { key: unknown; value: unknown } | undefined; values(r?: unknown, direction?: string): Iterable<{ key: unknown; value: unknown }> };
  rawIndexes: Map<string, { name: string; keyPath: string | string[]; multiEntry: boolean; unique: boolean; initialized: boolean }>;
  storeRecord(r: { key: unknown; value: unknown }, noOverwrite: boolean, log?: unknown): unknown;
  deleteRecord(key: unknown, log?: unknown): void;
  clear(log?: unknown): void;
  getAllValues(range?: { lower?: unknown; upper?: unknown }, count?: number, direction?: string): unknown[];
}
interface RawDb {
  name: string;
  version: number;
  rawObjectStores: Map<string, Raw>;
  transactions: { _state: string; mode: string }[];
  processTransactions(): void;
}
interface Meta {
  version: number;
  stores: { name: string; keyPath: Raw['keyPath']; auto: boolean; num: number; indexes: [string, string | string[], boolean, boolean][] }[];
}

/** A text for a key, the same for equal keys. */
export function keyText(k: unknown): string {
  if (typeof k === 'string') return 's' + k;
  if (typeof k === 'number') return 'n' + k;
  if (k instanceof Date) return 'd' + k.getTime();
  if (Array.isArray(k)) return 'a' + JSON.stringify(k.map(keyText));
  return 'b' + [...new Uint8Array(ArrayBuffer.isView(k) ? k.buffer.slice(k.byteOffset, k.byteOffset + k.byteLength) as ArrayBuffer : (k as ArrayBuffer))].join();
}

/** `keyText` back, for the kinds of key in `ON_DISK`. */
export function textKey(t: string): unknown {
  if (t[0] === 's') return t.slice(1);
  if (t[0] === 'n') return Number(t.slice(1));
  return (JSON.parse(t.slice(1)) as string[]).map(textKey);
}

const ON_DISK = new Set(['runChunks', 'runEvents']);
/** The record's value is on the disk from now on. */
function shelve(db: string, store: string, r: { key: unknown; value: unknown }): void {
  Object.defineProperty(r, 'value', {
    configurable: true,
    enumerable: true,
    get: () => {
      const b = host.dbRecord(db, store, keyText(r.key));
      return b ? (host.unpack(b) as [unknown, unknown])[1] : undefined;
    },
  });
}

/** The keys in `ON_DISK`: the run and the number in it. */
type RunKey = [string, number];
class Shelved {
  constructor(
    private readonly db: string,
    private readonly store: string,
    readonly key: RunKey,
  ) {}
  get value(): unknown {
    const b = host.dbRecord(this.db, this.store, keyText(this.key));
    return b ? (host.unpack(b) as [unknown, unknown])[1] : undefined;
  }
}
/** IndexedDB's order for them. */
const byKey = (a: Shelved, b: Shelved): number => (a.key[0] === b.key[0] ? a.key[1] - b.key[1] : a.key[0] < b.key[0] ? -1 : 1);
/** fake-indexeddb's tree of a store's records, as it builds it anew itself. */
interface Tree {
  _root: unknown;
  _numNodes: number;
  _rebuild(records: Shelved[], parent: undefined, red: boolean): unknown;
}

type Rec = { key: unknown; value: unknown };
/**
 * What has changed and is not written: the records by their key's text
 * (`null`: gone), or `null` for the whole store. The record is the tree's
 * own, so nothing is looked up again: a restored run is thousands.
 */
const dirty = new Map<Raw, Map<string, Rec | null> | null>();
const touch = (s: Raw, key: unknown, r: Rec | null = null): void => {
  let d = dirty.get(s);
  if (d === null) return;
  if (!d) dirty.set(s, (d = new Map()));
  d.set(keyText(key), r);
};

// The library keeps every finished transaction, with the old values it could
// roll back to, and goes through them all at each new one: a recording makes
// thousands in an evening. (One that changes the version is looked for later.)
const { processTransactions } = RawDatabase.prototype as unknown as RawDb;
(RawDatabase.prototype as unknown as RawDb).processTransactions = function (this: RawDb) {
  this.transactions = this.transactions.filter((t) => t._state !== 'finished' || t.mode === 'versionchange');
  processTransactions.call(this);
};

const P = RawStore.prototype as unknown as Raw;
const { storeRecord, deleteRecord, clear } = P;
P.storeRecord = function (this: Raw, r, no, log) {
  const key = storeRecord.call(this, r, no, log);
  touch(this, key, r);
  return key;
};
P.deleteRecord = function (this: Raw, key, log) {
  // A key, or a range of them.
  const range = key as { lower?: unknown; upper?: unknown };
  if (typeof key === 'object' && key !== null && 'lower' in range && 'upper' in range) for (const r of [...this.records.values(key)]) touch(this, r.key);
  else touch(this, key);
  deleteRecord.call(this, key, log);
};
// All of a run at once: one question to the disk, not one a record.
const { getAllValues } = P;
P.getAllValues = function (this: Raw, range, count, direction) {
  const [from, to] = [range?.lower, range?.upper];
  if (!ON_DISK.has(this.name) || count || !Array.isArray(from) || !Array.isArray(to) || from[0] !== to[0]) return getAllValues.call(this, range, count, direction);
  const got = host.dbRun(this.rawDatabase.name, this.name, `${keyText([from[0]]).slice(0, -1)},`);
  const at = new Map<unknown, ArrayBuffer>();
  for (let i = 0; i < got.length; i += 2) at.set(got[i], got[i + 1] as ArrayBuffer);
  return [...this.records.values(range, direction)].map((r) => {
    // (One written in this very transaction is still here only.)
    const here = !(r instanceof Shelved) && !Object.getOwnPropertyDescriptor(r, 'value')?.get;
    const b = here ? undefined : at.get(keyText(r.key));
    return b ? (host.unpack(b) as [unknown, unknown])[1] : structuredClone(r.value);
  });
};
P.clear = function (this: Raw, log) {
  dirty.set(this, null);
  clear.call(this, log);
};

const metaOf = (db: RawDb): Meta => ({
  version: db.version,
  stores: [...db.rawObjectStores.values()].map((s) => ({
    name: s.name,
    keyPath: s.keyPath,
    auto: s.autoIncrement,
    num: s.keyGenerator?.num ?? 0,
    indexes: [...s.rawIndexes.values()].map((i) => [i.name, i.keyPath, i.multiEntry, i.unique]),
  })),
});

// ------------------------------------------------------------- the account
// The logged-in account's record (src/cloud/account/store.ts) and the
// session's cookie are one text in the desktop's keyring, never on the disk.

const ACCOUNT = 'webcockpit-account';
const b64 = (b: Uint8Array): string => btoa(String.fromCharCode(...b));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
type Kept = { cookie: string; account: Record<string, unknown> | null };
let kept: Kept | null = null;
function keep(): void {
  if (!kept) return;
  kept.cookie = session.cookie;
  if (!host.setSecret(kept.account ? JSON.stringify(kept) : '')) console.error('the keyring did not take the login');
}
session.changed = () => kept?.account && keep();
/** Read once, at the first use of the database: without a service, never. */
function accountDb(): RawDb | null {
  const text = host.cloud() ? host.secret() : null;
  kept = text ? (JSON.parse(text) as Kept) : { cookie: '', account: null };
  if (!kept.account) return null;
  session.cookie = kept.cookie;
  const { dataKey, idKey, ...rest } = kept.account as { dataKey: string; idKey: string };
  const key = (s: string, algorithm: object, usages: string[]): CryptoKey => new (CryptoKey as unknown as new (b: Uint8Array, a: object, u: string[]) => CryptoKey)(unb64(s), algorithm, usages);
  const value = {
    ...rest,
    dataKey: key(dataKey, { name: 'AES-GCM', length: 256 }, ['encrypt', 'decrypt']),
    idKey: key(idKey, { name: 'HMAC', hash: 'SHA-256', length: 256 }, ['sign']),
  };
  const db = new RawDatabase(ACCOUNT, 1) as unknown as RawDb;
  const s = new RawStore(db, 'account', null, false) as unknown as Raw;
  storeRecord.call(s, { key: 'self', value }, false);
  db.rawObjectStores.set('account', s);
  return db;
}
function saveAccount(db: RawDb): void {
  const r = db.rawObjectStores.get('account')?.records.get('self')?.value as { dataKey: CryptoKey; idKey: CryptoKey } | undefined;
  kept ??= { cookie: '', account: null };
  kept.account = r ? { ...r, dataKey: b64(keyBytes(r.dataKey)), idKey: b64(keyBytes(r.idKey)) } : null;
  keep();
}

/** Writes what is dirty in `db`. After an abort the old values are written again: harmless. */
function save(db: RawDb, schema: boolean): void {
  if (db.name.startsWith(ACCOUNT)) {
    for (const s of [...dirty.keys()]) if (s.rawDatabase === db) dirty.delete(s);
    if (db.name === ACCOUNT && !schema) saveAccount(db);
    return;
  }
  const ops: DbOp[] = [];
  if (schema) {
    const names = [...db.rawObjectStores.keys()];
    ops.push(['keep', db.name, names]);
  }
  let meta = schema;
  for (const [s, keys] of dirty) {
    if (s.rawDatabase !== db) continue;
    dirty.delete(s);
    if (db.rawObjectStores.get(s.name) !== s) continue; // dropped
    if (s.keyGenerator) meta = true;
    const put = (r: Rec): void => void ops.push(['put', db.name, s.name, keyText(r.key), host.pack([r.key, r.value])]);
    if (keys === null) {
      ops.push(['clear', db.name, s.name]);
      for (const r of s.records.values()) put(r);
    } else {
      for (const [text, r] of keys) {
        if (r) {
          put(r);
          if (ON_DISK.has(s.name)) shelve(db.name, s.name, r);
        } else ops.push(['del', db.name, s.name, text]);
      }
    }
  }
  if (meta) ops.push(['meta', db.name, host.pack(metaOf(db))]);
  if (ops.length) host.dbWrite(ops);
}

/** The stored database, or an empty one. */
function load(name: string): RawDb | null {
  if (name.startsWith(ACCOUNT)) return name === ACCOUNT ? accountDb() : null;
  const packed = host.dbMeta(name);
  if (!packed) return null;
  const meta = host.unpack(packed) as Meta;
  const db = new RawDatabase(name, meta.version) as unknown as RawDb;
  for (const m of meta.stores) {
    const s = new RawStore(db, m.name, m.keyPath, m.auto) as unknown as Raw;
    for (const [n, path, multi, unique] of m.indexes) {
      const i = new RawIndex(s, n, path, multi, unique) as unknown as { initialized: boolean };
      i.initialized = true;
      s.rawIndexes.set(n, i as never);
    }
    if (ON_DISK.has(m.name)) {
      // An evening leaves thousands: the tree is built whole, not a record at a time.
      const rows = host.dbKeys(name, m.name).map((t) => new Shelved(name, m.name, textKey(t) as RunKey));
      const tree = (s.records as unknown as { records: Tree }).records;
      tree._root = tree._rebuild(rows.sort(byKey), undefined, false);
      tree._numNodes = rows.length;
    } else
      for (const b of host.dbRecords(name, m.name)) {
        const [key, value] = host.unpack(b) as [unknown, unknown];
        storeRecord.call(s, { key, value }, false);
      }
    if (s.keyGenerator) s.keyGenerator.num = m.num;
    db.rawObjectStores.set(m.name, s);
  }
  return db;
}

const factory = globalThis.indexedDB as unknown as IDBFactory & { _databases: Map<string, RawDb> };
const known = new Set<string>();
const { open, deleteDatabase } = FDBFactory.prototype;
factory.open = function (name: string, version?: number) {
  if (!known.has(name)) {
    // A file that does not read must never pass for an empty one: what is
    // written next would lie beside the old, or over it.
    let db: RawDb | null;
    try {
      db = load(name);
    } catch (e) {
      host.fatal(`The data file does not read (${name}): ${e instanceof Error ? e.stack : String(e)}`);
      throw e;
    }
    known.add(name);
    if (db) factory._databases.set(name, db);
  }
  const req = version === undefined ? open.call(factory, name) : open.call(factory, name, version);
  req.addEventListener('success', () => watch(req.result as unknown as Conn));
  req.addEventListener('upgradeneeded', () => {
    const tx = req.transaction as unknown as EventTarget;
    const raw = (req.result as unknown as Conn)._rawDatabase;
    tx.addEventListener('complete', () => save(raw, true));
  });
  return req;
} as typeof open;
factory.deleteDatabase = function (name: string) {
  known.add(name);
  const req = deleteDatabase.call(factory, name);
  req.addEventListener('success', () => {
    if (name === ACCOUNT) {
      kept = { cookie: '', account: null };
      keep();
    } else if (!name.startsWith(ACCOUNT)) host.dbWrite([['drop', name]]);
  });
  return req;
} as typeof deleteDatabase;

interface Conn {
  _rawDatabase: RawDb;
  transaction(scope: string | string[], mode?: string, o?: unknown): EventTarget;
}
function watch(c: Conn): void {
  const begin = c.transaction;
  c.transaction = function (scope, mode, o) {
    const tx = begin.call(c, scope, mode, o);
    if (mode === 'readwrite') {
      tx.addEventListener('complete', () => save(c._rawDatabase, false));
      tx.addEventListener('abort', () => save(c._rawDatabase, false));
    }
    return tx;
  };
}

// ------------------------------------------------------------ localStorage

const items = new Map<string, string>(host.dbRecords('', 'local').map((b) => host.unpack(b) as [string, string]));
const storage = {
  get length() {
    return items.size;
  },
  key: (i: number) => [...items.keys()][i] ?? null,
  getItem: (k: string) => items.get(String(k)) ?? null,
  setItem(k: string, v: string) {
    k = String(k);
    v = String(v);
    if (items.get(k) === v) return;
    items.set(k, v);
    host.dbWrite([['put', '', 'local', keyText(k), host.pack([k, v])]]);
  },
  removeItem(k: string) {
    if (items.delete(String(k))) host.dbWrite([['del', '', 'local', keyText(String(k))]]);
  },
  clear() {
    items.clear();
    host.dbWrite([['clear', '', 'local']]);
  },
};
/** One start of the app is a tab's life; what is here outlives one restart, as a reload. */
const SESSION = 'session:';
const sessionStorage = {
  getItem: (k: string) => storage.getItem(SESSION + k),
  setItem: (k: string, v: string) => storage.setItem(SESSION + k, v),
  removeItem: (k: string) => storage.removeItem(SESSION + k),
};
Object.assign(globalThis, { localStorage: storage, sessionStorage });
