import { expect, it } from 'vitest';
import { SettingsStore } from '../../src/settings/store';
import { LabStore } from '../core/lab';
import { Pins } from '../core/pins';

const start = (file: string | null) => {
  const store = new SettingsStore({ factory: null, storage: null, win: null });
  const lab = new LabStore(file, () => {});
  return { store, lab, pins: new Pins(store, lab) };
};
it('off in the file of 0.3.0 is off at once, and is in the settings when the account has answered', async () => {
  const { store, lab, pins } = start('{"map":{"pins":false}}');
  expect([pins.on, store.get().mapper.pins]).toEqual([false, true]);
  await pins.settle();
  expect([pins.on, store.get().mapper.pins, lab.get().map.pins]).toEqual([false, false, true]);
  // On another computer they are turned on again: that comes here, and stands at the next start too.
  store.update({ mapper: { pins: true } });
  await pins.settle();
  expect(pins.on).toBe(true);
});
it('turned here it is the settings\' at once, also before the account has answered', () => {
  const { store, pins } = start('{"map":{"pins":false}}');
  pins.set(true);
  expect([pins.on, store.get().mapper.pins]).toEqual([true, true]);
  pins.set(false);
  expect([pins.on, store.get().mapper.pins]).toEqual([false, false]);
});
it('a file that says nothing of it, or on, changes nothing in the account', async () => {
  for (const file of [null, '{}', '{"map":{"pins":true}}']) {
    const { store, pins } = start(file);
    store.update({ mapper: { pins: false } });
    await pins.settle();
    expect(pins.on).toBe(false);
  }
});
