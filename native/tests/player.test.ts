// A played run (core/player.ts): what it says to the window, that a step
// back begins again, that the viewer's choices last, and that nothing of it
// is sent, asked for or kept.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { placeScriptPane } from '../../src/layout/model';
import { defaultLayout } from '../../src/layout/types';
import { SettingsStore } from '../../src/settings/store';
import type { MapFiles } from '../core/map-files';
import type { MapView } from '../core/views/map';
import { Player, type PlayerWire } from '../core/player';

const touched: string[] = [];
const quiet: Record<string, unknown> = { measure: () => 10, sheet: () => {}, unsheet: () => {}, read: () => null, list: () => [] };
Object.assign(globalThis, { host: new Proxy(quiet, { get: (t, k: string) => t[k] ?? ((): null => (touched.push(k), null)) }) });

const E = '\x1b';
const T0 = 1_790_000_000_000_000;
const S = 1e6;
const log = (rows: [number, string][]): string => rows.map(([s, t]) => `${T0 + s * S} ${t}\n`).join('');
const pane = { title: 'Foes', lines: [{ spans: [{ text: 'A troll' }] }], links: [] };
const chain = (): { meta: { startedUs: number }; text: string }[] => [{
  meta: { startedUs: T0 },
  text: log([
    [0, `${E}GMCP Char.Name {"name":"Gittan"}`],
    [0, `${E}VIEW ${JSON.stringify({ appearance: { size: 21, bg: '#101820' }, layout: placeScriptPane(defaultLayout(), 'raid/foes', { dock: 'left', rows: 8, cols: 30 }) })}`],
    [1, `${E}SPANE raid/foes ${JSON.stringify(pane)}`],
    [1, 'First line.'],
    [2, '> kill troll'],
    [2, '> change width all 500'],
    [3, `${E}[32mGreen line.${E}[0m`],
    // Nothing happens for an hour: that is not waited for.
    [3603, 'After the pause.'],
  ]),
}];

let out: PlayerWire[] = [];
let settings: SettingsStore;
let player: Player;
const texts = (): string[] => out.flatMap((w) => (w[0] === 'line' ? [w[1]] : []));
const run = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  out = [];
  touched.length = 0;
  settings = new SettingsStore({ factory: null, storage: null, win: null });
  const map = { lend: () => {}, settle: () => {}, sync: () => {} } as unknown as MapView;
  player = new Player({ out: (w) => out.push(w), settings, files: { store: { source: () => Promise.resolve(null) } } as unknown as MapFiles, map, events: () => false }, chain(), [
    { type: 'pkill', us: T0 + 3603 * S, name: 'Gorbag', race: 'the Orc' },
  ], { character: 'Gittan' });
  player.room(1600, 900, 1);
  player.resize(160, 45, { w: 10, h: 20, dpr: 1, W: 1600, H: 900 }, { w: 10, h: 20, dpr: 1 });
});
afterEach(() => {
  player.dispose();
  vi.useRealTimers();
});

it('says the text in its time, with when each line came', async () => {
  player.engine.play();
  await run(1500);
  expect(texts()).toEqual(['[SYSTEM] Gittan logged in.', 'First line.']);
  await run(2000);
  expect(out.filter((w) => w[0] === 'echo')).toEqual([['echo', 'kill troll']]);
  const green = out.findIndex((w) => w[0] === 'line' && w[1] === 'Green line.');
  expect(out.slice(0, green).filter((w) => w[0] === 'at').at(-1)).toEqual(['at', T0 + 3 * S]);
  // The hour is passed over.
  expect(player.engine.duration).toBeLessThan(20_000);
  await run(20_000);
  expect(texts().at(-1)).toBe('After the pause.');
  expect(player.engine.playing).toBe(false);
  expect(player.marks).toEqual([{ letter: 'K', offset: player.playAt(T0 + 3603 * S), tip: 'Killed *Gorbag the Orc*' }]);
});

it('begins again at a step back, and shows nothing on the way', async () => {
  player.engine.seek(player.engine.duration);
  await run(100);
  expect(texts().at(-1)).toBe('After the pause.');
  out = [];
  player.engine.seek(player.playAt(T0 + 1 * S));
  expect(out.filter((w) => w[0] === 'line' || w[0] === 'clear')).toEqual([]);
  await run(100);
  expect(out.findIndex((w) => w[0] === 'clear')).toBeLessThan(out.findIndex((w) => w[0] === 'line'));
  expect(texts()).toEqual(['[SYSTEM] Gittan logged in.', 'First line.']);
});

it("shows the recorded settings, and the viewer's own choices over them, after a step back too", async () => {
  await run(0);
  player.engine.seek(player.engine.duration);
  await run(100);
  expect(player.bg).toBe('#101820');
  player.controls.setTheme('paper');
  player.controls.panes.toggle('comm');
  const paper = player.bg;
  expect(paper).not.toBe('#101820');
  expect(player.controls.panes.canReset()).toBe(true);
  player.engine.seek(0);
  await run(100);
  player.engine.seek(player.engine.duration);
  await run(100);
  expect(player.bg).toBe(paper);
  expect(player.controls.panes.list().map((p) => [p.id, p.on])).toEqual(expect.arrayContaining([['comm', false], ['raid/foes', true]]));
  player.controls.panes.reset();
  expect(player.controls.panes.list().find((p) => p.id === 'comm')?.on).toBe(true);
});

it('sends nothing, and leaves the settings of the app as they were', async () => {
  const was = JSON.stringify(settings.get());
  player.engine.play();
  await run(3000);
  player.controls.setFont('large');
  player.controls.panes.toggle('group');
  player.flush();
  expect(out.some((w) => w[0] === 'layout')).toBe(true);
  for (let x = 5; x < 1600; x += 50) {
    for (let y = 5; y < 900; y += 50) {
      player.mouse('move', x / 10, y / 20);
      player.mouse('down', x / 10, y / 20);
      player.mouse('up', x / 10, y / 20);
    }
  }
  await run(20_000);
  player.flush();
  expect(JSON.stringify(settings.get())).toBe(was);
  expect(touched.length).toBeGreaterThan(0);
  expect(touched.filter((k) => /send|connect|cloud|write|save|store/i.test(k))).toEqual([]);
});

it('shows a script pane where the recorded settings have it', async () => {
  await run(0);
  player.engine.seek(player.engine.duration);
  await run(100);
  player.flush();
  const laid = out.flatMap((w) => (w[0] === 'layout' ? [w[1]] : [])).at(-1)!;
  expect(laid.boxes.map((b) => b.id)).toContain('raid/foes');
  expect(JSON.stringify(out.filter((w) => w[0] === 'pane' && JSON.stringify(w).includes('raid/foes')))).toContain('A troll');
});

it('is over when it is closed', async () => {
  player.engine.play();
  await run(1500);
  player.dispose();
  out = [];
  await run(60_000);
  expect(out).toEqual([]);
});

it('does not show the width commands, which the player never saw', async () => {
  player.engine.play();
  await run(4000);
  expect(out.filter((w) => w[0] === 'echo')).toEqual([['echo', 'kill troll']]);
});
