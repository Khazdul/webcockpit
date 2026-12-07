// @vitest-environment happy-dom
// The start sky's clock (stage 99, ADR 0199): on animation frames where they come with the screen; on a
// drift-corrected 60 Hz timer once its own frames (four intervals in a row under 3.5 ms) or the page's answer
// say 'asap' (Firefox's `layout.frame_rate` 0), the answer recorded for the page.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { frameRate, noteFrameRate, resetFrameRate } from '../../src/core/frame-rate';
import { ASAP_STEP_MS, type StartSkyHandle, mountStartSky } from '../../src/start/sky/index';

/** A 2D context that accepts every call and property. */
function fakeContext(): CanvasRenderingContext2D {
  const any: unknown = new Proxy(function () {}, {
    get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : any),
    set: () => true,
    apply: () => any,
  });
  return any as CanvasRenderingContext2D;
}

/** Animation frames asked for and not yet given. */
let frames: Map<number, FrameRequestCallback>;
let asked: number;
let sky: StartSkyHandle | null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeContext() as never);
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

function mount(): StartSkyHandle {
  const h = document.createElement('div');
  document.body.append(h);
  sky = mountStartSky(h, { params: {}, now: () => NOON, reducedMotion: false, fadeIn: false, quality: 'high' });
  return sky;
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

describe('the start sky clock', () => {
  it('stays on animation frames that come with the screen, and records nothing for the page', () => {
    const s = mount();
    give(120, 1000 / 60);
    expect(s.stats().clock).toBe('raf');
    expect(clockOf()).toBe('raf');
    expect(s.stats().frames).toBeGreaterThanOrEqual(119);
    expect(frames.size).toBe(1);
    expect(frameRate()).toBeNull();
  });

  it('a 240 Hz screen (4.2 ms frames) is no asap', () => {
    const s = mount();
    give(240, 1000 / 240);
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
  });

  it('frames as soon as the last is done: the timer after four fast intervals, asap recorded for the page', () => {
    const s = mount();
    give(4, 0.05);
    expect(s.stats().clock).toBe('raf');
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

  it('needs the four fast intervals in a row', () => {
    const s = mount();
    for (let i = 0; i < 10; i++) {
      give(3, 0.05);
      give(1, 1000 / 60);
    }
    expect(s.stats().clock).toBe('raf');
    expect(frameRate()).toBeNull();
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
    const delays: number[] = [];
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((cb: () => void, ms?: number) => {
      if (ms !== 300 && ms !== 120) delays.push(ms ?? 0);
      return real(cb, ms);
    }) as typeof setTimeout);
    mount();
    expect(delays[0]).toBeCloseTo(ASAP_STEP_MS, 6);
    // the steps come on time (the fake clock): every delay is the step, the grid's due times k × step
    vi.advanceTimersByTime(100);
    expect(delays.length).toBeGreaterThanOrEqual(6);
    for (const d of delays.slice(1)) expect(d).toBeGreaterThanOrEqual(ASAP_STEP_MS - 1);
    for (const d of delays.slice(1)) expect(d).toBeLessThanOrEqual(ASAP_STEP_MS + 1e-6);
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
