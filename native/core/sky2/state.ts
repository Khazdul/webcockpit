// What every pass of the sky draws from: the web's director (what is so in the
// game, with its dwell and its paces: src/weather/director.ts) and its clock
// curves (sunturn.ts), and out of them where the sun and the moon stand, what
// light falls, how the clouds lie, how the wind blows. All of it eased: a pass
// may use a value as it is. Pure, but for the clock it is given.

import { Director, eventState } from '../../../src/weather/director';
import type { Categories, Geometry, PaneGeom, WeatherEvent, WeatherState } from '../../../src/weather/protocol';
import { TURN_S, type TurnKind, glimpseBlocked, turnDusk, turnGlint, turnGlow, turnIntensity, turnOn, turnPalette, turnProgress, turnRays, turnStars } from '../../../src/weather/sunturn';
import { LEFT_DARK, bandEnd, bandK, setLeftBand } from '../../../src/weather/worker/band';
import { sunPoint, sunPsi } from '../../../src/weather/worker/beams';
import { clamp, ease, lerp, sst } from '../../../src/weather/worker/env';
import { SKY_GREY, coverStep, moonAt, moonBandK, moonClockU, moonGlide, moonPath, wetOf } from '../../../src/weather/worker/sky';
import type { PlaceKind } from '../place';
import { type Look, TRAITS, type Trait, isInside, lookFor } from '../place-look';
import { NO_WORLD, type World } from './life/world';
import { Reach } from './reach';

export type Rgb = [number, number, number];
export const mix3 = (a: Readonly<Rgb>, b: Readonly<Rgb>, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const times = (a: Readonly<Rgb>, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];

export const PLACES: readonly PlaceKind[] = ['unknown', 'open', 'road', 'forest', 'heights', 'water', 'city', 'building', 'cave'];
/** A place comes and goes over about so long, s. */
const PLACE_TAU = 1.4;
/** In under a roof the weather is gone in so long, s, and comes back in as long. */
const ROOF_S = 1.8;

/** The sun's own light through a sunrise and a sunset, by how far each is (0 to 1). */
type Keys = readonly (readonly [number, Rgb])[];
const RISE: Keys = [[0, [0.42, 0.26, 0.62]], [0.2, [0.95, 0.44, 0.5]], [0.42, [1, 0.62, 0.3]], [0.7, [1, 0.84, 0.58]], [1, [1, 0.95, 0.85]]];
const SET: Keys = [[0, [1, 0.88, 0.62]], [0.22, [1, 0.74, 0.36]], [0.5, [1, 0.56, 0.20]], [0.8, [0.96, 0.38, 0.16]], [0.93, [0.72, 0.30, 0.30]], [1, [0.3, 0.26, 0.5]]];
const along = (K: Keys, p: number): Rgb => {
  for (let i = 1; i < K.length; i++) if (p <= K[i]![0]) return mix3(K[i - 1]![1], K[i]![1], (p - K[i - 1]![0]) / (K[i]![0] - K[i - 1]![0]));
  return [...K[K.length - 1]![1]];
};
const SUN: Rgb = [1, 0.95, 0.85];
const MOON: Rgb = [0.62, 0.74, 1];

/** Without a clock the moon waits here on its way (as the web's sky). */
const MOON_HOLD = 0.45;
const MOON_UP_S = 720;
const MOON_SLACK = 0.06;

export interface Turn {
  kind: TurnKind;
  /** Seconds to its second (-60 … 0), and 0 … 1 of the way. */
  s: number;
  p: number;
  /** sunturn.ts's curves, times the outdoors: the sun's haze, its rays, what gleams, the red over the west, the sky's tint, the clouds' colours. */
  glow: number;
  rays: number;
  glint: number;
  dusk: number;
  tint: number;
  palette: number;
}

/** Something bright for a moment that is not the sky's own light (a shooting star, a bolt): the iron near it gleams. */
export interface Spark {
  x: number;
  y: number;
  /** How far its light reaches, px, and its strength. */
  r: number;
  k: number;
  color: Readonly<Rgb>;
}

export class SkyState {
  /** Where the game's text is: `reach.at(y)`, `reach.k(x, y)` (glsl.ts `text`). */
  readonly reach = new Reach();
  readonly director: Director;
  geom: Geometry;
  /** Glass and iron in the scene, and all lit rims (env.ts `panes`, `rims`): changed whole, never in place. */
  panes: PaneGeom[] = [];
  rims: PaneGeom[] = [];
  /** Counts the changes of `geom`. */
  laid = 0;
  /** Seconds since the sky began, and of this step. */
  T = 0;
  dt = 0;
  /** ms, the clock's. */
  now = 0;
  /** 0 to 1, eased evenly: 0 is indoors. All of the sky is times this. */
  out = 0;
  /** Of the time of day, together 1. */
  day = 0;
  moonlit = 0;
  dark = 0;
  turn: Turn | null = null;
  /** The stars' share in a sunrise or after a sunset. */
  stars = 1;
  /** The day's sun, or the turn's; mostly outside the window. */
  readonly sun = { x: 0, y: 0, psi: 0, color: [...SUN] as Rgb };
  /** `show`: how much of it is seen, clouds not counted; `veil`: how much a sky covered all over hides of it (rain, snow); `u` 0 rises … 1 sets. */
  readonly moon = { x: 0, y: 0, r: 40, u: -1, phase: 0.5, show: 0, day: 0, veil: 0 };
  /** What falls on clouds, rain, iron and glass: the sun or the moon, 0 to 1. */
  readonly light = { x: 0, y: 0, k: 0, color: [...SUN] as Rgb };
  ambient: Rgb = [0, 0, 0];
  /** How far the world has drained away for a character that bleeds out (0; 0.55 incapacitated; 1 dying), and the heart's beat now (body.ts). */
  drain = 0;
  beat = 0;
  /** The blue day sky's share (category `daySky`; off: the page is the day's sky, as today). */
  blue = -1;
  /** The colour of what is in the air (drops, flakes, mist, dust): bright by day, silver by the moon, amber where there is a torch. */
  air: Rgb = [0.7, 0.77, 0.85];
  /** How much of the sky is covered (0 to 1), and how grey it is. */
  cover = -1;
  grey = 0;
  /** The cover it goes to; whether it goes up. */
  coverTo = 0;
  /** Lightning now (passes/storm.ts writes it): where, how bright. */
  readonly flash = { x: 0, y: 0, k: 0 };
  /** When the game last told of lightning, the clock's ms: the storm's other flashes follow from it (lightning.ts). */
  told = -Infinity;
  /** What shines in this step: pushed by a pass's `step`, gone at the next. */
  readonly sparks: Spark[] = [];
  /** px a second (to the left: under 0), the gust now (0 to 1), and how far it has blown. */
  readonly wind = { v: -14, gust: 0, far: 0 };
  /** A darkness spell: how far it has the sky (0 to 1); and the light as it goes, 0 to 1. */
  spell = 0;
  lift = 0;
  /** Each kind's share of where the character stands, eased. */
  readonly place = Object.fromEntries(PLACES.map((p) => [p, 0])) as Record<PlaceKind, number>;
  placeTo: PlaceKind = 'unknown';
  /** What the place is like (place-look.ts): each trait eased, and what they go to. */
  readonly look = Object.fromEntries(TRAITS.map((t) => [t, 0])) as Record<Trait, number>;
  lookTo: Readonly<Look> = lookFor('unknown');
  /** How far under a roof the character has come (a house, a cave), 0 to 1 in ROOF_S: at 1 there is nothing of the weather, only the app's own ground. */
  roof = 0;
  /** The weather behind the text is off and only what befalls the character is on: as if always under a roof. */
  bare = false;
  /** What is written in the panes, and the map: [left, top, right, bottom, …], logical px (cockpit.ts `words`); null: not told. */
  words: readonly number[] | null = null;
  /** The area, the room's name and the calendar (life/world.ts). */
  world: Readonly<World> = NO_WORLD;
  /** 0 to 1: how much may be spent (engine.ts); 1 on mains. */
  quality = 1;

  private greyTo = 0;
  /** How far the day has gone, eased: 0 sunrise … 1 sunset. */
  get hour(): number {
    return this.turn ? (this.turn.kind === 'rise' ? 0 : 1) : clamp(this.sunU < 0 ? 0.4 : this.sunU, 0, 1);
  }
  private sunU = -1;
  private wall = 0;
  private moonIn = 0;
  private moonFree = NaN;
  private moonSeen: number;
  private relocate = false;
  private snapMoon = true;
  private spellAt: { t: number; k: number } | null = null;
  private liftAt: { t: number; k: number; dur: number } | null = null;
  private gustAt = -100;
  private gustNext = 20;
  private gustK = 0;
  private readonly two = new Float32Array(2);

  constructor(state: WeatherState, cats: Categories, geom: Geometry, readonly date: () => number = Date.now) {
    this.director = new Director(state, cats);
    this.director.wall = date;
    this.moonSeen = state.moonU;
    this.geom = geom;
    this.lay(geom);
  }

  get mix(): Director['mix'] {
    return this.director.mix;
  }
  get cats(): Categories {
    return this.director.cats;
  }
  get settled(): WeatherState {
    return this.director.settled;
  }

  lay(g: Geometry): void {
    setLeftBand(!g.noBand);
    this.geom = g;
    this.laid++;
    this.rims = g.panes.filter((p) => p.border > 0);
    this.panes = this.rims.filter((p) => !p.clear);
    this.moon.r = Math.round(clamp(g.H * 0.05, 30, 56));
  }

  set(s: Partial<WeatherState>, instant: boolean, settle: boolean): { from: string; to: string } | null {
    if (!instant) return this.director.set(s, settle);
    this.snapMoon = true;
    this.cover = this.sunU = -1;
    return this.director.jump(s);
  }

  event(name: WeatherEvent, data?: unknown): void {
    const d = this.director;
    const s = eventState(name, data);
    if (s) d.set(s);
    if (name === 'strike' && (data as { storm?: unknown } | undefined)?.storm === true) this.told = this.date();
    else if (name === 'storm.off') this.told = -Infinity;
    if (name === 'sun.rise' || name === 'sun.set') d.turnEvent(name === 'sun.rise' ? 'rise' : 'set', (data as { from?: unknown } | undefined)?.from);
    if (name === 'gust') [this.gustAt, this.gustK] = [this.T, 1];
    if (name === 'moon.rise' && !(this.moon.u >= 0)) this.moonFree = 0;
    if (!d.cats.darkness) return;
    if (name === 'darkness.start' || name === 'darkness.grow') {
      this.spellAt = { t: this.T, k: name === 'darkness.start' ? 1 : 0.85 };
      this.liftAt = null;
    } else if (name === 'darkness.shrink' || name === 'darkness.end' || name === 'darkness.end-soon') {
      const k = name === 'darkness.end' ? 1 : name === 'darkness.shrink' ? 0.75 : 0.4;
      if (this.spellAt) this.spellAt.t = Math.min(this.spellAt.t, this.T - 4.2);
      this.liftAt = { t: this.T, k, dur: 2.2 + k * 1.4 };
    }
  }

  /** Another place; `at once`: nothing of the way there. */
  go(look: Readonly<Look>, atOnce = false): void {
    [this.placeTo, this.lookTo] = [look.kind, look];
    if (!atOnce) return;
    this.roof = this.bare || isInside(look.kind) ? 1 : 0;
    for (const t of TRAITS) this.look[t] = look[t];
    for (const p of PLACES) this.place[p] = p === look.kind ? 1 : 0;
  }

  /** One step of `dt` s at `now` ms. */
  step(now: number, dt: number): void {
    const { director: d, geom: { W, H } } = this;
    d.tick(now, dt);
    this.sparks.length = 0;
    this.now = now;
    this.dt = dt;
    this.T += dt;
    const { mix: m, settled, cats } = d;
    this.roof = clamp(this.roof + (this.bare || isInside(this.placeTo) ? dt : -dt) / ROOF_S, 0, 1);
    this.out = sst(0, 1, m.outdoors) * (cats.sky ? 1 : 0) * (1 - sst(0, 1, this.roof));
    const all = m.sun + m.moon + m.dark || 1;
    [this.day, this.moonlit, this.dark] = [m.sun / all, m.moon / all, m.dark / all];
    this.blue = this.blue < 0 ? (cats.daySky ? 1 : 0) : ease(this.blue, cats.daySky ? 1 : 0, dt, 0.8);
    this.clouds(dt);
    this.sunAndTurn(dt, W, H);
    this.moonStep(dt, W, H);
    this.lights();
    this.windStep(dt);
    this.reach.step(dt, H);
    this.spells();
    this.out *= 1 - 0.7 * this.place.water * this.look.under;
    const k = 1 - Math.exp(-dt / PLACE_TAU);
    for (const t of TRAITS) this.look[t] += (this.lookTo[t] - this.look[t]) * k;
    for (const p of PLACES) this.place[p] += ((p === this.placeTo ? 1 : 0) - this.place[p]) * k;
  }

  private clouds(dt: number): void {
    const { director: d, settled } = this;
    const inside = settled.weather === null;
    const to = inside ? this.coverTo : clamp(d.mix.clouds, 0, 1);
    const grey = SKY_GREY[settled.weather ?? ''] ?? 0;
    if (this.cover < 0) [this.cover, this.greyTo] = [to, inside ? 0 : grey];
    else if (!inside) {
      this.cover = coverStep(this.cover, to, dt, d.speed);
      this.greyTo = ease(this.greyTo, grey, dt * d.speed, 2);
    }
    this.coverTo = to;
    if (!inside) this.grey = wetOf(this.greyTo, this.cover);
  }

  private sunAndTurn(dt: number, W: number, H: number): void {
    const { director: d, sun, settled } = this;
    const [rise, set] = [d.riseS ?? NaN, d.setS ?? NaN];
    this.stars = turnStars(rise, set);
    const kind: TurnKind | null = !d.cats.sky ? null : turnOn(rise) ? 'rise' : turnOn(set) ? 'set' : null;
    if (kind) {
      const s = kind === 'rise' ? rise : set;
      const p = turnProgress(s);
      const o = this.out;
      this.turn = { kind, s, p, glow: turnGlow(kind, s) * o, rays: turnRays(kind, s) * o, glint: turnGlint(kind, s) * o * (1 - 0.9 * this.drain), dusk: turnDusk(kind, s) * o, tint: turnIntensity(s, kind), palette: turnPalette(s, kind) };
      sun.psi = sunPsi(kind, p);
      sun.color = along(kind === 'rise' ? RISE : SET, p);
    } else {
      this.turn = null;
      const u = settled.sunU < 0 ? 0.3 : settled.sunU;
      this.sunU = this.sunU < 0 || Math.abs(u - this.sunU) > 0.2 ? u : ease(this.sunU, u, dt, 8);
      sun.psi = sunPsi('day', this.sunU);
      sun.color = [...SUN];
    }
    sunPoint(sun.psi, W, H, this.two);
    [sun.x, sun.y] = [this.two[0]!, this.two[1]!];
  }
  /** Nothing of the day's own light may begin so near a sunrise or a sunset. */
  get turnNear(): boolean {
    const { riseS, setS, settled } = this.director;
    return glimpseBlocked(this.date(), riseS ?? NaN, setS ?? NaN, settled.dayAt, settled.nightAt);
  }
  /** A turn begins within `s` seconds. */
  turnWithin(s: number): boolean {
    const now = this.date();
    const soon = (at: number): boolean => at >= 0 && now >= at - (TURN_S + s) * 1000 && now < at;
    return soon(this.settled.dayAt) || soon(this.settled.nightAt);
  }

  /** The moon where the game's clock has it, taken up gently when the clock is corrected (src/weather/worker/sky.ts `stepMoon`, ADR 0093). */
  private moonStep(dt: number, W: number, H: number): void {
    const { settled: st, moon } = this;
    const wall = this.date();
    const gap = this.wall ? Math.max(0, (wall - this.wall) / 1000) : 0;
    this.wall = wall;
    const cu = st.moonRiseAt >= 0 && st.moonSetAt > st.moonRiseAt ? moonClockU(wall, st.moonRiseAt, st.moonSetAt) : NaN;
    const inside = cu >= 0 && cu <= 1;
    const near = !inside && cu >= -MOON_SLACK && cu <= 1 + MOON_SLACK;
    const clock = cu === cu && (inside || !st.moonUp || near);
    let want: boolean, to: number, pace: number;
    if (clock) {
      this.moonFree = NaN;
      want = inside || (near && st.moonUp);
      to = near ? clamp(cu, 0, 1) : cu;
      pace = 1000 / (st.moonSetAt - st.moonRiseAt);
    } else {
      pace = 1 / MOON_UP_S;
      if (st.moonU !== this.moonSeen) {
        this.moonSeen = st.moonU;
        if (st.moonUp && st.moonU >= 0) this.moonFree = st.moonU;
      }
      if (st.moonUp && this.moonFree !== this.moonFree) this.moonFree = moon.u >= 0 ? moon.u : st.moonU >= 0 ? st.moonU : 0.5;
      if (this.moonFree === this.moonFree) this.moonFree = Math.min(this.moonFree + pace * Math.max(dt, gap), Math.max(MOON_HOLD, this.moonFree));
      want = st.moonUp;
      to = this.moonFree;
    }
    if (want && to === to) {
      if (moon.u < 0 || gap > 2) {
        [moon.u, this.moonIn, this.relocate] = [to, 0, false];
      } else if (this.relocate) {
        moon.u += pace * dt;
        if (this.moonIn < 0.02) [moon.u, this.relocate] = [to, false];
      } else {
        const g = moonGlide(moon.u, to, pace, dt);
        if (g === null) this.relocate = true;
        else moon.u = g;
      }
    }
    const on = moon.u >= 0 && want && !this.relocate;
    this.moonIn = this.snapMoon ? (on ? 1 : 0) : ease(this.moonIn, on ? 1 : 0, dt, this.relocate ? 0.5 : 1.5);
    this.snapMoon = false;
    if (!on && !this.relocate && this.moonIn < 0.01) moon.u = -1;
    moon.phase = clamp(st.moonPhase, 0, 1);
    if (moon.u < 0) return void (moon.show = moon.day = 0);
    moonAt(moonPath(W, H, moon.r), moon.u, this.two);
    [moon.x, moon.y] = [this.two[0]!, this.two[1]!];
    const pal = this.turn ? 1 - 0.7 * this.turn.palette : 1;
    const k = this.out * this.moonIn * moonBandK(moon.x, this.band > 0 ? this.band / LEFT_DARK : W) * pal * (1 - 0.7 * this.spell);
    moon.veil = sst(0.4, 0.8, this.grey);
    moon.day = k * this.day * 0.3 * (1 - moon.veil);
    moon.show = k * clamp(this.moonlit + this.dark * 0.65, 0, 1);
  }

  private lights(): void {
    const { light, sun, moon, turn } = this;
    const open = (1 - 0.8 * this.grey) * (1 - 0.6 * this.mix.fog);
    const byDay = turn ? Math.max(turn.glow, this.day * (1 - turn.tint)) : this.day;
    const byNight = moon.show * (0.25 + 0.75 * moon.phase) * 0.55;
    const s = byDay * open * this.out;
    const n = byNight * open;
    light.k = Math.max(s, n) * (1 - 0.8 * this.drain);
    const own = s + n > 1e-4 ? n / (s + n) : this.day > 0.5 ? 0 : 1;
    // (The stronger one is where the light comes from: they meet only when both are faint.)
    [light.x, light.y] = n > s ? [moon.x, moon.y] : [sun.x, sun.y];
    light.color = mix3(sun.color, MOON, own);
    const g = this.grey;
    const dayAmb: Rgb = mix3([0.44, 0.6, 0.86], [0.56, 0.6, 0.66], g);
    const night: Rgb = mix3([0.05, 0.06, 0.1], [0.13, 0.17, 0.26], this.moonlit * (0.3 + 0.7 * moon.phase));
    this.ambient = mix3(night, dayAmb, this.day);
    if (turn) this.ambient = mix3(this.ambient, times(turn.kind === 'rise' ? [0.62, 0.42, 0.52] : [0.62, 0.40, 0.36], 0.75), turn.palette * 0.7);
    this.ambient = times(this.ambient, this.out * (1 - 0.6 * this.spell));
    const lit = mix3(mix3([0.34, 0.41, 0.52], [0.56, 0.68, 0.9], this.moonlit * (0.35 + 0.65 * moon.phase)), [0.72, 0.79, 0.87], this.day);
    this.air = mix3(lit, [0.88, 0.62, 0.36], this.mix.torch * (0.55 - 0.45 * this.day));
    if (turn) this.air = mix3(this.air, mix3(this.ambient, sun.color, 0.6), turn.palette * 0.6);
    this.air = mix3(this.air, [0.4, 0.1, 0.12], this.spell * 0.6);
  }

  private windStep(dt: number): void {
    const { wind, mix: m } = this;
    const stormy = Math.max(m.heavy, 0.5 * m.snow, 0.35 * m.rain, 0.2 * this.cover);
    this.gustNext -= dt * (0.4 + stormy);
    if (this.gustNext <= 0) {
      this.gustNext = 9 + 16 * this.random();
      [this.gustAt, this.gustK] = [this.T, 0.35 + 0.65 * this.random()];
    }
    const a = this.T - this.gustAt;
    wind.gust = this.gustK * sst(0, 1.1, a) * (1 - sst(1.6, 5.5, a));
    wind.v = -(14 + 60 * stormy) * (1 + 0.25 * Math.sin(this.T * 0.13)) - wind.gust * (60 + 220 * stormy);
    wind.far += wind.v * dt;
  }
  random: () => number = Math.random;

  private spells(): void {
    const s = this.spellAt;
    if (s) {
      const t = this.T - s.t;
      this.spell = s.k * sst(0, 1.6, t) * (1 - sst(4.2, 10, t));
      if (t > 10) this.spellAt = null;
    } else this.spell = 0;
    const l = this.liftAt;
    if (l) {
      const x = (this.T - l.t) / l.dur;
      this.lift = l.k * sst(0, 0.25, x) * (1 - sst(0.25, 1, x));
      if (x > 1) this.liftAt = null;
    } else this.lift = 0;
  }

  /** Where the dark band on the left ends (0: none). */
  get band(): number {
    const { W, out, cell } = this.geom;
    // (By the window, as the web has it, but in a very wide one by the lines of 80 that it is there for: no empty dark field beside them.)
    return Math.min(bandEnd(W), (out.x + 82 * cell.w) * 1.75);
  }
  /** How much the sky must keep from behind the lines, 0 to 1: in a very wide window, where the band no longer does it. */
  get clear(): number {
    const W = bandEnd(this.geom.W);
    return W > 0 ? sst(0, 0.12, 1 - this.band / W) : 0;
  }
  /** How much shows at x: the band's own curve (glsl.ts `band`). */
  readonly bandK = (x: number): number => bandK(x, this.band / LEFT_DARK);
  /** Everything that a sky which stands still is drawn from, as one number: the same again needs no new picture. */
  still(): number {
    const v = [this.out, this.roof, this.day, this.moonlit, this.cover, this.grey, this.mix.fog, this.mix.rain, this.mix.snow, this.mix.down, this.moon.show, this.moon.day, this.spell, this.lift, ...PLACES.map((p) => this.place[p]), ...TRAITS.map((t) => this.look[t])];
    // (A step of a hundredth shows; the sun's slow way over the day in parts of two hundred.)
    return v.reduce((h, x) => Math.imul(h ^ Math.round(x * 250), 16777619), this.laid ^ Math.round(this.sun.psi * 60));
  }
}
