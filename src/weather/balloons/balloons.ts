// Balloon notices, main thread (stage 69, ADR 0159). A lazy chunk of its
// own: the weather controller imports it only while Weather effects and
// Balloons are both on (or `#weather balloon` / the demo asks for one),
// and never in the phone's layout (desktop only, round 2).
//
// Each balloon is a skin's element (skin.ts; since stage 75 the shared rig,
// rig.ts, with the passenger the player's race gives, passenger.ts) moved
// by its flight (flight.ts) in one of two layers in the cockpit, both
// positioned without a z-index, so they paint in tree order among the
// cockpit's other positioned, `z-index: auto` children:
//
// - sky (`.wc-balloons-sky`): right after the weather's back canvas, so it
//   paints under the game text and every pane. Gliding and drifting.
// - over the text (`.wc-balloons-front`): right after the game pane
//   (`.wc-game`), so it paints over the game text but under the input row
//   (it rises from behind the prompt) and under every pane, docked (later
//   siblings) or floating (z-index 10 and up). Arriving and readable.
//   (Round 1 had it at z-index 89, over the panes; the owner wants the
//   balloons behind every pane in every phase.)
//
// A balloon moves from the front layer to the sky once, when its glide
// starts. Cost: one requestAnimationFrame loop while a balloon is up and
// the page is shown; per balloon and frame the skin's own parts. Nothing
// on the text path; no layout read per frame (the flight plans with the
// skin's fixed size and the weather's last measured geometry; the rig
// measures a sign's text once, when it is set).
//
// Stage 79 (ADR 0168): the flight is the compositor's. The whole balloon's
// transform (translate, scale) and opacity are one Web Animation per
// balloon, its keyframes the plan sampled (flight.ts `flightKeys`: the
// next few seconds at a time, `KEYS_AHEAD`), so the browser moves the
// balloon at every vsync whatever the main thread does. The animation's time is the balloon's clock: the frame
// loop reads it for the parts inside (the lean, the swing, the burner, the
// layer change, the rest, the end). A hidden page pauses it. A joined kill
// and a hurried fade change the plan from now on: the same animation gets
// the new keyframes in the same task, its clock untouched, so nothing
// jumps. Without Web Animations (`compositor: false`) the frame loop
// writes the transform and the opacity itself, from the same `flightAt`.
//
// Stage 75: the passengers. Each passenger is a lazy chunk of its own
// (passenger.ts `loadPassenger`); the sign faces load with the balloons
// (fonts.ts). The player's passenger and the faces are fetched when the
// balloons start; a notice whose passenger is not loaded yet waits for it
// (notices keep their order, and a kill that comes meanwhile still joins).
// The burner is the flight's (flight.ts `burnTarget`, followed per balloon
// by `burnStep`). A balloon far into its leave rests (`REST_AFTER`): its
// passenger's life and the rig's parts stop; only the whole still moves.
//
// Stage 96 (ADR 0196): the clocks in the page's hands where the browser
// paints as soon as it can. Firefox with `layout.frame_rate` 0 paints as
// fast as it can while anything animates (a flying balloon: 46–52 W). A
// notice onto an empty sky waits for a few animation frames to tell
// (`detectAsap`: frames under 3.5 ms apart), until one has said so; in that
// mode ('asap') the frame loop runs on a drift-corrected timer of 1000/60
// ms, and at each step every animation in a flying balloon (the flight's
// and its parts', Web Animations and CSS ones alike) is paused and moved
// on by the time the step took. The flight's clock still reads its
// animation's time, so the flight is the same. Elsewhere ('vsync') nothing
// changes.

import './balloons.css';
import { type Notice, isKillNotice, kindOf, signFor } from './feed';
import { BURN_STILL, type FlightPlan, type LaneGeom, burnStep, burnTarget, canJoin, extendRead, flightAt, flightKeys, flightTransform, planFlight } from './flight';
import { addSignFonts, removeSignFonts } from './fonts';
import { type PassengerId, loadPassenger } from './passenger';
import { type Rig, type RigCtx, type SkyMode, createRig } from './rig';
import type { BalloonSkin, SkinFactory } from './skin';

/** Balloons up at once; a new one beyond this fades the oldest out. */
export const MAX_BALLOONS = 5;
/** How long a balloon fades out when too many are up, s (it keeps its pace: no jump in speed). */
export const HURRY_FADE = 1.5;
/**
 * When a leaving balloon rests (skin.ts `rest`): once its leave has run
 * `min` s and it has shrunk to `shrunk` of its readable size, or after
 * `max` s whatever its size. Far and small by then, behind the text.
 */
export const REST_AFTER = { min: 8, shrunk: 0.6, max: 20 } as const;
/**
 * How far ahead a flight's animation has keyframes, s, and how long
 * before they run out it is given the next ones (stage 79, ADR 0168:
 * Firefox sends every keyframe to its compositor with each paint, so
 * they are few). The compositor flies on by itself for at least
 * `KEYS_MARGIN` s of a hung main thread; beyond that the balloon heads
 * straight for where its flight ends until the main thread is back.
 */
export const KEYS_AHEAD = 4;
export const KEYS_MARGIN = 2;

/**
 * The page's animation frames (ADR 0196): 'vsync', one a screen refresh;
 * 'asap', as soon as the last one is painted (Firefox's
 * `layout.frame_rate` 0), where the balloons' clocks are stepped by a timer.
 */
export type FrameRate = 'vsync' | 'asap';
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
 * - 'vsync' after `wait` ms otherwise (a hidden page has no animation
 *   frames; a janky one decides here).
 */
export const ASAP_TEST = { fast: 4, under: 3.5, steady: 6, refresh: 3.5, spread: 1.5, wait: 500 } as const;
/** The 'asap' loop's step, ms: the drift-corrected timer's period. */
export const STEP_MS = 1000 / 60;
/** The longest step the clocks are moved by, ms (a stall does not make a balloon jump; as the loop's dt cap). */
export const STEP_MAX_MS = 100;

/**
 * Tells whether the page's animation frames come as soon as the last is
 * painted (true) or on the screen's refresh (false), from their spacing
 * (`ASAP_TEST`). `cancel` stops it (the result is then false).
 */
export function detectAsap(win: Window, o: typeof ASAP_TEST = ASAP_TEST): { result: Promise<boolean>; cancel(): void } {
  let done = false, id = 0, timer = 0;
  let resolve!: (v: boolean) => void;
  const result = new Promise<boolean>((r) => (resolve = r));
  const finish = (v: boolean): void => {
    if (done) return;
    done = true;
    win.cancelAnimationFrame(id);
    win.clearTimeout(timer);
    resolve(v);
  };
  let last = NaN, fast = 0;
  const recent: number[] = [];
  const frame = (t: number): void => {
    if (done) return;
    if (last === last) {
      const gap = t - last;
      if (gap < o.under) fast++;
      recent.push(gap);
      if (recent.length > o.steady) recent.shift();
    }
    last = t;
    const lo = Math.min(...recent), hi = Math.max(...recent);
    if (fast >= o.fast) finish(true);
    else if (recent.length === o.steady && lo >= o.refresh && hi <= lo * o.spread) finish(false);
    else id = win.requestAnimationFrame(frame);
  };
  timer = win.setTimeout(() => finish(false), o.wait);
  id = win.requestAnimationFrame(frame);
  return { result, cancel: () => finish(false) };
}

/** A box in viewport px (a DOMRect's part the layers use). */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where a balloon layer goes to cover the cockpit (ADR 0159, round 3,
 * "The layers are fixed"). The layers are `position: fixed`, so their
 * box is set from the cockpit's: `root` is the cockpit's box, `at` where
 * the layer is now and `cur` its `left`/`top`. The offset `at − cur` is the
 * layer's containing block (the viewport, or an ancestor with a transform
 * or containment), so the result lands on the cockpit in either case.
 */
export function pinBox(root: Box, at: Box, cur: { left: number; top: number }): Box {
  return { left: root.left - (at.left - cur.left), top: root.top - (at.top - cur.top), width: root.width, height: root.height };
}

export interface BalloonsHost {
  /** The cockpit (the weather canvases' root). */
  root: HTMLElement;
  /** The layout as the weather engine last measured it. */
  geometry: () => LaneGeom;
  /** A fixed look for every balloon (tests); default: the rig with the player's passenger. */
  skin?: SkinFactory;
  /** The player's passenger, read when a balloon is made (the race may change; default: the goblin). */
  passenger?: () => PassengerId;
  /** The sky behind the balloons, read when a balloon is made (default: night). */
  sky?: () => SkyMode;
  /** Default: `prefers-reduced-motion: reduce`. */
  reducedMotion?: () => boolean;
  /** Flight seeds (default Math.random; tests). */
  random?: () => number;
  /**
   * The flight as a compositor animation (stage 79, ADR 0168). Default:
   * wherever the browser has Web Animations; false: the frame loop writes
   * the transform and the opacity (very old browsers, tests).
   */
  compositor?: boolean;
  /**
   * The page's animation frames (ADR 0196). Default: tested on a notice
   * onto an empty sky until a test says 'asap' (`detectAsap`); a given
   * value is used as it is (tests).
   */
  frameRate?: FrameRate;
}

export interface BalloonInfo {
  phase: string;
  front: boolean;
  /** The notice's kind: kill, levelup, death, achievement. */
  kind: string;
  count: number;
  /** The passenger's mood. */
  face: string;
  /** Who flies it ('' for a fixed skin). */
  passenger: string;
  /** Resting: far away, its parts frozen. */
  rest: boolean;
  /** Made under prefers-reduced-motion (its flight and its look alike). */
  reduced: boolean;
}

export interface ShowOpts {
  /** This passenger instead of the player's (`#weather balloon as …`). */
  passenger?: PassengerId;
}

export interface Balloons {
  /** A notice: a kill joins the readable kill balloon's sign; anything else (and a kill without one) sends a new balloon up. */
  show(n: Notice, opts?: ShowOpts): void;
  /** Resolves when every notice shown so far is up (its passenger loaded; tests, dev). */
  idle(): Promise<void>;
  /** The balloons up now, oldest first (tests, dev). */
  list(): BalloonInfo[];
  /** The balloons up now with their flights, oldest first (tests, dev): where `flightAt(plan, t)` says each one is. */
  flights(): FlightView[];
  /** The page's animation frames as tested (ADR 0196); null until the test has run. */
  frameRate(): FrameRate | null;
  destroy(): void;
}

export interface FlightView {
  /** The whole balloon (`.wc-balloon`). */
  el: HTMLElement;
  plan: FlightPlan;
  /** Its clock now, s since the notice. */
  t: number;
  /** The flight's animation (null: the frame loop writes the transform). */
  anim: Animation | null;
}

interface Flight {
  skin: BalloonSkin;
  plan: FlightPlan;
  /** Seconds since the notice, as of the last frame (`clock` for now). */
  t: number;
  /** The flight on the compositor: its time is the balloon's clock (null: `t` is counted per frame). */
  anim: Animation | null;
  /** When the animation ends, s. */
  end: number;
  /** Its keyframes follow the flight up to here, s (`KEYS_AHEAD`). */
  until: number;
  /** When too many are up: the time it began to fade out (null: not fading). */
  fadeAt: number | null;
  notices: Notice[];
  front: boolean | null;
  x: number;
  phase: string;
  opacity: number;
  /** The burner's level (flight.ts `burnStep`). */
  burn: number;
  passenger: string;
  resting: boolean;
}

export function startBalloons(host: BalloonsHost): Balloons {
  const { root } = host;
  const doc = root.ownerDocument;
  const win = doc.defaultView ?? window;
  const random = host.random ?? Math.random;
  const mq = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const reduced = host.reducedMotion ?? (() => !!mq?.matches);

  const layer = (cls: string): HTMLDivElement => {
    const d = doc.createElement('div');
    d.className = `wc-balloons ${cls}`;
    d.setAttribute('aria-hidden', 'true');
    return d;
  };
  const sky = layer('wc-balloons-sky');
  const front = layer('wc-balloons-front');
  // The sky layer right after the back canvas (or first): under the text.
  const back = root.querySelector(':scope > canvas.wc-weather-back');
  if (back) back.after(sky);
  else root.prepend(sky);
  // The front layer right after the game pane: over the text, under the
  // input row and every pane. Decoration only (aria-hidden): the kill's
  // `◆` line already says it.
  const game = root.querySelector(':scope > .wc-game');
  if (game) game.after(front);
  else sky.after(front);
  // Both layers cover the cockpit, fixed (balloons.css): set from its box
  // when it changes size or the window does (a layout read then, never per frame).
  const pin = (): void => {
    const r = root.getBoundingClientRect();
    for (const l of [sky, front]) {
      const cur = { left: parseFloat(l.style.left) || 0, top: parseFloat(l.style.top) || 0 };
      const b = pinBox(r, l.getBoundingClientRect(), cur);
      l.style.left = b.left + 'px';
      l.style.top = b.top + 'px';
      l.style.width = b.width + 'px';
      l.style.height = b.height + 'px';
    }
  };
  pin();
  const ro = win.ResizeObserver ? new win.ResizeObserver(pin) : null;
  ro?.observe(root);
  win.addEventListener('resize', pin);

  const flights: Flight[] = [];
  /** The next loop step: an animation frame ('vsync') or a timer ('asap'); 0: none. */
  let raf = 0;
  let timer = 0;
  let last = 0;
  let destroyed = false;

  // ---- the page's animation frames (ADR 0196): given, or tested on a notice onto an empty sky
  let rate: FrameRate | null = null;
  let test: { result: Promise<boolean>; cancel(): void } | null = null;
  const fixed = !!host.frameRate;
  /**
   * The mode decided, and said on the page for the bench's verify line
   * without a trial flag (`<html data-wc-balloon-clock="timer|frames">`,
   * ADR 0196). Left there after destroy: the page's last answer.
   */
  const decide = (r: FrameRate): void => {
    rate = r;
    doc.documentElement.dataset.wcBalloonClock = r === 'asap' ? 'timer' : 'frames';
  };
  if (host.frameRate) decide(host.frameRate);
  /**
   * A notice now wants the test: none has said 'asap' yet (that is kept: a
   * page on the screen's refresh never has frames under 3.5 ms apart) and no
   * balloon flies (its own motion would spoil the test). So 'vsync' is
   * tested again at the next launch onto an empty sky: a page busy
   * painting something else when the test ran (a transition, the weather
   * starting) gives frames as steady as a screen's refresh.
   */
  const wantsTest = (): boolean => !fixed && !destroyed && rate !== 'asap' && flights.length === 0;
  /** The test running, or started now when wanted; resolves at once when none is. */
  const tested = (): Promise<unknown> => {
    if (test) return test.result;
    if (!wantsTest()) return Promise.resolve();
    const t = (test = detectAsap(win));
    void t.result.then((asap) => {
      if (test === t) test = null;
      if (destroyed) return;
      decide(asap ? 'asap' : 'vsync');
      if (asap) toAsap();
    });
    return t.result;
  };
  /** The asap loop's next step's due time (ms; NaN: from now). */
  let next = NaN;

  // ---- the looks: a fixed skin (tests), or the rig with a passenger, each loaded once
  const ctx: RigCtx = { doc, reduced, skyMode: () => host.sky?.() ?? 'night', pace: () => 1 };
  const rigs = new Map<PassengerId, Promise<Rig>>();
  const made: Rig[] = [];
  /** The faces, asked for once (only when a rig is wanted). */
  let fonts: Promise<void> | null = null;
  const rigFor = (id: PassengerId): Promise<Rig> => {
    let r = rigs.get(id);
    if (!r) {
      fonts ??= addSignFonts(doc);
      r = Promise.all([loadPassenger(id), fonts]).then(([m]) => {
        const rig = createRig(ctx, m.passenger.spec(ctx));
        if (destroyed) rig.destroy();
        else made.push(rig);
        return rig;
      });
      // a failed load may be tried again by the next notice
      r.catch(() => rigs.delete(id));
      rigs.set(id, r);
    }
    return r;
  };
  /** The rigs already made, by passenger (a notice for one launches at once). */
  const ready = new Map<PassengerId, Rig>();
  const who = (o?: ShowOpts): PassengerId => o?.passenger ?? host.passenger?.() ?? 'goblin';

  // ---- the flight on the compositor (stage 79, ADR 0168)
  const composited = host.compositor ?? (typeof doc.createElement('div').animate === 'function' && typeof win.KeyframeEffect?.prototype.setKeyframes === 'function');

  /**
   * The flight's animation from the plan as it is now: made at the launch,
   * and given new keyframes when the plan changes (a joined kill, a hurried
   * fade) and when the ones it has run short (`KEYS_AHEAD`). The animation
   * and its time stay, and the new keyframes agree with the old wherever
   * both follow the flight (flight.ts `flightKeys`), so nothing jumps.
   */
  const animate = (f: Flight): void => {
    const now = clock(f);
    const k = flightKeys(f.plan, f.fadeAt === null ? null : { at: f.fadeAt, over: HURRY_FADE }, { from: now, to: now + KEYS_AHEAD });
    const frames = k.keys.map((s) => ({ offset: s.t / k.end, transform: flightTransform(f.plan.bw, s), opacity: s.opacity.toFixed(4) }));
    const effect = f.anim?.effect as KeyframeEffect | null | undefined;
    const longer = k.end !== f.end;
    f.end = k.end;
    f.until = k.to;
    if (effect) {
      effect.setKeyframes(frames);
      if (longer) effect.updateTiming({ duration: k.end * 1000 });
      return;
    }
    // forwards: the last frame stays until the frame loop takes the balloon away
    f.anim = f.skin.el.animate(frames, { duration: k.end * 1000, fill: 'forwards' });
    // (cancelling it rejects `finished`: nobody waits for it)
    f.anim.finished.catch(() => {});
    if (doc.hidden) f.anim.pause();
  };

  /** The balloon's time now, s: its animation's, else as of the last frame. */
  const clock = (f: Flight): number => {
    const a = f.anim;
    if (!a) return f.t;
    if (a.playState === 'finished') return Math.max(f.t, f.end);
    return a.currentTime === null ? f.t : Math.max(f.t, Number(a.currentTime) / 1000);
  };

  /** Takes a balloon away. */
  const drop = (f: Flight): void => {
    f.anim?.cancel();
    f.skin.destroy();
  };

  const place = (f: Flight): void => {
    const fr = flightAt(f.plan, f.t);
    f.phase = fr.phase;
    if (fr.phase === 'done') return;
    if (f.anim?.playState === 'finished' || (f.fadeAt !== null && f.t - f.fadeAt >= HURRY_FADE)) {
      f.phase = 'done';
      return;
    }
    if (fr.front !== f.front) {
      f.front = fr.front;
      (fr.front ? front : sky).append(f.skin.el);
    }
    f.x = fr.x;
    if (!f.anim) {
      const el = f.skin.el;
      el.style.transform = flightTransform(f.plan.bw, fr);
      const out = f.fadeAt === null ? 1 : 1 - (f.t - f.fadeAt) / HURRY_FADE;
      const o = Math.round(fr.opacity * out * 100) / 100;
      if (o !== f.opacity) el.style.opacity = String((f.opacity = o));
    }
    if (!f.resting) {
      const p = f.plan, leave = f.t - p.ta - p.read;
      if (!p.reduced && leave >= REST_AFTER.min && (fr.scale <= p.scale * REST_AFTER.shrunk || leave >= REST_AFTER.max)) {
        f.resting = true;
        f.skin.rest?.();
        return;
      }
      f.skin.frame?.({ t: f.t, phase: fr.phase, tilt: fr.tilt, swing: fr.swing, burn: f.burn });
    }
  };

  /**
   * Every animation in each flying balloon (the flight's and its parts',
   * Web Animations and CSS ones alike) moved on by `ms` of its own time and
   * left paused ('asap', ADR 0196). One that was running ran by the
   * browser's clock until now: it is paused where it is (its time set, so
   * a pending pause does not move it further). One that reaches its end is
   * finished (its `finish` event, a fill's last frame), as it would have
   * finished by itself. A resting balloon's parts stay where its rest
   * paused them; its flight goes on. All is read first, then written: a
   * read after a write would make the browser restyle for each animation.
   */
  const stepClocks = (ms: number): void => {
    const todo: { a: Animation; to: number; own: boolean; end: boolean }[] = [];
    for (const f of flights)
      for (const a of f.skin.el.getAnimations?.({ subtree: true }) ?? []) {
        if (f.resting && a !== f.anim) continue;
        const ps = a.playState;
        if (ps === 'idle' || ps === 'finished' || a.currentTime === null) continue;
        const t = Number(a.currentTime), own = ps === 'running', r = a.playbackRate;
        const to = own ? t : t + ms * r;
        const end = Number(a.effect?.getComputedTiming().endTime);
        todo.push({ a, to, own, end: r > 0 && Number.isFinite(end) && to >= end });
      }
    for (const { a, to, own, end } of todo) {
      if (own) a.pause();
      if (end) a.finish();
      else a.currentTime = to;
    }
  };

  /** The test said 'asap' (maybe with balloons up): the loop moves to the timer, every clock paused where it is now. */
  const toAsap = (): void => {
    stepClocks(0);
    if (raf) {
      win.cancelAnimationFrame(raf);
      raf = 0;
      last = win.performance.now();
      schedule();
    }
  };

  const tick = (now: number): void => {
    raf = 0;
    timer = 0;
    if (destroyed) return;
    // 'asap': the clocks first, by the time this step took
    if (rate === 'asap') stepClocks(Math.min(STEP_MAX_MS, Math.max(0, now - last)));
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    for (let i = 0; i < flights.length; i++) {
      const f = flights[i]!;
      // One clock: the animation's time where there is one (the burner's step is what it moved by).
      const t = f.anim ? clock(f) : f.t + dt;
      const step = t - f.t;
      f.t = t;
      f.burn = f.plan.reduced ? BURN_STILL : burnStep(f.burn, burnTarget(f.plan, f.t), step);
      place(f);
      // the next seconds' keyframes, in good time
      if (f.anim && f.phase !== 'done' && f.until < f.end && f.t > f.until - KEYS_MARGIN) animate(f);
      if (f.phase === 'done') {
        drop(f);
        flights.splice(i--, 1);
      }
    }
    schedule();
  };

  const schedule = (): void => {
    if (raf || timer || destroyed || flights.length === 0 || doc.hidden) return;
    if (rate !== 'asap') {
      raf = win.requestAnimationFrame(tick);
      return;
    }
    // drift-corrected: due times k × STEP_MS from the origin, whatever each timer's lateness; a step far
    // behind (a stall, the first step) starts the count again from now
    const now = win.performance.now();
    if (!(next > now - 4 * STEP_MS)) next = now;
    next += STEP_MS;
    timer = win.setTimeout(() => tick(win.performance.now()), Math.max(0, next - now));
  };

  /** Stops the next loop step, whichever kind. */
  const unschedule = (): void => {
    if (raf) win.cancelAnimationFrame(raf);
    if (timer) win.clearTimeout(timer);
    raf = timer = 0;
  };

  const onVis = (): void => {
    // The clock stands still while the page is hidden. (Only a running
    // animation is paused and only a paused one played: `play()` on a
    // finished one would start the flight again.)
    // 'asap': the clocks are paused already and are only stepped; shown again they go on from the
    // next step, the timer's origin from now (no jump).
    if (doc.hidden) {
      unschedule();
      for (const f of flights) if (f.anim?.playState === 'running') f.anim.pause();
    } else {
      if (rate !== 'asap') for (const f of flights) if (f.anim?.playState === 'paused') f.anim.play();
      last = win.performance.now();
      next = NaN;
      schedule();
    }
  };
  doc.addEventListener('visibilitychange', onVis);

  const launch = (k: Notice, make: SkinFactory, passenger: string): void => {
    // Too many up: the oldest fades out where it flies (the very oldest goes at once beyond the cap).
    while (flights.length >= MAX_BALLOONS + 1) drop(flights.shift()!);
    if (flights.length >= MAX_BALLOONS) {
      const old = flights.find((f) => f.fadeAt === null);
      if (old) {
        old.fadeAt = clock(old);
        if (old.anim) animate(old);
      }
    }
    const near = flights.filter((f) => f.phase === 'arrive' || f.phase === 'read' || f.phase === 'glide').map((f) => f.x);
    const notices = [k];
    const sign = signFor(notices);
    // read once per balloon: its flight and its look agree, and a change of the setting reaches the next one
    const rm = reduced();
    const skin = make(doc, { sign, reduced: rm });
    skin.el.classList.add('wc-balloon');
    const plan = planFlight(Math.floor(random() * 2 ** 32), host.geometry(), skin.size.w, skin.size.h, { reduced: rm, avoidX: near });
    const f: Flight = { skin, plan, t: 0, anim: null, end: 0, until: 0, fadeAt: null, notices, front: null, x: plan.start.x, phase: 'arrive', opacity: -1, burn: plan.reduced ? BURN_STILL : 1, passenger, resting: false };
    skin.setMood(sign.mood);
    skin.setSign(sign, false);
    flights.push(f);
    if (composited) animate(f);
    place(f);
    if (!raf && !timer) last = win.performance.now();
    schedule();
  };

  /** Joins a kill to the newest kill balloon's sign while it is readable; false: it needs a balloon of its own. */
  const join = (n: Notice): boolean => {
    // Only kills join, and only the newest kill balloon's sign while it is
    // readable (a level up, a death or an achievement may have risen after
    // it); those three always rise alone.
    let top: Flight | undefined;
    if (isKillNotice(n)) for (let i = flights.length - 1; i >= 0 && !top; i--) if (isKillNotice(flights[i]!.notices[0]!)) top = flights[i];
    if (!top || top.fadeAt !== null) return false;
    // by its clock now, not the last frame's: the compositor may be ahead of a busy main thread
    const t = clock(top);
    if (!canJoin(top.plan, t)) return false;
    top.notices.push(n);
    extendRead(top.plan, t);
    if (top.anim) animate(top);
    const s = signFor(top.notices);
    top.skin.setMood(s.mood);
    top.skin.setSign(s, true);
    return true;
  };

  /** Launches (or joins) a notice; a throw in it (the look, the plan) loses that notice only, said once on the console. */
  const shown = (n: Notice, make: SkinFactory, id: string): void => {
    try {
      if (!join(n)) launch(n, make, id);
    } catch (err: unknown) {
      console.error(`balloons: a ${id || 'balloon'} notice could not be shown`, err);
    }
  };

  /** `join`, a throw in it said once (true: done with the notice). */
  const tryJoin = (n: Notice): boolean => {
    try {
      return join(n);
    } catch (err: unknown) {
      console.error('balloons: a kill could not join its sign', err);
      return true;
    }
  };

  // Notices whose passenger is still loading wait here, in order. The
  // queue always resolves: a failed load or a failed launch loses its own
  // notice only, never the next.
  let queue: Promise<void> = Promise.resolve();
  let waiting = 0;
  const show = (n: Notice, o?: ShowOpts): void => {
    if (destroyed) return;
    // a notice onto an empty sky tests the page's frames until one says 'asap' (ADR 0196); a fixed skin (tests) launches at once and
    // switches when the test says 'asap', a rig waits for it (a few ms with `frame_rate` 0, at most
    // ASAP_TEST.wait otherwise) so that nothing of the balloons moves while it runs
    const known = !test && !wantsTest();
    if (!known) void tested();
    if (host.skin) {
      shown(n, host.skin, '');
      return;
    }
    const id = who(o);
    const rig = waiting === 0 && known ? ready.get(id) : undefined;
    if (rig || (waiting === 0 && tryJoin(n))) {
      if (rig) shown(n, (_, init) => rig.make(init.sign, init), id);
      return;
    }
    waiting++;
    queue = queue
      .then(() => Promise.all([rigFor(id), tested()]))
      .then(
        ([r]) => {
          ready.set(id, r);
          if (!destroyed) shown(n, (_, init) => r.make(init.sign, init), id);
        },
        (err: unknown) => console.warn(`balloons: the ${id} passenger could not be loaded`, err),
      )
      .finally(() => waiting--);
  };

  // The player's passenger and the sign faces, fetched now, so the first balloon rises at once.
  if (!host.skin) {
    const id = who();
    rigFor(id).then((r) => ready.set(id, r), () => {});
  }

  return {
    show,
    idle: () => queue,
    list() {
      return flights.map((f) => ({ phase: f.phase, front: !!f.front, kind: kindOf(f.notices[0]!), count: f.notices.length, face: signFor(f.notices).mood, passenger: f.passenger, rest: f.resting, reduced: f.plan.reduced }));
    },
    flights() {
      return flights.map((f) => ({ el: f.skin.el, plan: f.plan, t: clock(f), anim: f.anim }));
    },
    frameRate: () => rate,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unschedule();
      test?.cancel();
      doc.removeEventListener('visibilitychange', onVis);
      ro?.disconnect();
      win.removeEventListener('resize', pin);
      for (const f of flights.splice(0)) drop(f);
      for (const r of made.splice(0)) r.destroy();
      if (fonts) removeSignFonts(doc);
      sky.remove();
      front.remove();
    },
  };
}
