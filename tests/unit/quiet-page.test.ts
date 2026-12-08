// @vitest-environment happy-dom
// Stage 98 (ADR 0197) and stage 99 (ADR 0198): the quiet page. The timers'
// pulse and the group fills are paused and stepped by one drift-corrected
// 20 Hz timer in every mode ('asap', 'vsync', or no answer at all): the
// quiet page runs no test of the page's frames (the balloons still do,
// through the page's shared answer, src/core/frame-rate.ts, whose own cases
// are here too). The clock, the animation frames and the timers are the
// test's own (happy-dom's animations run on `performance.now`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASAP_TEST, type FrameRate, type Verdict, detectAsap, frameRate, noteFrameRate, onFrameRate, resetFrameRate, testFrameRate } from '../../src/core/frame-rate';
import { QUIET_STEP_MAX_MS, QUIET_STEP_MS, STEPPED, type QuietPage, quietStep, startQuietPage } from '../../src/core/quiet-page';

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
/** The page's answer before the quiet page starts: none, or one a balloon's test gave. */
const MODES: (FrameRate | null)[] = [null, 'vsync', 'asap'];
const given = (m: FrameRate | null): void => {
  if (m) noteFrameRate(m, now);
};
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
    expect(STEPPED(other, 'animation', 'wc-look-fade')).toBe(false);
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

  it('vsync is trusted for `fresh` ms, then tested again (the balloons give 0: always again)', async () => {
    const a = testFrameRate(window);
    vsyncFrames();
    expect(await a.result).toBe('vsync');
    const b = testFrameRate(window, 60_000);
    expect(frames).toHaveLength(0);
    expect(await b.result).toBe('vsync');
    testFrameRate(window, 0);
    expect(frames).toHaveLength(1);
    now += 60_000;
    resetFrameRate();
    noteFrameRate('vsync', now - 60_001);
    testFrameRate(window, 60_000);
    expect(frames.length).toBeGreaterThan(0);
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

describe('the quiet page runs no test of the page\'s frames (ADR 0198)', () => {
  it('a still page, then pulses and slides: no animation frame asked for, no test, nothing written on the page', () => {
    page = startQuietPage(window);
    expect(document.documentElement.dataset.wcQuietClock).toBeUndefined();
    advance(10_000);
    const p = pulse();
    for (let i = 0; i < 10; i++) {
      quiet(fill().a);
      advance(333);
    }
    advance(60_000);
    expect(frames).toHaveLength(0);
    expect(page.tests()).toBe(0);
    expect(page.mode()).toBeNull();
    expect(frameRate()).toBeNull();
    expect(p.a.playState).toBe('paused');
  });

  it('mode() is the page\'s answer (a balloon\'s test), and changes nothing in the steps', () => {
    page = startQuietPage(window);
    const p = pulse();
    advance(0);
    const s0 = page.steps();
    advance(500);
    noteFrameRate('vsync', now);
    expect(page.mode()).toBe('vsync');
    advance(500);
    noteFrameRate('asap', now);
    expect(page.mode()).toBe('asap');
    advance(1000);
    expect(page.steps() - s0).toBe(40);
    expect(p.a.playState).toBe('paused');
    expect(loopTimers()).toHaveLength(1);
    expect(document.documentElement.dataset.wcQuietClock).toBeUndefined();
  });

  it('r13 F3: no page-wide scan, at the start or after: the new ones are read from their own elements', () => {
    const s0 = scans;
    page = startQuietPage(window);
    expect(scans).toBe(s0);
    expect(timers).toHaveLength(0);
    const p = pulse();
    for (let i = 0; i < 5; i++) quiet(fill().a);
    advance(1000);
    expect(p.a.playState).toBe('paused');
    expect(scans).toBe(s0);
  });

  it('other animations start no timer and are never touched', () => {
    page = startQuietPage(window);
    const el = document.createElement('div');
    document.body.append(el);
    const other = quiet(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 5000 }));
    Object.defineProperty(other, 'animationName', { value: 'wc-look-fade' });
    el.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }), { animationName: 'wc-look-fade' }));
    advance(1000);
    expect(other.playState).toBe('running');
    expect(timers).toHaveLength(0);
    expect(page.stepped()).toBe(0);
  });
});

describe.each(MODES)('the quiet page: the steps (the page\'s answer %s)', (mode) => {
  it('a pulse is taken at once and stepped at 20 Hz, each pulse keeping its phase', () => {
    given(mode);
    page = startQuietPage(window);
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

  it('late timers do not drift the grid; a stall is capped', () => {
    given(mode);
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
    given(mode);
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
    given(mode);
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
    given(mode);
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

  it('a hidden page: the timer cleared, the finite ones finished, the infinite ones left paused; shown again, no jump', () => {
    given(mode);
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

  it('a pulse that starts while the page is hidden is taken when it is shown again', () => {
    given(mode);
    page = startQuietPage(window);
    setHidden(true);
    const p = pulse();
    advance(5000);
    expect(timers).toHaveLength(0);
    expect(p.a.playState).toBe('running');
    setHidden(false);
    advance(0);
    expect(p.a.playState).toBe('paused');
    expect(page.stepped()).toBe(1);
    expect(frames).toHaveLength(0);
  });

  it('destroy: listeners off, the timers cleared, the stepped animations back on the browser\'s clock', () => {
    given(mode);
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

/** A pane's own slide-in (the Statistics pane's row or card): 200 ms of transform and opacity, no start event. */
function slide(): { el: HTMLElement; a: Animation } {
  const el = document.createElement('div');
  el.className = 'wc-st-row';
  document.body.append(el);
  const a = el.animate(
    [
      { transform: 'translateY(20px)', opacity: 0.2 },
      { transform: 'translateY(0)', opacity: 1 },
    ],
    { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' },
  );
  return { el, a };
}

describe('a pane\'s own Web Animation handed over (quietStep, take)', () => {
  it('paused at once in the caller\'s task, stepped at 20 Hz to its end and finished; the timer then stops', () => {
    page = startQuietPage(window);
    const s = slide();
    expect(quietStep(s.a)).toBe(s.a);
    expect(s.a.playState).toBe('paused');
    expect(page.stepped()).toBe(1);
    expect(page.adopts()).toBe(1);
    expect(frames).toHaveLength(0);
    let ended = false;
    s.a.onfinish = () => (ended = true);
    const seen: number[] = [];
    for (let i = 0; i < 3; i++) {
      advance(QUIET_STEP_MS);
      seen.push(time(s.a));
    }
    expect(seen.map((x) => Math.round(x))).toEqual([50, 100, 150]);
    advance(QUIET_STEP_MS);
    expect(s.a.playState).toBe('finished');
    expect(ended).toBe(true);
    expect(page.steps()).toBe(4);
    expect(page.stepped()).toBe(0);
    expect(timers).toHaveLength(0);
  });

  it('taken twice is one; the grid of a running pulse is kept', () => {
    page = startQuietPage(window);
    const p = pulse();
    advance(10);
    const grid = timers[0]!.at;
    const s = slide();
    quietStep(s.a);
    quietStep(s.a);
    expect(page.stepped()).toBe(2);
    expect(page.adopts()).toBe(2);
    expect(timers.map((t) => t.at)).toEqual([grid]);
    advance(250);
    expect(s.a.playState).toBe('finished');
    expect(p.a.playState).toBe('paused');
  });

  it('a hidden page: a finite one lands at once; without a quiet page or after destroy it stays on the browser\'s clock', () => {
    const s0 = slide();
    quietStep(s0.a);
    expect(s0.a.playState).toBe('running');
    page = startQuietPage(window);
    setHidden(true);
    const s1 = slide();
    quietStep(s1.a);
    expect(s1.a.playState).toBe('finished');
    expect(timers).toHaveLength(0);
    setHidden(false);
    page.destroy();
    const s2 = slide();
    quietStep(s2.a);
    expect(s2.a.playState).toBe('running');
  });

  it('taken mid-grid: the first step moves it by the whole step, so it finishes one step early (150–200 ms)', () => {
    page = startQuietPage(window);
    const p = pulse();
    advance(10);
    const t0 = now;
    const s = slide();
    quietStep(s.a);
    expect(time(s.a)).toBe(0);
    advance(timers[0]!.at - now);
    expect(now - t0).toBe(40);
    expect(Math.round(time(s.a))).toBe(50);
    advance(t0 + 190 - now);
    expect(s.a.playState).toBe('finished');
    expect(page.stepped()).toBe(1);
    expect(p.a.playState).toBe('paused');
  });

  it('cancelled or finished by the pane while stepped: dropped at the next step; the timer stops when none is left', () => {
    page = startQuietPage(window);
    const s1 = slide();
    const s2 = slide();
    quietStep(s1.a);
    quietStep(s2.a);
    expect(page.stepped()).toBe(2);
    quiet(s1.a).cancel();
    advance(QUIET_STEP_MS);
    expect(page.stepped()).toBe(1);
    expect(s1.a.playState).toBe('idle');
    s2.a.finish();
    advance(QUIET_STEP_MS);
    expect(page.stepped()).toBe(0);
    expect(s2.a.playState).toBe('finished');
    expect(timers).toHaveLength(0);
  });

  it('one already finished or cancelled is not taken (no adopt counted, no timer)', () => {
    page = startQuietPage(window);
    const s1 = slide();
    s1.a.finish();
    const s2 = slide();
    quiet(s2.a).cancel();
    quietStep(s1.a);
    quietStep(s2.a);
    expect(page.adopts()).toBe(0);
    expect(page.stepped()).toBe(0);
    expect(timers).toHaveLength(0);
    expect(s1.a.playState).toBe('finished');
    expect(s2.a.playState).toBe('idle');
  });

  it('destroy while a taken slide is paused: it runs again on the browser\'s clock', () => {
    page = startQuietPage(window);
    const s = slide();
    quietStep(s.a);
    advance(QUIET_STEP_MS);
    expect(s.a.playState).toBe('paused');
    page.destroy();
    expect(s.a.playState).toBe('running');
    expect(Math.round(time(s.a))).toBe(50);
    expect(timers).toHaveLength(0);
  });
});
