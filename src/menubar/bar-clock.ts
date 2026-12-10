// The menu bar's clock (stage 31a, ADR 0099 addendum 2026-11-01): the
// "ghost sun" in a time-left ring, no countdown text (the tooltip has it).
//
//   minute precision   ␠ ◯           3 cells: a gutter, the 2-cell ring
//   hour precision     ␠ ◯ ~         4 cells: plus a grey `~` (approximate)
//   not synced         ␠ (empty)     3 cells: no icon, the slot keeps its
//                                    tooltip; hovered, a faint dashed circle
//
// - The ring is the part of the period left, in steps (`ringStep`): full as the
//   period begins, it vanishes clockwise from 12 o'clock; the arc left runs
//   from the current point clockwise up to 12 o'clock.
// - Inside: by day a line-drawn sun like the bar's other icons, by night a
//   filled crescent. Colours in menubar.css (`data-light` flips them).
// - A page at rest paints nothing (ADR 0191), so the ring moves in
//   `RING_STEPS` coarse steps, each about half a CSS px of its rim, and the
//   DOM is written only when a value changes: at minute precision one write
//   per step (every 3–9 s), at hour precision one per game hour.
// - The timer: at minute precision it wakes for the next step or the
//   period's change, whichever is first; at hour precision, and while the
//   pointer is over the clock (the tooltip's countdown runs by the second),
//   just after each wall-clock second boundary. No timer while not synced.
//   `day` precision counts as not synced (no countdown). A sync and the tab
//   coming back into view render at once.
// - The width changes by a cell between minute and hour precision; the bar
//   is told (`onCells`) so it stays a whole number of cells wide.

import type { Transition } from '../gmcp/clock';
import type { GameState } from '../gmcp/state';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Widths in cells: synced to the minute (or not synced), and synced to the hour only. */
export const CLOCK_CELLS = 3;
export const CLOCK_APPROX_CELLS = 4;

/** Ring radius in the 24-unit box. */
export const RING_R = 11;

/**
 * The steps of a full ring: the arc is drawn at `k / RING_STEPS` of a turn.
 * A fixed number, worked out from the default CSS size and not measured at
 * run time: the ring's box is the smaller of 2 cells' width and the cell's
 * height, 19 px at the default 17 px font (a 10 × 19 px cell), so the radius
 * (11 of the box's 24 units) is 8.7 px, the rim 55 px and a step 0.46 px,
 * about half a CSS px. At the largest font (32 px) a step is about 0.9 px,
 * at smaller ones less. A day or night is 6–18 real minutes, so a step is
 * due every 3–9 s.
 */
export const RING_STEPS = 120;

const f2 = (n: number): string => String(Math.round(n * 100) / 100);

/** `nowMs` at the start of its second: the clock counts whole seconds (a game minute is one). */
const wholeSecond = (nowMs: number): number => Math.floor(nowMs / 1000) * 1000;

/**
 * The step the ring shows at `nowMs`, 0–`RING_STEPS`: the part of the period
 * left, rounded up to a whole step (so the ring is full as the period
 * begins and its last step stands until the change). 0: nothing left.
 */
export function ringStep(t: Transition, nowMs: number): number {
  const len = t.at - t.from;
  if (len <= 0) return 0;
  const left = t.at - wholeSecond(nowMs);
  // (The 1e-9 keeps a left of exactly k steps at k despite the division.)
  return Math.min(RING_STEPS, Math.max(0, Math.ceil((left * RING_STEPS) / len - 1e-9)));
}

/**
 * Unix ms of the first whole second at which the ring shows a lower step
 * than at `nowMs`; the last step ends at the period's change (`t.at`).
 * Null when nothing is left.
 */
export function nextRingStepAt(t: Transition, nowMs: number): number | null {
  const k = ringStep(t, nowMs);
  if (k <= 0) return null;
  const len = t.at - t.from;
  return Math.ceil((t.at - ((k - 1) * len) / RING_STEPS) / 1000 - 1e-9) * 1000;
}

/**
 * The ring's remaining arc for `left` (0–1) of the period: from the point
 * at `1 - left` of a turn clockwise from 12 o'clock, on clockwise to 12
 * o'clock. Full: a whole circle; nothing left: ''.
 */
export function ringPath(left: number, r = RING_R): string {
  if (!(left > 0)) return '';
  const top = `12 ${f2(12 - r)}`;
  if (left >= 0.9995) return `M${top}A${r} ${r} 0 1 1 12 ${f2(12 + r)}A${r} ${r} 0 1 1 ${top}`;
  const a = (1 - left) * 2 * Math.PI - Math.PI / 2;
  return `M${f2(12 + r * Math.cos(a))} ${f2(12 + r * Math.sin(a))}A${r} ${r} 0 ${left > 0.5 ? 1 : 0} 1 ${top}`;
}

/** Circle (cx, cy, r) minus circle (ox, oy, r2) as one path: a crescent. */
export function crescent(cx: number, cy: number, r: number, ox: number, oy: number, r2: number): string {
  const dx = ox - cx;
  const dy = oy - cy;
  const d = Math.hypot(dx, dy);
  const a = (r * r - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(r * r - a * a);
  const mx = cx + (a * dx) / d;
  const my = cy + (a * dy) / d;
  const p1 = `${f2(mx + (h * dy) / d)} ${f2(my - (h * dx) / d)}`;
  const p2 = `${f2(mx - (h * dy) / d)} ${f2(my + (h * dx) / d)}`;
  return `M${p1}A${r} ${r} 0 1 0 ${p2}A${r2} ${r2} 0 0 1 ${p1}z`;
}

/** The day glyph: a circle (r 3.4) and 8 rays (5.9–7.9) from 12 o'clock, stroked. */
export const GHOST_SUN = [
  'M12 8.6a3.4 3.4 0 1 1 0 6.8a3.4 3.4 0 1 1 0-6.8z',
  ...Array.from({ length: 8 }, (_, k) => {
    const a = (k * Math.PI) / 4 - Math.PI / 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return `M${f2(12 + 5.9 * c)} ${f2(12 + 5.9 * s)}L${f2(12 + 7.9 * c)} ${f2(12 + 7.9 * s)}`;
  }),
].join('');

/** The night glyph: a filled crescent. */
export const GHOST_MOON = crescent(11.4, 12.6, 6.4, 14.6, 9.4, 5.2);

/** What the clock shows: `minute` and `hour` a ring, `none` the empty slot. */
export type BarClockSync = 'minute' | 'hour' | 'none';

/** The clock's drawing for `t` at `nowMs`: the ring at its step (`ringStep`). */
export function barClockView(t: Transition | null, nowMs: number): { sync: BarClockSync; period: '' | 'day' | 'night'; ring: string; glyph: string } {
  if (!t) return { sync: 'none', period: '', ring: '', glyph: '' };
  return {
    sync: t.precision,
    period: t.period,
    ring: ringPath(ringStep(t, nowMs) / RING_STEPS),
    glyph: t.period === 'day' ? GHOST_SUN : GHOST_MOON,
  };
}

export interface BarClockOptions {
  game: GameState;
  /** Wall clock in ms. */
  now?: () => number;
  /** Timer (tests). */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
  /** Called after every wake-up and sync (the menu bar's live tooltip). */
  onUpdate?: () => void;
  /** Called when the width in cells changes (not for the first render). */
  onCells?: (cells: number) => void;
}

export class BarClock {
  private readonly el: HTMLElement;
  private readonly o: BarClockOptions;
  private readonly now: () => number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (h: unknown) => void;
  private readonly arc: SVGPathElement;
  private readonly glyph: SVGPathElement;
  private readonly tilde: HTMLSpanElement;
  private timer: unknown = null;
  private width = 0;
  /** The pointer is over the clock: its tooltip counts down by the second. */
  private hovered = false;
  private readonly unsubs: Array<() => void> = [];
  private disposed = false;

  constructor(el: HTMLElement, o: BarClockOptions) {
    this.el = el;
    this.o = o;
    this.now = o.now ?? Date.now;
    const win = el.ownerDocument.defaultView;
    this.setTimer = o.setTimer ?? ((fn, ms) => (win ?? globalThis).setTimeout(fn, ms));
    this.clearTimer = o.clearTimer ?? ((h) => (win ?? globalThis).clearTimeout(h as number));
    const doc = el.ownerDocument;
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'wc-mb-ring');
    const slot = doc.createElementNS(SVG_NS, 'circle');
    slot.setAttribute('class', 'wc-mb-ring-slot');
    slot.setAttribute('cx', '12');
    slot.setAttribute('cy', '12');
    slot.setAttribute('r', String(RING_R));
    this.arc = doc.createElementNS(SVG_NS, 'path');
    this.arc.setAttribute('class', 'wc-mb-ring-arc');
    this.glyph = doc.createElementNS(SVG_NS, 'path');
    this.glyph.setAttribute('class', 'wc-mb-ring-glyph');
    svg.append(slot, this.arc, this.glyph);
    this.tilde = doc.createElement('span');
    this.tilde.className = 'wc-mb-tilde';
    this.tilde.textContent = '~';
    this.tilde.setAttribute('aria-hidden', 'true');
    el.replaceChildren(svg, this.tilde);
    el.setAttribute('aria-label', 'Game clock');
    this.unsubs.push(o.game.subscribe((part) => part === 'clock' && this.update()));
    const hover = (on: boolean) => (): void => {
      this.hovered = on;
      if (on) this.update();
    };
    const enter = hover(true);
    const leave = hover(false);
    // A timer that slept through a hidden tab or a suspended laptop is late: render as the page shows again.
    // A hidden page has no pointer over the clock: no `pointerleave` comes when the bar is hidden or
    // laid out again under the pointer, and the clock would go on waking each second.
    const shown = (): void => {
      if (doc.visibilityState === 'visible') this.update();
      else this.hovered = false;
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    doc.addEventListener('visibilitychange', shown);
    this.unsubs.push(() => {
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      doc.removeEventListener('visibilitychange', shown);
    });
    this.update();
  }

  /** The width in cells now. */
  get cells(): number {
    return this.width;
  }

  /**
   * Renders now, writing only what changed (ADR 0191: an unchanged ring
   * must not dirty the page), and schedules the next wake-up.
   */
  update(): void {
    if (this.disposed) return;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    const now = this.now();
    const t = this.transition();
    const v = barClockView(t, now);
    if (this.arc.getAttribute('d') !== v.ring) this.arc.setAttribute('d', v.ring);
    if (this.glyph.getAttribute('d') !== v.glyph) this.glyph.setAttribute('d', v.glyph);
    if (this.el.dataset.sync !== v.sync) this.el.dataset.sync = v.sync;
    if (this.el.dataset.period !== v.period) this.el.dataset.period = v.period;
    if (this.tilde.hidden !== (v.sync !== 'hour')) this.tilde.hidden = v.sync !== 'hour';
    const cells = v.sync === 'hour' ? CLOCK_APPROX_CELLS : CLOCK_CELLS;
    if (cells !== this.width) {
      const first = this.width === 0;
      this.width = cells;
      this.el.style.flex = `0 0 calc(${cells} * var(--cell-w))`;
      this.el.style.width = `calc(${cells} * var(--cell-w))`;
      if (!first) this.o.onCells?.(cells);
    }
    if (t) this.timer = this.setTimer(() => this.update(), this.wakeIn(t, now));
    this.o.onUpdate?.();
  }

  /**
   * Ms to the next wake-up: just after the ring's next step (the last one
   * is the period's change, so the glyph flips on time) at minute precision;
   * just after the next second boundary at hour precision (its `at` is only
   * known to the game hour: the ring moves when the hour does), while the
   * pointer is over the clock, and when the step is not ahead (a clock
   * whose seconds are not the wall's can be up to a second behind `at`).
   */
  private wakeIn(t: Transition, now: number): number {
    const second = 1000 - (now % 1000) + 5;
    if (this.hovered || t.precision !== 'minute') return second;
    const at = nextRingStepAt(t, now);
    return at !== null && at > now ? at - now + 5 : second;
  }

  /** The next day/night change as of now, or null below hour precision. */
  transition(): Transition | null {
    return this.o.game.clock.nextTransition(this.now());
  }

  /** The wall clock the clock renders with. */
  nowMs(): number {
    return this.now();
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    for (const u of this.unsubs.splice(0)) u();
  }
}
