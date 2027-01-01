// The History page without a window: its rows, keys and what they do to the
// runs. Deleting takes the question and its own yes.

import { beforeEach, expect, it, vi } from 'vitest';
import { type RunLibrary, backupFileName } from '../../src/runs/library';
import type { Session } from '../../src/runs/stitch';
import { HistoryPage } from '../core/ui/history-page';
import type { Scenery } from '../core/ui/start';
import { Ui } from '../core/ui/ui';

const sheets = new Map<string, string>();
let painted: string[] = [];
Object.assign(globalThis, {
  host: {
    measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.5 + track),
    sheet: (id: string, ...rest: unknown[]) => {
      painted.push(id);
      const svg = rest.find((x) => typeof x === 'string' && x.includes('<'));
      if (svg) sheets.set(id, svg as string);
    },
    unsheet: (id: string) => sheets.delete(id),
    userList: () => [backupFileName(new Date())],
  },
  saveUserFile: vi.fn(async () => {}),
});

const DAY = 86_400e6;
const made = (id: string, character: string, daysAgo: number, saved = false, rating = 0): Session => {
  const startUs = Date.now() * 1000 - daysAgo * DAY;
  return {
    id, character, startUs, endUs: startUs + 3600e6, saved, rating, level: 10, hasLog: true, expiresDays: saved ? null : 14 - daysAgo,
    runs: [{ runId: id, character, startUs, endUs: startUs + 3600e6, sealed: true, saved, rating, bytes: 1000 }],
  } as unknown as Session;
};
const word = (id: string): string => (sheets.get(id) ?? '').replace(/<[^>]*>/g, '|');

const opened: string[] = [];
const setup = async (n = 0, rows = new Map<string, unknown>()) => {
  sheets.clear();
  opened.length = 0;
  let all = [made('a', 'Gittan', 1), made('b', 'Borin', 2, true, 3), made('c', 'Gittan', 3), ...Array.from({ length: n }, (_, i) => made(`m${i}`, 'Rasta', 4 + i / 100))];
  const lib = {
    listSessions: async () => all,
    cloudRows: async () => rows,
    estimate: async () => ({ usage: 3000, quota: 0 }),
    save: vi.fn(async (s: Session, stars?: number) => void (all = all.map((q) => (q.id === s.id ? { ...q, saved: true, expiresDays: null, rating: stars ?? 0 } : q)))),
    remove: vi.fn(async (s: Session) => void (all = all.filter((q) => q.id !== s.id))),
    backup: vi.fn(async () => new Blob(['runs'])),
  };
  const ui = new Ui(() => {});
  const page = new HistoryPage(ui, { sheets: () => [] } as unknown as Scenery, { library: async () => lib as unknown as RunLibrary, offline: () => false, tab: (t) => void opened.push(`tab ${t}`), stats: (s) => void opened.push(s.id), share: (s) => void opened.push(`share ${s.id}`) });
  ui.resize(1716, 1056, 1);
  ui.push(page);
  const still = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
    await new Promise((r) => setTimeout(r));
    ui.flush();
  };
  await still();
  const key = async (name: string, text = ''): Promise<void> => {
    ui.top!.key(name, text, name);
    await still();
  };
  return { ui, page, lib, key, still };
};
beforeEach(() => void (painted = []));

it('lists the newest first; a step paints two rows and the card', async () => {
  const { ui, key } = await setup();
  expect(word('hist-row-0')).toContain('Gittan');
  expect(word('hist-row-1')).toContain('Borin');
  expect(sheets.has('hist-row-3')).toBe(false);
  painted = [];
  await key('ArrowDown');
  expect(painted.sort()).toEqual(['hist-card', 'hist-row-0', 'hist-row-1']);
  expect(word('hist-card')).toContain('Borin');
  // One character's.
  await key('ArrowRight');
  expect(word('hist-row-0')).toContain('Borin');
  expect(sheets.has('hist-row-1')).toBe(false);
  await key('Escape');
  expect(ui.top).toBeUndefined();
});

it('deletes on Y in the question and on nothing else', async () => {
  const { ui, page, lib, key } = await setup();
  await key('d', 'd');
  expect(ui.top).not.toBe(page);
  await key('Shift+Shift');
  expect(ui.top).not.toBe(page);
  for (const [name, text] of [['Enter', ''], ['n', 'n'], ['Escape', ''], ['d', 'd']] as const) {
    if (ui.top === page) await key('d', 'd');
    await key(name, text);
    expect(ui.top, name).toBe(page);
  }
  expect(lib.remove).not.toHaveBeenCalled();
  await key('d', 'd');
  await key('y', 'y');
  expect(lib.remove.mock.calls.map((c) => c[0].id)).toEqual(['a']);
  expect(word('hist-row-0')).toContain('Borin');
  expect(word('hist-foot')).toContain('Session deleted.');
});

it('saves and rates the chosen one', async () => {
  const { lib, key } = await setup();
  await key('s', 's');
  expect(lib.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }));
  // Saved already: nothing more to save.
  await key('s', 's');
  expect(lib.save).toHaveBeenCalledTimes(1);
  await key('a', 'a');
  await key('4', '4');
  await key('ArrowRight');
  await key('Enter');
  expect(lib.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a' }), 5);
  expect(word('hist-foot')).toContain('Rated');
});

it('scrolls many, and keeps the chosen one in sight', async () => {
  const { page, ui, key, still } = await setup(100);
  await key('End');
  expect(word('hist-card')).toContain('Rasta');
  expect(sheets.has('hist-bar')).toBe(true);
  const before = word('hist-row-0');
  page.draw({ w: 1716, h: 1056, scale: 1 } as never).hots.find((h) => h.id === 'rows')!.wheel!(-3);
  await still();
  expect(word('hist-row-0')).not.toBe(before);
  ui.resize(500, 700, 1);
  await still();
  expect(word('hist-card')).toContain('Rasta');
});

it('backs up to a file, and asks before it replaces one', async () => {
  const { ui, page, key } = await setup();
  const write = vi.mocked(saveUserFile);
  await key('b', 'b');
  await key('Enter');
  expect(write).not.toHaveBeenCalled();
  await key('Enter');
  expect(write.mock.calls[0]![0]).toBe(`~/${backupFileName(new Date())}`);
  expect(new TextDecoder().decode(write.mock.calls[0]![1] as Uint8Array)).toBe('runs');
  expect(ui.top).toBe(page);
});

it("opens the chosen one's statistics", async () => {
  const { key } = await setup();
  await key('ArrowDown');
  await key('t', 't');
  expect(opened).toEqual(['b']);
  expect(word('hist-card')).toContain('tats');
});

it('shares on the web what is in the account, and says why when it is not', async () => {
  const { key } = await setup(0, new Map([['b', { runId: 'b', state: 'up', size: 1000, tries: 0, at: 0, startedUs: 0 }]]));
  await key('h', 'h');
  expect(word('hist-foot')).toContain('Save it first');
  await key('ArrowDown');
  await key('h', 'h');
  expect(opened).toEqual(['share b']);
  // Saved, and not up yet.
  const later = await setup();
  await later.key('ArrowDown');
  await later.key('h', 'h');
  expect(opened).toEqual([]);
  expect(word('hist-foot')).toContain('not in the account yet');
});
