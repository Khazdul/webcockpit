// Entry point. URL parameters:
//
//   (none)                  the start page; Enter MUME connects (src/app/shell.ts)
//   ?replay                 offline: no connection; use #replay to load a log
//   ?fixture=<rel>&speed=n  dev server only: replay a fixture log from
//                           $WEBCOCKPIT_FIXTURES (see vite.config.ts)
//   ?bench                  offline, exposes window.__wcBench (bench/)
//   ?player=<rel>[&session=<id>]
//                           dev server only: restore a runs backup fixture
//                           (e.g. runs-demo.jsonl.gz) into IndexedDB if its
//                           runs are missing, then open the log player on
//                           the session `id` (default: the newest session
//                           with more than one run, else the newest)
//   ?replayhtml=<rel>[&session=<id>]
//                           dev server only: the same, but builds the HTML
//                           replay of the session and opens the file
//                           (src/replay/dev.ts)
//   ?watchframe=<rel>[&session=<id>]
//                           dev server only: the same, played in the shared
//                           replay's sandboxed frame (ADR 0154)
//   ?safe                   default appearance, not saved until changed
//                           (a way back from a setting that breaks the page)
//   ?touch=1, ?phone=1      force the touch / phone flags on (ADR 0075,
//                           src/core/device.ts)
//   ?tablet=phone           force the tablet flag on (ADR 0140): the
//                           phone's game layout with our own keyboard on a
//                           window of any size, which a tablet gets by
//                           default (src/core/device.ts)
//   ?tablet=desktop         a tablet gets the desktop cockpit and the
//                           device's keyboard, as before ADR 0140
//   ?kit[=<section>]        dev server (or a `VITE_KIT=1` build) only: opens
//                           the lantern kit's gallery over the start menu
//                           (src/chrome/kit/gallery, ADR 0127)
//
// Paths: `<base>privacy` opens the privacy leaf over the start menu
// (src/chrome/frames/about.tsx); `<base>r/<id>` is the watch page of a
// shared run (stage 64, ADR 0154; src/watch/page.tsx, in the lazy chrome
// chunk) instead of the start page, with `?admin` the admin's view of it.
//
// Start-up order: @font-face rules → settings from the localStorage mirror
// → theme and font preload → settings from IndexedDB and the look-up of
// installed local-only fonts (Lucida Console, ADR 0049; ≤ 1 s together) →
// theme again → Shell (start page, or the cockpit in the offline modes).
// The cell metrics are re-measured once the web font has loaded. The
// start page is held until the font's faces are loaded and fades in;
// index.html's first paint shows the banner and the loading bar
// meanwhile (ADR 0083, src/boot/first-paint.ts).
//
// Notices (ADR 0025): a newer version on the site (production builds only),
// a lazy chunk that is gone, a database upgraded by a newer tab. Not in
// `?bench`. The exported HTML replay and the log player are other entry
// points and have none.

import './ui/ui.css';
import { initDevice } from './core/device';
import { installPhoneViewport, phoneViewportMeta } from './layout/phone-viewport';
import { installFullscreenButton } from './ui/fullscreen-button';
import type { App } from './app/app';
import type { BenchProbe } from './app/bench-hook';
import { Notices } from './app/notices';
import { installNotices } from './app/notices-wiring';
import { Shell, importChrome } from './app/shell';
import { initKeyLabels } from './script/keys';
import { SettingsStore } from './settings';
import { appearanceChanged, applyTheme } from './theme/apply';
import { CellMetrics } from './theme/cells';
import { FONTS, detectLocalFonts, fontPx, installFontFaces, loadFont, preloadFont } from './theme/fonts';
import { FONT_GATE_MS, bootDone, bootStep, gate } from './app/boot-progress';
import { startQuietPage } from './core/quiet-page';

// The boot loader in index.html (ADR 0083): the entry script is running.
bootStep(20, 'Reading settings');
// Touch / phone / tablet flags and the `wc-touch` / `wc-phone` classes, before anything renders.
const device = initDevice();
// Phone only (ADR 0075 §3): no input zoom, safe areas, the keyboard-aware visible area.
if (device.phone) {
  phoneViewportMeta();
  installPhoneViewport();
}
const params = new URLSearchParams(location.search);
// The app's Shell (startApp); not made on the watch page.
let shell!: Shell;
// Macro key labels follow the keyboard layout where the browser says (ADR 0026).
void initKeyLabels();

installFontFaces();
let localFontsKnown = false;
const localFonts = detectLocalFonts().then((found) => {
  localFontsKnown = true;
  return found;
});
// A new user's defaults follow the device, not the mode: a phone in "Desktop site" mode gets the phone's (stage 55).
const settings = new SettingsStore({ safe: params.has('safe'), phone: device.phone || device.desktopSite, tablet: device.tablet });
// A stored local-only font (Lucida Console) is preloaded and measured once
// it is known whether it is installed: measuring now would fetch DejaVu.
const earlyFont = !FONTS[settings.get().appearance.font].local;
if (earlyFont) preloadFont(settings.get().appearance.font);
applyTheme(settings.get());
const cells = new CellMetrics();
if (earlyFont) void cells.update(settings.get().appearance);
await Promise.race([Promise.all([settings.load(), localFonts]), new Promise((r) => setTimeout(r, 1000))]);
// A stored local-only font found after the wait: switch to it then.
if (!localFontsKnown) void localFonts.then((found) => {
  const a = settings.get().appearance;
  if (!found.includes(a.font)) return;
  applyTheme(settings.get());
  preloadFont(a.font);
  void cells.update(a);
});
settings.subscribe((next, prev) => {
  if (!appearanceChanged(next.appearance, prev.appearance)) return;
  applyTheme(next);
  if (next.appearance.font !== prev.appearance.font) preloadFont(next.appearance.font);
  void cells.update(next.appearance);
});
applyTheme(settings.get());
preloadFont(settings.get().appearance.font);
void cells.update(settings.get().appearance);
bootStep(40, 'Loading interface');

// The watch page (`<base>r/<id>`): no start page, no cockpit; it is in the chrome chunk (ADR 0154).
if (location.pathname.startsWith(`${import.meta.env.BASE_URL}r/`)) {
  try {
    (await importChrome()).startWatch(document.getElementById('app') ?? document.body);
  } finally {
    bootDone();
  }
} else await startApp();

/** The start page (or the cockpit in the offline modes): everything but the watch page. */
async function startApp(): Promise<void> {
  const fixture = import.meta.env.DEV ? params.get('fixture') : null;
  const benchMode = params.has('bench');
  const offline = benchMode || params.has('replay') || fixture !== null;

  let probe: BenchProbe | null = null;
  if (benchMode) {
    const { installBenchProbe } = await import('./app/bench-hook');
    probe = installBenchProbe(settings);
  }

  // The timers' pulse and the group fills are stepped by a 20 Hz timer in every browser (ADR 0197, ADR 0198): three
  // event listeners (the animations' and transitions' starts, the page's visibility) and a timer only while one runs. Its counters (steps, extra passes) are on `window.__wcQuiet` for
  // the bench's verify line, also in a production build (no DOM writes). It starts before the panes: it takes their
  // pulses and slides from their start events and does not scan the page (review r13 F3).
  window.__wcQuiet = startQuietPage(window);

  const notices = benchMode ? undefined : new Notices();
  if (notices) installNotices(window, notices, { checkUpdates: !import.meta.env.DEV });

  const root = document.getElementById('app') ?? document.body;
  // Everything but the first paint's start page host, which the Shell adopts (ADR 0083).
  for (const child of [...root.childNodes]) if ((child as Element).id !== 'wc-start-host') child.remove();
  // The start page waits for the selected font's faces (FONT_GATE_MS is only a safety net, ADR 0083).
  const bootFont = settings.get().appearance;
  const fontsReady = offline ? undefined : gate(loadFont(bootFont.font, fontPx(bootFont.font, bootFont.size)), FONT_GATE_MS);
  shell = new Shell({
    root,
    settings,
    cells,
    offline,
    probe,
    ...(notices ? { notices } : {}),
    ...(fontsReady ? { fontsReady } : {}),
  });
  if (import.meta.env.DEV) {
    window.__wc = {
      // The cockpit is built on Enter MUME (at once in the offline modes).
      get app() {
        return shell.app!;
      },
      settings,
      cells,
      shell,
      runs: () => shell.runLibrary(),
      openPlayer: (id) => openPlayerSession(id),
      openPlayerLogs: (rels, character) => openPlayerLogs(rels, character),
      replayHtml: async (o) => (await import('./replay/dev')).devReplayHtml(shell, settings, o),
      watchFrame: async (o) => (await import('./replay/dev')).devWatchFrame(shell, settings, o),
      weather: async (o) => (await import('./weather/dev')).devWeather(shell.app!, settings, o),
    };
  }
  try {
    await shell.boot();
  } finally {
    bootDone();
  }
  // Phone only (ADR 0097, ADR 0099): the fullscreen button in the top right corner.
  if (!benchMode) installFullscreenButton();
  // The usage beat (spec §7.6, ADR 0147): its chunk on idle time once the first view is up,
  // and only then the flags' request; it decides itself whether it runs (src/cloud/start.ts).
  if (!benchMode) {
    const cloud = (): void => void import('./cloud/start').then((m) => m.startCloud(shell)).catch(() => undefined);
    if (typeof requestIdleCallback === 'function') requestIdleCallback(cloud, { timeout: 3000 });
    else setTimeout(cloud, 1000);
  }
  const playerFixture = import.meta.env.DEV ? params.get('player') : null;
  if (playerFixture !== null) void openPlayerFixture(playerFixture, params.get('session'));
  const replayFixture = import.meta.env.DEV ? params.get('replayhtml') : null;
  if (replayFixture !== null) {
    void import('./replay/dev').then((m) => m.openReplayFixture(shell, settings, replayFixture, params.get('session')));
  }
  const watchFixture = import.meta.env.DEV ? params.get('watchframe') : null;
  if (watchFixture !== null) {
    void import('./replay/dev').then((m) => m.openWatchFixture(shell, settings, watchFixture, params.get('session')));
  }

  // Dev only, stage 28 trial: `?weather` turns Options → Weather effects on and exposes `window.__weather`
  // once the cockpit exists (after Enter MUME on the start page); `?weather=<json>` also pins a state (as
  // `__weather.jump`), e.g. `?weather={"weather":"\"","fog":"="}`.
  if (import.meta.env.DEV && params.has('weather')) {
    void import('./weather/dev').then((m) => m.weatherFromUrl(params, (fn) => shell.onApp(fn), (o) => void window.__wc?.weather(o)));
  }

  const app = shell.app;
  if (app) {
    probe?.attach(app);
    if (fixture !== null) {
      const speed = Number(params.get('speed') ?? '1');
      void loadFixture(app, fixture, Number.isFinite(speed) && speed >= 0 ? speed : 1);
    } else if (!benchMode) {
      app.bus.emit('sys.message', { text: 'Offline replay mode.' });
    }
  }
}

async function loadFixture(app: App, rel: string, speed: number): Promise<void> {
  const path = rel.split('/').map(encodeURIComponent).join('/');
  try {
    const res = await fetch(`/__fixtures/${path}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    app.startReplay(await res.text(), rel, speed);
  } catch (err) {
    app.bus.emit('sys.message', {
      text: `Fixture ${rel} could not be loaded: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

/** Dev: opens the log player on the stored session `id` (or the default pick). */
async function openPlayerSession(id?: string | null): Promise<boolean> {
  const lib = await shell.runLibrary();
  const list = await lib.listSessions(Date.now() * 1000);
  const s = id ? list.find((x) => x.id === id) : (list.find((x) => x.runs.length > 1) ?? list[0]);
  if (!s) return false;
  await shell.openPlayer(s);
  return shell.playerHost !== null;
}

/** Dev (`?player=`): restores a backup fixture, then opens a session from it. */
async function openPlayerFixture(rel: string, id: string | null): Promise<void> {
  try {
    const res = await fetch(`/__fixtures/${rel.split('/').map(encodeURIComponent).join('/')}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await (await shell.runLibrary()).restore(await res.blob());
    if (!(await openPlayerSession(id))) console.warn(`WebCockpit: no session to play in ${rel}`);
  } catch (err) {
    console.error(`WebCockpit: player fixture ${rel} could not be opened`, err);
  }
}

/**
 * Dev: opens the player on raw `.log` fixtures (one run each, e.g. the
 * Cockpit logs under $WEBCOCKPIT_FIXTURES) without storing them. Returns
 * the load and parse time in ms.
 */
async function openPlayerLogs(rels: string[], character = 'Replay'): Promise<number> {
  const t0 = performance.now();
  const texts = await Promise.all(
    rels.map(async (rel) => {
      const res = await fetch(`/__fixtures/${rel.split('/').map(encodeURIComponent).join('/')}`);
      if (!res.ok) throw new Error(`${rel}: HTTP ${res.status}`);
      return res.text();
    }),
  );
  const chain = texts.map((text, i) => {
    const m = /^(\d{16}) /.exec(text);
    const us = m ? Number(m[1]) : Date.now() * 1000;
    return {
      meta: { runId: `${character}/${i}`, character, startedUs: us, endedUs: null, sealed: true, bytes: text.length, lines: 0 },
      text,
    };
  });
  await shell.openPlayerChain(chain, [], { character });
  return performance.now() - t0;
}

declare global {
  interface ImportMetaEnv {
    /** `VITE_KIT=1 npm run build`: a build with the kit gallery (`?kit`, for the benches; ADR 0127). */
    readonly VITE_KIT?: string;
  }
  interface Window {
    /** The quiet page (ADR 0197, ADR 0198): its counters, for the bench and the tests. */
    __wcQuiet?: import('./core/quiet-page').QuietPage;
    /** Dev server only: handles for the browser tests and the console. */
    __wc?: {
      readonly app: App;
      settings: SettingsStore;
      cells: CellMetrics;
      shell: Shell;
      /** The run library (e2e: `restore` a backup such as the runs demo). */
      runs: () => Promise<import('./runs/library').RunLibrary>;
      /** Opens the log player on a stored session (default pick without `id`); true when open. */
      openPlayer: (id?: string | null) => Promise<boolean>;
      /** Opens the log player on raw `.log` fixtures (not stored); resolves to the load time, ms. */
      openPlayerLogs: (rels: string[], character?: string) => Promise<number>;
      /** Builds an HTML replay (src/replay/dev.ts); resolves to the file's text. */
      replayHtml: (o?: import('./replay/dev').DevReplayOptions) => Promise<string>;
      /** Plays a payload in the shared replay's sandboxed frame (src/replay/dev.ts, ADR 0154). */
      watchFrame: (o?: import('./replay/dev').DevWatchOptions) => Promise<import('./replay/dev').DevWatchResult>;
      /** Turns the weather effects on (stage 28; `window.__weather`, src/weather/dev.ts). */
      weather: (o?: import('./weather').WeatherOptions) => Promise<import('./weather/dev').DevWeather | null>;
    };
  }
}
