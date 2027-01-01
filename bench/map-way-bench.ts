// The way to a room (stage 109 session 5b, ADR 0219): what a long way and
// the player's own pins cost, against the same map without them.
//
//   npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 5565 --strictPort &
//   node bench/map-way-bench.ts --part ways
//   node bench/map-way-bench.ts --part map --url http://localhost:5565 [--browser chromium] [--rounds 4] [--shot file.png]
//
// `ways`: in Node, the search for the longest ways of the bundled map (the
// worker runs it once when a way is asked for, and once per step that
// leaves it), and a step along one.
//
// `map`: one page at the owner's geometry (1728 × 1000, ratio 2), headless,
// weather off, the Map pane some 990 × 740. Two states in turn, round by round:
// `plain`, and `way` = a way of 314 steps and 60 pins of the player's along
// it, all at work in the scene. In each:
// - pan:  a drag's `pan` to the frame that shows it, one after the other, at
//         the home zoom and 14 steps of the wheel out (`wide`: most of the way is seen). No shorter than the screen's own beat.
// - draw: what the worker's part of each of those frames takes; `gpu` with it
//         waiting for the card in every frame.
// - text: a step to the next room of the way and a line of text in the same
//         bytes from MUME, receipt → painted.
// - lead: the way is asked for → its words are on the page.

import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { inflateSync } from 'node:zlib';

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
const { readMm2 } = await import('../src/map/mm2');
const { wayFrom, wayTo } = await import('../src/map/find');
const { pathTree } = await import('../src/map/search');
const { roomHash } = await import('../src/map/model');

const argv = process.argv.slice(2);
const opt = (name: string, def: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1]! : def;
};
const map = await readMm2(new Uint8Array(readFileSync(new URL('../public/map/arda.mm2', import.meta.url))), async (z) => new Uint8Array(inflateSync(z)));
const power = (() => {
  try {
    return `mains ${readFileSync('/sys/class/power_supply/AC/online', 'utf8').trim() === '1' ? 'yes' : 'NO'}, battery ${readFileSync('/sys/class/power_supply/BAT0/status', 'utf8').trim()}`;
  } catch {
    return 'power unknown';
  }
})();
const inn = map.names.indexOf('Sign of the Prancing Pony Inn');
const goal = map.names.indexOf('Cobblers Market');

if (opt('part', 'ways') === 'ways') {
  // The farthest rooms from some places all over the map.
  const from = [inn, ...Array.from({ length: 11 }, (_, i) => Math.floor((map.roomCount * (i + 0.5)) / 11))];
  const found: { from: number; to: number; steps: number }[] = [];
  for (const f of from) {
    const { cost, prev } = pathTree(map, f);
    const n = new Int32Array(map.roomCount).fill(-1);
    n[f] = 0;
    const steps = (r: number): number => {
      const up: number[] = [];
      for (; n[r]! < 0; r = prev[r]!) up.push(r);
      let at = n[r]!;
      for (const u of up.reverse()) n[u] = ++at;
      return at;
    };
    let to = f;
    for (let r = 0; r < map.roomCount; r++) if (cost[r] !== Infinity && steps(r) > n[to]!) to = r;
    if (to !== f) found.push({ from: f, to, steps: n[to]! });
  }
  found.sort((a, b) => b.steps - a.steps);
  const time = (n: number, f: () => unknown, before = () => {}): number[] => Array.from({ length: n }, () => {
    before();
    const t = performance.now();
    f();
    return performance.now() - t;
  });
  console.log(`map-way-bench, ways: ${map.roomCount} rooms, Node ${process.version}, load ${L.loadavg()}, ${power}`);
  for (const w of found.slice(0, 5)) {
    // (The tree of ways from a room is kept till another's is asked for: one in between.)
    let k = 0;
    const other = () => void pathTree(map, (++k * 37) % map.roomCount);
    const all = L.dist(time(40, () => wayTo(map, w.from, w.to), other));
    const way = wayTo(map, w.from, w.to)!;
    const step = L.dist(time(200, () => wayFrom(map, way, way.rooms[1]!)));
    console.log(`  ${String(w.steps).padStart(4)} steps  worked out ${L.fd(all, L.f2)} ms, a step along it ${L.fd(step, L.f3)} ms (median / p95 / max)`);
  }
  process.exit(0);
}

const way = wayTo(map, inn, goal)!;
// (As roomKey, src/map/own-notes.ts, which Node cannot load as it is.)
const key = (r: number) => ({ server: map.serverId[r] || 0, hash: roomHash(map, r), name: map.names[r]!, x: map.x[r]!, y: map.y[r]!, z: map.z[r]! });
const notes = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, text: `Pin ${i}`, pin: 'pin', color: 0xffaf00, ...key(way.rooms[1 + Math.floor((i * (way.rooms.length - 2)) / 60)]!) }));
const step = (i: number) => {
  const r = way.rooms[i]!;
  return `Room.Info ${JSON.stringify({ ...(map.serverId[r] ? { id: map.serverId[r] } : {}), name: map.names[r], desc: map.descs[r], exits: {} })}`;
};
const walk = Array.from({ length: 40 }, (_, i) => step(i + 1));

const which = opt('browser', 'chromium') as 'chromium' | 'firefox';
const t = await L.launchTarget(which === 'chromium' ? 'chromium-gpu' : 'firefox', L.OWNER, [], { headless: true });
console.log(`map-way-bench, map: ${which} headless, ${await L.glRenderer(t.browser)}, ${L.geometryText(L.OWNER)}, way ${way.steps.length} steps, ${notes.length} pins, load ${L.loadavg()}, ${power}`);
const page = await L.openBench(t, opt('url', 'http://localhost:5565'), { settings: { panes: { map: { on: true } }, weather: { enabled: false } } });
await page.waitForFunction(() => document.querySelector<HTMLElement>('.wc-pane-map .wc-pane-content')?.dataset.mapDrawnMs !== undefined, undefined, { timeout: 60_000 });
await page.evaluate(() => {
  const app = window.__wcBench!.app!;
  window.__wcBench!.connectFake();
  type Client = { worker: Worker; guide(m: unknown): void; pan(x: number, y: number): void; zoom(n: number, x: number, y: number): void };
  const client = (app.cockpit.pane('map') as unknown as { client: Client }).client;
  const wait: Record<string, (() => void)[]> = {};
  client.worker.addEventListener('message', (e: MessageEvent<{ t: string }>) => wait[e.data.t]?.splice(0).forEach((f) => f()));
  const next = (t: string, ms = 2000) => new Promise<void>((done) => ((wait[t] ??= []).push(done), setTimeout(done, ms)));
  Object.assign(window, { __way: { client, next } });
});
type Hook = { __way: { client: { guide(m: unknown): void; pan(x: number, y: number): void; zoom(n: number, x: number, y: number): void }; next(t: string, ms?: number): Promise<void> } };
const guide = (m: unknown) => page.evaluate((m) => (window as unknown as Hook).__way.client.guide(m), m);
const gmcp = (s: string) => page.evaluate((s) => window.__wcBench!.deliver(Uint8Array.from([255, 250, 201, ...new TextEncoder().encode(s), 255, 240])), s);
await page.evaluate(() => {
  window.__wcBench!.settings!.update((d) => {
    for (const k of ['left', 'right', 'top', 'bottom'] as const) d.layout.docks[k].tracks = d.layout.docks[k].tracks.flatMap((t) => {
      const items = t.items.filter((i) => 'parts' in i || i.id !== 'map');
      return items.length > 0 ? [{ ...t, items }] : [];
    });
    d.layout.floating = [...d.layout.floating.filter((f) => f.id !== 'map'), { id: 'map', x: 30, y: 2, w: 100, h: 42 }];
  });
  // (IAC WILL GMCP.)
  window.__wcBench!.deliver(Uint8Array.from([255, 251, 201]));
});
await L.pause(1500);
await gmcp(step(0));
await L.pause(1500);
if (await page.evaluate(() => document.querySelector<HTMLElement>('.wc-pane-map .wc-pane-content')!.dataset.mapRoom) !== String(inn)) throw new Error('the map does not know where they are');
/** The worker waits for the card in every frame, or not. */
const finish = async (on: boolean) => {
  for (const w of page.workers())
    await w
      .evaluate((on) => {
        const g = globalThis as unknown as { __real?: () => ImageBitmap; __fin: boolean; __cost: number[]; OffscreenCanvas?: typeof OffscreenCanvas };
        const P = g.OffscreenCanvas?.prototype;
        if (!P) return;
        g.__fin = on;
        if (g.__real) return;
        const real = (g.__real = P.transferToImageBitmap);
        // (A frame begins with the first of these calls after the last frame's picture was taken.)
        let began = 0;
        g.__cost = [];
        const GL = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
        for (const k of ['viewport', 'clear', 'bindFramebuffer', 'useProgram']) {
          const f = GL[k]!;
          GL[k] = function (this: unknown, ...a: unknown[]) {
            began ||= performance.now();
            return f.apply(this, a);
          };
        }
        P.transferToImageBitmap = function (this: OffscreenCanvas) {
          const gl = g.__fin ? this.getContext('webgl2') : null;
          if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
          const b = real.call(this);
          g.__cost.push(performance.now() - began);
          began = 0;
          return b;
        };
      }, on)
      .catch(() => undefined);
};
/** What the worker's frames took since this was asked last, ms. */
const costs = async (): Promise<number[]> => {
  const all = await Promise.all(page.workers().map((w) => w.evaluate(() => (globalThis as unknown as { __cost?: number[] }).__cost?.splice(0) ?? []).catch(() => [])));
  return all.flat();
};
const pan = (n: number) =>
  page.evaluate(async (n) => {
    const { client, next } = (window as unknown as Hook).__way;
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const frame = next('frame');
      const t = performance.now();
      client.pan(i % 40 < 20 ? 6 : -6, i % 20 < 10 ? 3 : -3);
      await frame;
      out.push(performance.now() - t);
    }
    return out.slice(5);
  }, n);
const canvas = (await page.locator('.wc-map-canvas').boundingBox())!;
console.log(`  map ${Math.round(canvas.width)} × ${Math.round(canvas.height)} CSS px`);

const got: Record<string, Record<string, number[]>> = {};
const put = (what: string, state: string, xs: number[]) => ((got[what] ??= {})[state] ??= []).push(...xs);
const ROUNDS = Number(opt('rounds', '4'));
for (let round = 0; round < ROUNDS * 2; round++) {
  const state = (round + (round >> 1)) % 2 ? 'way' : 'plain';
  const on = state === 'way';
  await gmcp(step(0));
  await guide({ t: 'home' });
  await guide({ t: 'own', notes: on ? notes : [], drawn: on });
  if (on) {
    const ms = await page.evaluate(async (to) => {
      const { client, next } = (window as unknown as Hook).__way;
      const words = next('wayNow');
      const t = performance.now();
      client.guide({ t: 'way', to });
      await words;
      return performance.now() - t;
    }, goal);
    put('lead', state, [ms]);
  } else await guide({ t: 'way', to: null });
  await L.pause(600);
  for (const zoom of ['home', 'wide'] as const) {
    if (zoom === 'wide') await page.evaluate(([x, y]) => (window as unknown as Hook).__way.client.zoom(-14, x!, y!), [canvas.width / 2, canvas.height / 2]);
    await L.pause(700);
    if (on && zoom === 'wide' && round < 2 && opt('shot', '')) await page.screenshot({ path: opt('shot', '') });
    for (const gpu of [false, true]) {
      await finish(gpu);
      await costs();
      const ms = await pan(65);
      if (!gpu) put(`pan ${zoom}`, state, ms);
      put(`draw ${zoom}${gpu ? ' gpu' : ''}`, state, (await costs()).slice(5));
    }
    await finish(false);
  }
  await page.evaluate(([x, y]) => (window as unknown as Hook).__way.client.zoom(14, x!, y!), [canvas.width / 2, canvas.height / 2]);
  await guide({ t: 'home' });
  await L.pause(700);
  const text: number[] = [];
  for (const [i, s] of walk.entries()) {
    text.push(
      await page.evaluate(
        async ([s, line]) => {
          const b = window.__wcBench!;
          const text = new TextEncoder();
          const bytes = Uint8Array.from([255, 250, 201, ...text.encode(s!), 255, 240, ...text.encode(line!)]);
          const painted = b.waitFlush();
          const t = performance.now();
          b.deliver(bytes);
          const f = await painted;
          return f.start + f.frame - t;
        },
        [s, `You walk on, step ${i}.\r\n`],
      ),
    );
    await L.pause(25 + Math.random() * 40);
  }
  put('text', state, text);
  await L.pause(300);
  const [at, says] = await page.evaluate(() => [document.querySelector<HTMLElement>('.wc-pane-map .wc-pane-content')!.dataset.mapRoom, document.querySelector('.wc-mw-count')?.textContent]);
  if (at !== String(way.rooms[walk.length])) throw new Error(`the walk ended in room ${at}`);
  if (on && says !== `${way.steps.length - walk.length} steps`) throw new Error(`the card says ${says}`);
}
console.log('| what | without ms | way and pins ms |\n| --- | --- | --- |');
const say = (xs?: number[]) => (xs ? `${L.fd(L.dist(xs), L.f2)} (${xs.length})` : '');
for (const [what, by] of Object.entries(got)) console.log(`| ${what} | ${say(by.plain)} | ${say(by.way)} |`);
console.log(`median / p95 / max (n); load ${L.loadavg()}`);
await t.browser.close();
