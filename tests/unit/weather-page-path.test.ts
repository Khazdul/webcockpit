// Stage 95 (ADR 0194): the weather's page path. While the sky's content
// runs at PAGE_MAX_FPS (FPS_STILL) or slower the engine draws on a pair of its own and posts
// each frame as bitmaps; faster, it draws on the transferred placeholders
// and tells the page after the first frame there; it goes back to the page
// path PAGE_HOLD_MS after the last fast frame, with a whole frame that
// shows the page pair. The page side (PageFrames) draws the frames, swaps
// the pairs' visibility and closes every bitmap.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PAGE_HOLD_MS, PAGE_MAX_FPS, WeatherEngine } from '../../src/weather/worker/engine';
import { FPS_FAST, FPS_SLOW, FPS_STILL, type Env, type Module } from '../../src/weather/worker/env';
import { ALL_CATEGORIES, DEFAULT_STATE, type Geometry, type MainToWorker, type WorkerToMain } from '../../src/weather/protocol';
import { PageFrames } from '../../src/weather/page-frames';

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
    this.bitmaps++;
    return new FakeBitmap(this, this.width, this.height);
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

/** A module whose rate and front drawing the test sets; it notes the back context of each frame. */
function sky() {
  const m = {
    id: 'sky',
    rate: FPS_STILL as number,
    front: false,
    backs: [] as unknown[],
    init() {},
    resize() {},
    frame(env: Env) {
      m.backs.push(env.back);
      env.back.fillRect(0, 0, 10, 10);
      if (m.front) env.front.fillRect(0, 0, 5, 5);
      return true;
    },
    fps: () => m.rate,
  };
  return m satisfies Module;
}

/** A 60 Hz host with a manual clock (as weather-engine.test.ts), recording what the engine posts. */
function harness(mod: Module, page = true) {
  let now = 1000;
  let raf: ((t: number) => void)[] = [];
  let timers: { at: number; cb: () => void }[] = [];
  const posts: WorkerToMain[] = [];
  const frames: {
    m: Extract<WorkerToMain, { t: 'frame' }>;
    transfer: Transferable[];
    at: number;
  }[] = [];
  const own: FakeCanvas[] = [];
  const engine = new WeatherEngine(
    {
      post: (m) => void posts.push(m),
      postFrame: (m, transfer) =>
        void frames.push({
          m: m as Extract<WorkerToMain, { t: 'frame' }>,
          transfer,
          at: now,
        }),
      makeCanvas: (w, h) => {
        const c = new FakeCanvas(w, h);
        own.push(c);
        return c as unknown as OffscreenCanvas;
      },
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
      for (const cb of cbs) cb(vsync);
    }
  };
  return {
    engine,
    run,
    posts,
    frames,
    own,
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
});

describe('the page path (engine)', () => {
  it('posts each frame of a quiet sky from its own pair, and leaves the placeholders alone', () => {
    const m = sky();
    const h = harness(m);
    h.run(1000);
    expect(PAGE_MAX_FPS).toBe(FPS_STILL);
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
    });
  });

  it('posts the front while drawn and one clear when it goes empty', () => {
    const m = sky();
    const h = harness(m);
    h.run(300);
    m.front = true;
    const n0 = h.frames.length;
    h.run(1500);
    const withFront = h.frames.slice(n0);
    expect(withFront.length).toBeGreaterThan(2);
    // the first frame after the change may still be from the module's last rate step; the rest carry the front
    expect(withFront.slice(1).every((f) => f.m.front !== null && f.transfer.length === 2)).toBe(true);
    m.front = false;
    const n1 = h.frames.length;
    h.run(1500);
    const after = h.frames.slice(n1).filter((f) => f.m.front === null);
    expect(after.length).toBeGreaterThan(2);
    expect(after.filter((f) => f.m.clearFront).length).toBe(1);
    expect(after[0]!.m.clearFront).toBe(true);
  });

  it('draws on the placeholders while the sky is busy, tells the page after the first frame there, and posts nothing', () => {
    const m = sky();
    const h = harness(m);
    h.run(300);
    m.rate = FPS_FAST;
    // the module's rate is asked after its frame: the frame that sees it is the last on the page path
    h.run(100);
    const n = h.frames.length;
    const draws0 = (h.ph.back.ctx as { draws: number }).draws;
    h.run(1000);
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

  it('goes back to the page path PAGE_HOLD_MS after the last fast frame, with a whole frame that shows the page pair', () => {
    const m = sky();
    const h = harness(m);
    h.run(300);
    m.rate = FPS_FAST;
    h.run(1000);
    m.rate = FPS_STILL;
    const quietFrom = h.now();
    const n = h.frames.length;
    h.run(PAGE_HOLD_MS - 200);
    expect(h.frames.length).toBe(n);
    h.run(2000);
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

  it('a short busy spell switches once each way', () => {
    const m = sky();
    const h = harness(m);
    h.run(300);
    for (let i = 0; i < 3; i++) {
      m.rate = FPS_FAST;
      h.run(400);
      m.rate = FPS_STILL;
      h.run(400);
    }
    // the spells came within the hold of each other: still on the placeholders
    expect(h.engine.stats().path).toMatchObject({
      now: 'placeholder',
      toPlaceholder: 1,
      toPage: 0,
    });
    h.run(PAGE_HOLD_MS + 500);
    expect(h.engine.stats().path).toMatchObject({
      now: 'page',
      toPlaceholder: 1,
      toPage: 1,
    });
  });

  it('keeps a sky that drifts at FPS_SLOW on the placeholders (night, clouds: M29)', () => {
    const m = sky();
    m.rate = FPS_SLOW;
    const h = harness(m);
    h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPage: 0 });
    const n = h.frames.length;
    h.run(1000);
    expect(h.frames.length).toBe(n);
  });

  it('decides by the content, not the loop: a message that lifts a still loop does not switch', () => {
    const m = sky();
    const h = harness(m);
    h.run(1000);
    for (let i = 0; i < 6; i++) {
      h.send({ t: 'event', name: 'say' } as unknown as MainToWorker);
      h.run(250);
    }
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPlaceholder: 0 });
  });

  it('without window focus a busy sky stays on the placeholders (the loop capped, the content fast)', () => {
    const m = sky();
    const h = harness(m);
    h.run(300);
    h.send({ t: 'focus', on: false });
    m.rate = FPS_FAST;
    h.run(2000);
    expect(h.engine.stats().path).toMatchObject({ now: 'placeholder', toPlaceholder: 1 });
    m.rate = FPS_STILL;
    h.run(PAGE_HOLD_MS + 1500);
    expect(h.engine.stats().path).toMatchObject({ now: 'page', toPage: 1 });
  });

  it('sizes both pairs with the layout', () => {
    const h = harness(sky());
    h.run(100);
    h.send({
      t: 'geom',
      g: { ...geom, W: 1000, H: 700, out: { x: 0, y: 0, w: 1000, h: 700 } },
    });
    for (const c of [h.ph.back, h.ph.front, ...h.own]) expect([c.width, c.height]).toEqual([1000, 700]);
  });

  it('a redraw posts a whole frame at once', () => {
    const h = harness(sky());
    h.run(500);
    const n = h.frames.length;
    h.send({ t: 'redraw' });
    h.run(20);
    expect(h.frames.length).toBe(n + 1);
    expect(h.frames[n]!.m.show).toBe(true);
  });

  it('without `page` the engine draws on the placeholders only, as before', () => {
    const m = sky();
    const h = harness(m, false);
    h.run(1000);
    expect(h.frames.length).toBe(0);
    expect(h.own.length).toBe(0);
    expect(m.backs.at(-1)).toBe(h.ph.back.ctx);
    expect(h.engine.stats().path).toBeUndefined();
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
