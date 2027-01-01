// Character effects and Balloons are `weather.body` and `weather.balloons` of
// the settings, each by itself, as on the web (ADR 0217). 0.2.0 kept them in
// `weather.json`, a pair for each account played with here and one for no
// account. That pair is taken into the settings here, once; the file stays as
// it is, and `taken.json` says for whom it was done (taken.ts).
//
// - Not before the account has answered: a change of ours made on settings
//   from last week would put all of them over the account's newer ones. Until
//   then the pair is what is shown (`get`), as 0.2.0 showed it.
// - Another computer's app has taken its own pair in first: the settings that
//   come from the account have the mark `weather.apart`, which those of this
//   folder had not. Then theirs stand and this pair goes.
// - The folder's settings had the mark already, or there were none: that says
//   nothing, for 0.2.0 copied the web's settings with their mark and never
//   read the two. What the player has seen here stands: the pair is taken in.

import type { SettingsStore } from '../../src/settings/store';
import type { WeatherSettings } from '../../src/settings/types';
import { type Taken, spaceName, taken, there } from './taken';

export interface Own {
  body: boolean;
  balloons: boolean;
}
const FILE = 'weather.json';
const isOwn = (v: unknown): v is Own => typeof (v as Own | null)?.body === 'boolean' && typeof (v as Own).balloons === 'boolean';
const weatherOf = (record: unknown): { apart?: unknown } | null | undefined => (record as { weather?: { apart?: unknown } | null } | null | undefined)?.weather;

export class WeatherOwn {
  /** The old pair, until it is taken in. */
  private pair: Own | null = null;
  /** The settings this folder started with were without the mark. */
  private bare = false;
  private readonly told = new Set<() => void>();

  constructor(text: string | null, private readonly taken: Taken, private readonly space: string) {
    if (taken.by(FILE).includes(space)) return;
    try {
      const all: unknown = JSON.parse(text ?? 'null');
      const v = typeof all === 'object' && all !== null && Object.hasOwn(all, space) ? (all as Record<string, unknown>)[space] : null;
      if (isOwn(v)) this.pair = { body: v.body, balloons: v.balloons };
    } catch {
      // (Two switches: a file that does not read has nothing to give.)
    }
  }
  /** The pair waits to be taken in. */
  get waits(): boolean {
    return this.pair !== null;
  }
  get(w: Readonly<Pick<WeatherSettings, 'body' | 'balloons'>>): Own {
    return this.pair ?? { body: w.body, balloons: w.balloons };
  }
  /** The settings as they are stored in this folder, before the store has read them (undefined: there are none). */
  begins(record: unknown): void {
    this.bare = !!record && weatherOf(record)?.apart !== true;
  }
  /** The account's settings came over this folder's. */
  pulled(record: unknown): void {
    if (!this.pair || !this.bare || weatherOf(record)?.apart !== true) return;
    this.pair = null;
    this.taken.note(FILE, this.space);
    this.tell();
  }
  /** The settings are the player's own as they are now: the pair goes in. */
  async settle(store: SettingsStore): Promise<void> {
    const { pair } = this;
    if (!pair) return;
    this.pair = null;
    store.update({ weather: { ...pair } });
    this.tell();
    // (First the settings, then that it is done: what stops between the two is only done again.)
    await store.flush();
    this.taken.note(FILE, this.space);
  }
  set(store: SettingsStore, key: keyof Own, on: boolean): void {
    void this.settle(store);
    store.update({ weather: { [key]: on } });
  }
  private tell(): void {
    for (const f of [...this.told]) f();
  }
  subscribe(fn: () => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }
}

export const weatherOwn = new WeatherOwn(there ? host.read(FILE) : null, taken, spaceName());
