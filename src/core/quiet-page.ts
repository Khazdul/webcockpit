// The quiet page under Firefox's `layout.frame_rate` 0 (ADR 0197, stage 98).
//
// Where the page's animation frames come as soon as the last is painted
// ('asap', src/core/frame-rate.ts), Firefox paints as fast as it can while
// anything on the page animates: a pulsing spell timer or a group-mate's
// bar sliding in a fight burns about 45 W (stage 97 M40) where the still
// page draws 2–3 W. There, and only there, those animations are paused and
// stepped from one drift-corrected timer, 20 times a second, as ADR 0196
// steps the balloons' clocks (stepped: 4–6 W in M40). Elsewhere ('vsync':
// default Firefox, Chromium) nothing is touched.
//
// - Which animations: `STEPPED` (the timers' pulse, timers.css
//   `wc-tm-pulse*`; the group pane's fills, group.css `.wc-gp-fill`'s
//   transform transition). New ones are seen by their `animationstart` /
//   `transitionrun` events on the document (no pane knows of this module);
//   the first such event while the page's mode is unknown runs the page's
//   test (`testFrameRate`), so nothing is asked of the page's animation
//   frames while nothing moves. When 'asap' becomes known (here or by the
//   balloons' test), every such animation on the page is taken.
// - The test needs a still page: a pulse already running makes the frames
//   come when its paint is done, steadily, and a slow paint (headless
//   Firefox's software renderer: 9–12 ms) reads as a screen's refresh. So
//   while it runs every such animation is held (paused; it has only just
//   started) and, if the answer is 'vsync', played again from there: a
//   starting pulse or slide begins about 100 ms later at 60 Hz (a few ms in
//   'asap'), as a balloon's launch waits for the balloons' test. 'vsync' is
//   tested again, in case a busy page spoilt the test, only when every such
//   animation is new (`HOLD_MAX_MS`: a hold never shows mid-pulse) and after
//   `VSYNC_FRESH_MS` (longer after each 'vsync' in a row).
// - A step (one timer for all of them): all are read first, then written
//   (ADR 0196 point 3). One still running (new since the last step) is
//   paused where the browser's clock has it; one paused by the steps is
//   moved on by the step's elapsed time (capped at `STEP_MAX_MS`) ×
//   `playbackRate`, so each keeps its own phase; one that reaches its end
//   is finished (`finish()`: its end event and its last value). A
//   cancelled one (the class gone, a new value replacing a transition) is
//   dropped. A new one is taken at once by an extra step from the same
//   timer (its due time moved up), not 50 ms later.
// - The timer runs only while something is stepped; with nothing left it
//   stops. A hidden page: the timer is cleared, the finite ones finished
//   (a bar lands where it was going), the infinite ones left paused; shown
//   again the steps go on from the next one (no jump).
// - Reduced motion: these animations do not change with it (their CSS has
//   no reduced-motion rule), so neither do the steps.
// - The mode decided is said on the page for the bench's verify line:
//   `<html data-wc-quiet-clock="timer|frames">`.

import { type FrameRate, type FrameRateWait, frameRate, frameRateAt, onFrameRate, testFrameRate } from './frame-rate';

/** The steps' period, ms: 20 Hz (stage 97 M40; r8 F5: the pulse's opacity steps up to 0.086). */
export const QUIET_STEP_MS = 50;
/** The longest step an animation is moved by, ms (a stall does not make a bar jump). */
export const QUIET_STEP_MAX_MS = 100;
/** How long a 'vsync' answer is trusted before a new stepped animation tests the page again, ms, after the 1st, 2nd, … in a row. */
export const VSYNC_FRESH_MS = [5_000, 30_000, 120_000, 600_000] as const;
/** A test again (the mode 'vsync') only while every stepped animation is this new, ms (its hold does not show). */
export const HOLD_MAX_MS = 100;

/** What an animation is: a CSS animation (its name) or a CSS transition (its property), and on which element. */
export type StepPick = (target: Element, kind: 'animation' | 'transition', name: string) => boolean;

/** The animations stepped in 'asap': the timers' pulse, the group pane's fills. */
export const STEPPED: StepPick = (target, kind, name) =>
  kind === 'animation' ? name.startsWith('wc-tm-pulse') : name === 'transform' && target.classList.contains('wc-gp-fill');

export interface QuietPage {
  /** The page's mode as this module knows it (null: not yet tested). */
  mode(): FrameRate | null;
  /** The animations stepped now. */
  stepped(): number;
  /** Steps taken since the start. */
  steps(): number;
  /** Stops: listeners off, the timer cleared, every stepped animation back on the browser's clock. */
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

export function startQuietPage(win: Window, o: Opts = {}): QuietPage {
  const doc = win.document;
  const pick = o.pick ?? STEPPED;
  const period = o.stepMs ?? QUIET_STEP_MS;
  const picked = (a: Animation): boolean => {
    const k = kindOf(a);
    return !!k && pick(k.target, k.kind, k.name);
  };

  let destroyed = false;
  /** The animations under the steps. */
  const tracked = new Set<Animation>();
  /** Elements whose new animations are to be taken at the next step. */
  const fresh = new Set<Element>();
  /** Take every picked animation on the page at the next step (the switch to 'asap'). */
  let scanAll = false;
  let timer = 0;
  /** The pending step's grid time (NaN: the grid starts again at the next step). */
  let next = NaN;
  let last = 0;
  let count = 0;
  let wait: FrameRateWait | null = null;
  /** The animations held still while the test runs. */
  const held = new Set<Animation>();
  /** 'vsync' answers of this module's tests in a row. */
  let vsyncRun = 0;

  const say = (r: FrameRate): void => {
    doc.documentElement.dataset.wcQuietClock = r === 'asap' ? 'timer' : 'frames';
  };

  const step = (): void => {
    timer = 0;
    if (destroyed || doc.hidden) return;
    count++;
    const now = win.performance.now();
    const ms = Math.min(QUIET_STEP_MAX_MS, Math.max(0, now - last));
    last = now;
    // reads: the new animations, then every one's state
    if (scanAll) {
      scanAll = false;
      fresh.clear();
      for (const a of doc.getAnimations()) if (picked(a)) tracked.add(a);
    }
    for (const el of fresh) for (const a of el.getAnimations()) if (picked(a)) tracked.add(a);
    fresh.clear();
    const todo: { a: Animation; to: number; own: boolean; end: boolean }[] = [];
    for (const a of tracked) {
      const ps = a.playState;
      if (ps === 'idle' || ps === 'finished' || a.currentTime === null) {
        tracked.delete(a);
        continue;
      }
      const t = Number(a.currentTime), own = ps === 'running', r = a.playbackRate;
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
    const now = win.performance.now();
    if (!(next > now - 4 * period)) next = now;
    while (next <= now + 1) next += period;
    timer = win.setTimeout(step, next - now);
  };

  /** A step now (new animations to take): the pending one moved up; the grid kept. */
  const soon = (): void => {
    if (destroyed || doc.hidden) return;
    if (timer) win.clearTimeout(timer);
    else if (tracked.size === 0) {
      // from rest: the clock and the grid start here
      last = win.performance.now();
      next = NaN;
    }
    timer = win.setTimeout(step, 0);
  };

  const toAsap = (): void => {
    scanAll = true;
    soon();
  };

  /** Holds every stepped animation that runs (of `from`, or of the page): reads, then writes. */
  const hold = (from: Iterable<Animation>): void => {
    const run: Animation[] = [];
    for (const a of from) if (picked(a) && a.playState === 'running' && !held.has(a)) run.push(a);
    for (const a of run) {
      a.pause();
      held.add(a);
    }
  };
  /** The held ones back on the browser's clock, from where they stood ('vsync', or no answer). */
  const release = (): void => {
    for (const a of held) if (a.playState === 'paused') a.play();
    held.clear();
  };

  /** A stepped animation starts and the page is not known to be 'asap': the page's test, when one is due, on a still page. */
  const ask = (target: Element): void => {
    if (wait) {
      hold(target.getAnimations());
      return;
    }
    if (doc.hidden) return;
    const known = frameRate();
    if (known === 'vsync' && win.performance.now() - frameRateAt() < VSYNC_FRESH_MS[Math.max(0, Math.min(vsyncRun - 1, VSYNC_FRESH_MS.length - 1))]!) return;
    const moving = doc.getAnimations().filter((a) => picked(a) && a.playState === 'running');
    // a test again only while nothing of it has run long (a hold would show mid-pulse)
    if (known === 'vsync' && moving.some((a) => Number(a.currentTime) > HOLD_MAX_MS)) return;
    hold(moving);
    const w = (wait = testFrameRate(win, 0));
    void w.result.then((r) => {
      if (wait === w) wait = null;
      if (destroyed) return;
      if (r === 'asap') {
        // taken by the steps (the switch, `onFrameRate`), from where they stand
        vsyncRun = 0;
        held.clear();
        return;
      }
      if (r === 'vsync') vsyncRun++;
      release();
    });
  };

  const unsub = onFrameRate((r) => {
    if (destroyed) return;
    say(r);
    if (r === 'asap') toAsap();
  });
  const known = frameRate();
  if (known) say(known);
  if (known === 'asap') toAsap();

  const onStart = (e: Event): void => {
    const target = e.target as Element | null;
    if (destroyed || !target || typeof target.getAnimations !== 'function') return;
    const kind = e.type === 'animationstart' ? 'animation' : 'transition';
    const name = kind === 'animation' ? (e as AnimationEvent).animationName : (e as TransitionEvent).propertyName;
    if (!pick(target, kind, name)) return;
    if (frameRate() === 'asap') {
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
      // the finite ones land where they were going (read all, then write); the infinite ones wait, paused
      const done: Animation[] = [];
      for (const a of tracked) {
        const end = Number(a.effect?.getComputedTiming().endTime);
        if (a.playState !== 'idle' && a.playState !== 'finished' && a.playbackRate > 0 && Number.isFinite(end)) done.push(a);
      }
      for (const a of done) {
        a.finish();
        tracked.delete(a);
      }
    } else if (tracked.size > 0 || fresh.size > 0 || scanAll) {
      last = win.performance.now();
      next = NaN;
      soon();
    }
  };
  doc.addEventListener('visibilitychange', onVis);

  return {
    mode: () => frameRate(),
    stepped: () => tracked.size,
    steps: () => count,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsub();
      wait?.cancel();
      release();
      if (timer) win.clearTimeout(timer);
      timer = 0;
      doc.removeEventListener('animationstart', onStart, { capture: true });
      doc.removeEventListener('transitionrun', onStart, { capture: true });
      doc.removeEventListener('visibilitychange', onVis);
      for (const a of tracked) if (a.playState === 'paused') a.play();
      tracked.clear();
      fresh.clear();
    },
  };
}
