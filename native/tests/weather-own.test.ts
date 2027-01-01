// The pair in 0.2.0's `weather.json` goes into the settings, once (ADR 0217):
// not before the account has answered, not over another computer's, and not
// lost where 0.2.0 had copied the web's settings with their mark. The settings
// go between two folders through the app's own engine and a model of the service.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeAll, describe, expect, it } from 'vitest';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import { STORE, idbDone, idbRequest, openWebcockpitDb } from '../../src/core/db';
import { SettingsStore } from '../../src/settings/store';
import { defaultSettings } from '../../src/settings/types';
import { ServerModel, newLink, remoteFor } from '../../tests/unit/cloud-sync-model';
import { NativeSettings, nativeSettingsSpec } from '../core/settings';
import { Taken } from '../core/taken';
import { type Own, WeatherOwn } from '../core/weather-own';

type W = { enabled: boolean; body: boolean; balloons: boolean; apart?: true };
const record = (w: W, share = 0.3) => {
  const s = structuredClone(defaultSettings());
  const { apart: _, ...rest } = s.weather;
  return { ...s, output: { ...s.output, splitShare: share }, weather: { ...rest, ...w } };
};
let keys: SyncKeys;
beforeAll(async () => {
  Object.assign(globalThis, { IDBKeyRange });
  keys = await deriveKeys(makeRoot());
});

/** A folder of 0.2.0's, started with this version. */
async function folder(o: { stored?: object; pair?: Own; server?: ServerModel }) {
  const factory = new IDBFactory();
  const files = { weather: o.pair ? JSON.stringify({ 'account ole': o.pair, device: { body: true, balloons: true } }) : null, taken: null as string | null };
  const open = () => openWebcockpitDb(factory);
  if (o.stored) {
    const t = (await open()).transaction(STORE.settings, 'readwrite');
    t.objectStore(STORE.settings).put(o.stored, 'main');
    await idbDone(t);
  }
  const raw = async () => (await idbRequest((await open()).transaction(STORE.settings).objectStore(STORE.settings).get('main'))) as { weather: W; output: { splitShare: number } } | undefined;
  const records = idbSyncRecords(open, () => 'x');
  const start = async () => {
    const own = new WeatherOwn(files.weather, new Taken(files.taken, (t) => (files.taken = t)), 'account ole');
    const store = new SettingsStore({ win: null, storage: null, factory });
    own.begins(await raw());
    await store.load();
    const items = new NativeSettings(open, async (r) => {
      own.pulled(r);
      await store.reload({ force: true, record: r });
    }, false);
    const engine = new SyncEngine({
      local: items.over(idbLocalItems(open, {}, { type: 'desktop' })), records, remote: remoteFor(o.server ?? new ServerModel(), newLink()), keys,
      events: { emit: () => {} }, specs: SYNC_SPECS.map((s) => (s.kind === 'settings' ? nativeSettingsSpec : s)), yieldToGame: async () => {},
    });
    const sync = async () => {
      await store.flush();
      expect(await engine.sync()).toEqual({ type: 'synced' });
    };
    /** What is shown. */
    const shown = (): [boolean, boolean, boolean] => {
      const { weather } = store.get();
      const { body, balloons } = own.get(weather);
      return [weather.enabled, body, balloons];
    };
    return { own, store, sync, shown, answered: async () => (await sync(), await own.settle(store), await sync()) };
  };
  return { start, raw, files };
}

describe("0.2.0's pair", () => {
  it('is shown at once, and is in the settings when the account has answered; the file is read no more', async () => {
    const f = await folder({ stored: record({ enabled: false, body: true, balloons: false }), pair: { body: false, balloons: true } });
    const a = await f.start();
    expect(a.shown()).toEqual([false, false, true]);
    expect([(await f.raw())!.weather.apart, f.files.taken]).toEqual([undefined, null]);
    await a.answered();
    expect(a.shown()).toEqual([false, false, true]);
    expect((await f.raw())!.weather).toMatchObject({ enabled: false, body: false, balloons: true, apart: true });
    expect(JSON.parse(f.files.taken!)).toEqual({ 'weather.json': ['account ole'] });
    // 0.2.0 is used in between, and turns something: that is its own.
    f.files.weather = JSON.stringify({ 'account ole': { body: true, balloons: false } });
    const b = await f.start();
    await b.answered();
    expect(b.shown()).toEqual([false, false, true]);
  });

  it('a switch that is turned before the account has answered takes the pair with it', async () => {
    const f = await folder({ stored: record({ enabled: true, body: true, balloons: false }), pair: { body: false, balloons: false } });
    const a = await f.start();
    a.own.set(a.store, 'balloons', true);
    expect(a.shown()).toEqual([true, false, true]);
    await a.store.flush();
    expect((await f.raw())!.weather).toMatchObject({ body: false, balloons: true, apart: true });
  });

  it('is not lost in a folder where 0.2.0 had copied the web\'s settings with their mark', async () => {
    const f = await folder({ stored: record({ enabled: false, body: true, balloons: false, apart: true }), pair: { body: false, balloons: true } });
    const a = await f.start();
    await a.answered();
    expect(a.shown()).toEqual([false, false, true]);
  });

  it('nor when the folder has no settings yet: it was logged out in between', async () => {
    const server = new ServerModel();
    const first = await folder({ server, stored: record({ enabled: false, body: true, balloons: false, apart: true }) });
    await (await first.start()).answered();
    const again = await folder({ server, pair: { body: false, balloons: true } });
    const a = await again.start();
    await a.answered();
    expect(a.shown()).toEqual([false, false, true]);
  });

  it('the first computer to have this version decides, also of all else that was changed there', async () => {
    const server = new ServerModel();
    const old = record({ enabled: false, body: true, balloons: false });
    const one = await folder({ server, stored: old, pair: { body: true, balloons: false } });
    const two = await folder({ server, stored: old, pair: { body: false, balloons: true } });
    // (As they were under 0.2.0: both in step with the account.)
    for (const f of [one, two]) await (await f.start()).sync();
    const a = await one.start();
    await a.answered();
    a.store.update({ output: { splitShare: 0.6 } });
    await a.sync();
    // The other was off for a month, with the settings as they were then.
    const b = await two.start();
    expect(b.shown()).toEqual([false, false, true]);
    await b.answered();
    expect(b.shown()).toEqual([false, true, false]);
    expect([b.store.get().output.splitShare, b.own.waits]).toEqual([0.6, false]);
    expect(JSON.parse(two.files.taken!)).toEqual({ 'weather.json': ['account ole'] });
    // And the next change anywhere wins.
    b.own.set(b.store, 'balloons', true);
    await b.sync();
    await a.sync();
    expect(a.shown()).toEqual([false, true, true]);
  });

  it('without a pair the settings say it, by the web\'s own rule', async () => {
    const bare = await (await folder({ stored: record({ enabled: false, body: true, balloons: true }) })).start();
    expect(bare.shown()).toEqual([false, false, false]);
    const web = await (await folder({ stored: record({ enabled: false, body: true, balloons: true, apart: true }) })).start();
    expect(web.shown()).toEqual([false, true, true]);
  });
});

it.each(['', '[]', '{"device":true}', '{"device":{"body":1}}', '{'])('a file that does not read is no file: %s', (text) => {
  expect(new WeatherOwn(text, new Taken(text, () => {}), 'device').get({ body: true, balloons: true })).toEqual({ body: true, balloons: true });
});
