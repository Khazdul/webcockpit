// @vitest-environment happy-dom
// Stage 98 (ADR 0197): the quiet page under Firefox's layout.frame_rate 0.
// The page's mode is shared (src/core/frame-rate.ts) and tested on a still
// page (after the boot, and when a 'vsync' is due for another look); a
// stepped animation's start before any answer is the fallback, with a
// capped hold. 'asap' found by anyone is taken by everyone. In 'asap' the
// timers' pulse and the group fills are paused and stepped by one
// drift-corrected 20 Hz timer; in 'vsync' they are never stepped (review
// r10's findings F1–F5 each have a case here). The clock, the animation frames and the timers are
// the test's own (happy-dom's animations run on `performance.now`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASAP_TEST, type Verdict, detectAsap, frameRate, frameRateSure, noteFrameRate, onFrameRate, resetFrameRate, testFrameRate } from '../../src/core/frame-rate';
import {
  HOLD_CAP_MS,
  IDLE_RETRY_MS,
  IDLE_TEST_MS,
  QUIET_STEP_MAX_MS,
  QUIET_STEP_MS,
  SETTLE_MS,
  STEPPED,
  VSYNC_FRESH_MS,
  VSYNC_SURE_MS,
  type QuietPage,
  startQuietPage,
} from '../../src/core/quiet-page';

let now = 0;
let frames: { id: number; cb: (t: number) => void }[] = [];
let timers: { id: number; at: number; cb: () => void }[] = [];
let ids = 0;
let hidden = false;
let scans = 0;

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
  // happy-dom has no document.getAnimations: every element's own (counted: a page-wide scan flushes style)
  scans = 0;
  (document as unknown as { getAnimations: () => Animation[] }).getAnimations = () => {
    scans++;
    return [...document.querySelectorAll('*')].flatMap((e) => ownAnims.call(e));
  };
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
/** The page hidden or shown, its event sent. */
function setHidden(v: boolean): void {
  hidden = v;
  document.dispatchEvent(new Event('visibilitychange'));
}
/** A test's frames: asap (fast) or vsync (a steady 60 Hz). */
const asapFrames = () => animationFrames(6, 0.3);
const vsyncFrames = () => animationFrames(8, 16.67);
const quiet = (a: Animation) => {
  a.finished.catch(() => {});
  return a;
};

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

describe('the test and the page\'s answer (frame-rate.ts)', () => {
  const verdict = async (go: () => void): Promise<Verdict> => {
    const d = detectAsap(window);
    let v: Verdict | null = null;
    void d.verdict.then((x) => (v = x));
    go();
    await settle();
    return v!;
  };

  it('says how it decided: asap, steady, the wait, hidden (at the start or during)', async () => {
    expect(await verdict(asapFrames)).toBe('asap');
    expect(await verdict(vsyncFrames)).toBe('steady');
    expect(await verdict(() => {
      animationFrames(8, 0);
      advance(ASAP_TEST.wait);
    })).toBe('asap');
    expect(await verdict(() => advance(ASAP_TEST.wait))).toBe('wait');
    expect(await verdict(() => {
      animationFrames(2, 16.67);
      setHidden(true);
    })).toBe('hidden');
    expect(frames).toHaveLength(0);
    expect(await verdict(() => {})).toBe('hidden');
  });

  it('one test for every caller; its answer recorded and told; asap kept', async () => {
    const told: string[] = [];
    onFrameRate((r) => told.push(r));
    const a = testFrameRate(window), b = testFrameRate(window);
    expect(frames).toHaveLength(1);
    asapFrames();
    expect(await a.result).toBe('asap');
    expect(await b.result).toBe('asap');
    expect(frameRate()).toBe('asap');
    expect(told).toEqual(['asap']);
    const c = testFrameRate(window);
    expect(frames).toHaveLength(0);
    expect(await c.result).toBe('asap');
    noteFrameRate('vsync', now);
    expect(frameRate()).toBe('asap');
  });

  it('vsync is sure only from steady frames of a test started on a still page', async () => {
    const a = testFrameRate(window);
    vsyncFrames();
    expect(await a.result).toBe('vsync');
    expect(frameRateSure()).toBe(false);
    const b = testFrameRate(window, 0, true);
    advance(ASAP_TEST.wait);
    expect(await b.result).toBe('vsync');
    expect(frameRateSure()).toBe(false);
    const c = testFrameRate(window, 0, true);
    vsyncFrames();
    expect(await c.result).toBe('vsync');
    expect(frameRateSure()).toBe(true);
    // trusted for `fresh` ms
    const d = testFrameRate(window, 60_000);
    expect(frames).toHaveLength(0);
    expect(await d.result).toBe('vsync');
  });

  it('r10 F2: a test during which the page was hidden records no answer; its waiters get null', async () => {
    const a = testFrameRate(window);
    animationFrames(2, 16.67);
    setHidden(true);
    expect(await a.result).toBeNull();
    expect(frameRate()).toBeNull();
    setHidden(false);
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

describe('the quiet page: the test on a still page', () => {
  it('idle: one test IDLE_TEST_MS after the start; a steady vsync is trusted for VSYNC_SURE_MS', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS - 1);
    expect(frames).toHaveLength(0);
    advance(1);
    expect(frames).toHaveLength(1);
    vsyncFrames();
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(frameRateSure()).toBe(true);
    expect(document.documentElement.dataset.wcQuietClock).toBe('frames');
    advance(VSYNC_SURE_MS - 1000);
    expect(frames).toHaveLength(0);
    expect(page.tests()).toBe(1);
    advance(1000);
    expect(frames).toHaveLength(1);
  });

  it('a sure vsync due for another look waits for a still page (looks again later, longer each time)', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS);
    vsyncFrames();
    await settle();
    expect(frameRateSure()).toBe(true);
    const el = document.createElement('div');
    document.body.append(el);
    const other = quiet(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VSYNC_SURE_MS * 2 }));
    advance(VSYNC_SURE_MS);
    expect(frames).toHaveLength(0);
    const looks = scans;
    advance(IDLE_RETRY_MS[0] + IDLE_RETRY_MS[1] + IDLE_RETRY_MS[2]);
    expect(scans - looks).toBe(3);
    expect(frames).toHaveLength(0);
    other.cancel();
    advance(IDLE_RETRY_MS[3]);
    expect(frames).toHaveLength(1);
  });

  it('M43 m43-f-r1: bars sliding from the connect: no test while the page settles, then one anyway, nothing held: asap', async () => {
    page = startQuietPage(window);
    const slides: Animation[] = [];
    const slide = () => {
      for (const a of slides.splice(0)) quiet(a).cancel();
      slides.push(fill().a);
    };
    // Group.Update 3 a second from the start: never still
    for (let t = 0; t < SETTLE_MS; t += 333) {
      slide();
      expect(frames).toHaveLength(0);
      advance(333);
    }
    // the look at the settling's end finds it moving, looks once more, then tests with the bars sliding
    for (let t = 0; t < IDLE_RETRY_MS[0] + 400 && frames.length === 0; t += 333) {
      slide();
      advance(333);
    }
    expect(frames).toHaveLength(1);
    expect(slides[0]!.playState).toBe('running');
    asapFrames();
    await settle();
    expect(page.mode()).toBe('asap');
    expect(document.documentElement.dataset.wcAsapGaps).toMatch(/^Am@\d+: 0\.30 0\.30/);
    slide();
    advance(0);
    expect(slides[0]!.playState).toBe('paused');
  });

  it('an unsure vsync is tested again while bars slide (nothing held): a test spoilt at the load does not stick', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS);
    advance(ASAP_TEST.wait); // spoilt: the wait
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(frameRateSure()).toBe(false);
    expect(document.documentElement.dataset.wcAsapGaps).toMatch(/^Ws@/);
    const el = document.createElement('span');
    el.className = 'wc-gp-fill';
    document.body.append(el);
    let f = quiet(fill(el).a);
    // the events do nothing (F3); the look 5 s later finds the bars moving, looks once more, then tests
    advance(VSYNC_FRESH_MS[0]);
    expect(frames).toHaveLength(0);
    quiet(f).cancel();
    f = quiet(fill(el).a);
    advance(IDLE_RETRY_MS[0]);
    expect(frames).toHaveLength(1);
    expect(f.playState).toBe('running');
    asapFrames();
    await settle();
    expect(page.mode()).toBe('asap');
    advance(0);
    expect(f.playState).toBe('paused');
  });

  it('r10 F3: in vsync a stepped animation\'s start does nothing: no scan, no hold, no test', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS);
    vsyncFrames();
    await settle();
    const s0 = scans;
    for (let i = 0; i < 20; i++) quiet(fill().a);
    const p = pulse();
    expect(scans).toBe(s0);
    expect(frames).toHaveLength(0);
    expect(p.a.playState).toBe('running');
    advance(1000);
    expect(p.a.playState).toBe('running');
    expect(page.stepped()).toBe(0);
    expect(loopTimers()).toHaveLength(0);
  });

  it('an unsure vsync (the wait) is looked at again after VSYNC_FRESH_MS, on a still page, and becomes sure', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS);
    advance(ASAP_TEST.wait);
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(frameRateSure()).toBe(false);
    advance(VSYNC_FRESH_MS[0] - 10);
    expect(frames).toHaveLength(0);
    advance(10);
    expect(frames).toHaveLength(1);
    vsyncFrames();
    await settle();
    expect(frameRateSure()).toBe(true);
    expect(page.tests()).toBe(2);
  });

  it('asap from the still-page test: a later pulse is taken at once and stepped at 20 Hz, each pulse keeping its phase', async () => {
    page = startQuietPage(window);
    advance(IDLE_TEST_MS);
    asapFrames();
    await settle();
    expect(document.documentElement.dataset.wcQuietClock).toBe('timer');
    const p1 = pulse();
    advance(0);
    expect(p1.a.playState).toBe('paused');
    advance(300);
    const p2 = pulse();
    advance(0);
    expect(p2.a.playState).toBe('paused');
    expect(page.stepped()).toBe(2);
    const phase = time(p1.a) - time(p2.a);
    expect(phase).toBeGreaterThan(250);
    const s0 = page.steps(), t0 = time(p1.a);
    advance(1000);
    expect(page.steps() - s0).toBe(20);
    expect(time(p1.a) - t0).toBeCloseTo(1000, 0);
    expect(time(p1.a) - time(p2.a)).toBeCloseTo(phase, 6);
    expect(loopTimers()).toHaveLength(1);
    expect(frames).toHaveLength(0);
  });
});

describe('the quiet page: the fallback test at a stepped animation\'s start', () => {
  it('r10 F1: the new ones held at most HOLD_CAP_MS while the test goes on; vsync then unsure, looked at again later', async () => {
    page = startQuietPage(window);
    advance(SETTLE_MS);
    const p = pulse();
    expect(frames).toHaveLength(1);
    expect(p.a.playState).toBe('paused');
    const f = fill();
    expect(f.a.playState).toBe('paused');
    advance(HOLD_CAP_MS);
    expect(p.a.playState).toBe('running');
    expect(f.a.playState).toBe('running');
    // the test still runs: a slide starting now is not held
    expect(frames).toHaveLength(1);
    const g = fill();
    expect(g.a.playState).toBe('running');
    vsyncFrames();
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(frameRateSure()).toBe(false);
    expect(page.stepped()).toBe(0);
  });

  it('the answer before the cap: vsync plays the held ones again from where they stood', async () => {
    page = startQuietPage(window);
    advance(SETTLE_MS);
    const p = pulse();
    const t0 = time(p.a);
    animationFrames(8, 4.2); // a 240 Hz screen answers within the cap
    await settle();
    expect(page.mode()).toBe('vsync');
    expect(p.a.playState).toBe('running');
    expect(time(p.a)).toBeCloseTo(t0, 6);
  });

  it('asap: the held ones are stepped from where they stood (no jump)', async () => {
    page = startQuietPage(window);
    advance(SETTLE_MS);
    const p = pulse();
    advance(10);
    const t0 = time(p.a);
    asapFrames();
    await settle();
    expect(page.mode()).toBe('asap');
    advance(0);
    expect(p.a.playState).toBe('paused');
    expect(time(p.a)).toBeCloseTo(t0, 6);
    advance(QUIET_STEP_MS);
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MS, 0);
  });

  it('r10 F5: a pulse that has run long (started while hidden) is not held; shown again the page is looked at', async () => {
    page = startQuietPage(window);
    setHidden(true);
    const p = pulse();
    expect(frames).toHaveLength(0);
    advance(5000);
    setHidden(false);
    // a test at once, the old pulse left running
    expect(frames).toHaveLength(1);
    expect(p.a.playState).toBe('running');
    asapFrames();
    await settle();
    advance(0);
    expect(p.a.playState).toBe('paused');
  });

  it('r10 F2: hidden during the test: no answer, the held ones released; the next start asks again', async () => {
    page = startQuietPage(window);
    advance(SETTLE_MS);
    const p = pulse();
    setHidden(true);
    await settle();
    expect(page.mode()).toBeNull();
    expect(p.a.playState).toBe('running');
    // shown again with the pulse running: looked at again at once
    setHidden(false);
    expect(frames.length).toBeGreaterThan(0);
    asapFrames();
    await settle();
    expect(page.mode()).toBe('asap');
  });
});

describe('the quiet page: the steps (asap)', () => {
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
      now = t.at + 7;
      t.cb();
    }
    for (let i = 1; i < due.length; i++) expect(due[i]! - due[i - 1]!).toBeCloseTo(QUIET_STEP_MS, 6);
    const t0 = time(p.a);
    const t = timers.shift()!;
    now = t.at + 400;
    t.cb();
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MAX_MS, 6);
  });

  it('r10 F4: a new animation is taken by an extra pass that writes nothing else; the grid keeps 20 steps a second', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    advance(10);
    const grid = timers[0]!.at;
    const tp = time(p.a);
    const f = fill();
    expect(timers.map((t) => t.at)).toEqual([now]);
    advance(0);
    expect(f.a.playState).toBe('paused');
    // the pulse untouched by the extra pass
    expect(time(p.a)).toBe(tp);
    expect(timers[0]!.at).toBe(grid);
    // a fight: 10 slides a second (on other bars), the grid still 20 steps a second
    const s0 = page.steps(), a0 = page.adopts();
    for (let i = 0; i < 10; i++) {
      advance(100);
      const el = document.createElement('span');
      el.className = 'wc-gp-fill';
      document.body.append(el);
      quiet(fill(el).a);
    }
    advance(0);
    expect(page.steps() - s0).toBe(20);
    expect(page.adopts() - a0).toBe(10);
  });

  it('a group fill: stepped to its end and finished; the timer then stops', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const p = pulse();
    advance(10);
    const f = fill();
    advance(0);
    let ended = false;
    f.a.onfinish = () => (ended = true);
    advance(450);
    expect(f.a.playState).toBe('finished');
    expect(ended).toBe(true);
    expect(page.stepped()).toBe(1);
    quiet(p.a).cancel();
    advance(QUIET_STEP_MS);
    expect(page.stepped()).toBe(0);
    expect(timers).toHaveLength(0);
  });

  it('a new value mid-slide: the old transition, cancelled, is dropped; the new one stepped', () => {
    noteFrameRate('asap', now);
    page = startQuietPage(window);
    const f1 = fill();
    advance(120);
    quiet(f1.a).cancel();
    const f2 = fill(f1.el);
    advance(0);
    expect(page.stepped()).toBe(1);
    expect(f2.a.playState).toBe('paused');
    const t0 = time(f2.a), grid = timers[0]!.at;
    advance(grid + QUIET_STEP_MS - now);
    // the extra pass does not move the clock: the grid steps from the last grid step
    expect(time(f2.a) - t0).toBeGreaterThan(QUIET_STEP_MS - 1);
    expect(time(f2.a) - t0).toBeLessThanOrEqual(QUIET_STEP_MAX_MS);
  });

  it('asap found by another test (the balloons\'): every stepped animation on the page taken', () => {
    page = startQuietPage(window);
    setHidden(true);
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
    setHidden(true);
    expect(timers).toHaveLength(0);
    expect(f.a.playState).toBe('finished');
    expect(p.a.playState).toBe('paused');
    const t0 = time(p.a);
    advance(5000);
    expect(time(p.a)).toBe(t0);
    setHidden(false);
    advance(0);
    expect(time(p.a)).toBeCloseTo(t0, 6);
    advance(QUIET_STEP_MS);
    expect(time(p.a) - t0).toBeCloseTo(QUIET_STEP_MS, 0);
  });

  it('destroy: listeners off, the timers cleared, the stepped animations back on the browser\'s clock', () => {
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
