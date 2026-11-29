// Dock resize pacing (stage 83 H): how a drag of a dock's edge (and of the
// boundaries inside a dock) keeps up with the pointer, one build against
// another. Notes and numbers: notes/research/dock-drag-stage83.md.
//
//   npx vite build --outDir /tmp/a && npx vite preview --outDir /tmp/a --port 5231 --strictPort &
//   node bench/dock-drag-bench.ts --url base=http://localhost:5231[,branch=http://localhost:5232]
//     [--browsers chromium,firefox] [--layouts default,four] [--drags right,bottom,split]
//     [--runs 3] [--theme iron] [--bg glass] [--weather 1] [--headed 1]
//     [--quiet <load>] [--input mouse|synthetic] [--hover 1] [--profile 1] [--lines 3000] [--css '<rules>' | --css-file f.css] [--out file.md]
//
// Per page: the owner's geometry (1728 × 1000, ratio 2), a fake session
// with a GMCP login, the map demo walk and `--lines` rows of a real log in
// the game text, weather pinned to rain by day (unless `--weather 0`).
// Layouts: `default` (the right dock only) and `four` (left: Character and
// Timers; right: Map and Group; top: UI; bottom: Comm and Statistics).
// Drags (real pointer input through Playwright's mouse, one move per
// `STEP_MS`): `right` and `bottom` take that dock's edge toward the game
// and back; `split` takes a pane boundary inside the right dock.
//
// What is recorded, per drag:
// - relayouts: the cockpit's layouts (its `onLayout`), and how many of the
//   animation frames in the drag carried one;
// - frame: rAF intervals (median / p95 / max) and the frames longer than
//   25 ms and 50 ms; a frame's work: its rAF callbacks start → after it was
//   rendered (a MessageChannel message posted from the first callback);
// - lag: a pointer move's event time → after the first frame that began
//   once its handler had run was rendered (what the eye waits for);
// - relayout script: `relayoutNow`'s own time (its script and the style and
//   layout it forces); block: the main thread's holds of 4 ms and more (the
//   gaps of a 1 ms heartbeat), which in Firefox tells the main thread's part
//   of a late frame from the compositor's;
// - handler: the pointermove listeners' own time (sum per event);
// - sizes: the window sizes the session was told (NAWS) in the drag and
//   after its release; output re-wraps cannot be counted from outside.
// Before the drags the bench prints each browser window's floor (the rAF
// pace with nothing painted and with one small box moving): a headed
// window that is covered, and headless Firefox always, cannot show 60 fps
// whatever the page does.
// With `--profile 1` (Chromium): a CPU profile of one drag (self time by
// function) and the trace's main-thread time by kind (style, layout,
// paint …).
//
// Headless numbers are the main thread's frames, not the compositor's
// (CLAUDE.md, "Measuring smoothness"): `--headed 1` opens real windows;
// note the power state with any such number (the bench prints it).

import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) return next(specifier + '.ts', context);
      throw err;
    }
  },
});

const L = await import('./lib');
const { listFixtures } = await import('../tests/e2e/fixtures');
const { framesOf } = await import('./feeds');
type Page = import('@playwright/test').Page;
type Dist = import('./lib').Dist;

const argv = process.argv.slice(2);
const opt = (name: string, def: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1]! : def;
};
const URLS = opt('url', '')
  .split(',')
  .filter(Boolean)
  .map((kv) => kv.split('=') as [string, string]);
if (URLS.length === 0) throw new Error('--url name=http://…[,name=…] is required');
const BROWSERS = opt('browsers', 'chromium,firefox').split(',') as Array<'chromium' | 'firefox'>;
const LAYOUTS = opt('layouts', 'default,four').split(',') as Array<'default' | 'four'>;
/**
 * `hover` and `move` (stage 83 H, the headings' grip) always use Playwright's real mouse, since
 * `:hover` does not follow events made in the page: `hover` takes the pointer down the right dock
 * and back with no button (every heading's grip fades in and out), `move` drags the right dock's
 * first pane by its heading 300 px down and back and drops it where it was.
 */
type Drag = 'right' | 'bottom' | 'split' | 'hover' | 'move';
const DRAGS = opt('drags', 'right,bottom,split').split(',') as Array<Drag>;
const RUNS = Number(opt('runs', '3'));
const THEME = opt('theme', 'iron');
const BG = opt('bg', 'glass');
const WEATHER = opt('weather', '1') === '1';
const HEADED = opt('headed', '0') === '1';
const PROFILE = opt('profile', '0') === '1';
const LINES = Number(opt('lines', '3000'));
const OUT = opt('out', '');
/** A control: the same pointer moves with no button pressed (what the input itself costs). */
const HOVER = opt('hover', '0') === '1';
/**
 * `--input synthetic`: the pointer events are made in the page on a 1 ms timer, STEP_PX per STEP_MS
 * of the clock. Playwright's own mouse (`mouse`, the default) waits a frame per move, and in a
 * headed Firefox every such move holds the page to 30 fps, dragging or not (`--hover 1` shows it).
 */
const SYNTHETIC = opt('input', 'mouse') === 'synthetic';
/** Headed Firefox as a Wayland client (MOZ_ENABLE_WAYLAND=1) instead of through XWayland. */
const FF_WAYLAND = opt('ff-wayland', '0') === '1';
const QUIET = Number(opt('quiet', '0'));
/** An experiment: CSS added to every page (e.g. a rule that takes a layer away). */
const CSS = opt('css-file', '') ? readFileSync(opt('css-file', ''), 'utf8') : opt('css', '');
/** One pointer move per STEP_MS, STEP_PX further: a new cell about every other move. */
const STEP_MS = Number(opt('step-ms', '8'));
const STEP_PX = Number(opt('step-px', '4'));
const TRAVEL = Number(opt('travel', '280'));
const RAIN = { weather: '"', clock: 'day', moonUp: false };

const fixture = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');
const real = listFixtures().at(-1);
const gameLog = (real ? readFileSync(real.path, 'utf8') : fixture('map-demo.log')).split('\n').slice(0, LINES).join('\n');
const FEED = [...framesOf(fixture('gmcp-demo.log')), ...framesOf(fixture('map-demo.log')), ...framesOf(gameLog)].map((f) => f.b64).filter(Boolean);

const FOUR = {
  docks: {
    left: {
      lanes: [{ size: 30, panes: [{ id: 'character', desired: 12 }, { id: 'timers', desired: 200 }] }],
      head: [],
      tail: [],
    },
    right: {
      lanes: [{ size: 44, panes: [{ id: 'map', desired: 200 }, { id: 'group', desired: 200 }] }],
      head: [],
      tail: [],
    },
    top: { lanes: [{ size: 6, panes: [{ id: 'ui', desired: 60 }] }], head: [], tail: [] },
    bottom: {
      lanes: [{ size: 12, panes: [{ id: 'comm', desired: 80 }, { id: 'statistics', desired: 80 }] }],
      head: [],
      tail: [],
    },
  },
  floating: [],
};
const ALL_ON = { character: { on: true }, timers: { on: true }, group: { on: true }, comm: { on: true }, ui: { on: true }, map: { on: true }, statistics: { on: true } };

interface DragResult {
  /** The median rAF interval in the second before the press, ms. */
  idle: number;
  moves: number;
  frames: number;
  relayouts: number;
  interval: Dist;
  over25: number;
  over50: number;
  work: Dist;
  lag: Dist;
  handler: Dist;
  /** `relayoutNow`: its script with the style and layout it forces, ms. */
  script: Dist;
  /** The main thread's holds of 4 ms and more (a 1 ms heartbeat's gaps), and their sum, ms. */
  block: Dist;
  blocked: number;
  sizesInDrag: number;
  sizesAfter: number;
  panes: number;
}

/** The page side: listeners and counters under `window.__dd`. */
async function install(page: Page): Promise<void> {
  await page.evaluate(() => {
    const dd = {
      on: false,
      moves: [] as Array<[number, number, number]>, // event time, handler start, handler end
      frames: [] as Array<[number, number]>, // rAF start, after rendered
      relayouts: 0,
      sizes: [] as string[],
      script: [] as number[],
      blocks: [] as number[], // gaps of 4 ms and more in a 1 ms heartbeat: the main thread was held
    };
    let beat = performance.now();
    const hb = new MessageChannel();
    hb.port1.onmessage = () => {
      const now = performance.now();
      if (dd.on && now - beat >= 4) dd.blocks.push(now - beat);
      beat = now;
      setTimeout(() => hb.port2.postMessage(0), 1);
    };
    hb.port2.postMessage(0);
    (window as unknown as { __dd: typeof dd }).__dd = dd;
    const app = window.__wcBench!.app! as unknown as {
      cockpit: { el: HTMLElement; onLayout(fn: () => void): void; relayoutNow(): void };
      session: { setWindowSize(c: number, r: number): void };
    };
    app.cockpit.onLayout(() => {
      if (dd.on) dd.relayouts++;
    });
    // The relayout's own time: its script and the style and layout it forces.
    const relayout = app.cockpit.relayoutNow.bind(app.cockpit);
    app.cockpit.relayoutNow = () => {
      const t = performance.now();
      relayout();
      if (dd.on) dd.script.push(performance.now() - t);
    };
    const set = app.session.setWindowSize.bind(app.session);
    app.session.setWindowSize = (c, r) => {
      const last = dd.sizes[dd.sizes.length - 1];
      if (last !== `${c}x${r}`) dd.sizes.push(`${c}x${r}`);
      set(c, r);
    };
    // Capture on window runs before the cockpit's own listener, a bubble one on window after it.
    let cur: [number, number, number] | null = null;
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!dd.on) return;
        cur = [e.timeStamp, performance.now(), 0];
        dd.moves.push(cur);
      },
      true,
    );
    window.addEventListener('pointermove', () => {
      if (cur) cur[2] = performance.now();
    });
    const ch = new MessageChannel();
    let pending: [number, number] | null = null;
    ch.port1.onmessage = () => {
      if (pending) pending[1] = performance.now();
      pending = null;
    };
    const tick = (): void => {
      if (dd.on) {
        const rec: [number, number] = [performance.now(), -1];
        dd.frames.push(rec);
        pending = rec;
        ch.port2.postMessage(0);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

type Raw = { moves: Array<[number, number, number]>; frames: Array<[number, number]>; relayouts: number; sizes: string[]; blocks: number[]; script: number[] };

/** Where a drag starts (CSS px on the page) and its axis and direction toward the game. */
async function grip(page: Page, drag: Drag): Promise<{ x: number; y: number; dx: number; dy: number; travel?: number } | null> {
  return page.evaluate((kind) => {
    if (kind === 'hover') {
      const d = document.querySelector<HTMLElement>('.wc-cockpit > .wc-dock[data-dock="right"]');
      if (!d) return null;
      const r = d.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 6, dx: 0, dy: 1, travel: r.height - 12 };
    }
    if (kind === 'move') {
      const heads = [...document.querySelectorAll<HTMLElement>('.wc-cockpit > .wc-pane[data-docked] > .wc-pane-head')].map((h) => h.getBoundingClientRect());
      const d = document.querySelector<HTMLElement>('.wc-cockpit > .wc-dock[data-dock="right"]')?.getBoundingClientRect();
      const h = heads.filter((r) => d && r.left >= d.left - 1 && r.width > 0).sort((a, b) => a.top - b.top)[0];
      return h ? { x: h.left + h.width / 2, y: h.top + h.height / 2, dx: 0, dy: 1, travel: 300 } : null;
    }
    const sel =
      kind === 'split'
        ? '.wc-handle[data-dock="right"][data-a]'
        : `.wc-handle[data-kind="edge"][data-dock="${kind}"]`;
    const h = document.querySelector<HTMLElement>(sel);
    if (!h) return null;
    const r = h.getBoundingClientRect();
    const c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (kind === 'right') return { ...c, y: r.top + r.height * 0.45, dx: -1, dy: 0 };
    if (kind === 'bottom') return { ...c, dx: 0, dy: -1 };
    // A pane boundary: along the stack (rows in a side dock).
    return h.dataset.axis === 'y' ? { ...c, dx: 0, dy: -1 } : { ...c, dx: -1, dy: 0 };
  }, drag);
}

async function dragOnce(page: Page, drag: Drag): Promise<DragResult | null> {
  const g = await grip(page, drag);
  if (!g) return null;
  const real = drag === 'hover' || drag === 'move';
  const synthetic = SYNTHETIC && !real;
  // Where the pointer rests at the end: two cells in (the release leaves a changed layout), or back at the start.
  const rest = real ? 0 : 20;
  const travel = g.travel ?? (drag === 'right' ? TRAVEL : Math.min(TRAVEL, 140));
  await page.mouse.move(g.x, g.y);
  await L.pause(100);
  // The page's own pace with nothing dragged: 1 s of frames before the press.
  const idle = await page.evaluate(
    () =>
      new Promise<number[]>((res) => {
        const d: number[] = [];
        let last = performance.now();
        const t0 = last;
        const f = (): void => {
          const now = performance.now();
          d.push(now - last);
          last = now;
          if (now - t0 < 1000) requestAnimationFrame(f);
          else res(d.slice(1));
        };
        requestAnimationFrame(f);
      }),
  );
  const steps = Math.round(travel / STEP_PX);
  const reset = (): Promise<void> =>
    page.evaluate(() => {
      const dd = (window as unknown as { __dd: Raw & { on: boolean } }).__dd;
      dd.moves = [];
      dd.frames = [];
      dd.relayouts = 0;
      dd.sizes = [];
      dd.blocks = [];
      dd.script = [];
      dd.on = true;
    });
  if (synthetic) {
    // Pointer events made in the page, the pointer's place taken from the clock (a hand
    // does not slow down when frames are late). Toward the game, back, then two cells in.
    await reset();
    await page.evaluate(
      ({ g, steps, px, ms, hover }) =>
        new Promise<void>((res) => {
          const root = document.querySelector<HTMLElement>('.wc-cockpit')!;
          const ev = (type: string, x: number, y: number): PointerEvent =>
            new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, buttons: 1 });
          if (!hover) (document.elementFromPoint(g.x, g.y) ?? root).dispatchEvent(ev('pointerdown', g.x, g.y));
          const t0 = performance.now();
          let last = 0;
          const timer = setInterval(() => {
            const k = Math.min(2 * steps, Math.floor((performance.now() - t0) / ms));
            if (k === last) return;
            last = k;
            const d = (k <= steps ? k : 2 * steps - k) * px;
            root.dispatchEvent(ev('pointermove', g.x + g.dx * d, g.y + g.dy * d));
            if (k < 2 * steps) return;
            clearInterval(timer);
            root.dispatchEvent(ev('pointermove', g.x + g.dx * 20, g.y + g.dy * 20));
            res();
          }, 1);
        }),
      { g, steps, px: STEP_PX, ms: STEP_MS, hover: HOVER },
    );
  } else {
    if (!HOVER && drag !== 'hover') await page.mouse.down();
    await reset();
    const t0 = performance.now();
    let k = 0;
    // Toward the game, then back to the start.
    for (let i = 1; i <= 2 * steps; i++) {
      const d = (i <= steps ? i : 2 * steps - i) * STEP_PX;
      await page.mouse.move(g.x + g.dx * d, g.y + g.dy * d);
      k++;
      const wait = t0 + k * STEP_MS - performance.now();
      if (wait > 0) await L.pause(wait);
    }
    await page.mouse.move(g.x + g.dx * rest, g.y + g.dy * rest);
  }
  await L.pause(250);
  const raw = await page.evaluate(() => {
    const dd = (window as unknown as { __dd: Raw & { on: boolean } }).__dd;
    dd.on = false;
    return { moves: dd.moves, frames: dd.frames, relayouts: dd.relayouts, sizes: dd.sizes.slice(), blocks: dd.blocks, script: dd.script };
  });
  await page.evaluate(() => ((window as unknown as { __dd: Raw }).__dd.sizes = []));
  if (synthetic) {
    await page.evaluate(
      (g) => document.querySelector('.wc-cockpit')!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: g.x + g.dx * 20, clientY: g.y + g.dy * 20, pointerId: 1, isPrimary: true, button: 0 })),
      g,
    );
  } else if (!HOVER && drag !== 'hover') await page.mouse.up();
  await L.pause(700);
  const after = await page.evaluate(() => (window as unknown as { __dd: Raw }).__dd.sizes.length);
  const panes = await page.evaluate(() => document.querySelectorAll('.wc-cockpit > .wc-pane:not([hidden])').length);
  // Only the frames while the pointer moved (the rest of the window idles).
  const end = raw.moves.length ? raw.moves[raw.moves.length - 2]![1] : 0;
  const frames = raw.frames.filter((f) => f[0] <= end && f[1] >= 0);
  const intervals = frames.slice(1).map((f, i) => f[0] - frames[i]![0]);
  const lag: number[] = [];
  let fi = 0;
  for (const m of raw.moves) {
    if (m[1] > end) break;
    while (fi < raw.frames.length && raw.frames[fi]![0] < m[1]) fi++;
    const f = raw.frames[fi];
    if (f && f[1] >= 0) lag.push(f[1] - m[0]);
  }
  return {
    idle: L.dist(idle).median,
    moves: raw.moves.length,
    frames: frames.length,
    relayouts: raw.relayouts,
    interval: L.dist(intervals),
    over25: intervals.filter((d) => d > 25).length,
    over50: intervals.filter((d) => d > 50).length,
    work: L.dist(frames.map((f) => f[1] - f[0])),
    lag: L.dist(lag),
    script: L.dist(raw.script),
    block: L.dist(raw.blocks),
    blocked: raw.blocks.reduce((a, b) => a + b, 0),
    handler: L.dist(raw.moves.filter((m) => m[2] > 0).map((m) => m[2] - m[1])),
    sizesInDrag: raw.sizes.length,
    sizesAfter: after,
    panes,
  };
}

async function open(t: import('./lib').Target, url: string, layout: 'default' | 'four'): Promise<Page> {
  const settings = {
    panes: layout === 'four' ? ALL_ON : { map: { on: true } },
    ...(layout === 'four' ? { layout: FOUR } : {}),
    weather: { enabled: WEATHER },
    dockLook: { theme: THEME, color: 'black', border: true, background: BG },
  };
  const page = await L.openBench(t, url, { settings });
  if (WEATHER) {
    const ok = await page.evaluate(async (pin) => {
      const ctl = await window.__wcBench!.app!.weather?.settled();
      if (!ctl) return false;
      await ctl.engine.ready;
      ctl.pin(pin as never);
      return true;
    }, RAIN);
    if (!ok) console.warn('  warning: the weather effects did not start');
  }
  await page.evaluate(async (frames) => {
    const B = window.__wcBench!;
    B.connectFake();
    for (const s of frames) {
      B.deliver(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
      await new Promise((r) => setTimeout(r, 0));
    }
  }, FEED);
  if (CSS) await page.addStyleTag({ content: CSS });
  await L.pause(WEATHER ? 5000 : 1500);
  await install(page);
  return page;
}

// --------------------------------------------------------------- profile

type ProfNode = { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] };

/** Chromium: a CPU profile and a trace of one drag; prints self time by function and main-thread time by kind. */
async function profile(t: import('./lib').Target, url: string, layout: 'default' | 'four', drag: Drag): Promise<string[]> {
  const page = await open(t, url, layout);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await t.browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'] });
  await cdp.send('Profiler.start');
  const r = await dragOnce(page, drag);
  const { profile: p } = (await cdp.send('Profiler.stop')) as { profile: { nodes: ProfNode[]; samples: number[]; timeDeltas: number[] } };
  const trace = await t.browser.stopTracing();
  await L.closePage(page);
  const out: string[] = [`### ${layout} / ${drag}: ${r ? `${r.relayouts} relayouts in ${r.frames} frames` : 'no handle'}`, ''];
  const self = new Map<number, number>();
  p.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000));
  const byFn = new Map<string, number>();
  for (const n of p.nodes) {
    const ms = self.get(n.id) ?? 0;
    if (!ms) continue;
    const f = n.callFrame;
    const key = `${f.functionName || '(anonymous)'} ${f.url.replace(/^.*\//, '')}:${f.lineNumber + 1}`;
    byFn.set(key, (byFn.get(key) ?? 0) + ms);
  }
  out.push('CPU profile, self time (ms), top 25:', '');
  for (const [k, v] of [...byFn].sort((a, b) => b[1] - a[1]).slice(0, 25)) out.push(`- ${v.toFixed(1)}  ${k}`);
  // Who pays for the browser's own work (forced style and layout show as the self time of a
  // native getter): the self time of every native frame by its nearest three script callers.
  const parent = new Map<number, ProfNode>();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n);
  const byCaller = new Map<string, number>();
  for (const n of p.nodes) {
    const ms = self.get(n.id) ?? 0;
    if (!ms || n.callFrame.url || /^\((idle|program|root|garbage collector)\)$/.test(n.callFrame.functionName)) continue;
    const chain: string[] = [];
    for (let q = parent.get(n.id); q && chain.length < 3; q = parent.get(q.id)) {
      if (q.callFrame.url) chain.push(`${q.callFrame.functionName || '(anonymous)'}:${q.callFrame.lineNumber + 1}`);
    }
    const key = `${n.callFrame.functionName} ← ${chain.join(' ← ')}`;
    byCaller.set(key, (byCaller.get(key) ?? 0) + ms);
  }
  out.push('', 'Native calls by caller, self time (ms), top 25:', '');
  for (const [k, v] of [...byCaller].sort((a, b) => b[1] - a[1]).slice(0, 25)) out.push(`- ${v.toFixed(1)}  ${k}`);
  // Inclusive time of the script functions (a function's own samples and its callees').
  const incl = new Map<string, number>();
  for (const n of p.nodes) {
    const ms = self.get(n.id) ?? 0;
    if (!ms) continue;
    const seen = new Set<string>();
    for (let q: ProfNode | undefined = n; q; q = parent.get(q.id)) {
      if (!q.callFrame.url) continue;
      const key = `${q.callFrame.functionName || '(anonymous)'} ${q.callFrame.url.replace(/^.*\//, '')}:${q.callFrame.lineNumber + 1}`;
      if (seen.has(key)) continue;
      seen.add(key);
      incl.set(key, (incl.get(key) ?? 0) + ms);
    }
  }
  out.push('', 'Script functions, inclusive time (ms), top 40:', '');
  for (const [k, v] of [...incl].sort((a, b) => b[1] - a[1]).slice(0, 40)) out.push(`- ${v.toFixed(1)}  ${k}`);
  // The trace: main-thread time by event name (top-level kinds only, so they do not nest into each other).
  type Ev = { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { name?: string } };
  const all = (JSON.parse(trace.toString()) as { traceEvents: Ev[] }).traceEvents;
  const names = new Map<string, string>();
  for (const e of all) if (e.name === 'thread_name' && e.ph === 'M') names.set(`${e.pid}:${e.tid}`, e.args?.name ?? '');
  const count = new Map<string, number>();
  for (const e of all) {
    const k = `${e.pid}:${e.tid}`;
    if (names.get(k) === 'CrRendererMain' && e.name === 'RunTask') count.set(k, (count.get(k) ?? 0) + 1);
  }
  const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  const KINDS = ['UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'FunctionCall', 'EventDispatch', 'FireAnimationFrame', 'HitTest', 'MinorGC', 'MajorGC', 'IntersectionObserverController::computeIntersections', 'RunMicrotasks'];
  const kinds = new Map<string, { ms: number; n: number }>();
  for (const e of all) {
    if (`${e.pid}:${e.tid}` !== main || e.ph !== 'X' || !KINDS.includes(e.name)) continue;
    const k = kinds.get(e.name) ?? { ms: 0, n: 0 };
    k.ms += (e.dur ?? 0) / 1000;
    k.n++;
    kinds.set(e.name, k);
  }
  out.push('', 'Trace, main thread by kind (ms total / count; script kinds contain forced style and layout):', '');
  for (const [k, v] of [...kinds].sort((a, b) => b[1].ms - a[1].ms)) out.push(`- ${v.ms.toFixed(1)} / ${v.n}  ${k}`);
  // What style and layout touched: elements restyled per recalc, objects laid out per layout.
  type Det = Ev & { args?: { elementCount?: number; beginData?: { dirtyObjects?: number; totalObjects?: number } } };
  const onMain = (all as Det[]).filter((e) => `${e.pid}:${e.tid}` === main && e.ph === 'X');
  const styles = onMain.filter((e) => e.name === 'UpdateLayoutTree').sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0));
  const layouts = onMain.filter((e) => e.name === 'Layout').sort((a, b) => (b.dur ?? 0) - (a.dur ?? 0));
  out.push('', `Style: ${styles.length} recalcs, ${styles.reduce((a, e) => a + (e.args?.elementCount ?? 0), 0)} elements in all; the longest: ${styles.slice(0, 8).map((e) => `${((e.dur ?? 0) / 1000).toFixed(1)} ms / ${e.args?.elementCount ?? '?'}`).join(', ')}`);
  out.push(`Layout: ${layouts.length}, the longest (ms / dirty of total objects): ${layouts.slice(0, 8).map((e) => `${((e.dur ?? 0) / 1000).toFixed(1)} / ${e.args?.beginData?.dirtyObjects ?? '?'} of ${e.args?.beginData?.totalObjects ?? '?'}`).join(', ')}`);
  out.push('', 'Longest tasks:', '');
  for (const x of L.traceTasks(trace)) out.push(`- ${x.ms.toFixed(1)} ms: ${x.label}`);
  out.push('');
  return out;
}

// ----------------------------------------------------------------- floor

/**
 * What this browser window can show at all: the rAF intervals over 1.5 s of
 * nothing, and of one small box moving a pixel per frame. Playwright's headed
 * Firefox paints at 30 fps here whatever is painted (2026-11-29), so no
 * headed Firefox number of this bench can be better than 33 ms.
 */
async function paintFloor(page: Page): Promise<string> {
  const out: string[] = [];
  for (const moving of [false, true]) {
    const d = await page.evaluate(
      (moving) =>
        new Promise<number[]>((res) => {
          const el = document.createElement('div');
          el.style.cssText = 'position:fixed;left:10px;top:10px;width:20px;height:20px;background:#f00;z-index:9999';
          if (moving) document.body.append(el);
          const d: number[] = [];
          let last = performance.now();
          const t0 = last;
          let i = 0;
          const f = (): void => {
            const now = performance.now();
            d.push(now - last);
            last = now;
            el.style.left = `${10 + (i++ % 50)}px`;
            if (now - t0 < 1500) requestAnimationFrame(f);
            else {
              el.remove();
              res(d.slice(1));
            }
          };
          requestAnimationFrame(f);
        }),
      moving,
    );
    out.push(`${moving ? 'a small box moving' : 'nothing painted'}: ${L.fd(L.dist(d))} ms, ${d.filter((x) => x > 25).length} of ${d.length} frames > 25 ms`);
  }
  return out.join('; ');
}

// ------------------------------------------------------------------- run

const sh = (cmd: string): string => {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().replace(/\n/g, ' ');
  } catch {
    return '?';
  }
};
const power = () => sh('cat /sys/class/power_supply/BAT*/status');
const med = (xs: number[]) => {
  const s = [...xs].filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)]! : NaN;
};

const head = `dock-drag-bench: ${URLS.map((u) => u[0]).join(', ')} × ${BROWSERS.join('/')} × ${LAYOUTS.join('/')} × ${DRAGS.join('/')} × ${RUNS} runs; ${HEADED ? 'headed' : 'headless'}, input ${SYNTHETIC ? 'synthetic' : 'mouse'}, theme ${THEME}, bg ${BG}, weather ${WEATHER ? 'rain' : 'off'}, ${LINES} log lines, step ${STEP_PX} px / ${STEP_MS} ms; power ${power()}, load ${L.loadavg()}`;
console.log(head);
const rows: Array<{ browser: string; url: string; layout: string; drag: string; r: DragResult }> = [];
const profiles: string[] = [];
const floors: string[] = [];
for (const b of BROWSERS) {
  // `--quiet <n>`: wait (20 min at most) until the machine's 1-minute load is under n.
  for (let i = 0; QUIET > 0 && i < 240 && Number(L.loadavg().split(' ')[0]) >= QUIET; i++) await L.pause(5000);
  const launch = () => L.launchTarget(b === 'chromium' ? 'chromium-gpu' : 'firefox', L.OWNER, [], { headless: !HEADED, ...(FF_WAYLAND ? { env: { MOZ_ENABLE_WAYLAND: '1' } } : {}) });
  let t = await launch();
  // A headed window that cannot show 60 fps (covered, or the machine is busy) measures nothing:
  // a new window is tried, 8 times at most; the last floor is printed whatever it is.
  for (let i = 0; ; i++) {
    const page = await open(t, URLS[0]![1], 'default');
    const text = await paintFloor(page);
    await L.closePage(page);
    const fl = `floor ${b} ${HEADED ? 'headed' : 'headless'}: ${text} (load ${L.loadavg()})`;
    console.log(`  ${fl}`);
    const moving = Number(text.match(/a small box moving: ([\d.]+)/)?.[1] ?? 0);
    if (!HEADED || moving < 20 || i >= 7) {
      floors.push(fl);
      break;
    }
    await t.browser.close();
    await L.pause(10000);
    t = await launch();
  }
  for (let run = 1; run <= RUNS; run++) {
    for (const [name, url] of URLS) {
      for (const layout of LAYOUTS) {
        const page = await open(t, url, layout);
        for (const drag of DRAGS) {
          const r = await dragOnce(page, drag);
          if (!r) {
            console.log(`  ${b} ${name} ${layout} ${drag}: no such handle`);
            continue;
          }
          rows.push({ browser: b, url: name, layout, drag, r });
          console.log(
            `  ${b.padEnd(8)} ${name.padEnd(7)} ${layout.padEnd(7)} ${drag.padEnd(6)} run ${run}  panes ${r.panes}  idle ${L.f1(r.idle)}  moves ${r.moves}  frames ${r.frames}  relayouts ${r.relayouts}  interval ${L.fd(r.interval)}  >25: ${r.over25} >50: ${r.over50}  work ${L.fd(r.work)}  lag ${L.fd(r.lag)}  relayout ${L.fd(r.script)}  block ${L.fd(r.block)} sum ${L.f1(r.blocked)}  handler ${L.fd(r.handler, L.f2)}  sizes ${r.sizesInDrag}+${r.sizesAfter}`,
          );
        }
        await L.closePage(page);
      }
    }
  }
  if (PROFILE && b === 'chromium') {
    for (const [name, url] of URLS) {
      for (const layout of LAYOUTS) {
        const lines = await profile(t, url, layout, DRAGS[0]!);
        profiles.push(`## Profile: ${name}`, '', ...lines);
      }
    }
  }
  await t.browser.close();
}

const lines = [
  '| browser | build | layout | drag | idle interval ms | relayouts / frames | interval median / p95 / max ms | frames > 25 / > 50 ms | relayout script median / p95 ms | work median / p95 / max ms | lag median / p95 / max ms | sizes told in drag + after |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
];
for (const b of BROWSERS)
  for (const layout of LAYOUTS)
    for (const drag of DRAGS)
      for (const [name] of URLS) {
        const rs = rows.filter((x) => x.browser === b && x.url === name && x.layout === layout && x.drag === drag).map((x) => x.r);
        if (rs.length === 0) continue;
        const m = (f: (r: DragResult) => number) => L.f1(med(rs.map(f)));
        const i = (f: (r: DragResult) => number) => String(Math.round(med(rs.map(f))));
        lines.push(
          `| ${b} | ${name} | ${layout} | ${drag} | ${m((r) => r.idle)} | ${i((r) => r.relayouts)} / ${i((r) => r.frames)} | ${m((r) => r.interval.median)} / ${m((r) => r.interval.p95)} / ${m((r) => r.interval.max)} | ${i((r) => r.over25)} / ${i((r) => r.over50)} | ${m((r) => r.script.median)} / ${m((r) => r.script.p95)} | ${m((r) => r.work.median)} / ${m((r) => r.work.p95)} / ${m((r) => r.work.max)} | ${m((r) => r.lag.median)} / ${m((r) => r.lag.p95)} / ${m((r) => r.lag.max)} | ${i((r) => r.sizesInDrag)} + ${i((r) => r.sizesAfter)} |`,
        );
      }
console.log(lines.join('\n'));
if (profiles.length) console.log(profiles.join('\n'));
if (OUT) writeFileSync(OUT, [head, '', ...floors, '', ...lines, '', ...profiles, ''].join('\n'));
