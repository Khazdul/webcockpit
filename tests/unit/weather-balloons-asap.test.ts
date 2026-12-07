// @vitest-environment happy-dom
// Stage 96 (ADR 0196): the balloons' clocks in the page's hands where the
// browser paints as soon as it can (Firefox's layout.frame_rate 0). The
// test on the first notice (a few animation frames' spacing), and in
// 'asap' mode: the loop on a drift-corrected timer of 1000/60 ms, every
// animation in a flying balloon paused and moved on by each step, the
// flight's clock reading its animation, a hidden page, a resting balloon,
// destroy. The animation frames, the timers and the clock are the test's
// own (happy-dom's animations run on `performance.now` and `setTimeout`).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ASAP_TEST, STEP_MAX_MS, STEP_MS, type BalloonsHost, detectAsap, startBalloons } from '../../src/weather/balloons/balloons';
import { SAMPLE_KILLS, SAMPLE_MOMENTS } from '../../src/weather/balloons/feed';
import { frameRate as pageFrameRate, noteFrameRate, resetFrameRate } from '../../src/core/frame-rate';
import { startQuietPage } from '../../src/core/quiet-page';
import { type LaneGeom, flightTotal } from '../../src/weather/balloons/flight';
import type { BalloonSkin, SkinFactory } from '../../src/weather/balloons/skin';

const GEOM: LaneGeom = { W: 1920, H: 1080, out: { x: 0, y: 0, w: 1410, h: 1045 }, cell: { w: 9, h: 18 }, protect: { fadeTop: 970 } };

// ---- the test's clock, animation frames and timers
let now = 0;
let frames: { id: number; cb: (t: number) => void }[] = [];
let timers: { id: number; at: number; cb: () => void }[] = [];
let ids = 0;
/** When each loop timer was asked for and for how long (the balloons' own: STEP_MS-ish). */
let asked: { at: number; ms: number }[] = [];

/** happy-dom's getAnimations has no `subtree`: the element's own and its descendants'. */
const ownAnims = Element.prototype.getAnimations;
beforeEach(() => {
  // the page's answer is module-wide (ADR 0197): each test starts from an untested page
  resetFrameRate();
  now = 1000;
  parts.length = 0;
  delete document.documentElement.dataset.wcBalloonClock;
  frames = [];
  timers = [];
  asked = [];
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
    if (Number(ms) <= STEP_MS + 1) asked.push({ at: now, ms: Number(ms) });
    return ids;
  }) as unknown as typeof window.setTimeout);
  vi.spyOn(window, 'clearTimeout').mockImplementation(((id: number) => {
    timers = timers.filter((t) => t.id !== id);
  }) as unknown as typeof window.clearTimeout);
  Element.prototype.getAnimations = function (this: Element, o?: GetAnimationsOptions) {
    const all = ownAnims.call(this);
    if (o?.subtree) for (const d of this.querySelectorAll('*')) all.push(...ownAnims.call(d));
    return all;
  };
});
afterEach(() => {
  vi.restoreAllMocks();
  Element.prototype.getAnimations = ownAnims;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
});

/** Runs the timers due in the next `ms` (each at its time; `late` ms late). */
function advance(ms: number, late = 0): void {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift();
    now = Math.max(now, t.at + late);
    t.cb();
  }
  now = Math.max(now, end);
}

/** `n` animation frames, `gap` ms apart. */
function animationFrames(n: number, gap: number): void {
  for (let i = 0; i < n; i++) {
    now += gap;
    for (const f of frames.splice(0)) f.cb(now);
  }
}

/** A flushed promise queue. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/**
 * A skin with parts that animate as the rig's do: a CSS-like infinite one
 * (an `alternate` loop), and a one-shot that removes its element when it
 * finishes (rig.ts setEnv); `rest` pauses every part's animation, as the rig's.
 */
const parts: { loop: Animation; once: Animation; onceEl: HTMLElement; skin: BalloonSkin }[] = [];
const partsSkin: SkinFactory = (doc) => {
  const el = doc.createElement('div');
  const root = doc.createElement('div');
  const fk = doc.createElement('i');
  const old = doc.createElement('b');
  root.append(fk, old);
  el.append(root);
  const loop = fk.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(4deg)' }], { duration: 410, iterations: Infinity, direction: 'alternate' });
  const once = old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, fill: 'forwards' });
  once.onfinish = () => old.remove();
  const skin: BalloonSkin = {
    el,
    size: { w: 160, h: 200 },
    setMood() {},
    setSign() {},
    rest() {
      for (const a of root.getAnimations({ subtree: true })) a.pause();
    },
    destroy() {
      el.remove();
    },
  };
  parts.push({ loop, once, onceEl: old, skin });
  return skin;
};

function cockpit(): HTMLElement {
  const root = document.createElement('div');
  const back = document.createElement('canvas');
  back.className = 'wc-weather-layer wc-weather-back';
  const game = document.createElement('div');
  game.className = 'wc-game';
  root.append(back, game);
  document.body.append(root);
  return root;
}

const start = (o: Partial<BalloonsHost> = {}) =>
  startBalloons({ root: cockpit(), compositor: true, geometry: () => GEOM, reducedMotion: () => false, skin: partsSkin, random: () => 0.3, ...o });

const time = (a: Animation): number => Number(a.currentTime);

describe('the test for frames as soon as possible (detectAsap)', () => {
  let got: boolean | null = null;
  const run = async (gaps: number[]): Promise<boolean | null> => {
    const d = detectAsap(window);
    got = null;
    void d.result.then((v) => (got = v));
    animationFrames(1, 0);
    for (const g of gaps) animationFrames(1, g);
    await settle();
    return got;
  };

  it('frames under 3.5 ms apart: asap after four such intervals', async () => {
    expect(await run([0.3, 0.1, 0.4])).toBeNull();
    expect(frames).toHaveLength(1);
    frames = [];
    timers = [];
    expect(await run([0.3, 0.1, 0.4, 0])).toBe(true);
    expect(frames).toHaveLength(0);
    expect(timers).toHaveLength(0);
  });

  it('a page busy loading among fast frames (long, uneven intervals): still asap', async () => {
    expect(await run([30, 0.2, 12, 45, 3, 0.1, 25, 0.4, 7, 0.2])).toBe(true);
  });

  it('a real window busy loading (stage 96 M37g: 2–3.6 ms between long ones, none under 2): asap', async () => {
    expect(await run([12.76, 39.42, 11.82, 26.24, 3.62, 25.74, 2.22, 26.04, 3.04, 25.14, 2.02, 23.66, 2.28])).toBe(true);
  });

  it.each([
    ['240 Hz', 4.17],
    ['60 Hz', 16.67],
    ['120 Hz', 8.33],
  ])('a steady refresh (%s): vsync after six intervals', async (_, gap) => {
    expect(await run(Array(5).fill(gap))).toBeNull();
    frames = [];
    timers = [];
    expect(await run(Array(6).fill(gap).map((g, i) => g + (i % 2 ? 0.4 : -0.4)))).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it('a janky refresh (uneven intervals, none fast): vsync at the wait', async () => {
    expect(await run([16.7, 33.3, 16.7, 50, 16.7, 16.7, 33.4, 16.6])).toBeNull();
    advance(ASAP_TEST.wait);
    await settle();
    expect(got).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it('no animation frames (a hidden page): vsync after the wait; cancel settles false too', async () => {
    const d = detectAsap(window);
    let got: boolean | null = null;
    void d.result.then((v) => (got = v));
    advance(ASAP_TEST.wait - 1);
    await settle();
    expect(got).toBeNull();
    advance(2);
    await settle();
    expect(got).toBe(false);
    expect(frames).toHaveLength(0);
    const d2 = detectAsap(window);
    d2.cancel();
    expect(await d2.result).toBe(false);
    expect(frames).toHaveLength(0);
    expect(timers).toHaveLength(0);
  });
});

describe('the first notice tests the page (ADR 0196)', () => {
  it('asap: a fixed skin launches at once, then the loop moves to the timer with every clock paused where it was', async () => {
    const b = start();
    expect(b.frameRate()).toBeNull();
    b.show(SAMPLE_KILLS.good[0]!);
    const { anim } = b.flights()[0]!;
    expect(anim!.playState).toBe('running');
    // the test's frames and the loop's first frame share the animation frames: all come at once
    animationFrames(5, 0.3);
    await settle();
    expect(b.frameRate()).toBe('asap');
    expect(document.documentElement.dataset.wcBalloonClock).toBe('timer');
    expect(anim!.playState).toBe('paused');
    expect(parts.at(-1)!.loop.playState).toBe('paused');
    expect(frames).toHaveLength(0);
    expect(timers.length).toBeGreaterThan(0);
    b.destroy();
  });

  it('vsync: the loop stays on animation frames and nothing is paused', async () => {
    const b = start();
    b.show(SAMPLE_KILLS.good[0]!);
    animationFrames(7, 16.67);
    await settle();
    expect(b.frameRate()).toBe('vsync');
    expect(document.documentElement.dataset.wcBalloonClock).toBe('frames');
    animationFrames(30, 16.67);
    const { anim, t } = b.flights()[0]!;
    expect(anim!.playState).toBe('running');
    expect(parts.at(-1)!.loop.playState).toBe('running');
    expect(t).toBeCloseTo((37 * 16.67) / 1000, 3);
    expect(timers.filter((x) => x.at - now <= STEP_MS + 1)).toHaveLength(0);
    b.destroy();
  });

  it('asap is kept: later notices do not test again; a new module takes the page\'s answer, a new page tests again', async () => {
    const spy = vi.spyOn(window, 'requestAnimationFrame');
    const b = start();
    b.show(SAMPLE_MOMENTS.levelup);
    animationFrames(5, 0.3);
    await settle();
    expect(b.frameRate()).toBe('asap');
    const n = spy.mock.calls.length;
    b.show(SAMPLE_MOMENTS.death);
    advance(500);
    expect(spy.mock.calls.length).toBe(n);
    b.destroy();
    // a new module takes the page's answer (ADR 0197): no test
    expect(pageFrameRate()).toBe('asap');
    const b2 = start();
    expect(b2.frameRate()).toBe('asap');
    b2.show(SAMPLE_MOMENTS.levelup);
    expect(spy.mock.calls.length).toBe(n);
    b2.destroy();
    // a new page (the answer forgotten) tests again
    resetFrameRate();
    const b3 = start();
    expect(b3.frameRate()).toBeNull();
    // the page keeps the last answer until the new module's test says
    expect(document.documentElement.dataset.wcBalloonClock).toBe('timer');
    b3.show(SAMPLE_MOMENTS.levelup);
    expect(spy.mock.calls.length).toBeGreaterThan(n);
    b3.destroy();
  });

  it('vsync is tested again at the next notice onto an empty sky (a page busy painting gave steady frames), not while one flies', async () => {
    const b = start();
    b.show(SAMPLE_MOMENTS.levelup);
    animationFrames(7, 10.5);
    await settle();
    expect(b.frameRate()).toBe('vsync');
    // a balloon up: no test
    const pending = frames.length;
    b.show(SAMPLE_MOMENTS.death);
    expect(frames.length).toBe(pending);
    // both gone, the sky empty: the next notice tests, and finds the page idle
    // (happy-dom finishes a running animation by a timer)
    for (let i = Math.ceil((Math.max(...b.flights().map((f) => flightTotal(f.plan))) * 1000 + 500) / 16.67); i > 0; i--) {
      animationFrames(1, 16.67);
      advance(0);
    }
    expect(b.list()).toHaveLength(0);
    b.show(SAMPLE_MOMENTS.achievement);
    animationFrames(6, 0.3);
    await settle();
    expect(b.frameRate()).toBe('asap');
    expect(document.documentElement.dataset.wcBalloonClock).toBe('timer');
    expect(b.flights()[0]!.anim!.playState).toBe('paused');
    b.destroy();
  });

  it('asap found by another test of the page (ADR 0197): a balloon flying on frames moves to the timer', async () => {
    const b = start();
    b.show(SAMPLE_KILLS.good[0]!);
    animationFrames(7, 16.67);
    await settle();
    expect(b.frameRate()).toBe('vsync');
    const { anim } = b.flights()[0]!;
    expect(anim!.playState).toBe('running');
    noteFrameRate('asap', now);
    expect(b.frameRate()).toBe('asap');
    expect(document.documentElement.dataset.wcBalloonClock).toBe('timer');
    expect(anim!.playState).toBe('paused');
    expect(frames).toHaveLength(0);
    const t0 = time(anim!);
    advance(200);
    expect(time(anim!)).toBeGreaterThan(t0 + 150);
    b.destroy();
  });

  it('the quiet page beside them (ADR 0198) tests nothing: the first notice tests, and its answer is the page\'s', async () => {
    const quietPage = startQuietPage(window);
    try {
      advance(60_000);
      expect(frames).toHaveLength(0);
      expect(pageFrameRate()).toBeNull();
      const b = start();
      expect(b.frameRate()).toBeNull();
      b.show(SAMPLE_KILLS.good[0]!);
      expect(frames.length).toBeGreaterThan(0);
      animationFrames(5, 0.3);
      await settle();
      expect(b.frameRate()).toBe('asap');
      expect(pageFrameRate()).toBe('asap');
      expect(quietPage.mode()).toBe('asap');
      expect(quietPage.tests()).toBe(0);
      b.destroy();
    } finally {
      quietPage.destroy();
      delete document.documentElement.dataset.wcQuietClock;
    }
  });

  it('a notice on a hidden page (ADR 0197, r10 F2): its test reads nothing and records no answer; the next notice tests again', async () => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    const b = start();
    b.show(SAMPLE_KILLS.good[0]!);
    await settle();
    expect(b.frameRate()).toBeNull();
    expect(pageFrameRate()).toBeNull();
    expect(document.documentElement.dataset.wcBalloonClock).toBeUndefined();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    b.destroy();
    const b2 = start();
    b2.show(SAMPLE_KILLS.good[0]!);
    animationFrames(5, 0.3);
    await settle();
    expect(b2.frameRate()).toBe('asap');
    b2.destroy();
  });

  it('the balloons\' answer is the page\'s: their test records it, and a waiter that gives up does not', async () => {
    const b = start();
    b.show(SAMPLE_KILLS.good[0]!);
    animationFrames(5, 0.3);
    await settle();
    expect(pageFrameRate()).toBe('asap');
    b.destroy();
    resetFrameRate();
    const b2 = start();
    b2.show(SAMPLE_KILLS.good[0]!);
    b2.destroy();
    await settle();
    expect(pageFrameRate()).toBeNull();
  });

  it('a given frame rate is used as it is, without a test', () => {
    const spy = vi.spyOn(window, 'requestAnimationFrame');
    const b = start({ frameRate: 'asap' });
    expect(b.frameRate()).toBe('asap');
    b.show(SAMPLE_MOMENTS.levelup);
    expect(spy).not.toHaveBeenCalled();
    expect(timers.length).toBeGreaterThan(0);
    b.destroy();
  });
});

describe('asap: the clocks stepped by a drift-corrected timer (ADR 0196)', () => {
  it('each step moves the flight and every part by the time it took; the flight follows its clock', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    const { anim } = b.flights()[0]!;
    const p = parts.at(-1)!;
    // the first step pauses the clocks the browser ran until then (none: no time passed)
    advance(STEP_MS + 0.01);
    expect(anim!.playState).toBe('paused');
    expect(p.loop.playState).toBe('paused');
    const a0 = time(anim!), l0 = time(p.loop);
    // a second of steps: each clock exactly one second on, however the timers fell
    advance(1000, 3);
    const dt = now - (1000 + STEP_MS + 0.01);
    expect(time(anim!) - a0).toBeGreaterThan(990);
    expect(time(p.loop) - l0).toBeCloseTo(time(anim!) - a0, 6);
    expect(Math.abs(time(anim!) - a0 - dt)).toBeLessThan(STEP_MS + 4);
    expect(b.flights()[0]!.t).toBeCloseTo(time(anim!) / 1000, 6);
    // the one-shot reached its end: finished (its `finish` handler ran), not paused past it
    expect(p.once.playState).toBe('finished');
    expect(p.onceEl.isConnected).toBe(false);
    b.destroy();
  });

  it('a step is capped at STEP_MAX_MS (a stall does not make a balloon jump)', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    advance(STEP_MS * 3);
    const { anim } = b.flights()[0]!;
    const a0 = time(anim!);
    // the next timer fires a second late
    const t = timers.sort((x, y) => x.at - y.at)[0]!;
    timers = timers.filter((x) => x !== t);
    now = t.at + 1000;
    t.cb();
    expect(time(anim!) - a0).toBeCloseTo(STEP_MAX_MS, 6);
    b.destroy();
  });

  it('the schedule is drift-corrected: 1000/60 ms apart on average over many steps, whatever each timer\'s lateness', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    const ticks: number[] = [];
    const t0 = now;
    // every timer fires 1–4 ms late (as browsers' timers do)
    let k = 0;
    for (let i = 0; i < 600; i++) {
      const t = timers.sort((x, y) => x.at - y.at)[0]!;
      timers = timers.filter((x) => x !== t);
      now = Math.max(now, t.at + 1 + (k++ % 4));
      ticks.push(now);
      t.cb();
    }
    const mean = (ticks.at(-1)! - ticks[0]!) / (ticks.length - 1);
    expect(mean).toBeCloseTo(1000 / 60, 1);
    // a plain 16.67 ms timer from each step's own time would have drifted by the lateness: 600 × 2.5 ms
    expect(ticks.at(-1)! - t0).toBeLessThan(600 * STEP_MS + 5);
    b.destroy();
  });

  it('a flight ends as it would by itself: the flight finished at its end, the balloon gone, no loop after', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    const { plan, anim } = b.flights()[0]!;
    advance(flightTotal(plan) * 1000 - 200);
    expect(b.list()).toHaveLength(1);
    advance(400);
    expect(b.list()).toHaveLength(0);
    expect(anim!.playState).toBe('idle');
    expect(timers.filter((x) => x.at - now <= STEP_MS + 1)).toHaveLength(0);
    b.destroy();
  });

  it('a resting balloon: its parts stay where the rest paused them, the flight goes on', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    const { plan, anim } = b.flights()[0]!;
    const p = parts.at(-1)!;
    // into the leave, past REST_AFTER.max
    advance((plan.ta + plan.read + 21) * 1000);
    expect(b.list()[0]!.rest).toBe(true);
    const l0 = time(p.loop), a0 = time(anim!);
    advance(500);
    expect(time(p.loop)).toBe(l0);
    expect(time(anim!) - a0).toBeGreaterThan(450);
    b.destroy();
  });

  it('a joined kill keeps the clock; the steps go on from it', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    advance(2000);
    const { anim } = b.flights()[0]!;
    const t0 = time(anim!);
    b.show(SAMPLE_KILLS.superb[0]!);
    expect(b.list()[0]!.count).toBe(2);
    expect(time(anim!)).toBe(t0);
    advance(500);
    expect(time(anim!) - t0).toBeGreaterThan(450);
    b.destroy();
  });

  it('a hidden page: no timer, nothing stepped; shown again it goes on without a jump', () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    advance(1000);
    const { anim } = b.flights()[0]!;
    const p = parts.at(-1)!;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(timers.filter((x) => x.at - now <= STEP_MS + 1)).toHaveLength(0);
    const a0 = time(anim!), l0 = time(p.loop);
    advance(60_000);
    expect(time(anim!)).toBe(a0);
    expect(time(p.loop)).toBe(l0);
    // a balloon launched while hidden waits at its start
    b.show(SAMPLE_MOMENTS.levelup);
    expect(time(b.flights()[1]!.anim!)).toBe(0);
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    // not played: the steps move it
    expect(anim!.playState).toBe('paused');
    advance(1000);
    expect(time(anim!) - a0).toBeGreaterThan(980);
    expect(time(anim!) - a0).toBeLessThan(1000 + STEP_MS);
    expect(time(b.flights()[1]!.anim!)).toBeGreaterThan(980);
    b.destroy();
  });

  it('reduced motion: the same steps move its one transform and fade', () => {
    const b = start({ frameRate: 'asap', reducedMotion: () => true });
    b.show(SAMPLE_KILLS.good[0]!);
    advance(1000);
    const f = b.flights()[0]!;
    expect(f.plan.reduced).toBe(true);
    expect(f.anim!.playState).toBe('paused');
    expect(time(f.anim!)).toBeGreaterThan(980);
    b.destroy();
  });

  it('destroy clears the timer and cancels a test still running', async () => {
    const b = start({ frameRate: 'asap' });
    b.show(SAMPLE_KILLS.good[0]!);
    advance(200);
    b.destroy();
    expect(timers).toHaveLength(0);
    const b2 = start();
    b2.show(SAMPLE_KILLS.good[0]!);
    expect(frames.length).toBeGreaterThan(0);
    b2.destroy();
    expect(frames).toHaveLength(0);
    expect(timers).toHaveLength(0);
    await settle();
    expect(b2.frameRate()).toBeNull();
  });
});
