// 0.4.1 turned the weather and Character effects off, once, for everybody,
// while they were made anew. They are back (the owner, 2026-12-28): once more
// for everybody, the weather, Character effects and Life are turned on, and
// who turns one of them off after that keeps it so. Whether one was off by
// choice or by 0.4.1 nothing tells. Scenery and Balloons were never turned
// on by us: they are off, or on because the player turned them on, and stay.
//
// That it is done is `weather.woken` in the settings, which go with the
// account: a second computer that gets this version later does not turn on
// what was turned off at the first. An app of 0.4.1 or older loses that
// mark when it writes the settings, so each folder also remembers it for
// itself (`taken.json`), and puts the mark back when the account has
// answered. Only a computer that is updated before any other has been there to
// do so turns them on once too often. The old mark `rested` is set too: a 0.4.1 that finds
// none turns the weather off for the whole account. It does show its own
// weather with these switches, the one from before.
//
// As with the pair of 0.2.0 (weather-own.ts) nothing is written before the
// account has answered. Until then all three are shown as on.

import type { SettingsStore } from '../../src/settings/store';
import type { WeatherSettings } from '../../src/settings/types';
import { type Taken, spaceName, taken } from './taken';
import { type More, type WeatherMore, isMore, weatherMore } from './weather-more';
import { type Own, type WeatherOwn, weatherOwn } from './weather-own';

/** The switches of Settings, Weather, as they are now. */
export interface Switches extends Own, More {
  /** The weather: the sky and all that comes from it. */
  enabled: boolean;
}
export const BACK = 'The weather is back, with its character effects and now with birds and other life. To turn any of it off: Settings, Weather.';

export class WeatherRest {
  constructor(private readonly own: WeatherOwn, private readonly taken: Taken, private readonly space: string, private readonly more: WeatherMore) {}

  /** Not turned on yet, neither here nor on another computer. */
  private due(w: Readonly<Pick<WeatherSettings, 'woken'>>): boolean {
    return w.woken !== true && !this.taken.by('weather woken').includes(this.space);
  }
  get(w: Readonly<WeatherSettings>): Switches {
    const now = { enabled: w.enabled, ...this.own.get(w), ...this.more.get(w) };
    return this.due(w) ? { ...now, enabled: true, body: true, life: true } : now;
  }
  /** The settings are the player's own as they are now. Gives whether the weather or its character effects were off and are on from here on. */
  async settle(store: SettingsStore): Promise<boolean> {
    const pair = this.own.settle(store);
    const w = store.get().weather;
    const due = this.due(w);
    const was = due && !(w.enabled && w.body);
    if (due) store.update({ weather: { enabled: true, body: true, life: true, rested: true, woken: true } });
    // (An older app has dropped the mark: the next computer that gets this version is to find it.)
    else if (w.woken !== true) store.update({ weather: { rested: true, woken: true } });
    this.more.settle(store);
    await pair;
    // (First the settings, then that it is done: what stops between the two is only done again.)
    await store.flush();
    this.taken.note('weather woken', this.space);
    return was;
  }
  set(store: SettingsStore, key: keyof Switches, on: boolean): void {
    void this.settle(store);
    store.update({ weather: { [key]: on } });
    if (isMore(key)) this.more.hear(store.get().weather);
  }
}

export const weatherRest = new WeatherRest(weatherOwn, taken, spaceName(), weatherMore);
