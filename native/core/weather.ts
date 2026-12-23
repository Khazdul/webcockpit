// The weather of the game view (src/weather/controller.ts and index.ts,
// without a page): the game's signals and the layout go to the weather's own
// thread (core/sky.ts, app/src/sky.rs), which draws what lies behind the
// text and over the panes. Nothing here waits for it.

import type { Bus } from '../../src/core/bus';
import { gmcpKey } from '../../src/core/types';
import type { GameState } from '../../src/gmcp/state';
import type { SettingsStore } from '../../src/settings/store';
import type { Settings } from '../../src/settings/types';
import { geometryDiff, protectFor } from '../../src/weather/geometry';
import type { Categories, Geometry, WeatherEvent, WeatherState } from '../../src/weather/protocol';
import { ALMANAC_MS, WeatherSignals, vitalsState } from '../../src/weather/signals';
import { BURST_GAP_MS, SAMPLE_BURST, type Face, type Notice, SAMPLE_KILLS, noticeOf, raterFor, sampleNotice } from '../../src/weather/balloons/feed';
import { type PassengerId, passengerOf } from '../../src/weather/balloons/passenger';
import { skyModeOf } from '../../src/weather/controller';
import { BALLOON_WORDS, parseWeatherCommand } from '../../src/weather/demo-script';
import type { WeatherRuns } from '../../src/weather/hook';
import type { RunEvent } from '../../src/runs/events';
import { KillRater } from '../../src/runs/kill-rating';
import type { Cockpit } from './cockpit';
import type { ToSky } from './sky';

export interface WeatherHost {
  bus: Bus;
  game: GameState;
  settings: SettingsStore;
  cockpit: Cockpit;
  /** The game view is there, not the start page. */
  playing(): boolean;
  post(m: ToSky): void;
  /** The run's kills, for the balloons. */
  runs: WeatherRuns;
}

const categoriesOf = ({ weather: w }: Readonly<Settings>): Categories => ({ sky: w.sky, daySky: w.daySky, precipitation: w.precipitation, lightning: w.lightning, fog: w.fog, darkness: w.darkness, body: w.body });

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
/** And what it can let happen once. */
const EVENTS: readonly WeatherEvent[] = ['strike', 'gust', 'birds', 'glimpse', 'shoot', 'insect', 'darkness.start', 'darkness.end'];

const RATED: readonly Face[] = ['poor', 'meh', 'good', 'great', 'superb'];
const NO_RATER = new KillRater();
const isKill = (e: RunEvent): boolean => e.type === 'kill' || e.type === 'pkill';

export class Weather {
  private signals: WeatherSignals | null = null;
  private stop: (() => void)[] = [];
  private geom: Geometry | null = null;
  private look = '';
  private cats = '';

  constructor(private readonly h: WeatherHost) {}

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
    const cats = categoriesOf(s);
    const [look, kinds] = [JSON.stringify(theme), JSON.stringify(cats)];
    if (!this.signals) {
      this.signals = this.begin();
      h.post({ t: 'init', geom, theme, cats, state: this.signals.state(), moonSpeed: 1 });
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
    if (/^balloon\b/i.test(args)) return this.balloon(args);
    const words = args.toLowerCase().split(/\s+/).filter(Boolean);
    const known = ['off', ...Object.keys(TRY), ...EVENTS];
    const odd = words.find((w) => !known.includes(w));
    if (odd) return `#weather: ${known.join(', ')}; several at once, or nothing for the game's own. A balloon: #weather balloon [as ${'<passenger>'}] [${BALLOON_WORDS.join('|')}].`;
    this.held = words[0] === 'off';
    this.sync();
    if (this.held) return 'No weather until #weather.';
    if (!this.signals) return '#weather: Weather effects are off (Settings, Weather effects).';
    if (!words.length) {
      this.signals.pin(null, true);
      this.tried = {};
      return "The weather is the game's again.";
    }
    const pins = words.filter((w) => w in TRY);
    this.tried = Object.assign(this.tried, ...pins.map((w) => TRY[w]!()));
    if (pins.length) this.signals.pin(this.tried, false);
    for (const w of words) if (!(w in TRY)) this.h.post({ t: 'event', name: w as WeatherEvent });
    return `Trying ${words.join(', ')}; #weather alone gives the game's back.`;
  }
  private tried: Partial<WeatherState> = {};
  /** `#weather balloon …`, as the web has it; it flies with Balloons off too. */
  private balloon(args: string): string {
    const c = parseWeatherCommand(args);
    if (c.kind === 'balloon-race') {
      const [race, sub] = [this.said('race'), this.said('subrace')];
      return `Balloons: ${race || sub ? `race "${race ?? ''}", subrace "${sub ?? ''}"` : 'no race yet'}; the passenger is the ${passengerOf(race, sub)}.`;
    }
    if (c.kind !== 'balloon') return `#weather balloon [as ${'<passenger>'}] [${BALLOON_WORDS.join('|')}], or #weather balloon race.`;
    if (!this.signals) return '#weather: Weather effects are off (Settings, Weather effects).';
    if (c.what === 'burst') SAMPLE_BURST.forEach((k, i) => setTimeout(() => this.send(k, c.passenger), i * BURST_GAP_MS));
    else this.send(c.what ? sampleNotice(c.what) : SAMPLE_KILLS[RATED[Math.floor(Math.random() * RATED.length)]!][0]!, c.passenger);
    return this.h.settings.get().weather.balloons ? 'A balloon is on its way.' : 'Balloons are off in Settings, Weather effects; this one flies anyway.';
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
    // (What it said so far is in its state, which the start of the engine takes along.)
    told = true;
    const timer = setInterval(() => signals.almanac(game.clock.state, Date.now()), ALMANAC_MS);
    this.stop = [
      () => clearInterval(timer),
      bus.on('gmcp', (m) => {
        const c = m.pkg.charCodeAt(0);
        if (c === 69 || c === 101) signals.gmcp(gmcpKey(m), m.data);
      }),
      bus.on('text.line', (line) => signals.line(line)),
      game.subscribe((part) => {
        if (part === 'char') {
          signals.character(game.char.name);
          signals.vitals(vitals());
        } else if (part === 'group') signals.bashed(game.group.selfBashed);
        else if (part === 'clock') signals.almanac(game.clock.state, Date.now(), true);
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
    this.leave();
    this.tried = {};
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
