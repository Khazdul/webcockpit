// A page drawing loop capped at the quiet page's 20 Hz (ADR 0203, stage
// 101). A loop that asks for every animation frame makes Firefox under
// `layout.frame_rate` 0 run its refresh driver as fast as the machine can
// for as long as it goes (stage 100 movers #25, #59). Here each frame of
// the loop is asked for from a timer on a drift-corrected 50 ms grid (one
// animation frame per step, so the writes still land in a frame), at most
// 20 a second whatever the screen or the browser. What is drawn must be
// read from the clock (the engine's position, `performance.now`), not
// counted in frames: the loop then keeps its tempo, in fewer pictures.
//
// `kick()` asks for a picture for an event (a seek, a new spotlight, or
// just the engine's tick: the caller need not tell them apart). It is drawn
// at the next animation frame if the last picture is at least one period
// old; otherwise at one period after the last picture (review r28 F1: the
// reel's engine emits a tick for every output, closer than 50 ms in a
// fight, and a kick that drew each time defeated the cap). So the cap holds
// however often it is kicked, and an event waits at most one period. The
// loop goes on from a kicked picture on a new grid while `draw` returns
// true. A hidden page gets no animation frames: the pending one simply
// waits for it to show again.

import { QUIET_STEP_MS } from './quiet-page';

export interface CappedLoop {
  /**
   * A picture for an event: at the next animation frame if the last is a period old, else a period after the last
   * (and go on on the grid while `draw` says so). However often it is called, at most one picture a period.
   */
  kick(): void;
  /** Stops: the pending frame and timer cancelled. `kick()` starts it again. */
  stop(): void;
  /** Pictures drawn since the start (for tests and the bench). */
  draws(): number;
}

/**
 * `draw(t)` runs in an animation frame (`t` its time) and returns whether the loop goes on: true asks for the next
 * picture on the 50 ms grid (`period`), false stops until the next `kick()`.
 */
export function cappedLoop(win: Window, draw: (t: number) => boolean, period = QUIET_STEP_MS): CappedLoop {
  let raf: number | null = null;
  let timer = 0;
  /** The next grid time (NaN: the grid starts again from the next picture). */
  let next = NaN;
  let count = 0;
  /** When the last picture was drawn (`performance.now()`; NaN: none yet, or the loop was stopped). */
  let lastDraw = NaN;

  const frame = (t: number): void => {
    raf = null;
    count++;
    lastDraw = win.performance.now();
    if (!draw(t)) {
      next = NaN;
      return;
    }
    const now = win.performance.now();
    if (!(next > now - 4 * period)) next = now;
    while (next <= now + 1) next += period;
    timer = win.setTimeout(onTimer, next - now);
  };
  const onTimer = (): void => {
    timer = 0;
    if (raf === null) raf = win.requestAnimationFrame(frame);
  };

  return {
    kick() {
      if (raf !== null) return;
      const now = win.performance.now();
      const due = lastDraw + period;
      if (!(due > now + 1)) {
        // the last picture is a period old (or there is none): draw at the next frame, the grid again from it
        if (timer) win.clearTimeout(timer);
        timer = 0;
        next = NaN;
        raf = win.requestAnimationFrame(frame);
        return;
      }
      // too soon: the pending step (at most a period away) draws it; none pending, one a period after the last
      if (!timer) {
        next = due;
        timer = win.setTimeout(onTimer, due - now);
      }
    },
    stop() {
      if (timer) win.clearTimeout(timer);
      timer = 0;
      if (raf !== null) win.cancelAnimationFrame(raf);
      raf = null;
      next = NaN;
      lastDraw = NaN;
    },
    draws: () => count,
  };
}
