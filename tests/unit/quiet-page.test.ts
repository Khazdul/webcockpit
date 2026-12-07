// @vitest-environment happy-dom
// Stage 98 (ADR 0197): the quiet page under Firefox's layout.frame_rate 0.
// The page's mode is shared (src/core/frame-rate.ts): a stepped animation's
// start tests the page when the mode is unknown, 'asap' found by anyone is
// taken by everyone. In 'asap' the timers' pulse and the group fills are
// paused and stepped by one drift-corrected 20 Hz timer; in 'vsync' they
// are never touched. The clock, the animation frames and the timers are
// the test's own (happy-dom's animations run on `performance.now`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASAP_TEST, frameRate, noteFrameRate, onFrameRate, resetFrameRate, testFrameRate } from '../../src/core/frame-rate';
import { QUIET_STEP_MAX_MS, QUIET_STEP_MS, STEPPED, VSYNC_FRESH_MS, type QuietPage, startQuietPage } from '../../src/core/quiet-page';

let now = 0;
let frames: { id: number; cb: (t: number) => void }[] = [];
let timers: { id: number; at: number; cb: () => void }[] = [];
let ids = 0;
let hidden = false;

const ownAnims = Element.prototype.getAnimations;
beforeEach(() => {
  resetFrameRate();
  now = 1000;
  frames = [];
  timers = [];
  hidden = false;
  document.body.innerHTML = '';
  delete document.documentElement.dataset.wcQuietClock;
  vi.spyOn(window.performance, 'now').mockImplementation(() => now);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
    frames.push({ id: ++ids, cb });
    return ids;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames = frames.filter((f) => f.id !== id);
  });
  vi.spyOn(window, 'setTimeout').mockImplementation(((cb: () => void, ms = 0) => {
    timers.push({ id: ++ids, at: now + Number(ms), cb });
    return ids;
  }) as unknown as typeof window.setTimeout);
  vi.spyOn(window, 'clearTimeout').mockImplementation(((id: number) => {
    timers = timers.filter((t) => t.id !== id);
  }) as unknown as typeof window.clearTimeout);
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  // happy-dom has no document.getAnimations: every element's own
  (document as unknown as { getAnimations: () => Animation[] }).getAnimations = () => [...document.querySelectorAll('*')].flatMap((e) => ownAnims.call(e));
});
let page: QuietPage | null = null;
afterEach(() => {
  page?.destroy();
  page = null;
  vi.restoreAllMocks();
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
});

/** Runs the timers due in the next `ms`, each at its time. */
function advance(ms: number): void {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift();
    now = Math.max(now, t.at);
    t.cb();
  }
  now = Math.max(now, end);
}
function animationFrames(n: number, gap: number): void {
  for (let i = 0; i < n; i++) {
    now += gap;
    for (const f of frames.splice(0)) f.cb(now);
  }
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
/** The page's loop timers (the quiet page's steps; the test's own 500 ms wait excluded). */
const loopTimers = () => timers.filter((t) => t.at - now <= QUIET_STEP_MS + 1);

/** A timer row's pulse: a CSS-animation-like infinite opacity loop on `.wc-tm-fill`, with its start event. */
function pulse(): { el: HTMLElement; a: Animation } {
  const row = document.createElement('div');
  row.className = 'wc-tm-chip is-pulse';
  const el = document.createElement('span');
  el.className = 'wc-tm-fill';
  row.append(el);
  document.body.append(row);
  const a = el.animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }], { duration: 1400, iterations: Infinity, easing: 'ease-in-out' });
  Object.defineProperty(a, 'animationName', { value: 'wc-tm-pulse' });
  el.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }), { animationName: 'wc-tm-pulse' }));
  return { el, a };
}
/** A group fill's transform transition (0.4 s), with its start event. */
function fill(el?: HTMLElement): { el: HTMLElement; a: Animation } {
  if (!el) {
    el = document.createElement('span');
    el.className = 'wc-gp-fill';
    document.body.append(el);
  }
  const a = el.animate([{ transform: 'translateX(-50%)' }, { transform: 'translateX(-20%)' }], { duration: 400 });
  Object.defineProperty(a, 'transitionProperty', { value: 'transform' });
  el.dispatchEvent(Object.assign(new Event('transitionrun', { bubbles: true }), { propertyName: 'transform' }));
  return { el, a };
}
const time = (a: Animation): number => Number(a.currentTime);

describe('which animations are stepped', () => {
  it('the timers\' pulse and the group fills\' transform, nothing else', () => {
    const fillEl = document.createElement('span');
    fillEl.className = 'wc-gp-fill';
    const other = document.createElement('span');
    expect(STEPPED(other, 'animation', 'wc-tm-pulse')).toBe(true);
    expect(STEPPED(other, 'animation', 'wc-tm-pulse-icon')).toBe(true);
    expect(STEPPED(other, 'animation', 'wc-so-breathe')).toBe(false);
    expect(STEPPED(fillEl, 'transition', 'transform')).toBe(true);
    expect(STEPPED(fillEl, 'transition', 'opacity')).toBe(false);
    expect(STEPPED(other, 'transition', 'transform')).toBe(false);
  });
});

describe('the page\'s mode, shared (ADR 0197)', () => {
  it('one test for every caller; its answer recorded and told', async () => {
    const told: string[] = [];
    onFrameRate((r) => told.push(r));
    const a = testFrameRate(window), b = testFrameRate(window);
    expect(frames).toHaveLength(1);
    animationFrames(6, 0.3);
    expect(await a.result).toBe('asap');
    expect(await b.result).toBe('asap');
    expect(frameRate()).toBe('asap');
    expect(told).toEqual(['asap']);
    // 'asap' is kept: no new test, a later 'vsync' does not replace it
    const c = testFrameRate(window);
    expect(frames).toHaveLength(0);
    expect(await c.result).toBe('asap');
    noteFrameRate('vsync', now);
    expect(frameRate()).toBe('asap');
  });

  it('vsync is trusted for `fresh` ms, then tested again', async () => {
    const a = testFrameRate(window);
    animationFrames(8, 16.67);
    expect(await a.result).toBe('vsync');
    const b = testFrameRate(window, 60_000);
    expect(frames).toHaveLength(0);
    expect(await b.result).toBe('vsync');
    // fresh 0 (the balloons' rule): tested again at once
    testFrameRate(window, 0).cancel();
    now += 60_000;
    testFrameRate(window, 60_000);
    expect(frames).toHaveLength(1);
  });

  it('a caller that gives up stops the test only when it was the last waiting, and nothing is recorded', async () => {
    const a = testFrameRate(window), b = testFrameRate(window);
    a.cancel();
    expect(await a.result).toBeNull();
    expect(frames).toHaveLength(1);
    b.cancel();
    expect(await b.result).toBeNull();
    expect(frames).toHaveLength(0);
    advance(ASAP_TEST.wait + 1);
    await settle();
    expect(frameRate()).toBeNull();
  });
});

describe('the quiet page', () => {
  it('idle: nothing runs, no animation frames, no timer', () => {
    page = startQuietPage(window);
    advance(1000);
    expect(frames).toHaveLength(0);
    expect(timers).toHaveLength(0);
    expect(page.mode()).toBeNull();
  });

  it('a pulse starting on an untested page tests it; asap: every pulse paused and stepped at 20 Hz, each keeping its phase', async () => {
    page = startQuietPage(window);
    const p1 = pulse();
    expect(frames).toHaveLength(1);
    // a second pulse while the test runs: no second test (both held)
    const p2 = pulse();
    expect(frames).toHaveLength(1);
    animationFrames(5, 0.3);
    await settle();
    expect(page.mode()).toBe('asap');
    expect(document.documentElement.dataset.wcQuietClock).toBe('timer');
    // the switch takes every pulse on the page at once (a 0 ms step)
    advance(0);
    expect(p1.a.playState).toBe('paused');
    expect(p2.a.playState).toBe('paused');
    expect(page.stepped()).toBe(2);
    // a third, 300 ms later: taken at once, its own phase
    advance(300);
    const p3 = pulse();
    advance(0);
    expect(p3.a.playState).toBe('paused');
    expect(page.stepped()).toBe(3);
    const phase = time(p1.a) - time(p3.a);
    expect(phase).toBeGreaterThan(250);
    // 20 steps a second, the drift-corrected grid; each moves by its elapsed time
    const s0 = page.steps(), t0 = time(p1.a);
    advance(1000);
    expect(page.steps() - s0).toBe(20);
    expect(time(p1.a) - t0).toBeCloseTo(1000, 0);
    expect(time(p1.a) - time(p3.a)).toBeCloseTo(phase, 6);
    expect(time(p1.a)).toBeCloseTo(time(p2.a), 6);
    expect(loopTimers()).toHaveLength(1);
    expect(frames).toHaveLength(0);
  });

  it('late timers do not drift the grid; a stall is capped', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    advance(0);
    const due: number[] = [];
    for (let i = 0; i < 10; i++) {
      const t = timers[0]!;
      due.push(t.at);
      timers.shift();
      now = t.at + 7; // every step 7 ms late
      t.cb();
    }
    // due times k × 50 from the origin, whatever the lateness
    for (let i = 1; i < due.length; i++) expect(due[i]! - due[i - 1]!).toBeCloseTo(QUIET_STEP_MS, 6);
    const t0 = time(p.a);
    const t = timers.shift()!;
    now = t.at + 400; // a stall
    t.cb();
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MAX_MS, 6);
  });

  it('the test holds what moves (a still page to read), then vsync: played again from there, never stepped', async () => {
    page = startQuietPage(window);
    const p = pulse();
    // held while the test runs (a running pulse would make the frames paint-bound)
    expect(p.a.playState).toBe('paused');
    const t0 = time(p.a);
    // a fill starting meanwhile is held too
    const f = fill();
    expect(f.a.playState).toBe('paused');
    animationFrames(8, 16.67);
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(document.documentElement.dataset.wcQuietClock).toBe('frames');
    expect(p.a.playState).toBe('running');
    expect(f.a.playState).toBe('running');
    expect(time(p.a)).toBeCloseTo(t0, 6);
    advance(500);
    expect(p.a.playState).toBe('running');
    expect(page.stepped()).toBe(0);
    expect(loopTimers()).toHaveLength(0);
  });

  it('vsync is tested again after VSYNC_FRESH_MS (longer each time), and only while every stepped animation is new', async () => {
    page = startQuietPage(window);
    const p = pulse();
    animationFrames(8, 16.67);
    await settle();
    expect(page.mode()).toBe('vsync');
    // fills sliding: no test while the answer is fresh
    const slid: Animation[] = [];
    for (let i = 0; i < 5; i++) slid.push(fill().a);
    expect(frames).toHaveLength(0);
    // stale, but a pulse has run for long: a hold would show, no test
    now += VSYNC_FRESH_MS[0];
    slid.push(fill().a);
    expect(frames).toHaveLength(0);
    expect(p.a.playState).toBe('running');
    // the pulse and the slides gone (happy-dom does not end them by itself here): the next slide tests (and is held meanwhile)
    for (const a of [p.a, ...slid]) {
      a.finished.catch(() => {});
      a.cancel();
    }
    const f = fill();
    expect(frames).toHaveLength(1);
    expect(f.a.playState).toBe('paused');
    animationFrames(8, 16.67);
    await settle();
    expect(f.a.playState).toBe('running');
    // the second 'vsync' in a row: trusted for longer
    now += VSYNC_FRESH_MS[0] + 1;
    const g = fill().a;
    expect(frames).toHaveLength(0);
    now += VSYNC_FRESH_MS[1];
    for (const a of [f.a, g]) {
      a.finished.catch(() => {});
      a.cancel();
    }
    fill();
    expect(frames).toHaveLength(1);
  });

  it('the test says asap: the held ones are stepped from where they stood (no jump)', async () => {
    page = startQuietPage(window);
    const p = pulse();
    advance(30);
    const t0 = time(p.a);
    animationFrames(5, 0.3);
    await settle();
    expect(page.mode()).toBe('asap');
    advance(0);
    expect(p.a.playState).toBe('paused');
    expect(time(p.a)).toBeCloseTo(t0, 6);
    advance(QUIET_STEP_MS);
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MS, 0);
  });

  it('a group fill: taken at once by an extra step, stepped to its end and finished; the timer then stops', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    advance(10);
    // the grid's next step at +50; a fill starting at +10 is taken by a step now, the grid kept
    const grid = timers[0]!.at;
    const f = fill();
    expect(timers.map((t) => t.at)).toEqual([now]);
    advance(0);
    expect(f.a.playState).toBe('paused');
    expect(timers[0]!.at).toBe(grid);
    let ended = false;
    f.a.onfinish = () => (ended = true);
    advance(450);
    expect(f.a.playState).toBe('finished');
    expect(ended).toBe(true);
    expect(page.stepped()).toBe(1);
    // the pulse gone (its class removed): nothing left, no timer
    p.a.finished.catch(() => {});
    p.a.cancel();
    advance(QUIET_STEP_MS);
    expect(page.stepped()).toBe(0);
    expect(timers).toHaveLength(0);
  });

  it('a new value mid-slide: the old transition, cancelled, is dropped; the new one stepped', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const f1 = fill();
    advance(120);
    f1.a.finished.catch(() => {});
    f1.a.cancel();
    const f2 = fill(f1.el);
    advance(0);
    expect(page.stepped()).toBe(1);
    expect(f2.a.playState).toBe('paused');
    const t0 = time(f2.a), at = now, grid = timers[0]!.at;
    advance(grid + QUIET_STEP_MS - now);
    expect(time(f2.a) - t0).toBeCloseTo(grid + QUIET_STEP_MS - at, 6);
  });

  it('asap found by another test (the balloons\'): every stepped animation on the page taken', () => {
    page = startQuietPage(window);
    // the mode unknown while the page is hidden: no test
    hidden = true;
    const p = pulse();
    expect(frames).toHaveLength(0);
    hidden = false;
    noteFrameRate('asap', now);
    advance(0);
    expect(p.a.playState).toBe('paused');
    expect(page.stepped()).toBe(1);
  });

  it('a hidden page: the timer cleared, the finite ones finished, the infinite ones left paused; shown again, no jump', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    const f = fill();
    advance(100);
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(timers).toHaveLength(0);
    expect(f.a.playState).toBe('finished');
    expect(p.a.playState).toBe('paused');
    const t0 = time(p.a);
    advance(5000);
    expect(time(p.a)).toBe(t0);
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    advance(0);
    expect(time(p.a)).toBeCloseTo(t0, 6);
    advance(QUIET_STEP_MS);
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MS, 0);
  });

  it('destroy: listeners off, the timer cleared, the stepped animations back on the browser\'s clock', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    advance(0);
    expect(p.a.playState).toBe('paused');
    page.destroy();
    expect(timers).toHaveLength(0);
    expect(p.a.playState).toBe('running');
    pulse();
    expect(timers).toHaveLength(0);
  });
});
