// The weather engine's frame loop (owner feedback 4, "Heat", ADR 0091):
// the loop runs at the fastest module's rate, slower modules draw into a
// cache at their own rate, a scaled module always draws through its cache,
// and without window focus the loop drops to the slow rate.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RESIZE_SETTLE_MS, WeatherEngine, paneFills } from '../../src/weather/worker/engine';
import { leftBandOn, setLeftBand } from '../../src/weather/worker/band';
import { type Ctx, type Env, FPS_FAST, FPS_SLOW, FPS_SMOOTH, FPS_STILL, type Module } from '../../src/weather/worker/env';
import { weatherModule } from '../../src/weather/worker/weather';
import { bodyModule } from '../../src/weather/worker/body';
import { Glints } from '../../src/weather/worker/glint';
import { hasRim, onRim, plateRects, rimRects, rimSpans } from '../../src/weather/worker/rimshape';
import { beamHits } from '../../src/weather/worker/beams';
import { themeInfo } from '../../src/weather/palette';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type MainToWorker, type PaneGeom } from '../../src/weather/protocol';

/** A 2d context that accepts every call and records drawImage sources. */
function fakeCtx(canvas: FakeCanvas): Record<string, unknown> {
  const drawn: unknown[] = [];
  const args: unknown[][] = [];
  const grad = { addColorStop() {} };
  return new Proxy(
    { canvas, drawn, args },
    {
      get(t, k) {
        if (k in t) return (t as Record<string | symbol, unknown>)[k];
        if (k === 'drawImage')
          return (...a: unknown[]) => {
            drawn.push(a[0]);
            args.push(a);
          };
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
        // enough for the real modules (weatherModule)
        if (k === 'createImageData' || k === 'getImageData')
          return (...a: number[]) => {
            const w = a.length > 2 ? a[2]! : a[0]!, h = a.length > 2 ? a[3]! : a[1]!;
            return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) };
          };
        if (k === 'createPattern') return () => ({ setTransform() {} });
        if (k === 'measureText') return () => ({ width: 0 });
        return () => {};
      },
      set(t, k, v) {
        (t as Record<string | symbol, unknown>)[k] = v;
        return true;
      },
    },
  );
}
class FakeCanvas {
  ctx: Record<string, unknown>;
  constructor(
    public width: number,
    public height: number,
  ) {
    this.ctx = fakeCtx(this);
  }
  getContext() {
    return this.ctx;
  }
}

const geom: Geometry = {
  W: 800,
  H: 600,
  dpr: 1,
  out: { x: 0, y: 0, w: 800, h: 600 },
  panes: [],
  protect: { solidTop: 560, fadeTop: 520, left: 20 },
  cell: { w: 8, h: 16, size: 14, font: '14px monospace' },
};

/** A test module: counts its frames, fills a rect on the back layer only and remembers that context. */
function mod(id: string, fps: number, scale?: number) {
  const m = {
    id,
    frames: 0,
    backs: [] as unknown[],
    dts: [] as number[],
    init() {},
    resize() {},
    frame(env: Env, dt: number) {
      m.frames++;
      m.backs.push(env.back);
      m.dts.push(dt);
      env.back.fillRect(0, 0, 10, 10);
      return true;
    },
    fps: () => fps,
    scale,
  };
  return m satisfies Module;
}

/**
 * A 60 Hz host with a manual clock: timers and animation frames run in time
 * order. With `jitter` (ms) each animation frame's callback runs up to that
 * late (or early, when negative) against its vsync time, as in a busy worker.
 */
function harness(modules: Module[], jitter = 0, g: Geometry = geom) {
  let now = 1000;
  /** The last vsync's time (the grid; `now` may run a little behind it with jitter). */
  let vs = now;
  let raf: ((t: number) => void)[] = [];
  let timers: { at: number; cb: () => void }[] = [];
  const engine = new WeatherEngine(
    {
      post: () => {},
      requestFrame: (cb) => void raf.push(cb),
      setTimeout: (cb, ms) => void timers.push({ at: now + ms, cb }),
      now: () => now,
    },
    modules,
  );
  const back = new FakeCanvas(Math.round(g.W * g.dpr), Math.round(g.H * g.dpr)), front = new FakeCanvas(Math.round(g.W * g.dpr), Math.round(g.H * g.dpr));
  engine.handle({
    t: 'init',
    back: back as unknown as OffscreenCanvas,
    front: front as unknown as OffscreenCanvas,
    geom: g,
    theme: { bg: '#000000', fg: '#c0c0c0' },
    cats: { ...ALL_CATEGORIES },
    state: { ...DEFAULT_STATE },
    moonSpeed: 1,
  } as MainToWorker);
  /** Advances `ms` in 60 Hz vsyncs. */
  const run = (ms: number): void => {
    const end = now + ms;
    while (now < end) {
      const vsync = (vs += 1000 / 60);
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const t = timers[0];
        if (!t || t.at > vsync) break;
        timers.shift();
        now = Math.max(now, t.at);
        t.cb();
      }
      now = vsync;
      const cbs = raf;
      raf = [];
      if (jitter) now = vsync + Math.max(0, jitter * Math.abs(Math.sin(vsync * 12.9898)));
      for (const cb of cbs) cb(vsync);
      now = Math.max(now, vsync);
    }
  };
  return { engine, run, back: back.ctx, front: front.ctx, send: (m: MainToWorker) => engine.handle(m) };
}

let saved: unknown;
beforeEach(() => {
  saved = (globalThis as Record<string, unknown>).OffscreenCanvas;
  (globalThis as Record<string, unknown>).OffscreenCanvas = FakeCanvas;
});
afterEach(() => {
  (globalThis as Record<string, unknown>).OffscreenCanvas = saved;
});

describe('WeatherEngine frame rate', () => {
  it('runs a slow-only scene at the slow rate, drawing straight on the canvas', () => {
    const sky = mod('sky', FPS_SLOW);
    const h = harness([sky]);
    h.run(200);
    const f0 = h.engine.stats().frames;
    h.run(2000);
    const fps = (h.engine.stats().frames - f0) / 2;
    expect(fps).toBeGreaterThanOrEqual(FPS_SLOW - 1);
    expect(fps).toBeLessThanOrEqual(FPS_SLOW + 1);
    expect(sky.backs.at(-1)).toBe(h.back);
  });

  it('runs at the fastest module rate; a slower module draws into its cache at its own rate', () => {
    const sky = mod('sky', FPS_SLOW), rain = mod('weather', FPS_FAST);
    const h = harness([sky, rain]);
    h.run(500);
    const s0 = sky.frames, r0 = rain.frames;
    h.run(2000);
    expect((rain.frames - r0) / 2).toBeGreaterThanOrEqual(FPS_FAST - 2);
    expect((rain.frames - r0) / 2).toBeLessThanOrEqual(FPS_FAST + 1);
    expect((sky.frames - s0) / 2).toBeLessThanOrEqual(FPS_SLOW + 1);
    expect((sky.frames - s0) / 2).toBeGreaterThanOrEqual(FPS_SLOW - 2);
    expect(sky.backs.at(-1)).not.toBe(h.back); // its cache
    expect(rain.backs.at(-1)).toBe(h.back);
    // the cache is copied onto the canvas every frame
    const drawn = (h.back as unknown as { drawn: unknown[] }).drawn;
    const cache = (sky.backs.at(-1) as { canvas: unknown }).canvas;
    expect(drawn.filter((d) => d === cache).length).toBeGreaterThanOrEqual(2 * (FPS_FAST - 2));
    // its front layer stayed empty, so it is never copied
    expect((h.front as unknown as { drawn: unknown[] }).drawn.length).toBe(0);
    // a cached module still advances by real time
    expect(sky.dts.at(-1)).toBeGreaterThan(0.07);
  });

  it('draws a scaled module through a cache at its resolution', () => {
    const fog = mod('fog', FPS_SLOW, 0.5);
    const h = harness([fog]);
    h.run(300);
    const c = fog.backs.at(-1) as { canvas: FakeCanvas };
    expect(c).not.toBe(h.back);
    expect([c.canvas.width, c.canvas.height]).toEqual([400, 300]);
  });

  it('clears every pixel of an odd-sized half-resolution cache and of the canvases, in their own pixels (the fog\'s edge streaks)', () => {
    // 1601 CSS px (a 1600 px window at DPR 1.2): the fog's cache is 801 px, and W · 0.5 ends half way across its last column
    const fog = mod('fog', FPS_SLOW, 0.5);
    const h = harness([fog], 0, { ...geom, W: 1601, out: { ...geom.out, w: 1601 } });
    h.run(300);
    const cache = fog.backs.at(-1) as Record<string, unknown> & { canvas: FakeCanvas };
    expect([cache.canvas.width, cache.canvas.height]).toEqual([801, 300]);
    const watch = (ctx: Record<string, unknown> & { canvas: FakeCanvas }, k: number) => {
      const clears: number[][] = [];
      let m = [k, 0, 0, k, 0, 0]; // the context's own transform between frames
      const stack: number[][] = [];
      ctx.save = () => void stack.push(m);
      ctx.restore = () => void (m = stack.pop() ?? m);
      ctx.setTransform = (...a: number[]) => void (m = a);
      // a clear in device px: the rect under the transform
      ctx.clearRect = (x: number, y: number, w: number, hh: number) => void clears.push([m[0]! * x + m[4]!, m[3]! * y + m[5]!, m[0]! * w, m[3]! * hh]);
      return clears;
    };
    const cc = watch(cache, 0.5);
    const bc = watch(h.back as Record<string, unknown> & { canvas: FakeCanvas }, 1);
    h.run(1000);
    expect(cc.length).toBeGreaterThan(0);
    for (const c of cc) expect(c).toEqual([0, 0, 801, 300]);
    expect(bc.length).toBeGreaterThan(0);
    for (const c of bc) expect(c).toEqual([0, 0, 1601, 600]);
  });

  it('copies only the region a cached module reports (Module.extent), on the cache\'s pixel grid, not below the mask', () => {
    const fog = { ...mod('fog', FPS_SLOW, 0.5), extent: () => ({ back: { x: 101, y: 50, w: 200, h: 900 }, front: null }) };
    const h = harness([fog]);
    h.run(300);
    const args = (h.back as unknown as { args: unknown[][] }).args;
    const cache = (fog.backs.at(-1) as { canvas: unknown }).canvas;
    const a = args.filter((x) => x[0] === cache).at(-1)!;
    // cache px 48 … 153 (x 101 … 301 at half, padded by 2), rows 23 … 283 (down to solidTop 560 + 2)
    expect(a.slice(1)).toEqual([48, 23, 105, 260, 96, 46, 210, 520]);
  });

  it('crawls at FPS_STILL for still content while the mix rests; a message brings back the slow rate at once', () => {
    const sky = mod('sky', FPS_STILL);
    const h = harness([sky]);
    h.run(1000);
    const f0 = sky.frames;
    h.run(3000);
    expect((sky.frames - f0) / 3).toBeLessThanOrEqual(FPS_STILL + 1);
    expect((sky.frames - f0) / 3).toBeGreaterThanOrEqual(FPS_STILL - 1);
    // an event: the next frame comes within one slow frame, not one still frame
    const f1 = sky.frames;
    h.send({ t: 'event', name: 'darkness.start' });
    h.run(1000 / FPS_SLOW + 20);
    expect(sky.frames).toBeGreaterThan(f1);
    // a moving mix (a new weather value easing in) keeps the floor at FPS_SLOW
    h.send({ t: 'state', s: { weather: '~' }, instant: false });
    h.run(3500);
    const f2 = sky.frames;
    h.run(1000);
    expect(sky.frames - f2).toBeGreaterThanOrEqual(FPS_SLOW - 1);
    // still content draws straight on the canvas (a copy of a full-size cache would cost more)
    expect(sky.backs.at(-1)).toBe(h.back);
  });

  it('gives a module at FPS_STILL its real time step only when it asks (realStep); the others keep DT_MAX (ADR 0201, r24 F2)', () => {
    const sky = mod('sky', FPS_STILL);
    const real = { ...mod('real', FPS_STILL), realStep: true };
    const dts: number[] = [];
    const f = real.frame;
    real.frame = (env, dt) => (dts.push(dt), f(env, dt));
    for (const [m, steps, wall] of [
      [sky, sky.dts, 4.5],
      [real, dts, 6],
    ] as const) {
      const h = harness([m]);
      h.run(2000);
      const n0 = steps.length;
      h.run(6000);
      const got = steps.slice(n0), sum = got.reduce((a, b) => a + b, 0);
      if (m === sky) expect(Math.max(...got)).toBe(0.25);
      else expect(Math.min(...got)).toBeGreaterThan(0.3);
      // 6 s of 3 Hz frames: the clamped module's clock gains 4.5 s, the opted-in one's 6 s (± one frame)
      expect(Math.abs(sum - wall)).toBeLessThan(1 / FPS_STILL + 0.01);
    }
  });

  it('the resting vignette in Gecko at FPS_STILL keeps its 5.5 s breath: its clock runs at real time (ADR 0201, r24 F2)', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0' });
    try {
      const body = bodyModule();
      let clock = 0;
      const frame = body.frame.bind(body);
      body.frame = (env, dt, now) => {
        clock += dt;
        return frame(env, dt, now);
      };
      const h = harness([body]);
      h.send({ t: 'state', s: { position: 'resting' }, instant: true } as MainToWorker);
      // the mix eases in (MIX_TAU 0.9 s) and settles within REST_SETTLED
      h.run(10000);
      expect(body.fps!(h.engine['env'] as Env)).toBe(FPS_STILL);
      const c0 = clock;
      h.run(11000);
      // two breaths (2 × 5.5 s) in 11 s of wall time; at DT_MAX's 0.25 a frame they took 14.7 s
      expect(Math.abs(clock - c0 - 11)).toBeLessThan(1 / FPS_STILL + 0.01);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('runs every module at least at FPS_FAST while a mix value moves, then back at its own rate (owner feedback 56)', () => {
    const sky = mod('sky', FPS_SLOW), fog = mod('fog', FPS_SLOW, 0.5);
    const h = harness([sky, fog]);
    h.run(1000);
    h.send({ t: 'state', s: { weather: '~' }, instant: false });
    h.run(3300); // the dwell, then the clouds ease in
    const s0 = sky.frames, g0 = fog.frames;
    h.run(1000);
    expect(sky.frames - s0).toBeGreaterThanOrEqual(FPS_FAST - 2);
    // a cached module too (fog, at half resolution)
    expect(fog.frames - g0).toBeGreaterThanOrEqual(FPS_FAST - 2);
    h.run(15000);
    const s1 = sky.frames;
    h.run(2000);
    expect((sky.frames - s1) / 2).toBeLessThanOrEqual(FPS_SLOW + 1);
  });

  it('keeps an even cadence on the vsync grid when the animation frames come late (owner feedback 56)', () => {
    for (const fps of [FPS_FAST, FPS_SLOW]) {
      const h = harness([mod('weather', fps)], 5);
      h.run(500);
      h.engine.stats();
      h.run(3000);
      const g = h.engine.stats().gaps;
      expect(g.n).toBeGreaterThan(fps * 3 - 3);
      // every frame on the same number of vsyncs: 2 at 30 fps, 5 at 12
      const want = 1000 / fps;
      expect(g.p50).toBeCloseTo(want, 0);
      expect(g.max).toBeLessThan(want + 1);
    }
  });

  it('drops to the slow rate without window focus', () => {
    const rain = mod('weather', FPS_FAST);
    const h = harness([rain]);
    h.send({ t: 'focus', on: false });
    h.run(300);
    const r0 = rain.frames;
    h.run(2000);
    expect((rain.frames - r0) / 2).toBeLessThanOrEqual(FPS_SLOW + 1);
    h.send({ t: 'focus', on: true });
    h.run(300);
    const r1 = rain.frames;
    h.run(1000);
    expect(rain.frames - r1).toBeGreaterThanOrEqual(FPS_FAST - 2);
  });
});

describe('snow at the screen\'s rate (stage 31b, ADR 0113)', () => {
  let dm: unknown;
  beforeEach(() => {
    dm = (globalThis as Record<string, unknown>).DOMMatrix;
    (globalThis as Record<string, unknown>).DOMMatrix ??= class {};
  });
  afterEach(() => {
    (globalThis as Record<string, unknown>).DOMMatrix = dm;
  });
  /** The real weather module in the 60 Hz harness, the state set at once; its frames per second over 2 s. */
  const rate = (state: Record<string, unknown>, after = 1000) => {
    const h = harness([weatherModule()]);
    h.send({ t: 'state', s: { ...DEFAULT_STATE, ...state }, instant: true });
    h.run(after);
    const f0 = h.engine.stats().frames;
    h.run(2000);
    return { fps: (h.engine.stats().frames - f0) / 2, gaps: h.engine.stats().gaps };
  };

  it('falling snow runs at FPS_SMOOTH on every vsync of a 60 Hz screen', () => {
    const r = rate({ weather: '*' });
    expect(FPS_SMOOTH).toBe(60);
    expect(r.fps).toBeGreaterThanOrEqual(FPS_SMOOTH - 2);
    expect(r.gaps.max).toBeLessThan(1000 / 60 + 1);
  });

  it('rain stays at FPS_FAST', () => {
    const r = rate({ weather: '"' });
    expect(r.fps).toBeGreaterThanOrEqual(FPS_FAST - 2);
    expect(r.fps).toBeLessThanOrEqual(FPS_FAST + 1);
  });

  it('snow that stops runs at FPS_SMOOTH while it fades, then drops back', () => {
    const h = harness([weatherModule()]);
    h.send({ t: 'state', s: { ...DEFAULT_STATE, weather: '*' }, instant: true });
    h.run(1000);
    h.send({ t: 'state', s: { weather: ' ' }, instant: false });
    h.run(5000); // the dwell, then the fade (SNOW_FADE_S) under way
    let f0 = h.engine.stats().frames;
    h.run(1000);
    expect(h.engine.stats().frames - f0).toBeGreaterThanOrEqual(FPS_SMOOTH - 2);
    h.run(15000);
    f0 = h.engine.stats().frames;
    h.run(2000);
    expect((h.engine.stats().frames - f0) / 2).toBeLessThanOrEqual(FPS_SLOW + 1);
  });
});

describe('WeatherEngine rebuilds (performance review, item 110)', () => {
  /** A module counting its init and resize calls. */
  const counting = () => {
    const m = { ...mod('sky', FPS_SLOW), inits: 0, resizes: 0 };
    m.init = () => void m.inits++;
    m.resize = () => void m.resizes++;
    return m;
  };

  it('a theme post with the same background rebuilds nothing; a new one re-inits every module', () => {
    const m = counting();
    const h = harness([m]);
    h.run(100);
    const i0 = m.inits, r0 = m.resizes;
    h.send({ t: 'theme', theme: { bg: '#000000', fg: '#ffffff' } });
    expect([m.inits, m.resizes]).toEqual([i0, r0]);
    h.send({ t: 'theme', theme: { bg: '#f4ecd8', fg: '#202020' } });
    expect([m.inits, m.resizes]).toEqual([i0 + 1, r0 + 1]);
  });

  it('a window drag rebuilds the modules at once, then at most once per RESIZE_SETTLE_MS and once after it', () => {
    const m = counting();
    const h = harness([m]);
    h.run(500);
    const r0 = m.resizes;
    // the first size change: at once (a maximise is right at once)
    h.send({ t: 'geom', g: { ...geom, W: 900 } });
    expect(m.resizes).toBe(r0 + 1);
    // a drag: a step every 16 ms for 1 s
    for (let i = 1; i <= 60; i++) {
      h.send({ t: 'geom', g: { ...geom, W: 900 + i } });
      h.run(1000 / 60);
    }
    const during = m.resizes - r0;
    expect(during).toBeGreaterThanOrEqual(3);
    expect(during).toBeLessThanOrEqual(6);
    h.run(RESIZE_SETTLE_MS + 50);
    // one more after the last step, then nothing
    const after = m.resizes;
    expect(after - r0).toBeLessThanOrEqual(during + 1);
    h.run(1000);
    expect(m.resizes).toBe(after);
  });

  it('leaves an empty front canvas alone: no clear, no mask', () => {
    const h = harness([mod('sky', FPS_SLOW)]);
    h.run(200); // the first frame clears what a canvas may hold
    const calls: string[] = [];
    const f = h.front as Record<string, unknown>;
    f.clearRect = () => void calls.push('clear');
    f.fillRect = () => void calls.push('fill');
    h.run(1000);
    expect(calls).toEqual([]);
  });
});

describe('WeatherEngine borderless panes (owner item 53)', () => {
  it('gives the modules only the framed panes as glass; every pane for placing things away from text', () => {
    let seen: Env | null = null;
    const m = { ...mod('sky', FPS_SLOW), frame(env: Env) { seen = env; return true; } };
    const h = harness([m]);
    const box = { x: 100, y: 50, w: 200, h: 100 };
    const framed = { id: 'group', x: 103, y: 53, w: 194, h: 94, border: 3, label: 'Group', floating: false, z: 0, bg: null, clear: false, box };
    const bare = { ...framed, id: 'ui', x: 400, border: 0, label: 'UI', box: { ...box, x: 400 } };
    h.send({ t: 'geom', g: { ...geom, panes: [framed, bare] } });
    h.run(100);
    expect(seen!.panes.map((p) => p.id)).toEqual(['group']);
    expect(seen!.textPanes.map((p) => p.id)).toEqual(['group', 'ui']);
  });

  it('a clear pane, framed or not, docked or floating, is no glass in the scene; switching it rebuilds the modules at once (ADR 0095 round 2)', () => {
    let seen: Env | null = null;
    let resized = 0;
    const m = { ...mod('sky', FPS_SLOW), frame(env: Env) { seen = env; return true; }, resize() { resized++; } };
    const h = harness([m]);
    const box = { x: 100, y: 50, w: 200, h: 100 };
    const group = { id: 'group', x: 103, y: 53, w: 194, h: 94, border: 3, label: 'Group', floating: false, z: 0, bg: null, clear: false, box };
    const float = { ...group, id: 'comm', x: 403, floating: true, z: 10, box: { ...box, x: 400 } };
    h.send({ t: 'geom', g: { ...geom, panes: [group, float] } });
    h.run(400);
    expect(seen!.panes.map((p) => p.id)).toEqual(['group', 'comm']);
    const before = resized;
    // The float goes clear: out of the scene, the modules rebuilt without waiting for the layout to settle.
    h.send({ t: 'geom', g: { ...geom, panes: [group, { ...float, clear: true }] } });
    expect(resized).toBe(before + 1);
    h.run(50);
    expect(seen!.panes.map((p) => p.id)).toEqual(['group']);
    // Still a text pane (things are placed away from its text).
    expect(seen!.textPanes.map((p) => [p.id, p.clear])).toEqual([['group', false], ['comm', true]]);
    // Its rim is still lit (round 3): in the lit rims, not in the solid panes.
    expect(seen!.rims.map((p) => p.id)).toEqual(['group', 'comm']);
    // The docked one too.
    h.send({ t: 'geom', g: { ...geom, panes: [{ ...group, clear: true }, { ...float, clear: true }] } });
    h.run(50);
    expect(seen!.panes).toEqual([]);
    expect(seen!.rims.map((p) => p.id)).toEqual(['group', 'comm']);
    // A borderless clear pane has no rim to light.
    h.send({ t: 'geom', g: { ...geom, panes: [{ ...group, clear: true, border: 0 }, { ...float, clear: true }] } });
    h.run(50);
    expect(seen!.rims.map((p) => p.id)).toEqual(['comm']);
    // A move only: waits to settle (no rebuild at once).
    const n = resized;
    h.send({ t: 'geom', g: { ...geom, panes: [{ ...group, clear: true, border: 0 }, { ...float, x: 500, clear: true, box: { ...box, x: 497 } }] } });
    expect(resized).toBe(n);
  });
});

describe('WeatherEngine floating panes', () => {
  const box = { x: 100, y: 50, w: 200, h: 100 };
  const pane = (id: string, x: number, o: Partial<PaneGeom> = {}): PaneGeom => ({ id, x, y: 50, w: 200, h: 100, border: 0, label: id, floating: false, z: 0, bg: null, clear: false, box: { ...box, x }, ...o });

  it('paints a tinted pane less the floats in front of it; floats are see-through to the back layer (owner item 57)', () => {
    const docked = pane('timers', 100, { bg: '#102030' });
    const float = pane('ui', 250, { floating: true, z: 10 });
    // the docked pane's tint stops at the float over it; the untinted float paints nothing
    expect(paneFills([docked, float])).toEqual([{ x: 100, y: 50, w: 150, h: 100, bg: '#102030' }]);
    // a tinted float under another float loses the upper one's box; the upper one keeps its whole tint
    const low = pane('group', 100, { floating: true, z: 11, bg: '#203040' });
    const high = pane('map', 150, { floating: true, z: 12, bg: '#304050' });
    expect(paneFills([high, low])).toEqual([
      { x: 150, y: 50, w: 200, h: 100, bg: '#304050' },
      { x: 100, y: 50, w: 50, h: 100, bg: '#203040' },
    ]);
    // a float is in front of every docked pane, whatever the order
    expect(paneFills([float, docked])).toEqual([{ x: 100, y: 50, w: 150, h: 100, bg: '#102030' }]);
  });

  it('draws a tinted float that moved at the next animation frame, whatever the rate', () => {
    const fog = mod('fog', FPS_SLOW);
    const h = harness([fog]);
    const vsync = 1000 / 60;
    /** Runs to just after a drawn frame, then sends `g` and runs one vsync: frames drawn in it. */
    const moveRight = (g: Geometry): number => {
      const n = fog.frames;
      while (fog.frames === n) h.run(vsync);
      const f0 = fog.frames;
      h.send({ t: 'geom', g });
      h.run(vsync + 1);
      return fog.frames - f0;
    };
    const f = pane('group', 100, { floating: true, z: 10, bg: '#102030' });
    h.send({ t: 'geom', g: { ...geom, panes: [f] } });
    h.run(1500);
    expect(moveRight({ ...geom, panes: [{ ...f, x: 140, box: { ...box, x: 140 } }] })).toBe(1);
    // an untinted float moving changes nothing on the canvases: the frame waits for the rate
    const u = pane('ui', 100, { floating: true, z: 10 });
    h.send({ t: 'geom', g: { ...geom, panes: [u] } });
    h.run(1500);
    expect(moveRight({ ...geom, panes: [{ ...u, x: 140, box: { ...box, x: 140 } }] })).toBe(0);
  });
});

describe('frame glints', () => {
  let g: Glints;
  beforeEach(() => {
    g = new Glints(themeInfo('#000000'));
  });
  const p = { x: 100, y: 50, w: 400, h: 200, border: 6, plate: { x: 134, w: 52, y1: 66, lip: 2, r: 4 } };
  /** [x0, x1, y0, y1] of every image copy but the sparkle. */
  const boxes = (args: unknown[][]) => args.filter((a) => a[0] !== g.spark).map((a) => [a[5], (a[5] as number) + (a[7] as number), a[6], (a[6] as number) + (a[8] as number)] as number[]);
  const covers = (bs: number[][], x: number, y: number) => bs.some(([x0, x1, y0, y1]) => x >= x0! && x <= x1! && y >= y0! && y <= y1!);

  it('light the whole hood with the top band, no sparkle over the title (owner item 49, ADR 0123)', () => {
    const f = new FakeCanvas(800, 600).ctx as unknown as Ctx & { args: unknown[][] };
    g.dpr = 1;
    g.line(f, p, 't', 160, 200, 1, 1);
    const top = f.args.splice(0);
    expect(top.every((a) => a[0] !== g.spark)).toBe(true);
    const bs = boxes(top);
    // the hood's body down to its bottom, the band beside it
    expect(covers(bs, 160, 65.5)).toBe(true);
    expect(covers(bs, 120, 55)).toBe(true);
    // not the window beside the hood (no fillets, ADR 0123), not below its rounded corners
    expect(covers(bs, 133.2, 57.5)).toBe(false);
    expect(covers(bs, 125, 60)).toBe(false);
    expect(covers(bs, 134.4, 65.8)).toBe(false);
    // the copies never overlap (an additive glint would show seams)
    for (let i = 0; i < bs.length; i++)
      for (let j = i + 1; j < bs.length; j++) {
        const [a0, a1, b0, b1] = bs[i]!, [c0, c1, d0, d1] = bs[j]!;
        expect(Math.min(a1!, c1!) - Math.max(a0!, c0!) <= 1e-9 || Math.min(b1!, d1!) - Math.max(b0!, d0!) <= 1e-9).toBe(true);
      }
    g.line(f, p, 'b', 160, 200, 1, 1);
    expect(f.args.some((a) => a[0] === g.spark)).toBe(true);
  });

  it('keep inside the rim\'s rounded corners (owner item 45)', () => {
    for (const d of [1, 2]) {
      const f = new FakeCanvas(800, 600).ctx as unknown as Ctx & { args: unknown[][] };
      g.dpr = d;
      for (const side of ['t', 'b'] as const) g.line(f, p, side, 120, 80, 1);
      for (const side of ['l', 'r'] as const) g.line(f, p, side, 60, 80, 1);
      const bs = boxes(f.args);
      // the box's very corners are outside the 4 px rounding; the rim next to them is lit
      for (const [x, y] of [[100.2, 50.2], [499.8, 50.2], [100.2, 249.8], [499.8, 249.8]] as const) expect(covers(bs, x, y)).toBe(false);
      for (const [x, y] of [[104.5, 50.5], [100.5, 54.5], [104.5, 249.5], [499.5, 54.5]] as const) expect(covers(bs, x, y)).toBe(true);
    }
    g.dpr = 1;
  });
});

describe('docks in the scene (ADR 0178, stage 82 part D)', () => {
  /** The right dock: its band toward the game from y 0 to 560, the input row's edge under it (b). */
  const dock = (o: Partial<PaneGeom> = {}): PaneGeom => ({
    id: 'dock:right',
    x: 600,
    y: 0,
    w: 200,
    h: 560,
    border: 6,
    label: '',
    floating: false,
    z: 0,
    clear: false,
    bg: null,
    box: { x: 598, y: 0, w: 202, h: 560 },
    rims: [{ side: 'l', a0: 0, a1: 560 }],
    ...o,
  });
  /** A docked pane: borderless, no tint (it lies on the dock's surface). */
  const docked: PaneGeom = { id: 'group', x: 610, y: 20, w: 180, h: 200, border: 0, label: 'Group', floating: false, z: 0, clear: false, bg: null, box: { x: 610, y: 20, w: 180, h: 200 } };

  it('a dock is one entry: glass in the scene and a lit rim, its rims carried; its docked panes are neither', () => {
    let seen: Env | null = null;
    const m = { ...mod('sky', FPS_SLOW), frame(env: Env) { seen = env; return true; } };
    const h = harness([m]);
    h.send({ t: 'geom', g: { ...geom, panes: [dock(), docked] } });
    h.run(100);
    expect(seen!.panes.map((p) => p.id)).toEqual(['dock:right']);
    expect(seen!.rims.map((p) => p.id)).toEqual(['dock:right']);
    expect(seen!.panes[0]!.rims).toEqual([{ side: 'l', a0: 0, a1: 560 }]);
    expect(seen!.panes[0]!.plate).toBeUndefined();
    expect(seen!.textPanes.map((p) => p.id)).toEqual(['dock:right', 'group']);
    // a pane has no `rims` key at all
    expect('rims' in seen!.textPanes[1]!).toBe(false);
    // clear: its rim still lit, no glass; border off: neither (as a borderless pane)
    h.send({ t: 'geom', g: { ...geom, panes: [dock({ clear: true }), docked] } });
    h.run(50);
    expect(seen!.panes).toEqual([]);
    expect(seen!.rims.map((p) => p.id)).toEqual(['dock:right']);
    h.send({ t: 'geom', g: { ...geom, panes: [dock({ border: 0 }), docked] } });
    h.run(50);
    expect(seen!.panes).toEqual([]);
    expect(seen!.rims).toEqual([]);
  });

  it('a glass dock with a tint fills its whole box; its docked panes none', () => {
    expect(paneFills([dock({ bg: '#102030' }), docked])).toEqual([{ x: 600, y: 0, w: 200, h: 560, bg: '#102030' }]);
  });

  it('rim spans: a pane\'s whole side, a dock\'s rims on that side clamped to its box', () => {
    const d = dock({ rims: [{ side: 'l', a0: -20, a1: 300 }, { side: 'l', a0: 400, a1: 700 }, { side: 'b', a0: 590, a1: 900 }] });
    const spans = (p: PaneGeom, s: 't' | 'b' | 'l' | 'r') => {
      const o: number[][] = [];
      rimSpans(p, s, (a, b) => void o.push([a, b]));
      return o;
    };
    expect(spans(d, 'l')).toEqual([[0, 300], [400, 560]]);
    expect(spans(d, 'b')).toEqual([[600, 800]]);
    expect(spans(d, 't')).toEqual([]);
    expect([hasRim(d, 't'), hasRim(d, 'r'), hasRim(d, 'l')]).toEqual([false, false, true]);
    expect([onRim(d, 'l', 350), onRim(d, 'l', 350, 60), onRim(d, 'l', 100)]).toEqual([false, true, true]);
    expect(spans(docked, 't')).toEqual([[610, 790]]);
    expect(onRim(docked, 'r', 100)).toBe(true);
  });

  it('rimRects on a dock: only its rims, square cornered, `th` deep from the outer edge; never a hood', () => {
    const d = dock({ rims: [{ side: 'l', a0: 0, a1: 300 }, { side: 't', a0: 650, a1: 750 }], plate: { x: 640, w: 40, y1: 20, lip: 2, r: 4 } });
    for (const dpr of [1, 2]) {
      const out: number[] = [];
      rimRects(out, d, 'l', -100, 1000, 6, dpr);
      expect(out).toEqual([600, 0, 6, 300]);
      out.length = 0;
      rimRects(out, d, 'l', 100, 200, 2, dpr);
      expect(out).toEqual([600, 100, 2, 100]);
      out.length = 0;
      rimRects(out, d, 't', 0, 1000, 3, dpr);
      expect(out).toEqual([650, 0, 100, 3]);
      out.length = 0;
      for (const s of ['r', 'b'] as const) rimRects(out, d, s, 0, 1000, 6, dpr);
      plateRects(out, d, 0, 1000, dpr);
      expect(out).toEqual([]);
    }
    // a pane keeps its rounded corners: the corner column is shallower than the middle
    const pane = { x: 100, y: 50, w: 400, h: 200, border: 6 };
    const o: number[] = [];
    rimRects(o, pane, 't', 100, 500, 6, 1);
    expect(o[1]).toBeGreaterThan(50);
  });

  it('glints on a dock only along its rims; a sparkle only on one', () => {
    const g = new Glints(themeInfo('#000000'));
    g.dpr = 1;
    const f = new FakeCanvas(800, 600).ctx as unknown as Ctx & { args: unknown[][] };
    const d = dock();
    g.line(f, d, 't', 700, 80, 1, 1);
    expect(f.args).toEqual([]);
    g.line(f, d, 'l', 200, 80, 1, 1);
    const lit = f.args.filter((a) => a[0] !== g.spark);
    expect(lit.length).toBe(1);
    expect(lit[0]!.slice(5)).toEqual([600, 160, 6, 80]);
    expect(f.args.some((a) => a[0] === g.spark)).toBe(true);
    // near: the shooting star by the dock's top edge (no rim there) adds nothing; by its game-side edge one glint
    expect(g.near([d], 700, 2, 48, 1, 0, 0.7, 70)).toBe(false);
    expect(g.near([d], 590, 200, 48, 1, 0, 0.7, 70)).toBe(true);
  });

  it('a beam glints on a dock only where it crosses a rim', () => {
    const sx = 100, sy = -300;
    const at = (x: number, y: number) => ({ a: Math.atan2(y - sy, x - sx), hw: 0.01, k: 1 });
    // into the dock through its top (the screen's edge, no rim) and out through its right: nothing
    expect(beamHits([dock()], sx, sy, at(700, 0), [])).toHaveLength(0);
    // through the game-side rim
    const hits = beamHits([dock()], sx, sy, at(600, 300), []);
    expect(hits.map((h) => h.side)).toEqual(['l']);
    expect(hits[0]!.c).toBeCloseTo(300, 3);
  });

  describe('the weather module', () => {
    let dm: unknown;
    beforeEach(() => {
      dm = (globalThis as Record<string, unknown>).DOMMatrix;
      (globalThis as Record<string, unknown>).DOMMatrix ??= class {};
    });
    afterEach(() => {
      (globalThis as Record<string, unknown>).DOMMatrix = dm;
    });
    /** Snow on a scene with `d` and a docked pane: the front layer's copies of the dusting canvases [source w, h, dest x, y, w, h]. */
    const snowOn = (d: PaneGeom): number[][] => {
      const h = harness([weatherModule()]);
      h.send({ t: 'state', s: { ...DEFAULT_STATE, weather: '*' }, instant: true });
      h.run(500);
      h.send({ t: 'geom', g: { ...geom, panes: [d, docked] } });
      (h.front as { args: unknown[][] }).args.length = 0;
      h.run(3000);
      return (h.front as { args: unknown[][] }).args
        .filter((a) => a[0] instanceof FakeCanvas && a.length === 9)
        .map((a) => [(a[0] as FakeCanvas).width, (a[0] as FakeCanvas).height, ...(a.slice(5) as number[])])
        // the dusting (W wide) and the cling (CLING_W per side rim, H tall) only
        .filter(([w, hh]) => w === 800 || (hh === 600 && w! <= 12));
    };

    it('snow rests on a dock\'s top rim only, square ended, and clings along its side rim; never on its docked panes', () => {
      const side = snowOn(dock());
      // no top rim: no dusting row, only the cling down the game-side band, from the band's outer edge, above the mask
      expect(side.filter(([w]) => w === 800)).toEqual([]);
      const cling = side.filter(([, hh]) => hh === 600);
      expect(cling.length).toBeGreaterThan(0);
      for (const [, , x, y, w, hh] of cling) expect([x, y, w, y! + hh!]).toEqual([600, 0, 3, 520]);
      // a top rim (a dock under the game, say): the dusting along it, only there
      const top = snowOn(dock({ y: 300, h: 260, box: { x: 598, y: 300, w: 202, h: 260 }, rims: [{ side: 't', a0: 650, a1: 750 }] }));
      const rows = top.filter(([w]) => w === 800);
      expect(rows.length).toBeGreaterThan(0);
      for (const [, , x, y, w] of rows) expect([x, y, w]).toEqual([650, 300, 100]);
      expect(top.filter(([, hh]) => hh === 600)).toEqual([]);
      // nothing anywhere at a docked pane's top
      expect([...side, ...top].some(([, , , y]) => y === docked.y)).toBe(false);
    });

    it('rain and lightning over a dock run without errors (no rivulets, no hood)', () => {
      const h = harness([weatherModule()]);
      h.send({ t: 'state', s: { ...DEFAULT_STATE, weather: '"' }, instant: true });
      h.send({ t: 'geom', g: { ...geom, panes: [dock({ rims: [{ side: 'l', a0: 0, a1: 400 }, { side: 'b', a0: 0, a1: 800 }], h: 400 }), docked] } });
      h.run(3000);
      h.send({ t: 'event', name: 'strike' });
      expect(() => h.run(3000)).not.toThrow();
    });
  });
});

describe('the left band follows the layout the worker is told (ADR 0136 §11)', () => {
  afterEach(() => setLeftBand(true));

  /** The real engine (a test module in it) initialised with `g`, as the worker does on `init`. */
  function init(g: Geometry): WeatherEngine {
    const engine = new WeatherEngine({ post: () => {}, requestFrame: () => {}, setTimeout: () => {}, now: () => 1000 }, [mod('m', FPS_FAST)]);
    engine.handle({
      t: 'init',
      back: new FakeCanvas(g.W, g.H) as unknown as OffscreenCanvas,
      front: new FakeCanvas(g.W, g.H) as unknown as OffscreenCanvas,
      geom: g,
      theme: { bg: '#000000', fg: '#c0c0c0' },
      cats: { ...ALL_CATEGORIES },
      state: { ...DEFAULT_STATE },
      moonSpeed: 1,
    } as MainToWorker);
    return engine;
  }

  it('init with noBand switches the band off; an init without the key has it on (the flag does not stick)', () => {
    expect(leftBandOn()).toBe(true);
    init({ ...geom, W: 390, H: 844, noBand: true });
    expect(leftBandOn()).toBe(false);
    init(geom);
    expect(leftBandOn()).toBe(true);
    init({ ...geom, noBand: false });
    expect(leftBandOn()).toBe(true);
  });

  it('a later layout message carries it too', () => {
    const engine = init(geom);
    expect(leftBandOn()).toBe(true);
    engine.handle({ t: 'geom', g: { ...geom, noBand: true } });
    expect(leftBandOn()).toBe(false);
    engine.handle({ t: 'geom', g: { ...geom } });
    expect(leftBandOn()).toBe(true);
  });
});
