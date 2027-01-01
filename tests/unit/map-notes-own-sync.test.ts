// Stage 109 session 6a (ADR 0220): the sync kind `mapNotes`. Generated runs
// of two and three devices on the real store and adapter (every change is
// written down: in the end every device holds exactly the union of all of
// them); a client without the kind; a server without it; the other kinds'
// requests with and without notes; Create account's copy; Delete account's
// hand-back; the page's schedule and last push. IndexedDB is fake-indexeddb.
import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_ACCOUNT_LIMITS, SYNC_KINDS, SYNC_KINDS_OPEN, type SyncKind } from '../../shared/cloud/api.ts';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { LAST_PUSH_KINDS, LastPush } from '../../src/cloud/space/last-push';
import { type OpenDb, idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { PageSync } from '../../src/cloud/space/runtime';
import { deleteHandBack, finishHandBacks, leaveAccount, pendingHandBacks, setLeaving } from '../../src/cloud/space/flows';
import { LOCKING_SPECS, deviceDb, handBack, notInAccount, prepareAccountSpace, resetSpaceConnsForTests, spaceDb } from '../../src/cloud/space/spaces';
import { SMALL_KIND_WORDS, unsyncedKindsWords } from '../../src/cloud/space/unsynced-words';
import { ItemCodec } from '../../src/cloud/sync/codec';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { ITEM_SPECS, type KindSpec, SYNC_SPECS, SYNC_SPECS_WITH_RUNS, decodeBody, encodeBody, mapNotesSpec } from '../../src/cloud/sync/items';
import { resetSyncViewForTests, setPlaying } from '../../src/cloud/sync-view';
import { type Body, type LocalItems, type PreparedPush, type Remote, RemoteError, type SyncKeys } from '../../src/cloud/sync/types';
import { canonicalJson } from '../../src/core/canonical-json';
import { STORE, idbDone, idbRequest, openDeviceDb, openWebcockpitDb } from '../../src/core/db';
import { resetSpaceForTests, writeSpaceRecord } from '../../src/core/space';
import { noteStored, noteSynced } from '../../src/core/store-events';
import { GONE_MAX, type GoneNote, MAP_NOTES_KEY, type MapNote, type MapNotesDoc, NOTES_MAX, emptyMapNotes, mergeMapNotes } from '../../src/map/map-notes';
import { MapNotes } from '../../src/map/map-notes-store';
import { NOTE_MAX, type RoomKey } from '../../src/map/own-notes';
import { Device, ServerModel, newLink, prng, remoteFor } from './cloud-sync-model';

const NOW = Date.UTC(2026, 11, 26, 12);
const DAY = 86_400_000;
const key = (n: number): RoomKey => ({ server: 0, hash: 100 + n, name: `Room ${n}`, x: n, y: -n, z: 0 });
const note = (uid: string, at: number, text = `t ${uid}`): MapNote => ({ ...key(1), uid, at, text, pin: 'note', color: 1 });
const doc = (notes: MapNote[], gone: GoneNote[] = []): MapNotesDoc => mergeMapNotes({ notes, gone }, emptyMapNotes());
const asBody = (d: MapNotesDoc): Body => d as unknown as Body;
const quick = { yieldToGame: () => Promise.resolve(), random: () => 0.5 };

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

let keys: SyncKeys;
beforeEach(async () => {
  vi.stubGlobal('localStorage', memStorage());
  vi.stubGlobal('sessionStorage', memStorage());
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  resetSpaceForTests();
  resetSpaceConnsForTests();
  resetSyncViewForTests();
  keys ??= await deriveKeys(makeRoot());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetSpaceForTests();
  resetSpaceConnsForTests();
  setLeaving(false);
});

const opener = (): OpenDb => {
  const factory = new IDBFactory();
  let p: Promise<IDBDatabase> | null = null;
  return () => (p ??= openWebcockpitDb(factory, 'webcockpit-u-ole', { create: true }));
};
async function putDoc(open: OpenDb, d: MapNotesDoc): Promise<void> {
  const t = (await open()).transaction(STORE.mapNotes, 'readwrite');
  const done = idbDone(t);
  t.objectStore(STORE.mapNotes).put(d, MAP_NOTES_KEY);
  await done;
}
const getDoc = async (open: OpenDb): Promise<MapNotesDoc | undefined> =>
  (await idbRequest((await open()).transaction(STORE.mapNotes).objectStore(STORE.mapNotes).get(MAP_NOTES_KEY))) as MapNotesDoc | undefined;

/** A device on the real adapter and database. */
function device(server: ServerModel, now: () => number = () => NOW, specs: readonly KindSpec[] = [mapNotesSpec]) {
  const open = opener();
  const link = newLink();
  // (The page's stores read again after every write of the sync.)
  const inner = idbLocalItems(open, { written: () => noteSynced('mapNotes') }, { type: 'desktop' });
  const hook: { before: (() => Promise<void>) | null } = { before: null };
  const local: LocalItems = {
    list: (k, lo) => inner.list(k, lo),
    write: async (k, b) => {
      const f = hook.before;
      hook.before = null;
      await f?.();
      return inner.write(k, b);
    },
  };
  const engine = new SyncEngine({ local, records: idbSyncRecords(open, () => 'x'), remote: remoteFor(server, link), keys, clock: { now }, specs, ...quick });
  return { open, link, engine, hook, now, notes: () => getDoc(open) };
}

describe('the kind', () => {
  it('is known and open on the server with no flag, the last of the small kinds, merged and gzipped, with words for Log out', () => {
    expect(SYNC_KINDS.at(-1)).toBe('mapNotes');
    expect(SYNC_KINDS_OPEN.at(-1)).toBe('mapNotes');
    expect(SYNC_SPECS.at(-1)).toBe(mapNotesSpec);
    expect(ITEM_SPECS.mapNotes).toBe(mapNotesSpec);
    expect(mapNotesSpec).toMatchObject({ version: 1, policy: 'merge', compress: true });
    expect(mapNotesSpec.names).toBeUndefined();
    expect(mapNotesSpec.key({})).toBe('notes');
    expect(LOCKING_SPECS).toContain(mapNotesSpec);
    expect(SMALL_KIND_WORDS).toContainEqual(['mapNotes', 'map notes']);
    expect(unsyncedKindsWords([{ kind: 'mapNotes', key: 'notes', name: null, change: 'edit' }])).toBe('map notes');
    // Only this kind may be refused without ending the sync.
    expect(SYNC_SPECS_WITH_RUNS.filter((s) => s.mayBeUnknown)).toEqual([mapNotesSpec]);
  });

  it('a body goes round whole; a newer one and one that is not a body are told apart', async () => {
    const d = { ...doc([note('a', 5)], [['b', 6]]), groups: [1] };
    const plain = await encodeBody(mapNotesSpec, asBody(d));
    expect(await decodeBody(mapNotesSpec, plain)).toEqual({ ok: true, body: d });
    expect(await decodeBody(mapNotesSpec, await encodeBody({ ...mapNotesSpec, version: 2 }, asBody(d)))).toEqual({ ok: false, why: 'newer' });
    expect(await decodeBody(mapNotesSpec, await encodeBody(mapNotesSpec, { notes: [{ text: 'no uid' }], gone: [] }))).toEqual({ ok: false, why: 'unreadable' });
  });

  it('the fullest record fits in an item', async () => {
    const rnd = prng(9);
    const word = (n: number): string => Array.from({ length: n }, () => String.fromCharCode(33 + Math.floor(rnd() * 90))).join('');
    const uid = (): string => Array.from({ length: 22 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[Math.floor(rnd() * 64)]).join('');
    const notes = Array.from({ length: NOTES_MAX }, (_, i): MapNote => ({ ...note(uid(), NOW - i * 7919, word(NOTE_MAX)), server: 10_000_000 + i, hash: Math.floor(rnd() * 2 ** 32), name: word(30), x: i, y: -i, z: 3, color: 0xefe6d2 }));
    const gone = Array.from({ length: GONE_MAX }, (_, i): GoneNote => [uid(), NOW - i * 104_729]);
    const size = (await new ItemCodec(keys).seal(mapNotesSpec, 'x'.repeat(22), asBody(doc(notes, gone)))).byteLength;
    expect(size).toBeLessThan(DEFAULT_ACCOUNT_LIMITS.itemMaxBytes / 2);
  });
});

describe('generated runs on the store and the adapter', () => {
  it.each([[2, 30], [3, 30]])('%i devices, %i seeds: each ends with the union of every change', { timeout: 120_000 }, async (n, seeds) => {
    let merges = 0;
    let races = 0;
    let deleted = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const rnd = prng(seed * 1000 + n);
      const int = (k: number): number => Math.floor(rnd() * k);
      const server = new ServerModel();
      let t = NOW;
      const spec: KindSpec = { ...mapNotesSpec, merge: (a, b) => (merges++, mapNotesSpec.merge!(a, b)) };
      // The second device's clock is two months ahead, the third's a month behind.
      const devices = Array.from({ length: n }, (_, i) => device(server, () => t + [0, 60, -30][i]! * DAY, [spec]));
      const stores = devices.map((d) => new MapNotes({ openDb: d.open, now: d.now }));
      await Promise.all(stores.map((s) => s.ready));
      let all = emptyMapNotes();
      const change = (i: number): void => {
        const s = stores[i]!;
        const have = s.all();
        const r = rnd();
        if (!have.length || r < 0.35) all = mergeMapNotes(all, doc([s.set(key(int(4)), { text: `d${i} ${t}` })!]));
        else if (r < 0.75) {
          const old = have[int(have.length)]!;
          all = mergeMapNotes(all, doc([s.set(key(1), { text: `d${i} ${t}`, pin: 'flag' }, old.uid)!]));
        } else {
          const old = have[int(have.length)]!;
          s.remove(old.uid);
          all = mergeMapNotes(all, doc([], [[old.uid, Math.max(devices[i]!.now(), old.at + 1)]]));
        }
      };
      for (let step = 0; step < 40; step++) {
        t += int(DAY);
        const i = int(n);
        const d = devices[i]!;
        const r = rnd();
        if (r < 0.6) change(i);
        else if (r < 0.65) d.link.online = !d.link.online;
        else {
          await stores[i]!.stored();
          if (rnd() < 0.3) {
            // The player writes between the sync's scan and its write.
            d.hook.before = async () => {
              races++;
              change(i);
              await stores[i]!.stored();
            };
          }
          const other = devices[int(n)]!;
          if (rnd() < 0.3 && other !== d) {
            // Another device syncs between the pull and the push.
            let once = true;
            d.link.beforeWrite = async () => {
              if (once) await ((once = false), other.engine.sync());
            };
          }
          await d.engine.sync();
          d.hook.before = null;
          delete d.link.beforeWrite;
        }
      }
      for (const s of stores) await s.stored();
      for (const d of devices) d.link.online = true;
      for (let pass = 0; pass < 2; pass++) for (const d of devices) expect(await d.engine.sync()).toEqual({ type: 'synced' });
      const seq = server.seq;
      for (const d of devices) await d.engine.sync();
      expect(server.seq, `seed ${seed}: a third pass still wrote`).toBe(seq);
      for (const d of devices) expect(canonicalJson((await d.notes()) ?? emptyMapNotes()), `seed ${seed}`).toBe(canonicalJson(all));
      deleted += all.gone.length;
      for (const s of stores) s.dispose();
    }
    expect(merges).toBeGreaterThan(seeds / 2);
    expect(races).toBeGreaterThan(seeds / 10);
    expect(deleted).toBeGreaterThan(seeds);
  });
});

describe('two devices', () => {
  it('a note changed here and deleted there: the later one stands, on both', async () => {
    const server = new ServerModel();
    const [a, b] = [device(server), device(server)];
    await putDoc(a.open, doc([note('x', 5), note('y', 5)]));
    await a.engine.sync();
    await b.engine.sync();
    await putDoc(a.open, doc([note('x', 9, 'changed'), note('y', 7, 'changed')]));
    await putDoc(b.open, doc([], [['x', 8], ['y', 8]]));
    for (const d of [a, b, a]) await d.engine.sync();
    for (const d of [a, b]) expect(await d.notes()).toEqual(doc([note('x', 9, 'changed')], [['y', 8]]));
  });

  it('a deletion that is no longer remembered does not come back from the other device', async () => {
    const server = new ServerModel();
    const [a, b] = [device(server), device(server)];
    const gone = Array.from({ length: GONE_MAX }, (_, i): GoneNote => [`g${i}`, 10 + i]);
    await putDoc(a.open, doc([note('x', 5)], gone));
    await a.engine.sync();
    await b.engine.sync();
    const s = new MapNotes({ openDb: a.open, now: () => NOW });
    await s.ready;
    s.remove('x');
    await s.stored();
    for (const d of [a, b, a, b]) await d.engine.sync();
    for (const d of [a, b]) {
      const now = (await d.notes())!;
      expect(now.gone).toHaveLength(GONE_MAX);
      expect(now.gone.some(([u]) => u === 'g0')).toBe(false);
      expect(now.gone.some(([u]) => u === 'x')).toBe(true);
    }
    s.dispose();
  });

  it('every note deleted is still an item: nothing is deleted in the account', async () => {
    const server = new ServerModel();
    const a = device(server);
    await putDoc(a.open, doc([note('x', 5)]));
    await a.engine.sync();
    await putDoc(a.open, doc([], [['x', 6]]));
    await a.engine.sync();
    expect(server.all()).toMatchObject([{ kind: 'mapNotes', rev: 2, deleted: false }]);
    expect(await a.engine.unsynced()).toEqual([]);
  });

  it('a device that has never had a note writes nothing', async () => {
    const server = new ServerModel();
    const a = device(server);
    expect(await a.engine.sync()).toEqual({ type: 'synced' });
    expect(server.all()).toEqual([]);
  });
});

describe('a client without the kind (0.35, the app 0.2.0)', () => {
  it('keeps it unread, ends synced, never writes or deletes it; once updated it reads what it kept', async () => {
    const server = new ServerModel();
    const clock = { now: () => NOW };
    const a = new Device(server, keys, 'desktop, Firefox', clock);
    a.local.set('mapNotes', asBody(doc([note('x', 5)])));
    a.local.set('profile', { id: 'p-1', name: 'warrior', text: '#nop', created: 1, modified: 1 });
    await a.sync();
    const writes: SyncKind[] = [];
    const remote = remoteFor(server, newLink());
    const seen: Remote = { changes: remote.changes, put: (k, ...r) => (writes.push(k), remote.put(k, ...r)), remove: (k, ...r) => (writes.push(k), remote.remove(k, ...r)) };
    const old = new Device(server, keys, 'phone', clock, { specs: SYNC_SPECS.filter((s) => s.kind !== 'mapNotes'), remote: seen });
    for (let i = 0; i < 3; i++) {
      if (i === 1) old.local.set('profile', { id: 'p-1', name: 'warrior', text: '#nop 2', created: 1, modified: 2 });
      if (i === 2) {
        a.local.set('mapNotes', asBody(doc([note('x', 6, 'again')])));
        await a.sync();
      }
      expect(await old.sync()).toEqual({ type: 'synced' });
      expect(old.engine.status.get()).toMatchObject({ state: 'synced', waiting: 0, held: 0 });
      expect([...old.records.recs.values()].find((r) => r.kind === 'mapNotes')).toMatchObject({ state: 'newer', rev: 0 });
    }
    expect(writes).toEqual(['profile']);
    expect(await old.engine.unsynced()).toEqual([]);
    expect(old.local.items('mapNotes')).toEqual([]);
    const updated = new SyncEngine({ local: old.local, records: old.records, remote: seen, keys, clock, specs: SYNC_SPECS, ...quick });
    expect(await updated.sync()).toEqual({ type: 'synced' });
    expect(old.local.get('mapNotes', 'notes')).toEqual(doc([note('x', 6, 'again')]));
    expect(writes).toEqual(['profile']);
  });
});

/** `server`, which answers a write of `kind` with `status` while `refuses` says so. */
function refusing(server: ServerModel, kind: SyncKind, status: number, refuses: () => boolean = () => true): Remote {
  const inner = remoteFor(server, newLink());
  return {
    changes: inner.changes,
    remove: inner.remove,
    put: async (k, ...r) => {
      if (k === kind && refuses()) throw new RemoteError('refused', { status });
      return inner.put(k, ...r);
    },
  };
}

describe('a server without the kind', () => {
  it.each([400, 403])('answers %i: the notes wait, every other kind goes on, also those after it', async (status) => {
    const server = new ServerModel().enableRuns();
    let older = true;
    const run = { runId: 'r1', size: 10, meta: { runId: 'r1', character: 'Ole', startedUs: 1, endedUs: 2, sealed: true, bytes: 30, lines: 3, saved: true } };
    const d = new Device(server, keys, 'desktop, Firefox', { now: () => NOW }, { specs: SYNC_SPECS_WITH_RUNS, remote: refusing(server, 'mapNotes', status, () => older) });
    d.local.set('mapNotes', asBody(doc([note('x', 5)])));
    d.local.set('timers', { character: 'Rasta', savedAt: 1, state: null });
    d.local.set('run', run);
    expect(await d.sync()).toEqual({ type: 'synced' });
    expect(server.all().map((i) => i.kind).sort()).toEqual(['run', 'timers']);
    expect(d.engine.status.get()).toMatchObject({ state: 'synced', waiting: 1 });
    expect((await d.engine.unsynced()).map((u) => u.kind)).toEqual(['mapNotes']);
    // The server is updated: they go with the next sync.
    older = false;
    expect(await d.sync()).toEqual({ type: 'synced' });
    expect(server.all().some((i) => i.kind === 'mapNotes')).toBe(true);
    expect(d.engine.status.get()).toMatchObject({ waiting: 0 });
  });

  it.each([['mapNotes', 418], ['timers', 400]] as const)('%s refused with %i still ends the sync', async (kind, status) => {
    const server = new ServerModel();
    const d = new Device(server, keys, 'x', { now: () => NOW }, { remote: refusing(server, kind, status) });
    d.local.set('mapNotes', asBody(doc([note('x', 5)])));
    d.local.set('timers', { character: 'Rasta', savedAt: 1, state: null });
    expect((await d.sync()).type).toBe('refused');
  });
});

describe('the other kinds', () => {
  it('are asked for and written exactly as without the notes', async () => {
    const run = async (withNotes: boolean): Promise<{ trace: string[]; items: string[] }> => {
      const rnd = prng(77);
      const int = (n: number): number => Math.floor(rnd() * n);
      const server = new ServerModel();
      let t = NOW;
      const trace: string[] = [];
      const devices = [0, 1].map((i) => {
        const inner = remoteFor(server, newLink());
        const told = (what: string, k: SyncKind, id: string, rev: number, status: string): void => void (k !== 'mapNotes' && trace.push(`${i} ${what} ${k} ${id} ${rev} ${status}`));
        const remote: Remote = {
          changes: inner.changes,
          put: async (k, id, rev, blob) => {
            const r = await inner.put(k, id, rev, blob);
            told(`put ${blob.byteLength}`, k, id, rev, r.status);
            return r;
          },
          remove: async (k, id, rev) => {
            const r = await inner.remove(k, id, rev);
            told('remove', k, id, rev, r.status);
            return r;
          },
        };
        return new Device(server, keys, ['desktop, Firefox', 'phone'][i]!, { now: () => t }, { specs: withNotes ? SYNC_SPECS : SYNC_SPECS.filter((s) => s.kind !== 'mapNotes'), remote });
      });
      for (let step = 0; step < 300; step++) {
        t += int(3_600_000);
        const d = devices[int(2)]!;
        const r = int(9);
        const id = `p${int(5)}`;
        if (r === 0) d.local.set('timers', { character: `C${int(3)}`, savedAt: step, state: { step } });
        else if (r === 1) d.local.set('scriptData', { name: 'finder', settings: { step }, store: {} });
        else if (r === 2) d.local.set('looks', { names: { [`n${int(3)}`]: { look: { src: 'lib', id: `l${step}` }, at: t } } });
        else if (r === 3) d.local.set('profile', { id, name: id, text: `t${step}`, created: 1, modified: step });
        else if (r === 4) d.local.del('profile', id);
        else if (r === 5) d.local.set('settings', { type: 'desktop', record: { version: 6, step } });
        else await d.sync();
        if (withNotes && step % 3 === 0) {
          const had = d.local.get('mapNotes', 'notes') as unknown as MapNotesDoc | undefined;
          d.local.set('mapNotes', asBody(mergeMapNotes(had ?? emptyMapNotes(), doc([note(`u${step % 7}`, t)]))));
        }
      }
      if (withNotes) expect(server.all().find((i) => i.kind === 'mapNotes')!.rev).toBeGreaterThan(10);
      return { trace, items: server.all().filter((i) => i.kind !== 'mapNotes').map((i) => `${i.kind} ${i.id} ${i.rev} ${i.deleted} ${i.size}`).sort() };
    };
    const without = await run(false);
    expect(without.trace.length).toBeGreaterThan(60);
    expect(await run(true)).toEqual(without);
  });
});

describe('the space', () => {
  it('Create account copies the device’s notes, and the device keeps its own; a login leaves them there', async () => {
    const deviceDoc = doc([note('x', 5)], [['y', 6]]);
    const dev = await openDeviceDb();
    await putDoc(async () => dev, deviceDoc);
    const made = await prepareAccountSpace('ole', { fresh: true, deviceLabel: 'x', copy: 'all' });
    expect(await getDoc(made)).toEqual(deviceDoc);
    const login = await prepareAccountSpace('pia', { fresh: true, deviceLabel: 'x' });
    expect(await getDoc(login)).toBeUndefined();
    expect(await getDoc(async () => dev)).toEqual(deviceDoc);
    dev.close();
    // Not in the account yet: a copy with them is kept, not deleted.
    expect((await notInAccount('ole')).changes).toContainEqual({ kind: 'mapNotes', key: 'notes', name: null, change: 'new' });
  });
});

describe('Delete account hands the notes back', () => {
  const read = async (open: OpenDb): Promise<unknown> => idbRequest((await open()).transaction(STORE.mapNotes, 'readonly').objectStore(STORE.mapNotes).get(MAP_NOTES_KEY));
  const write = async (open: OpenDb, d: MapNotesDoc): Promise<void> => {
    const t = (await open()).transaction(STORE.mapNotes, 'readwrite');
    const done = idbDone(t);
    t.objectStore(STORE.mapNotes).put(d, MAP_NOTES_KEY);
    await done;
  };
  /** The account Ole open on this device, with `account` in its space and `device` in the device's. */
  const given = async (account: MapNotesDoc | null, device: MapNotesDoc | null): Promise<void> => {
    await prepareAccountSpace('Ole', { fresh: true, deviceLabel: 'desktop' });
    if (account) await write(spaceDb('ole'), account);
    if (device) await write(deviceDb, device);
    writeSpaceRecord({ nameKey: 'ole', state: 'open' });
    resetSpaceForTests({ kind: 'account', nameKey: 'ole' });
  };

  it('to a device without any: all of them, and the page shows them', async () => {
    const account = doc([note('a', 5), note('b', 6)], [['c', 7]]);
    await given(account, null);
    expect(await deleteHandBack('Ole')).toBe(true);
    expect(await read(deviceDb)).toEqual(account);
    const s = new MapNotes({ openDb: deviceDb });
    await s.ready;
    expect(s.all().map((n) => n.uid)).toEqual(['b', 'a']);
    s.dispose();
  });

  it('to a device with notes of its own: both are kept, also on the same room, and a second time changes nothing', async () => {
    await given(doc([note('a', 5)], [['gone', 9]]), doc([note('d', 1), note('e', 2)], [['f', 3]]));
    await handBack('ole');
    const both = doc([note('a', 5), note('d', 1), note('e', 2)], [['f', 3], ['gone', 9]]);
    expect(await read(deviceDb)).toEqual(both);
    await handBack('ole');
    expect(await read(deviceDb)).toEqual(both);
  });

  it('the same uid in both: the newer stands, and a deletion in the account takes that note alone', async () => {
    await given(
      doc([note('x', 9, 'account'), note('y', 1, 'account')], [['z', 9], ['w', 1]]),
      doc([note('x', 1, 'device'), note('y', 9, 'device'), note('z', 1), note('w', 9, 'written after'), note('own', 1)]),
    );
    await handBack('ole');
    const got = (await read(deviceDb)) as MapNotesDoc;
    expect(Object.fromEntries(got.notes.map((n) => [n.uid, n.text]))).toEqual({ x: 'account', y: 'device', w: 'written after', own: 't own' });
    expect(got.gone).toEqual([['z', 9]]);
  });

  it('over the limit together: every note is kept, and only a new one is refused', async () => {
    const many = (p: string, n: number): MapNote[] => Array.from({ length: n }, (_, i) => note(`${p}${i}`, i + 1));
    await given(doc(many('a', NOTES_MAX)), doc(many('d', 10)));
    await handBack('ole');
    const s = new MapNotes({ openDb: deviceDb });
    await s.ready;
    expect(s.all()).toHaveLength(NOTES_MAX + 10);
    expect(s.set(key(2), { text: 'new' })).toBeNull();
    expect(s.set(key(1), { text: 'changed' }, 'd0')).not.toBeNull();
    await s.stored();
    expect(((await read(deviceDb)) as MapNotesDoc).notes).toHaveLength(NOTES_MAX + 10);
    s.dispose();
  });

  it('no notes in the account: the device’s record is as it was, and none is made', async () => {
    await given(null, null);
    await handBack('ole');
    expect(await read(deviceDb)).toBeUndefined();
    const mine = doc([note('d', 1)]);
    await write(deviceDb, mine);
    await handBack('ole');
    expect(await read(deviceDb)).toEqual(mine);
  });

  it('a copy that fails is a pending hand-back, as for the profiles: the account’s copy stays until it is done', async () => {
    await given(doc([note('a', 5)]), doc([note('d', 1)]));
    const put = IDBObjectStore.prototype.put;
    const broken = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...a: Parameters<typeof put>) {
      if (this.name === STORE.mapNotes) throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, a);
    });
    expect(await deleteHandBack('Ole')).toBe(true);
    expect(pendingHandBacks()).toEqual([{ nameKey: 'ole', name: 'Ole' }]);
    expect(await read(deviceDb)).toEqual(doc([note('d', 1)]));
    broken.mockRestore();
    resetSpaceForTests();
    expect(await finishHandBacks()).toEqual(['The account Ole is deleted. Its profiles, scripts, map notes and runs are this device’s now.']);
    expect(pendingHandBacks()).toEqual([]);
    expect(await read(deviceDb)).toEqual(doc([note('a', 5), note('d', 1)]));
  });

  it('a plain logout leaves the device’s own as they were', async () => {
    const mine = doc([note('d', 1)]);
    await given(doc([note('a', 5)]), mine);
    expect(await leaveAccount('Logged out.')).toBe(true);
    expect(await read(deviceDb)).toEqual(mine);
  });
});

describe('the page', () => {
  it('a note written in play is synced 5 s later', async () => {
    writeSpaceRecord({ nameKey: 'ole', state: 'open' });
    resetSpaceForTests();
    await prepareAccountSpace('ole', { fresh: true, deviceLabel: 'x' });
    const sync = vi.spyOn(SyncEngine.prototype, 'sync').mockResolvedValue({ type: 'busy', retryAt: Date.now() + 3_600_000 });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    const host = { profiles: { get: async () => null }, settings: { get: () => ({ profile: 'default' }), reload: async () => 'same' } };
    const ps = new PageSync(host as never, 'ole', 'Ole', keys).start();
    await vi.advanceTimersByTimeAsync(10);
    setPlaying(true);
    const n = sync.mock.calls.length;
    noteStored('mapNotes');
    await vi.advanceTimersByTimeAsync(4000);
    expect(sync.mock.calls.length).toBe(n);
    await vi.advanceTimersByTimeAsync(2000);
    expect(sync.mock.calls.length).toBe(n + 1);
    ps.stop();
  });

  it('the last push asks for the notes only when one was written in this game, after all the others, and not again while they are too big', async () => {
    expect(LAST_PUSH_KINDS).toEqual(['character', 'timers', 'settings', 'scriptData', 'comm', 'mapNotes']);
    const asked: string[][] = [];
    let size = 100;
    const prepare = vi.fn(async (kinds: readonly SyncKind[]): Promise<PreparedPush[]> => {
      asked.push([...kinds]);
      return kinds.includes('mapNotes') ? [{ kind: 'mapNotes', key: 'notes', serverId: 'x'.repeat(22), baseRev: 1, blob: new Uint8Array(size) }] : [];
    });
    const lp = new LastPush({ prepare, active: () => true, played: () => null, fetch: () => {}, idle: (fn) => fn(), delayMs: 100_000 });
    lp.noted('comm');
    await lp.prepare();
    expect(asked.at(-1)).toEqual(['character', 'timers', 'settings', 'scriptData', 'comm']);
    lp.noted('mapNotes');
    await lp.prepare();
    expect(asked.at(-1)).toEqual(LAST_PUSH_KINDS);
    expect(lp.requests().map((r) => r.kind)).toEqual(['mapNotes']);
    size = 70 * 1024;
    await lp.prepare();
    expect(lp.requests()).toEqual([]);
    await lp.prepare();
    expect(asked.at(-1)).not.toContain('mapNotes');
    lp.noted('mapNotes');
    await lp.prepare();
    expect(asked.at(-1)).toContain('mapNotes');
    lp.clear();
    await lp.prepare();
    expect(asked.at(-1)).not.toContain('mapNotes');
    lp.stop();
  });
});
