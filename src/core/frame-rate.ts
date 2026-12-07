// The page's animation frames: on the screen's refresh ('vsync') or as soon
// as the last one is painted ('asap': Firefox's `layout.frame_rate` 0).
//
// ADR 0196 (stage 96) made the test for the balloons; ADR 0197 (stage 98)
// moved it here so that the whole page shares one answer: the balloons'
// clocks and the quiet page's steps (src/core/quiet-page.ts) both need it,
// and whichever asks first tests for both.
//
// - `detectAsap` is the test itself (a few animation frames' spacing). It
//   says how it decided (`verdict`): 'asap'; 'steady' (six intervals of a
//   screen's refresh); 'wait' (nothing decided within 500 ms: a janky page);
//   'hidden' (the page was hidden at some point: no animation frames, so
//   nothing to read); 'cancel'.
// - `testFrameRate` runs it for the page, or answers at once from what is
//   known: 'asap' is kept for the page's life (no screen's refresh gives
//   frames under 3.5 ms apart); 'vsync' only for as long as the caller
//   says (`fresh`), since a test spoilt by something else painting (the
//   page loading) answers 'vsync' too. One test runs at a time; every
//   caller waiting then gets its answer, and a caller that gives up
//   (`cancel`) stops it only when it was the last one waiting. A cancelled
//   test, or one during which the page was hidden, records no answer (its
//   waiters get null).
// - A 'vsync' is **sure** (`frameRateSure`) when it came from steady frames
//   of a test that a caller started on a still page (`still`: nothing
//   animating); any other 'vsync' (the wait, or something moving) is not.
// - `onFrameRate` tells of each new answer (the balloons switch to their
//   timer when the quiet page's test said 'asap', and the other way round).
//
// No animation frames are asked for unless a test runs.

/**
 * The page's animation frames (ADR 0196): 'vsync', one a screen refresh;
 * 'asap', as soon as the last one is painted (Firefox's
 * `layout.frame_rate` 0), where the balloons' clocks and the quiet page's
 * animations are stepped by a timer.
 */
export type FrameRate = 'vsync' | 'asap';
/** How a test decided (`detectAsap`). */
export type Verdict = 'asap' | 'steady' | 'wait' | 'hidden' | 'cancel';
/**
 * The test for 'asap' (ADR 0196), from the spacing of the page's animation
 * frames (an idle page: 0–0.4 ms apart with `frame_rate` 0, 16–17
 * otherwise, 8.3 at 120 Hz, 4.2 at 240; a page busy loading with
 * `frame_rate` 0 in a real Firefox window: 2–3.6 ms between long ones,
 * stage 96 M37g):
 * - 'asap' once `fast` intervals under `under` ms have come (with frames on
 *   the screen's refresh none ever does);
 * - 'vsync' once the last `steady` intervals are all `refresh` ms or more
 *   and within `spread` of each other (a screen's refresh: a page busy
 *   loading in `frame_rate` 0 gives long intervals too, but uneven ones);
 * - 'vsync' after `wait` ms otherwise (a janky page decides here).
 * A page hidden at the start or during the test ends it ('hidden', false).
 */
export const ASAP_TEST = { fast: 4, under: 3.5, steady: 6, refresh: 3.5, spread: 1.5, wait: 500 } as const;

/**
 * Tells whether the page's animation frames come as soon as the last is
 * painted (true) or on the screen's refresh (false), from their spacing
 * (`ASAP_TEST`), and how it decided (`verdict`). `cancel` stops it (false).
 */
export function detectAsap(win: Window, o: typeof ASAP_TEST = ASAP_TEST): { result: Promise<boolean>; verdict: Promise<Verdict>; gaps: number[]; cancel(): void } {
  const doc = win.document;
  let done = false, id = 0, timer = 0;
  let resolve!: (v: Verdict) => void;
  const verdict = new Promise<Verdict>((r) => (resolve = r));
  const finish = (v: Verdict): void => {
    if (done) return;
    done = true;
    win.cancelAnimationFrame(id);
    win.clearTimeout(timer);
    doc?.removeEventListener('visibilitychange', onVis);
    resolve(v);
  };
  const onVis = (): void => {
    if (doc.hidden) finish('hidden');
  };
  let last = NaN, fast = 0;
  const recent: number[] = [];
  /** The intervals read (the first 40), for the bench's verify line. */
  const gaps: number[] = [];
  const frame = (t: number): void => {
    if (done) return;
    if (last === last) {
      const gap = t - last;
      if (gap < o.under) fast++;
      if (gaps.length < 40) gaps.push(gap);
      recent.push(gap);
      if (recent.length > o.steady) recent.shift();
    }
    last = t;
    const lo = Math.min(...recent), hi = Math.max(...recent);
    if (fast >= o.fast) finish('asap');
    else if (recent.length === o.steady && lo >= o.refresh && hi <= lo * o.spread) finish('steady');
    else id = win.requestAnimationFrame(frame);
  };
  if (doc?.hidden) finish('hidden');
  else {
    doc?.addEventListener('visibilitychange', onVis);
    timer = win.setTimeout(() => finish('wait'), o.wait);
    id = win.requestAnimationFrame(frame);
  }
  return { result: verdict.then((v) => v === 'asap'), verdict, gaps, cancel: () => finish('cancel') };
}

/** A caller's wait for the page's answer: null when it gave up (`cancel`), or the test could not read the page (hidden). */
export interface FrameRateWait {
  result: Promise<FrameRate | null>;
  cancel(): void;
}

// ---- the page's answer (one per page: a module-level state)
let known: FrameRate | null = null;
/** When the last answer came (performance.now, ms). */
let knownAt = -Infinity;
let sure = false;
let lastTest: { verdict: Verdict; at: number; gaps: number[] } | null = null;
let running: { test: ReturnType<typeof detectAsap>; waiting: Set<(r: FrameRate | null) => void>; still: boolean } | null = null;
const subs = new Set<(r: FrameRate) => void>();

/** The page's last answer, or null before any test. */
export function frameRate(): FrameRate | null {
  return known;
}

/** When the last answer came (performance.now, ms; -Infinity before any). */
export function frameRateAt(): number {
  return knownAt;
}

/** The answer is sure: 'asap', or a 'vsync' from steady frames of a test on a still page. */
export function frameRateSure(): boolean {
  return known === 'asap' || (known === 'vsync' && sure);
}

/** The last test's verdict, when it ended (performance.now) and its intervals (ms). */
export function frameRateLastTest(): { verdict: Verdict; at: number; gaps: number[] } | null {
  return lastTest;
}

/** True while a test runs. */
export function frameRateTesting(): boolean {
  return running !== null;
}

/**
 * Records an answer (a test's, or a caller's own). 'asap' is kept: a later
 * 'vsync' does not replace it. Each new answer is told to `onFrameRate`.
 */
export function noteFrameRate(r: FrameRate, now: number, isSure = r === 'asap'): void {
  if (known === 'asap') return;
  known = r;
  knownAt = now;
  sure = isSure;
  for (const f of [...subs]) f(r);
}

/** Calls `f` with each new answer from now on; returns the unsubscribe. */
export function onFrameRate(f: (r: FrameRate) => void): () => void {
  subs.add(f);
  return () => void subs.delete(f);
}

/**
 * The page's answer: at once when 'asap' is known, or 'vsync' came less
 * than `fresh` ms ago (0: always test 'vsync' again); else the test that
 * runs, or a new one, whose answer is recorded (`noteFrameRate`). `still`:
 * the caller saw nothing animating when it asked (a steady 'vsync' is then
 * sure).
 */
export function testFrameRate(win: Window, fresh = 0, still = false): FrameRateWait {
  const now = win.performance.now();
  if (known === 'asap' || (known === 'vsync' && now - knownAt < fresh && !running)) {
    const r = known;
    return { result: Promise.resolve(r), cancel() {} };
  }
  if (!running) {
    const test = detectAsap(win);
    const run = (running = { test, waiting: new Set<(r: FrameRate | null) => void>(), still });
    void test.verdict.then((v) => {
      if (running === run) running = null;
      lastTest = { verdict: v, at: win.performance.now(), gaps: test.gaps };
      // given up by every caller: no answer (a cancelled test says false, which is not 'vsync')
      if (run.waiting.size === 0) return;
      // a hidden page has no frames to read: no answer either
      if (v !== 'hidden' && v !== 'cancel') noteFrameRate(v === 'asap' ? 'asap' : 'vsync', win.performance.now(), v === 'asap' || (v === 'steady' && run.still));
      const r = v === 'hidden' || v === 'cancel' ? null : known;
      for (const w of [...run.waiting]) w(r);
    });
  }
  // (joining a test started by another caller: its start decides whether the page was still)
  const run = running;
  let resolve!: (r: FrameRate | null) => void;
  const result = new Promise<FrameRate | null>((r) => (resolve = r));
  run.waiting.add(resolve);
  return {
    result,
    cancel() {
      if (!run.waiting.delete(resolve)) return;
      resolve(null);
      if (run.waiting.size === 0) {
        if (running === run) running = null;
        run.test.cancel();
      }
    },
  };
}

/** Tests only: forgets the page's answer, a test running and the listeners. */
export function resetFrameRate(): void {
  running?.waiting.clear();
  running?.test.cancel();
  running = null;
  known = null;
  knownAt = -Infinity;
  sure = false;
  lastTest = null;
  subs.clear();
}
