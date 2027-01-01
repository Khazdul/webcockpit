// @vitest-environment happy-dom
// The start sky's clock (stage 99, ADR 0199): on animation frames where they come with the screen; on a
// drift-corrected 60 Hz timer once its own frames (SKY_ASAP: 16 intervals in a row spanning under 8 ms, above 0) or
// the page's answer say 'asap' (Firefox's `layout.frame_rate` 0), the answer recorded for the page.
// For the next writer: happy-dom's requestAnimationFrame calls back at once; a test that mounts a running sky without
// stubbing it sees 'asap', and the page's answer (module state of src/core/frame-rate.ts) stays 'asap' for the file
// unless resetFrameRate() is called.
// Stage 101 (M62, M63): a layer repainted on every frame (snow on the high tier) under frame_rate 0 makes every frame
// wait for its paint, so the sky's frames never came fast; its probe (SKY_PROBE) holds the picture for
// SKY_ASAP.spanMs now and then. `giveAsap` models Gecko's frame_rate 0: the next frame comes once the last one's paint
// is done (`paintMs` after a frame that drew on a canvas in the page), else at once.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { frameRate, noteFrameRate, onFrameRate, resetFrameRate } from '../../src/core/frame-rate';
import { ASAP_STEP_MS, SKY_ASAP, SKY_PROBE, type StartSkyHandle, mountStartSky } from '../../src/start/sky/index';
import type { SkyWeatherState } from '../../src/start/sky/weather';

/** Calls on the 2D context of a canvas in the page (what makes the browser paint). */
let draws = 0;

/** A 2D context that accepts every call and property; a call counts in `draws` when its canvas is in the page. */
function fakeContext(c?: HTMLCanvasElement): CanvasRenderingContext2D {
  const any: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : any),
    set: () => true,
    apply: () => {
      if (c?.isConnected) draws++;
      return any;
    },
  });
  return any as CanvasRenderingContext2D;
}

/** Animation frames asked for and not yet given. */
let frames: Map<number, FrameRequestCallback>;
let asked: number;
let sky: StartSkyHandle | null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    return fakeContext(this) as never;
  });
  draws = 0;
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
  frames = new Map();
  asked = 0;
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    asked++;
    frames.set(++id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (i: number) => void frames.delete(i));
  resetFrameRate();
  sky = null;
});

afterEach(() => {
  sky?.dispose();
  resetFrameRate();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const NOON = 3038 * 518400 + 6 * 43200 + 12 * 60;

function mount(o: { quality?: 'high' | 'low'; reducedMotion?: boolean; freeze?: boolean; weather?: SkyWeatherState } = {}): StartSkyHandle {
  const h = document.createElement('div');
  document.body.append(h);
  sky = mountStartSky(h, { params: {}, now: () => NOON, reducedMotion: false, fadeIn: false, quality: 'high', ...o });
  return sky;
}

/** The sky's own timer steps asked for: [performance.now when asked, delay]. */
function timerSteps(): [number, number][] {
  const steps: [number, number][] = [];
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((cb: () => void, ms?: number) => {
    if (cb.name === 'onTimer') steps.push([performance.now(), ms ?? 0]);
    return real(cb, ms);
  }) as typeof setTimeout);
  return steps;
}

const clockOf = (): string | undefined => document.querySelector<HTMLElement>('.wc-start-sky')?.dataset['skyClock'];

/** Gives the frames asked for, `gap` ms apart, `n` times (the time moves on by `gap` before each). */
function give(n: number, gap: number): void {
  for (let i = 0; i < n; i++) {
    vi.advanceTimersByTime(gap);
    const due = [...frames];
    frames.clear();
    for (const [, cb] of due) cb(performance.now());
  }
}

/**
 * Gives the frames asked for as Gecko does under frame_rate 0: the next one `paintMs` after a frame that drew on a
 * canvas in the page, else 0.01 ms after (M48: about 8.5 µs). Returns the frames that drew nothing.
 */
function giveAsap(n: number, paintMs = 8.5): number {
  let gap = paintMs;
  let empty = 0;
  for (let i = 0; i < n && frames.size; i++) {
    vi.advanceTimersByTime(gap);
    const due = [...frames];
    frames.clear();
    const d0 = draws;
    for (const [, cb] of due) cb(performance.now());
    gap = draws > d0 ? paintMs : 0.01;
    if (draws === d0) empty++;
  }
  return empty;
}

/** Gives `n` frames `gap` ms apart; returns how many drew nothing on a canvas in the page. */
function giveCounting(n: number, gap: number): number {
  let empty = 0;
  for (let i = 0; i < n; i++) {
    const d0 = draws;
    give(1, gap);
    if (draws === d0) empty++;
  }
  return empty;
}

describe('the start sky clock', () => {
  it('stays on animation frames that come with the screen, and records nothing for the page', () => {
    const s = mount();
    give(120, 1000 / 60);
    expect(s.stats().clock).toBe('raf');
    expect(clockOf()).toBe('raf');
    // the probe held two frames (at 0.5 and 1.5 s: SKY_PROBE)
    expect(s.stats().holds).toBe(2);
    expect(s.stats().frames).toBeGreaterThanOrEqual(119 - s.stats().holds);
    expect(frames.size).toBe(1);
    expect(frameRate()).toBeNull();
  });

  it('a 240 Hz screen (4.2 ms frames) is no asap', () => {
    const s = mount();
    give(240, 1000 / 240);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('frames as soon as the last is done: the timer after 16 fast intervals, asap recorded for the page', () => {
    const s = mount();
    give(SKY_ASAP.intervals, 0.05);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
    give(1, 0.05);
    expect(s.stats().clock).toBe('timer');
    expect(clockOf()).toBe('timer');
    expect(frameRate()).toBe('asap');
    // no more animation frames asked for: one second steps 60 times
    expect(frames.size).toBe(0);
    const before = asked;
    const f0 = s.stats().frames;
    vi.advanceTimersByTime(1000);
    expect(asked).toBe(before);
    expect(s.stats().frames - f0).toBeGreaterThanOrEqual(59);
    expect(s.stats().frames - f0).toBeLessThanOrEqual(61);
  });

  it('snow on the high tier under frame_rate 0 (every frame paint-bound, M62): the probe\'s hold finds the pace', () => {
    const s = mount({ weather: 'snow' });
    // every frame draws (the front canvas, precipMs 0): 7-10 ms frames, never 16 within 8 ms, until the first hold
    expect(giveAsap(50)).toBe(0);
    expect(s.stats().clock).toBe('raf');
    expect(performance.now()).toBeLessThan(SKY_PROBE.firstMs);
    // the hold at 0.5 s: 16 frames microseconds apart, then the timer and the page's answer
    giveAsap(200);
    expect(s.stats().clock).toBe('timer');
    expect(clockOf()).toBe('timer');
    expect(frameRate()).toBe('asap');
    expect(s.stats().holds).toBe(1);
    expect(performance.now()).toBeLessThan(SKY_PROBE.firstMs + 20);
    // and from then on 60 steps a second, no animation frame asked for
    expect(frames.size).toBe(0);
    const f0 = s.stats().frames;
    vi.advanceTimersByTime(1000);
    expect(s.stats().frames - f0).toBeGreaterThanOrEqual(59);
    expect(s.stats().frames - f0).toBeLessThanOrEqual(61);
  });

  it('a slower machine (20 ms paint-bound frames) and a rain storm are found the same way', () => {
    for (const weather of ['snow', 'storm'] as const) {
      const s = mount({ weather });
      giveAsap(100, 20);
      expect(s.stats().clock).toBe('timer');
      sky!.dispose();
      sky = null;
      resetFrameRate();
    }
  });

  it('a page painting something else during the first holds is caught at a later one (twice as late each time)', () => {
    const s = mount({ weather: 'snow' });
    // 4 s of frames that are paint-bound whatever the sky does (the page loading, a pass of the wordmark's sheen)
    give(Math.round(4000 / 8.5), 8.5);
    expect(s.stats().clock).toBe('raf');
    // holds at 0.5, 1.5 and 3.5 s; the next at 7.5 s
    expect(s.stats().holds).toBe(3);
    giveAsap(Math.round(3000 / 8.5));
    expect(s.stats().clock).toBe('raf');
    giveAsap(2000);
    expect(s.stats().clock).toBe('timer');
    expect(s.stats().holds).toBe(4);
  });

  it('snow on screens of 60, 120 and 144 Hz: never asap; a hold keeps a picture one refresh longer, ever rarer', () => {
    for (const hz of [60, 120, 144, 240]) {
      const s = mount({ weather: 'snow' });
      // 40 s: holds at 0.5, 1.5, 3.5, 7.5, 15.5, 31.5 s (the next at 63.5)
      const empty = giveCounting(40 * hz, 1000 / hz);
      expect(s.stats().clock).toBe('raf');
      expect(frameRate()).toBeNull();
      expect(s.stats().holds).toBe(6);
      // each hold spans SKY_ASAP.spanMs: one frame at 60 and 120 Hz, two at 144 Hz (6.9 ms), two at 240 Hz (4.2 ms)
      expect(empty).toBe(6 * Math.ceil((SKY_ASAP.spanMs * hz) / 1000));
      sky!.dispose();
      sky = null;
    }
  }, 30_000);

  it('the probe never runs on the timer, and starts again at its first wait after a pause', () => {
    const s = mount({ weather: 'snow' });
    give(60, 1000 / 60);
    expect(s.stats().holds).toBe(1);
    s.setPaused(true);
    s.setPaused(false);
    give(Math.round((SKY_PROBE.firstMs - 20) / (1000 / 60)), 1000 / 60);
    expect(s.stats().holds).toBe(1);
    give(3, 1000 / 60);
    expect(s.stats().holds).toBe(2);
    noteFrameRate('asap', performance.now());
    give(1, 1000 / 60);
    expect(s.stats().clock).toBe('timer');
    vi.advanceTimersByTime(120_000);
    expect(s.stats().holds).toBe(2);
  });

  it('needs the fast intervals in a row', () => {
    const s = mount();
    for (let i = 0; i < 10; i++) {
      give(SKY_ASAP.intervals - 1, 0.05);
      give(1, 1000 / 60);
    }
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('a loading page (2-3.6 ms frames, M37g) is no asap', () => {
    const s = mount();
    for (let i = 0; i < 50; i++) give(1, 2 + (i % 4) * 0.5);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('a 360 Hz screen (2.78 ms frames), and one of 1000 Hz, are no asap', () => {
    const s = mount();
    give(200, 1000 / 360);
    give(200, 1);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('frames that share a time stamp (a clamped clock) are no asap', () => {
    const s = mount();
    for (let i = 0; i < 10; i++) {
      give(40, 0);
      give(1, 100);
    }
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('a fast run split by a pause or a hidden spell does not count', () => {
    const s = mount();
    give(SKY_ASAP.intervals - 1, 0.05);
    s.setPaused(true);
    s.setPaused(false);
    give(2, 0.05);
    expect(s.stats().clock).toBe('raf');
    give(SKY_ASAP.intervals - 4, 0.05);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    give(2, 0.05);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
    delete (document as { hidden?: boolean }).hidden;
  });

  it('a still or a frozen sky has no clock and records nothing, whatever the frames', () => {
    for (const o of [{ reducedMotion: true }, { freeze: true }]) {
      mount(o);
      give(100, 0.05);
      expect(clockOf()).toBeUndefined();
      expect(frameRate()).toBeNull();
      sky!.dispose();
      sky = null;
    }
  });

  it('a listener of the page\'s answer that throws does not stop the loop', () => {
    onFrameRate(() => {
      throw new Error('boom');
    });
    const s = mount();
    expect(() => give(SKY_ASAP.intervals + 1, 0.05)).toThrow('boom');
    expect(s.stats().clock).toBe('timer');
    const f0 = s.stats().frames;
    vi.advanceTimersByTime(200);
    expect(s.stats().frames).toBeGreaterThan(f0 + 10);
  });

  it('takes the page\'s asap at once: no animation frame at all', () => {
    noteFrameRate('asap', 0);
    const s = mount();
    expect(asked).toBe(0);
    expect(s.stats().clock).toBe('timer');
    vi.advanceTimersByTime(500);
    expect(s.stats().frames).toBeGreaterThanOrEqual(29);
    expect(asked).toBe(0);
  });

  it('a page answer of asap that comes later moves the loop at its next step', () => {
    const s = mount();
    give(10, 1000 / 60);
    noteFrameRate('asap', performance.now());
    give(1, 1000 / 60);
    expect(s.stats().clock).toBe('timer');
    expect(frames.size).toBe(0);
  });

  it('a page answer of vsync changes nothing', () => {
    noteFrameRate('vsync', 0);
    const s = mount();
    give(30, 1000 / 60);
    expect(s.stats().clock).toBe('raf');
  });

  it('keeps its steps on a grid of 1000/60 ms whatever each timer\'s lateness', () => {
    noteFrameRate('asap', 0);
    const steps = timerSteps();
    mount();
    // the fake clock fires timers on whole ms (up to 1 ms early or late against the grid): the due times stay on it
    vi.advanceTimersByTime(1000);
    expect(steps.length).toBeGreaterThanOrEqual(58);
    const due = steps.map(([at, ms]) => at + ms);
    const t0 = due[0]! - ASAP_STEP_MS;
    due.forEach((t, k) => expect(t - t0).toBeCloseTo((k + 1) * ASAP_STEP_MS, 6));
  });

  it('after a stall the missed steps are skipped, not run back to back; far behind, the grid starts again', () => {
    noteFrameRate('asap', 0);
    const steps = timerSteps();
    let late = 0;
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + late);
    mount();
    vi.advanceTimersByTime(100);
    const t0 = steps[0]![0] + steps[0]![1] - ASAP_STEP_MS;
    // a stall of 2.4 steps: the next due time is the first grid point after now
    late = 40;
    let n = steps.length;
    vi.advanceTimersByTime(20);
    let [at, ms] = steps[n]!;
    expect(ms).toBeGreaterThan(0);
    expect(ms).toBeLessThanOrEqual(ASAP_STEP_MS);
    expect((at + ms - t0) / ASAP_STEP_MS).toBeCloseTo(Math.round((at + ms - t0) / ASAP_STEP_MS), 6);
    // a stall of over four steps: the count starts from now (one step later)
    late += 100;
    n = steps.length;
    vi.advanceTimersByTime(20);
    [at, ms] = steps[n]!;
    expect(ms).toBeCloseTo(ASAP_STEP_MS, 6);
    // nothing ever asked with no delay (no catch-up burst)
    expect(steps.every(([, d]) => d > 0)).toBe(true);
  });

  it('the low tier\'s 30 Hz cap reads the grid on the timer: a late step is no short gap', () => {
    noteFrameRate('asap', 0);
    let late = 0;
    const now = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => now() + late);
    const s = mount({ quality: 'low' });
    vi.advanceTimersByTime(1000);
    const f0 = s.stats().frames;
    // the steps fire 4 ms late, 4 more, then 8 early, by turns: painted every second step all the same (30 a second)
    for (let i = 0; i < 60; i++) {
      late = (i % 3) * 4;
      vi.advanceTimersByTime(1000 / 60);
    }
    expect(s.stats().frames - f0).toBeGreaterThanOrEqual(29);
    expect(s.stats().frames - f0).toBeLessThanOrEqual(31);
  });

  it('stops while paused or hidden and goes on on the timer; nothing left after dispose', () => {
    noteFrameRate('asap', 0);
    const s = mount();
    vi.advanceTimersByTime(100);
    s.setPaused(true);
    const f0 = s.stats().frames;
    vi.advanceTimersByTime(1000);
    expect(s.stats().frames).toBe(f0);
    s.setPaused(false);
    vi.advanceTimersByTime(100);
    expect(s.stats().frames).toBeGreaterThan(f0);
    expect(asked).toBe(0);
    // hidden
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const f1 = s.stats().frames;
    vi.advanceTimersByTime(1000);
    expect(s.stats().frames).toBe(f1);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(100);
    expect(s.stats().frames).toBeGreaterThan(f1);
    s.dispose();
    sky = null;
    const f2 = s.stats().frames;
    vi.advanceTimersByTime(1000);
    expect(s.stats().frames).toBe(f2);
    expect(vi.getTimerCount()).toBe(0);
    delete (document as { hidden?: boolean }).hidden;
  });
});
