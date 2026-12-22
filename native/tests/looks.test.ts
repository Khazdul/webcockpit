// The looks: read from the account and never written, others' asked for and
// nothing told, and what a pane is given to draw.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { resetConfigForTest } from '../../src/cloud/config';
import { type OpenDb, idbLocalItems, idbSyncRecords } from '../../src/cloud/space/local';
import { SyncEngine } from '../../src/cloud/sync/engine';
import { SYNC_SPECS } from '../../src/cloud/sync/items';
import type { SyncKeys } from '../../src/cloud/sync/types';
import type { BusEvents } from '../../src/core/types';
import { STORE, idbDone, idbRequest, openWebcockpitDb } from '../../src/core/db';
import { GameState } from '../../src/gmcp/state';
import { defaultSettings } from '../../src/settings/types';
import { ServerModel, newLink, remoteFor } from '../../tests/unit/cloud-sync-model';
import { looksAsRead, writing } from '../core/cloud';
import { Looks } from '../core/looks';

const IMAGE = 'A'.repeat(22);
const image = (label: string) => ({ id: IMAGE, label, webp: 'UklGRg==', created: 1 });
const lib = (id: string, at: number) => ({ look: { src: 'lib', id }, at });
const dbs = (): OpenDb => {
  let db: Promise<IDBDatabase> | null = null;
  return () => (db ??= openWebcockpitDb(new IDBFactory(), 'webcockpit-u-ole', { create: true }));
};

describe('the account’s looks', () => {
  let keys: SyncKeys;
  beforeAll(async () => {
    Object.assign(globalThis, { IDBKeyRange });
    keys = await deriveKeys(makeRoot());
  });
  function device(server: ServerModel, app: boolean) {
    const open = dbs();
    const puts: string[] = [];
    const remote = remoteFor(server, newLink());
    const counted = { ...remote, changes: remote.changes.bind(remote), put: (...a: Parameters<typeof remote.put>) => (puts.push(a[0]), remote.put(...a)), remove: (...a: Parameters<typeof remote.remove>) => (puts.push(a[0]), remote.remove(...a)) };
    const local = idbLocalItems(open, {}, { type: 'desktop' });
    const engine = new SyncEngine({
      local: app ? looksAsRead(local) : local,
      records: idbSyncRecords(open, () => 'x'),
      remote: app ? writing(counted, new Set(['profile']), async () => {}) : counted,
      keys,
      specs: SYNC_SPECS.filter((s) => s.kind === 'looks' || s.kind === 'lookImage'),
      yieldToGame: async () => {},
    });
    const tx = async (store: string, mode: IDBTransactionMode) => (await open()).transaction(store, mode);
    return {
      puts, engine,
      sync: async () => expect(await engine.sync()).toEqual({ type: 'synced' }),
      set: async (names: object, images: object[]) => {
        const t = await tx(STORE.looks, 'readwrite');
        t.objectStore(STORE.looks).put({ names }, 'looks');
        await idbDone(t);
        const i = await tx(STORE.lookImages, 'readwrite');
        i.objectStore(STORE.lookImages).clear();
        for (const x of images) i.objectStore(STORE.lookImages).put(x);
        await idbDone(i);
      },
      get: async () => [await idbRequest((await tx(STORE.looks, 'readonly')).objectStore(STORE.looks).get('looks')), await idbRequest((await tx(STORE.lookImages, 'readonly')).objectStore(STORE.lookImages).getAll())],
    };
  }

  it('come as they are, also with a name or an image gone, and nothing waits or goes back', async () => {
    const server = new ServerModel();
    const web = device(server, false);
    const app = device(server, true);
    for (const [names, images] of [
      [{ ole: lib('a', 1), borin: lib('b', 2) }, [image('one')]],
      [{ ole: lib('c', 3) }, [image('two')]],
      [{ ole: lib('c', 3), mira: lib('d', 4) }, []],
    ] as [object, object[]][]) {
      await web.set(names, images);
      await web.sync();
      await app.sync();
      await app.sync();
      expect(await app.get()).toEqual([{ names }, images]);
      expect(await app.engine.unsynced()).toEqual([]);
      expect(app.engine.status.get()).toMatchObject({ state: 'synced', waiting: 0 });
    }
    expect(app.puts).toEqual([]);
    expect(web.puts.length).toBeGreaterThan(0);
  });
});

describe('others’ looks', () => {
  const asked: [string, string, string][] = [];
  let answers: Record<string, () => unknown>;
  let cloud: string | null;
  let took: (name: string, file: Uint8Array | null) => Promise<boolean>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('DEV', false); // (the web's dev server asks nothing)
    asked.length = 0;
    cloud = 'http://127.0.0.1:1';
    took = async () => true;
    answers = {
      '/api/config': () => ({ flags: { looks: true } }),
      '/api/look/find': () => ({ looks: { mira: { race: 'hobbit', subrace: null, sex: 'female', token: null, image: IMAGE }, borin: { race: 'dwarf', subrace: null, sex: 'male', token: 'dwarf-m-mage' } } }),
      [`/api/look/img/${IMAGE}`]: () => new Uint8Array([1, 2, 3]),
    };
    const kept = new Map<string, string>();
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal('host', { cloud: () => cloud });
    vi.stubGlobal('paintPicture', (name: string, file: Uint8Array | null) => took(name, file));
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      asked.push([init.method ?? 'GET', url, String(init.body ?? '')]);
      const a = answers[url]?.();
      return { ok: a !== undefined, status: a === undefined ? 404 : 200, json: async () => a, arrayBuffer: async () => (a as Uint8Array).slice().buffer };
    });
    resetConfigForTest();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  function start(share = true) {
    const settings = { ...defaultSettings() };
    settings.character = { ...settings.character, shareLook: share };
    let told: ((n: typeof settings, p: typeof settings) => void)[] = [];
    const game = new GameState();
    const looks = new Looks(game, { get: () => settings, subscribe: (fn: never) => ((told = [...told, fn]), () => {}) } as never, dbs());
    const say = (pkg: string, data: unknown): void => void game.take({ pkg, data } as unknown as BusEvents['gmcp']);
    say('Char.Name', { name: 'Ole' });
    say('Char.StatusVars', { race: 'Dwarf' });
    const group = (...names: string[]): void => say('Group.Set', [{ id: 1, name: 'Ole', type: 'you' }, { id: 99, name: 'a pony', type: 'npc', label: 'P' }, ...names.map((name, i) => ({ id: i + 2, name, type: 'ally' }))]);
    const face = (name: string) => {
      const t = looks.member(game.group.list().find((m) => m.name === name)!);
      return looks.face(t.look, t.alt, 't');
    };
    const wait = (ms = 3000): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
    const share_ = (on: boolean): void => {
      const was = { ...settings };
      settings.character = { ...settings.character, shareLook: on };
      for (const fn of told) fn(settings, was);
    };
    return { looks, group, face, wait, share: share_ };
  }

  it('are asked for once, the players of the group only, and nothing is told', async () => {
    const a = start();
    a.group('Borin', 'Mira');
    await a.wait();
    a.group('Mira', 'Borin');
    await a.wait();
    expect(asked.map(([m, u]) => `${m} ${u}`)).toEqual(['GET /api/config', 'POST /api/look/find']);
    expect(JSON.parse(asked[1]![2])).toEqual({ names: ['borin', 'mira'] });
    expect(a.face('Borin').art).toEqual({ image: 'tokens/t/dwarf-m-mage.webp' });
  });

  it('nothing without the service, the switch or its flag', async () => {
    cloud = null;
    let a = start();
    a.group('Mira');
    await a.wait();
    expect(asked).toEqual([]);
    cloud = 'http://127.0.0.1:1';
    a = start(false);
    a.group('Mira');
    await a.wait();
    expect(asked).toEqual([]);
    a.share(true);
    await a.wait();
    expect(asked.length).toBe(2);
    answers['/api/config'] = () => ({ flags: { looks: false } });
    resetConfigForTest();
    asked.length = 0;
    a = start();
    a.group('Nemo');
    await a.wait();
    expect(asked.map(([, u]) => u)).toEqual(['/api/config']);
  });

  it('a shared image is fetched once, and drawn when the painter has it', async () => {
    const a = start();
    a.group('Mira');
    await a.wait();
    expect(a.face('Mira').look.kind).toBe('drawn');
    await a.wait();
    expect(a.face('Mira')).toMatchObject({ look: { kind: 'pub' }, art: { image: `held:pub:${IMAGE}` } });
    const b = start();
    b.group('Mira');
    b.face('Mira');
    await b.wait();
    expect(b.face('Mira').look.kind).toBe('pub');
    expect(asked.filter(([, u]) => u.startsWith('/api/look/img/')).length).toBe(1);
    await Promise.all([b.looks.forget(), b.wait()]);
    expect(localStorage.getItem('wc.lookDir')).toBeNull();
  });

  it('a bad picture is none, and one that did not come is asked for again after a while', async () => {
    took = async () => false;
    const a = start();
    a.group('Mira');
    await a.wait();
    a.face('Mira');
    await a.wait();
    expect(a.face('Mira').look.kind).toBe('drawn');
    vi.stubGlobal('indexedDB', new IDBFactory());
    took = async () => true;
    const img = answers[`/api/look/img/${IMAGE}`]!;
    delete answers[`/api/look/img/${IMAGE}`];
    const b = start();
    b.group('Mira');
    await b.wait();
    b.face('Mira');
    await b.wait();
    b.face('Mira');
    await b.wait();
    const n = asked.length;
    answers[`/api/look/img/${IMAGE}`] = img;
    await b.wait(5 * 60_000);
    b.face('Mira');
    await b.wait();
    expect(asked.length).toBe(n + 1);
    expect(b.face('Mira').look.kind).toBe('pub');
  });
});
