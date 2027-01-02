// Issue 1 of Khazdul/webcockpit (reported by Raine, rainearii): two windows of one browser write the same record, and a
// save that fails (ADR 0224).

import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { noticeIndicators, Notices } from '../../src/app/notices';
import { Bus } from '../../src/core/bus';
import { NoSuchSpaceDb, openWebcockpitDb } from '../../src/core/db';
import { onStorageTrouble, resetStorageTroubleForTests, storageFailed } from '../../src/core/storage-trouble';
import { ProfileStore } from '../../src/profiles/store';
import { type Settings, SettingsStore } from '../../src/settings';
import { RETRY_MS } from '../../src/settings/store';

const stores: SettingsStore[] = [];
class FakeWin extends EventTarget {}

async function open(factory: IDBFactory, o: { win?: FakeWin; safe?: boolean } = {}): Promise<SettingsStore> {
  const s = new SettingsStore({ factory, storage: null, win: (o.win ?? null) as unknown as Window | null, debounceMs: 5, safe: o.safe ?? false });
  stores.push(s);
  await s.load();
  return s;
}

async function stored(factory: IDBFactory): Promise<Settings> {
  const db = await openWebcockpitDb(factory);
  const r = db.transaction('settings').objectStore('settings').get('main');
  const v = await new Promise<Settings>((res) => (r.onsuccess = () => res(r.result as Settings)));
  db.close();
  return v;
}

/** A browser whose settings hold text size 14. */
async function browser(): Promise<IDBFactory> {
  const factory = new IDBFactory();
  const s = await open(factory);
  s.update({ appearance: { size: 14 } });
  await s.flush();
  return factory;
}


afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const s of stores.splice(0)) await s.dispose();
  resetStorageTroubleForTests();
});

describe('two windows', () => {
  it('each writes only what it changed: the other one\'s change stays', async () => {
    const f = await browser();
    const a = await open(f);
    const b = await open(f);
    a.update({ appearance: { size: 19 } });
    await a.flush();
    b.update({ output: { scrollback: 5000 } });
    b.update({ appearance: { padding: 4 } });
    await b.flush();
    const s = await stored(f);
    expect(s.appearance.size).toBe(19);
    expect(s.appearance.padding).toBe(4);
    expect(s.output.scrollback).toBe(5000);
    // B goes on as it looked, and its next save keeps A's change too.
    expect(b.get().appearance.size).toBe(14);
    b.update({ appearance: { padding: 6 } });
    await b.flush();
    expect((await stored(f)).appearance).toMatchObject({ size: 19, padding: 6 });
    // And a third time, with A writing in between.
    a.update({ appearance: { size: 20 } });
    await a.flush();
    b.update({ appearance: { padding: 8 } });
    await b.flush();
    expect((await stored(f)).appearance).toMatchObject({ size: 20, padding: 8 });
  });

  it('the last one wins where both changed the same thing; a change taken back is a change', async () => {
    const f = await browser();
    const a = await open(f);
    const b = await open(f);
    a.update({ appearance: { size: 19 } });
    await a.flush();
    b.update({ appearance: { size: 11 } });
    await b.flush();
    expect((await stored(f)).appearance.size).toBe(11);
    b.update({ appearance: { size: 14 } });
    await b.flush();
    expect((await stored(f)).appearance.size).toBe(14);
  });

  it('a pane layout is kept whole, never half of each', async () => {
    const f = await browser();
    const a = await open(f);
    const b = await open(f);
    a.update((d) => {
      d.layout.docks.left.tracks = d.layout.docks.right.tracks;
      d.layout.docks.right.tracks = [];
    });
    await a.flush();
    const size = b.get().layout.docks.right.tracks[0]!.size + 3;
    b.update((d) => void (d.layout.docks.right.tracks[0]!.size = size));
    await b.flush();
    expect((await stored(f)).layout).toEqual(b.get().layout);
  });

  it('a window that is closed writes at once, and still keeps the other one\'s change', async () => {
    const f = await browser();
    const winA = new FakeWin();
    const a = await open(f, { win: winA });
    const winB = new FakeWin();
    const b = await open(f, { win: winB });
    a.update({ appearance: { size: 19 } });
    await a.flush();
    await new Promise((r) => setTimeout(r, 30)); // A tells B
    b.update({ appearance: { padding: 4 } });
    const put = vi.spyOn(IDBObjectStore.prototype, 'put');
    winB.dispatchEvent(new Event('pagehide'));
    // Before anything is awaited: the page may not live longer.
    expect(put).toHaveBeenCalledTimes(1);
    await b.flush();
    expect((await stored(f)).appearance).toMatchObject({ size: 19, padding: 4 });
  });

  it('settings that the sync wrote meanwhile are kept under a change not saved yet, and shown', async () => {
    const f = await browser();
    const s = await open(f);
    const other = await open(f);
    other.update({ output: { scrollback: 5000 } });
    await other.flush();
    s.update({ appearance: { size: 22 } });
    expect(await s.reload()).toBe('local');
    expect(s.get().appearance.size).toBe(22);
    expect(s.get().output.scrollback).toBe(5000);
    expect(await stored(f)).toEqual(s.get());
  });

  it('one window alone writes its whole settings, as before', async () => {
    const f = await browser();
    const s = await open(f);
    for (const size of [10, 11, 12]) {
      s.update({ appearance: { size } });
      await s.flush();
      expect(JSON.stringify(await stored(f))).toBe(JSON.stringify(s.get()));
    }
  });
});

const full = (): never => {
  throw new DOMException('full', 'QuotaExceededError');
};
const notices = (): { n: Notices; off: () => void; shown: () => string[] } => {
  const n = new Notices();
  const off = onStorageTrouble((t) => n.storageFailed(t));
  return { n, off, shown: () => noticeIndicators(n.get(), '1').map((i) => `${i.text} | ${i.title}`) };
};

describe('a save that fails', () => {
  it('is told of, kept as unsaved and tried again by the next flush', async () => {
    const f = await browser();
    const s = await open(f);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { shown } = notices();
    // The transaction is there, and the write in it fails.
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(full);
    s.update({ appearance: { size: 21 } });
    await s.flush();
    expect(warn).toHaveBeenCalled();
    expect(shown()).toEqual([expect.stringMatching(/^Storage: not saved \| .*settings.*tries again/)]);
    expect((await stored(f)).appearance.size).toBe(14);
    spy.mockRestore();
    await s.flush();
    expect((await stored(f)).appearance.size).toBe(21);
    expect(shown()).toEqual([]);
  });

  it('is tried again by itself', async () => {
    const f = await browser();
    const s = await open(f);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(full);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    s.update({ appearance: { size: 21 } });
    await s.flush();
    spy.mockRestore();
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    vi.useRealTimers();
    await s.flush();
    expect((await stored(f)).appearance.size).toBe(21);
  });

  it('a database that did not open at the start is opened for the first change, and what it holds is kept', async () => {
    const f = await browser();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { shown } = notices();
    const spy = vi.spyOn(f, 'open').mockImplementation(full);
    const s = await open(f);
    expect(s.persistent).toBe(false);
    expect(shown()).toHaveLength(1);
    spy.mockRestore();
    s.update({ appearance: { padding: 4 } });
    await s.flush();
    expect((await stored(f)).appearance).toMatchObject({ size: 14, padding: 4 });
    expect(shown()).toEqual([]);
  });
});

describe('profiles without a database', () => {
  it('are kept in memory, and the player is told that they go with the page', async () => {
    const { n, shown } = notices();
    const broken = { open: full } as unknown as IDBFactory;
    const p = new ProfileStore({ factory: broken });
    await p.init();
    await p.save('default', '#nop mine');
    expect(p.persistent).toBe(false);
    expect(shown()).toEqual([expect.stringMatching(/your profiles: what you change is gone when this page is closed/)]);
    const bus = new Bus();
    const said: string[] = [];
    bus.on('sys.message', (m) => said.push(m.text));
    n.attach(bus);
    expect(said).toHaveLength(1);
  });

  it('a store that is meant for memory says nothing, nor one whose account was logged out', async () => {
    const { shown } = notices();
    await new ProfileStore({ factory: null }).init();
    storageFailed('profiles', new NoSuchSpaceDb('gone'));
    expect(shown()).toEqual([]);
  });
});
