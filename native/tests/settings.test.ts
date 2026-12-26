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
import { NativeSettings, nativeSettingsSpec, withoutApart } from '../core/settings';
import { WeatherOwn } from '../core/weather-own';
import { SettingsStore } from '../../src/settings/store';
import { defaultSettings } from '../../src/settings/types';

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

// Character effects and Balloons are the app's own pair (weather.json) until it takes them into the settings. The mark
// `weather.apart` will say that it has: nothing here may set it before (ADR 0217).
describe('the mark that Character effects and Balloons stand by themselves', () => {
  const store = (factory: IDBFactory | null = null) => new SettingsStore({ win: null, storage: null, factory, weatherApart: false });

  it('is not set by the app: not in a new folder, not by a change, not by a stored record, not by a copy of the web\'s', async () => {
    const factory = new IDBFactory();
    const s = store(factory);
    await s.load();
    s.update((d) => void (d.weather.enabled = false));
    await s.flush();
    const again = store(factory);
    await again.load();
    again.update((d) => void (d.output.splitShare = 0.5));
    await again.flush();
    // the web's desktop settings, as `seedSettings` lays them here
    const web = defaultSettings();
    web.weather = { ...web.weather, enabled: false, body: true, balloons: true };
    expect(web.weather.apart).toBe(true);
    expect(await again.reload({ force: true, record: withoutApart(web) })).toBe('applied');
    again.update((d) => void (d.output.splitShare = 0.4));
    await again.flush();
    const db = await openWebcockpitDb(factory);
    const kept = (await idbRequest(db.transaction(STORE.settings).objectStore(STORE.settings).get('main'))) as { weather: object };
    for (const w of [s.get().weather, again.get().weather, kept.weather]) expect('apart' in w).toBe(false);
    // and what is shown until the pair is the app's own is what it was: nothing with the weather off
    expect(new WeatherOwn(null, () => {}, 'device').get(again.get().weather)).toEqual({ body: false, balloons: false });
  });

  it('is kept when a later app has set it', () => {
    const s = store();
    s.update(() => ({ weather: { apart: true, enabled: false, balloons: true } }));
    s.update((d) => void (d.output.splitShare = 0.4));
    expect(s.get().weather).toMatchObject({ apart: true, enabled: false, body: true, balloons: true });
  });

  it('leaves a record without a weather alone', () => {
    for (const r of [null, 1, {}, { weather: null }]) expect(withoutApart(r)).toEqual(r);
  });
});
