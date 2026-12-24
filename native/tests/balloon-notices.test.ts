// What sends a balloon up: the run's events, rated as the web client's, only
// while Balloons is on; `#weather balloon`, and `#weather demo`.
import { expect, it, vi } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import type { RunEvent } from '../../src/runs/events';
import { SettingsStore } from '../../src/settings/store';
import type { Cockpit } from '../core/cockpit';
import type { SendUp } from '../core/balloons';
import { passengerOf } from '../../src/weather/balloons/passenger';
import { PlaceWatch } from '../core/place';
import { Weather } from '../core/weather';

const kill = (seq: number, xpDelta: number): RunEvent => ({ type: 'kill', us: seq, logUs: seq, mobName: 'an orc', xpDelta });

function setup(chain: RunEvent[]) {
  const settings = new SettingsStore({ win: null, factory: null, storage: null });
  const sent: SendUp[] = [];
  const live: RunEvent[] = [];
  const tell = new Set<(e: RunEvent) => void>();
  const at = { W: 1200, H: 900, out: { x: 0, y: 0, w: 900, h: 880 }, panes: [], cell: { w: 9, h: 18, dpr: 2 } };
  const [all, said]: [ToSky[], string[]] = [[], []];
  const bus = new Bus();
  const weather = new Weather({
    bus,
    place: new PlaceWatch(bus),
    game: new GameState(),
    settings,
    cockpit: { setSky: () => {}, inWeather: () => at, drawn: 0, words: () => [] } as unknown as Cockpit,
    sys: (l) => said.push(l),
    playing: () => true,
    post: (m) => {
      all.push(m);
      if (m.t === 'balloon') sent.push(m);
    },
    runs: { subscribe: (fn) => (tell.add(fn), () => void tell.delete(fn)), live: () => live, chain: () => Promise.resolve([...chain, ...live]) },
  });
  settings.subscribe(() => weather.sync());
  weather.sync();
  const happen = (e: RunEvent): void => {
    live.push(e);
    for (const fn of tell) fn(e);
  };
  const turn = (on: boolean): void => settings.update((d) => void (d.weather.balloons = on));
  return { all, bus, said, weather, settings, sent, happen, turn, /** (One listens all the while: a new level lights the irons.) */
    follows: () => tell.size > 1 };
}

it('is off until it is turned on, and stops when it or the weather is turned off', () => {
  const t = setup([]);
  expect(t.follows()).toBe(false);
  t.turn(true);
  expect(t.follows()).toBe(true);
  t.turn(false);
  expect(t.follows()).toBe(false);
  t.turn(true);
  t.settings.update((d) => void (d.weather.enabled = false));
  expect(t.follows()).toBe(false);
});

it("rates a kill by the chain's, and tells of a new level", async () => {
  const t = setup(Array.from({ length: 30 }, (_, i) => kill(i, 1000)));
  t.turn(true);
  await new Promise((ok) => setTimeout(ok));
  t.happen(kill(100, 9000));
  t.happen({ type: 'level_up', us: 101, level: 23 });
  expect(t.sent.map((s) => s.notice)).toEqual([{ name: 'an orc', xp: 9000, face: 'superb' }, { kind: 'levelup', level: 23 }]);
  expect(t.sent[0]).toMatchObject({ passenger: passengerOf(null), dpr: 2 });
});

it('#weather balloon sends one with Balloons off too, and says why none comes', () => {
  const t = setup([]);
  expect(t.weather.command('balloon as elf superb')).toMatch(/flies anyway/);
  expect(t.sent).toHaveLength(1);
  expect(t.sent[0]!.passenger).toBe('elf');
  expect(t.weather.command('balloon as dragon')).toMatch(/^#weather balloon/);
  expect(t.weather.command('balloon race')).toMatch(/no race yet/);
  t.settings.update((d) => void (d.weather.enabled = false));
  expect(t.weather.command('balloon')).toMatch(/is off/);
  expect(t.sent).toHaveLength(1);
});

it('#weather demo plays the script and gives the game its weather back', () => {
  vi.useFakeTimers();
  const t = setup([]);
  t.settings.update((d) => void (d.weather.body = false));
  expect(t.weather.command('demo hail')).toMatch(/^#weather demo \[sunrise\|/);
  expect(t.weather.command('demo')).toMatch(/^Weather demo: about \d:\d\d\./);
  expect(t.all.at(-1)).toMatchObject({ t: 'cats', cats: { body: true } });
  vi.advanceTimersByTime(60_000);
  expect(t.said[0]).toMatch(/^1\/\d+ Night · stars: /);
  expect(t.all.some((m) => m.t === 'speed' && m.speed > 1)).toBe(true);
  vi.advanceTimersByTime(300_000);
  expect(t.said.at(-1)).toMatch(/^The demo is over/);
  expect(t.sent.length).toBeGreaterThan(0);
  expect(t.all.filter((m) => m.t === 'speed').at(-1)).toEqual({ t: 'speed', speed: 1 });
  expect(t.all.filter((m) => m.t === 'cats').at(-1)).toMatchObject({ cats: { body: false } });
  // Stopped, and ended by the switch.
  t.weather.command('demo rain');
  expect(t.weather.command('stop')).toMatch(/^The demo is over/);
  expect(t.weather.command('stop')).toBe('No demo is on.');
  t.weather.command('demo snow');
  t.settings.update((d) => void (d.weather.enabled = false));
  const n = t.said.length;
  vi.advanceTimersByTime(300_000);
  expect(t.said).toHaveLength(n);
  expect(t.weather.command('demo')).toMatch(/is off/);
  vi.useRealTimers();
});

it('the sky is told where one is at the first room of a connection, and of the next', () => {
  const t = setup([]);
  const enter = (environment: string): void => {
    t.bus.emit('conn.state', { state: 'connecting' });
    t.bus.emit('gmcp', { pkg: 'Room.Info', data: { name: 'Somewhere', area: 'Bree', environment } });
  };
  const at = (): unknown => t.all.flatMap((m) => (m.t === 'place' ? [m.look.kind] : [])).at(-1);
  enter('indoors');
  expect(at()).toBe('building');
  enter('city');
  expect(at()).toBe('city');
});
