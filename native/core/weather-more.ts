// Scenery and Life, two switches beside the weather: `weather.scenery` and
// `weather.life` in the settings, which go with the account. Without them
// Scenery is off and Life on.
//
// Apps up to 0.4.1 and web clients up to 0.41.1 do not know them, and leave
// them out when they write the settings. So each folder also remembers what
// they were (`weather-more.json`, for each account and for no account): what the
// settings do not say is as it was here, and is written into them again when
// the account has answered (`settle`). What the settings do say goes first.
// What it cannot know: a switch turned off on another computer, and then dropped
// by an older client before this one has started, comes on again here.
// (As with the mark `woken`: weather-rest.ts.)

import type { SettingsStore } from '../../src/settings/store';
import type { WeatherSettings } from '../../src/settings/types';
import { keeper } from './disk';
import { spaceName, there } from './taken';

export interface More {
  /** Town, mountains, woods, water. */
  scenery: boolean;
  /** Birds, bats, an owl, a spider's web. */
  life: boolean;
}
type Said = Readonly<Pick<WeatherSettings, keyof More>>;
const KEYS = ['scenery', 'life'] as const;
export const isMore = (k: string): k is keyof More => (KEYS as readonly string[]).includes(k);
/** As they are for who has said nothing. */
const UNSAID: Readonly<More> = { scenery: false, life: true };
const FILE = 'weather-more.json';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export class WeatherMore {
  private all: Record<string, unknown> = {};

  constructor(text: string | null, private readonly save: (text: string) => void, private readonly space: string) {
    try {
      const v: unknown = JSON.parse(text ?? '{}');
      if (isObj(v)) this.all = v;
    } catch {
      // (Two switches: they are as for who has said nothing, or as the settings say.)
    }
  }
  private was(k: keyof More): boolean | undefined {
    const v = Object.hasOwn(this.all, this.space) ? this.all[this.space] : null;
    return isObj(v) && typeof v[k] === 'boolean' ? v[k] : undefined;
  }
  get(w: Said): More {
    return { scenery: w.scenery ?? this.was('scenery') ?? UNSAID.scenery, life: w.life ?? this.was('life') ?? UNSAID.life };
  }
  /** The settings have come or changed: what they say is remembered. */
  hear(w: Said): void {
    if (KEYS.every((k) => w[k] === undefined || w[k] === this.was(k))) return;
    this.all = { ...this.all, [this.space]: this.get(w) };
    this.save(`${JSON.stringify(this.all, null, 2)}\n`);
  }
  /** The settings are the player's own as they are now: what was said here, and an older client has dropped, goes into them again. */
  settle(store: SettingsStore): void {
    const w = store.get().weather;
    this.hear(w);
    const lost = KEYS.filter((k) => w[k] === undefined && this.get(w)[k] !== UNSAID[k]);
    if (lost.length) store.update({ weather: Object.fromEntries(lost.map((k) => [k, !UNSAID[k]])) });
  }
}

export const weatherMore = new WeatherMore(there ? host.read(FILE) : null, (text) => there && keeper.write(FILE, text), spaceName());
