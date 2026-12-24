// What the light on the map in 3D is made of (map3d/light.ts `SkyNow`): the
// game's clock and moon, Char.Vitals' weather and the place, sent to the map's
// thread when it has changed enough to be seen, and only while a map in 3D is
// chosen. The place is the one the weather has settled on (weather.ts `placed`):
// running in and out of doors does not blink, and with the weather off no
// place dims the map.

import type { GameState } from '../../src/gmcp/state';
import { isDay, momentAt } from '../../src/gmcp/clock';
import { almanacState, vitalsState } from '../../src/weather/signals';
import type { SkyNow } from './map3d/light';
import type { PlaceKind } from './place';

/** The sun turns the sky over this long before it rises, and as long before it is down. */
const TURN_MS = 60_000;
const MIN_MS = 1000;

/** How far the night has gone (in twentieths), by what is left of it, ms: a minute is an hour of MUME's. */
function late(left: number, month: number): number {
  let hours = 0;
  for (let h = 0; h < 24; h++) if (!isDay(month, h)) hours++;
  return Math.round(Math.min(1, Math.max(0, 1 - left / (hours * 60_000))) * 20) / 20;
}

export function skyNow(game: GameState, place: PlaceKind, now: number, live = true): SkyNow {
  const v = vitalsState((k) => game.char.vitals.get(k));
  const a = almanacState(game.clock.state, now);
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
    place,
    late: a.sky && !up && a.dayAt > 0 ? late(a.dayAt - now, momentAt(game.clock.state.epoch, Math.floor(now / 1000)).month) : 0,
    live,
  };
}

let settled: PlaceKind = 'unknown';
let lights: MapLight | null = null;
/** Where the character has come to; null: the weather is off. */
export function settlePlace(kind: PlaceKind | null): void {
  settled = kind ?? 'unknown';
  lights?.look();
}

export class MapLight {
  private sent: SkyNow | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private held: Partial<SkyNow> = {};
  constructor(private readonly h: { game: GameState; now: () => number; weather(): boolean; send: (s: SkyNow) => void }) {
    h.game.subscribe((part) => part === 'char' || part === 'clock' ? this.look() : undefined);
  }
  /** A map in 3D is chosen, or no longer. */
  on(yes: boolean): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.sent = null;
    if (!yes) return void (lights === this && (lights = null));
    lights = this;
    this.timer = setInterval(() => this.look(), 5 * MIN_MS);
    this.look();
  }
  /** For checks and pictures (`#map light …`): some of it held fast. */
  hold(some: Partial<SkyNow>): void {
    this.held = some;
    this.look();
  }
  look(): void {
    if (this.timer === undefined) return;
    const s = { ...skyNow(this.h.game, settled, this.h.now(), this.h.weather()), ...this.held };
    const w = this.sent;
    // The sun creeps: a step of it is seen first after half a minute or so.
    const same = w && s.weather === w.weather && s.fog === w.fog && s.place === w.place && s.live === w.live && Math.abs((s.late ?? 0) - (w.late ?? 0)) < 0.04 && (s.sun < 0) === (w.sun < 0)
      && Math.abs(s.sun - w.sun) < 0.02 && Math.abs(s.day - w.day) < 0.08 && (s.day === 1) === (w.day === 1) && (s.day === 0) === (w.day === 0)
      && Math.abs(s.moon - w.moon) < 0.05 && Math.abs(s.moonU - w.moonU) < 0.04;
    if (same) return;
    this.sent = s;
    this.h.send(s);
  }
}
