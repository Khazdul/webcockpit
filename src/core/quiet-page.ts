// The quiet page under Firefox's `layout.frame_rate` 0 (ADR 0197, stage 98).
//
// Where the page's animation frames come as soon as the last is painted
// ('asap', src/core/frame-rate.ts), Firefox paints as fast as it can while
// anything on the page animates: a pulsing spell timer or a group-mate's
// bar sliding in a fight burns about 45 W (stage 97 M40) where the still
// page draws 2–3 W. There, and only there, those animations are paused and
// stepped from one drift-corrected timer, 20 times a second, as ADR 0196
// steps the balloons' clocks (stepped: 4–6 W in M40). Elsewhere ('vsync':
// default Firefox, Chromium) nothing is stepped.
//
// - Which animations: `STEPPED` (the timers' pulse, timers.css
//   `wc-tm-pulse*`; the group pane's fills, group.css `.wc-gp-fill`'s
//   transform transition). New ones are seen by their `animationstart` /
//   `transitionrun` events on the document (no pane knows of this module).
// - **The test, on a still page** (review r10): `IDLE_TEST_MS` after the
//   start, and again when a 'vsync' answer is due for another look, the
//   page's test runs only while nothing on the page animates (a running
//   animation's paint can make the frames come steadily: headless
//   Firefox's software renderer, 9–12 ms, reads as a screen's refresh).
//   A steady 'vsync' from such a test is sure and trusted for
//   `VSYNC_SURE_MS` (about once a session); any other 'vsync' (the 500 ms
//   wait, a test with something moving, the balloons') for
//   `VSYNC_FRESH_MS`, longer after each one in a row. 'asap' is kept.
// - **When the page does not go still** (a fight: Group.Update 3/s from the
//   connect; stage 98 M43 m43-f-r1 read 'vsync' at the load and burned
//   48.8 W the whole run): with no answer yet, or an unsure 'vsync', the
//   test runs anyway at the next look (`STILL_LOOKS`), nothing held. In a
//   real window under `frame_rate` 0 the frames then come back to back (M43:
//   2300 pictures a second); a machine that paints slowly reads 'vsync',
//   the safe side, unsure, and is looked at again. Only a sure 'vsync' waits
//   for a still page (`IDLE_RETRY_MS`, longer each time), so a page on the
//   screen's refresh stays cheap in a fight.
// - **The fallback:** a stepped animation that starts before any answer
//   after the first `SETTLE_MS` (before then the still-page look is only
//   moved up: a page loading reads badly) runs the test at once, with the
//   stepped animations that have
//   only just started (`HOLD_MAX_MS`) held still, for at most `HOLD_CAP_MS`
//   (the test goes on by itself; an 'asap' answer later takes them anyway).
//   A known 'vsync' never holds anything, and an event then costs one
//   comparison: no scan of the page.
// - A test during which the page was hidden records no answer (frame-rate.ts);
//   shown again, the page is looked at again.
// - A step (one timer for all of them, on a 50 ms grid): all are read
//   first, then written (ADR 0196 point 3). One still running (new since
//   the last step) is paused where the browser's clock has it; one paused
//   by the steps is moved on by the step's elapsed time (capped at
//   `QUIET_STEP_MAX_MS`) × `playbackRate`, so each keeps its own phase; one
//   that reaches its end is finished (`finish()`: its end event and its
//   last value). A cancelled one (the class gone, a new value replacing a
//   transition) is dropped. (Anything else that plays a stepped animation
//   again finds it paused at the next step, where it stands.)
// - A new one is taken at once by an extra pass of the same timer (the
//   pending step moved up) that only pauses the new ones; the grid and its
//   next step stay as they were (r10 F4). `steps()` and `adopts()` count
//   both, for the bench (`window.__wcQuiet`).
// - The timer runs only while something is stepped. A hidden page: the
//   timer is cleared, the finite ones finished (a bar lands where it was
//   going), the infinite ones left paused; shown again the steps go on from
//   the next one (no jump).
// - Reduced motion: these animations do not change with it (their CSS has
//   no reduced-motion rule), so neither do the steps.
// - The mode decided is said on the page for the bench's verify line:
//   `<html data-wc-quiet-clock="timer|frames">`.

import { type FrameRate, type FrameRateWait, frameRate, frameRateAt, frameRateLastTest, frameRateSure, frameRateTesting, onFrameRate, testFrameRate } from './frame-rate';

/** The steps' period, ms: 20 Hz (stage 97 M40; r8 F5: the pulse's opacity steps up to 0.086). */
export const QUIET_STEP_MS = 50;
/** The longest step an animation is moved by, ms (a stall does not make a bar jump). */
export const QUIET_STEP_MAX_MS = 100;
/** The first still-page test, ms after the start (the boot settled). */
export const IDLE_TEST_MS = 3000;
/** No fallback test in the first ms after the start (the page loading reads as an uneven 'vsync'): the look moved up instead. */
export const SETTLE_MS = 2000;
/** Looks that find something moving before a test with no answer, or an unsure 'vsync', runs anyway. */
export const STILL_LOOKS = 1;
/** While something animates and a sure 'vsync' is due for another look: look again after these, ms (the last one repeats). */
export const IDLE_RETRY_MS = [1000, 2000, 4000, 8000, 16000, 30_000] as const;
/** A sure 'vsync' (steady frames on a still page) is trusted this long, ms. */
export const VSYNC_SURE_MS = 30 * 60_000;
/** Any other 'vsync' is trusted this long, ms, after the 1st, 2nd, … in a row. */
export const VSYNC_FRESH_MS = [5_000, 30_000, 120_000, 600_000] as const;
/** The fallback holds only stepped animations this new, ms of their own time (a hold never shows mid-pulse). */
export const HOLD_MAX_MS = 100;
/** …and for at most this long, ms. */
export const HOLD_CAP_MS = 50;

/** What an animation is: a CSS animation (its name) or a CSS transition (its property), and on which element. */
export type StepPick = (target: Element, kind: 'animation' | 'transition', name: string) => boolean;

/** The animations stepped in 'asap': the timers' pulse, the group pane's fills. */
export const STEPPED: StepPick = (target, kind, name) =>
  kind === 'animation' ? name.startsWith('wc-tm-pulse') : name === 'transform' && target.classList.contains('wc-gp-fill');

export interface QuietPage {
  /** The page's mode (null: not yet known). */
  mode(): FrameRate | null;
  /** The animations stepped now. */
  stepped(): number;
  /** Steps on the grid since the start. */
  steps(): number;
  /** Extra passes that took new animations. */
  adopts(): number;
  /** Tests this module started. */
  tests(): number;
  /** Stops: listeners off, the timers cleared, every stepped or held animation back on the browser's clock. */
  destroy(): void;
}

interface Opts {
  pick?: StepPick;
  stepMs?: number;
}

/** What an animation is, for `StepPick` (null: a Web Animation of the page's own, never stepped). */
function kindOf(a: Animation): { target: Element; kind: 'animation' | 'transition'; name: string } | null {
  const target = (a.effect as KeyframeEffect | null)?.target;
  if (!target) return null;
  const t = a as Partial<CSSTransition> & Partial<CSSAnimation>;
  if (typeof t.transitionProperty === 'string') return { target, kind: 'transition', name: t.transitionProperty };
  if (typeof t.animationName === 'string') return { target, kind: 'animation', name: t.animationName };
  return null;
}

const live = (a: Animation): boolean => a.playState !== 'idle' && a.playState !== 'finished' && a.currentTime !== null;

export function startQuietPage(win: Window, o: Opts = {}): QuietPage {
  const doc = win.document;
  const pick = o.pick ?? STEPPED;
  const period = o.stepMs ?? QUIET_STEP_MS;
  const picked = (a: Animation): boolean => {
    const k = kindOf(a);
    return !!k && pick(k.target, k.kind, k.name);
  };
  const now = (): number => win.performance.now();

  let destroyed = false;
  /** The animations under the steps. */
  const tracked = new Set<Animation>();
  /** Elements whose new animations are to be taken at the next pass. */
  const fresh = new Set<Element>();
  /** Take every picked animation on the page at the next pass (the switch to 'asap'). */
  let scanAll = false;
  /** The one stepping timer: a grid step, or an extra pass that takes new animations. */
  let timer = 0;
  /** The pending step's grid time (NaN: the grid starts again at the next step). */
  let next = NaN;
  let last = 0;
  let stepCount = 0, adoptCount = 0, testCount = 0;
  let wait: FrameRateWait | null = null;
  /** The animations held still while the fallback test runs, and the cap's timer. */
  const held = new Set<Animation>();
  let holdTimer = 0;
  /** The still-page test's timer, and how many looks found something moving. */
  let idleTimer = 0;
  let retries = 0;
  /** Unsure 'vsync' answers of this module's tests in a row. */
  let unsure = 0;
  const started = now();
  /** When the still-page look is due (performance.now; Infinity: none armed). */
  let idleAt = Infinity;

  const say = (r: FrameRate): void => {
    doc.documentElement.dataset.wcQuietClock = r === 'asap' ? 'timer' : 'frames';
  };

  // ---------------------------------------------------------------- the steps ('asap')

  /** The extra pass: the new animations taken, paused where they are; nothing else written. */
  const adopt = (): void => {
    timer = 0;
    if (destroyed || doc.hidden) return;
    adoptCount++;
    const cand: Animation[] = [];
    if (scanAll) {
      scanAll = false;
      for (const a of doc.getAnimations()) if (picked(a)) cand.push(a);
    }
    for (const el of fresh) for (const a of el.getAnimations()) if (picked(a)) cand.push(a);
    fresh.clear();
    // reads (the cancelled ones dropped too: a read, nothing written), then writes
    for (const a of tracked) if (!live(a)) tracked.delete(a);
    const todo: { a: Animation; t: number; run: boolean }[] = [];
    for (const a of cand) if (!tracked.has(a) && live(a)) todo.push({ a, t: Number(a.currentTime), run: a.playState === 'running' });
    for (const { a, t, run } of todo) {
      tracked.add(a);
      if (run) {
        a.pause();
        a.currentTime = t;
      }
    }
    plan();
  };

  const step = (): void => {
    timer = 0;
    if (destroyed || doc.hidden) return;
    stepCount++;
    const t0 = now();
    const ms = Math.min(QUIET_STEP_MAX_MS, Math.max(0, t0 - last));
    last = t0;
    // reads: any new ones (normally taken by `adopt` already), then every one's state
    for (const el of fresh) for (const a of el.getAnimations()) if (picked(a)) tracked.add(a);
    fresh.clear();
    const todo: { a: Animation; to: number; own: boolean; end: boolean }[] = [];
    for (const a of tracked) {
      if (!live(a)) {
        tracked.delete(a);
        continue;
      }
      const t = Number(a.currentTime), own = a.playState === 'running', r = a.playbackRate;
      const to = own ? t : t + ms * r;
      const endTime = Number(a.effect?.getComputedTiming().endTime);
      todo.push({ a, to, own, end: r > 0 && Number.isFinite(endTime) && to >= endTime });
    }
    // writes
    for (const { a, to, own, end } of todo) {
      if (own) a.pause();
      if (end) {
        a.finish();
        tracked.delete(a);
      } else a.currentTime = to;
    }
    plan();
  };

  /** The next step on the grid (k × period from its origin; a grid far behind starts again from now). */
  const plan = (): void => {
    if (timer || destroyed || doc.hidden || tracked.size === 0) return;
    const t = now();
    if (!(next > t - 4 * period)) next = t;
    while (next <= t + 1) next += period;
    timer = win.setTimeout(step, next - t);
  };

  /** New animations to take: the pending step moved up to an extra pass now; the grid kept. */
  const soon = (): void => {
    if (destroyed || doc.hidden) return;
    if (timer) win.clearTimeout(timer);
    else if (tracked.size === 0) {
      // from rest: the clock and the grid start here
      last = now();
      next = NaN;
    }
    timer = win.setTimeout(adopt, 0);
  };

  const toAsap = (): void => {
    scanAll = true;
    if (idleTimer) win.clearTimeout(idleTimer);
    idleTimer = 0;
    soon();
  };

  // ---------------------------------------------------------------- the test

  /** The held ones back on the browser's clock, from where they stood. */
  const release = (): void => {
    if (holdTimer) win.clearTimeout(holdTimer);
    holdTimer = 0;
    for (const a of held) if (a.playState === 'paused') a.play();
    held.clear();
  };
  /** Holds the stepped animations of `from` that run and have only just started (reads, then writes). */
  const hold = (from: Iterable<Animation>): void => {
    const run: Animation[] = [];
    for (const a of from) if (picked(a) && a.playState === 'running' && Number(a.currentTime) <= HOLD_MAX_MS && !held.has(a)) run.push(a);
    for (const a of run) {
      a.pause();
      held.add(a);
    }
  };

  /** When the next still-page test is due, ms from now (Infinity: none: 'asap'). */
  const due = (): number => {
    const r = frameRate();
    if (destroyed || r === 'asap') return Infinity;
    if (r === null) return 0;
    const trust = frameRateSure() ? VSYNC_SURE_MS : VSYNC_FRESH_MS[Math.max(0, Math.min(unsure - 1, VSYNC_FRESH_MS.length - 1))]!;
    return Math.max(0, frameRateAt() + trust - now());
  };
  const armIdle = (ms: number): void => {
    if (idleTimer) win.clearTimeout(idleTimer);
    idleTimer = destroyed || !Number.isFinite(ms) ? 0 : win.setTimeout(idleLook, ms);
    idleAt = idleTimer ? now() + ms : Infinity;
  };

  /** A test of this module's (still: nothing animated when it started); its answer read. */
  const test = (still: boolean): void => {
    testCount++;
    const w = (wait = testFrameRate(win, 0, still));
    void w.result.then((r) => {
      if (wait === w) wait = null;
      if (destroyed) return;
      // the test's verdict and intervals for the bench's verify line (one attribute write a test, rarely)
      const lt = frameRateLastTest();
      if (lt) doc.documentElement.dataset.wcAsapGaps = `${lt.verdict[0]!.toUpperCase()}${still ? 's' : 'm'}@${Math.round(lt.at)}: ${lt.gaps.map((g) => g.toFixed(2)).join(' ')}`;
      if (r === 'asap') {
        // taken by the steps (the switch, `onFrameRate`), from where they stand
        if (holdTimer) win.clearTimeout(holdTimer);
        holdTimer = 0;
        held.clear();
        unsure = 0;
        return;
      }
      release();
      if (r === 'vsync') unsure = frameRateSure() ? 0 : unsure + 1;
      armIdle(r === null ? IDLE_RETRY_MS[0] : due());
    });
  };

  /** The test when one is due: on a still page; or, with no answer or an unsure one, anyway after `STILL_LOOKS`. */
  const idleLook = (): void => {
    idleTimer = 0;
    idleAt = Infinity;
    if (destroyed || doc.hidden) return; // shown again: `onVis` looks again
    const d = due();
    if (d > 0) return armIdle(d);
    if (wait || frameRateTesting()) return armIdle(IDLE_RETRY_MS[0]);
    if (!doc.getAnimations().some((a) => a.playState === 'running')) {
      retries = 0;
      return test(true);
    }
    // something moves: a sure 'vsync' waits for a still page; no answer or an unsure one is tested anyway, nothing held
    if (frameRate() === 'vsync' && frameRateSure()) return armIdle(IDLE_RETRY_MS[Math.min(retries++, IDLE_RETRY_MS.length - 1)]!);
    if (retries++ < STILL_LOOKS) return armIdle(IDLE_RETRY_MS[0]);
    retries = 0;
    test(false);
  };

  /** The fallback: a stepped animation runs and no answer is known yet: the test now, the new ones held (capped). */
  const ask = (target: Element | null): void => {
    if (wait) {
      if (holdTimer && target) hold(target.getAnimations());
      return;
    }
    if (doc.hidden || frameRate() !== null) return;
    // the page still loading: the look moved up to the end of the settling instead
    const settle = started + SETTLE_MS - now();
    if (settle > 0) {
      if (idleAt > started + SETTLE_MS) armIdle(settle);
      return;
    }
    hold(doc.getAnimations());
    if (held.size > 0) holdTimer = win.setTimeout(release, HOLD_CAP_MS);
    test(false);
  };

  const unsub = onFrameRate((r) => {
    if (destroyed) return;
    say(r);
    if (r === 'asap') toAsap();
    else if (!wait) armIdle(due());
  });
  const known = frameRate();
  if (known) say(known);
  if (known === 'asap') toAsap();
  else armIdle(Math.max(IDLE_TEST_MS, due()));

  const onStart = (e: Event): void => {
    const target = e.target as Element | null;
    if (destroyed || !target || typeof target.getAnimations !== 'function') return;
    const r = frameRate();
    // a known 'vsync': nothing to do (the still-page test looks again when due)
    if (r === 'vsync' && !wait) return;
    const kind = e.type === 'animationstart' ? 'animation' : 'transition';
    const name = kind === 'animation' ? (e as AnimationEvent).animationName : (e as TransitionEvent).propertyName;
    if (!pick(target, kind, name)) return;
    if (r === 'asap') {
      fresh.add(target);
      soon();
    } else ask(target);
  };
  doc.addEventListener('animationstart', onStart, { capture: true, passive: true });
  doc.addEventListener('transitionrun', onStart, { capture: true, passive: true });

  const onVis = (): void => {
    if (destroyed) return;
    if (doc.hidden) {
      if (timer) win.clearTimeout(timer);
      timer = 0;
      if (idleTimer) win.clearTimeout(idleTimer);
      idleTimer = 0;
      // the finite ones land where they were going (read all, then write); the infinite ones wait, paused
      const done: Animation[] = [];
      for (const a of tracked) {
        const end = Number(a.effect?.getComputedTiming().endTime);
        if (live(a) && a.playbackRate > 0 && Number.isFinite(end)) done.push(a);
      }
      for (const a of done) {
        a.finish();
        tracked.delete(a);
      }
      return;
    }
    if (frameRate() === 'asap') {
      if (tracked.size > 0 || fresh.size > 0 || scanAll) {
        last = now();
        next = NaN;
        soon();
      }
      return;
    }
    // shown again, the mode not known: a pulse that started while hidden is looked at now (held only if new); else the still-page test
    if (frameRate() === null && !wait && doc.getAnimations().some((a) => picked(a) && a.playState === 'running')) ask(null);
    else if (!wait) armIdle(Math.max(due(), frameRate() === null ? IDLE_RETRY_MS[0] : 0));
  };
  doc.addEventListener('visibilitychange', onVis);

  return {
    mode: () => frameRate(),
    stepped: () => tracked.size,
    steps: () => stepCount,
    adopts: () => adoptCount,
    tests: () => testCount,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsub();
      wait?.cancel();
      release();
      if (timer) win.clearTimeout(timer);
      if (idleTimer) win.clearTimeout(idleTimer);
      timer = idleTimer = 0;
      doc.removeEventListener('animationstart', onStart, { capture: true });
      doc.removeEventListener('transitionrun', onStart, { capture: true });
      doc.removeEventListener('visibilitychange', onVis);
      for (const a of tracked) if (a.playState === 'paused') a.play();
      tracked.clear();
      fresh.clear();
    },
  };
}
