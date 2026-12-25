// The weather behind the text, Character effects and Balloons: three
// switches, none under another; and whoever had the weather off has all three
// off when the app's own two are first made.
import { expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import { SettingsStore } from '../../src/settings/store';
import type { RunEvent } from '../../src/runs/events';
import type { Cockpit } from '../core/cockpit';
import { PlaceWatch } from '../core/place';
import type { ToSky } from '../core/sky';
import { Weather } from '../core/weather';
import { WeatherOwn } from '../core/weather-own';

type On = [weather: boolean, body: boolean, balloons: boolean];
const ALL: On[] = Array.from({ length: 8 }, (_, i) => [!!(i & 4), !!(i & 2), !!(i & 1)]);

function setup(on: On, bg = '#1e2326') {
  const settings = new SettingsStore({ win: null, factory: null, storage: null });
  settings.update((d) => void ((d.weather.enabled = on[0]), (d.appearance.bg = bg)));
  const own = new WeatherOwn(null, () => {}, 'device');
  const all: ToSky[] = [];
  const tell = new Set<(e: RunEvent) => void>();
  const page = { sky: false, playing: true, W: 1200 };
  const bus = new Bus();
  const game = new GameState();
  const weather = new Weather({
    bus, game, settings, own, place: new PlaceWatch(bus),
    cockpit: {
      setSky: (v: boolean) => (page.sky = v), drawn: 0, words: () => [],
      inWeather: () => ({ W: page.W, H: 900, out: { x: 0, y: 0, w: 900, h: 880 }, panes: [], cell: { w: 9, h: 18, dpr: 2 } }),
    } as unknown as Cockpit,
    sys: () => {}, playing: () => page.playing, post: (m) => all.push(m),
    runs: { subscribe: (fn) => (tell.add(fn), () => void tell.delete(fn)), live: () => [], chain: () => Promise.resolve([]) },
  });
  const turn = ([w, body, balloons]: On): void => {
    settings.update((d) => void (d.weather.enabled = w));
    own.set(settings.get().weather, 'body', body);
    own.set(settings.get().weather, 'balloons', balloons);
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
      if (m.t === 'init') s = { bare: !!m.bare, body: m.cats.body };
      else if (m.t === 'off') s = null;
      else if (m.t === 'cats' && s) s.body = m.cats.body;
      else if (m.t === 'bare' && s) s.bare = m.on;
    }
    return s;
  };
  const kills = (): number => {
    const n = all.length;
    happen({ type: 'level_up', us: 1, level: 23 });
    return all.slice(n).filter((m) => m.t === 'balloon').length;
  };
  return { all, bus, game, settings, own, weather, page, turn, now, kills };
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
  expect(t.weather.command('off')).toMatch(/behind the text/);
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

const synced = (enabled: boolean, body = true, balloons = true) => ({ enabled, body, balloons });
it('starts from what the synced settings came to: with the weather off, all off', () => {
  let file: string | null = null;
  const open = (space = 'device'): WeatherOwn => new WeatherOwn(file, (t) => (file = t), space);
  // Until then they go with the synced ones, and nothing is written.
  const a = open();
  expect(a.get(synced(false))).toEqual({ body: false, balloons: false });
  expect(a.get(synced(true, true, false))).toEqual({ body: true, balloons: false });
  expect(file).toBeNull();
  a.fix(synced(false));
  // Once: another start with the weather on changes nothing.
  const b = open();
  b.fix(synced(true));
  expect(b.get(synced(true))).toEqual({ body: false, balloons: false });
  b.set(synced(false), 'balloons', true);
  expect(open().get(synced(false))).toEqual({ body: false, balloons: true });
  // Another account on the same computer has its own.
  const c = open('account anna');
  expect(c.get(synced(true, false, true))).toEqual({ body: false, balloons: true });
  c.fix(synced(false));
  expect(open('account anna').get(synced(true))).toEqual({ body: false, balloons: false });
  expect(open().get(synced(true))).toEqual({ body: false, balloons: true });
});
it.each(['', '[]', '{"device":true}', '{"device":{"body":1}}', '{'])('a file that does not read is no file: %s', (text) => {
  expect(new WeatherOwn(text, () => {}, 'device').get(synced(true))).toEqual({ body: true, balloons: true });
});
