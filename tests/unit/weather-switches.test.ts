// @vitest-environment happy-dom
// Weather, Character effects and Balloons: three switches, none under
// another (stage 109, ADR 0217). The hook and the controller with a counted
// engine and counted balloons: what is loaded for each of the eight, that
// one never restarts the other, and that nothing stays behind.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import type { RunEvent } from '../../src/runs/events';
import { SettingsStore } from '../../src/settings';
import type { Categories } from '../../src/weather/protocol';

interface Engine { cats: Categories; live: boolean; fail(m: string): void }
interface Flying { live: boolean; up: number; geometry(): { W: number }; on(): boolean }
const made = vi.hoisted(() => ({ engines: [] as unknown[], balloons: [] as unknown[], start: true, available: true }));
const engines = made.engines as Engine[], balloons = made.balloons as Flying[];

vi.mock('../../src/weather/support', async (real) => ({ ...(await real<object>()), weatherAvailable: () => made.available }));
vi.mock('../../src/weather/index', () => ({
  CANVAS_RATIO: 1,
  createWeather: (_h: unknown, o: { categories: Categories; onError(m: string): void }) => {
    if (!made.start) return null;
    const e = { cats: o.categories, live: true, fail: o.onError };
    made.engines.push(e);
    return {
      setCategories: (c: Categories) => (e.cats = c),
      setState: () => {}, emit: () => {}, refresh: () => {}, setSpeed: () => {},
      geometry: () => ({ W: 7 }),
      destroy: () => (e.live = false),
    };
  },
}));
vi.mock('../../src/weather/balloons/notices', () => ({
  startNotices: (d: { geometry(): { W: number }; on(): boolean }) => {
    const b = { live: true, up: 0, geometry: d.geometry, on: d.on };
    made.balloons.push(b);
    return { show: () => b.up++, idle: () => Promise.resolve(), list: () => Array.from({ length: b.up }), destroy: () => (b.live = false) };
  },
}));

const { installWeather } = await import('../../src/weather/hook');
const { ASKED_MS } = await import('../../src/weather/controller');

type On = [weather: boolean, body: boolean, balloons: boolean];
const ALL: On[] = Array.from({ length: 8 }, (_, i) => [!!(i & 4), !!(i & 2), !!(i & 1)]);
const hooks: { dispose(): void }[] = [];

function setup(on: On, phone = false) {
  const settings = new SettingsStore({ factory: null, storage: null, win: null });
  const turn = ([enabled, body, balloons]: On): void => settings.update({ weather: { enabled, body, balloons } });
  turn(on);
  const el = document.createElement('div'), gameEl = document.createElement('div');
  el.append(gameEl);
  document.body.append(el);
  const runs = new Set<(e: RunEvent) => void>();
  const bus = new Bus(), notes: string[] = [], layouts = new Set<() => void>();
  const hook = installWeather({
    bus, game: new GameState(), settings,
    cockpit: { el, gameEl, isPhoneGame: phone, onLayout: (f: () => void) => (layouts.add(f), () => layouts.delete(f)), syncHoles: () => {}, docksForWeather: () => [] } as never,
    notify: (t) => notes.push(t),
    runs: { subscribe: (f) => (runs.add(f), () => runs.delete(f)), live: () => [], chain: () => Promise.resolve([]) },
  });
  hooks.push(hook);
  /** Everything applied: the controller's chunk and the balloons'. */
  const rest = async (): Promise<void> => {
    const c = await hook.settled();
    await c?.balloons();
  };
  const said: string[] = [];
  const command = (a: string) => hook.command(a, (t) => said.push(t));
  return { settings, turn, hook, rest, notes, command, said, el };
}
const live = () => ({ engine: engines.filter((e) => e.live), balloons: balloons.filter((b) => b.live) });
const sky = (c: Categories) => [c.sky, c.daySky, c.precipitation, c.lightning, c.fog, c.darkness];

beforeEach(() => {
  engines.length = balloons.length = 0;
  made.start = made.available = true;
});
afterEach(() => {
  for (const h of hooks.splice(0)) h.dispose();
  expect(live()).toEqual({ engine: [], balloons: [] });
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the three switches', () => {
  it('all eight, from each to each: only what is on is there, and what stays on is not started again', async () => {
    for (const from of ALL) for (const to of ALL) {
      engines.length = balloons.length = 0;
      const t = setup(from);
      for (const on of [from, to]) {
        t.turn(on);
        await t.rest();
        const at = `${from} to ${to}, at ${on}`;
        const { engine, balloons: flying } = live();
        expect(engine.length, at).toBe(on[0] || on[1] ? 1 : 0);
        if (engine[0]) {
          expect(sky(engine[0].cats).every((c) => c === on[0]), at).toBe(true);
          expect(engine[0].cats.body, at).toBe(on[1]);
        }
        expect(flying.length, at).toBe(on[2] ? 1 : 0);
        expect(t.hook.controller === null, at).toBe(!on.some(Boolean));
      }
      expect(engines.length).toBe((from[0] || from[1]) && (to[0] || to[1]) ? 1 : +(from[0] || from[1]) + +(to[0] || to[1]));
      expect(balloons.length).toBe(from[2] && to[2] ? 1 : +from[2] + +to[2]);
      t.hook.dispose();
      expect(live()).toEqual({ engine: [], balloons: [] });
    }
  });

  it('balloons alone measure the layout themselves; with an engine they have its', async () => {
    const t = setup([false, false, true]);
    await t.rest();
    expect(engines).toEqual([]);
    expect(balloons[0]!.geometry()).toMatchObject({ W: 0, out: { x: 0 }, panes: [] });
    t.turn([true, false, true]);
    expect(balloons[0]!.geometry()).toEqual({ W: 7 });
    t.turn([false, false, true]);
    expect(balloons[0]!.geometry()).toMatchObject({ W: 0 });
    expect(balloons).toHaveLength(1);
  });

  it('flipped while the chunks load: what is on when they have come, and nothing after a dispose', async () => {
    const t = setup([true, true, true]);
    t.turn([false, false, false]);
    t.turn([false, false, true]);
    await t.rest();
    expect(live().engine).toEqual([]);
    expect(live().balloons).toHaveLength(1);
    const u = setup([true, true, true]);
    u.hook.dispose();
    await u.hook.settled();
    await new Promise((r) => setTimeout(r, 20));
    expect(u.hook.controller).toBeNull();
    expect(engines).toEqual([]);
    expect(balloons).toHaveLength(1);
  });

  it('a phone has the first two, never balloons', async () => {
    const t = setup([false, false, true], true);
    await t.rest();
    expect(t.hook.controller).toBeNull();
    t.turn([false, true, true]);
    await t.rest();
    expect(live().engine).toHaveLength(1);
    expect(await t.hook.controller!.balloons(true)).toBeNull();
    expect(balloons).toEqual([]);
  });
});

describe('an engine that cannot run', () => {
  it('no OffscreenCanvas: said once, and the balloons fly without it', async () => {
    made.available = false;
    const t = setup([true, true, true]);
    await t.rest();
    expect(t.notes).toHaveLength(1);
    expect(live().balloons).toHaveLength(1);
    t.turn([false, true, true]);
    expect(t.notes).toHaveLength(1);
    t.turn([true, true, true]);
    expect(t.notes).toHaveLength(2);
    expect(engines).toEqual([]);
    expect(balloons).toHaveLength(1);
  });

  it('one that breaks goes, is said once and not tried again until its switch is; the balloons stay', async () => {
    const t = setup([true, true, true]);
    await t.rest();
    engines[0]!.fail('lost');
    expect(t.notes).toEqual(['Weather effects stopped: lost']);
    expect(live().engine).toEqual([]);
    expect(t.hook.controller!.engine).toBeNull();
    t.settings.update({ weather: { fog: false } });
    expect(engines).toHaveLength(1);
    t.turn([false, false, true]);
    t.turn([false, true, true]);
    expect(live().engine).toHaveLength(1);
    expect(balloons).toHaveLength(1);
    made.start = false;
    t.turn([false, false, false]);
    t.turn([true, false, false]);
    await t.rest();
    expect(t.notes.at(-1)).toBe('Weather effects could not start in this browser.');
    expect(t.hook.controller).toBeNull();
  });
});

describe('#weather', () => {
  it('balloon with all three off: one flies, the game\'s own do not, and when it is gone nothing is left', async () => {
    const t = setup([false, false, false]);
    vi.useFakeTimers();
    await t.command('balloon great');
    expect(t.said).toEqual(['Balloons are off in Settings → Weather; this one flies anyway.']);
    expect(balloons[0]).toMatchObject({ live: true, up: 1 });
    expect(balloons[0]!.on()).toBe(false);
    expect(engines).toEqual([]);
    await vi.advanceTimersByTimeAsync(ASKED_MS * 3);
    expect(balloons[0]!.live).toBe(true);
    balloons[0]!.up = 0;
    await vi.advanceTimersByTimeAsync(ASKED_MS);
    expect(balloons[0]!.live).toBe(false);
    expect(t.hook.controller).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(t.settings.get().weather).toMatchObject({ enabled: false, body: false, balloons: false });
  });

  it('balloon, then Balloons switched on: the same ones, and they stay', async () => {
    const t = setup([false, false, false]);
    vi.useFakeTimers();
    await t.command('balloon great');
    t.turn([false, false, true]);
    balloons[0]!.up = 0;
    await vi.advanceTimersByTimeAsync(ASKED_MS * 3);
    expect(balloons).toHaveLength(1);
    expect(balloons[0]!.live).toBe(true);
    expect(balloons[0]!.on()).toBe(true);
  });

  it('demo: the whole weather whatever the switches say, and every one of the eight as it was after', async () => {
    for (const on of ALL) for (const end of ['stop', 'off'] as const) {
      engines.length = balloons.length = 0;
      const t = setup(on);
      await t.rest();
      const before = t.settings.get().weather;
      await t.command('demo');
      expect(sky(live().engine[0]!.cats).every(Boolean)).toBe(true);
      expect(live().engine[0]!.cats.body).toBe(true);
      expect(t.hook.controller!.state().clock).toBe('night');
      if (end === 'stop') await t.command('stop');
      else t.settings.update({ weather: { enabled: false } });
      expect(t.settings.get().weather, `${on} ${end}`).toEqual(end === 'stop' ? before : { ...before, enabled: false });
      const now: On = end === 'stop' ? on : [false, on[1], on[2]];
      const { engine, balloons: flying } = live();
      expect(engine.length, `${on} ${end}`).toBe(now[0] || now[1] ? 1 : 0);
      if (engine[0]) {
        expect(sky(engine[0].cats).every((c) => c === now[0])).toBe(true);
        expect(engine[0].cats.body).toBe(now[1]);
      }
      expect(flying.length).toBe(now[2] ? 1 : 0);
      expect(balloons.length).toBe(on[2] ? 1 : 0);
      t.hook.dispose();
    }
  });
});
