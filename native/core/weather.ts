// The weather of the game view (src/weather/controller.ts and index.ts,
// without a page): the game's signals and the layout go to the weather's own
// thread (core/sky.ts, app/src/sky.rs), which draws what lies behind the
// text and over the panes. Nothing here waits for it.
//
// Five switches, none under another: the weather, the scenery and what lives
// in it (sky2/shows.ts; the last two on a dark page only), what befalls the
// character, and the balloons (weather-own.ts, weather-rest.ts, weather-more.ts).
// Without the first three the weather's thread draws only what befalls the
// character, and with the balloons alone it makes no sky at all.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import type { GameState } from '../../src/gmcp/state';
import type { SettingsStore } from '../../src/settings/store';
import type { Settings, WeatherSettings } from '../../src/settings/types';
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
import { type Look, TRY_PLACES, UNKNOWN_LOOK, inRock, isInside, lookOf } from './place-look';
import { PlaceSettle } from './place-settle';
import type { ToSky } from './sky';
import { heardSky, listenToSky } from './heard-sky';
import { DAY, LIFE_STEPS, type LifeAct } from './sky2/demo';
import { LIFE, isLife, isLiving } from './sky2/plan';
import { ALL_SHOWN, NONE_SHOWN, type Shows, anyShown, sameShown } from './sky2/shows';
import type { World } from './sky2/world';
import { SHORT_STEPS } from './weather-demo';
import { ZONE_PLACES, isDrawn } from './zone-try';
import { type RoomLand, ZoneSettle } from './zone-settle';
import type { Switches } from './weather-rest';
import type { Stage } from './weather-test/run';

export interface WeatherHost {
  bus: Bus;
  game: GameState;
  settings: SettingsStore;
  /** The switches as they are now (weather-rest.ts). */
  own: { get(w: Readonly<WeatherSettings>): Switches };
  /** Where the character stands. */
  place: PlaceWatch;
  cockpit: Cockpit;
  /** The game view is there, not the start page. */
  playing(): boolean;
  post(m: ToSky): void;
  /** The place the character has come to (settled), for the map's light; told with the weather off too. */
  /** For the map: the room one is in, at once. */
  under?(look: Readonly<Look>): void;
  /** A line for the player, later than the command's answer (the demo's). */
  sys(text: string): void;
  /** The run's kills, for the balloons. */
  runs: WeatherRuns;
}

/** Nothing of the web's engine. */
const NO_CATEGORIES = Object.fromEntries(Object.keys(ALL_CATEGORIES).map((k) => [k, false])) as unknown as Categories;
/** What `#weather` can try of the character's. */
const OF_BODY = ['stunned', 'dying', 'standing'];
const NO_ROOM = '#weather: the window is too small to show it.';

const S = 1000;
/** All of the places to try, the zones' too. */
const PLACES_TO_TRY: Readonly<Record<string, () => Look>> = { ...TRY_PLACES, ...Object.fromEntries(ZONE_PLACES.flatMap((z) => z.words.map((w) => [w, () => z.look] as const))) };
/** The map says where a room lies so soon, ms; or it knows it not, and the game's own name of the area does. */
const LAND_MS = 1200;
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
  ['shire', ['day', 'clear'], 'A light wood', 'shafts of light between the trees'],
  ['mirkwood', ['day', 'clear'], 'Mirkwood', 'something looks back'],
  ['mountains', ['day', 'clear'], 'In the mountains', 'ridges behind one another'],
  ['cave', ['day'], 'Into a cave', 'the weather stays outside; the map dims what is not under the roof'],
  ['river', ['day', 'clear'], 'By the water', 'the light that it throws'],
  ['underwater', ['day', 'clear'], 'Under water', 'the net of light, bubbles'],
  // (Of each zone that has pictures of its own, one of every kind.)
  ...ZONE_PLACES.filter((z) => z.first).map((z) => [z.words[0]!, ['day', 'clear'], z.title, z.say] as const),
];
/** And what it can let happen once. */
const EVENTS: readonly WeatherEvent[] = ['strike', 'gust', 'birds', 'glimpse', 'shoot', 'darkness.start', 'darkness.end'];

/** The app's own sky's: what comes now and then (sky2/plan.ts), and a season to have them in. */
const SEASONS: Readonly<Record<string, number>> = { spring: 4.2, summer: 7, autumn: 9.8, winter: 0 };
const LIVES = Object.keys(LIFE).filter((w) => !(EVENTS as readonly string[]).includes(w));
/** What is written in the panes is told so often, when it has changed, ms: nothing sits before it. */
const WORDS_MS = 900;
/** The game tells the hour when it is asked at a login; so long the sky waits for it at the most, ms. */
const HOUR_MS = 8000;
/** The same when it is remembered from the last time; between the lines that tell it; told so soon after the sky began it is still the login's; until the sky is dark (sky2/engine.ts). */
const KNOWN_MS = 1500;
const BOTH_MS = 250;
const LATE_HOUR_MS = 20_000;
const DARK_MS = 1700;
/** Lines from the game are told to the sky together, so often at the most, ms: the crows in the trees mind them. */
const TEXT_MS = 250;

/** The web's engine, which draws a light page, throws blood at the edges of who is dying, anywhere from so many px on. The app has none: it all lands far outside the window (the owner struck it). */
const NO_BLOOD = 1e9;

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
    h.place.subscribe((now, was) => {
      // (Looked at again: the map says nothing of the same room.)
      if (!now.id || now.id !== was.id) this.moved(now === NOWHERE);
      this.heed(now === NOWHERE || this.settle.get().kind === 'unknown');
    });
    // (With the weather on it hears the vitals first: `begin`.)
    h.game.subscribe((part) => {
      if (part === 'clock') this.heardHour = true;
      if (part === 'char' && !this.signals) this.heed();
    });
    // The last weather goes with the connection, and the game's is there with the character again.
    h.bus.on('conn.state', ({ state }) => {
      if (state === 'disconnected') this.waited = this.heardHour = false;
      if (state === 'disconnected' || state === 'playing') this.veil((this.lost = state === 'disconnected'));
    });
  }
  private lost = false;
  /** The app's own sky stays dark for the hour, that the game has not told yet: it would rise to a day and sink to the night it is. */
  private unsure = false;
  /** It has waited for it on this connection: once is enough. */
  private waited = false;
  /** The game has told the hour on this connection. What is remembered from the last one may be hours wrong. */
  private heardHour = false;
  private hourTimer: ReturnType<typeof setTimeout> | undefined;
  private begun = 0;
  private epoch = 0;
  private sureIn(ms: number): void {
    clearTimeout(this.hourTimer);
    this.hourTimer = setTimeout(() => this.sure(), ms);
  }
  /** The clock is set anew, `flips`: it is night where it was day. */
  private hour(flips: boolean): void {
    const { epoch } = this.h.game.clock.state;
    const far = Math.abs(epoch - this.epoch) > 120;
    this.epoch = epoch;
    // (In a moment: the hour and its minutes come in two lines.)
    if (this.unsure) return this.sureIn(BOTH_MS);
    if (!flips || !far || Date.now() - this.begun > LATE_HOUR_MS || !this.fresh) return;
    // It comes when the sky is up already: that goes dark first, and comes up anew.
    this.unsure = true;
    this.veil();
    this.sureIn(DARK_MS);
  }
  /** The hour is told, or does not come. */
  private sure(): void {
    if (!this.unsure) return;
    this.unsure = false;
    // (All of it at once, in the dark: it comes up as it is now.)
    if (this.signals) this.h.post({ t: 'state', s: this.signals.state(), instant: true });
    this.veil();
  }
  /** `#weather` shows what the player asks for, whatever the switches say and also without a connection: the sky's groups, or only the character's. */
  private tryShows: Readonly<Shows> = NONE_SHOWN;
  private tryBody = false;
  private get trying(): boolean {
    return anyShown(this.tryShows) || this.tryBody;
  }
  private gone = false;
  private veil(on = this.lost): void {
    const gone = (on || (this.unsure && this.fresh)) && !this.demo && !this.trying;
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
    const own = h.own.get(s.weather);
    const { enabled } = own;
    if (enabled !== this.enabled) {
      this.enabled = enabled;
      // The switch goes before what `#weather` had asked for.
      this.held = false;
      if (!enabled && this.demo) return void (this.demoOff(), this.h.sys('The demo is over: the weather is off.'));
      if (!this.demo) this.untry();
    }
    const geom = h.playing() ? this.measure(s) : null;
    // (The app's own sky is drawn for a dark page only: a light one has the web's engine, without scenery and life.)
    const fresh = !themeInfo(s.appearance.bg).light;
    const tried = this.demo?.shows ?? this.tryShows;
    const shows: Shows = { weather: tried.weather || (enabled && !this.held), scenery: fresh && (tried.scenery || (own.scenery && !this.held)), life: fresh && (tried.life || (own.life && !this.held)) };
    this.sky = anyShown(shows);
    const body = !!this.demo || this.tryBody || own.body;
    h.cockpit.setSky(!!geom && (this.sky || body || own.balloons));
    if (geom && own.balloons) this.unfollow ??= this.follow();
    else this.leave();
    if (!geom) return this.end(true);
    if (!this.sky && !body) {
      this.end();
      // (A balloon that flies goes by the layout.)
      if (this.geom && geometryDiff(this.geom, geom) !== 'none') h.post({ t: 'geom', g: (this.geom = geom) });
      return;
    }
    const theme = { bg: s.appearance.bg, fg: s.appearance.fg };
    const cats = this.gone && !fresh ? NO_CATEGORIES : { ...ALL_CATEGORIES, darkness: shows.weather, body };
    const [look, kinds] = [JSON.stringify(theme), JSON.stringify(cats)];
    if (!this.signals || fresh !== this.fresh) {
      this.fresh = fresh;
      this.signals ??= this.begin();
      this.gone ||= this.unsure && fresh && !this.demo && !this.trying;
      h.post({ t: 'init', shows, geom, theme, cats, state: this.signals.state(), moonSpeed: 1, fresh, scale: h.cockpit.inWeather()?.cell.dpr ?? 1, place: { t: 'place', look: this.told() }, world: this.world(), gone: this.gone });
    } else {
      if (look !== this.look) h.post({ t: 'theme', theme });
      if (kinds !== this.cats) h.post({ t: 'cats', cats });
      if (!sameShown(shows, this.shows)) h.post({ t: 'shows', on: shows, ...(this.trying || this.demo ? { now: true } : {}) });
      this.shows = shows;
      if (geometryDiff(this.geom, geom) === 'none') return void ([this.look, this.cats] = [look, kinds]);
      h.post({ t: 'geom', g: geom });
    }
    [this.geom, this.look, this.cats, this.shows] = [geom, look, kinds, shows];
  }

  private enabled: boolean | null = null;
  /** There is a sky behind the text now, or only what befalls the character: what the thread was told. */
  private sky = false;
  private shows: Readonly<Shows> = NONE_SHOWN;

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
    const known = ['off', ...Object.keys(TRY), ...EVENTS, ...Object.keys(TRY_PLACES), ...Object.keys(SEASONS), ...LIVES];
    const odd = words.find((w) => !known.includes(w) && !(w in PLACES_TO_TRY));
    if (odd) return `#weather: ${known.join(', ')}; several at once, or nothing for the game's own. A balloon: #weather balloon [as ${'<passenger>'}] [${BALLOON_WORDS.join('|')}]. The weather in a minute: #weather demo; every effect, one at a time: #weather test; what lives in it: #weather demo life; the places: #weather demo places. Of a zone: ${ZONE_PLACES.filter((z) => z.first).map((z) => z.words[0]).join(', ')}; its other pictures with -2, -3.`;
    const own = this.h.own.get(this.h.settings.get().weather), enabled = own.enabled || own.scenery || own.life;
    if (!words.length || words[0] === 'off') {
      this.held = words.length > 0 && enabled;
      this.untry();
      this.sync();
      if (this.held) return 'No weather until #weather.';
      return enabled ? "The weather is the game's again." : 'The weather is off (Settings, Weather).';
    }
    this.held = false;
    this.tryBody ||= words.some((w) => OF_BODY.includes(w));
    // (On a light page there is the weather only.)
    const light = themeInfo(this.h.settings.get().appearance.bg).light;
    const [living, scene] = [words.some(isLiving), words.some((w) => w in PLACES_TO_TRY)];
    this.tryShows = {
      weather: this.tryShows.weather || words.some((w) => !OF_BODY.includes(w) && (light || !(isLiving(w) || w in PLACES_TO_TRY))),
      scenery: this.tryShows.scenery || scene, life: this.tryShows.life || living,
    };
    this.sync();
    if (!this.signals) return NO_ROOM;
    const place = words.filter((w) => w in PLACES_TO_TRY).at(-1);
    if (place) {
      this.tryPlace(PLACES_TO_TRY[place]!());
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
    return `Trying ${words.join(', ')}; #weather alone ${enabled ? "gives the game's back" : 'ends it'}.`;
  }
  /** The game's own again, as far as anything of it is shown. */
  private untry(): void {
    [this.tryShows, this.tryBody] = [NONE_SHOWN, false];
    this.signals?.pin(null, true);
    this.tried = {};
    this.goTo(null);
    this.season(undefined);
  }
  private tried: Partial<WeatherState> = {};

  // Where the character is, with the weather off too (the map dims by it). The game's rooms go through `settle`; a try or the demo stands over it.
  private readonly settle = new PlaceSettle();
  private triedPlace: Look | null = null;
  private placeTimer: ReturnType<typeof setTimeout> | undefined;
  private told(): Look {
    return this.triedPlace ?? this.settle.get();
  }
  // In which land that is, for the scenery: the map's word for each room, else the area's.
  private readonly zone = new ZoneSettle();
  private mapped = false;
  /** The map says that the room lies in the rock. It holds until the next one is told of: a road under the mountain has no sky for a moment at each step. */
  private rock = false;
  private landTimer: ReturnType<typeof setTimeout> | undefined;
  private standTimer: ReturnType<typeof setTimeout> | undefined;
  /** From the map's thread, for the room the character has come to. */
  land(at: RoomLand | null): void {
    if (!at) return;
    clearTimeout(this.landTimer);
    [this.mapped, this.rock] = [true, at.rock === true];
    this.zone.room(at, Date.now());
    this.landed();
  }
  private moved(gone: boolean): void {
    clearTimeout(this.landTimer);
    if (gone) return clearTimeout(this.standTimer), (this.mapped = this.rock = false), this.zone.reset();
    const byArea = (): void => {
      this.mapped = this.rock = false;
      this.zone.area(this.h.place.get().area, Date.now());
      this.landed();
    };
    if (this.mapped) this.landTimer = setTimeout(byArea, LAND_MS);
    else byArea();
  }
  private landed(): void {
    clearTimeout(this.standTimer);
    const again = this.zone.step(Date.now());
    if (again) this.standTimer = setTimeout(() => this.landed(), again + 5);
    this.heed();
  }
  /** The place, with its land where that has pictures of its own. */
  private inLand(look: Look): Look {
    const { land, seat } = this.zone.now;
    return land !== null && !isInside(look.kind) && isDrawn(land) ? { ...look, land, seat } : look;
  }
  /** The room, the light or what the character can see has changed. */
  private heed(atOnce = false): void {
    const { place, game } = this.h;
    const p = place.get();
    const vit = vitalsState((k) => game.char.vitals.get(k));
    const seen = lookOf(p, vit.light);
    const told = this.inLand(this.rock ? inRock(seen) : seen);
    const at = Date.now();
    if (atOnce) {
      this.settle.jump(told, at);
      if (!this.triedPlace) this.sendPlace();
    } else this.settle.say(told, { weather: vit.weather !== null, blind: ['sleeping', 'stunned', 'incapacitated', 'dying'].includes(vit.position) }, at);
    this.sayUnder();
    this.stepPlace();
  }
  private heardKey = '';
  private sayUnder(): void {
    const look = this.triedPlace ?? this.settle.heard;
    const key = JSON.stringify(look);
    if (key === this.heardKey) return;
    this.heardKey = key;
    this.h.under?.(look);
  }
  private stepPlace(): void {
    clearTimeout(this.placeTimer);
    const { to, again } = this.settle.step(Date.now());
    if (to && !this.triedPlace) this.sendPlace();
    if (again) this.placeTimer = setTimeout(() => this.stepPlace(), again + 5);
  }
  private wasInside = false;
  private sendPlace(): void {
    const look = this.told();
    const inside = isInside(look.kind);
    // In at a door or out of it the sky goes along at once: it has waited for the place already.
    if (this.signals) this.h.post({ t: 'place', look });
    if (this.signals && inside !== this.wasInside) {
      const { weather, fog, light } = this.signals.state();
      if ((weather === null) === inside) this.h.post({ t: 'state', s: { weather, fog, light }, instant: false, settle: true });
    }
    this.wasInside = inside;
  }
  private goTo(look: Look | null): void {
    if (!look && !this.triedPlace) return;
    this.triedPlace = look;
    this.sayUnder();
    this.sendPlace();
  }
  /** A place of `#weather`'s or the demo's, with no weather under a roof and some out of doors. */
  private tryPlace(look: Look, over: Partial<WeatherState> = {}): void {
    const under = isInside(look.kind);
    const now = this.signals?.state().weather ?? null;
    this.tried = { ...this.tried, ...(under ? { weather: null, fog: '' } : now === null ? { weather: ' ' } : {}), ...over };
    this.goTo(look);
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
      const no = this.stand({ ...ALL_SHOWN, life: false });
      if (no) return no;
      this.playPlaces(this.demo!);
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
    const plan = demoPlan({ pace: c.pace }, living ? LIFE_STEPS : c.scene === 'all' ? SHORT_STEPS : DEMO_SCRIPTS[c.scene]);
    const acts = plan.events.flatMap((e) => ('act' in e ? [e.act as LifeAct] : []));
    const shows = { weather: true, scenery: acts.some((a) => 'place' in a), life: acts.some((a) => ('life' in a && isLiving(a.life)) || ('emit' in a && a.emit === 'birds')) };
    const d = (this.demo = { shows, pins: {} as Partial<WeatherState>, pace: plan.pace, timer: undefined as ReturnType<typeof setTimeout> | undefined });
    this.sync();
    if (!this.signals) {
      this.demo = null;
      return NO_ROOM;
    }
    const t0 = Date.now();
    let next = 0;
    const run = (): void => {
      for (let e = plan.events[next]; e && e.t <= Date.now() - t0; e = plan.events[++next]) {
        if ('act' in e) this.act(d, e.act);
        else if ('step' in e) this.h.sys(`${e.step + 1}/${plan.script.length} ${plan.script[e.step]!.title}: ${plan.script[e.step]!.look}`);
        else return void (this.demoOff() && this.h.sys("The demo is over; the weather is the game's again."));
      }
      d.timer = setTimeout(run, plan.events[next]!.t - (Date.now() - t0));
    };
    // (After the answer below.)
    d.timer = setTimeout(run, 0);
    return `Weather demo: about ${clockText(plan.total)}. #weather stop ends it.`;
  }
  /** The app's own sky is there, for a demo or the test and nothing else; or why it cannot be. */
  private stand(shows: Readonly<Shows>): string | null {
    this.held = false;
    this.tried = {};
    this.demo = { shows, pins: {}, pace: 1, timer: undefined };
    this.sync();
    if (this.signals && this.fresh) return this.veil(), null;
    this.demo = null;
    this.sync();
    return this.signals || themeInfo(this.h.settings.get().appearance.bg).light ? '#weather: this is shown on a dark background only (Settings, Appearance).' : NO_ROOM;
  }
  /** What `#weather test` plays on (weather-test/run.ts, core/ui/weather-test.ts). */
  readonly stage: Stage = {
    begin: () => {
      if (this.demo && this.testing && this.signals) return null;
      this.demoOff();
      const no = this.stand(ALL_SHOWN);
      this.testing = !no;
      if (!no) this.h.post({ t: 'only', on: true });
      return no;
    },
    clean: () => {
      const { post } = this.h;
      this.tried = {};
      this.demo!.pins = {};
      this.season(undefined);
      this.triedPlace = UNKNOWN_LOOK;
      this.wasInside = false;
      this.sayUnder();
      post({ t: 'speed', speed: 1 });
      post({ t: 'place', look: UNKNOWN_LOOK, jump: true });
      this.act(this.demo!, { pin: DAY, instant: true });
      post({ t: 'clean' });
    },
    act: (a) => this.demo && this.act(this.demo, a),
    hold: (on) => this.h.post({ t: 'hold', on }),
    end: () => void (this.testing && this.demoOff()),
  };
  private testing = false;
  /** `#weather demo places`: from one place to the next. */
  private playPlaces(d: NonNullable<Weather['demo']>): void {
    let next = 0;
    const run = (): void => {
      const step = PLACES_SHOWN[next++];
      if (!step) return void (this.demoOff() && this.h.sys("The demo is over; the weather is the game's again."));
      const [place, weather, title, look] = step;
      this.h.sys(`${next}/${PLACES_SHOWN.length} ${title}: ${look}`);
      this.tried = Object.assign({}, ...weather.map((w) => TRY[w]!()));
      this.tryPlace(PLACES_TO_TRY[place]!());
      this.signals?.pin((d.pins = this.tried), true);
      d.timer = setTimeout(run, (PLACE_S * 1000) / d.pace);
    };
    // (After the answer to the command.)
    d.timer = setTimeout(run, 0);
  }
  private demo: { shows: Readonly<Shows>; pins: Partial<WeatherState>; pace: number; timer: ReturnType<typeof setTimeout> | undefined } | null = null;
  private act(d: NonNullable<Weather['demo']>, a: LifeAct): void {
    const { post } = this.h;
    const at = (s: number): number => Date.now() + (s * 1000) / d.pace;
    const pin = (p: Partial<WeatherState>, smooth = true): void => this.signals?.pin((d.pins = { ...d.pins, ...p }), smooth);
    if ('life' in a) post({ t: 'life', word: a.life });
    else if ('month' in a) this.season(a.month);
    else if ('sky' in a) post({ t: 'event', name: `sky.${a.sky}` as WeatherEvent });
    else if ('place' in a) {
      const look = PLACES_TO_TRY[a.place]!();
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
    if (this.testing) this.h.post({ t: 'only', on: false });
    this.testing = false;
    [this.tryShows, this.tryBody] = [NONE_SHOWN, false];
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
    if (!this.h.playing() || !this.h.cockpit.inWeather()) return NO_ROOM;
    if (c.what === 'burst') SAMPLE_BURST.forEach((k, i) => setTimeout(() => this.send(k, c.passenger), i * BURST_GAP_MS));
    else this.send(c.what ? sampleNotice(c.what) : SAMPLE_KILLS[RATED[Math.floor(Math.random() * RATED.length)]!][0]!, c.passenger);
    return this.h.own.get(this.h.settings.get().weather).balloons ? 'A balloon is on its way.' : 'Balloons are off in Settings, Weather; this one flies anyway.';
  }
  private said(k: string): string | null {
    const v = this.h.game.char.statusVars.get(k);
    return typeof v === 'string' ? v : null;
  }
  private send(notice: Notice, passenger: PassengerId = passengerOf(this.said('race'), this.said('subrace'))): void {
    const { h } = this;
    const at = h.cockpit.inWeather();
    const geom = h.playing() ? this.measure(h.settings.get()) : null;
    if (!at || !geom) return;
    // (Without the weather nobody has told the thread the layout.)
    if (!this.signals) this.geom = geom;
    h.post({ t: 'balloon', notice, passenger, sky: skyModeOf((this.signals ?? this.hear()).state()), dpr: at.cell.dpr, ...(this.signals ? {} : { geom }) });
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

  private readonly vitals = (): ReturnType<typeof vitalsState> => vitalsState((k) => this.h.game.char.vitals.get(k));
  /** The weather as the game has told it up to now; `to` hears of what comes. */
  private hear(to: ConstructorParameters<typeof WeatherSignals>[0] = { setState: () => {}, emit: () => {} }): WeatherSignals {
    const { game } = this.h;
    const signals = new WeatherSignals(
      to,
      this.vitals(),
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
    return signals;
  }

  private begin(): WeatherSignals {
    const { bus, game, post } = this.h;
    let told = false;
    const signals = this.hear({
      setState: (s, o) => told && post({ t: 'state', s, instant: !!o?.instant, settle: !!o?.settle }),
      // (Thunder, a gust, a spell: of the sky.)
      emit: (name, data) => told && this.sky && post({ t: 'event', name, data }),
    });
    const unset = game.clock.state.precision === 'unset';
    this.unsure = !this.waited && !this.heardHour && !(unset && heardSky().clock);
    [this.waited, this.begun, this.epoch] = [true, Date.now(), game.clock.state.epoch];
    if (this.unsure) this.sureIn(unset ? HOUR_MS : KNOWN_MS);
    this.heed(true);
    // (What it said so far is in its state, which the start of the engine takes along.)
    told = true;
    const timer = setInterval(() => signals.almanac(game.clock.state, Date.now()), ALMANAC_MS);
    let lines = 0;
    let telling: ReturnType<typeof setTimeout> | undefined;
    let read = '';
    let readFor: unknown = null;
    const reading = setInterval(() => {
      if (!this.sky) return void (read = '');
      const no = `${this.h.cockpit.drawn} ${this.fresh}`;
      if (!this.fresh || (no === read && readFor === this.geom)) return;
      [read, readFor] = [no, this.geom];
      post({ t: 'words', at: this.h.cockpit.words() });
    }, WORDS_MS);
    this.stop = [
      () => clearInterval(timer),
      () => clearTimeout(this.hourTimer),
      () => clearTimeout(telling),
      () => clearInterval(reading),
      this.h.place.subscribe(() => this.tellWorld()),
      bus.on('text.line', () => {
        lines++;
        if (!this.fresh || !this.sky) return;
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
          signals.vitals(this.vitals());
          this.heed();
        } else if (part === 'group') signals.bashed(game.group.selfBashed);
        else if (part === 'clock') {
          const was = signals.state().clock;
          signals.almanac(game.clock.state, Date.now(), true);
          this.hour(was !== signals.state().clock);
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
  /** No sky and nothing of the character's; `all`: the game view is gone, and the balloons with it. */
  private end(all = false): void {
    const on = !!this.signals;
    for (const f of this.stop.splice(0)) f();
    this.signals = null;
    this.unsure = false;
    this.veil();
    if (on || (all && this.geom)) this.h.post(all ? { t: 'off', all } : { t: 'off' });
    if (all) this.geom = null;
    if (!on) return;
    if (this.demo) {
      clearTimeout(this.demo.timer);
      this.demo = null;
      this.h.sys('The demo is over: the weather is not shown now.');
    }
    this.untry();
  }

  /** src/weather/geometry.ts `measureGeometry`; null while there is no layout. */
  private measure(s: Readonly<Settings>): Geometry | null {
    const at = this.h.cockpit.inWeather();
    if (!at) return null;
    const { W, H, out, panes, cell } = at;
    const { size } = s.appearance;
    return { W, H, dpr: 1, out, panes, protect: { ...protectFor(W, out.y + out.h, cell.h, size), left: NO_BLOOD }, cell: { w: cell.w, h: cell.h, size, font: `${size}px Hack` } };
  }
}
