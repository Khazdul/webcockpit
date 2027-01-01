// @vitest-environment happy-dom
// Stage 101 goal 3 (ADR 0203): the six endless animations outside play
// stepped at 20 Hz in every browser. The four CSS loops (the import bar and
// its reduced-motion pulse, the account "working" mark on a `::before`, the
// key-capture dot, the replay poster's ring) are taken by a quiet page and
// moved on its 50 ms grid; the two page loops (the Spotlights reel, `#perf`)
// ask for at most 20 animation frames a second, at the same tempo. The
// clock, the frames and the timers are the test's own (as quiet-page.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PerfOverlay, SAMPLE_MS } from '../../src/app/perf-overlay';
import { Ring } from '../../src/app/perf-monitor';
import { cappedLoop } from '../../src/core/capped-loop';
import { ENDLESS, QUIET_STEP_MS, STEPPED, type QuietPage, quietStep, startQuietPage } from '../../src/core/quiet-page';
import { POSTER_PICK, mountPoster } from '../../src/replay/poster';

let now = 0;
let frames: { id: number; cb: (t: number) => void }[] = [];
let timers: { id: number; at: number; cb: () => void; every?: number }[] = [];
let ids = 0;

beforeEach(() => {
  now = 1000;
  frames = [];
  timers = [];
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
  vi.spyOn(window, 'setInterval').mockImplementation(((cb: () => void, ms = 0) => {
    timers.push({ id: ++ids, at: now + Number(ms), cb, every: Number(ms) });
    return ids;
  }) as unknown as typeof window.setInterval);
  vi.spyOn(window, 'clearInterval').mockImplementation(((id: number) => {
    timers = timers.filter((t) => t.id !== id);
  }) as unknown as typeof window.clearInterval);
});
let page: QuietPage | null = null;
afterEach(() => {
  page?.destroy();
  page = null;
  vi.restoreAllMocks();
});

/** Runs the timers and a 60 Hz screen's animation frames for `ms`, each at its time. */
function run(ms: number, frameGap = 1000 / 60): void {
  const end = now + ms;
  let nextFrame = Math.ceil(now / frameGap) * frameGap;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    const tAt = t ? t.at : Infinity;
    const fAt = frames.length ? Math.max(nextFrame, now) : Infinity;
    const at = Math.min(tAt, fAt);
    if (at > end) break;
    now = Math.max(now, at);
    if (at === tAt) {
      timers.shift();
      if (t!.every) timers.push({ ...t!, at: t!.at + t!.every });
      t!.cb();
    } else {
      nextFrame = fAt + frameGap;
      for (const f of frames.splice(0)) f.cb(now);
    }
  }
  now = Math.max(now, end);
}

/** A CSS-animation-like infinite loop on `el` (`animationName` set), with its start event. */
function cssLoop(el: Element, name: string, duration: number): Animation {
  const a = el.animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }], { duration, iterations: Infinity });
  Object.defineProperty(a, 'animationName', { value: name });
  a.finished.catch(() => {});
  el.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }), { animationName: name }));
  return a;
}
/** How many times an animation's time moved over `ms`, and by how much in all. */
function watch(a: Animation, ms: number): { moves: number; advanced: number } {
  let moves = 0;
  const t0 = Number(a.currentTime);
  let last = t0;
  const end = now + ms;
  while (now < end) {
    run(5);
    const t = Number(a.currentTime);
    if (t !== last) moves++;
    last = t;
  }
  return { moves, advanced: last - t0 };
}

describe('the CSS loops (quiet page)', () => {
  it('STEPPED names the import bar, its reduced-motion pulse and the key-capture dot', () => {
    const el = document.createElement('i');
    for (const n of ['wc-imp-run', 'wc-imp-pulse', 'wc-pe-pulse']) {
      expect(ENDLESS.has(n)).toBe(true);
      expect(STEPPED(el, 'animation', n)).toBe(true);
    }
    // the account mark is a still dot since 2026-12-09 (ADR 0203's addendum): its old loop is not listed
    expect([...ENDLESS].sort()).toEqual(['wc-imp-pulse', 'wc-imp-run', 'wc-pe-pulse']);
    expect(STEPPED(el, 'animation', 'wc-so-breathe')).toBe(false);
    expect(STEPPED(el, 'animation', 'wc-poster-breathe')).toBe(false);
    expect(STEPPED(el, 'animation', 'wc-look-fade')).toBe(false);
  });

  for (const [what, cls, name, dur] of [
    ['the import bar', 'wc-imp-bar', 'wc-imp-run', 1100],
    ['the import bar under reduced motion', 'wc-imp-bar', 'wc-imp-pulse', 1600],
    ['the key-capture dot', 'wc-pe-keywait', 'wc-pe-pulse', 1400],
  ] as const) {
    it(`${what}: taken, paused, moved 20 times a second by the time that passed`, () => {
      page = startQuietPage(window);
      const box = document.createElement('div');
      box.className = cls;
      const i = document.createElement('i');
      box.append(i);
      document.body.append(box);
      const a = cssLoop(i, name, dur);
      run(1);
      expect(page.stepped()).toBe(1);
      expect(a.playState).toBe('paused');
      const w = watch(a, 1000);
      expect(w.moves).toBeGreaterThanOrEqual(19);
      expect(w.moves).toBeLessThanOrEqual(20);
      expect(w.advanced).toBeGreaterThan(950);
      expect(w.advanced).toBeLessThanOrEqual(1000);
      expect(a.playState).toBe('paused');
    });
  }

  it('a `::before` loop (only `getAnimations({ subtree })` has it; the account mark was one until stage 101) is taken from its element', () => {
    page = startQuietPage(window);
    const mark = document.createElement('span');
    mark.className = 'wc-so-mark is-pulse';
    document.body.append(mark);
    const own = document.createElement('i');
    const a = own.animate([{ opacity: 1 }, { opacity: 0.4 }], { duration: 2400, iterations: Infinity });
    a.finished.catch(() => {});
    Object.defineProperty(a, 'animationName', { value: 'wc-pe-pulse' });
    // the pseudo-element's animation: its effect's target is the mark; the element's own list leaves it out
    (a.effect as KeyframeEffect).target = mark;
    const child = document.createElement('i');
    mark.append(child);
    const other = child.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2400, iterations: Infinity });
    Object.defineProperty(other, 'animationName', { value: 'wc-pe-pulse' });
    other.finished.catch(() => {});
    mark.getAnimations = ((o?: GetAnimationsOptions) => (o?.subtree ? [a, other] : [])) as typeof mark.getAnimations;
    mark.dispatchEvent(Object.assign(new Event('animationstart', { bubbles: true }), { animationName: 'wc-pe-pulse', pseudoElement: '::before' }));
    run(1);
    expect(page.stepped()).toBe(1);
    expect(a.playState).toBe('paused');
    // a descendant's own animation is not the mark's (it has its own start event)
    expect(other.playState).toBe('running');
    expect(watch(a, 1000).moves).toBeGreaterThanOrEqual(19);
  });
});

describe('the replay poster\'s ring (its own quiet page)', () => {
  it('POSTER_PICK is the ring\'s glow alone', () => {
    const el = document.createElement('i');
    expect(POSTER_PICK(el, 'animation', 'wc-poster-breathe')).toBe(true);
    expect(POSTER_PICK(el, 'animation', 'wc-tm-pulse')).toBe(false);
    expect(POSTER_PICK(el, 'transition', 'fill')).toBe(false);
  });

  it('stepped at 20 Hz while up, given back when it goes; the page-wide quiet page untouched', () => {
    page = startQuietPage(window);
    const poster = mountPoster(document, { title: 'A run', character: 'Rasta', startUs: 0, durationMs: 60_000 }, () => {});
    // the poster's quiet page is not the page's: `quietStep` still reaches the page's (below)
    expect(document.documentElement.dataset.wcQuietClock).toBeUndefined();
    const ring = poster.el.querySelector('.wc-poster-ring')!;
    const a = cssLoop(ring, 'wc-poster-breathe', 3600);
    run(1);
    expect(a.playState).toBe('paused');
    // the page-wide one does not pick it
    expect(page.stepped()).toBe(0);
    const w = watch(a, 1000);
    expect(w.moves).toBeGreaterThanOrEqual(19);
    expect(w.moves).toBeLessThanOrEqual(20);
    expect(w.advanced).toBeGreaterThan(950);
    const slide = document.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
    slide.finished.catch(() => {});
    quietStep(slide);
    expect(page.stepped()).toBe(1);
    poster.dispose();
    expect(poster.el.isConnected).toBe(false);
    run(200);
    const t = Number(a.currentTime);
    run(200);
    // no longer stepped: nothing moves it in steps any more
    expect(a.playState).not.toBe('paused');
    expect(Number(a.currentTime)).toBeGreaterThan(t);
  });

  it('without a page-wide quiet page (the HTML replay) the ring is still stepped', () => {
    const poster = mountPoster(document, { title: 'A run', character: 'Rasta', startUs: 0, durationMs: 60_000 }, () => {});
    const a = cssLoop(poster.el.querySelector('.wc-poster-ring')!, 'wc-poster-breathe', 3600);
    run(1);
    expect(a.playState).toBe('paused');
    poster.dispose();
  });
});

describe('the capped loop (the Spotlights reel)', () => {
  it('a loop that always goes on draws at most 20 pictures a second on a 60 Hz screen, each in an animation frame', () => {
    const at: number[] = [];
    const loop = cappedLoop(window, (t) => {
      at.push(t);
      return true;
    });
    loop.kick();
    run(1000);
    expect(at.length).toBeGreaterThanOrEqual(19);
    expect(at.length).toBeLessThanOrEqual(21);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(QUIET_STEP_MS - 17);
    expect(loop.draws()).toBe(at.length);
    loop.stop();
    run(1000);
    expect(loop.draws()).toBe(at.length);
  });

  it('under frame-rate 0 (frames as fast as asked) still 20 a second', () => {
    let n = 0;
    const loop = cappedLoop(window, () => (n++, true));
    loop.kick();
    run(1000, 0.5);
    expect(n).toBeGreaterThanOrEqual(19);
    expect(n).toBeLessThanOrEqual(21);
    loop.stop();
  });

  it('the tempo is the clock\'s: a value read from the time is where it would be, in fewer pictures', () => {
    const t0 = now;
    let shown = 0;
    const loop = cappedLoop(window, () => {
      shown = (now - t0) / 5000; // a 5 s countdown drained by time
      return shown < 1;
    });
    loop.kick();
    run(2500);
    expect(shown).toBeGreaterThan(0.49);
    expect(shown).toBeLessThanOrEqual(0.5);
    run(3000);
    expect(shown).toBeGreaterThanOrEqual(1);
    const n = loop.draws();
    run(1000);
    // stopped by its draw (false): nothing more until a kick
    expect(loop.draws()).toBe(n);
    expect(timers).toHaveLength(0);
    expect(frames).toHaveLength(0);
  });

  it('a kick after a quiet spell (a seek on a paused reel) draws at the next frame, and the grid starts from it', () => {
    const at: number[] = [];
    let go = false;
    const loop = cappedLoop(window, (t) => (at.push(t), go));
    loop.kick();
    run(17);
    expect(at).toHaveLength(1);
    run(500);
    expect(at).toHaveLength(1);
    go = true;
    loop.kick();
    run(17);
    expect(at).toHaveLength(2);
    const k = at.at(-1)!;
    run(60);
    expect(at).toHaveLength(3);
    expect(at.at(-1)! - k).toBeGreaterThanOrEqual(QUIET_STEP_MS);
    loop.stop();
  });

  it('r28 F1: kicked every 10 ms (the engine\'s ticks in a fight) still at most 20 pictures a second', () => {
    const at: number[] = [];
    const loop = cappedLoop(window, (t) => (at.push(t), true));
    const kicks = window.setInterval(() => loop.kick(), 10);
    loop.kick();
    run(1000);
    window.clearInterval(kicks);
    expect(at.length).toBeGreaterThanOrEqual(19);
    expect(at.length).toBeLessThanOrEqual(21);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(QUIET_STEP_MS - 17);
    loop.stop();
  });

  it('r28 F1: a kick right after a picture (a new spotlight while playing) is drawn within one period, not before', () => {
    const at: number[] = [];
    const loop = cappedLoop(window, (t) => (at.push(t), false));
    loop.kick();
    run(17);
    const first = at[0]!;
    run(10);
    loop.kick();
    run(100);
    expect(at).toHaveLength(2);
    expect(at[1]! - first).toBeGreaterThanOrEqual(QUIET_STEP_MS - 1);
    expect(at[1]! - first).toBeLessThanOrEqual(QUIET_STEP_MS + 17);
    loop.stop();
  });
});

describe('#perf (frame pairs sampled at 10 Hz)', () => {
  const box = () => {
    const host = document.createElement('div');
    document.body.append(host);
    const rings = { shown: new Ring(16), keys: new Ring(16) };
    return { host, rings };
  };
  /** Animation frame callbacks over `ms` (the overlay's only rAF use). */
  function countFrames(ms: number, gap?: number): number {
    let n = 0;
    const raf = window.requestAnimationFrame as unknown as { mockImplementation: (f: (cb: (t: number) => void) => number) => void };
    raf.mockImplementation((cb) => {
      frames.push({ id: ++ids, cb: (t) => (n++, cb(t)) });
      return ids;
    });
    run(ms, gap);
    return n;
  }

  it('asks for at most 20 animation frames a second, and still reads a 60 Hz screen\'s rate', () => {
    const { host, rings } = box();
    const o = new PerfOverlay(host, rings, null, null, () => now);
    const n = countFrames(2000);
    expect(n).toBeLessThanOrEqual(2 * (2 * 1000 / SAMPLE_MS) + 2);
    expect(n).toBeGreaterThanOrEqual(36);
    run(250);
    expect(o.el.textContent).toMatch(/^fps 60 {2}worst 1[67] ms/);
    o.dispose();
    const left = countFrames(1000);
    expect(left).toBe(0);
  });

  it('under frame-rate 0 (frames as fast as asked) still 20 a second, the rate read as the browser gives it', () => {
    const { host, rings } = box();
    const o = new PerfOverlay(host, rings, null, null, () => now);
    const n = countFrames(1000, 2);
    expect(n).toBeLessThanOrEqual(22);
    run(250, 2);
    expect(o.el.textContent).toMatch(/^fps 500 /);
    o.dispose();
  });

  it('r28 F7: a long task between the sample\'s timer and its first frame shows as the worst frame', () => {
    const { host, rings } = box();
    const o = new PerfOverlay(host, rings, null, null, () => now);
    run(1000);
    // the next sample's timer (not the 250 ms text interval) fires on time and asks for its first frame
    while (frames.length === 0) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers.shift()!;
      now = Math.max(now, t.at);
      if (t.every) timers.push({ ...t, at: t.at + t.every });
      t.cb();
    }
    // then the main thread is blocked for 300 ms before that frame
    now += 300;
    for (const f of frames.splice(0)) f.cb(now);
    run(300);
    expect(o.el.textContent).toMatch(/worst 3\d\d ms/);
    o.dispose();
  });

  it('a long task between two pairs shows as the worst frame', () => {
    const { host, rings } = box();
    const o = new PerfOverlay(host, rings, null, null, () => now);
    run(1000);
    // the main thread blocked for 300 ms: every timer and frame waits
    now += 300;
    run(300);
    expect(o.el.textContent).toMatch(/worst (2\d\d|3\d\d) ms/);
    o.dispose();
  });
});
