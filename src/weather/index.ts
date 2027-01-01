// Weather effects, main thread (stage 28, ADR 0091). Import this module
// lazily (`await import('./weather')`) and only when the feature is on: it
// pulls in its CSS and starts a worker.
//
// `createWeather(host)` puts two pairs of canvases into the cockpit (back:
// behind text and docked panes; front: above everything): one pair is
// transferred to the weather worker (the placeholders), the other is the
// page's own, on which the worker's frames are drawn while the sky is quiet
// (ADR 0194, `page-frames.ts`); only one pair is shown at a time. That page
// path is Gecko's only (`weatherPagePath`): in every other engine the
// page's pair stays hidden and unused, and the worker draws on the
// placeholders always. It keeps the worker's view of the layout current:
//
// - layout geometry (cockpit size, pane frames, the game pane, cell size)
//   is measured on layout changes only (ResizeObserver, the cockpit's
//   relayout hook, window resize/zoom) and posted only when it differs;
// - the page being hidden pauses the worker;
// - floating panes are see-through (`data-weather-see`): what lies under
//   them (game text, docked panes, lower floats) is clipped out
//   (src/layout/float-holes.ts, owned by the cockpit: `host.syncHoles`
//   after `data-weather` comes or goes), so the back layer itself shows
//   through them.
// The only per-frame work on the main thread is the page path's (Gecko): one
// drawImage per layer of a quiet sky's frame (a few a second).
//
// The API is what the signal bridge (stage 28 C) and Options (D) call.

import './weather.css';
import { geometryDiff, measureGeometry } from './geometry';
import { PageFrames } from './page-frames';
import { glassBlurCheap, weatherAvailable, weatherPagePath } from './support';
import {
  ALL_CATEGORIES,
  type Categories,
  DEFAULT_STATE,
  type FrameStats,
  type Geometry,
  type MainToWorker,
  type PaneGeom,
  type ThemeColors,
  type WeatherEvent,
  type WeatherState,
  type WorkerToMain,
} from './protocol';

export type { Categories, FrameStats, Geometry, ThemeColors, WeatherEvent, WeatherState } from './protocol';

export interface WeatherHost {
  /** The element the canvases cover (the cockpit, `.wc-cockpit`). */
  root: HTMLElement;
  /** The game pane container (`.wc-game`). */
  game: HTMLElement;
  /** The cockpit's relayout hook (Cockpit.onLayout). */
  onLayout?: (fn: () => void) => () => void;
  /**
   * Recuts the holes under floating panes (Cockpit.syncHoles,
   * src/layout/float-holes.ts): called when the weather marks or unmarks
   * the root `data-weather`, which changes them, and before each measure.
   */
  syncHoles?: () => void;
  /**
   * The shown docks for the scene (Cockpit.docksForWeather, ADR 0178): one
   * entry each, with `rims`, as of the last layout (measureGeometry).
   */
  docks?: () => readonly PaneGeom[];
}

export interface WeatherOptions {
  state?: Partial<WeatherState>;
  categories?: Partial<Categories>;
  /** Default: the root's `--term-bg` / `--term-fg`. */
  theme?: ThemeColors;
  /** Moon crossing speed (1 = game pace; the prototype demo ran at 600 / 90). */
  moonSpeed?: number;
  /** Called once if the worker fails (the effects are then off). */
  onError?: (message: string) => void;
}

export interface Weather {
  /** Raw game values (weather, fog, light dwell 3 s); `instant` skips dwell and easing, `settle` only the dwell. */
  setState(partial: Partial<WeatherState>, opts?: { instant?: boolean; settle?: boolean }): void;
  /** Sun / moon / darkness events, 'strike' (lightning), 'gust' (snow test). */
  emit(event: WeatherEvent, data?: unknown): void;
  /** Overrides the measured geometry (tests); normally automatic. */
  setGeometry(geom: Geometry): void;
  setTheme(theme: ThemeColors): void;
  /** Re-reads the theme colours and re-measures the layout in the next frame (after a settings change). */
  refresh(): void;
  setCategories(cats: Partial<Categories>): void;
  setMoonSpeed(speed: number): void;
  /** A dev time scale (`__weather.setSpeed`; 1 = the game's pace, the demo too): sunrise and sunset, the day ↔ night change, cloud cover, fog, rain and snow build-up, blood drying. */
  setSpeed(speed: number): void;
  /** Worker frame times (ms). */
  /** `reset`: the frame times after this call start afresh (a bench's measuring window); `trace`: with `FrameStats.trace`. */
  stats(opts?: { reset?: boolean; trace?: boolean }): Promise<FrameStats>;
  /** The layout geometry last posted to the worker (what it knows of the panes: frames, tints, clear). */
  geometry(): Geometry;
  /** Resolves on the first drawn frame (rejects if the worker fails first). */
  readonly ready: Promise<void>;
  destroy(): void;
}

/** True where a worker can draw on a transferred canvas. */
export function weatherSupported(): boolean {
  return weatherAvailable();
}

/** The terminal colours of `el` (its `--term-bg` / `--term-fg`). */
export function themeOf(el: HTMLElement): ThemeColors {
  const cs = getComputedStyle(el);
  return {
    bg: cs.getPropertyValue('--term-bg').trim() || '#000000',
    fg: cs.getPropertyValue('--term-fg').trim() || '#c0c0c0',
  };
}

/**
 * The canvases' device pixel ratio: always 1 (owner feedback 4, "Heat"). On
 * a HiDPI screen the browser stretches them; soft skies, fog and 1 px rain
 * look the same, and ratio 2 costs four times the pixels on every frame
 * (Firefox draws worker canvases on the CPU: 35–120 ms per frame at ratio 2,
 * stage 28 E).
 */
export const CANVAS_RATIO = 1;

/** Starts the effects on `host`; null when the browser cannot run them. */
export function createWeather(host: WeatherHost, opts: WeatherOptions = {}): Weather | null {
  if (!weatherSupported()) return null;
  const { root } = host;
  const doc = root.ownerDocument;
  const mk = (cls: string): HTMLCanvasElement => {
    const c = doc.createElement('canvas');
    c.className = cls;
    c.setAttribute('aria-hidden', 'true');
    return c;
  };
  // The page's pair (2d, the page path) and the placeholders (transferred to the worker), ADR 0194.
  const backEl = mk('wc-weather-layer wc-weather-back');
  const frontEl = mk('wc-weather-layer wc-weather-front');
  const phBackEl = mk('wc-weather-ph wc-weather-ph-back');
  const phFrontEl = mk('wc-weather-ph wc-weather-ph-front');
  let back: OffscreenCanvas, front: OffscreenCanvas;
  try {
    back = phBackEl.transferControlToOffscreen();
    front = phFrontEl.transferControlToOffscreen();
  } catch {
    return null;
  }
  // The page path is Gecko's only (`weatherPagePath`): elsewhere the page's pair gets no context and is never shown.
  const pageFrames = weatherPagePath() ? new PageFrames({ back: backEl, front: frontEl }, { back: phBackEl, front: phFrontEl }, () => post({ t: 'redraw' })) : null;
  // Not Gecko, or without 2d contexts on the page (never seen): the placeholders only, as before ADR 0194.
  const pagePath = !!pageFrames?.usable;
  if (!pagePath) {
    backEl.hidden = frontEl.hidden = true;
    phBackEl.hidden = phFrontEl.hidden = false;
  }
  // The back pairs first (the placeholder's before the page's: the balloons' sky goes after the page's back,
  // balloons.ts, so over both); the fronts last.
  root.prepend(backEl);
  root.prepend(phBackEl);
  root.append(frontEl);
  root.append(phFrontEl);

  const worker = new Worker(new URL('./worker/weather.worker.ts', import.meta.url), { type: 'module', name: 'weather' });
  const post = (m: MainToWorker, transfer: Transferable[] = []): void => worker.postMessage(m, transfer);
  let destroyed = false;
  let geom: Geometry = measureGeometry(host, CANVAS_RATIO);
  let cats: Categories = { ...ALL_CATEGORIES, ...opts.categories };
  const statsWaiters: ((s: FrameStats) => void)[] = [];
  let resolveReady!: () => void, rejectReady!: (e: Error) => void;
  const ready = new Promise<void>((res, rej) => {
    resolveReady = res;
    rejectReady = rej;
  });
  ready.catch(() => {});

  worker.onmessage = (e: MessageEvent<WorkerToMain>) => {
    // (Its last words may be on their way when it is ended: `ready` then would mark a cockpit without weather.)
    if (destroyed) return;
    const m = e.data;
    // the page path's frames first: no other work in their task
    if (pageFrames?.handle(m)) return;
    if (m.t === 'ready') {
      // only now let the docked panes go transparent: their backgrounds are on the canvas
      root.setAttribute('data-weather', '');
      root.toggleAttribute('data-weather-flat', !glassBlurCheap());
      // The floats turn see-through: what they cover is clipped out now.
      host.syncHoles?.();
      resolveReady();
    } else if (m.t === 'stats') {
      const s = m.stats;
      if (s.path && pageFrames) s.path = { ...s.path, shown: pageFrames.shown, shownPath: pageFrames.path };
      statsWaiters.splice(0).forEach((fn) => fn(s));
    }
    else if (m.t === 'error') {
      console.warn('weather:', m.message);
      if (!root.hasAttribute('data-weather')) {
        rejectReady(new Error(m.message));
        opts.onError?.(m.message);
        api.destroy();
      }
    }
  };
  worker.onerror = (e) => {
    rejectReady(new Error(e.message));
    opts.onError?.(e.message);
    api.destroy();
  };

  /** The theme colours last posted: a refresh posts them only when they changed (a re-init of every module in the worker). */
  let theme: ThemeColors = opts.theme ?? themeOf(root);
  const postTheme = (t: ThemeColors): void => {
    if (t.bg === theme.bg && t.fg === theme.fg) return;
    theme = t;
    post({ t: 'theme', theme: t });
  };
  post(
    {
      t: 'init',
      back,
      front,
      geom,
      theme,
      cats,
      state: { ...DEFAULT_STATE, ...opts.state },
      moonSpeed: opts.moonSpeed ?? 1,
      page: pagePath,
    },
    [back, front],
  );
  // ---- geometry: measured on change, posted on difference
  let measureQueued = false;
  const remeasure = (): void => {
    if (destroyed) return;
    host.syncHoles?.();
    const next = measureGeometry(host, CANVAS_RATIO);
    if (geometryDiff(geom, next) === 'none') return;
    geom = next;
    post({ t: 'geom', g: next });
  };
  const queueMeasure = (): void => {
    if (measureQueued || destroyed) return;
    measureQueued = true;
    requestAnimationFrame(() => {
      measureQueued = false;
      remeasure();
    });
  };
  const ro = new ResizeObserver(queueMeasure);
  ro.observe(root);
  ro.observe(host.game);
  const offLayout =
    // The cockpit has recut the holes before it calls this (float-holes.ts).
    host.onLayout?.(() => queueMeasure()) ?? (() => {});
  const win = doc.defaultView ?? window;
  win.addEventListener('resize', queueMeasure);

  // ---- visibility and focus (hidden: paused; no focus: the slow rate)
  const onVis = (): void => post({ t: 'visible', on: !doc.hidden });
  doc.addEventListener('visibilitychange', onVis);
  if (doc.hidden) onVis();
  const onFocus = (): void => post({ t: 'focus', on: doc.hasFocus() });
  win.addEventListener('focus', onFocus);
  win.addEventListener('blur', onFocus);
  if (!doc.hasFocus()) onFocus();

  const api: Weather = {
    ready,
    setState(partial, o) {
      if (!destroyed) post({ t: 'state', s: partial, instant: !!o?.instant, settle: !!o?.settle });
    },
    emit(event, data) {
      if (!destroyed) post({ t: 'event', name: event, data });
    },
    setGeometry(g) {
      if (destroyed) return;
      geom = g;
      post({ t: 'geom', g: geom });
    },
    setTheme(t) {
      if (!destroyed) postTheme(t);
    },
    refresh() {
      if (destroyed) return;
      requestAnimationFrame(() => {
        if (destroyed) return;
        postTheme(themeOf(root));
        remeasure();
      });
    },
    setCategories(c) {
      if (destroyed) return;
      cats = { ...cats, ...c };
      post({ t: 'cats', cats });
    },
    setMoonSpeed(speed) {
      if (!destroyed) post({ t: 'moonSpeed', speed });
    },
    setSpeed(speed) {
      if (!destroyed) post({ t: 'speed', speed });
    },
    geometry() {
      return geom;
    },
    stats(o) {
      if (destroyed) return Promise.resolve({ n: 0, avg: 0, p95: 0, max: 0, mods: {}, idle: true, frames: 0, dpr: 1, gaps: { n: 0, p50: 0, p95: 0, max: 0 } });
      return new Promise((res) => {
        statsWaiters.push(res);
        post({ t: 'stats', reset: !!o?.reset, trace: !!o?.trace });
      });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      pageFrames?.dispose();
      worker.terminate();
      ro.disconnect();
      offLayout();
      win.removeEventListener('resize', queueMeasure);
      doc.removeEventListener('visibilitychange', onVis);
      win.removeEventListener('focus', onFocus);
      win.removeEventListener('blur', onFocus);
      root.removeAttribute('data-weather');
      root.removeAttribute('data-weather-flat');
      // Back to the holes without weather (a clear float's only).
      host.syncHoles?.();
      backEl.remove();
      frontEl.remove();
      phBackEl.remove();
      phFrontEl.remove();
    },
  };
  return api;
}
