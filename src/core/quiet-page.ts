// The quiet page: the timers' pulse and the group fills stepped at 20 Hz
// (ADR 0197, stage 98; in every browser since ADR 0198, stage 99), and in
// Blink the Statistics pane's two slide-ins (ADR 0200, stage 100); the
// start page's wordmark sheen and the weather demo caption's progress bar
// in every browser (ADR 0204, 0205, stage 101).
//
// While anything on the page animates, the browser paints for it: under
// Firefox's `layout.frame_rate` 0 as fast as it can (a pulsing spell timer
// or a group-mate's bar sliding in a fight burns about 45 W, stage 97 M40,
// where the still page draws 2–3 W), and on the screen's refresh elsewhere,
// where the text waits for those frames (stage 99 M51, ADR 0198: Chromium
// showed the text 44.4–53.1 ms after it came while a pulse ran or a bar slid,
// 19.5–21.3 ms stepped; default Firefox under a pulse 29.9, 24.7 stepped
// (all run means);
// stage 100 M55, ADR 0200: Chromium during the Statistics slide-ins 28.3,
// 14.4 stepped). So those animations are paused and stepped
// from one drift-corrected timer, 20 times a second, as ADR 0196 steps the
// balloons' clocks, whatever the page's frames: the quiet page runs no test
// of them (the balloons still test, src/core/frame-rate.ts, ADR 0196).
//
// - Which animations: `STEPPED` (the timers' pulse, timers.css
//   `wc-tm-pulse*`; the group pane's fills, group.css `.wc-gp-fill`'s
//   transform transition; since ADR 0203, stage 101, the endless loops
//   outside play, `ENDLESS`: the import bar and the key-capture dot; the
//   account "working" mark was one until it became a still dot, ADR
//   0203's addendum). New ones are seen by their `animationstart` /
//   `transitionrun` events on the document (those panes know nothing of
//   this module); an element's `::before` / `::after` animations are taken
//   with its own (`animsOf`). The replay poster's ring is stepped by a
//   quiet page of the poster's own (`global: false`: the HTML replay and
//   the watch frame start no page-wide one).
//   The module starts before the panes (main.ts, before the Shell), so
//   there is nothing to scan for at the start (review r13 F3: no style
//   flush on the boot path).
// - A step (one timer for all of them, on a 50 ms grid): all are read
//   first, then written (ADR 0196 point 3). One still running (new since
//   the last step) is paused where the browser's clock has it; one paused
//   by the steps is moved on by the step's elapsed time (capped at
//   `QUIET_STEP_MAX_MS`) × `playbackRate`, so each keeps its own phase; one
//   that reaches its end is finished (`finish()`: its end event and its
//   last value). A cancelled one (the class gone, a new value replacing a
//   transition) is dropped. (Anything else that plays a stepped animation
//   again finds it paused at the next step, where it stands. One cancelled
//   and played again on the same object, as Playwright's screenshots with
//   `animations: 'disabled'` do, sends no start event: it runs on the
//   browser's clock until its element starts a new one, r13 F6.)
// - A new one is taken at once by an extra pass of the same timer (the
//   pending step moved up) that only pauses the new ones; the grid and its
//   next step stay as they were (r10 F4). `steps()` counts the grid's
//   steps, `adopts()` the extra passes and the taken Web Animations below
//   (one each; one finished at once on a hidden page is not counted), for
//   the bench (`window.__wcQuiet`).
// - A pane's own Web Animation (`el.animate()`, which sends no start event)
//   is handed over by `quietStep(a)` (or the page's `take(a)`) right after
//   it is made: paused at once in the same task, so it never runs on the
//   browser's clock (no compositor animation), then stepped and finished
//   like the others. Its first step comes on the grid and moves it by the
//   whole step, so it may run up to one step ahead of its own start (a
//   200 ms slide ends 150–200 ms after it began). Without a quiet page
//   (unit tests, the exported HTML replay) it is left as it is. `adopts()` counts it. The
//   callers: the start page's wordmark sheen (one 5 s pass every 25–50 s,
//   src/start/wordmark.tsx), in every browser (ADR 0204, stage 101: on the
//   browser's clock it was a paint spin under `layout.frame_rate` 0 on the
//   still start page; no game text is shown there); and the Statistics
//   pane's slide-ins (the card's and the row's, 200 ms: 4–5 pictures),
//   and only in Blink (src/chrome/stats-pane.ts
//   `slide`, src/core/engine.ts `isBlink`). Gecko keeps them on its own
//   clock (stage 100 M55, r20 F4–F5): in default Firefox the gain is
//   undetermined; under `layout.frame_rate` 0 the unstepped slides are a
//   200 ms paint spin that carries the text out about 2.5 ms sooner (at
//   about +4.6 W); stepped, the text is back on the still page's floor
//   (11.9 against 11.8). A change that mainly saves watts must not cost
//   the text anything measurable, so the rules forbid it there. WebKit was
//   never measured. This is the one exception to ADR 0198's "every
//   browser" (ADR 0200). And the weather demo caption's progress bar, one
//   run a step for the demo's whole length (src/weather/demo.ts
//   `Caption.runBar`), in every browser (ADR 0205, stage 101): it runs as
//   long as the demo, so it is stepped as the endless loops are.
// - The timer runs only while something is stepped. A hidden page: the
//   timer is cleared, the finite ones finished (a bar lands where it was
//   going), the infinite ones left paused; shown again the steps go on from
//   the next one (no jump).
// - Reduced motion: the pulse and the fills do not change with it (their
//   CSS has no reduced-motion rule), so neither do the steps; the
//   key-capture dot and the poster's ring stop under it (no
//   animation, nothing taken); the import bar becomes a slow pulse
//   (`wc-imp-pulse`, stepped too); the
//   Statistics slide-ins do not run under it, so nothing is handed over.
// - The page says nothing in the DOM: the steps are the clock of these
//   animations in every mode. (Up to stage 101 it wrote the constant
//   `<html data-wc-quiet-clock="timer">`, and `window.__wcQuiet` had
//   `tests()` (always 0) and `mode()` for old verify lines; dropped, r22 F13, r28 F2.)

/** The steps' period, ms: 20 Hz (stage 97 M40; r8 F5: the pulse's opacity steps up to 0.086). */
export const QUIET_STEP_MS = 50;
/** The longest step an animation is moved by, ms (a stall does not make a bar jump). */
export const QUIET_STEP_MAX_MS = 100;

/** What an animation is: a CSS animation (its name) or a CSS transition (its property), and on which element. */
export type StepPick = (target: Element, kind: 'animation' | 'transition', name: string) => boolean;

/**
 * The endless CSS loops stepped since ADR 0203 (stage 101): the import bar's run (and its reduced-motion pulse),
 * import.css; the key-capture dot, editor/profile.css. (The replay poster's ring is stepped by the poster's own quiet
 * page, src/replay/poster.ts, `POSTER_PICK`. The account "working" mark's `wc-so-breathe` was here until it became a
 * still dot, the owner's word of 2026-12-09, ADR 0203's addendum.)
 */
export const ENDLESS = new Set(['wc-imp-run', 'wc-imp-pulse', 'wc-pe-pulse']);

/** The animations stepped: the timers' pulse, the group pane's fills, and the endless loops (`ENDLESS`). */
export const STEPPED: StepPick = (target, kind, name) =>
  kind === 'animation'
    ? name.startsWith('wc-tm-pulse') || ENDLESS.has(name)
    : name === 'transform' && target.classList.contains('wc-gp-fill');

export interface QuietPage {
  /** The animations stepped now. */
  stepped(): number;
  /** Steps on the grid since the start. */
  steps(): number;
  /** Extra passes that took new animations. */
  adopts(): number;
  /**
   * Takes one of the page's own Web Animations under the steps at once (paused in this task, moved on by the next
   * step, finished at its end). One already taken, cancelled or finished is left alone.
   */
  take(a: Animation): void;
  /** Stops: listeners off, the timer cleared, every stepped animation back on the browser's clock. */
  destroy(): void;
}

interface Opts {
  pick?: StepPick;
  stepMs?: number;
  /**
   * False: a quiet page of its own (the replay poster's, ADR 0203) that `quietStep` never reaches: the page's own
   * quiet page, if there is one, stays the one it reaches. Default true.
   */
  global?: boolean;
}

/**
 * An element's own animations, its `::before` / `::after` ones included (ADR 0203: `getAnimations()` alone leaves a
 * pseudo-element's out; its start event names the element; the account mark's pulse was one until stage 101).
 */
function animsOf(el: Element): Animation[] {
  return el.getAnimations({ subtree: true }).filter((a) => (a.effect as KeyframeEffect | null)?.target === el);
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

/** The page's quiet page (the last one started, until it is destroyed: no fallback to an older one), for `quietStep`. */
let current: QuietPage | null = null;

/**
 * Hands a pane's own Web Animation to the page's 20 Hz steps (`QuietPage.take`) and returns it; without a quiet page
 * it is left on the browser's clock. Call it right after `animate()`, in the same task.
 */
export function quietStep<A extends Animation>(a: A): A {
  current?.take(a);
  return a;
}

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
    for (const el of fresh) for (const a of animsOf(el)) if (picked(a)) cand.push(a);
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
    for (const el of fresh) for (const a of animsOf(el)) if (picked(a)) tracked.add(a);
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
    if (tracked.size > 0 || fresh.size > 0) {
      last = now();
      next = NaN;
      soon();
    }
  };
  doc.addEventListener('visibilitychange', onVis);

  /** One of the page's own: paused where it stands (in the caller's task), then on the grid like the rest. */
  const take = (a: Animation): void => {
    if (destroyed || tracked.has(a) || !live(a)) return;
    const end = Number(a.effect?.getComputedTiming().endTime);
    // hidden: a finite one lands at once (as the hide does with the stepped ones); an infinite one waits, paused
    if (doc.hidden && a.playbackRate > 0 && Number.isFinite(end)) {
      a.finish();
      return;
    }
    adoptCount++;
    const t = Number(a.currentTime);
    if (tracked.size === 0 && !timer) {
      // from rest: the clock and the grid start here
      last = now();
      next = NaN;
    }
    tracked.add(a);
    a.pause();
    a.currentTime = t;
    plan();
  };

  const page: QuietPage = {
    stepped: () => tracked.size,
    steps: () => stepCount,
    adopts: () => adoptCount,
    take,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (current === page) current = null;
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
  if (o.global !== false) current = page;
  return page;
}
