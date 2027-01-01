// The weather, Character effects and Balloons, and Scenery and Life:
// switches, none under another. Where the two come from is weather-own.test.ts.
import { expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { type ClockState, ClockModel } from '../../src/gmcp/clock';
import { GameState } from '../../src/gmcp/state';
import { SettingsStore } from '../../src/settings/store';
import type { RunEvent } from '../../src/runs/events';
import type { Cockpit } from '../core/cockpit';
import { PlaceWatch } from '../core/place';
import type { ToSky } from '../core/sky';
import { type Shows, anyShown } from '../core/sky2/shows';
import { SkyState } from '../core/sky2/state';
import { Weather } from '../core/weather';
import type { Geometry } from '../../src/weather/protocol';
import { WeatherOwn } from '../core/weather-own';
import { Taken } from '../core/taken';

type On = [weather: boolean, body: boolean, balloons: boolean];
const ALL: On[] = Array.from({ length: 8 }, (_, i) => [!!(i & 4), !!(i & 2), !!(i & 1)]);

function setup(on: On, bg = '#1e2326', clock?: ClockState) {
  const settings = new SettingsStore({ win: null, factory: null, storage: null });
  settings.update((d) => void ((d.weather.enabled = on[0]), (d.appearance.bg = bg)));
  const own = new WeatherOwn(null, new Taken(null, () => {}), 'device');
  const all: ToSky[] = [];
  const tell = new Set<(e: RunEvent) => void>();
  const page = { sky: false, playing: true, W: 1200 };
  const bus = new Bus();
  const game = new GameState();
  if (clock) game.clock.state = clock;
  const weather = new Weather({
    bus, game, settings, own: { get: (w) => ({ enabled: w.enabled, scenery: !!w.scenery, life: !!w.life, ...own.get(w) }) }, place: new PlaceWatch(bus),
    cockpit: {
      setSky: (v: boolean) => (page.sky = v), drawn: 0, words: () => [],
      inWeather: () => ({ W: page.W, H: 900, out: { x: 0, y: 0, w: 900, h: 880 }, panes: [], cell: { w: 9, h: 18, dpr: 2 } }),
    } as unknown as Cockpit,
    sys: () => {}, playing: () => page.playing, post: (m) => all.push(m),
    runs: { subscribe: (fn) => (tell.add(fn), () => void tell.delete(fn)), live: () => [], chain: () => Promise.resolve([]) },
  });
  const turn = ([w, body, balloons]: On): void => {
    settings.update((d) => void (d.weather.enabled = w));
    own.set(settings, 'body', body);
    own.set(settings, 'balloons', balloons);
  };
  turn(on);
  settings.subscribe(() => weather.sync());
  own.subscribe(() => weather.sync());
  weather.sync();
  const happen = (e: RunEvent): void => [...tell].forEach((f) => f(e));
  /** What the weather's thread has come to, by what it was told. */
  const now = () => {
    let s: { bare: boolean; body: boolean } | null = null;
    for (const m of all) {
      if (m.t === 'init') s = { bare: !anyShown(m.shows!), body: m.cats.body };
      else if (m.t === 'off') s = null;
      else if (m.t === 'cats' && s) s.body = m.cats.body;
      else if (m.t === 'shows' && s) s.bare = !anyShown(m.on);
    }
    return s;
  };
  /** Which groups of the sky it shows. */
  const shows = (): Partial<Shows> => {
    const m = all.findLast((q) => q.t === 'init' || q.t === 'shows' || q.t === 'off');
    return m?.t === 'init' ? m.shows! : m?.t === 'shows' ? m.on : {};
  };
  const kills = (): number => {
    const n = all.length;
    happen({ type: 'level_up', us: 1, level: 23 });
    return all.slice(n).filter((m) => m.t === 'balloon').length;
  };
  return { all, bus, game, settings, own, weather, page, turn, now, shows, kills };
}
const wanted = ([w, body]: On) => (w || body ? { bare: !w, body } : null);

it.each(['#1e2326', '#f5ecd2'])('all eight, from each to each, on %s', (bg) => {
  for (const from of ALL) for (const to of ALL) {
    const t = setup(from, bg);
    for (const on of [from, to]) {
      t.turn(on);
      expect(t.now(), `${from} to ${on}`).toEqual(wanted(on));
      expect(t.kills(), `${from} to ${on}`).toBe(on[2] ? 1 : 0);
      expect(t.page.sky).toBe(on.some(Boolean));
    }
  }
});

it('keeps the sky dark at a login until the hour is told, and begins with that; without one it waits a while', () => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  const dark = (t: ReturnType<typeof setup>): boolean => t.all.reduce((g, m) => (m.t === 'init' ? !!m.gone : m.t === 'gone' ? m.on : g), false);
  const t = setup([true, true, true]);
  expect(dark(t)).toBe(true);
  const n = t.all.length;
  t.game.timeLine('3 am on Hevensday, the 12th of Wedmath, year 2973 of the Third Age.');
  vi.advanceTimersByTime(300);
  expect(dark(t)).toBe(false);
  // The night goes before the light, all of it at once.
  const said = t.all.slice(n);
  const at = said.findIndex((m) => m.t === 'state' && m.instant && m.s.clock === 'night');
  expect(at).toBeGreaterThanOrEqual(0);
  expect(said.findIndex((m) => m.t === 'gone')).toBeGreaterThan(at);
  t.weather.sync();
  const none = setup([true, true, true]);
  expect(dark(none)).toBe(true);
  vi.advanceTimersByTime(9000);
  expect(dark(none)).toBe(false);
  // Once for a connection; and not when the hour is known.
  none.turn([false, false, true]);
  none.turn([true, false, true]);
  expect(dark(none)).toBe(false);
  vi.useRealTimers();
});

it('comes up evenly to what the hour is, round the clock, whatever is remembered of the last time and when it is told', () => {
  const T0 = 1_800_000_000_000;
  const lines = (h: number): string[] => [`${h % 12 || 12} ${h < 12 ? 'am' : 'pm'} on Hevensday, the 12th of Wedmath, year 2973 of the Third Age.`, `The current time is ${h % 12 || 12}:20${h < 12 ? 'am' : 'pm'}.`];
  vi.useFakeTimers({ now: T0 });
  /** How light it is, each twentieth of a second; `known`: the clock that is remembered. */
  const light = (known: ClockState | undefined, h: number, tell: boolean): number[] => {
    vi.setSystemTime(T0);
    const t = setup([true, true, false], undefined, known);
    const init = t.all.find((m) => m.t === 'init') as Extract<ToSky, { t: 'init' }> & { gone?: boolean };
    const sky = new SkyState({ ...init.state, weather: ' ' }, init.cats, init.geom);
    let [gone, veil, read] = [!!init.gone && tell, init.gone && tell ? 0 : 1, t.all.length];
    const seen: number[] = [];
    for (let ms = 0; ms < 12_000; ms += 50) {
      if (tell && ms === 700) t.game.timeLine(lines(h)[0]!);
      if (tell && ms === 750) t.game.roomClock(lines(h)[1]!);
      vi.advanceTimersByTime(50);
      for (const m of t.all.slice(read)) {
        if (m.t === 'state') sky.set({ ...m.s, weather: ' ' }, m.instant, !!m.settle);
        if (m.t === 'gone' && tell) gone = m.on;
      }
      read = t.all.length;
      sky.step(ms, 0.05);
      veil = Math.min(1, Math.max(0, veil + (gone ? -0.05 : 0.05) / 1.5));
      seen.push(veil * sky.ambient.reduce((a, v) => a + v, 0));
    }
    t.page.playing = false;
    t.weather.sync();
    return seen;
  };
  const clockAt = (h: number, at: number): ClockState => {
    const c = new ClockModel();
    c.syncTimeLine(lines(h)[0]!, at);
    c.syncRoomClock(lines(h)[1]!, at);
    return c.state;
  };
  for (const h of Array.from({ length: 24 }, (_, i) => i)) {
    // (What it is at that hour, without a login: also a dusk that still sinks.)
    const is = light(clockAt(h, T0 + 750), h, false);
    for (const was of [null, 3, 12, 20]) {
      const seen = light(was === null ? undefined : clockAt(was, T0 - 5000), h, true);
      const say = `${h}:20, remembered ${was}`;
      expect(seen.at(-1)! / is.at(-1)!, say).toBeCloseTo(1, 1);
      seen.forEach((v, i) => {
        expect(v, `${say}, ${i / 20} s`).toBeLessThan(is[i]! * 1.06 + 0.002);
        if (i) expect(Math.abs(v - seen[i - 1]!), `${say}, ${i / 20} s`).toBeLessThan(0.05 * Math.max(...is) + 0.002);
      });
    }
  }
  vi.useRealTimers();
});
it('goes dark first when the hour is told late and it is night where it was day', () => {
  vi.useFakeTimers({ now: 1_800_000_000_000 });
  const old = new ClockModel();
  old.syncTimeLine('12 pm on Hevensday, the 12th of Wedmath, year 2973 of the Third Age.', Date.now());
  const t = setup([true, true, false], undefined, old.state);
  vi.advanceTimersByTime(5000);
  const n = t.all.length;
  t.game.timeLine('3 am on Hevensday, the 12th of Wedmath, year 2973 of the Third Age.');
  vi.advanceTimersByTime(3000);
  const said = t.all.slice(n).flatMap((m) => (m.t === 'gone' ? [`gone ${m.on}`] : m.t === 'state' && m.instant ? ['at once'] : []));
  expect(said).toEqual(['gone true', 'at once', 'gone false']);
  vi.useRealTimers();
});

it('leaves no place in the window for the web\'s blood on a light page', () => {
  const t = setup([true, true, true], '#f4ecd8');
  const init = t.all.find((m) => m.t === 'init')!;
  const g = (init as { geom: Geometry }).geom;
  // (src/weather/worker/body.ts `placeSpatter`: anywhere between there and the window's right edge.)
  const near = Math.min(...Array.from({ length: 2000 }, () => g.protect.left + 40 + Math.random() * (g.W - g.protect.left - 80)));
  expect(near).toBeGreaterThan(g.W + 300);
});

it('tells the thread nothing with all three off, and only the balloon and the layout under it with Balloons alone', () => {
  const t = setup([false, false, false]);
  t.bus.emit('gmcp', { pkg: 'Event.Lightning', data: {} });
  t.page.W = 1300;
  t.weather.sync();
  expect(t.all).toEqual([]);
  t.turn([false, false, true]);
  t.weather.sync();
  expect(t.all).toEqual([]);
  t.kills();
  expect(t.all).toMatchObject([{ t: 'balloon', geom: { W: 1300 } }]);
  t.weather.sync();
  t.page.W = 1000;
  t.weather.sync();
  expect(t.all.slice(1)).toMatchObject([{ t: 'geom', g: { W: 1000 } }]);
  // To the start page: what flies goes too.
  t.page.playing = false;
  t.weather.sync();
  expect(t.all.at(-1)).toEqual({ t: 'off', all: true });
});

it('without the sky says nothing of thunder, but how the character is', () => {
  const t = setup([false, true, false]);
  const n = t.all.length;
  t.bus.emit('gmcp', { pkg: 'Event.Darkness', data: { what: 'start' } });
  t.kills();
  expect(t.all.slice(n).filter((m) => m.t === 'event' || m.t === 'life' || m.t === 'text')).toEqual([]);
  t.game.applyGmcp?.({ pkg: 'Char.Vitals', data: { position: 'sleeping' } } as never);
});

it('#weather shows a try with everything off, and leaves nothing behind', () => {
  const t = setup([false, false, false]);
  expect(t.weather.command('heavy night')).toMatch(/^Trying .* ends it/);
  expect(t.now()).toEqual({ bare: false, body: false });
  expect(t.weather.command('')).toMatch(/is off/);
  expect(t.now()).toBeNull();
  t.weather.command('stunned');
  expect(t.now()).toEqual({ bare: true, body: true });
  t.weather.command('');
  expect(t.now()).toBeNull();
  expect(t.weather.command('nonsense')).toMatch(/^#weather: off/);
});

it('#weather off takes the sky and leaves the two others', () => {
  const t = setup([true, true, true]);
  expect(t.weather.command('off')).toBe('No weather until #weather.');
  expect(t.now()).toEqual({ bare: true, body: true });
  expect(t.kills()).toBe(1);
  t.weather.command('');
  expect(t.now()).toEqual({ bare: false, body: true });
  // The switch goes before it, both ways.
  t.weather.command('off');
  t.turn([false, true, true]);
  t.turn([true, true, true]);
  expect(t.now()).toEqual({ bare: false, body: true });
  t.weather.command('rain');
  t.turn([false, false, false]);
  expect(t.now()).toBeNull();
});

it('Scenery and Life by themselves, on a dark page only', () => {
  for (const [scenery, life, weather] of [[true, false, false], [false, true, false], [true, true, true], [false, true, true]] as const) {
    const t = setup([weather, false, false]);
    t.settings.update({ weather: { scenery, life } });
    expect(t.shows()).toEqual({ weather, scenery, life });
    t.settings.update({ weather: { scenery: false, life: false } });
    expect(t.now()).toEqual(weather ? { bare: false, body: false } : null);
    const light = setup([weather, false, false], '#f5ecd2');
    light.settings.update({ weather: { scenery, life } });
    expect(light.now()).toEqual(weather ? { bare: false, body: false } : null);
  }
});

it('#weather shows a bird or a place whatever the switches say, and the test all of it', () => {
  const t = setup([false, false, false]);
  t.weather.command('geese');
  expect(t.shows()).toEqual({ weather: false, scenery: false, life: true });
  expect(t.all.at(-1)).toEqual({ t: 'life', word: 'geese' });
  t.weather.command('town night');
  expect(t.shows()).toEqual({ weather: true, scenery: true, life: true });
  t.weather.command('');
  expect(t.now()).toBeNull();
  expect(t.weather.stage.begin()).toBeNull();
  expect(t.shows()).toEqual({ weather: true, scenery: true, life: true });
  t.weather.stage.end();
  expect(t.now()).toBeNull();
  // The demo of the weather brings no birds along; the one of what lives does.
  t.weather.command('demo');
  expect(t.shows()).toEqual({ weather: true, scenery: false, life: false });
  t.weather.command('demo life');
  expect(t.shows()).toMatchObject({ weather: true, life: true });
  t.weather.command('stop');
});
