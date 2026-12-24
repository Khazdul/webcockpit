// The web's own weather engine and start page's sky on the app's canvas:
// what the graphics card is told is sound, and nothing goes on for nobody.

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Geometry, WeatherState } from '../../src/weather/protocol';
import type { ToSky } from '../core/sky';

// A clock and a chance of the tests' own: a busy machine changes neither, and may take its time over them.
const T0 = Date.UTC(2026, 11, 1, 20);
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let steps: number[][];
let shown: [number, number, boolean][];
let said: ToSky;
const sky = globalThis as unknown as { skyMessage(b: unknown): void; skyShown(): void };

const say = (m: ToSky): void => {
  said = m;
  sky.skyMessage(null);
};
/** The window shows each picture at once. */
const watch = async (ms: number): Promise<number> => {
  const before = shown.length;
  sky.skyShown();
  for (let t = 0; t < ms; t += 10) {
    const n = shown.length;
    await vi.advanceTimersByTimeAsync(10);
    if (shown.length !== n) sky.skyShown();
  }
  return shown.length - before;
};
const geom: Geometry = {
  W: 800, H: 500, dpr: 1, out: { x: 0, y: 0, w: 600, h: 480 }, panes: [{ x: 600, y: 0, w: 200, h: 480 }], protect: { solidTop: 460, fadeTop: 411, left: 40 },
  cell: { w: 8, h: 18, size: 14, font: '14px Hack' },
};
const state = (s: Partial<WeatherState>): WeatherState =>
  ({ weather: ' ', fog: '', clock: 'day', sunU: 0.5, dayAt: -1, nightAt: -1, moonUp: false, moonPhase: 0.8, moonRiseAt: -1, moonSetAt: -1, position: 'standing', ...s });
const begin = (s: Partial<WeatherState>): void =>
  say({
    t: 'init', geom, theme: { bg: '#1e2326', fg: '#d3c6aa' }, moonSpeed: 1, state: state(s),
    cats: { sky: true, daySky: true, precipitation: true, lightning: true, fog: true, darkness: true, body: true },
  });

beforeEach(async () => {
  vi.useFakeTimers({ now: T0 });
  let seed = 7;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  [steps, shown] = [[], []];
  vi.stubGlobal('host', {
    now: () => Date.now() - T0,
    unpack: () => said,
    skyPlay: (l: Float32Array) => void steps.push([...l]),
    skyPixels: () => {},
    skyPresent: (b: number, f: number, p: boolean) => void shown.push([b, f, p]),
  });
  vi.resetModules();
  await import('../core/sky');
});
afterEach(() => {
  say({ t: 'off' });
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const sound = (): void => expect(steps.every((l) => l.every(Number.isFinite))).toBe(true);

it.each([
  ['heavy rain and fog', { weather: '"', fog: '-' }],
  ['snow at night', { weather: '*', clock: 'night', sunU: -1, moonUp: true, moonRiseAt: T0 - 300_000, moonSetAt: T0 + 445_000 }],
  ['clouds', { weather: '~' }],
] as [string, Partial<WeatherState>][])('%s moves, at 30 a second at most', async (_, s) => {
  begin(s);
  await watch(3000);
  const n = await watch(2000);
  expect(n).toBeGreaterThan(10);
  expect(n).toBeLessThanOrEqual(67);
  expect(shown.at(-1)![0]).toBeGreaterThan(0);
  sound();
});

it('stops when the window does not show the last picture, and for good at off', async () => {
  begin({ weather: '"' });
  await watch(2000);
  await vi.advanceTimersByTimeAsync(200);
  const n = shown.length;
  await vi.advanceTimersByTimeAsync(5000);
  expect(shown.length - n).toBeLessThanOrEqual(1);
  say({ t: 'off' });
  expect(shown.at(-1)).toEqual([0, 0, false]);
  expect(await watch(2000)).toBe(0);
});

it.each(['?skyWeather=storm&skyHour=15', '?skyWeather=snow&skyHour=22&skyMonth=0', '?skyWeather=fog&skyHour=6'])("the start page's sky: %s", async (search) => {
  say({ t: 'start', w: 800, h: 500, dpr: 1, epoch: Date.now(), search });
  expect(await watch(2000)).toBeGreaterThan(5);
  expect(shown.at(-1)![2]).toBe(true);
  sound();
});
