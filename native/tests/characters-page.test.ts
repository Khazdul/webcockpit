// The Characters pages without a window: the keys, the notes, Remove.

import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CharacterStore } from '../../src/characters/store';
import { openWebcockpitDb } from '../../src/core/db';
import { noteSynced } from '../../src/core/store-events';
import { NOTES_MAX } from '../../src/gmcp/character-record';
import { SEED_CHARACTERS } from '../../tests/fixtures/characters-seed';
import { type CharactersHost, Characters, CharacterPage, CharactersPage, NOTES_SAVE_MS, Notes } from '../core/ui/characters-page';
import { Ui } from '../core/ui/ui';

const sheets = new Map<string, string>();
Object.assign(globalThis, {
  IDBKeyRange, painted: async () => {},
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.5 + track),
    sheet: (id: string, ...a: unknown[]) => sheets.set(id, String(a.at(-1))), unsheet: (id: string) => sheets.delete(id),
  },
});
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 30));
const seen = (): string => [...sheets.values()].join('');

async function pages(more: Partial<CharactersHost> = {}, size: [number, number] = [1716, 1056]) {
  sheets.clear();
  let db: Promise<IDBDatabase> | null = null;
  const store = new CharacterStore(() => (db ??= openWebcockpitDb(new IDBFactory(), 'webcockpit-u-ole', { create: true })));
  const now = Date.now();
  for (const c of SEED_CHARACTERS) await store.update(c.name.toLowerCase(), () => ({ name: c.name, snap: { ...c.snap, at: now - c.ago }, notes: { text: c.notes, at: c.notes ? now - 9e6 : 0 }, timeline: c.timeline.map((e) => ({ ...e, at: now - e.ago })) }) as never);
  const ui = new Ui(() => {});
  ui.resize(...size, 1, { w: 9, h: 18 });
  const looks = { store: { lookFor: () => null, ownIds: () => null }, library: undefined, face: () => ({ look: { kind: 'icon' }, art: null }), subscribe: () => {} };
  const all = new Characters({ store, looks: looks as never, account: () => 'Ole', seen: () => true, ...more }, () => ui.changed());
  const over = new CharactersPage(ui, all);
  ui.push(over);
  await settle();
  const press = async (...names: string[]): Promise<void> => {
    for (const n of names) ui.flush(), ui.key(n, n.length === 1 ? n : '');
    await settle();
    ui.flush();
  };
  ui.flush();
  return { ui, all, store, over, press };
}
/** The character whose page the Enter key opens now. */
const opened = async (p: Awaited<ReturnType<typeof pages>>, ...keys: string[]): Promise<string> => {
  await p.press(...keys, 'Enter');
  const name = (p.ui.top as unknown as { name: string }).name;
  await p.press('Escape');
  return name;
};

it('goes about the slips by the columns there are', async () => {
  const p = await pages();
  const order = p.all.items!.map((i) => i.name);
  expect(order.slice(0, 3)).toEqual(['Rasta', 'Azrubel', 'Brokkr']);
  expect(seen()).toContain('10 characters');
  expect(seen()).not.toMatch(/NaN|undefined/);
  expect(await opened(p)).toBe(order[0]);
  expect(await opened(p, 'ArrowDown', 'ArrowRight')).toBe(order[4]);
  expect(await opened(p, 'ArrowUp', 'ArrowUp')).toBe(order[1]);
  expect(await opened(p, 'End', 'ArrowDown')).toBe(order[9]);
  expect(await opened(p, 'Tab')).toBe(order[0]);
  const thin = await pages({}, [600, 700]);
  expect(await opened(thin, 'ArrowDown')).toBe(order[1]);
  expect(await opened(thin, 'End')).toBe(order[9]);
  expect(seen()).not.toMatch(/NaN|undefined/);
});

it('offers only what there is', async () => {
  const p = await pages();
  await p.press('Enter');
  expect(sheets.get('ch-id')).toContain('>Remove<');
  expect(sheets.get('ch-id')).not.toMatch(/>(Portrait|Runs)/);
  const [open, look] = [vi.fn(), vi.fn()];
  const q = await pages({ history: { counts: async () => new Map([['rasta', 3], ['gone', 9]]), open }, look });
  expect(sheets.get('ch-foot')).toContain('3 runs in History');
  await q.press('Enter', 'r', 'p');
  expect(open).toHaveBeenCalledWith('Rasta');
  expect(look.mock.calls[0]![0].name).toBe('Rasta');
  await q.press('Escape', 'ArrowRight', 'Enter', 'r');
  expect(open).toHaveBeenCalledTimes(1);
});

it('removes a character when asked twice', async () => {
  const p = await pages();
  await p.press('Enter', 'Tab', 'Enter', 'Escape');
  expect(p.ui.top).toBeInstanceOf(CharacterPage);
  await p.press('Tab', 'Enter', 'Enter');
  expect(await p.store.count()).toBe(10);
  await p.press('Enter', 'r');
  expect(await p.store.get('rasta')).toBeNull();
  expect(p.ui.top).toBe(p.over);
  expect(seen()).toContain('Rasta was removed from your characters.');
});

it('says so when the record goes from under its page', async () => {
  const p = await pages();
  await p.press('Enter');
  await p.store.remove('rasta');
  await settle();
  p.ui.flush();
  expect(seen()).toContain('Rasta is not among your characters.');
});

it('writes the notes, and leaves them to Escape', async () => {
  const p = await pages();
  await p.press('Enter', 'n', 'Ctrl+End', 'p', 'r');
  await p.press('Escape');
  expect(p.ui.top).toBeInstanceOf(CharacterPage);
  expect((await p.store.get('rasta'))!.notes.text).toBe(`${SEED_CHARACTERS[0]!.notes}pr`);
  await p.press('Escape');
  expect(p.ui.top).toBe(p.over);
});

describe('notes', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());
  const made = () => {
    let rec = { notes: { text: 'one', at: 1000 } };
    const store = { edit: vi.fn(async (_k: string, f: (c: typeof rec) => typeof rec) => (rec = f(rec))) };
    const n = new Notes(store as never, 'x');
    n.take(rec.notes);
    return { n, store, rec: () => rec.notes };
  };
  it('are saved a second after the last key', async () => {
    const { n, store, rec } = made();
    n.press('Ctrl+End', '');
    n.press('a', 'a');
    await vi.advanceTimersByTimeAsync(NOTES_SAVE_MS - 1);
    n.press('b', 'b');
    await vi.advanceTimersByTimeAsync(NOTES_SAVE_MS - 1);
    expect(store.edit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(rec().text).toBe('oneab');
    await n.save();
    expect(store.edit).toHaveBeenCalledTimes(1);
  });
  it('take a pull only while nothing typed waits', async () => {
    const { n, rec } = made();
    n.take({ text: 'one, theirs', at: 2000 });
    expect(n.buf.text).toBe('one, theirs');
    n.press('Ctrl+End', '');
    n.press('!', '!');
    n.take({ text: 'other', at: 3000 });
    expect(n.buf.text).toBe('one, theirs!');
    await n.save();
    expect(rec().text).toBe('one, theirs!');
    n.take({ text: 'other', at: 3000 });
    expect(n.buf.text).toBe('one, theirs!');
  });
  it('are never longer than the record holds', () => {
    const { n } = made();
    n.press('Paste', 'x'.repeat(NOTES_MAX));
    expect(n.buf.text.length).toBe(NOTES_MAX);
    n.press('y', 'y');
    expect(n.buf.text.length).toBe(NOTES_MAX);
    expect(n.buf.text).not.toContain('y');
  });
});

it('hears of a pull', async () => {
  const p = await pages();
  const [read, was] = [vi.spyOn(p.store, 'list'), p.all.items];
  noteSynced('character');
  await settle();
  expect(read).toHaveBeenCalled();
  expect(p.all.items).not.toBe(was);
});
