// Stage 95 (ADR 0194): the weather's page path. While the sky's content
// runs at PAGE_MAX_FPS or slower the engine draws on a pair of its own and posts
// each frame as bitmaps; faster, it draws on the transferred placeholders
// and tells the page after the first frame there; it goes back to the page
// path PAGE_HOLD_MS after the last fast frame, with a whole frame that
// shows the page pair. The page side (PageFrames) draws the frames, swaps
// the pairs' visibility and closes every bitmap.
//
// Stage 96 (ADR 0195): PAGE_MAX_FPS is 15 (a night at FPS_SLOW and a cloudy
// day drawn on the CPU go on the page path), and each frame is a copy of
// the canvases (`copyBitmap`, async), posted in the order drawn, also
// across a switch to the placeholders.
//
// Stage 102 (ADR 0195's addendum of 2026-12-10): the page path is Gecko's
// only. The page asks for it (`init.page`) only there (`weatherPagePath`);
// in every other engine (Chromium, WebKit) the engine gets no `page`, makes
// no pair of its own, posts no frame and draws on the placeholders from its
// first frame, whatever the sky does. The harness here is a Gecko page when
// it asks for the page path (`page`, the default) and Node's own user agent
// (not Gecko's) when it does not.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAGE_HOLD_MS, PAGE_MAX_FPS, PAGE_MAX_PENDING, WeatherEngine } from '../../src/weather/worker/engine';
import { FPS_FAST, FPS_SLOW, FPS_SMOOTH, FPS_STILL, type Env, type Module } from '../../src/weather/worker/env';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type MainToWorker, type WorkerToMain } from '../../src/weather/protocol';
import { PageFrames } from '../../src/weather/page-frames';
import { weatherPagePath } from '../../src/weather/support';

/** A bitmap stand-in: which canvas it came from, and whether it was closed. */
class FakeBitmap {
  closed = false;
  constructor(
    readonly from: FakeCanvas,
    readonly width: number,
    readonly height: number,
  ) {}
  close(): void {
    this.closed = true;
  }
}

/** A 2d context that accepts every call and counts the drawing calls. */
function fakeCtx(canvas: FakeCanvas): Record<string, unknown> {
  const grad = { addColorStop() {} };
  return new Proxy(
    { canvas, draws: 0 },
    {
      get(t, k) {
        if (k in t) return (t as Record<string | symbol, unknown>)[k];
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
        if (k === 'fillRect' || k === 'drawImage' || k === 'fill') return () => void t.draws++;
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
  bitmaps = 0;
  constructor(
    public width: number,
    public height: number,
  ) {
    this.ctx = fakeCtx(this);
  }
  getContext() {
    return this.ctx;
  }
  transferToImageBitmap(): FakeBitmap {
    throw new Error('the page path copies its frames (ADR 0195)');
  }
}

/** A copy being made: resolved by the harness at once, or by the test (`hold`). */
interface Copy {
  from: FakeCanvas;
  resolve(): void;
  reject(e: Error): void;
  bitmap: FakeBitmap;
}

/** Lets pending promise callbacks run (the copies' `then`s). */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

const FIREFOX_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const CHROMIUM_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const SAFARI_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const geom: Geometry = {
  W: 800,
  H: 600,
  dpr: 1,
  out: { x: 0, y: 0, w: 800, h: 600 },
  panes: [],
  protect: { solidTop: 560, fadeTop: 520, left: 20 },
  cell: { w: 8, h: 16, size: 14, font: '14px monospace' },
};

/** A module whose rate and front drawing the test sets; it notes the back context of each frame. */
function sky() {
  const m = {
    id: 'sky',
    rate: FPS_STILL as number,
    front: false,
    /** What `frame` returns: false is an empty, still sky (the loop may idle). */
    busy: true,
    backs: [] as unknown[],
    init() {},
    resize() {},
    frame(env: Env) {
      m.backs.push(env.back);
      env.back.fillRect(0, 0, 10, 10);
      if (m.front) env.front.fillRect(0, 0, 5, 5);
      return m.busy;
    },
    fps: () => m.rate,
  };
  return m satisfies Module;
}

/**
 * A 60 Hz host with a manual clock (as weather-engine.test.ts), recording what
 * the engine posts. Copies resolve at once unless `hold` is set; then they
 * wait in `copies` for the test. With `page` the engine runs under Gecko's
 * user agent, as the only page that asks for the page path does.
 */
function harness(mod: Module, page = true) {
  if (page) vi.stubGlobal('navigator', { userAgent: FIREFOX_UA });
  let now = 1000;
  let raf: ((t: number) => void)[] = [];
  let timers: { at: number; cb: () => void }[] = [];
  const posts: WorkerToMain[] = [];
  /** Everything posted, in order: frames as `frame`, the rest by type. */
  const order: string[] = [];
  const frames: {
    m: Extract<WorkerToMain, { t: 'frame' }>;
    transfer: Transferable[];
    at: number;
  }[] = [];
  const own: FakeCanvas[] = [];
  const copies: Copy[] = [];
  const ctl = { hold: false };
  const engine = new WeatherEngine(
    {
      post: (m) => {
        posts.push(m);
        order.push(m.t);
      },
      postFrame: (m, transfer) => {
        frames.push({
          m: m as Extract<WorkerToMain, { t: 'frame' }>,
          transfer,
          at: now,
        });
        order.push('frame');
      },
      makeCanvas: (w, h) => {
        const c = new FakeCanvas(w, h);
        own.push(c);
        return c as unknown as OffscreenCanvas;
      },
      copyBitmap: (c) =>
        new Promise<ImageBitmap>((res, rej) => {
          const from = c as unknown as FakeCanvas;
          from.bitmaps++;
          const bitmap = new FakeBitmap(from, from.width, from.height);
          const cp: Copy = { from, bitmap, resolve: () => res(bitmap as unknown as ImageBitmap), reject: rej };
          if (ctl.hold) copies.push(cp);
          else cp.resolve();
        }),
      requestFrame: (cb) => void raf.push(cb),
      setTimeout: (cb, ms) => void timers.push({ at: now + ms, cb }),
      now: () => now,
    },
    [mod],
  );
  const back = new FakeCanvas(800, 600),
    front = new FakeCanvas(800, 600);
  engine.handle({
    t: 'init',
    back: back as unknown as OffscreenCanvas,
    front: front as unknown as OffscreenCanvas,
    geom,
    theme: { bg: '#000000', fg: '#c0c0c0' },
    cats: { ...ALL_CATEGORIES },
    state: { ...DEFAULT_STATE },
    moonSpeed: 1,
    page,
  } as MainToWorker);
  let vs = now;
  const run = async (ms: number): Promise<void> => {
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
      for (const cb of cbs) cb(vsync);
      await settle();
    }
  };
  return {
    engine,
    run,
    posts,
    order,
    frames,
    own,
    copies,
    ctl,
    ph: { back, front },
    now: () => now,
    send: (m: MainToWorker) => engine.handle(m),
  };
}

let saved: unknown;
beforeEach(() => {
  saved = (globalThis as Record<string, unknown>).OffscreenCanvas;
  (globalThis as Record<string, unknown>).OffscreenCanvas = FakeCanvas;
});
afterEach(() => {
  (globalThis as Record<string, unknown>).OffscreenCanvas = saved;
  vi.unstubAllGlobals();
});


describe('the page path (engine)', () => {
  it('posts each frame of a quiet sky from its own pair, and leaves the placeholders alone', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(1000);
    expect(h.frames.length).toBeGreaterThanOrEqual(FPS_STILL - 1);
    expect(h.frames.length).toBe(h.engine.stats().frames);
    const [ob, of] = h.own;
    for (const f of h.frames) {
      expect((f.m.back as unknown as FakeBitmap).from).toBe(ob);
      expect(f.m.front).toBeNull();
      expect(f.transfer).toEqual([f.m.back]);
    }
    expect(of!.bitmaps).toBe(0);
    expect(m.backs.every((c) => c === ob!.ctx)).toBe(true);
    expect((h.ph.back.ctx as { draws: number }).draws).toBe(0);
    expect(h.posts.some((p) => p.t === 'placeholders')).toBe(false);
    expect(h.engine.stats().path).toEqual({
      now: 'page',
      toPage: 0,
      toPlaceholder: 0,
      posted: h.frames.length,
      dropped: 0,
    });
  });

  it('posts the front while drawn and one clear when it goes empty', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    m.front = true;
    const n0 = h.frames.length;
    await h.run(1500);
    const withFront = h.frames.slice(n0);
    expect(withFront.length).toBeGreaterThan(2);
    // the first frame after the change may still be from the module's last rate step; the rest carry the front
    expect(withFront.slice(1).every((f) => f.m.front !== null && f.transfer.length === 2)).toBe(true);
    m.front = false;
    const n1 = h.frames.length;
    await h.run(1500);
    const after = h.frames.slice(n1).filter((f) => f.m.front === null);
    expect(after.length).toBeGreaterThan(2);
    expect(after.filter((f) => f.m.clearFront).length).toBe(1);
    expect(after[0]!.m.clearFront).toBe(true);
  });

  it('draws on the placeholders while the sky is busy, tells the page after the first frame there, and posts nothing', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    m.rate = FPS_FAST;
    // the module's rate is asked after its frame: the frame that sees it is the last on the page path
    await h.run(100);
    const n = h.frames.length;
    const draws0 = (h.ph.back.ctx as { draws: number }).draws;
    await h.run(1000);
    expect(h.frames.length).toBe(n);
    expect((h.ph.back.ctx as { draws: number }).draws - draws0).toBeGreaterThanOrEqual(FPS_FAST - 2);
    expect(m.backs.at(-1)).toBe(h.ph.back.ctx);
    expect(h.posts.filter((p) => p.t === 'placeholders').length).toBe(1);
    expect(h.engine.stats().path).toMatchObject({
      now: 'placeholder',
      toPlaceholder: 1,
      toPage: 0,
    });
  });

  it('goes back to the page path PAGE_HOLD_MS after the last fast frame, with a whole frame that shows the page pair', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    m.rate = FPS_FAST;
    await h.run(1000);
    m.rate = FPS_STILL;
    const quietFrom = h.now();
    const n = h.frames.length;
    await h.run(PAGE_HOLD_MS - 200);
    expect(h.frames.length).toBe(n);
    await h.run(2000);
    const back = h.frames.slice(n);
    expect(back.length).toBeGreaterThan(0);
    expect(back[0]!.at - quietFrom).toBeGreaterThanOrEqual(PAGE_HOLD_MS - 50);
    expect(back[0]!.m.show).toBe(true);
    // the page's front may hold the frame from before the placeholders: cleared with the first frame
    expect(back[0]!.m.clearFront).toBe(true);
    expect(back.slice(1).every((f) => !f.m.show)).toBe(true);
    expect(h.engine.stats().path).toMatchObject({
      now: 'page',
      toPlaceholder: 1,
      toPage: 1,
    });
  });

  it('a short busy spell switches once each way', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    for (let i = 0; i < 3; i++) {
      m.rate = FPS_FAST;
      await h.run(400);
      m.rate = FPS_STILL;
      await h.run(400);
    }
    // the spells came within the hold of each other: still on the placeholders
    expect(h.engine.stats().path).toMatchObject({
      now: 'placeholder',
      toPlaceholder: 1,
      toPage: 0,
    });
    await h.run(PAGE_HOLD_MS + 500);
    expect(h.engine.stats().path).toMatchObject({
      now: 'page',
      toPlaceholder: 1,
      toPage: 1,
    });
  });

  it('PAGE_MAX_FPS is 15: above a drifting night (FPS_SLOW), below rain (FPS_FAST)', () => {
    expect(PAGE_MAX_FPS).toBe(15);
    expect(PAGE_MAX_FPS).toBeGreaterThanOrEqual(FPS_SLOW);
    expect(PAGE_MAX_FPS).toBeLessThan(FPS_FAST);
  });

  it.each([
    ['a night drifting at FPS_SLOW', FPS_SLOW],
    ['a cloudy day, at 15', 15],
  ])('posts every frame of %s from its own pair (ADR 0195)', async (_, rate) => {
    const m = sky();
    m.rate = rate;
    const h = harness(m);
    await h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPlaceholder: 0, dropped: 0 });
    const n = h.frames.length;
    await h.run(1000);
    // the loop at the content's rate, every frame posted (none are skipped)
    expect(h.frames.length - n).toBeGreaterThanOrEqual(rate - 1);
    expect(h.frames.length - n).toBeLessThanOrEqual(rate + 1);
    expect(h.frames.length).toBe(h.engine.stats().frames);
    expect((h.ph.back.ctx as { draws: number }).draws).toBe(0);
  });

  it.each([
    ['rain (FPS_FAST)', FPS_FAST],
    ['birds, a shooting star (FPS_SMOOTH)', FPS_SMOOTH],
  ])('keeps %s on the placeholders', async (_, rate) => {
    const m = sky();
    m.rate = rate;
    const h = harness(m);
    await h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPage: 0, toPlaceholder: 1 });
    const n = h.frames.length;
    await h.run(1000);
    expect(h.frames.length).toBe(n);
    expect((h.ph.back.ctx as { draws: number }).draws).toBeGreaterThan(0);
  });

  it('keeps a settled day (FPS_STILL) on the page path', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPage: 0, toPlaceholder: 0, dropped: 0 });
    expect(h.frames.length).toBe(h.engine.stats().frames);
    expect((h.ph.back.ctx as { draws: number }).draws).toBe(0);
  });

  it('copies each frame: the canvases keep their buffers, and every frame clears what it draws on', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(500);
    const [ob, of] = h.own;
    const clears = { back: 0, front: 0 };
    for (const [k, c] of [['back', ob!], ['front', of!]] as const) {
      const ctx = c.ctx as Record<string, unknown>;
      ctx.clearRect = () => void clears[k]++;
    }
    const n = h.frames.length;
    m.front = true;
    await h.run(1000);
    const k = h.frames.length - n;
    expect(k).toBeGreaterThan(5);
    // the back cleared before every frame; the front before every frame that follows one that drew on it
    expect(clears.back).toBe(k);
    expect(clears.front).toBeGreaterThanOrEqual(k - 1);
    m.front = false;
    await h.run(300);
    const c0 = clears.front;
    await h.run(500);
    // an empty front is left alone (it was cleared once, after the last frame that drew on it)
    expect(clears.front).toBe(c0);
    expect(ob!.bitmaps).toBe(h.frames.length);
  });

  it('posts the frames in the order drawn whatever order their copies are made in', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(300);
    h.ctl.hold = true;
    m.front = true;
    const n = h.frames.length;
    await h.run(300);
    const held = h.copies.splice(0);
    expect(held.length).toBeGreaterThanOrEqual(6);
    // the last frame's copies first, then the rest backwards: nothing leaves until the first is made
    for (const c of held.slice(2).reverse()) c.resolve();
    await settle();
    expect(h.frames.length).toBe(n);
    held[1]!.resolve();
    await settle();
    expect(h.frames.length).toBe(n);
    held[0]!.resolve();
    await settle();
    const got = h.frames.slice(n);
    expect(got.length).toBe(held.length / 2);
    // each frame's back and front are its own copies, in the order they were asked for
    expect(got.flatMap((f) => [f.m.back, f.m.front])).toEqual(held.map((c) => c.bitmap));
    expect(h.engine.stats().path).toMatchObject({ posted: h.frames.length, dropped: 0 });
  });

  it('a frame still being copied at a switch to the placeholders reaches the page before `placeholders`, never after', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(500);
    h.ctl.hold = true;
    m.rate = FPS_FAST;
    // the module's rate is asked after its frame: that frame is still the page path's, and its copy is held
    await h.run(300);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1 });
    expect(h.copies.length).toBe(1);
    expect(h.order.includes('placeholders')).toBe(false);
    h.copies[0]!.resolve();
    await settle();
    expect(h.order.slice(-2)).toEqual(['frame', 'placeholders']);
    expect(h.order.filter((t) => t === 'placeholders')).toHaveLength(1);
  });

  it('with a copy still pending across a switch and back, the way back still shows the page pair, in order', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(500);
    h.ctl.hold = true;
    m.rate = FPS_FAST;
    await h.run(200);
    m.rate = FPS_SLOW;
    await h.run(PAGE_HOLD_MS + 500);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPlaceholder: 1, toPage: 1 });
    const n = h.frames.length;
    // all held: the old spell's last frame, then the new spell's
    for (const c of h.copies.splice(0).reverse()) c.resolve();
    await settle();
    const after = h.order.slice(h.order.lastIndexOf('placeholders') - 1);
    expect(after[0]).toBe('frame');
    expect(after[1]).toBe('placeholders');
    expect(after.slice(2).every((t) => t === 'frame')).toBe(true);
    const back = h.frames.slice(n + 1);
    expect(back[0]!.m.show).toBe(true);
    expect(back[0]!.m.clearFront).toBe(true);
    expect(back.slice(1).every((f) => !f.m.show)).toBe(true);
  });

  it('a copy that fails: not posted, and the page path is off from then on (the placeholders, said once)', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(500);
    h.ctl.hold = true;
    h.send({ t: 'redraw' });
    await h.run(20);
    const [first] = h.copies.splice(0);
    first!.reject(new Error('lost'));
    await settle();
    h.ctl.hold = false;
    const n = h.frames.length;
    await h.run(300);
    // no frame after it: the engine draws on the placeholders and has told the page (as without the page path)
    expect(h.frames.length).toBe(n);
    expect(m.backs.at(-1)).toBe(h.ph.back.ctx);
    expect(h.posts.filter((p) => p.t === 'placeholders')).toHaveLength(1);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', dropped: 1, toPlaceholder: 1, toPage: 0 });
    expect(h.posts.filter((p) => p.t === 'error')).toHaveLength(1);
    // and never back, however quiet the sky: no hold brings the page path back, a redraw asks for nothing
    m.rate = FPS_STILL;
    await h.run(PAGE_HOLD_MS + 2000);
    h.send({ t: 'redraw' });
    await h.run(500);
    expect(h.frames.length).toBe(n);
    expect(h.copies.length).toBe(0);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1, toPage: 0 });
    expect(h.posts.filter((p) => p.t === 'placeholders')).toHaveLength(1);
    expect(h.posts.filter((p) => p.t === 'error')).toHaveLength(1);
  });

  it('a copy that fails while the engine is on the placeholders: the page path stays off after the hold', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    h.ctl.hold = true;
    h.send({ t: 'redraw' });
    await h.run(20);
    const held = h.copies.splice(0);
    expect(held.length).toBeGreaterThan(0);
    h.ctl.hold = false;
    m.rate = FPS_FAST;
    await h.run(1000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1 });
    for (const c of held) c.reject(new Error('lost'));
    await settle();
    const n = h.frames.length;
    m.rate = FPS_STILL;
    await h.run(PAGE_HOLD_MS + 2000);
    expect(h.frames.length).toBe(n);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1, toPage: 0 });
    // `placeholders` left once, after the failed frame's place in the order
    expect(h.posts.filter((p) => p.t === 'placeholders')).toHaveLength(1);
  });

  it('`ready` leaves after the first frame, not before its copy is made', async () => {
    const m = sky();
    const h = harness(m);
    h.ctl.hold = true;
    await h.run(100);
    expect(h.copies.length).toBeGreaterThan(0);
    expect(h.order).toEqual([]);
    for (const c of h.copies.splice(0)) c.resolve();
    await settle();
    expect(h.order.slice(0, 2)).toEqual(['frame', 'ready']);
    expect(h.order.filter((t) => t === 'ready')).toHaveLength(1);
  });

  it('`ready` still leaves when the first frame cannot be copied', async () => {
    const m = sky();
    const h = harness(m);
    h.ctl.hold = true;
    await h.run(30);
    const held = h.copies.splice(0);
    expect(held.length).toBe(1);
    expect(h.order).toEqual([]);
    held[0]!.reject(new Error('lost'));
    await settle();
    expect(h.order).toEqual(['error', 'ready']);
    h.ctl.hold = false;
    await h.run(300);
    expect(h.order).toEqual(['error', 'ready', 'placeholders']);
    expect(m.backs.at(-1)).toBe(h.ph.back.ctx);
  });

  it('without `page`, `ready` is posted with the first frame as before', async () => {
    const m = sky();
    const h = harness(m, false);
    await h.run(30);
    expect(h.order).toEqual(['ready']);
  });

  it('does not go idle on the placeholders while the way back to the page is held', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    m.rate = FPS_FAST;
    await h.run(1000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder' });
    // the sky goes empty and still: nothing keeps the loop awake but the pending way back
    m.rate = FPS_STILL;
    m.busy = false;
    const n = h.frames.length;
    await h.run(PAGE_HOLD_MS + 500);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPage: 1 });
    expect(h.frames.length).toBeGreaterThan(n);
    expect(h.frames[n]!.m.show).toBe(true);
    // and then it idles
    await h.run(2000);
    expect(h.engine.stats().idle).toBe(true);
  });

  it('with the page path off or absent, a still sky on the placeholders idles', async () => {
    const off = sky();
    const h = harness(off);
    await h.run(300);
    h.ctl.hold = true;
    h.send({ t: 'redraw' });
    await h.run(20);
    for (const c of h.copies.splice(0)) c.reject(new Error('lost'));
    await settle();
    h.ctl.hold = false;
    off.busy = false;
    await h.run(3000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPage: 0 });
    expect(h.engine.stats().idle).toBe(true);

    const none = sky();
    none.busy = false;
    const g = harness(none, false);
    await g.run(3000);
    expect(g.engine.stats().idle).toBe(true);
  });

  it('a copy that fails with the front closes the copy that was made', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    m.front = true;
    const h = harness(m);
    await h.run(500);
    h.ctl.hold = true;
    await h.run(100);
    const [b, f] = h.copies.splice(0);
    expect(f!.from).toBe(h.own[1]);
    b!.resolve();
    f!.reject(new Error('lost'));
    await settle();
    expect(b!.bitmap.closed).toBe(true);
  });

  it('a stalled worker: no more than PAGE_MAX_PENDING frames pending, the next posted one carries the show', async () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    await h.run(300);
    h.ctl.hold = true;
    h.send({ t: 'redraw' });
    await h.run(1000);
    // each frame a back copy only
    expect(h.copies.length).toBe(PAGE_MAX_PENDING);
    const dropped = h.engine.stats().path!.dropped;
    expect(dropped).toBeGreaterThan(5);
    for (const c of h.copies.splice(0)) c.resolve();
    await settle();
    const n = h.frames.length;
    h.ctl.hold = false;
    await h.run(200);
    // the redraw's frame was the first held one: shown with it; the rest after are plain
    expect(h.frames.slice(n - PAGE_MAX_PENDING, n).map((f) => f.m.show)).toEqual([true, false, false, false]);
    // a slow machine is not a broken one: the page path stays on
    expect(h.frames.length).toBeGreaterThan(n);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPlaceholder: 0 });
  });

  it('decides by the content, not the loop: a message that lifts a still loop does not switch', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(1000);
    for (let i = 0; i < 6; i++) {
      h.send({ t: 'event', name: 'say' } as unknown as MainToWorker);
      await h.run(250);
    }
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPlaceholder: 0 });
  });

  it('without window focus a busy sky stays on the placeholders (the loop capped, the content fast)', async () => {
    const m = sky();
    const h = harness(m);
    await h.run(300);
    h.send({ t: 'focus', on: false });
    m.rate = FPS_FAST;
    await h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1 });
    m.rate = FPS_STILL;
    await h.run(PAGE_HOLD_MS + 1500);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPage: 1 });
  });

  it('sizes both pairs with the layout', async () => {
    const h = harness(sky());
    await h.run(100);
    h.send({
      t: 'geom',
      g: { ...geom, W: 1000, H: 700, out: { x: 0, y: 0, w: 1000, h: 700 } },
    });
    for (const c of [h.ph.back, h.ph.front, ...h.own]) expect([c.width, c.height]).toEqual([1000, 700]);
  });

  it('a redraw posts a whole frame at once', async () => {
    const h = harness(sky());
    await h.run(500);
    const n = h.frames.length;
    h.send({ t: 'redraw' });
    await h.run(20);
    expect(h.frames.length).toBe(n + 1);
    expect(h.frames[n]!.m.show).toBe(true);
  });

  it('without `page` the engine draws on the placeholders only, as before', async () => {
    const m = sky();
    const h = harness(m, false);
    await h.run(1000);
    expect(h.frames.length).toBe(0);
    expect(h.own.length).toBe(0);
    expect(m.backs.at(-1)).toBe(h.ph.back.ctx);
    expect(h.engine.stats().path).toBeUndefined();
  });
});

// ------------------------------------------- every engine but Gecko (stage 102)

describe('no page path outside Gecko (ADR 0195, addendum of stage 102)', () => {
  it('the page asks for the page path in Gecko only', () => {
    expect(weatherPagePath(FIREFOX_UA)).toBe(true);
    expect(weatherPagePath(CHROMIUM_UA)).toBe(false);
    expect(weatherPagePath(SAFARI_UA)).toBe(false);
    expect(weatherPagePath(IPHONE_UA)).toBe(false);
    expect(weatherPagePath('')).toBe(false);
  });

  it.each([
    ['a settled day (FPS_STILL)', FPS_STILL],
    ['a night drifting at FPS_SLOW', FPS_SLOW],
    ['a cloudy day (20)', 20],
    ['rain (FPS_FAST)', FPS_FAST],
    ['birds, a shooting star (FPS_SMOOTH)', FPS_SMOOTH],
  ])('%s: never the page path, no frame posted, the placeholders from the first frame', async (_, rate) => {
    const m = sky();
    m.rate = rate;
    const h = harness(m, false);
    await h.run(30);
    // the first frame is on the placeholders, and `ready` leaves with it (nothing to wait for)
    expect(m.backs.length).toBeGreaterThan(0);
    expect(h.order).toEqual(['ready']);
    await h.run(PAGE_HOLD_MS + 2000);
    // a spell of fast content and the hold after it change nothing either
    m.rate = FPS_FAST;
    await h.run(500);
    m.rate = rate;
    await h.run(PAGE_HOLD_MS + 2000);
    h.send({ t: 'redraw' });
    await h.run(500);
    expect(m.backs.every((c) => c === h.ph.back.ctx)).toBe(true);
    expect(h.own.length).toBe(0);
    expect(h.frames.length).toBe(0);
    expect(h.copies.length).toBe(0);
    // nothing of the page path's protocol: the page shows the placeholders from the start by itself
    expect(h.order).toEqual(['ready']);
    expect(h.engine.stats().path).toBeUndefined();
  });

  it('an empty, still sky idles (nothing of the page path keeps the loop awake)', async () => {
    const m = sky();
    m.busy = false;
    const h = harness(m, false);
    await h.run(2000);
    expect(h.engine.stats().idle).toBe(true);
    const n = m.backs.length;
    // a spell of fast content, then still again: idle again, with no way back to wait for
    m.busy = true;
    m.rate = FPS_FAST;
    h.send({ t: 'focus', on: true });
    await h.run(500);
    expect(m.backs.length).toBeGreaterThan(n);
    m.busy = false;
    m.rate = FPS_STILL;
    await h.run(1000);
    expect(h.engine.stats().idle).toBe(true);
    const k = m.backs.length;
    await h.run(PAGE_HOLD_MS + 1000);
    expect(m.backs.length).toBe(k);
  });
});

// ------------------------------------------------------------------ the page

class FakeEl {
  hidden = false;
  width = 300;
  height = 150;
  listeners: Record<string, (() => void)[]> = {};
  ctx: {
    clearRect: ReturnType<typeof vi.fn>;
    drawImage: ReturnType<typeof vi.fn>;
  } | null = { clearRect: vi.fn(), drawImage: vi.fn() };
  getContext() {
    return this.ctx;
  }
  addEventListener(type: string, fn: () => void) {
    (this.listeners[type] ??= []).push(fn);
  }
}

function pageSide() {
  const page = { back: new FakeEl(), front: new FakeEl() },
    ph = { back: new FakeEl(), front: new FakeEl() };
  const lost = vi.fn();
  const pf = new PageFrames(page as unknown as { back: HTMLCanvasElement; front: HTMLCanvasElement }, ph as unknown as { back: HTMLCanvasElement; front: HTMLCanvasElement }, lost);
  const bm = (w = 800, h = 600) => ({ width: w, height: h, close: vi.fn() });
  const frame = (
    o: {
      back?: ReturnType<typeof bm>;
      front?: ReturnType<typeof bm> | null;
      clearFront?: boolean;
      show?: boolean;
    } = {},
  ) =>
    ({
      t: 'frame',
      back: o.back ?? bm(),
      front: o.front ?? null,
      clearFront: !!o.clearFront,
      show: !!o.show,
    }) as unknown as WorkerToMain;
  return { pf, page, ph, lost, bm, frame };
}

describe('the page path (page)', () => {
  it('starts with the page pair shown and the placeholders hidden', () => {
    const { pf, page, ph } = pageSide();
    expect([page.back.hidden, page.front.hidden, ph.back.hidden, ph.front.hidden]).toEqual([false, false, true, true]);
    expect(pf.path).toBe('page');
    expect(pf.usable).toBe(true);
  });

  it('draws a frame at its size, clears when the size is the same, and closes the bitmaps', () => {
    const { pf, page, bm, frame } = pageSide();
    const b1 = bm(),
      f1 = bm();
    expect(pf.handle(frame({ back: b1, front: f1 }))).toBe(true);
    expect([page.back.width, page.back.height]).toEqual([800, 600]);
    expect(page.back.ctx!.clearRect).not.toHaveBeenCalled();
    expect(page.back.ctx!.drawImage).toHaveBeenCalledWith(b1, 0, 0);
    expect(page.front.ctx!.drawImage).toHaveBeenCalledWith(f1, 0, 0);
    expect(b1.close).toHaveBeenCalled();
    expect(f1.close).toHaveBeenCalled();
    const b2 = bm();
    pf.handle(frame({ back: b2, clearFront: true }));
    expect(page.back.ctx!.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(page.front.ctx!.clearRect).toHaveBeenCalledWith(0, 0, 800, 600);
    expect(pf.shown).toBe(2);
  });

  it('swaps the pairs on `placeholders` and back with a frame that shows', () => {
    const { pf, page, ph, frame } = pageSide();
    pf.handle({ t: 'placeholders' });
    expect([page.back.hidden, page.front.hidden, ph.back.hidden, ph.front.hidden]).toEqual([true, true, false, false]);
    expect(pf.path).toBe('placeholder');
    // a frame without `show` (none comes then, but it must not show the pair)
    pf.handle(frame());
    expect(pf.path).toBe('placeholder');
    pf.handle(frame({ show: true }));
    expect([page.back.hidden, page.front.hidden, ph.back.hidden, ph.front.hidden]).toEqual([false, false, true, true]);
    expect(pf.path).toBe('page');
  });

  it('closes the bitmaps when a draw throws, and after dispose draws nothing', () => {
    const { pf, page, bm, frame } = pageSide();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    page.back.ctx!.drawImage.mockImplementation(() => {
      throw new Error('lost');
    });
    const b = bm(),
      f = bm();
    expect(() => pf.handle(frame({ back: b, front: f }))).not.toThrow();
    expect(b.close).toHaveBeenCalled();
    expect(f.close).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    page.back.ctx!.drawImage.mockReset();
    pf.dispose();
    const b2 = bm();
    pf.handle(frame({ back: b2, show: true }));
    expect(page.back.ctx!.drawImage).not.toHaveBeenCalled();
    expect(b2.close).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('asks for a whole frame when a page canvas gets its context back', () => {
    const { page, lost } = pageSide();
    for (const fn of page.front.listeners['contextrestored'] ?? []) fn();
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('is not usable without 2d contexts, and ignores other messages', () => {
    const { pf } = pageSide();
    expect(pf.handle({ t: 'ready' })).toBe(false);
    const page = { back: new FakeEl(), front: new FakeEl() };
    page.back.ctx = null;
    const ph = { back: new FakeEl(), front: new FakeEl() };
    const pf2 = new PageFrames(page as unknown as { back: HTMLCanvasElement; front: HTMLCanvasElement }, ph as unknown as { back: HTMLCanvasElement; front: HTMLCanvasElement }, () => {});
    expect(pf2.usable).toBe(false);
  });
});
