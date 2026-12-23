// What may delete a run's text in the account (core/runs.ts `runUploads`):
// the player's own Delete in History, after the day's copy of the account
// and the run's tombstone, and nothing else. IndexedDB is fake-indexeddb,
// the service the web client's model of it.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { deriveKeys, makeRoot, opaqueId } from '../../src/cloud/crypto';
import { inlineRunBodyCodec, runBodyPort } from '../../src/cloud/runs/body-client';
import type { RunCloudRow, RunRemote } from '../../src/cloud/runs/types';
import { resetRunsViewForTests } from '../../src/cloud/runs-view';
import type { PageRuns } from '../../src/cloud/space/runtime';
import { type OpenDb, idbLocalItems, idbSyncRecords, readMeta } from '../../src/cloud/space/local';
import { prepareAccountSpace, resetSpaceConnsForTests } from '../../src/cloud/space/spaces';
import { ItemCodec } from '../../src/cloud/sync/codec';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS_WITH_RUNS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import type { Recorder } from '../../src/capture/recorder';
import { STORE, idbDone, idbRequest } from '../../src/core/db';
import { resetSpaceForTests } from '../../src/core/space';
import { setRunCloudHook } from '../../src/runs/cloud-hook';
import { RunLibrary } from '../../src/runs/library';
import { RUN_BODY_DELETES, RunStore } from '../../src/runs/store';
import type { Session } from '../../src/runs/stitch';
import { ServerModel, newLink, remoteFor, runRemoteFor } from '../../tests/unit/cloud-sync-model';
import { Downloads } from '../core/downloads';
import { Runs, runUploads } from '../core/runs';

const store = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};
let keys: SyncKeys;
beforeEach(async () => {
  for (const s of ['localStorage', 'sessionStorage']) vi.stubGlobal(s, store());
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  resetSpaceForTests();
  resetSpaceConnsForTests();
  resetRunsViewForTests();
  setRunCloudHook(null);
  keys ??= await deriveKeys(makeRoot());
});
afterEach(() => vi.unstubAllGlobals());

const NOW = Date.now() * 1000;
const DAY = 86_400e6;
const sid = (id: string): Promise<string> => opaqueId(keys.idKey, 'run', id);

async function run(open: OpenDb, runId: string, saved: boolean, startedUs = NOW - DAY): Promise<void> {
  const t = (await open()).transaction([STORE.runs, STORE.runChunks], 'readwrite');
  const done = idbDone(t);
  t.objectStore(STORE.runs).put({ runId, character: 'Gandalf', startedUs, endedUs: startedUs + 10, sealed: true, bytes: 10, lines: 1, saved, rating: 0, savedUs: null });
  t.objectStore(STORE.runChunks).put({ runId, seq: 0, firstUs: startedUs, lastUs: startedUs, text: 'a line\n' });
  await done;
}
const rows = async (open: OpenDb): Promise<RunCloudRow[]> => (await idbRequest((await open()).transaction(STORE.runCloud).objectStore(STORE.runCloud).getAll())) as RunCloudRow[];
const asked = async (open: OpenDb): Promise<unknown> => (await readMeta(open, [RUN_BODY_DELETES]))[RUN_BODY_DELETES];

/** One of the account's devices: its space, its sync and its queue, as core/cloud.ts puts them together. `log`: what reached the service. */
async function device(name: string, server: ServerModel) {
  const open = await prepareAccountSpace(name, { fresh: true, deviceLabel: name });
  const lib = new RunLibrary(new RunStore(await open()), { locks: null, storage: null });
  const log: string[] = [];
  let ready = true;
  const make = () => {
    const local = idbLocalItems(open, {}, { type: 'desktop', runServerId: sid });
    const records = idbSyncRecords(open, () => name);
    const items = remoteFor(server, newLink());
    let uploads: PageRuns | null = null;
    const engine = new SyncEngine({
      local, records, keys,
      remote: { ...items, put: items.put.bind(items), changes: items.changes.bind(items), remove: async (...a) => (log.push('tombstone'), items.remove(...a)) },
      specs: SYNC_SPECS_WITH_RUNS.filter((s) => s.kind === 'run'),
      events: { emit: (e) => uploads?.engineEvent(e) },
    });
    const bodies = runRemoteFor(server, newLink());
    const remote: RunRemote = { ...bodies, remove: async (id) => (log.push(`body ${id}`), bodies.remove(id)) };
    uploads = runUploads({
      open, local, records, engine, remote, dataKey: keys.dataKey, codec: new ItemCodec(keys),
      body: runBodyPort(keys.dataKey, inlineRunBodyCodec()),
      ready: async () => {
        log.push('copy');
        if (!ready) throw new Error('no copy');
      },
      sync: () => {}, lost: () => {}, blocked: () => false,
    });
    return { engine, uploads };
  };
  let on = make();
  await on.uploads.start();
  const sync = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) {
      const r = await on.engine.sync();
      expect(r.type).toBe('synced');
      await on.uploads.afterSync(r, on.engine.status.get());
      await on.uploads.idle();
      await new Promise((f) => setTimeout(f, 30));
    }
  };
  return {
    open, lib, log, sync,
    session: async (id: string): Promise<Session> => (await lib.listSessions(NOW, { remote: true })).find((s) => s.id === id)!,
    remove: (id: string) => (on.uploads.queue as unknown as { remote: RunRemote }).remote.remove(id),
    copies: (can: boolean) => (ready = can),
    /** The program starts again: it remembers nothing it uploaded. */
    again: async () => {
      on.uploads.stop();
      on = make();
      await on.uploads.start();
      log.length = 0;
    },
  };
}
/** Two saved runs of the account, uploaded by an earlier start. */
async function uploaded(server: ServerModel) {
  const a = await device('ole', server);
  await run(a.open, 'r1', true);
  await run(a.open, 'r2', true, NOW - 3 * DAY);
  await a.sync();
  expect(server.bodies.size).toBe(2);
  await a.again();
  return a;
}

it('brings the account\'s runs to another machine, and writes nothing there', async () => {
  const server = new ServerModel().enableRuns();
  await uploaded(server);
  const b = await device('ole2', server);
  await b.sync();
  expect(await b.lib.store.listRuns()).toEqual([]);
  b.log.length = 0;
  await new Downloads(async () => (await b.lib.cloudRows()).values(), () => true).run();
  expect((await b.lib.store.listRuns()).map((r) => [r.runId, r.saved]).sort()).toEqual([['r1', true], ['r2', true]]);
  expect((await b.lib.chainLog(['r1']))[0]!.text).toBe('a line\n');
  expect((await rows(b.open)).map((r) => r.state)).toEqual(['up', 'up']);
  await b.sync();
  expect(b.log).toEqual([]);
  expect(server.bodies.size).toBe(2);
});

it('refuses a body it did not upload and nobody asked to delete', async () => {
  const server = new ServerModel().enableRuns();
  const a = await uploaded(server);
  for (const id of [await sid('r1'), 'made-up']) await expect(a.remove(id)).rejects.toMatchObject({ kind: 'refused' });
  expect(a.log).toEqual([]);
  expect(server.bodies.size).toBe(2);
});

it('deletes what the player deleted, after the copy and the tombstone, and nothing more', async () => {
  const server = new ServerModel().enableRuns();
  const a = await uploaded(server);
  await a.lib.remove(await a.session('r1'));
  expect(await asked(a.open)).toEqual({ r1: await sid('r1') });
  // The account still lists the run.
  await expect(a.remove(await sid('r1'))).rejects.toMatchObject({ kind: 'refused' });
  expect(a.log).toEqual([]);
  // Without today's copy it waits.
  a.copies(false);
  await a.sync();
  expect(a.log.filter((l) => l.startsWith('body'))).toEqual([]);
  expect(server.bodies.size).toBe(2);
  a.copies(true);
  a.log.length = 0;
  await a.sync();
  expect(a.log).toEqual(['copy', `body ${await sid('r1')}`]);
  expect([...server.bodies.keys()]).toEqual([await sid('r2')]);
  expect(await asked(a.open)).toBeUndefined();
});

it('the tombstone is the first of the two', async () => {
  const server = new ServerModel().enableRuns();
  const a = await uploaded(server);
  await a.lib.remove(await a.session('r1'));
  await a.sync();
  expect(a.log).toEqual(['tombstone', 'copy', `body ${await sid('r1')}`]);
});

it('nothing else asks for a body\'s end', async () => {
  const server = new ServerModel().enableRuns();
  const a = await uploaded(server);
  const quiet = async (): Promise<void> => {
    expect(await asked(a.open)).toBeUndefined();
    await a.sync();
    expect(a.log).toEqual([]);
    expect(server.bodies.size).toBe(2);
  };
  // What is too old goes from the folder.
  await run(a.open, 'old', false, NOW - 20 * DAY);
  await run(a.open, 'new', false);
  expect(await a.lib.sweep(NOW)).toBe(1);
  await quiet();
  // `#runs remove`: one nobody saved; a saved one is refused.
  const said: string[] = [];
  const runs = new Runs({ getStore: async () => a.lib.store, flush: async () => {}, runId: null } as unknown as Recorder, { request: async () => {} } as never, (t) => said.push(t));
  await runs.command('');
  const at = (id: string): Promise<number> => a.lib.listSessions(NOW, { remote: true }).then((l) => 1 + l.findIndex((s) => s.runs[0]!.runId === id));
  await runs.command(`remove ${await at('r1')}`);
  expect(said.at(-1)).toContain('delete it in History');
  await runs.command(`remove ${await at('new')}`);
  expect(said.at(-1)).toContain('Removed');
  await quiet();
  // A backup laid back.
  const file = await a.lib.backup();
  expect(await a.lib.restore(file)).toEqual({ added: 0, skipped: 2 });
  await quiet();
  // The space is made anew (a log out): the account is read again, nothing of it goes.
  const b = await device('olb', server);
  await b.sync();
  expect((await rows(b.open)).map((r) => r.state)).toEqual(['remote', 'remote']);
  expect(await b.lib.restore(file)).toEqual({ added: 2, skipped: 0 });
  await b.sync();
  expect([await asked(b.open), b.log, server.bodies.size]).toEqual([undefined, [], 2]);
  // Deleted on that device: gone here by the sync, and this one asks for nothing.
  await b.lib.remove(await b.session('r2'));
  await b.sync();
  expect(server.bodies.size).toBe(1);
  await a.sync();
  expect(await a.session('r2')).toBeUndefined();
  expect([await asked(a.open), a.log]).toEqual([undefined, []]);
});
