// Plays one effect of `#weather test` at a time: its acts by their seconds,
// round after round, with a clock that can be held.

import type { LifeAct } from '../sky2/demo';
import type { Effect } from './effects';

/** What it plays on (core/weather.ts). */
export interface Stage {
  /** The sky is the test's; or why it cannot be. */
  begin(): string | null;
  /** A clear day with nothing going on, at once. */
  clean(): void;
  act(a: LifeAct): void;
  hold(on: boolean): void;
  end(): void;
}

export class TestRun {
  held = false;
  private now: Effect | null = null;
  private round = 0;
  private next = 0;
  /** ms into the round when the clock last began to go, and when that was. */
  private gone = 0;
  private from = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly stage: Stage) {}

  /** `e` from its start, or why it cannot be shown. */
  show(e: Effect): string | null {
    this.stop();
    const no = this.stage.begin();
    if (no) return no;
    this.stage.clean();
    [this.now, this.round, this.next, this.gone, this.from] = [e, 0, 0, 0, Date.now()];
    this.step();
    return null;
  }
  hold(on: boolean): void {
    if (!this.now || on === this.held) return;
    this.held = on;
    this.stage.hold(on);
    clearTimeout(this.timer);
    if (on) this.gone += Date.now() - this.from;
    else {
      this.from = Date.now();
      this.step();
    }
  }
  stop(): void {
    clearTimeout(this.timer);
    if (this.held) this.stage.hold(false);
    [this.now, this.held] = [null, false];
  }

  private step(): void {
    const e = this.now!;
    const t = this.gone + Date.now() - this.from;
    for (let a = e.acts[this.next]; a && a[0] * 1000 <= t; a = e.acts[++this.next]) {
      const act = a[1];
      // (Only the first round begins at once: after that all of it is eased.)
      this.stage.act(this.round && 'pin' in act ? { pin: act.pin } : act);
    }
    const until = e.acts[this.next]?.[0] ?? e.dur;
    if (this.next >= e.acts.length && t >= e.dur * 1000) {
      [this.next, this.gone, this.from] = [0, 0, Date.now()];
      this.round++;
      return this.step();
    }
    this.timer = setTimeout(() => this.step(), Math.max(1, until * 1000 - t));
  }
}
