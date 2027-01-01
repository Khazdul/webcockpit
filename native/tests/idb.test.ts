// The app's IndexedDB over a session of hours: what is finished is let go,
// and a transaction that fails still rolls back.

import { expect, it } from 'vitest';
import { idbDone } from '../../src/core/db';

const STORED: [string, number][] = ['B/1', 'A/2'].flatMap((r) => Array.from({ length: 25 }, (_, n): [string, number] => [r, n]));
Object.assign(globalThis, {
  session: {},
  host: {
    dbRecords: () => [],
    // As SQLite has them: in the order of the text.
    dbKeys: (_db: string, store: string) => (store === 'runChunks' ? STORED.map(([r, n]) => `a["s${r}","n${n}"]`).sort() : []),
    dbRecord: (_db: string, _store: string, key: string) => [null, { runId: JSON.parse(key.slice(1))[0].slice(1), seq: Number(JSON.parse(key.slice(1))[1].slice(1)), lines: 'old' }],
    dbRun: (_db: string, store: string, from: string) => (store === 'runChunks' ? STORED.flatMap(([r, n]) => (`a["s${r}",` === from ? [`a["s${r}","n${n}"]`, [null, { runId: r, seq: n, lines: 'old' }]] : [])) : []),
    dbMeta: (db: string) => (db === 'stored' ? { version: 1, stores: [{ name: 'runChunks', keyPath: ['runId', 'seq'], auto: false, num: 0, indexes: [] }] } : null),
    dbWrite: () => {},
    cloud: () => null,
    pack: (v: unknown) => v,
    unpack: (v: unknown) => v,
  },
});

it('finds and keeps in order what an earlier evening stored', async () => {
  await import('../core/idb');
  const db = await new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open('stored');
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
  const ask = <T>(r: IDBRequest<T>): Promise<T> => new Promise((done) => (r.onsuccess = () => done(r.result)));
  const chunks = (): IDBObjectStore => db.transaction('runChunks', 'readwrite').objectStore('runChunks');
  const run = (id: string): IDBKeyRange => IDBKeyRange.bound([id, 0], [id, Infinity]);
  expect((await ask(chunks().getAll(run('B/1')))).map((c: { seq: number }) => c.seq)).toEqual(Array.from({ length: 25 }, (_, i) => i));
  expect(await ask(chunks().get(['A/2', 11]))).toEqual({ runId: 'A/2', seq: 11, lines: 'old' });
  // One written over in the same transaction is the new one.
  const same = chunks();
  void same.put({ runId: 'B/1', seq: 3, lines: 'new' });
  expect((await ask(same.getAll(run('B/1')))).map((c: { lines: string }) => c.lines).indexOf('new')).toBe(3);
  await ask(chunks().put({ runId: 'B/1', seq: 25, lines: 'new' }));
  await ask(chunks().put({ runId: 'A/1', seq: 0, lines: 'new' }));
  expect(await ask(chunks().count(run('B/1')))).toBe(26);
  await ask(chunks().delete(run('A/2')));
  expect((await ask(chunks().getAllKeys())).length).toBe(1 + 26);
});

it('keeps no finished transactions', async () => {
  await import('../core/idb');
  const db = await new Promise<IDBDatabase>((done, fail) => {
    const r = indexedDB.open('evening', 1);
    r.onupgradeneeded = () => void r.result.createObjectStore('a');
    r.onsuccess = () => done(r.result);
    r.onerror = () => fail(r.error);
  });
  const write = async (n: number): Promise<void> => {
    const tx = db.transaction('a', 'readwrite');
    tx.objectStore('a').put(n, 'n');
    await idbDone(tx);
  };
  for (let n = 1; n <= 200; n++) await write(n);
  const { transactions } = (db as unknown as { _rawDatabase: { transactions: unknown[] } })._rawDatabase;
  expect(transactions.length).toBeLessThan(5);

  const tx = db.transaction('a', 'readwrite');
  tx.objectStore('a').put(-1, 'n');
  tx.abort();
  await new Promise((r) => (tx.onabort = r));
  await write(201);
  const get = db.transaction('a').objectStore('a').getAll();
  await new Promise((r) => (get.onsuccess = r));
  expect(get.result).toEqual([201]);
});
