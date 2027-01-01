// Scenery and Life (core/weather-more.ts): the one off and the other on for everybody who has said
// nothing, kept by the settings, and not lost to an older client that writes
// the settings without them.

import { expect, it } from 'vitest';
import { SettingsStore } from '../../src/settings/store';
import type { WeatherSettings } from '../../src/settings/types';
import { WeatherMore } from '../core/weather-more';

/** A start of the app with these settings; `file` is its `weather-more.json`. */
function start(w: Partial<WeatherSettings>, file: { text: string | null } = { text: null }, space = 'account one') {
  const store = new SettingsStore({ win: null, factory: null, storage: null });
  store.update((d) => void Object.assign(d.weather, w));
  const more = new WeatherMore(file.text, (t) => (file.text = t), space);
  store.subscribe((now) => more.hear(now.weather));
  return { store, more, file, now: () => more.get(store.get().weather), said: () => ({ scenery: store.get().weather.scenery, life: store.get().weather.life }) };
}

it('are off and on where nothing is said, and nothing is written of it', () => {
  const t = start({ enabled: true });
  t.more.settle(t.store);
  expect(t.now()).toEqual({ scenery: false, life: true });
  expect(t.said()).toEqual({ scenery: undefined, life: undefined });
  expect(t.file.text).toBeNull();
});

it('come back after an older client has written the settings without them', () => {
  const t = start({});
  t.store.update({ weather: { life: false, scenery: true } });
  const after = start({ enabled: true }, t.file);
  expect(after.now()).toEqual({ scenery: true, life: false });
  after.more.settle(after.store);
  expect(after.said()).toEqual({ scenery: true, life: false });
});

it('are what another computer has said since', () => {
  const t = start({ life: true, scenery: true });
  t.more.settle(t.store);
  const after = start({ life: false }, t.file);
  after.more.settle(after.store);
  expect(after.now()).toEqual({ scenery: true, life: false });
  expect(start({}, t.file).now()).toEqual({ scenery: true, life: false });
});

it('are each account\'s own, and a file that does not read is as none', () => {
  const t = start({ life: false });
  t.more.settle(t.store);
  expect(start({}, t.file, 'device').now()).toEqual({ scenery: false, life: true });
  expect(start({}, { text: '{"account one": [' }).now()).toEqual({ scenery: false, life: true });
  expect(start({}, { text: '{"account one": {"life": 1}}' }).now()).toEqual({ scenery: false, life: true });
});
