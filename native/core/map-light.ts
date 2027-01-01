// What the light on the map in 3D is made of (map3d/light.ts `SkyNow`): the
// game's clock and moon, Char.Vitals' weather and the place, sent to the map's
// thread when it has changed enough to be seen, and only while a map in 3D is
// chosen. The place is the one the weather has settled on (weather.ts `placed`):
// running in and out of doors does not blink. The map always has its weather:
// the switch Weather is the window's. Until the client knows the game's date it goes by what the
// game has said of the sun and the moon (heard-sky.ts), as the sky does.

import type { GameState } from '../../src/gmcp/state';
import { isDay, momentAt } from '../../src/gmcp/clock';
import { almanacState, lineEvent, vitalsState } from '../../src/weather/signals';
import type { SkyNow } from './map3d/light';
import type { PlaceKind } from './place';
import { HeardGround } from './ground-lines';
import { type HeardSky, UNHEARD, heardSky, onHeard } from './heard-sky';

/** The sun turns the sky over this long before it rises, and as long before it is down. */
const TURN_MS = 60_000;
const MIN_MS = 1000;
/** Without a clock: the sun stands here when nothing is known of it, a day and a night are so many hours, and a sunrise with no day after it is given up. */
const SUN_U = 0.4;
const DAY_H = 14;
const NIGHT_H = 9;
const RISE_MS = 90_000;

/** How far the night has gone (in twentieths), by what is left of it, ms: a minute is an hour of MUME's. */
function late(left: number, month: number): number {
  let hours = 0;
  for (let h = 0; h < 24; h++) if (!isDay(month, h)) hours++;
  return Math.round(Math.min(1, Math.max(0, 1 - left / (hours * 60_000))) * 20) / 20;
}

/** One sees nothing so. */
const BLIND: ReadonlySet<string> = new Set(['sleeping', 'stunned', 'incapacitated', 'dying']);
const fiftieths = (x: number): number => Math.round(x * 50) / 50;
/** The light before the sun, `left` ms before the day: whole when the day begins, as in the sky behind the text (sunturn.ts). */
const dawn = (left: number): number => Math.min(1, Math.max(0, 1 - left / TURN_MS));

/** The hour while the client does not know the date: by what the game has said, and a day like any other before it has said a thing. */
function unclocked(h: Readonly<HeardSky>, phase: number, now: number): Pick<SkyNow, 'sun' | 'day' | 'moon' | 'moonU' | 'late'> {
  const moon = { moon: h.moonUp ? phase : 0, moonU: 0.5 };
  if (h.clock !== 'night') return { sun: h.clock ? Math.min(SUN_U, (now - h.since) / (DAY_H * TURN_MS)) : SUN_U, day: 1, ...moon, late: 0 };
  const risen = h.rise < 0 ? -1 : now - h.rise;
  const day = risen >= 0 && risen < RISE_MS ? dawn(TURN_MS - risen) : 0;
  return { sun: day > 0.05 ? 0 : -1, day: fiftieths(day), ...moon, late: Math.round(Math.min(1, (now - h.since) / (NIGHT_H * TURN_MS)) * 20) / 20 };
}

export function skyNow(game: GameState, place: PlaceKind, now: number, heard: Readonly<HeardSky> = UNHEARD): SkyNow {
  const v = vitalsState((k) => game.char.vitals.get(k));
  const a = almanacState(game.clock.state, now);
  const rest = { weather: v.weather, fog: v.fog, place };
  if (!a.sky) return { ...unclocked(heard, a.moonPhase, now), ...rest };
  const up = a.sky.clock === 'day';
  let day = up ? 1 : 0;
  if (up && a.nightAt > 0) day = Math.min(1, Math.max(0, (a.nightAt - now) / TURN_MS));
  else if (!up && a.dayAt > 0) day = dawn(a.dayAt - now);
  return {
    sun: up ? (a.sunU < 0 ? SUN_U : a.sunU) : day > 0.05 ? 0 : -1,
    day: fiftieths(day),
    moon: a.sky.moonUp ? a.moonPhase : 0,
    moonU: a.moonU < 0 ? 0.5 : a.moonU,
    late: !up && a.dayAt > 0 ? late(a.dayAt - now, momentAt(game.clock.state.epoch, Math.floor(now / 1000)).month) : 0,
    ...rest,
  };
}

let settled: PlaceKind = 'unknown';
let lights: MapLight | null = null;
onHeard(() => lights?.look());
/** Where the character has come to. */
export function settlePlace(kind: PlaceKind): void {
  settled = kind;
  lights?.look();
}

export class MapLight {
  private sent: SkyNow | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private held: Partial<SkyNow> = {};
  /** The weather last seen: asleep or stunned the game gives none, which is no roof (src/weather/signals.ts). */
  private seen: Pick<SkyNow, 'weather' | 'fog'> = { weather: null, fog: '' };
  private strikes = 0;
  private readonly ground = new HeardGround();
  constructor(private readonly h: { game: GameState; now: () => number; send: (s: SkyNow) => void }) {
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
  private get sky(): boolean {
    return vitalsState((k) => this.h.game.char.vitals.get(k)).weather !== null;
  }
  /** A line of the game's: it may tell of lightning, or of what lies on the ground (also while no map in 3D is seen: frost is told of once). */
  readonly line = (l: Parameters<typeof lineEvent>[0]): void => {
    if (!l.prompt) this.ground.hear(l.text, this.h.now(), this.sky);
    if (this.timer === undefined || lineEvent(l) !== 'strike') return;
    this.strikes++;
    this.look();
  };
  look(): void {
    if (this.timer === undefined) return;
    const at = this.h.now();
    const now = skyNow(this.h.game, settled, at, heardSky());
    // (A new connection or character begins with no vitals at all.)
    if (!this.h.game.char.vitals.size) this.ground.forget();
    this.ground.settle(at, this.sky);
    const lies = { snowLies: this.ground.much('snow', at), frost: this.ground.much('frost', at), ice: this.ground.much('ice', at) };
    if (now.weather !== null || !BLIND.has(vitalsState((k) => this.h.game.char.vitals.get(k)).position)) this.seen = { weather: now.weather, fog: now.fog };
    const s = { ...now, ...this.seen, ...lies, strikes: this.strikes, ...this.held };
    const w = this.sent;
    // (Small steps: the map takes them as it draws its land, light.ts `creep`.)
    const same = w && s.weather === w.weather && s.fog === w.fog && s.place === w.place && s.strikes === w.strikes && s.snowLies === w.snowLies && s.frost === w.frost && s.ice === w.ice && Math.abs((s.late ?? 0) - (w.late ?? 0)) < 0.04 && (s.sun < 0) === (w.sun < 0)
      && Math.abs(s.sun - w.sun) < 0.004 && Math.abs(s.day - w.day) < 0.04 && (s.day === 1) === (w.day === 1) && (s.day === 0) === (w.day === 0)
      && Math.abs(s.moon - w.moon) < 0.05 && Math.abs(s.moonU - w.moonU) < 0.006;
    if (same) return;
    this.sent = s;
    this.h.send(s);
  }
}
