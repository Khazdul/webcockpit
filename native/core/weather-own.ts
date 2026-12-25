// Character effects and Balloons: switches of the app's own, each by itself.
// In the web client both hang on the weather's; so the synced settings
// (`weather.body`, `weather.balloons`) go on meaning that, and are neither
// changed nor written from here. The app keeps its two in `weather.json` in
// its data folder, one pair for each account played with here (and one for
// no account), and never sends them.
//
// Until they are the app's own they are what the synced ones came to: with the
// weather off, all off. They become its own once: when the settings are known
// to be the player's (main.ts: at the start, after the account has answered),
// or at the first touch of a switch, whichever comes first.

import { currentSpace } from '../../src/core/space';
import type { WeatherSettings } from '../../src/settings/types';

export interface Own {
  body: boolean;
  balloons: boolean;
}
type Synced = Readonly<Pick<WeatherSettings, 'enabled' | 'body' | 'balloons'>>;
const isOwn = (v: unknown): v is Own => typeof (v as Own | null)?.body === 'boolean' && typeof (v as Own).balloons === 'boolean';

export class WeatherOwn {
  private all: Record<string, unknown> = {};
  private readonly told = new Set<() => void>();

  constructor(text: string | null, private readonly save: (text: string) => void, private readonly space: string) {
    try {
      const v: unknown = JSON.parse(text ?? '{}');
      if (typeof v === 'object' && v !== null && !Array.isArray(v)) this.all = v as Record<string, unknown>;
    } catch {
      // (Two switches: a file that does not read is started again.)
    }
  }
  private get own(): Own | null {
    const v = Object.hasOwn(this.all, this.space) ? this.all[this.space] : null;
    return isOwn(v) ? v : null;
  }
  get(w: Synced): Own {
    return this.own ?? { body: w.enabled && w.body, balloons: w.enabled && w.balloons };
  }
  /** From now on they are the app's own, as they are. */
  fix(w: Synced): void {
    if (!this.own) this.put(this.get(w));
  }
  set(w: Synced, key: keyof Own, on: boolean): void {
    this.put({ ...this.get(w), [key]: on });
  }
  private put({ body, balloons }: Own): void {
    this.all = { ...this.all, [this.space]: { body, balloons } };
    this.save(`${JSON.stringify(this.all, null, 2)}\n`);
    for (const f of [...this.told]) f();
  }
  subscribe(fn: () => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }
}

// (A unit test has no window's side to read from.)
const there = typeof host !== 'undefined' && typeof host.read === 'function';
const space = currentSpace();
export const weatherOwn = new WeatherOwn(there ? host.read('weather.json') : null, (text) => there && host.write('weather.json', text), space.kind === 'account' ? `account ${space.nameKey}` : 'device');
