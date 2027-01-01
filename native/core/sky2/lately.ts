// How much there has been of what falls, for the last minutes. Each flake is
// asked about once, by when it came in: as long as it falls it must get the
// same answer, or it blinks on its way (passes/snow.ts).
//
// So it is never the present that is asked, which still changes: what counts
// for a flake is how thick it snowed one moment before it came, and the
// moments on both sides of that have been written down by then.

import { clamp, lerp } from '../../../src/weather/worker/env';

/** So many moments, so many s apart. */
export const [PAST, EVERY] = [576, 0.25];

export class Lately {
  /** The newest first; it is `since` s old. */
  readonly kept = new Float32Array(PAST);
  private since = 0;

  /** True: there is a new one. */
  step(dt: number, much: number): boolean {
    let any = false;
    this.since += dt;
    for (; this.since >= EVERY; this.since -= EVERY) {
      this.kept.copyWithin(1, 0);
      this.kept[0] = much;
      any = true;
    }
    return any;
  }
  /** What is added to an age, s, before it is counted in moments: `at` here, `past` in the shader. */
  get lead(): number {
    return EVERY - this.since;
  }
  /** How much there was for what came in `t` s ago. */
  at(t: number): number {
    const i = clamp((t + this.lead) / EVERY, 0, PAST - 2);
    return lerp(this.kept[i | 0]!, this.kept[(i | 0) + 1]!, i % 1);
  }
  /** What came in longer ago than `t` s was never there; what came later has its answer still. */
  forget(t: number): void {
    this.kept.fill(0, Math.min(PAST, Math.floor((t + this.lead) / EVERY) + 2));
  }
}
