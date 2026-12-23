// What sends a balloon up: the run's events, rated as the web client's, only
// while Balloons is on; and `#weather balloon`.
import { expect, it } from 'vitest';
import { Bus } from '../../src/core/bus';
import { GameState } from '../../src/gmcp/state';
import type { RunEvent } from '../../src/runs/events';
import { SettingsStore } from '../../src/settings/store';
import type { Cockpit } from '../core/cockpit';
import type { SendUp } from '../core/balloons';
import { passengerOf } from '../../src/weather/balloons/passenger';
import { Weather } from '../core/weather';

const kill = (seq: number, xpDelta: number): RunEvent => ({ type: 'kill', us: seq, logUs: seq, mobName: 'an orc', xpDelta });

function setup(chain: RunEvent[]) {
  const settings = new SettingsStore({ win: null, factory: null, storage: null });
  const sent: SendUp[] = [];
  const live: RunEvent[] = [];
  let tell: ((e: RunEvent) => void) | null = null;
  const at = { W: 1200, H: 900, out: { x: 0, y: 0, w: 900, h: 880 }, panes: [], cell: { w: 9, h: 18, dpr: 2 } };
  const weather = new Weather({
    bus: new Bus(),
    game: new GameState(),
    settings,
    cockpit: { setSky: () => {}, inWeather: () => at } as unknown as Cockpit,
    playing: () => true,
    post: (m) => m.t === 'balloon' && sent.push(m),
    runs: { subscribe: (fn) => ((tell = fn), () => void (tell = null)), live: () => live, chain: () => Promise.resolve([...chain, ...live]) },
  });
  settings.subscribe(() => weather.sync());
  weather.sync();
  const happen = (e: RunEvent): void => {
    live.push(e);
    tell?.(e);
  };
  const turn = (on: boolean): void => settings.update((d) => void (d.weather.balloons = on));
  return { weather, settings, sent, happen, turn, follows: () => tell !== null };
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
  expect(t.weather.command('balloon')).toMatch(/are off/);
  expect(t.sent).toHaveLength(1);
});
