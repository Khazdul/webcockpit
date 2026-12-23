// The Statistics pane and page: what they say is what the web client's own
// code says of the same events, also of those read back a piece at a time.

import { afterEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { killEntries, raterOf, tilesOf } from '../../src/chrome/stats-pane-model';
import { fmtK } from '../../src/chrome/frames/stats-layout';
import { paneTheme } from '../../src/panes/pane-theme';
import type { RunEvent } from '../../src/runs/events';
import { RunLibrary } from '../../src/runs/library';
import { summarizeAll } from '../../src/runs/summary';
import { buildStats } from '../../src/runs/stats';
import type { Session } from '../../src/runs/stitch';
import { RunStore } from '../../src/runs/store';
import type { SettingsStore } from '../../src/settings/store';
import { defaultSettings } from '../../src/settings/types';
import { Scene } from '../core/scene';
import { eventsOf, playedRuns } from '../core/stats-runs';
import { StatsPage } from '../core/ui/stats-page';
import type { Ui } from '../core/ui/ui';
import { StatisticsView } from '../core/views/statistics';

vi.stubGlobal('host', { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, text: string) => [...text].length * (Math.round(size * 0.60205) + track) });
vi.stubGlobal('IDBKeyRange', IDBKeyRange);

const T0 = 1_797_000_000_000_000;
const run = (id: string, from: number, kills: number, before?: string): RunEvent[] => [
  { type: 'run_start', us: from, character: 'Gittan', level: 25, xp: 9_500_000, tp: 40_000, schema: 1, ...(before ? { previousRunId: before } : {}) },
  { type: 'group_changed', us: from + 1, members: ['Gittan', 'Borin'] },
  ...Array.from({ length: kills }, (_, i): RunEvent => {
    const us = from + (i + 1) * 20e6;
    return i % 9 === 4 ? { type: 'pkill', us, logUs: us, name: 'Ugluk', race: 'the Orc', xpDelta: 15_000 } : { type: 'kill', us, logUs: us, mobName: `Troll ${i % 7}`, xpDelta: 600 + ((i * 7919) % 5000) };
  }),
];
async function library(runs: { id: string; from: number; events: RunEvent[]; sealed?: boolean }[]): Promise<{ lib: RunLibrary; store: RunStore }> {
  const store = await RunStore.open(new IDBFactory());
  for (const r of runs) {
    const tx = store.db.transaction(['runs', 'runEvents'], 'readwrite');
    tx.objectStore('runs').put({ runId: r.id, character: 'Gittan', startedUs: r.from, endedUs: r.sealed === false ? null : r.events.at(-1)?.us ?? r.from, sealed: r.sealed !== false, bytes: 1, lines: 1, saved: true, rating: 4,
      summary: summarizeAll(r.events) });
    r.events.forEach((event, seq) => tx.objectStore('runEvents').put({ runId: r.id, seq, event }));
    await new Promise((done) => (tx.oncomplete = done));
  }
  return { lib: new RunLibrary(store, { storage: null }), store };
}
const svgOf = (s: { sheets: readonly { svg: unknown }[] }): string => s.sheets.map((q) => String(q.svg)).join('\n');
const said = (svg: string): string[] => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));

it("reads a session's events in pieces: the same ones, in the same order", async () => {
  const events = run('G/1', T0, 143);
  const { lib } = await library([{ id: 'G/1', from: T0, events }, { id: 'G/2', from: T0 + 9e9, events: run('G/2', T0 + 9e9, 32) }]);
  const s = { runs: [{ runId: 'G/1' }, { runId: 'G/2' }] } as unknown as Session;
  expect(await eventsOf(lib, s)).toEqual(await lib.events(['G/1', 'G/2']));
  expect((await eventsOf(lib, s)).length).toBe(145 + 34);
});

it('looks for the chain of the run that is played once, and anew when it ends', async () => {
  const old = run('G/1', T0, 3);
  const now = run('G/2', T0 + 600e6, 2, 'G/1');
  const { lib, store } = await library([{ id: 'G/1', from: T0, events: old }, { id: 'G/2', from: T0 + 600e6, events: now, sealed: false }]);
  const asked = vi.spyOn(store, 'getRun');
  const listeners: (() => void)[] = [];
  const deriver = { started: true, events: now, subscribe: (fn: () => void) => listeners.push(fn) };
  const recorder = { runId: 'G/2', lastRun: 'G/2', flush: async () => {}, getStore: async () => store };
  const { runs, forget } = playedRuns({ deriver: deriver as never, recorder: recorder as never, library: async () => lib });
  const first = await runs.chainEvents();
  expect(first.length).toBe(old.length + now.length);
  await runs.chainEvents();
  expect(asked).toHaveBeenCalledTimes(1);
  forget();
  await runs.chainEvents();
  expect(asked).toHaveBeenCalledTimes(2);
  deriver.started = false;
  await runs.chainEvents();
  await runs.chainEvents();
  expect(asked).toHaveBeenCalledTimes(4);
});

it('does not hold on to a chain it asked for before the run was on the disk', async () => {
  const [old, now] = [run('G/1', T0, 3), run('G/2', T0 + 600e6, 2, 'G/1')];
  const { lib, store } = await library([{ id: 'G/1', from: T0, events: old }, { id: 'G/2', from: T0 + 600e6, events: [], sealed: false }]);
  const deriver = { started: true, events: now, subscribe: () => () => {} };
  const recorder = { runId: 'G/2', lastRun: 'G/2', flush: async () => {}, getStore: async () => store };
  const { runs } = playedRuns({ deriver: deriver as never, recorder: recorder as never, library: async () => lib });
  expect((await runs.chainEvents()).length).toBe(now.length);
  const meta = (await store.getRun('G/2'))!;
  const tx = store.db.transaction('runs', 'readwrite');
  tx.objectStore('runs').put({ ...meta, summary: summarizeAll(now) });
  await new Promise((done) => (tx.oncomplete = done));
  expect((await runs.chainEvents()).length).toBe(old.length + now.length);
});

function pane(events: RunEvent[] | null, o: { cols?: number; rows?: number; live?: boolean } = {}) {
  clock();
  const st = structuredClone(defaultSettings());
  const calls: string[] = [];
  let fire = (): void => {};
  let all = events;
  const runs = {
    current: () => (all && o.live !== false ? { runId: '', events: all } : null), latest: () => (all ? { runId: '', events: all, ended: true } : null),
    subscribe: (fn: () => void) => ((fire = fn), () => {}), chainEvents: async () => [...(all ?? [])], chain: async () => null, anchor: () => null, library: async () => null,
  };
  const v = new StatisticsView({
    game: { char: { view: () => ({ name: 'Gittan', level: 25 }), vitals: new Map([['xp', 9_600_000]]) } }, settings: { get: () => st } as unknown as SettingsStore,
    send: () => {}, playing: () => true, canCommand: () => true, wake: () => calls.push('wake'), changed: () => calls.push('changed'),
    runs: runs as never, forget: () => calls.push('forget'), tip: (t: string) => calls.push(`tip ${t}`), copy: (t: string) => calls.push(`copy ${t}`),
  } as never);
  const [cols, rows] = [o.cols ?? 60, o.rows ?? 40];
  const draw = (): Scene => {
    const s = new Scene({ w: 10, h: 18, dpr: 2 }, 'float');
    v.render(s, cols, rows, paneTheme(st, 'statistics'));
    return s;
  };
  return { v, calls, draw, show: async () => (v.onSize(cols, rows), await vi.advanceTimersByTimeAsync(5)), more: async (e: RunEvent[]) => ((all = [...(all ?? []), ...e]), fire(), await vi.advanceTimersByTimeAsync(1100)) };
}
const keys = (s: Scene): string[] => s.sheets.map((q) => q.key);

const clock = (): void => void vi.useFakeTimers({ now: T0 / 1000 + 3_600_000, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
afterEach(() => void vi.useRealTimers());

it("shows the web's numbers, and before a run what it does not know", async () => {
  const none = pane(null);
  await none.show();
  const empty = said(svgOf(none.draw()));
  expect(empty).toEqual(expect.arrayContaining(['Gittan', 'L25', 'no run yet', '—', '0', 'LAST KILL']));

  const events = run('G/1', T0, 60);
  const p = pane(events, { live: false });
  await p.show();
  const kills = killEntries(events);
  const m = buildStats(events);
  const { median } = raterOf(kills);
  const t = tilesOf(kills, median, m, m.durationUs);
  const words = said(svgOf(p.draw()));
  expect(words).toEqual(expect.arrayContaining([t.avg, t.median, t.xpPerHour, '60', 'ended', '20:00', 'with Borin', kills.at(-1)!.name, `+${fmtK(kills.at(-1)!.xp)}`]));
});

it('follows the last kill, or stays where it was scrolled to and counts', async () => {
  const p = pane(run('G/1', T0, 40));
  await p.show();
  expect(keys(p.draw())).toContain('r38');
  const kill = (i: number): RunEvent => ({ type: 'kill', us: T0 + (100 + i) * 20e6, logUs: 0, mobName: 'A wolf', xpDelta: 700 });
  await p.more([kill(1)]);
  expect(keys(p.draw())).toContain('r39');
  p.v.onWheel(0, -8);
  const before = p.draw().sheets.map((q) => [q.key, q.at?.y]).filter(([k]) => /^r/.test(String(k)));
  await p.more([kill(2), kill(3)]);
  const s = p.draw();
  expect(s.sheets.map((q) => [q.key, q.at?.y]).filter(([k]) => /^r/.test(String(k)))).toEqual(before);
  expect(said(svgOf(s))).toContain('↓ 2 new');
  s.hots.find((h) => h.name === 'more')!.go!();
  const down = p.draw();
  expect(keys(down)).toContain('r41');
  expect(keys(down)).not.toContain('more');
});

it('paints only the clock when a second passes, and rests when hidden', async () => {
  const p = pane(run('G/1', T0, 12));
  await p.show();
  const one = p.draw();
  await vi.advanceTimersByTimeAsync(1000);
  const two = p.draw();
  const other = two.sheets.filter((q) => one.sheets.find((r) => r.key === q.key)?.svg !== q.svg).map((q) => q.key);
  expect(other).toEqual(['clock']);
  p.v.onSize(0, 0);
  p.calls.length = 0;
  await vi.advanceTimersByTimeAsync(120_000);
  expect(p.calls).toEqual([]);
});

it('gives up tiles, scale and ages where there is no room', async () => {
  const small = pane(run('G/1', T0, 12), { cols: 26, rows: 14 });
  await small.show();
  const words = said(svgOf(small.draw()));
  expect(words).not.toContain('MEDIAN');
  expect(words).not.toContain('Superb');
  const large = pane(run('G/1', T0, 12));
  await large.show();
  expect(said(svgOf(large.draw()))).toEqual(expect.arrayContaining(['MEDIAN', 'Superb']));
});

it('copies the kills that are marked', async () => {
  const p = pane(run('G/1', T0, 12));
  await p.show();
  const s = p.draw();
  const y = (i: number): number => (s.sheets.find((q) => q.key === `r${i}`)!.at!.y + 9) / 18;
  p.v.onMouse('down', 10, y(8));
  p.v.onMouse('drag', 10, y(9));
  p.v.onMouse('up', 10, y(9));
  expect(p.calls.find((c) => c.startsWith('copy'))!.split('\n').map((l) => l.split('\t')[1])).toEqual(['Troll 1', 'Troll 2']);
});

it("the page: a session's numbers, sorted by its heads, the focus by Tab", async () => {
  const events = run('G/1', T0, 60);
  const { lib } = await library([{ id: 'G/1', from: T0, events }]);
  const session = (await lib.listSessions(T0 + 9e9))[0]!;
  const ui = { hot: '', changed: () => {}, pop: () => {} } as unknown as Ui;
  const page = new StatsPage(ui, { session, library: async () => lib });
  const v = { w: 1400, h: 950, dpr: 1 };
  page.shown();
  await vi.waitFor(() => expect(said(page.draw(v).sheets.map((s) => s.svg).join())).toContain('Total'));
  const m = buildStats(events, { character: 'Gittan' });
  const words = (): string[] => said(page.draw(v).sheets.map((s) => s.svg).join());
  expect(words()).toEqual(expect.arrayContaining(['Gittan', 'Borin', 'None this session.', fmtK(m.killTotal.xp), String(m.killTotal.n), '*Ugluk the Orc*', fmtK(m.pvpTotal.xp), '00:00', '20:00', `${fmtK(m.ruler!.delta)} XP`]));
  const first = (): string => words().find((w) => w.startsWith('Troll'))!;
  expect(first()).toBe(m.kills[0]!.name);
  page.draw(v).hots.find((h) => h.id === 'st-kills-name')!.press!(0, 0, 1);
  expect(first()).toBe('Troll 0');
  page.draw(v).hots.find((h) => h.id === 'st-kills-name')!.press!(0, 0, 1);
  expect(first()).toBe('Troll 6');
  const lit = (): string => /fill="rgba\(233,196,124,1\)"[^>]*>(KILLS|PVPS|ALLIES|ACHIEVEMENTS)/.exec(page.draw(v).sheets.map((s) => s.svg).join())?.[1] ?? '';
  expect(lit()).toBe('KILLS');
  page.key('Tab');
  expect(lit()).toBe('PVPS');
});
