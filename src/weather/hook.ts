// The app's one hook into the weather effects (stage 28 D, ADR 0091). This
// file is in the main bundle and stays tiny: it follows Settings → Weather's
// three switches, none under another (stage 109, ADR 0217: Weather,
// Character effects, Balloons) and, only while one of them is on,
// dynamically imports the controller (engine, bridge, worker, balloons,
// CSS), which is a separate chunk. All off destroys it: worker terminated,
// canvases and `data-weather` removed, every listener gone.

import type { Bus } from '../core/bus';
import type { GameState } from '../gmcp/state';
import type { Cockpit } from '../layout/cockpit';
import type { RunEvent } from '../runs/events';
import type { Settings, SettingsStore, WeatherSettings } from '../settings';
import type { Balloons } from './balloons/notices';
import type { ControllerHost, WeatherController } from './controller';
import { weatherAvailable } from './support';

export { weatherAvailable };

export interface WeatherHookDeps {
  bus: Bus;
  game: GameState;
  cockpit: Cockpit;
  settings: SettingsStore;
  /** Wall clock in ms (tests). */
  now?: () => number;
  /** A one-line notice for the user (not supported, failed). */
  notify?: (text: string) => void;
  /** The run's kills for the balloon notices (stage 69, ADR 0159); absent: no balloons from kills. */
  runs?: WeatherRuns;
}

/** What the balloon notices read of the run (src/runs/events.ts, src/runs/live.ts). */
export interface WeatherRuns {
  /** Every run event as it is derived (the 500 ms kill fold done). */
  subscribe(fn: (e: RunEvent) => void): () => void;
  /** The live run's events so far, the newest included while `subscribe` calls back. */
  live(): readonly RunEvent[];
  /** The run's chain: the earlier runs' events from the store, then the live run's. Asked for at `run_start`, so it must wait until the run is stored (`LiveRuns.storedChainEvents`). */
  chain(): Promise<RunEvent[]>;
}

export interface WeatherHook {
  /** What runs of the effects, or null (all off, loading, unsupported). */
  readonly controller: WeatherController | null;
  /** Resolves once the current on/off state has been applied (the chunk loaded). */
  settled(): Promise<WeatherController | null>;
  /** The balloon notices whatever the switches say (`#weather balloon`), until those shown are gone; null where they cannot fly. */
  balloons(): Promise<Balloons | null>;
  /**
   * `#weather …`, the trial's client command (`demo`, `stop`): runs
   * in its own lazy chunk (demo.ts); `say` prints a line for the user.
   */
  command(args: string, say: (text: string) => void): Promise<void>;
  /** True after `dispose`. */
  readonly disposed: boolean;
  dispose(): void;
}

/** The engine draws the weather, the character effects or both. */
const engineOn = (w: Readonly<WeatherSettings>): boolean => w.enabled || w.body;

export function installWeather(d: WeatherHookDeps): WeatherHook {
  let ctl: WeatherController | null = null;
  let loading: Promise<void> | null = null;
  let disposed = false;
  /** The engine cannot run here, or broke: not tried again until one of its switches is turned on. The balloons do without it. */
  let failed = false;
  /** The controller's chunk did not load: not tried again until a switch is turned on. */
  let missing = false;
  /** `#weather balloon`, the demo: balloons with their switch off, until those asked for are gone. */
  let asked = false;
  const weather = (): WeatherSettings => d.settings.get().weather;
  const wantsEngine = (): boolean => !failed && engineOn(weather());
  // (The phone's layout has no balloons, ADR 0159.)
  const wantsBalloons = (): boolean => (asked || weather().balloons) && !d.cockpit.isPhoneGame;
  const wanted = (): boolean => !disposed && !missing && (wantsEngine() || wantsBalloons());

  const fail = (text: string): void => {
    failed = true;
    d.notify?.(text);
  };
  const host: ControllerHost = {
    wantsEngine,
    wantsBalloons,
    ask(on) {
      if (asked === on || disposed) return;
      asked = on;
      apply();
    },
    engineFailed(msg) {
      fail(msg === null ? 'Weather effects could not start in this browser.' : `Weather effects stopped: ${msg}`);
      apply();
    },
  };

  const apply = (): void => {
    if (!disposed && wantsEngine() && !weatherAvailable()) fail('Weather effects need a browser that can draw in a worker (OffscreenCanvas); they stay off.');
    if (!wanted()) {
      const old = ctl;
      ctl = null;
      old?.destroy();
      return;
    }
    if (ctl) {
      ctl.sync();
      return;
    }
    // (What is wanted when the chunk has come is what counts: the switches may flip while it loads.)
    loading ??= import('./controller')
      .then((m) => {
        loading = null;
        if (!wanted() || ctl) return;
        ctl = m.startWeather(d, host);
        ctl.sync();
      })
      .catch((err: unknown) => {
        loading = null;
        missing = true;
        console.warn('weather: the module could not be loaded', err);
      });
  };

  const unsub = d.settings.subscribe((next: Readonly<Settings>, prev: Readonly<Settings>) => {
    const w = next.weather, was = prev.weather;
    const on = (k: 'enabled' | 'body' | 'balloons'): boolean => w[k] && !was[k];
    if (w.enabled === was.enabled && w.body === was.body && w.balloons === was.balloons) return;
    if (on('enabled') || on('body') || !engineOn(w)) failed = false;
    if (on('enabled') || on('body') || on('balloons')) missing = false;
    if (was.balloons && !w.balloons) asked = false;
    apply();
  });
  apply();

  const hook: WeatherHook = {
    get controller() {
      return ctl;
    },
    async settled() {
      while (loading) await loading;
      return ctl;
    },
    async balloons() {
      host.ask(true);
      const c = await hook.settled();
      if (!c) host.ask(false);
      return c?.balloons(true) ?? null;
    },
    async command(args, say) {
      if (disposed) return;
      try {
        const m = await import('./demo');
        if (!disposed) await m.weatherCommand(hook, d, args, say);
      } catch (err) {
        say(`#weather failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    get disposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsub();
      ctl?.destroy();
      ctl = null;
    },
  };
  return hook;
}
