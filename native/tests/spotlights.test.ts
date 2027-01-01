// The Spotlights tab and its viewer: what the filter writes, which card
// stays, what a reel shows (its text alone), its keys, and that nothing of
// it is kept or left behind.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { placeScriptPane } from '../../src/layout/model';
import { defaultLayout } from '../../src/layout/types';
import type { Reel } from '../../src/player/spotlight-reel';
import type { RunLibrary } from '../../src/runs/library';
import { OPEN_FILTERS, SPOTLIGHT_PALETTE_TWEAK } from '../../src/share/spotlights';
import { SettingsStore } from '../../src/settings/store';
import type { SpotlightSettings } from '../../src/settings/types';
import type { MapFiles } from '../core/map-files';
import { Player, type PlayerWire } from '../core/player';
import { Chosen } from '../core/ui/chosen';
import { SpotlightViewer } from '../core/ui/spotlight-viewer';
import { SpotlightsPage } from '../core/ui/spotlights-page';
import type { Scenery } from '../core/ui/start';
import { Ui } from '../core/ui/ui';
import type { MapView } from '../core/views/map';

const sheets = new Map<string, string>();
let painted: string[] = [];
const touched: string[] = [];
const quiet: Record<string, unknown> = {
  measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.5 + track),
  sheet: (id: string, ...rest: unknown[]) => {
    const svg = rest.find((x) => typeof x === 'string' && x.includes('<')) as string;
    if (sheets.get(id) !== svg) painted.push(id);
    sheets.set(id, svg);
  },
  unsheet: (id: string) => sheets.delete(id), read: () => null, list: () => [],
};
const scenery = { sheets: () => [] } as unknown as Scenery;
const E = '\x1b';
const S = 1e6;
const T0 = Date.UTC(2026, 8, 26, 12) * 1000;
/** Runs an hour apart, each with a kill 60 s in; `r0` is the oldest. */
const start = (i: number): number => T0 + i * 3600 * S;
const text = (i: number): string => [
  [0, `${E}GMCP Char.Name {"name":"${i % 2 ? 'Borin' : 'Gittan'}"}`],
  [0, `${E}VIEW ${JSON.stringify({ layout: placeScriptPane(defaultLayout(), 'raid/foes', { dock: 'left', rows: 8, cols: 30 }) })}`],
  [1, `${E}SPANE raid/foes {"title":"Foes","lines":[],"links":[]}`],
  [55, `Before kill ${i}.`], [60, `${E}[31mFoe${i} the Orc has drawn his last breath! R.I.P.${E}[0m`], [62, `After kill ${i}.`],
].map(([s, t]) => `${start(i) + (s as number) * S} ${t}\n`).join('');
const cut = (t: string, from: number, to: number): string => t.split('\n').filter((l) => l && Number(l.slice(0, 16)) >= from && Number(l.slice(0, 16)) <= to).map((l) => `${l}\n`).join('');
const n = (id: string): number => Number(id.slice(1));
const meta = (i: number) => ({ runId: `r${i}`, startedUs: start(i), sealed: true, bytes: 10, saved: true, character: i % 2 ? 'Borin' : 'Gittan', summary: { startUs: start(i), endUs: start(i) + 90 * S, character: i % 2 ? 'Borin' : 'Gittan', level: 10 } });
const lib = (many: number): RunLibrary => ({
  characters: async () => ['Borin', 'Gittan'],
  store: { listRuns: async () => Array.from({ length: many }, (_, i) => meta(i)) },
  events: async ([id]: string[]) => [{ type: 'pkill', us: start(n(id!)) + 60 * S, logUs: start(n(id!)) + 60 * S, name: `Foe${n(id!)}`, race: 'the Orc' }],
  chainLogRange: async (id: string, from: number, to: number) => ({ meta: meta(n(id)), text: cut(text(n(id)), from, to) }),
}) as unknown as RunLibrary;

beforeEach(() => {
  Object.assign(globalThis, { host: new Proxy(quiet, { get: (t, k: string) => t[k] ?? ((): null => (touched.push(k), null)) }) });
  vi.useFakeTimers();
  sheets.clear();
  touched.length = 0;
});
afterEach(() => void vi.useRealTimers());

const open = async (many: number) => {
  const ui = new Ui(() => {});
  let filters: SpotlightSettings = { ...OPEN_FILTERS, characters: [] };
  const played: { reel: Reel; start: number; left: Parameters<ConstructorParameters<typeof SpotlightsPage>[2]['play']>[3] }[] = [];
  const wrote: Partial<SpotlightSettings>[] = [];
  const page = new SpotlightsPage(ui, scenery, {
    library: async () => lib(many), filters: () => filters, tab: () => {},
    characters: new Chosen(), setFilters: (f) => (wrote.push(f), void (filters = { ...filters, ...f })),
    play: (reel, at, _theme, left) => void played.push({ reel, start: at, left }),
  });
  ui.resize(1716, 1056, 1);
  ui.push(page);
  const still = async (): Promise<void> => (await vi.advanceTimersByTimeAsync(20), ui.flush());
  await still();
  const cards = (): string[] => [...sheets].filter(([id]) => id.startsWith('spw-card-')).map(([, svg]) => /Foe\d+/.exec(svg.replace(/<[^>]*>/g, ''))?.[0] ?? '?');
  return { ui, played, wrote, still, cards, key: async (name: string, t = '') => (ui.top!.key!(name, t, name), await still()) };
};

it('shows a card for each, and plays the chosen one or all', async () => {
  const { cards, key, played } = await open(4);
  expect([...cards()].sort()).toEqual(['Foe0', 'Foe1', 'Foe2', 'Foe3']);
  expect(sheets.get('spw-foot')).toContain('4 spotlights');
  painted = [];
  await key('ArrowRight');
  expect(painted.sort()).toEqual(['spw-card-0', 'spw-card-1']);
  await key('Enter');
  await key('p', 'p');
  expect(played.map((p) => p.start)).toEqual([1, 0]);
  expect(played[0]!.reel.spots).toHaveLength(4);
});

it('turns the wall without painting its cards again', async () => {
  const { ui, cards, still } = await open(60);
  const seen = cards().length;
  expect(seen).toBeLessThan(60);
  painted = [];
  ui.mouse('wheel', 800, 500, 1);
  await still();
  // What came is painted, and the row that was cut by the foot.
  expect(painted.filter((id) => id.startsWith('spw-card-')).length).toBeLessThan(seen);
  expect(sheets.has('spw-card-0')).toBe(false);
});

it('chooses characters without writing it, and the chosen card stays when it still passes', async () => {
  const { key, wrote, cards, played } = await open(4);
  const names = cards();
  const at = names.findIndex((f) => n(f.replace('Foe', 'r')) % 2 === 0 && names.indexOf(f) > 0);
  for (let i = 0; i < at; i++) await key('ArrowRight');
  await key('f', 'f');
  await key('Tab');
  // All, Borin, Gittan: only Gittan's from here.
  await key('ArrowRight');
  await key('ArrowRight');
  await key('Enter');
  expect(cards()).toHaveLength(2);
  // Both, then All, which is all again; pressed once more it stays.
  await key('ArrowLeft');
  await key('Enter');
  expect(cards()).toHaveLength(4);
  await key('ArrowLeft');
  for (let i = 0; i < 2; i++) await key('Enter');
  expect(cards()).toHaveLength(4);
  await key('ArrowRight');
  await key('ArrowRight');
  await key('Enter');
  expect(cards()).toHaveLength(2);
  expect(wrote).toEqual([]);
  await key('Escape');
  await key('Enter');
  expect(played[0]!.reel.spots[played[0]!.start]!.label).toContain(names[at]);
});

it('a card asked for while the filter changes is played from the new wall', async () => {
  const { ui, played, still } = await open(4);
  const press = (name: string, t = ''): void => ui.top!.key!(name, t, name);
  press('f', 'f');
  for (let i = 0; i < 3; i++) press('ArrowRight');
  press('Enter'); // PvP kills off: nothing passes
  press('p', 'p');
  await still();
  expect(played).toEqual([]);
  expect(sheets.get('spw-empty')).toContain('No spotlights match');
});

// ----------------------------------------------------------------- the viewer

const view = async (many = 3, at = 0) => {
  const { ui, played, key: wall, still } = await open(many);
  await wall('p', 'p');
  const { reel } = played[0]!;
  const out: PlayerWire[] = [];
  const settings = new SettingsStore({ factory: null, storage: null, win: null });
  const map = { lend: () => {}, settle: () => {}, sync: () => {} } as unknown as MapView;
  const player = new Player({ out: (w) => out.push(w), settings, files: { store: { source: () => Promise.resolve(null) } } as unknown as MapFiles, map, events: () => false }, reel.chain, [], { character: '' }, {
    edits: { windows: reel.spots.map((s) => ({ fromUs: s.fromUs, toUs: s.toUs })), blankLines: 100 }, tweak: SPOTLIGHT_PALETTE_TWEAK, viewer: { font: 'default', theme: 'default' },
  });
  const said: unknown[] = [];
  const viewer = new SpotlightViewer(ui, scenery, player, player.timeline, reel, at, {
    stage: (s) => void said.push(s ? 'stage' : 'off'), mark: () => {}, fullscreen: () => void said.push('full'), isFull: () => false, closed: () => void said.push('closed'),
  }, (i) => void said.push(i));
  player.resize(160, 45, { w: 10, h: 20, dpr: 1, W: 1600, H: 900 }, { w: 10, h: 20, dpr: 1 });
  ui.push(viewer);
  const run = async (ms: number): Promise<void> => (await vi.advanceTimersByTimeAsync(ms), player.flush(), ui.flush());
  await run(50);
  const lines = (): string[] => out.flatMap((w) => (w[0] === 'line' ? [w[1]] : []));
  return { ui, player, out, said, settings, run, lines, still, reel, key: async (name: string, t = '') => (ui.top!.key!(name, t, name), await run(50)) };
};
const place = (): string | undefined => /\d+ \/ \d+/.exec(sheets.get('sv-head') ?? '')?.[0];

it('plays the moments one after the other, the text alone', async () => {
  const { player, lines, out, run, settings } = await view();
  const was = JSON.stringify(settings.get());
  expect(place()).toBe('1 / 3');
  await run(player.engine.duration + 1000);
  const text = lines();
  expect(text.filter((l) => /^Foe/.test(l))).toHaveLength(3);
  // The screen is emptied before each, and none begins with a login.
  expect(text.filter((l) => l === '').length).toBeGreaterThanOrEqual(300);
  expect(text.join('\n')).not.toContain('logged in');
  const boxes = out.flatMap((w) => (w[0] === 'layout' ? w[1].boxes : []));
  expect(boxes).toEqual([]);
  const look = out.flatMap((w) => (w[0] === 'look' ? [w[1]] : [])).at(-1)!;
  expect(look.ansi[1]).toBe(parseInt(SPOTLIGHT_PALETTE_TWEAK[1]!.slice(1), 16));
  expect(place()).toBe('3 / 3');
  expect(sheets.get('sv-end')).toContain('Play again');
  expect(JSON.stringify(settings.get())).toBe(was);
  expect(touched.filter((k) => /send|connect|cloud|write|save|store/i.test(k))).toEqual([]);
});

it('goes to the next and the one before, and plays again from the end', async () => {
  const { player, key, run } = await view();
  await key('ArrowRight');
  expect(place()).toBe('2 / 3');
  await key('ArrowLeft');
  expect(place()).toBe('1 / 3');
  await key(' ', ' ');
  expect(player.engine.playing).toBe(false);
  await key(' ', ' ');
  await run(player.engine.duration + 1000);
  expect(player.engine.playing).toBe(false);
  await key('p', 'p');
  expect([place(), player.engine.playing]).toEqual(['1 / 3', true]);
  expect(sheets.has('sv-end')).toBe(false);
});

it('Display has the arrows while it is open; a chosen theme has its own red', async () => {
  const { player, key, out } = await view();
  await key('d', 'd');
  await key('ArrowDown');
  await key('ArrowRight');
  expect([player.controls.theme(), place()]).toEqual(['dark', '1 / 3']);
  expect(out.flatMap((w) => (w[0] === 'look' ? [w[1]] : [])).at(-1)!.ansi[1]).not.toBe(parseInt(SPOTLIGHT_PALETTE_TWEAK[1]!.slice(1), 16));
  await key('Escape');
  expect(sheets.has('sv-pop')).toBe(false);
  expect(sheets.has('sv-head')).toBe(true);
});

it('begins where it is asked to, and gives the window back when it is left', async () => {
  const { ui, key, said, out, run } = await view(3, 1);
  expect(place()).toBe('2 / 3');
  await key('Escape');
  expect(said).toEqual(['stage', 1, 'off', 'closed']);
  expect(ui.top).toBeInstanceOf(SpotlightsPage);
  painted = [];
  const sent = out.length;
  await run(20_000);
  expect(painted).toEqual([]);
  expect(out).toHaveLength(sent);
});
