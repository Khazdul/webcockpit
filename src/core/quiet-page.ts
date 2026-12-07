// The quiet page: the timers' pulse and the group fills stepped at 20 Hz
// (ADR 0197, stage 98; in every browser since ADR 0198, stage 99).
//
// While anything on the page animates, the browser paints for it: under
// Firefox's `layout.frame_rate` 0 as fast as it can (a pulsing spell timer
// or a group-mate's bar sliding in a fight burns about 45 W, stage 97 M40,
// where the still page draws 2–3 W), and on the screen's refresh elsewhere,
// where the text waits for those frames (stage 98 M46: Chromium showed the
// text 53–75 ms after it came while a pulse ran, 18–21 ms stepped; default
// Firefox 28–30, 24–26 stepped). So those animations are paused and stepped
// from one drift-corrected timer, 20 times a second, as ADR 0196 steps the
// balloons' clocks, whatever the page's frames: the quiet page runs no test
// of them (the balloons still test, src/core/frame-rate.ts, ADR 0196).
//
// - Which animations: `STEPPED` (the timers' pulse, timers.css
//   `wc-tm-pulse*`; the group pane's fills, group.css `.wc-gp-fill`'s
//   transform transition). New ones are seen by their `animationstart` /
//   `transitionrun` events on the document (no pane knows of this module);
//   any that run when the module starts are taken by one scan.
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
// - Said on the page for the bench's verify line:
//   `<html data-wc-quiet-clock="timer">` (the steps are the clock of these
//   animations in every mode; a build before ADR 0198 said 'frames' in
//   'vsync').

import { type FrameRate, frameRate } from './frame-rate';

/** The steps' period, ms: 20 Hz (stage 97 M40; r8 F5: the pulse's opacity steps up to 0.086). */
export const QUIET_STEP_MS = 50;
/** The longest step an animation is moved by, ms (a stall does not make a bar jump). */
export const QUIET_STEP_MAX_MS = 100;

/** What an animation is: a CSS animation (its name) or a CSS transition (its property), and on which element. */
export type StepPick = (target: Element, kind: 'animation' | 'transition', name: string) => boolean;

/** The animations stepped: the timers' pulse, the group pane's fills. */
export const STEPPED: StepPick = (target, kind, name) =>
  kind === 'animation' ? name.startsWith('wc-tm-pulse') : name === 'transform' && target.classList.contains('wc-gp-fill');

export interface QuietPage {
  /** The page's frame-rate answer (the balloons' tests; null: none yet). The steps do not depend on it. */
  mode(): FrameRate | null;
  /** The animations stepped now. */
  stepped(): number;
  /** Steps on the grid since the start. */
  steps(): number;
  /** Extra passes that took new animations. */
  adopts(): number;
  /** Tests of the page's frames this module started: always 0 since ADR 0198 (kept for the bench's verify line). */
  tests(): number;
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
  /** Take every picked animation on the page at the next pass (the start). */
  let scanAll = false;
  /** The one stepping timer: a grid step, or an extra pass that takes new animations. */
  let timer = 0;
  /** The pending step's grid time (NaN: the grid starts again at the next step). */
  let next = NaN;
  let last = 0;
  let stepCount = 0, adoptCount = 0;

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

  doc.documentElement.dataset.wcQuietClock = 'timer';
  // any stepped animation already running at the start (normally none: the module starts before the panes)
  if (typeof doc.getAnimations === 'function' && doc.getAnimations().some(picked)) {
    scanAll = true;
    soon();
  }

  const onStart = (e: Event): void => {
    const target = e.target as Element | null;
    if (destroyed || !target || typeof target.getAnimations !== 'function') return;
    const kind = e.type === 'animationstart' ? 'animation' : 'transition';
    const name = kind === 'animation' ? (e as AnimationEvent).animationName : (e as TransitionEvent).propertyName;
    if (!pick(target, kind, name)) return;
    fresh.add(target);
    soon();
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
        if (live(a) && a.playbackRate > 0 && Number.isFinite(end)) done.push(a);
      }
      for (const a of done) {
        a.finish();
        tracked.delete(a);
      }
      return;
    }
    // shown again: the steps go on from the next one (the grid and the clock from now), new ones taken
    if (tracked.size > 0 || fresh.size > 0 || scanAll) {
      last = now();
      next = NaN;
      soon();
    }
  };
  doc.addEventListener('visibilitychange', onVis);

  return {
    mode: () => frameRate(),
    stepped: () => tracked.size,
    steps: () => stepCount,
    adopts: () => adoptCount,
    tests: () => 0,
    destroy() {
      if (destroyed) return;
      destroyed = true;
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
