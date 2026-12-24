// What the light on the map in 3D is made of (map3d/light.ts `SkyNow`): the
// game's clock and moon, Char.Vitals' weather and the place, sent to the map's
// thread when it has changed enough to be seen, and only while a map in 3D is
// chosen. Whether the weather is on behind the text does not matter here.

import type { GameState } from '../../src/gmcp/state';
import { almanacState, vitalsState } from '../../src/weather/signals';
import type { SkyNow } from './map3d/light';
import type { PlaceWatch } from './place';

/** The sun turns the sky over this long before it rises, and as long before it is down. */
const TURN_MS = 60_000;
const MIN_MS = 1000;

export function skyNow(game: GameState, place: PlaceWatch, now: number): SkyNow {
  const v = vitalsState((k) => game.char.vitals.get(k));
  const a = almanacState(game.clock.state, now);
  const p = place.get();
  const up = a.sky ? a.sky.clock === 'day' : true;
  // (Without a clock it is a day like any other.)
  let day = up ? 1 : 0;
  if (up && a.nightAt > 0) day = Math.min(1, Math.max(0, (a.nightAt - now) / TURN_MS));
  else if (!up && a.dayAt > 0) day = Math.min(1, Math.max(0, 1 - (a.dayAt - now) / TURN_MS)) * 0.6;
  return {
    sun: up ? (a.sunU < 0 ? 0.4 : a.sunU) : day > 0.05 ? 0 : -1,
    day: Math.round(day * 50) / 50,
    moon: a.sky?.moonUp ? a.moonPhase : 0,
    moonU: a.moonU < 0 ? 0.5 : a.moonU,
    weather: v.weather,
    fog: v.fog,
    place: p.kind,
  };
}

export class MapLight {
  private sent: SkyNow | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private held: Partial<SkyNow> = {};
  constructor(private readonly h: { game: GameState; place: PlaceWatch; now: () => number; send: (s: SkyNow) => void }) {
    h.game.subscribe((part) => part === 'char' || part === 'clock' ? this.look() : undefined);
    h.place.subscribe(() => this.look());
  }
  /** A map in 3D is chosen, or no longer. */
  on(yes: boolean): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.sent = null;
    if (!yes) return;
    this.timer = setInterval(() => this.look(), 5 * MIN_MS);
    this.look();
  }
  /** For checks and pictures (`#map light …`): some of it held fast. */
  hold(some: Partial<SkyNow>): void {
    this.held = some;
    this.look();
  }
  private look(): void {
    if (this.timer === undefined) return;
    const s = { ...skyNow(this.h.game, this.h.place, this.h.now()), ...this.held };
    const w = this.sent;
    // The sun creeps: a step of it is seen first after half a minute or so.
    const same = w && s.weather === w.weather && s.fog === w.fog && s.place === w.place && (s.sun < 0) === (w.sun < 0)
      && Math.abs(s.sun - w.sun) < 0.02 && Math.abs(s.day - w.day) < 0.08 && (s.day === 1) === (w.day === 1) && (s.day === 0) === (w.day === 0)
      && Math.abs(s.moon - w.moon) < 0.05 && Math.abs(s.moonU - w.moonU) < 0.04;
    if (same) return;
    this.sent = s;
    this.h.send(s);
  }
}
