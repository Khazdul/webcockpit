// Stage 89 (ADR 0184): the prepared last push. The engine's
// `preparePushes` against the in-memory server model (only dirty items, no
// writes; a push sent by "keepalive" without its record is adopted by the
// next sync, a stale one is a 409 that overwrites nothing, for every kind it
// carries); the pure order and budget (`lastRequests`); and the page's
// wiring (runtime.ts + last-push.ts: prepared a few seconds after a write
// in play, fired once on pagehide or hidden, only in a live game of an
// account's space).

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deriveKeys, makeRoot } from '../../src/cloud/crypto';
import { LAST_PUSH_BUDGET, LAST_PUSH_KINDS, LastPush, lastRequests } from '../../src/cloud/space/last-push';
import { type SyncFetch, fetchRemote } from '../../src/cloud/space/remote';
import { PageSync } from '../../src/cloud/space/runtime';
import { prepareAccountSpace, resetSpaceConnsForTests } from '../../src/cloud/space/spaces';
import { utcDay } from '../../src/cloud/sync/items';
import type { Body, PreparedPush, SyncKeys } from '../../src/cloud/sync/types';
import { resetSyncViewForTests, setPlaying } from '../../src/cloud/sync-view';
import { STORE, idbDone } from '../../src/core/db';
import { holdGameLock, resetSpaceForTests, writeSpaceRecord } from '../../src/core/space';
import { noteStored } from '../../src/core/store-events';
import { type CharacterItem, withSnapshot } from '../../src/gmcp/character-record';
import { SETTINGS_VERSION } from '../../src/settings/types';
import { type Answer, Device, ServerModel } from './cloud-sync-model';

const NOV30 = Date.UTC(2026, 10, 30, 18);

async function account(n = 2) {
  const server = new ServerModel();
  const keys = await deriveKeys(makeRoot());
  const clock = { t: NOV30, now() { return this.t; } };
  const devices = Array.from({ length: n }, (_, i) => new Device(server, keys, i === 0 ? 'desktop, Firefox' : 'phone', clock));
  return { server, keys, clock, devices };
}

const rasta = (at = NOV30, level = 74): Body => withSnapshot(null, 'Rasta', { at, race: 'Orc', level }) as unknown as Body;
const levelOf = (d: Device): number | undefined => (d.local.get('character', 'rasta') as unknown as CharacterItem | undefined)?.snap.level;
const settingsOf = (look: string): Body => ({ type: 'desktop', record: { version: SETTINGS_VERSION, look } });
const msg = (ts: number, text: string) => ({ character: 'Rasta', ts, channel: 'tell', talker: 'Frodo', talkerType: null, destination: null, text });

/** What a keepalive PUT does on the server: the prepared request, nothing written on the device. */
const keepalive = (server: ServerModel, p: PreparedPush): Answer => server.put(p.kind, p.serverId, p.baseRev, p.blob);

describe('preparePushes (the engine)', () => {
  it('seals only the dirty items, in the order of the kinds asked, and writes nothing', async () => {
    const { server, clock, devices: [a] } = await account(1);
    const day = utcDay(clock.t);
    a!.local.set('character', rasta());
    a!.local.set('timers', { character: 'Rasta', savedAt: 1, state: null });
    a!.local.set('settings', settingsOf('amber'));
    a!.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 1 } });
    a!.local.append(day, msg(NOV30, 'one'));
    await a!.sync();
    // Nothing dirty: nothing to prepare.
    expect(await a!.engine.preparePushes(LAST_PUSH_KINDS)).toEqual([]);

    // Edits of three kinds, and a new character; the timers and settings stay as agreed.
    a!.local.set('character', rasta(NOV30 + 60_000, 75));
    a!.local.set('character', withSnapshot(null, 'Bilbo', { at: NOV30, race: 'Hobbit', level: 3 }) as unknown as Body);
    a!.local.append(day, msg(NOV30 + 1, 'two'));
    a!.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 2 } });
    const recs = new Map([...a!.records.recs.values()].map((r) => [`${r.kind}/${r.key}`, r]));
    const seq = server.seq;
    const writes = a!.local.writes;
    const recWrites = JSON.stringify([...a!.records.recs.values()]);
    const out = await a!.engine.preparePushes(['character', 'timers', 'settings', 'scriptData', 'comm']);
    expect(out.map((p) => `${p.kind}/${p.key}`)).toEqual(['character/rasta', 'character/bilbo', 'scriptData/finder', `comm/${day}`]);
    expect(out.find((p) => p.key === 'rasta')!.baseRev).toBe(recs.get('character/rasta')!.rev);
    expect(out.find((p) => p.key === 'bilbo')!.baseRev).toBe(0);
    for (const p of out) expect(p.blob.byteLength).toBeGreaterThan(0);
    // Nothing on the server, nothing in the stores.
    expect(server.seq).toBe(seq);
    expect(a!.local.writes).toBe(writes);
    expect(JSON.stringify([...a!.records.recs.values()])).toBe(recWrites);
    // `want` picks before anything is hashed.
    expect((await a!.engine.preparePushes(['character', 'comm'], { want: (kind) => kind !== 'comm' })).map((p) => p.kind)).toEqual(['character', 'character']);
  });

  it('leaves out an item whose record is held, full, newer or unreadable', async () => {
    const { server, devices: [a, b] } = await account();
    a!.local.set('timers', { character: 'Rasta', savedAt: 1, state: null });
    await a!.sync();
    await b!.sync();
    // A pulled change waits for the game on b (in use); the game then saves the timers on b.
    a!.local.set('timers', { character: 'Rasta', savedAt: 2, state: null });
    await a!.sync();
    b!.using.set('timers', new Set(['Rasta']));
    await b!.sync();
    expect([...b!.records.recs.values()].find((r) => r.kind === 'timers')?.state).toBe('held');
    b!.local.set('timers', { character: 'Rasta', savedAt: 3, state: null });
    expect(await b!.engine.preparePushes(['timers'])).toEqual([]);
    // A full record: the item stays local and is left to the sync.
    server.limits = { ...server.limits, itemMaxBytes: 10 };
    a!.local.set('scriptData', { name: 'big', settings: {}, store: { x: 'y'.repeat(100) } });
    await a!.sync();
    expect([...a!.records.recs.values()].find((r) => r.kind === 'scriptData')?.state).toBe('full');
    expect((await a!.engine.preparePushes(['scriptData'])).map((p) => p.key)).toEqual([]);
  });
});

describe('a push sent by keepalive, without its record', () => {
  // One edit per kind the last push carries; `more` is a later edit made after the keepalive.
  type Step = (d: Device, day: string) => void;
  const cases: { kind: string; first: Step; edit: Step; more: Step; again: Step; see: (d: Device, day: string) => unknown }[] = [
    {
      kind: 'character',
      first: (d) => d.local.set('character', rasta()),
      edit: (d) => d.local.set('character', rasta(NOV30 + 60_000, 75)),
      more: (d) => d.local.set('character', rasta(NOV30 + 120_000, 76)),
      again: (d) => d.local.set('character', rasta(NOV30 + 180_000, 77)),
      see: (d) => levelOf(d),
    },
    {
      kind: 'timers',
      first: (d) => d.local.set('timers', { character: 'Rasta', savedAt: 1, state: null }),
      edit: (d) => d.local.set('timers', { character: 'Rasta', savedAt: 2, state: { t: 2 } }),
      more: (d) => d.local.set('timers', { character: 'Rasta', savedAt: 3, state: { t: 3 } }),
      again: (d) => d.local.set('timers', { character: 'Rasta', savedAt: 4, state: { t: 4 } }),
      see: (d) => d.local.get('timers', 'Rasta')?.savedAt,
    },
    {
      kind: 'settings',
      first: (d) => d.local.set('settings', settingsOf('amber')),
      edit: (d) => d.local.set('settings', settingsOf('steel')),
      more: (d) => d.local.set('settings', settingsOf('green')),
      again: (d) => d.local.set('settings', settingsOf('violet')),
      see: (d) => (d.local.get('settings', 'desktop')?.record as { look: string } | undefined)?.look,
    },
    {
      kind: 'scriptData',
      first: (d) => d.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 1 } }),
      edit: (d) => d.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 2 } }),
      more: (d) => d.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 3 } }),
      again: (d) => d.local.set('scriptData', { name: 'finder', settings: {}, store: { n: 4 } }),
      see: (d) => (d.local.get('scriptData', 'finder')?.store as { n: number } | undefined)?.n,
    },
    {
      kind: 'comm',
      first: (d, day) => d.local.append(day, msg(NOV30, 'one')),
      edit: (d, day) => d.local.append(day, msg(NOV30 + 1, 'two')),
      more: (d, day) => d.local.append(day, msg(NOV30 + 2, 'three')),
      again: (d, day) => d.local.append(day, msg(NOV30 + 3, 'four')),
      see: (d, day) => (d.local.items('comm').find((b) => b.day === day)?.records as unknown[] | undefined)?.length,
    },
  ];

  for (const c of cases) {
    it(`${c.kind}: reaches the other device, and the next sync here adopts it (no second push); a later edit is pushed on top`, async () => {
      const { server, clock, devices: [a, b] } = await account();
      const day = utcDay(clock.t);
      c.first(a!, day);
      await a!.sync();
      await b!.sync();
      const before = c.see(a!, day);
      c.edit(a!, day);
      const edited = c.see(a!, day);
      expect(edited).not.toEqual(before);
      const [p] = await a!.engine.preparePushes([c.kind as PreparedPush['kind']]);
      expect(keepalive(server, p!).status).toBe(200);
      // The other device sees it before this one syncs again.
      await b!.sync();
      expect(c.see(b!, day)).toEqual(edited);
      // This device's next sync pulls its own write back and adopts it: nothing is pushed, nothing written locally.
      const seq = server.seq;
      expect(await a!.sync()).toEqual({ type: 'synced' });
      expect(server.seq).toBe(seq);
      expect(a!.engine.status.get()).toMatchObject({ state: 'synced', waiting: 0 });
      expect(c.see(a!, day)).toEqual(edited);
      expect(await a!.engine.preparePushes([c.kind as PreparedPush['kind']])).toEqual([]);

      // Another keepalive, then a later edit before the next sync (a write after the last preparation): the later one goes on top.
      c.more(a!, day);
      const [q] = await a!.engine.preparePushes([c.kind as PreparedPush['kind']]);
      expect(keepalive(server, q!).status).toBe(200);
      c.again(a!, day);
      const last = c.see(a!, day);
      await a!.sync();
      await b!.sync();
      expect(c.see(a!, day)).toEqual(last);
      expect(c.see(b!, day)).toEqual(last);
      expect(a!.events.filter((e) => e.type !== 'newer')).toEqual([]);
      expect(b!.events.filter((e) => e.type !== 'newer')).toEqual([]);
    });

    it(`${c.kind}: a keepalive on a stale base rev is a 409 and overwrites nothing`, async () => {
      const { server, clock, devices: [a, b] } = await account();
      const day = utcDay(clock.t);
      c.first(a!, day);
      await a!.sync();
      await b!.sync();
      c.edit(a!, day);
      const [p] = await a!.engine.preparePushes([c.kind as PreparedPush['kind']]);
      // The other device writes first.
      c.more(b!, day);
      await b!.sync();
      const items = JSON.stringify(server.all());
      expect(keepalive(server, p!).status).toBe(409);
      expect(JSON.stringify(server.all())).toBe(items);
      // The sync settles it as any conflict of the kind (last writer: this device's edit; merge: both).
      await a!.sync();
      await b!.sync();
      expect(c.see(b!, day)).toEqual(c.see(a!, day));
    });
  }

  it('beside the full sync of the same hidden event: one of the two is a 409, and the sync ends synced with the item once', async () => {
    const { server, devices: [a, b] } = await account();
    a!.local.set('character', rasta());
    await a!.sync();
    a!.local.set('character', rasta(NOV30 + 60_000, 75));
    const [p] = await a!.engine.preparePushes(['character']);
    // The keepalive lands while the sync pulls (between its pull and its push).
    let sent = false;
    const orig = server.changes.bind(server);
    server.changes = (since, limit) => {
      const r = orig(since, limit);
      if (!sent) {
        sent = true;
        expect(keepalive(server, p!).status).toBe(200);
      }
      return r;
    };
    expect(await a!.sync()).toEqual({ type: 'synced' });
    expect(server.all().filter((i) => i.kind === 'character')).toHaveLength(1);
    expect(a!.engine.status.get()).toMatchObject({ state: 'synced', waiting: 0 });
    await b!.sync();
    expect(levelOf(b!)).toBe(75);
    const seq = server.seq;
    await a!.sync();
    expect(server.seq).toBe(seq);
  });
});

describe('lastRequests (order and budget)', () => {
  const push = (kind: PreparedPush['kind'], key: string, size: number): PreparedPush => ({ kind, key, serverId: `${kind}-${key}-0000000000000`.slice(0, 22), baseRev: 3, blob: new Uint8Array(size) });
  const today = utcDay(NOV30);

  it('the played character first, then the other characters, timers, settings, script data, today\'s Comm; other days and kinds left out', () => {
    const got = lastRequests(
      [push('comm', today, 10), push('comm', '2026-11-29', 10), push('scriptData', 'finder', 10), push('settings', 'desktop', 10), push('timers', 'Rasta', 10), push('character', 'bilbo', 10), push('character', 'rasta', 10), push('profile', 'p', 10), push('comm', `${today}.2`, 10)],
      { played: 'Rasta', now: NOV30 },
    );
    expect(got.map((r) => `${r.kind}/${r.key}`)).toEqual(['character/rasta', 'character/bilbo', 'timers/Rasta', 'settings/desktop', 'scriptData/finder', `comm/${today}`, `comm/${today}.2`]);
    expect(got[0]).toMatchObject({ url: `/api/u/sync/items/character/${push('character', 'rasta', 1).serverId}`, baseRev: 3 });
  });

  it('adds requests while the bodies stay within the budget; one that does not fit is skipped, a smaller one after it still goes', () => {
    const got = lastRequests([push('character', 'rasta', 40_000), push('timers', 'Rasta', 30_000), push('settings', 'desktop', 15_000), push('comm', today, 6_000)], { played: 'Rasta', now: NOV30 });
    expect(got.map((r) => r.kind)).toEqual(['character', 'settings', 'comm']);
    expect(got.reduce((n, r) => n + r.body.byteLength, 0)).toBeLessThanOrEqual(LAST_PUSH_BUDGET);
    // A character larger than the whole budget stays for the next load.
    expect(lastRequests([push('character', 'rasta', LAST_PUSH_BUDGET + 1), push('timers', 'Rasta', 100)], { played: 'Rasta', now: NOV30 }).map((r) => r.kind)).toEqual(['timers']);
  });
});

describe('LastPush (prepare and fire)', () => {
  afterEach(() => vi.useRealTimers());

  it('prepares a few seconds after the first write, once for a burst; fires once, with keepalive; nothing when not active', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let active = true;
    const prepare = vi.fn(async () => [{ kind: 'timers' as const, key: 'Rasta', serverId: 'x'.repeat(22), baseRev: 2, blob: new Uint8Array([1, 2, 3]) }]);
    const sent: [string, RequestInit][] = [];
    const lp = new LastPush({ prepare, active: () => active, played: () => 'Rasta', fetch: (url, init) => sent.push([url, init]), delayMs: 4000 });
    lp.noted('comm');
    lp.noted('timers');
    lp.noted('profile'); // not a kind of the last push
    await vi.advanceTimersByTimeAsync(3900);
    expect(prepare).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(lp.requests()).toHaveLength(1);
    expect(lp.fire()).toBe(1);
    expect(sent).toHaveLength(1);
    const [url, init] = sent[0]!;
    expect(url).toBe(`/api/u/sync/items/timers/${'x'.repeat(22)}`);
    expect(init).toMatchObject({ method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'If-Match': '2', 'X-WC': '1', 'Content-Type': 'application/octet-stream' } });
    expect(init.body).toEqual(new Uint8Array([1, 2, 3]));
    // Once: a second hide (or the pagehide after the hidden) sends nothing.
    expect(lp.fire()).toBe(0);
    expect(sent).toHaveLength(1);
    // A later write prepares again.
    lp.noted('settings');
    await vi.advanceTimersByTimeAsync(4100);
    expect(prepare).toHaveBeenCalledTimes(2);
    // No longer active (the game left, paused): nothing goes.
    active = false;
    expect(lp.fire()).toBe(0);
    expect(sent).toHaveLength(1);
    lp.noted('comm');
    await vi.advanceTimersByTimeAsync(5000);
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('a fire during a preparation drops its result; a write during it prepares once more after', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let release!: () => void;
    const prepare = vi.fn(
      () =>
        new Promise<PreparedPush[]>((r) => {
          release = () => r([{ kind: 'comm', key: utcDay(Date.now()), serverId: 'y'.repeat(22), baseRev: 0, blob: new Uint8Array(4) }]);
        }),
    );
    const sent: unknown[] = [];
    const lp = new LastPush({ prepare, active: () => true, played: () => null, fetch: (u) => sent.push(u), delayMs: 1000 });
    lp.noted('comm');
    await vi.advanceTimersByTimeAsync(1100);
    lp.noted('comm');
    expect(lp.fire()).toBe(0);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(lp.requests()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(prepare).toHaveBeenCalledTimes(2);
    release();
    await vi.advanceTimersByTimeAsync(0);
    expect(lp.requests()).toHaveLength(1);
    lp.stop();
    expect(lp.fire()).toBe(0);
    expect(sent).toEqual([]);
  });

  it('starts the preparation from an idle callback after the delay; one wait for a burst; a clear drops a waiting one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const idle: (() => void)[] = [];
    const prepare = vi.fn(async (): Promise<PreparedPush[]> => []);
    const lp = new LastPush({ prepare, active: () => true, played: () => null, fetch: () => {}, delayMs: 1000, idle: (fn) => idle.push(fn) });
    lp.noted('comm');
    await vi.advanceTimersByTimeAsync(1100);
    expect(idle).toHaveLength(1);
    expect(prepare).not.toHaveBeenCalled();
    lp.noted('timers'); // waiting for idle: no second timer
    await vi.advanceTimersByTimeAsync(1100);
    expect(idle).toHaveLength(1);
    idle.shift()!();
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare).toHaveBeenCalledTimes(1);
    lp.noted('comm');
    await vi.advanceTimersByTimeAsync(1100);
    expect(idle).toHaveLength(1);
    lp.clear(); // the game left while it waited
    idle.shift()!();
    await vi.advanceTimersByTimeAsync(0);
    expect(prepare).toHaveBeenCalledTimes(1);
    lp.noted('comm'); // and a later write schedules again
    await vi.advanceTimersByTimeAsync(1100);
    expect(idle).toHaveLength(1);
  });

  it('a Comm piece sealed over the budget is not wanted again in the same game; a smaller piece and a new game are', async () => {
    const day = utcDay(Date.now());
    const sizes: Record<string, number> = { [day]: 70 * 1024, [`${day}.2`]: 5000 };
    const asked: string[][] = [];
    const prepare = vi.fn(async (_k: readonly string[], o: { want: (kind: PreparedPush['kind'], key: string) => boolean }): Promise<PreparedPush[]> => {
      const keys = [day, `${day}.2`, '2026-01-01'].filter((k) => o.want('comm', k));
      asked.push(keys);
      return keys.map((key) => ({ kind: 'comm' as const, key, serverId: key, baseRev: 1, blob: new Uint8Array(sizes[key] ?? 10) }));
    });
    const lp = new LastPush({ prepare, active: () => true, played: () => null, fetch: () => {}, idle: (fn) => fn() });
    await lp.prepare();
    expect(asked[0]).toEqual([day, `${day}.2`]); // other days are never wanted
    expect(lp.skipped()).toEqual([day]);
    expect(lp.requests().map((r) => r.key)).toEqual([`${day}.2`]);
    // The next preparation does not even ask for the big piece; a fire keeps that (the same game).
    await lp.prepare();
    expect(asked[1]).toEqual([`${day}.2`]);
    lp.fire();
    await lp.prepare();
    expect(asked[2]).toEqual([`${day}.2`]);
    // The game left (clear): the next game measures it again.
    lp.clear();
    await lp.prepare();
    expect(asked[3]).toEqual([day, `${day}.2`]);
    expect(LAST_PUSH_BUDGET).toBeLessThan(70 * 1024);
  });
});

// --- The page (runtime.ts) ---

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

function modelFetch(server: ServerModel): SyncFetch {
  return async (url, init) => {
    const u = new URL(url, 'https://wc.test');
    const method = init.method ?? 'GET';
    const h = (init.headers ?? {}) as Record<string, string>;
    let a: Answer;
    if (u.pathname === '/api/u/sync/changes') {
      const limit = u.searchParams.get('limit');
      a = server.changes(Number(u.searchParams.get('since')), limit === null ? undefined : Number(limit));
    } else {
      const [kind, id] = u.pathname.slice('/api/u/sync/items/'.length).split('/').map(decodeURIComponent);
      if (method === 'PUT') a = server.put(kind!, id!, Number(h['If-Match']), init.body as Uint8Array);
      else a = server.remove(kind!, id!, Number(h['If-Match']));
    }
    return { status: a.status, json: async () => (a.body === undefined ? Promise.reject(new SyntaxError('none')) : structuredClone(a.body)) };
  };
}

describe('the page: prepared in play, fired on pagehide or hidden', () => {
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
  });

  async function page(o: { replaying?: boolean } = {}) {
    writeSpaceRecord({ nameKey: 'ole', state: 'open' });
    resetSpaceForTests();
    const open = await prepareAccountSpace('ole', { fresh: true, deviceLabel: 'x' });
    const server = new ServerModel();
    const sent: { url: string; init: RequestInit }[] = [];
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
    const host = {
      profiles: { get: async () => null },
      settings: { get: () => ({ profile: 'default' }), reload: async () => 'same' },
      playedCharacter: () => 'Rasta',
      replaying: () => o.replaying ?? false,
    };
    const keepaliveFetch = (url: string, init: RequestInit): Promise<void> => {
      sent.push({ url, init });
      return Promise.resolve();
    };
    const ps = new PageSync(host as never, 'ole', 'Ole', keys, { remote: fetchRemote(modelFetch(server)), keepalive: keepaliveFetch });
    ps.start();
    await ps.syncNow();
    const putTimers = async (savedAt: number): Promise<void> => {
      const db = await open();
      const t = db.transaction(STORE.timers, 'readwrite');
      const done = idbDone(t);
      t.objectStore(STORE.timers).put({ character: 'Rasta', savedAt, state: null });
      await done;
      noteStored('timers');
    };
    return { ps, server, sent, win, doc, putTimers };
  }

  it('a timers save in a live game is ready 4 s later and goes on pagehide, once, as a keepalive PUT the server takes', async () => {
    const { ps, server, sent, win, putTimers } = await page();
    const release = holdGameLock();
    setPlaying(true);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    await putTimers(5);
    await vi.advanceTimersByTimeAsync(4500);
    await vi.waitFor(() => expect(ps.lastPush.requests()).toHaveLength(1), { interval: 5 });
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.init).toMatchObject({ method: 'PUT', keepalive: true, credentials: 'same-origin' });
    // The server takes it (the model behind the same request).
    const a = await modelFetch(server)(sent[0]!.url, sent[0]!.init);
    expect(a.status).toBe(200);
    expect(server.all().filter((i) => i.kind === 'timers')).toHaveLength(1);
    // Once.
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(1);
    vi.useRealTimers();
    // The next sync adopts it: no second push.
    const seq = server.seq;
    await ps.syncNow();
    expect(server.seq).toBe(seq);
    release();
    ps.stop();
  });

  it('hidden in play fires too (beside the full sync); nothing off play, in the log player (no game lock), in a replay, or paused', async () => {
    const { ps, sent, win, doc, putTimers } = await page();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    // Off play: nothing is prepared.
    await putTimers(5);
    await vi.advanceTimersByTimeAsync(4500);
    expect(ps.lastPush.requests()).toEqual([]);
    // The log player: in play for the sync, but no game lock.
    setPlaying(true);
    await putTimers(6);
    await vi.advanceTimersByTimeAsync(4500);
    expect(ps.lastPush.requests()).toEqual([]);
    // A live game: ready; hidden fires it.
    const release = holdGameLock();
    await putTimers(7);
    await vi.advanceTimersByTimeAsync(4500);
    await vi.waitFor(() => expect(ps.lastPush.requests()).toHaveLength(1), { interval: 5 });
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sent).toHaveLength(1);
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(1);
    doc.visibilityState = 'visible';
    // Ready again, then the game is left: cleared.
    await putTimers(8);
    await vi.advanceTimersByTimeAsync(4500);
    await vi.waitFor(() => expect(ps.lastPush.requests()).toHaveLength(1), { interval: 5 });
    setPlaying(false);
    expect(ps.lastPush.requests()).toEqual([]);
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(1);
    // Paused (Log out): cleared, nothing prepared.
    setPlaying(true);
    await putTimers(9);
    await vi.advanceTimersByTimeAsync(4500);
    await vi.waitFor(() => expect(ps.lastPush.requests()).toHaveLength(1), { interval: 5 });
    ps.pause();
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toHaveLength(1);
    await putTimers(10);
    await vi.advanceTimersByTimeAsync(4500);
    expect(ps.lastPush.requests()).toEqual([]);
    release();
    ps.stop();
  });

  it('a replay in the cockpit prepares nothing', async () => {
    const { ps, sent, win, putTimers } = await page({ replaying: true });
    const release = holdGameLock();
    setPlaying(true);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    await putTimers(5);
    await vi.advanceTimersByTimeAsync(4500);
    expect(ps.lastPush.requests()).toEqual([]);
    win.dispatchEvent(new Event('pagehide'));
    expect(sent).toEqual([]);
    release();
    ps.stop();
  });
});
