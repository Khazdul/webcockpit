// Where the character stands, for all that changes with it (the weather, the
// map's light …): from GMCP's Room.Info (`environment`, `area`), which comes
// whether the map is shown or not.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';

/** `unknown`: no room yet, or one that says nothing of itself. */
export type PlaceKind = 'unknown' | 'open' | 'road' | 'forest' | 'heights' | 'water' | 'city' | 'building' | 'cave';

export interface Place {
  kind: PlaceKind;
  /** MUME's own word: `city`, `cavern` … */
  environment: string;
  area: string;
  name: string;
  /** MUME's room id; 0: hidden from us. */
  id: number;
}
export const NOWHERE: Readonly<Place> = { kind: 'unknown', environment: '', area: '', name: '', id: 0 };

const KINDS: Readonly<Record<string, PlaceKind>> = {
  indoors: 'building', city: 'city', field: 'open', brush: 'open', road: 'road', forest: 'forest', hills: 'heights', mountains: 'heights',
  shallow: 'water', shallows: 'water', water: 'water', rapids: 'water', underwater: 'water', tunnel: 'cave', cavern: 'cave',
};
export const kindOf = (environment: string): PlaceKind => KINDS[environment.toLowerCase()] ?? 'unknown';

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

export class PlaceWatch {
  private at: Readonly<Place> = NOWHERE;
  private readonly told = new Set<(now: Readonly<Place>, was: Readonly<Place>) => void>();

  constructor(bus: Bus) {
    bus.on('gmcp', (m) => {
      if (gmcpKey(m) !== 'room.info') return;
      const d = (m.data ?? {}) as Record<string, unknown>;
      const environment = str(d.environment);
      this.go({ kind: kindOf(environment), environment, area: str(d.area), name: str(d.name), id: typeof d.id === 'number' ? d.id : 0 });
    });
    // (When the connection is gone too: the last inn is no more round one.)
    bus.on('conn.state', ({ state }) => (state === 'connecting' || state === 'disconnected') && this.at !== NOWHERE && this.go(NOWHERE));
  }
  get(): Readonly<Place> {
    return this.at;
  }
  subscribe(fn: (now: Readonly<Place>, was: Readonly<Place>) => void): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }
  private go(to: Readonly<Place>): void {
    const was = this.at;
    this.at = to;
    for (const f of [...this.told]) f(to, was);
  }
}
