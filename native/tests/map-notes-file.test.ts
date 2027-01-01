// 0.2.0's `map-notes.json` goes into the notes that the account carries, once
// (ADR 0220): in two folders, with the app's own engine, the shared store and a
// model of the service.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeAll, expect, it } from 'vitest';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import { openWebcockpitDb } from '../../src/core/db';
import { noteSynced } from '../../src/core/store-events';
import { MapNotes } from '../../src/map/map-notes-store';
import { ServerModel, newLink, remoteFor } from '../../tests/unit/cloud-sync-model';
import { staysWords, writing } from '../core/cloud';
import { notesOf, takeNotes, takenWords } from '../core/map-notes-file';
import { Taken } from '../core/taken';

/** As 0.2.0 wrote it. */
const file = (notes: object[]): string => `${JSON.stringify({ version: 1, notes }, null, 1)}\n`;
const inn = { server: 77, hash: 12345, name: 'Common Room', x: 4, y: -7, z: 0, text: 'Nob knows', pin: 'person', color: 0xb68ae6 };
const cave = { server: 0, hash: 999, name: 'A Cave', x: 40, y: 7, z: -1, text: '', pin: 'danger', color: 0xe4572e };
const FILE = file([inn, cave]);

let keys: SyncKeys;
beforeAll(async () => {
  Object.assign(globalThis, { IDBKeyRange });
  keys = await deriveKeys(makeRoot());
});

/** The app's folder; `open` a space in it, `gone` its database (a log out). */
function folder(text: string | null, server = new ServerModel()) {
  const files = { notes: text, taken: null as string | null };
  let dbs: Record<string, IDBFactory> = {};
  const said: string[] = [];
  let reads = 0;
  const enter = async (account: string | null = 'ole', sent = true) => {
    const space = account === null ? 'device' : `account ${account}`;
    const openDb = () => openWebcockpitDb((dbs[space] ??= new IDBFactory()));
    const own = new MapNotes({ openDb });
    await own.ready;
    const take = () => takeNotes({ read: () => (reads++, files.notes), openDb, taken: new Taken(files.taken, (t) => (files.taken = t)), space, account, sent, say: (l) => void said.push(l) });
    await take();
    const engine = new SyncEngine({
      local: idbLocalItems(openDb, { written: (kind) => kind === 'mapNotes' && noteSynced(kind) }, { type: 'desktop' }), records: idbSyncRecords(openDb, () => 'x'),
      remote: writing(remoteFor(server, newLink()), new Set(sent ? ['mapNotes'] : []), async () => {}), keys, events: { emit: () => {} }, specs: SYNC_SPECS, yieldToGame: async () => {},
    });
    const settle = async () => {
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
      await own.stored();
    };
    await settle();
    return {
      own, take, engine,
      sync: async () => {
        await own.stored();
        expect(await engine.sync()).toEqual({ type: 'synced' });
        await settle();
      },
      texts: () => own.all().map((n) => `${n.pin}:${n.text}`).sort(),
    };
  };
  return { enter, files, said, reads: () => reads, logout: (account: string) => void (dbs = Object.fromEntries(Object.entries(dbs).filter(([k]) => k !== `account ${account}`))) };
}
const BOTH = ['danger:', 'person:Nob knows'];

it('takes all of a note but its number, dates it at the beginning of time, and leaves the file', async () => {
  const f = folder(FILE);
  const a = await f.enter();
  expect(a.texts()).toEqual(BOTH);
  expect(a.own.all().find((n) => n.text)).toEqual({ ...inn, uid: expect.stringMatching(/^[\w-]{22}$/), at: 1 });
  expect(f.files.notes).toBe(FILE);
  expect(f.said).toEqual([takenWords(2, 'ole', true)]);
  expect(JSON.parse(f.files.taken!)).toEqual({ 'map-notes.json': ['account ole'] });
  // The next start does not read it, whatever 0.2.0 has written in it meanwhile.
  f.files.notes = file([{ ...inn, text: 'later' }]);
  expect((await f.enter()).texts()).toEqual(BOTH);
  expect(f.reads()).toBe(1);
  expect(f.said).toHaveLength(1);
});

it('the same file on two computers, one that knows MUME\'s id for the room and one that does not, is the same notes', async () => {
  const server = new ServerModel();
  const [a, b] = [await folder(FILE, server).enter(), await folder(file([{ ...inn, server: 0 }, cave]), server).enter()];
  for (const x of [a, b, a, b]) await x.sync();
  expect([a.texts(), b.texts()]).toEqual([BOTH, BOTH]);
  expect(a.own.all()).toEqual(b.own.all());
});

it('what has been changed or removed in the account wins over the file of a computer that comes later', async () => {
  const server = new ServerModel();
  const a = await folder(FILE, server).enter();
  await a.sync();
  const [person, danger] = ['person', 'danger'].map((p) => a.own.all().find((n) => n.pin === p)!);
  a.own.set(person!, { text: 'Nob is gone' }, person!.uid);
  a.own.remove(danger!.uid);
  await a.sync();
  const late = folder(FILE, server);
  const b = await late.enter();
  // (Before it has heard of the account it shows its own.)
  expect(b.texts()).toEqual(BOTH);
  await b.sync();
  expect(b.texts()).toEqual(['person:Nob is gone']);
  await a.sync();
  expect(a.texts()).toEqual(['person:Nob is gone']);
  // Taken in once more, as after a start that ended in the middle.
  late.files.taken = null;
  late.logout('ole');
  const c = await late.enter();
  await c.sync();
  expect(c.texts()).toEqual(['person:Nob is gone']);
});

it('goes to the one who is there first and to nobody else', async () => {
  const f = folder(FILE);
  expect((await f.enter('ole')).texts()).toEqual(BOTH);
  expect((await f.enter('anna')).texts()).toEqual([]);
  expect((await f.enter(null)).texts()).toEqual([]);
  expect(f.said).toHaveLength(1);
});

it('while the app may not send them they wait without an error, and are there again after a log out and a login', async () => {
  const f = folder(FILE);
  const a = await f.enter('ole', false);
  expect(f.said[0]).toContain('does not send them to the account yet');
  await a.sync();
  const left = await a.engine.unsynced();
  expect(left.map((u) => u.kind)).toEqual(['mapNotes']);
  expect(staysWords(left)).toBe('Your changes to map notes are only in this app: it does not send map notes to the account');
  f.logout('ole');
  const b = await f.enter('ole', false);
  expect(b.texts()).toEqual(BOTH);
  expect(f.said).toHaveLength(1);
});

it('says so of a file that does not read, and tries it again', async () => {
  const f = folder('{ broken');
  const a = await f.enter();
  expect(f.said).toEqual([expect.stringContaining('could not be read')]);
  expect([a.texts(), f.files.taken, f.files.notes]).toEqual([[], null, '{ broken']);
  f.files.notes = FILE;
  expect((await f.enter()).texts()).toEqual(BOTH);
});

it('says nothing without a file, or of one without notes', async () => {
  for (const text of [null, file([])]) {
    const f = folder(text);
    expect((await f.enter()).texts()).toEqual([]);
    expect(f.said).toEqual([]);
  }
});

it('reads what has been mended by hand as 0.2.0 did', async () => {
  expect(await notesOf('[]')).toBeNull();
  expect(await notesOf(file([null as never, 'x' as never, { text: 5, hash: 'x' }]))).toMatchObject([{ text: '', pin: 'note', color: 0xf0b84f, hash: 0, at: 1 }]);
});
