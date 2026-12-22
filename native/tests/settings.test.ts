// The app's settings item beside the web client's own engine, as it is:
// neither touches the other's.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeAll, describe, expect, it } from 'vitest';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { type OpenDb, idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import { STORE, idbDone, idbRequest, openWebcockpitDb } from '../../src/core/db';
import { ServerModel, newLink, remoteFor } from '../../tests/unit/cloud-sync-model';
import { NativeSettings, nativeSettingsSpec } from '../core/settings';

const settings = (size: number): Record<string, unknown> => ({ version: 1, appearance: { size } });
let keys: SyncKeys;
beforeAll(async () => {
  Object.assign(globalThis, { IDBKeyRange });
  keys = await deriveKeys(makeRoot());
});

function device(server: ServerModel, app: boolean, untouched = false) {
  let db: Promise<IDBDatabase> | null = null;
  const open: OpenDb = () => (db ??= openWebcockpitDb(new IDBFactory(), 'webcockpit-u-ole', { create: true }));
  const events: string[] = [];
  const took: unknown[] = [];
  const own = new NativeSettings(open, async (r) => void took.push(r), untouched);
  const local = idbLocalItems(open, {}, { type: 'desktop' });
  const engine = new SyncEngine({
    local: app ? own.over(local) : local,
    records: idbSyncRecords(open, () => 'x'),
    remote: remoteFor(server, newLink()),
    keys,
    events: { emit: (e) => void events.push(e.type) },
    specs: SYNC_SPECS.map((s) => (app && s.kind === 'settings' ? nativeSettingsSpec : s)),
    yieldToGame: async () => {},
  });
  const store = async (mode: IDBTransactionMode) => (await open()).transaction(STORE.settings, mode);
  return {
    own, engine, events, took,
    sync: async () => expect(await engine.sync()).toEqual({ type: 'synced' }),
    set: async (n: number) => {
      const t = await store('readwrite');
      t.objectStore(STORE.settings).put(settings(n), 'main');
      await idbDone(t);
    },
    get: async () => idbRequest((await store('readonly')).objectStore(STORE.settings).get('main')),
    keys: async () => idbRequest((await store('readonly')).objectStore(STORE.settings).getAllKeys()),
  };
}

describe("the app's settings item", () => {
  it('and the web client leave each other alone, through changes on both sides', async () => {
    const server = new ServerModel();
    const web = device(server, false);
    const app = device(server, true);
    await web.set(20);
    await app.set(5);
    for (let i = 0; i < 3; i++) for (const d of [app, web]) await d.sync();
    expect([await web.get(), await app.get()]).toEqual([settings(20), settings(5)]);
    await web.set(21);
    await app.set(6);
    for (let i = 0; i < 3; i++) for (const d of [web, app]) await d.sync();
    expect([await web.get(), await app.get()]).toEqual([settings(21), settings(6)]);
    // The web keeps nothing of it among its settings, has nothing to push or say, and asks for no update.
    expect(await web.keys()).toEqual(['main']);
    for (const d of [web, app]) {
      expect(await d.engine.unsynced()).toEqual([]);
      expect(d.engine.status.get()).toMatchObject({ state: 'synced', waiting: 0 });
      expect(d.events).not.toContain('newer');
    }
    // A new web client and a new app each get their own.
    const web2 = device(server, false);
    const app2 = device(server, true, true);
    await app2.set(1);
    await web2.sync();
    await app2.sync();
    expect([await web2.get(), await app2.get()]).toEqual([settings(21), settings(6)]);
    expect(app2.took).toEqual([settings(6)]);
  });

  it('a new folder pushes nothing before it is settled; then its changes go both ways', async () => {
    const server = new ServerModel();
    const a = device(server, true, true);
    await a.set(1);
    await a.sync();
    expect(a.own.taken).toBe(false);
    const b = device(server, true, true);
    await b.sync();
    expect(await b.get()).toBeUndefined();
    a.own.untouched = false;
    await a.sync();
    await b.sync();
    expect(await b.get()).toEqual(settings(1));
    await b.set(2);
    await b.sync();
    await a.sync();
    expect(await a.get()).toEqual(settings(2));
  });
});
