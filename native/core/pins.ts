// "My pins": whether the player's own pins are drawn on the map. It is
// `mapper.pins` of the app's settings, which follow the account between the
// player's computers (settings.ts); the web's own is in the web's settings.
//
// 0.3.0 and older had it in `lab.json`, on each computer. Off there is taken
// into the settings once, when the account has answered (as weather-own.ts
// does it): till then it is off here alone. On says nothing: nobody chose it.

import type { SettingsStore } from '../../src/settings/store';
import type { LabStore } from './lab';

type Store = Pick<SettingsStore, 'get' | 'update' | 'flush'>;

export class Pins {
  constructor(private readonly store: Store, private readonly lab: LabStore) {}

  get on(): boolean {
    return this.lab.get().map.pins && this.store.get().mapper.pins;
  }
  set(on: boolean): void {
    this.store.update({ mapper: { pins: on } });
    this.takenIn();
  }
  /** The settings are the player's own as they are now. */
  async settle(): Promise<void> {
    if (this.lab.get().map.pins) return;
    this.store.update({ mapper: { pins: false } });
    // (First the settings: what stops between the two is only done again.)
    await this.store.flush();
    this.takenIn();
  }
  private takenIn(): void {
    if (!this.lab.get().map.pins) this.lab.update({ map: { pins: true } });
  }
}
