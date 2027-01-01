// What the game has said of the sun and the moon (Event.Sun, Event.Moon), for
// the time before the client knows the game's date: the sky behind the text
// goes by these events then (src/weather/signals.ts), and the map's light has to
// go by the same, whether the weather is on or not. `Weather` hears them.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import { gmcpEvent } from '../../src/weather/signals';

export interface HeardSky {
  /** null: nothing is said yet, and it is taken for a day. */
  clock: 'day' | 'night' | null;
  /** When the day or the night began, as far as is known, ms. */
  since: number;
  /** When the sun last rose over a night that still is one, ms; -1: it has not. The day comes an hour of the game later (`light`). */
  rise: number;
  moonUp: boolean;
}
export const UNHEARD: Readonly<HeardSky> = { clock: null, since: -1, rise: -1, moonUp: false };

/** `s` after an event; the same object when it says nothing new. */
export function hear(s: Readonly<HeardSky>, event: string | null, now: number): Readonly<HeardSky> {
  switch (event) {
    case 'sun.rise':
      return s.clock === 'day' ? s : { ...s, clock: 'night', rise: now, since: s.clock ? s.since : now };
    case 'sun.light':
      return s.clock === 'day' ? s : { ...s, clock: 'day', since: now, rise: -1 };
    case 'sun.set':
    case 'sun.dark':
      return s.clock === 'night' && s.rise < 0 ? s : { ...s, clock: 'night', since: now, rise: -1 };
    case 'moon.rise':
      return s.moonUp ? s : { ...s, moonUp: true };
    case 'moon.set':
      return s.moonUp ? { ...s, moonUp: false } : s;
    default:
      return s;
  }
}

let heard: Readonly<HeardSky> = UNHEARD;
const told = new Set<() => void>();
export const heardSky = (): Readonly<HeardSky> => heard;
export function onHeard(fn: () => void): void {
  told.add(fn);
}
export function listenToSky(bus: Bus, now: () => number = Date.now): () => void {
  return bus.on('gmcp', (m) => {
    const c = m.pkg.charCodeAt(0);
    if (c !== 69 && c !== 101) return;
    const next = hear(heard, gmcpEvent(gmcpKey(m), m.data), now());
    if (next === heard) return;
    heard = next;
    for (const fn of told) fn();
  });
}
