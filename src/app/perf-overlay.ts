// The `#perf` overlay (stage 50, ADR 0135, ADR 0047 addendum): a small
// plain debug box at the game pane's top left, styled like the weather
// demo's caption box (src/weather/demo.css), with live frame rate, the
// worst frame of the last 5 s, and rolling received -> shown and key ->
// send. `#perf` alone turns it on and off. Loaded with a dynamic import on
// the first toggle.
//
// Cost while on: 20 requestAnimationFrame callbacks a second at most (a
// subtraction and two typed-array stores each, src/app/perf-live.ts) and a
// 250 ms interval that computes the figures and writes one text node.
// Off: the loop, the interval and the box are gone; nothing of it runs.
//
// The frames are sampled, not followed (ADR 0203, stage 101): a loop that
// asks for every frame keeps Firefox's refresh driver spinning as fast as
// the machine can under `layout.frame_rate` 0 (and keeps every browser's
// renderer on its frames). So every 100 ms (a drift-corrected grid) two
// consecutive animation frames are asked for, and their interval is one
// sample of the frame rate (10 samples a second: `fps` is the mean of the
// last second's). A long task between two pairs shows as the grid timer's
// lateness, and one between the timer and the pair's first frame as that
// frame's lateness after the grid time: both count for the worst frame
// (`FrameMeter.stall`).
// It takes no pointer events, no focus and no keys (`aria-hidden`, no
// tab stop).

import './perf-overlay.css';
import { FrameMeter, liveFigures, overlayLines } from './perf-live';
import type { PerfRings } from './perf-monitor';

/** Text updates per second at most (owner rule: about 4). */
export const UPDATE_MS = 250;
/** One frame pair sampled per period, ms: 20 animation frames a second at most (ADR 0203). */
export const SAMPLE_MS = 100;

export class PerfOverlay {
  readonly el: HTMLElement;
  private readonly text: Text;
  private readonly frames = new FrameMeter();
  private raf = 0;
  private timer: number | null = null;
  /** The pending sample's timer and its grid time. */
  private sampleTimer = 0;
  private due = NaN;
  private readonly win: Window & typeof globalThis;
  private last = '';

  private readonly unLayout: (() => void) | null;

  /**
   * In `host` (the cockpit), over `anchor` (the game pane)'s top left, moved
   * with it on every relayout (`onLayout`).
   */
  constructor(
    host: HTMLElement,
    private readonly rings: Pick<PerfRings, 'shown' | 'keys'>,
    private readonly anchor: HTMLElement | null = null,
    onLayout: ((fn: () => void) => () => void) | null = null,
    private readonly now: () => number = () => performance.now(),
  ) {
    const doc = host.ownerDocument;
    this.win = doc.defaultView as Window & typeof globalThis;
    this.el = doc.createElement('pre');
    this.el.className = 'wc-perf-overlay';
    this.el.setAttribute('aria-hidden', 'true');
    this.text = doc.createTextNode('');
    this.el.append(this.text);
    host.append(this.el);
    this.place();
    this.unLayout = onLayout ? onLayout(this.place) : null;
    this.sample();
    this.timer = this.win.setInterval(this.update, UPDATE_MS);
    this.win.document.addEventListener('visibilitychange', this.onVisibility);
    this.update();
  }

  /** Over the anchor's top left (a layout read only on a relayout). */
  private readonly place = (): void => {
    if (!this.anchor) return;
    this.el.style.left = `${this.anchor.offsetLeft}px`;
    this.el.style.top = `${this.anchor.offsetTop}px`;
  };

  /** A pair's first frame: a new interval starts. */
  private readonly onFirst = (t: number): void => {
    // the wait from the grid time to this frame is a stall too (r28 F7): a long task between the timer and the frame
    const late = t - this.due;
    if (late > 0 && !this.win.document.hidden) this.frames.stall(t, late);
    this.frames.pause();
    this.frames.tick(t);
    this.raf = this.win.requestAnimationFrame(this.onSecond);
  };

  /** A pair's second frame: one interval, then the next pair on the grid. */
  private readonly onSecond = (t: number): void => {
    this.frames.tick(t);
    this.raf = 0;
    const now = this.now();
    if (!(this.due > now - 4 * SAMPLE_MS)) this.due = now;
    while (this.due <= now + 1) this.due += SAMPLE_MS;
    this.sampleTimer = this.win.setTimeout(this.onSample, this.due - now);
  };

  private readonly onSample = (): void => {
    this.sampleTimer = 0;
    const now = this.now();
    const late = now - this.due;
    // a hidden tab's timers are throttled: that is not a slow frame
    if (late > 0 && !this.win.document.hidden) this.frames.stall(now, late);
    this.sample();
  };

  private sample(): void {
    if (!this.raf) this.raf = this.win.requestAnimationFrame(this.onFirst);
  }

  /** A hidden tab gets no frames: its pause is not a slow frame. */
  private readonly onVisibility = (): void => {
    this.frames.pause();
    this.due = NaN;
  };

  private readonly update = (): void => {
    const s = overlayLines(liveFigures(this.frames, this.rings.shown, this.rings.keys, this.now())).join('\n');
    if (s !== this.last) this.text.data = this.last = s;
  };

  dispose(): void {
    this.win.cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.sampleTimer) this.win.clearTimeout(this.sampleTimer);
    this.sampleTimer = 0;
    if (this.timer !== null) this.win.clearInterval(this.timer);
    this.timer = null;
    this.win.document.removeEventListener('visibilitychange', this.onVisibility);
    this.unLayout?.();
    this.el.remove();
  }
}
