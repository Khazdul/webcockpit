// The weather of the game view (src/weather/controller.ts and index.ts,
// without a page): the game's signals and the layout go to the weather's own
// thread (core/sky.ts, app/src/sky.rs), which draws what lies behind the
// text and over the panes. Nothing here waits for it.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import type { GameState } from '../../src/gmcp/state';
import type { SettingsStore } from '../../src/settings/store';
import type { Settings } from '../../src/settings/types';
import { themeInfo } from '../../src/weather/palette';
import { geometryDiff, protectFor } from '../../src/weather/geometry';
import { ALL_CATEGORIES, type Categories, type Geometry, type WeatherEvent, type WeatherState } from '../../src/weather/protocol';
import { ALMANAC_MS, WeatherSignals, vitalsState } from '../../src/weather/signals';
import { BURST_GAP_MS, SAMPLE_BURST, type Face, type Notice, SAMPLE_KILLS, noticeOf, raterFor, sampleNotice } from '../../src/weather/balloons/feed';
import { type PassengerId, passengerOf } from '../../src/weather/balloons/passenger';
import { skyModeOf } from '../../src/weather/controller';
import { BALLOON_WORDS, DEMO_SCRIPTS, type DemoAction, clockText, demoPlan, parseWeatherCommand } from '../../src/weather/demo-script';
import type { WeatherRuns } from '../../src/weather/hook';
import type { RunEvent } from '../../src/runs/events';
import { KillRater } from '../../src/runs/kill-rating';
import type { Cockpit } from './cockpit';
import { NOWHERE, type PlaceWatch } from './place';
import { type Look, TRY_PLACES, UNLIT, isInside, lookOf, seedOf } from './place-look';
import { PlaceSettle, type Told } from './place-settle';
import type { ToSky } from './sky';
import { heardSky, listenToSky } from './heard-sky';
import { LIFE_STEPS, type LifeAct } from './sky2/life/demo';
import { LIFE, isLife } from './sky2/life/plan';
import type { World } from './sky2/life/world';

export interface WeatherHost {
  bus: Bus;
  game: GameState;
  settings: SettingsStore;
  /** Where the character stands. */
  place: PlaceWatch;
  cockpit: Cockpit;
  /** The game view is there, not the start page. */
  playing(): boolean;
  post(m: ToSky): void;
  /** The place the character has come to (settled), for the map's light; null: the weather is off. */
  placed?(look: Readonly<Look> | null): void;
  /** A line for the player, later than the command's answer (the demo's). */
  sys(text: string): void;
  /** The run's kills, for the balloons. */
  runs: WeatherRuns;
}

/** Nothing of the web's engine. */
const NO_CATEGORIES = Object.fromEntries(Object.keys(ALL_CATEGORIES).map((k) => [k, false])) as unknown as Categories;
/** The app has two switches where the web client has six: the weather, and what befalls the character. */
const categoriesOf = ({ weather: { body } }: Readonly<Settings>): Categories => ({ ...ALL_CATEGORIES, body });

const S = 1000;
/** What `#weather` can hold fast. */
const TRY: Readonly<Record<string, () => Partial<WeatherState>>> = {
  clear: () => ({ weather: ' ' }),
  clouds: () => ({ weather: '~' }),
  rain: () => ({ weather: "'" }),
  heavy: () => ({ weather: '"' }),
  snow: () => ({ weather: '*' }),
  indoors: () => ({ weather: null, fog: '' }),
  fog: () => ({ fog: '-' }),
  dense: () => ({ fog: '=' }),
  day: () => ({ clock: 'day', sunU: 0.5, dayAt: -1, nightAt: -1, moonUp: false }),
  night: () => ({ clock: 'night', sunU: -1, dayAt: -1, nightAt: -1, moonUp: true, moonPhase: 0.8, moonRiseAt: Date.now() - 300 * S, moonSetAt: Date.now() + 445 * S }),
  sunrise: () => ({ clock: 'night', sunU: -1, dayAt: Date.now() + 40 * S, nightAt: -1 }),
  sunset: () => ({ clock: 'day', sunU: 0.98, dayAt: -1, nightAt: Date.now() + 40 * S }),
  stunned: () => ({ position: 'stunned' }),
  dying: () => ({ position: 'dying' }),
  standing: () => ({ position: 'standing' }),
};
/** The places of the demo: where, in what weather, what it is and what to look at. */
const PLACE_S = 11;
const PLACES_SHOWN: readonly (readonly [string, readonly (keyof typeof TRY)[], string, string])[] = [
  ['town', ['night', 'clear'], 'Town', 'lamps in the windows, smoke from the chimneys'],
  ['inn', ['night'], 'Inn', 'a fire to the right, a candle, the moon in the window'],
  ['smial', ['day'], "A hobbit's hole", 'round, warm and dry'],
  ['shire', ['day', 'clear'], 'A light wood', 'shafts of light between the trees'],
  ['mirkwood', ['day', 'clear'], 'Mirkwood', 'something looks back'],
  ['cave', ['day'], 'Into a cave', 'the daylight closes behind you; drops fall in the pool'],
  ['webs', ['day'], 'A tunnel', 'green and damp, with webs in the corners'],
  ['moria', ['day'], 'Moria', 'the halls of the Dwarves, cold and far'],
  ['lava', ['day'], 'Fire under the mountain', 'rock that runs'],
  ['mountains', ['day', 'clear'], 'Out again', 'the light dazzles, and settles'],
  ['elven', ['night'], 'Rivendell', 'moonlight through the arches'],
  ['underwater', ['day', 'clear'], 'Under water', 'the net of light, bubbles'],
];
/** And what it can let happen once. */
const EVENTS: readonly WeatherEvent[] = ['strike', 'gust', 'birds', 'glimpse', 'shoot', 'insect', 'darkness.start', 'darkness.end'];

/** The living things of the app's own sky (sky2/life/plan.ts), and a season to have them in. */
const SEASONS: Readonly<Record<string, number>> = { spring: 4.2, summer: 7, autumn: 9.8, winter: 0 };
const LIVES = Object.keys(LIFE).filter((w) => !(EVENTS as readonly string[]).includes(w));
/** What is written in the panes is told so often, when it has changed, ms: nothing sits before it. */
const WORDS_MS = 900;
/** Lines from the game are told to the sky together, so often at the most, ms: a bird on a pane minds them. */
const TEXT_MS = 250;

const RATED: readonly Face[] = ['poor', 'meh', 'good', 'great', 'superb'];
const NO_RATER = new KillRater();
const isKill = (e: RunEvent): boolean => e.type === 'kill' || e.type === 'pkill';

export class Weather {
  private signals: WeatherSignals | null = null;
  private stop: (() => void)[] = [];
  private geom: Geometry | null = null;
  private look = '';
  private cats = '';
  /** The app's own sky is the one that is drawn (sky2/). */
  private fresh = false;

  constructor(private readonly h: WeatherHost) {
    listenToSky(h.bus);
    // The last weather goes with the connection, and the game's is there with the character again.
    h.bus.on('conn.state', ({ state }) => {
      if (state === 'disconnected' || state === 'playing') this.veil((this.lost = state === 'disconnected'));
    });
  }
  private lost = false;
  /** `#weather` shows what the player asks for, also without a connection. */
  private trying = false;
  private gone = false;
  private veil(on = this.lost): void {
    const gone = on && !this.demo && !this.trying;
    if (gone === this.gone) return;
    this.gone = gone;
    if (!this.signals) return;
    this.h.post({ t: 'gone', on: gone });
    this.sync(); // the web's engine: its kinds
  }

  /** After a change of the settings, the layout or the page. */
  sync(): void {
    const { h } = this;
    const s = h.settings.get();
    const geom = s.weather.enabled && !this.held && h.playing() ? this.measure(s) : null;
    h.cockpit.setSky(!!geom);
    if (!geom) return this.end();
    if (s.weather.balloons) this.unfollow ??= this.follow();
    else this.leave();
    const theme = { bg: s.appearance.bg, fg: s.appearance.fg };
    const cats = this.gone && themeInfo(theme.bg).light ? NO_CATEGORIES : this.demo ? { ...ALL_CATEGORIES } : categoriesOf(s);
    const [look, kinds] = [JSON.stringify(theme), JSON.stringify(cats)];
    // (The app's own sky is drawn for a dark page only: a light one has the web's engine.)
    const fresh = !themeInfo(theme.bg).light;
    if (!this.signals || fresh !== this.fresh) {
      this.fresh = fresh;
      this.signals ??= this.begin();
      h.post({ t: 'init', geom, theme, cats, state: this.signals.state(), moonSpeed: 1, fresh, scale: h.cockpit.inWeather()?.cell.dpr ?? 1, place: { t: 'place', ...this.told() }, world: this.world(), gone: this.gone });
      h.placed?.(this.told().look);
    } else {
      if (look !== this.look) h.post({ t: 'theme', theme });
      if (kinds !== this.cats) h.post({ t: 'cats', cats });
      if (geometryDiff(this.geom, geom) === 'none') return void ([this.look, this.cats] = [look, kinds]);
      h.post({ t: 'geom', g: geom });
    }
    [this.geom, this.look, this.cats] = [geom, look, kinds];
  }

  /** `#weather rain night`: tries a weather out over the game's, until `#weather` alone; gives what to say. */
  command(args: string): string {
    const said = this.obey(args);
    this.veil();
    return said;
  }
  private obey(args: string): string {
    if (/^balloon\b/i.test(args)) return this.balloon(args);
    if (/^demo\b/i.test(args.trim())) return this.play(args);
    const shown = this.demoOff();
    if (/^stop$/i.test(args.trim())) return shown ? "The demo is over; the weather is the game's again." : 'No demo is on.';
    const words = args.toLowerCase().split(/\s+/).filter(Boolean);
    const known = ['off', ...Object.keys(TRY), ...EVENTS, ...Object.keys(TRY_PLACES), UNLIT, ...Object.keys(SEASONS), ...LIVES];
    const odd = words.find((w) => !known.includes(w));
    if (odd) return `#weather: ${known.join(', ')}; several at once, or nothing for the game's own. A balloon: #weather balloon [as ${'<passenger>'}] [${BALLOON_WORDS.join('|')}]. The sky and the places in turn: #weather demo; what lives in it: #weather demo life; the places: #weather demo places.`;
    this.held = words[0] === 'off';
    this.trying = words.length > 0 && !this.held;
    this.sync();
    if (this.held) return 'No weather until #weather.';
    if (!this.signals) return '#weather: Weather is off (Settings, Weather).';
    if (!words.length) {
      this.signals.pin(null, true);
      this.tried = {};
      this.goTo(null);
      this.season(undefined);
      return "The weather is the game's again.";
    }
    const place = words.filter((w) => w in TRY_PLACES).at(-1);
    if (place || words.includes(UNLIT)) {
      const look = place ? TRY_PLACES[place]!() : this.told().look;
      this.tryPlace(words.includes(UNLIT) ? { ...look, flame: 0 } : look);
      if (!words.some((w) => w in TRY)) this.signals.pin(this.tried, true);
    }
    const pins = words.filter((w) => w in TRY);
    this.tried = Object.assign(this.tried, ...pins.map((w) => TRY[w]!()));
    if (pins.length) this.signals.pin(this.tried, false);
    for (const w of words) {
      if (w in SEASONS) this.season(SEASONS[w]);
      else if (LIVES.includes(w) && isLife(w)) this.h.post({ t: 'life', word: w });
      else if ((EVENTS as readonly string[]).includes(w)) this.h.post({ t: 'event', name: w as WeatherEvent });
    }
    if (!this.fresh && words.some((w) => w in SEASONS || LIVES.includes(w))) return `${words.join(', ')}: only on a dark background (Settings, Appearance).`;
    return `Trying ${words.join(', ')}; #weather alone gives the game's back.`;
  }
  private tried: Partial<WeatherState> = {};

  // Where the character is. The game's rooms go through `settle`; a try or the demo stands over it.
  private readonly settle = new PlaceSettle();
  private triedPlace: Told | null = null;
  private placeTimer: ReturnType<typeof setTimeout> | undefined;
  private told(): Told {
    return this.triedPlace ?? this.settle.get();
  }
  /** The room, the light or what the character can see has changed. */
  private heed(atOnce = false): void {
    const { place, game } = this.h;
    const p = place.get();
    const vit = vitalsState((k) => game.char.vitals.get(k));
    const told: Told = { look: lookOf(p, vit.light), seed: seedOf(p.area) };
    const at = Date.now();
    if (atOnce) {
      this.settle.jump(told, at);
      // (Before the engine is there it goes with its start.)
      if (!this.signals) this.wasInside = isInside(told.look.kind);
      else if (!this.triedPlace) this.sendPlace();
    } else this.settle.say(told, { weather: vit.weather !== null, blind: ['sleeping', 'stunned', 'incapacitated', 'dying'].includes(vit.position) }, at);
    this.stepPlace();
  }
  private stepPlace(): void {
    clearTimeout(this.placeTimer);
    const { to, again } = this.settle.step(Date.now());
    if (to && !this.triedPlace) this.sendPlace();
    if (again) this.placeTimer = setTimeout(() => this.stepPlace(), again + 5);
  }
  private wasInside = false;
  private sendPlace(): void {
    if (!this.signals) return;
    const told = this.told();
    this.h.post({ t: 'place', ...told });
    this.h.placed?.(told.look);
    const inside = isInside(told.look.kind);
    // In at a door or out of it the sky goes along at once: it has waited for the place already.
    if (inside !== this.wasInside) {
      const { weather, fog, light } = this.signals.state();
      if ((weather === null) === inside) this.h.post({ t: 'state', s: { weather, fog, light }, instant: false, settle: true });
    }
    this.wasInside = inside;
  }
  private goTo(told: Told | null): void {
    if (!told && !this.triedPlace) return;
    this.triedPlace = told;
    this.sendPlace();
  }
  /** A place of `#weather`'s or the demo's, with no weather under a roof and some out of doors. */
  private tryPlace(look: Look, over: Partial<WeatherState> = {}): void {
    const under = isInside(look.kind);
    const now = this.signals?.state().weather ?? null;
    this.tried = { ...this.tried, ...(under ? { weather: null, fog: '' } : now === null ? { weather: ' ' } : {}), ...over };
    this.goTo({ look, seed: 0 });
  }
  /** Where and when it is, for the living things; `month`: a season held fast. */
  private world(): World {
    const { area, name } = this.h.place.get();
    return { area, name, epoch: this.h.game.clock.state.epoch, ...(this.month === undefined ? {} : { month: this.month }) };
  }
  private month: number | undefined;
  private season(m: number | undefined): void {
    if (this.month === m) return;
    this.month = m;
    this.tellWorld();
  }
  private tellWorld(): void {
    const w = this.world();
    const k = JSON.stringify(w);
    if (!this.fresh || k === this.toldWorld) return;
    this.toldWorld = k;
    this.h.post({ t: 'world', world: w });
  }
  private toldWorld = '';
  /** `#weather demo [sunrise|sunset|snow|birds|rain]`: the web's script (src/weather/demo.ts), its captions as lines. */
  private play(args: string): string {
    if (/^demo\s+places$/i.test(args.trim())) {
      this.demoOff();
      this.held = false;
      this.demo = { pins: {}, pace: 1, timer: undefined };
      this.sync();
      if (!this.signals || !this.fresh) {
        this.demo = null;
        return this.signals ? '#weather: the places are shown on a dark background only (Settings, Appearance).' : '#weather: Weather is off (Settings, Weather).';
      }
      this.playPlaces(this.demo);
      return `The places: about ${clockText(PLACES_SHOWN.length * PLACE_S * 1000)}. #weather stop ends it.`;
    }
    const living = /^demo\s+life\b/i.test(args.trim());
    if (living && themeInfo(this.h.settings.get().appearance.bg).light) return '#weather demo life: only on a dark background (Settings, Appearance).';
    const c = parseWeatherCommand(living ? args.replace(/\blife\b/i, '') : args);
    if (c.kind === 'stop') return this.command('stop');
    if (c.kind !== 'demo') return `#weather demo [${Object.keys(DEMO_SCRIPTS).filter((k) => k !== 'all').join('|')}|life|places], or #weather stop.`;
    this.demoOff();
    this.held = false;
    this.tried = {};
    this.goTo(null);
    const plan = demoPlan({ pace: c.pace }, living ? LIFE_STEPS : DEMO_SCRIPTS[c.scene]);
    const d = (this.demo = { pins: {} as Partial<WeatherState>, pace: plan.pace, timer: undefined as ReturnType<typeof setTimeout> | undefined });
    this.sync();
    if (!this.signals) {
      this.demo = null;
      return '#weather: Weather is off (Settings, Weather).';
    }
    const t0 = Date.now();
    let next = 0;
    const run = (): void => {
      for (let e = plan.events[next]; e && e.t <= Date.now() - t0; e = plan.events[++next]) {
        if ('act' in e) this.act(d, e.act);
        else if ('step' in e) this.h.sys(`${e.step + 1}/${plan.script.length} ${plan.script[e.step]!.title}: ${plan.script[e.step]!.look}`);
        else if (c.scene === 'all') return void this.playPlaces(d);
        else return void (this.demoOff() && this.h.sys("The demo is over; the weather is the game's again."));
      }
      d.timer = setTimeout(run, plan.events[next]!.t - (Date.now() - t0));
    };
    // (After the answer below.)
    d.timer = setTimeout(run, 0);
    return `Weather demo: about ${clockText(plan.total + (c.scene === 'all' ? (PLACES_SHOWN.length * PLACE_S * 1000) / plan.pace : 0))}. #weather stop ends it.`;
  }
  /** `#weather demo places`, and the last part of the whole demo: from one place to the next. */
  private playPlaces(d: NonNullable<Weather['demo']>): void {
    let next = 0;
    const run = (): void => {
      const step = PLACES_SHOWN[next++];
      if (!step) return void (this.demoOff() && this.h.sys("The demo is over; the weather is the game's again."));
      const [place, weather, title, look] = step;
      this.h.sys(`${next}/${PLACES_SHOWN.length} ${title}: ${look}`);
      this.tried = Object.assign({}, ...weather.map((w) => TRY[w]!()));
      this.tryPlace(TRY_PLACES[place]!());
      this.signals?.pin((d.pins = this.tried), true);
      d.timer = setTimeout(run, (PLACE_S * 1000) / d.pace);
    };
    // (After the answer to the command.)
    d.timer = setTimeout(run, 0);
  }
  private demo: { pins: Partial<WeatherState>; pace: number; timer: ReturnType<typeof setTimeout> | undefined } | null = null;
  private act(d: NonNullable<Weather['demo']>, a: LifeAct): void {
    const { post } = this.h;
    const at = (s: number): number => Date.now() + (s * 1000) / d.pace;
    const pin = (p: Partial<WeatherState>, smooth = true): void => this.signals?.pin((d.pins = { ...d.pins, ...p }), smooth);
    if ('life' in a) post({ t: 'life', word: a.life });
    else if ('month' in a) this.season(a.month);
    else if ('place' in a) {
      const look = TRY_PLACES[a.place]!();
      this.tryPlace(look);
      pin(isInside(look.kind) ? { weather: null, fog: '' } : { weather: ' ' });
    }
    else if ('pin' in a) pin(a.pin, !a.instant);
    else if ('emit' in a) post({ t: 'event', name: a.emit, ...(a.data === undefined ? {} : { data: a.data }) });
    else if ('turn' in a) pin(a.turn === 'rise' ? { dayAt: at(a.in) } : { nightAt: at(a.in) });
    else if ('speed' in a) post({ t: 'speed', speed: a.speed });
    else if ('moon' in a) pin({ moonUp: true, moonPhase: a.moon.phase, moonRiseAt: at(a.moon.in), moonSetAt: at(a.moon.in + a.moon.up) });
    else if ('balloon' in a) this.send(sampleNotice(a.balloon));
    else this.signals?.pin(null, true);
  }
  /** The game's weather, the player's kinds and the usual pace again; whether a demo was on. */
  private demoOff(): boolean {
    const d = this.demo;
    if (!d) return false;
    clearTimeout(d.timer);
    this.demo = null;
    this.trying = false;
    this.veil();
    this.tried = {};
    this.goTo(null);
    this.season(undefined);
    if (this.signals) {
      // (Also lifts the engine's guard against a second turn in one dawn.)
      this.h.post({ t: 'speed', speed: 1 });
      this.signals.pin(null, true);
      this.sync();
    }
    return true;
  }
  /** `#weather balloon …`, as the web has it; it flies with Balloons off too. */
  private balloon(args: string): string {
    const c = parseWeatherCommand(args);
    if (c.kind === 'balloon-race') {
      const [race, sub] = [this.said('race'), this.said('subrace')];
      return `Balloons: ${race || sub ? `race "${race ?? ''}", subrace "${sub ?? ''}"` : 'no race yet'}; the passenger is the ${passengerOf(race, sub)}.`;
    }
    if (c.kind !== 'balloon') return `#weather balloon [as ${'<passenger>'}] [${BALLOON_WORDS.join('|')}], or #weather balloon race.`;
    if (!this.signals) return '#weather: Weather is off (Settings, Weather).';
    if (c.what === 'burst') SAMPLE_BURST.forEach((k, i) => setTimeout(() => this.send(k, c.passenger), i * BURST_GAP_MS));
    else this.send(c.what ? sampleNotice(c.what) : SAMPLE_KILLS[RATED[Math.floor(Math.random() * RATED.length)]!][0]!, c.passenger);
    return this.h.settings.get().weather.balloons ? 'A balloon is on its way.' : 'Balloons are off in Settings, Weather; this one flies anyway.';
  }
  private said(k: string): string | null {
    const v = this.h.game.char.statusVars.get(k);
    return typeof v === 'string' ? v : null;
  }
  private send(notice: Notice, passenger: PassengerId = passengerOf(this.said('race'), this.said('subrace'))): void {
    const at = this.h.cockpit.inWeather();
    if (this.signals && at) this.h.post({ t: 'balloon', notice, passenger, sky: skyModeOf(this.signals.state()), dpr: at.cell.dpr });
  }

  /** Balloons is on: the kills of the run's chain before this one's, and the run's events from now (src/weather/balloons/notices.ts). */
  private follow(): () => void {
    const { runs } = this.h;
    let prior: RunEvent[] = [];
    let seed = 0;
    const read = (): void => {
      const n = ++seed;
      prior = [];
      runs.chain().then((all) => {
        const live = new Set(runs.live());
        if (n === seed) prior = all.filter((e) => isKill(e) && !live.has(e));
      }).catch(() => {});
    };
    read();
    const stop = runs.subscribe((e) => {
      if (e.type === 'run_start') return read();
      const n = noticeOf(e, isKill(e) ? raterFor(prior, runs.live()) : NO_RATER);
      if (n) this.send(n);
    });
    return () => {
      seed++;
      stop();
    };
  }
  private unfollow: (() => void) | null = null;

  /** `#weather off`: none, whatever the settings say. */
  private held = false;

  private begin(): WeatherSignals {
    const { bus, game, post } = this.h;
    const vitals = (): ReturnType<typeof vitalsState> => vitalsState((k) => game.char.vitals.get(k));
    let told = false;
    const signals = new WeatherSignals(
      {
        setState: (s, o) => told && post({ t: 'state', s, instant: !!o?.instant, settle: !!o?.settle }),
        emit: (name, data) => told && post({ t: 'event', name, data }),
      },
      vitals(),
      game.clock.state,
      Date.now(),
      Date.now,
    );
    signals.character(game.char.name);
    signals.bashed(game.group.selfBashed);
    // No clock, and the weather comes on in the middle of a night the game has told of: the sky is as the map is.
    if (game.clock.state.precision === 'unset') {
      const { clock, moonUp } = heardSky();
      if (clock === 'night') signals.gmcp('event.sun', { what: 'set' });
      if (moonUp) signals.gmcp('event.moon', { what: 'rise' });
    }
    this.heed(true);
    // (What it said so far is in its state, which the start of the engine takes along.)
    told = true;
    const timer = setInterval(() => signals.almanac(game.clock.state, Date.now()), ALMANAC_MS);
    let lines = 0;
    let telling: ReturnType<typeof setTimeout> | undefined;
    let read = '';
    let readFor: unknown = null;
    const reading = setInterval(() => {
      const no = `${this.h.cockpit.drawn} ${this.fresh}`;
      if (!this.fresh || (no === read && readFor === this.geom)) return;
      [read, readFor] = [no, this.geom];
      post({ t: 'words', at: this.h.cockpit.words() });
    }, WORDS_MS);
    this.stop = [
      () => clearInterval(timer),
      this.h.place.subscribe((now) => this.heed(now === NOWHERE || this.settle.get().look.kind === 'unknown')),
      () => clearTimeout(this.placeTimer),
      () => clearTimeout(telling),
      () => clearInterval(reading),
      // A level gained: a light runs down the irons.
      this.h.runs.subscribe((e) => void (e.type === 'level_up' && post({ t: 'life', word: 'gleam' }))),
      this.h.place.subscribe(() => this.tellWorld()),
      bus.on('text.line', () => {
        lines++;
        if (!this.fresh) return;
        telling ??= setTimeout(() => {
          post({ t: 'text', lines });
          [lines, telling] = [0, undefined];
        }, TEXT_MS);
      }),
      bus.on('gmcp', (m) => {
        const c = m.pkg.charCodeAt(0);
        if (c === 69 || c === 101) signals.gmcp(gmcpKey(m), m.data);
      }),
      bus.on('text.line', (line) => signals.line(line)),
      game.subscribe((part) => {
        if (part === 'char') {
          signals.character(game.char.name);
          signals.vitals(vitals());
          this.heed();
        } else if (part === 'group') signals.bashed(game.group.selfBashed);
        else if (part === 'clock') {
          signals.almanac(game.clock.state, Date.now(), true);
          this.tellWorld();
        }
      }),
    ];
    return signals;
  }

  private leave(): void {
    this.unfollow?.();
    this.unfollow = null;
  }
  private end(): void {
    if (!this.signals) return;
    for (const f of this.stop.splice(0)) f();
    this.signals = this.geom = null;
    if (this.demoOff()) this.h.sys('The demo is over: the weather is not shown now.');
    this.leave();
    this.tried = {};
    this.triedPlace = null;
    this.h.placed?.(null);
    this.h.post({ t: 'off' });
  }

  /** src/weather/geometry.ts `measureGeometry`; null while there is no layout. */
  private measure(s: Readonly<Settings>): Geometry | null {
    const at = this.h.cockpit.inWeather();
    if (!at) return null;
    const { W, H, out, panes, cell } = at;
    const { size } = s.appearance;
    return { W, H, dpr: 1, out, panes, protect: protectFor(W, out.y + out.h, cell.h, size), cell: { w: cell.w, h: cell.h, size, font: `${size}px Hack` } };
  }
}
