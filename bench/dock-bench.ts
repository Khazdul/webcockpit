// Dock frame pacing (stage 82 G, ADR 0178): the default layout over rain,
// one build against another (main before the stage against the branch), and
// the three dock themes against each other. Headless only: the numbers are
// the main thread's animation frames (rAF), not the compositor's
// (CLAUDE.md, "Measuring smoothness"); headless Firefox is software
// WebRender.
//
//   npx vite build --outDir /tmp/a && npx vite preview --outDir /tmp/a --port 5321 --strictPort &
//   node bench/dock-bench.ts --url base=http://localhost:5321,branch=http://localhost:5322 \
//     [--variants base:-,branch:iron,branch:braid,branch:light] [--browsers chromium,firefox]
//     [--runs 3] [--bg glass] [--out file.md]
//
// A variant is `<url name>:<dock theme>`; `-` sends no dockLook (a build
// without it). Per variant and round, a fresh page at the owner's geometry
// (1728 × 1000, ratio 2), the default layout (map on, no GMCP: an empty
// map), weather effects on and pinned to rain by day, 6 s to ease in, then:
// - idle:  4 s of our own rAF loop with nothing fed (interval median / p95, fps);
// - text:  60 fixture frames through the fake socket 20–80 ms apart (after 30
//          unmeasured): receipt → painted (the probe's `inject`), and the rAF
//          intervals meanwhile (busy).
// Rounds are interleaved (every variant once per round, per browser).

import { readFileSync, writeFileSync } from 'node:fs';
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
type Dist = import('./lib').Dist;

const argv = process.argv.slice(2);
const opt = (name: string, def: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1]! : def;
};
const URLS = new Map(
  opt('url', '')
    .split(',')
    .filter(Boolean)
    .map((kv) => kv.split('=') as [string, string]),
);
if (URLS.size === 0) throw new Error('--url name=http://…[,name=…] is required');
const VARIANTS = opt('variants', [...URLS.keys()].map((n) => `${n}:iron`).join(','))
  .split(',')
  .map((v) => {
    const [url, theme] = v.split(':') as [string, string];
    if (!URLS.has(url)) throw new Error(`unknown url ${url}`);
    return { name: `${url}${theme === '-' ? '' : `:${theme}`}`, url: URLS.get(url)!, theme: theme === '-' ? null : theme };
  });
const BROWSERS = opt('browsers', 'chromium,firefox').split(',') as Array<'chromium' | 'firefox'>;
const RUNS = Number(opt('runs', '3'));
const BG = opt('bg', 'glass');
const OUT = opt('out', '');
const RAIN = { weather: '"', clock: 'day', moonUp: false };

const fixture = listFixtures().at(-1);
const logText = readFileSync(fixture ? fixture.path : new URL('../tests/fixtures/map-demo.log', import.meta.url).pathname, 'utf8');

interface Result {
  idle: Dist;
  fps: number;
  busy: Dist;
  text: Dist;
  docks: number;
  weather: boolean;
}

async function measure(t: import('./lib').Target, v: (typeof VARIANTS)[number]): Promise<Result> {
  const settings = {
    panes: { map: { on: true } },
    weather: { enabled: true },
    ...(v.theme ? { dockLook: { theme: v.theme, color: 'black', border: true, background: BG } } : {}),
  };
  const page = await L.openBench(t, v.url, { settings });
  const ok = await page.evaluate(async (pin) => {
    const ctl = await window.__wcBench!.app!.weather?.settled();
    if (!ctl) return false;
    await ctl.engine!.ready;
    ctl.pin(pin as never);
    return true;
  }, RAIN);
  if (!ok) throw new Error(`${t.name} ${v.name}: the weather effects did not start`);
  await page.evaluate(() => window.__wcBench!.connectFake());
  await L.pause(6000);
  const docks = await page.evaluate(() => document.querySelectorAll('.wc-cockpit > .wc-dock').length);
  const weather = await page.evaluate(() => document.querySelector('.wc-cockpit[data-weather]') !== null);
  if (v.theme) {
    const got = await page.evaluate(() => (document.querySelector('.wc-cockpit') as HTMLElement).dataset.dockTheme ?? '');
    if (got !== v.theme) throw new Error(`${v.name}: the cockpit draws dock theme "${got}"`);
  }
  await page.evaluate(() => {
    const m = { d: [] as number[], run: true };
    (window as unknown as { __db: typeof m }).__db = m;
    let last = performance.now();
    const f = () => {
      const now = performance.now();
      m.d.push(now - last);
      last = now;
      if (m.run) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await L.pause(4000);
  const idle = await page.evaluate(() => (window as unknown as { __db: { d: number[] } }).__db.d.slice(2));
  const N = 60;
  const WARM = 30;
  const total = await page.evaluate(([text, k]) => window.__wcBench!.loadFrames(text!, 1, k!), [logText, N + WARM] as const);
  const text: number[] = [];
  let mark = 0;
  for (let i = 0; i < total; i++) {
    if (i === WARM) mark = await page.evaluate(() => (window as unknown as { __db: { d: number[] } }).__db.d.length);
    const r = await page.evaluate((k) => window.__wcBench!.inject(k), i);
    if (i >= WARM) text.push(r.toPaint);
    await L.pause(20 + Math.random() * 60);
  }
  const busy = await page.evaluate((m) => {
    const db = (window as unknown as { __db: { d: number[]; run: boolean } }).__db;
    db.run = false;
    return db.d.slice(m);
  }, mark);
  await L.closePage(page);
  const mean = idle.reduce((a, b) => a + b, 0) / Math.max(1, idle.length);
  return { idle: L.dist(idle), fps: 1000 / mean, busy: L.dist(busy), text: L.dist(text), docks, weather };
}

const med = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)]! : NaN;
};
const rows: Array<{ browser: string; variant: string; run: number; load: string; r: Result }> = [];
console.log(`dock-bench: ${VARIANTS.map((v) => v.name).join(', ')} × ${BROWSERS.join('/')} × ${RUNS} runs, bg ${BG}, load ${L.loadavg()}`);
for (const b of BROWSERS) {
  const t = await L.launchTarget(b === 'chromium' ? 'chromium-gpu' : 'firefox', L.OWNER, [], { headless: true });
  for (let run = 1; run <= RUNS; run++) {
    for (const v of VARIANTS) {
      const load = L.loadavg();
      const r = await measure(t, v);
      rows.push({ browser: b, variant: v.name, run, load, r });
      console.log(
        `  ${b.padEnd(8)} ${v.name.padEnd(14)} run ${run}  fps ${L.f1(r.fps).padStart(5)}  idle ${L.f1(r.idle.median)}/${L.f1(r.idle.p95)}  busy ${L.f1(r.busy.median)}/${L.f1(r.busy.p95)}/${L.f1(r.busy.max)}  text ${L.f1(r.text.median)}/${L.f1(r.text.p95)}  docks ${r.docks}${r.weather ? '' : '  NO WEATHER'}  load ${load}`,
      );
    }
  }
  await t.browser.close();
}

// The median over the runs of each run's statistic.
const lines = [
  '| browser | variant | fps | idle median / p95 ms | busy median / p95 / max ms | text → painted median / p95 ms |',
  '| --- | --- | --- | --- | --- | --- |',
];
for (const b of BROWSERS) {
  for (const v of VARIANTS) {
    const rs = rows.filter((x) => x.browser === b && x.variant === v.name).map((x) => x.r);
    const m = (f: (r: Result) => number) => L.f1(med(rs.map(f)));
    lines.push(
      `| ${b} | ${v.name} | ${m((r) => r.fps)} | ${m((r) => r.idle.median)} / ${m((r) => r.idle.p95)} | ${m((r) => r.busy.median)} / ${m((r) => r.busy.p95)} / ${m((r) => r.busy.max)} | ${m((r) => r.text.median)} / ${m((r) => r.text.p95)} |`,
    );
  }
}
console.log(lines.join('\n'));
if (OUT) writeFileSync(OUT, `${lines.join('\n')}\n\n${rows.map((x) => `${x.browser} ${x.variant} run ${x.run}: ${JSON.stringify({ fps: x.r.fps, idle: x.r.idle, busy: x.r.busy, text: x.r.text, load: x.load })}`).join('\n')}\n`);
