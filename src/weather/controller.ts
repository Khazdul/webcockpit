// The running weather effects (stage 28 C/D, ADR 0091): the engine
// (index.ts) plus the signal bridge (signals.ts), wired to the app. Loaded
// lazily by hook.ts only while Options → Weather effects is on; `destroy`
// undoes everything (worker terminated, canvases and listeners gone).
//
// Hot path: the bus handlers only forward. `gmcp` looks at the first
// character of the package before anything else; `text.line` costs a scan
// of the line's XML spans and, without a weather span, one char compare.
// Char.Vitals are read from the character model on its change event (it
// has already merged the delta).
//
// Balloon notices (stage 69, ADR 0159): while Weather effects → Balloons is
// on (or `#weather balloon` / the demo asks for one: `balloons(true)`), the
// balloons' own lazy chunk (balloons/notices.ts) runs beside the engine;
// switching Balloons off unloads it, and so does `destroy`. Desktop only
// (owner, round 2): in the phone's layout (phone or tablet) the chunk is
// never loaded, forced or not.

import type { WeatherHookDeps } from './hook';
import { createWeather, type Weather } from './index';
import type { Categories, WeatherState } from './protocol';
import { ALMANAC_MS, WeatherSignals, vitalsState } from './signals';
import type { Settings } from '../settings';
import type { Balloons } from './balloons/notices';
import { passengerOf } from './balloons/passenger';
import type { SkyMode } from './balloons/rig';
import { gmcpKey } from '../core/types';

export interface WeatherController {
  readonly engine: Weather;
  /** Bench / dev / demo: values that win over the game's (applied at once, or `smooth`: eased); null releases. */
  pin(p: Partial<WeatherState> | null, opts?: { smooth?: boolean }): void;
  /** The state the bridge last derived (pins included). */
  state(): WeatherState;
  /**
   * The balloon notices once loaded, or null (Balloons off, loading failed).
   * `force`: load them even with the Balloons switch off (`#weather balloon`,
   * the demo), until the switch is turned off or the effects end.
   */
  balloons(force?: boolean): Promise<Balloons | null>;
  destroy(): void;
}

export function categoriesOf(s: Readonly<Settings>): Categories {
  const w = s.weather;
  return { sky: w.sky, daySky: w.daySky, precipitation: w.precipitation, lightning: w.lightning, fog: w.fog, darkness: w.darkness, body: w.body };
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

/** Starts the effects; null where the browser cannot run them. */
export function startWeather(d: WeatherHookDeps, onError?: (message: string) => void): WeatherController | null {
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
  engine = createWeather(
    { root: cockpit.el, game: cockpit.gameEl, onLayout: (fn) => cockpit.onLayout(fn), syncHoles: () => cockpit.syncHoles(), docks: () => cockpit.docksForWeather() },
    {
      state: signals.state(),
      categories: categoriesOf(settings.get()),
      onError: (m) => {
        api.destroy();
        onError?.(m);
      },
    },
  );
  if (!engine) return null;
  const w = engine;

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
      if (!sameJson(next.weather, prev.weather)) w.setCategories(categoriesOf(next));
      if (!sameJson(next.appearance, prev.appearance) || !sameJson(next.panes, prev.panes)) w.refresh();
    }),
  );
  // ---- balloon notices (their own lazy chunk)
  let balloons: Balloons | null = null;
  let balloonsLoading: Promise<Balloons | null> | null = null;
  let forced = false;
  const wantBalloons = (): boolean => !destroyed && !cockpit.isPhoneGame && (forced || settings.get().weather.balloons);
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
          geometry: () => w.geometry(),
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
    settings.subscribe((next, prev) => {
      if (next.weather.balloons === prev.weather.balloons) return;
      if (!next.weather.balloons) forced = false;
      void syncBalloons();
    }),
    () => {
      balloons?.destroy();
      balloons = null;
    },
  );
  void syncBalloons();

  const almanacTimer = setInterval(() => signals.almanac(game.clock.state, now()), ALMANAC_MS);
  unsubs.push(() => clearInterval(almanacTimer));

  const api: WeatherController = {
    engine: w,
    pin: (p, o) => signals.pin(p, !!o?.smooth),
    state: () => signals.state(),
    balloons(force) {
      if (force && !destroyed) forced = true;
      return syncBalloons();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const u of unsubs.splice(0)) u();
      w.destroy();
    },
  };
  return api;
}
