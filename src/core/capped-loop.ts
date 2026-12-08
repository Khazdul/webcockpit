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
// `kick()` draws at the next animation frame at once (an event: a seek, a
// new spotlight), outside the grid; the loop goes on from there on the grid
// while `draw` returns true. A hidden page gets no animation frames: the
// pending one simply waits for it to show again.

import { QUIET_STEP_MS } from './quiet-page';

export interface CappedLoop {
  /** Draw at the next animation frame (and go on on the grid while `draw` says so). */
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

  const frame = (t: number): void => {
    raf = null;
    count++;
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
      if (timer) win.clearTimeout(timer);
      timer = 0;
      // the grid starts again from this picture (the next one 50 ms after it)
      next = NaN;
      if (raf === null) raf = win.requestAnimationFrame(frame);
    },
    stop() {
      if (timer) win.clearTimeout(timer);
      timer = 0;
      if (raf !== null) win.cancelAnimationFrame(raf);
      raf = null;
      next = NaN;
    },
    draws: () => count,
  };
}
