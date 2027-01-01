// The looks: chosen here and in the web client, the newest first; others' asked
// for, the player's told only when it may be; and what a pane is given to draw.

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
import { imagesKept, writing } from '../core/cloud';
import { Looks } from '../core/looks';
import { LookPicker } from '../core/ui/look-picker';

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
  function device(server: ServerModel, app: boolean, writes: string[] = ['profile'], ready = async (): Promise<void> => {}) {
    const open = dbs();
    const puts: string[] = [];
    const remote = remoteFor(server, newLink());
    const counted = { ...remote, changes: remote.changes.bind(remote), put: (...a: Parameters<typeof remote.put>) => (puts.push(a[0]), remote.put(...a)), remove: (...a: Parameters<typeof remote.remove>) => (puts.push(a[0]), remote.remove(...a)) };
    const local = idbLocalItems(open, {}, { type: 'desktop' });
    const engine = new SyncEngine({
      local: app ? imagesKept(local) : local,
      records: idbSyncRecords(open, () => 'x'),
      remote: app ? writing(counted, new Set(writes), ready) : counted,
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

  const names = async (d: ReturnType<typeof device>): Promise<Record<string, string>> => Object.fromEntries(Object.entries((await d.get())[0].names as Record<string, { look: { id?: string } }>).map(([k, e]) => [k, e.look.id ?? 'auto']));

  it('come as they are, and nothing goes back from an app that chose nothing', async () => {
    const server = new ServerModel();
    const web = device(server, false);
    for (const writes of [['profile'], ['looks', 'lookImage']]) {
      const app = device(server, true, writes);
      for (const [n, images] of [[{ ole: lib('a', 1), borin: lib('b', 2) }, [image('one')]], [{ ole: lib('c', 3), borin: lib('b', 2) }, [image('two')]], [{ ole: lib('c', 3), borin: lib('b', 2), mira: lib('d', 4) }, []]] as [object, object[]][]) {
        await web.set(n, images);
        await web.sync();
        await app.sync();
        await app.sync();
        expect(await app.get()).toEqual([{ names: n }, images]);
        expect(await app.engine.unsynced()).toEqual([]);
      }
      expect(app.puts).toEqual([]);
    }
  });

  it('a choice of the app’s stays here while none may go, and is counted', async () => {
    const server = new ServerModel();
    const [web, app] = [device(server, false), device(server, true)];
    await web.set({ ole: lib('web', 5), borin: lib('b', 1) }, []);
    await web.sync();
    await app.set({ ole: lib('app', 9), mira: lib('m', 2) }, [image('mine')]);
    for (let n = 0; n < 2; n++) {
      await app.sync();
      expect(await names(app)).toEqual({ ole: 'app', borin: 'b', mira: 'm' });
      expect((await app.engine.unsynced()).map((u) => u.kind).sort()).toEqual(['lookImage', 'looks']);
    }
    await web.set({ ole: lib('web', 5), borin: lib('later', 12) }, []);
    await web.sync();
    await app.sync();
    expect(await names(app)).toEqual({ ole: 'app', borin: 'later', mira: 'm' });
    expect(app.puts).toEqual([]);
    expect(await names(web)).toEqual({ ole: 'web', borin: 'later' });
  });

  it('go both ways when they may, the newest of each name first, and nothing before the backup', async () => {
    const server = new ServerModel();
    let ready = 0;
    const web = device(server, false);
    const app: ReturnType<typeof device> = device(server, true, ['looks', 'lookImage'], async () => {
      expect(app.puts).toHaveLength(ready++);
    });
    await web.set({ ole: lib('web', 5), borin: lib('b', 8) }, []);
    await web.sync();
    // (A fresh app with choices of its own, older and newer than the account's.)
    await app.set({ ole: lib('app', 9), borin: lib('old', 3) }, [image('mine')]);
    await app.sync();
    await web.sync();
    for (const d of [web, app]) {
      expect(await names(d)).toEqual({ ole: 'app', borin: 'b' });
      expect((await d.get())[1]).toEqual([image('mine')]);
    }
    expect(ready).toBe(2);
    // An empty app writes nothing over it.
    const empty = device(server, true, ['looks', 'lookImage']);
    await empty.sync();
    expect(empty.puts).toEqual([]);
    expect(await names(empty)).toEqual({ ole: 'app', borin: 'b' });
  });
});

describe('others’ looks', () => {
  const asked: [string, string, string][] = [];
  let answers: Record<string, () => unknown>;
  let cloud: string | null;
  let writes: string[];
  let took: (name: string, file: Uint8Array | null) => Promise<boolean>;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv('DEV', false); // (the web's dev server asks nothing)
    asked.length = 0;
    cloud = 'http://127.0.0.1:1';
    writes = [];
    took = async () => true;
    answers = {
      '/api/config': () => ({ flags: { looks: true } }),
      '/api/look/find': () => ({ looks: { mira: { race: 'hobbit', subrace: null, sex: 'female', token: null, image: IMAGE }, borin: { race: 'dwarf', subrace: null, sex: 'male', token: 'dwarf-m-mage' } } }),
      [`/api/look/img/${IMAGE}`]: () => new Uint8Array([1, 2, 3]),
    };
    const kept = new Map<string, string>();
    vi.stubGlobal('indexedDB', new IDBFactory());
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal('host', { cloud: () => cloud, cloudWrites: () => writes });
    vi.stubGlobal('paintPicture', (name: string, file: Uint8Array | null) => took(name, file));
    vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
      asked.push([init.method ?? 'GET', url, String(init.body ?? '')]);
      const a = (answers[`${init.method} ${url}`] ?? answers[url])?.();
      return { ok: a !== undefined, status: a === undefined ? 404 : a === null ? 204 : 200, json: async () => a, arrayBuffer: async () => (a as Uint8Array).slice().buffer };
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
    return { game, looks, group, face, wait, share: share_ };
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

  it('nothing is asked without the service or its flag, and nothing told where it may not be', async () => {
    cloud = null;
    let a = start();
    a.group('Mira');
    await a.wait();
    expect(asked).toEqual([]);
    cloud = 'http://127.0.0.1:1';
    a = start(false);
    a.group('Mira');
    await a.wait();
    // (Asking does not hang on what is told: the web's rule.)
    expect(asked.map(([, u]) => u)).toEqual(['/api/config', '/api/look/find']);
    a.share(true);
    a.share(false);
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

  it('the character’s look is told once, again when it changes, and goes with the switch', async () => {
    writes = ['looks'];
    for (const [m, u] of [['PUT', '/api/look'], ['DELETE', '/api/look']] as const) answers[`${m} ${u}`] = () => null;
    const a = start(false);
    await a.wait();
    const told = (): string[] => asked.filter(([, u]) => u === '/api/look').map(([m, , b]) => `${m} ${b.replace(/"key":"[^"]*",?/, '')}`);
    expect(told()).toEqual([]);
    a.share(true);
    await a.wait();
    a.group('Mira');
    await a.wait();
    const plain = (token: string): string => `PUT {"name":"ole","race":"dwarf","subrace":null,"sex":null,"token":${token}}`;
    expect(told()).toEqual([plain('null')]);
    a.looks.store.preview('Ole', { src: 'lib', id: 'dwarf-m-mage' });
    await a.wait();
    expect(told()).toHaveLength(1);
    a.looks.store.choose('Ole', { src: 'lib', id: 'dwarf-m-mage' }, true);
    await a.wait();
    a.share(false);
    await a.wait();
    expect(told().slice(1)).toEqual([plain('"dwarf-m-mage"'), 'DELETE {}']);
    // At a login the guest's rows go by the guest's key.
    a.share(true);
    await a.wait();
    await Promise.all([a.looks.release(), a.wait()]);
    expect(told().at(-1)).toBe('DELETE {}');
    expect(new Set(asked.filter(([, u]) => u === '/api/look').map(([, , b]) => (JSON.parse(b) as { key: string }).key)).size).toBe(1);
  });

  it('a look chosen for a character that is not played is kept by its name and told to nobody', async () => {
    writes = ['looks'];
    answers['PUT /api/look'] = () => null;
    const a = start();
    await a.wait();
    const told = (): string[] => asked.filter(([, u]) => u === '/api/look').map(([, , b]) => (JSON.parse(b) as { name: string }).name);
    expect(told()).toEqual(['ole']);
    const subject = { name: 'Nimloth', race: 'Elf', subrace: 'Silvan elf', sex: 'female' as const, level: 22 };
    const open = () => new LookPicker({ changed: () => {}, pop: () => {} } as never, { looks: a.looks, game: a.game, login: () => false } as never, { name: 'Nimloth', self: true, subject }) as unknown as { look(): { auto: unknown; text: string; name: string }; choose(l: object): void; finish(keep: boolean): void };
    let p = open();
    expect(p.look()).toMatchObject({ name: 'Nimloth', text: expect.stringContaining('female'), auto: { kind: 'drawn', sex: 'female' } });
    p.choose({ src: 'lib', id: 'elf-f-noldor' });
    expect(a.looks.store.lookFor('Nimloth')).toEqual({ src: 'lib', id: 'elf-f-noldor' });
    p.finish(false);
    expect(a.looks.store.lookFor('Nimloth')).toBeNull();
    p = open();
    p.choose({ src: 'lib', id: 'elf-f-noldor' });
    p.finish(true);
    await a.wait();
    expect(a.looks.store.stored('nimloth')).toEqual({ src: 'lib', id: 'elf-f-noldor' });
    expect(a.looks.store.stored('Ole')).toBeNull();
    expect(told()).toEqual(['ole']);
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
