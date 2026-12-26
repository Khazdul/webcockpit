// The running weather effects (stage 28 C/D, ADR 0091): the engine
// (index.ts) plus the signal bridge (signals.ts), wired to the app. Loaded
// lazily by hook.ts only while one of Settings → Weather's three switches
// is on; `destroy` undoes everything (worker terminated, canvases and
// listeners gone).
//
// The switches are independent (stage 109, ADR 0217): the engine runs for
// Weather and for Character effects, with the categories of those that are
// on; the balloons run with or without it. `sync` starts and stops each by
// what the hook says is wanted, and never touches the other. The bridge
// runs with either: the balloons' sky (`skyModeOf`) is the game's too.
//
// Hot path: the bus handlers only forward. `gmcp` looks at the first
// character of the package before anything else; `text.line` costs a scan
// of the line's XML spans and, without a weather span, one char compare.
// Char.Vitals are read from the character model on its change event (it
// has already merged the delta).
//
// Balloon notices (stage 69, ADR 0159): while Balloons is on (or `#weather
// balloon` / the demo has asked for one: `balloons(true)`, until it is
// gone), the balloons' own lazy chunk (balloons/notices.ts) runs;
// switching Balloons off unloads it, and so does `destroy`. Desktop only
// (owner, round 2): in the phone's layout (phone or tablet) the chunk is
// never loaded, forced or not.

import { measureGeometry } from './geometry';
import type { WeatherHookDeps } from './hook';
import { CANVAS_RATIO, createWeather, type Weather, type WeatherHost } from './index';
import type { Categories, WeatherState } from './protocol';
import { ALMANAC_MS, WeatherSignals, vitalsState } from './signals';
import type { Settings } from '../settings';
import type { Balloons } from './balloons/notices';
import { passengerOf } from './balloons/passenger';
import type { SkyMode } from './balloons/rig';
import { gmcpKey } from '../core/types';

/** What the hook tells the controller, and hears from it. */
export interface ControllerHost {
  /** Weather or Character effects is on, and the engine has not failed. */
  wantsEngine(): boolean;
  /** Balloons is on or asked for (`ask`), and there is room for them (not the phone's layout). */
  wantsBalloons(): boolean;
  /** Balloons asked for with their switch off; false: those are gone. */
  ask(on: boolean): void;
  /** The engine broke (why), or could not start (null): it is gone, the balloons are not. */
  engineFailed(message: string | null): void;
}

export interface WeatherController {
  /** The engine; null while neither Weather nor Character effects is on (balloons alone), or it failed. */
  readonly engine: Weather | null;
  /** Starts and stops the engine and the balloons by what is wanted now (hook.ts, after a change of a switch). */
  sync(): void;
  /** Bench / dev / demo: values that win over the game's (applied at once, or `smooth`: eased); null releases. */
  pin(p: Partial<WeatherState> | null, opts?: { smooth?: boolean }): void;
  /** The state the bridge last derived (pins included). */
  state(): WeatherState;
  /**
   * The balloon notices once loaded, or null (Balloons off, loading failed).
   * `force`: load them even with the Balloons switch off (`#weather balloon`,
   * the demo), until those then shown are gone. The game's own notices
   * fly with the switch on only.
   */
  balloons(force?: boolean): Promise<Balloons | null>;
  destroy(): void;
}

/** What the engine draws: the weather's categories while Weather is on, and the character effects by themselves. */
export function categoriesOf(s: Readonly<Settings>): Categories {
  const w = s.weather, on = w.enabled;
  return { sky: on && w.sky, daySky: on && w.daySky, precipitation: on && w.precipitation, lightning: on && w.lightning, fog: on && w.fog, darkness: on && w.darkness, body: w.body };
}

/**
 * The sky behind the balloons (stage 75; the rig's data-sky: the glow's
 * strength and the night's pen halo), from the weather state: night after
 * dark; by day overcast under clouds, rain or snow; dusk in the day's
 * first and last tenth (the sun low); else day.
 */
export function skyModeOf(s: Pick<WeatherState, 'clock' | 'weather' | 'sunU'>): SkyMode {
  if (s.clock === 'night') return 'night';
  if (s.weather === '~' || s.weather === "'" || s.weather === '"' || s.weather === '*') return 'overcast';
  if (s.sunU >= 0 && (s.sunU < 0.1 || s.sunU > 0.9)) return 'dusk';
  return 'day';
}

/** Settings are cloned on every change: compare the (small) sections by value. */
const sameJson = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** How often balloons that were asked for are looked after, ms: gone, they are unloaded. */
export const ASKED_MS = 10_000;

/** The bridge at once; the engine and the balloons with the first `sync`. */
export function startWeather(d: WeatherHookDeps, host: ControllerHost): WeatherController {
  const { bus, game, cockpit, settings } = d;
  const now = d.now ?? Date.now;
  let engine: Weather | null = null;
  const sink = {
    setState: (p: Partial<WeatherState>, o?: { instant?: boolean; settle?: boolean }) => engine?.setState(p, o),
    emit: (e: Parameters<Weather['emit']>[0], data?: unknown) => engine?.emit(e, data),
  };
  const charVitals = game.char.vitals;
  const signals = new WeatherSignals(sink, vitalsState((k) => charVitals.get(k)), game.clock.state, now(), now);
  signals.character(game.char.name);
  signals.bashed(game.group.selfBashed);
  const unsubs: Array<() => void> = [];
  let destroyed = false;
  const page: WeatherHost = { root: cockpit.el, game: cockpit.gameEl, onLayout: (fn) => cockpit.onLayout(fn), syncHoles: () => cockpit.syncHoles(), docks: () => cockpit.docksForWeather() };
  const stopEngine = (): void => {
    const old = engine;
    engine = null;
    old?.destroy();
  };
  const syncEngine = (): void => {
    if (destroyed || !host.wantsEngine()) {
      stopEngine();
      return;
    }
    if (engine) return;
    let mine: Weather | null = null;
    try {
      mine = createWeather(page, {
        state: signals.state(),
        categories: categoriesOf(settings.get()),
        onError: (m) => {
          if (engine !== mine) return;
          stopEngine();
          host.engineFailed(m);
        },
      });
    } catch (err) {
      console.warn('weather: the engine could not start', err);
    }
    engine = mine;
    if (!mine) host.engineFailed(null);
  };

  unsubs.push(
    bus.on('gmcp', (m) => {
      // Event.* only (Char.Vitals and Group.* come through the game models below).
      if (m.pkg.charCodeAt(0) !== 69 && m.pkg.charCodeAt(0) !== 101) return;
      signals.gmcp(gmcpKey(m), m.data);
    }),
    bus.on('text.line', (line) => signals.line(line)),
    game.subscribe((part) => {
      if (part === 'char') {
        // a new connection or character ends a storm window (ADR 0094)
        signals.character(game.char.name);
        signals.vitals(vitalsState((k) => charVitals.get(k)));
      }
      else if (part === 'group') signals.bashed(game.group.selfBashed);
      else if (part === 'clock') signals.almanac(game.clock.state, now(), true);
    }),
    settings.subscribe((next, prev) => {
      if (!sameJson(next.weather, prev.weather)) engine?.setCategories(categoriesOf(next));
      if (!sameJson(next.appearance, prev.appearance) || !sameJson(next.panes, prev.panes)) engine?.refresh();
    }),
  );
  // ---- balloon notices (their own lazy chunk)
  let balloons: Balloons | null = null;
  let balloonsLoading: Promise<Balloons | null> | null = null;
  let askedTimer: ReturnType<typeof setInterval> | null = null;
  const wantBalloons = (): boolean => !destroyed && host.wantsBalloons();
  /** Those asked for with the switch off are gone: nothing of the balloons stays. */
  const whenGone = (): void => {
    askedTimer ??= setInterval(() => {
      const b = balloons;
      if (balloonsLoading) return;
      void Promise.resolve(b?.idle()).then(() => {
        if (askedTimer === null || b !== balloons || b?.list().length) return;
        clearInterval(askedTimer);
        askedTimer = null;
        host.ask(false);
      });
    }, ASKED_MS);
  };
  const syncBalloons = (): Promise<Balloons | null> => {
    if (!wantBalloons()) {
      balloons?.destroy();
      balloons = null;
      return Promise.resolve(null);
    }
    if (balloons) return Promise.resolve(balloons);
    balloonsLoading ??= import('./balloons/notices')
      .then((m) => {
        balloonsLoading = null;
        if (!wantBalloons()) return null;
        const status = game.char.statusVars;
        const text = (k: string): string | null => {
          const v = status.get(k);
          return typeof v === 'string' ? v : null;
        };
        balloons ??= m.startNotices({
          root: cockpit.el,
          // the engine's last measured, or (no engine) measured for this balloon: once, as it goes up
          geometry: () => engine?.geometry() ?? measureGeometry(page, CANVAS_RATIO),
          on: () => settings.get().weather.balloons,
          // read per balloon: a new login is picked up without a reload
          passenger: () => passengerOf(text('race'), text('subrace')),
          sky: () => skyModeOf(signals.state()),
          ...(d.runs ? { runs: d.runs } : {}),
        });
        return balloons;
      })
      .catch((err: unknown) => {
        balloonsLoading = null;
        console.warn('weather: the balloons could not be loaded', err);
        return null;
      });
    return balloonsLoading;
  };
  unsubs.push(
    () => {
      if (askedTimer !== null) clearInterval(askedTimer);
      askedTimer = null;
      balloons?.destroy();
      balloons = null;
    },
  );

  const almanacTimer = setInterval(() => signals.almanac(game.clock.state, now()), ALMANAC_MS);
  unsubs.push(() => clearInterval(almanacTimer));

  const api: WeatherController = {
    get engine() {
      return engine;
    },
    sync() {
      syncEngine();
      void syncBalloons();
    },
    pin: (p, o) => signals.pin(p, !!o?.smooth),
    state: () => signals.state(),
    balloons(force) {
      if (force && !destroyed && !cockpit.isPhoneGame) {
        host.ask(true);
        whenGone();
      }
      return syncBalloons();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const u of unsubs.splice(0)) u();
      stopEngine();
    },
  };
  return api;
}
