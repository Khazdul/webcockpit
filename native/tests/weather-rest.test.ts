// The weather, Character effects and Life are turned on once, for everybody, now
// that they are made anew (core/weather-rest.ts): not twice, not over what
// has been turned off since on this computer or another, and nothing is written before the account answers.

import { expect, it } from 'vitest';
import { SettingsStore } from '../../src/settings/store';
import { migrateWeather } from '../../src/settings/migrate';
import type { WeatherSettings } from '../../src/settings/types';
import { Taken } from '../core/taken';
import { WeatherMore } from '../core/weather-more';
import { WeatherOwn } from '../core/weather-own';
import { WeatherRest } from '../core/weather-rest';

const OFF = { enabled: false, body: false, rested: true } as const;
interface Files {
  taken: string | null;
  more: string | null;
}
/** A start of the app: `files` are its `taken.json` and `weather-more.json`, `w` what the settings hold. */
function start(w: Partial<WeatherSettings>, o: { files?: Files; pair?: { body: boolean; balloons: boolean } } = {}) {
  const store = new SettingsStore({ win: null, factory: null, storage: null });
  store.update((d) => void Object.assign(d.weather, w));
  const files = o.files ?? { taken: null, more: null };
  const taken = new Taken(files.taken, (t) => (files.taken = t));
  const more = new WeatherMore(files.more, (t) => (files.more = t), 'device');
  store.subscribe((now) => more.hear(now.weather));
  const rest = new WeatherRest(new WeatherOwn(o.pair ? JSON.stringify({ device: o.pair }) : null, taken, 'device'), taken, 'device', more);
  /** What is on. */
  const on = (): string => Object.entries(rest.get(store.get().weather)).filter(([, v]) => v).map(([k]) => k).sort().join(' ');
  return { store, rest, on, files };
}
/** The settings as an app of 0.4.1 writes them: without what it does not know. */
const by041 = ({ woken: _w, scenery: _s, life: _l, ...left }: WeatherSettings): Partial<WeatherSettings> => left;

it('turns on what 0.4.1 turned off, shown at once and written when the settings are the player\'s own', async () => {
  const t = start(OFF);
  expect(t.on()).toBe('body enabled life');
  expect(t.store.get().weather).toMatchObject(OFF);
  expect(t.files.taken).toBeNull();
  expect(await t.rest.settle(t.store)).toBe(true);
  expect(t.store.get().weather).toMatchObject({ enabled: true, body: true, life: true, balloons: false, rested: true, woken: true });
  expect(t.on()).toBe('body enabled life');
  expect(await t.rest.settle(t.store)).toBe(false);
});

it.each(['enabled', 'body', 'life'] as const)('%s turned off after that stays off, also when an older app has written the settings', async (key) => {
  const t = start(OFF);
  await t.rest.settle(t.store);
  t.rest.set(t.store, key, false);
  const left = ['body', 'enabled', 'life'].filter((k) => k !== key).join(' ');
  expect(t.on()).toBe(left);
  expect(await t.rest.settle(t.store)).toBe(false);
  const next = start(by041(t.store.get().weather), { files: t.files });
  expect(next.on()).toBe(left);
  expect(await next.rest.settle(next.store)).toBe(false);
  expect(next.on()).toBe(left);
  expect(next.store.get().weather.life).toBe(key === 'life' ? false : undefined);
});

it('leaves what another computer has turned off since', async () => {
  const t = start({ ...OFF, life: false, woken: true });
  expect(t.on()).toBe('');
  expect(await t.rest.settle(t.store)).toBe(false);
  expect(t.on()).toBe('');
});

it('a computer that is updated later finds the mark, though an app of 0.4.1 had written the settings', async () => {
  const one = start(OFF);
  await one.rest.settle(one.store);
  for (const key of ['enabled', 'life'] as const) one.rest.set(one.store, key, false);
  // The other computer, still on 0.4.1, turns the balloons on; the first one starts again; the other gets this version.
  const again = start({ ...by041(one.store.get().weather), balloons: true }, { files: one.files });
  await again.rest.settle(again.store);
  const other = start(again.store.get().weather);
  expect(other.on()).toBe('balloons body');
  expect(await other.rest.settle(other.store)).toBe(false);
  expect(other.on()).toBe('balloons body');
});

it('keeps Scenery and Balloons as the player had them', async () => {
  const t = start({ ...OFF, enabled: true, scenery: true, balloons: true });
  await t.rest.settle(t.store);
  expect(t.on()).toBe('balloons body enabled life scenery');
  // (An older app has dropped it from the settings: it is known here.)
  const u = start(OFF, { files: { taken: null, more: '{"device":{"scenery":true,"life":false}}' } });
  await u.rest.settle(u.store);
  expect(u.on()).toBe('body enabled life scenery');
  expect(u.store.get().weather.scenery).toBe(true);
});

it('says nothing to whom it was on for: a new folder, or an app from before 0.4.1', async () => {
  const t = start({});
  expect(await t.rest.settle(t.store)).toBe(false);
  expect(t.on()).toBe('body enabled life');
  // (A 0.4.1 that comes later finds the old mark, and turns nothing off.)
  expect(t.store.get().weather.rested).toBe(true);
});

it('a switch turned before the account has answered is what the player wants', () => {
  const t = start(OFF);
  t.rest.set(t.store, 'enabled', false);
  expect(t.on()).toBe('body life');
});

it("takes the balloons of 0.2.0's pair along", async () => {
  const t = start({ enabled: false }, { pair: { body: false, balloons: true } });
  expect(t.on()).toBe('balloons body enabled life');
  await t.rest.settle(t.store);
  expect(t.store.get().weather).toMatchObject({ enabled: true, body: true, balloons: true });
});

it('the marks are kept by whoever reads the settings', () => {
  expect(migrateWeather({ enabled: true, apart: true, rested: true, woken: true })).toMatchObject({ rested: true, woken: true });
  expect(migrateWeather({ enabled: true, apart: true, rested: 1, woken: 1 })).not.toHaveProperty('woken');
});
