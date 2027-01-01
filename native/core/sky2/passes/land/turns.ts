// From one picture to the next, and never more than two at once: whoever is asked for while two are there waits until the first of
// them is gone, or if it is that one the way back begins from where it is. Pure.

export class Turns {
  /** What is there, and what comes over it (null: nothing). '' is a picture too: today's lands. */
  on = '';
  next: string | null = null;
  /** How far that has come, evenly, 0 to 1. */
  private k = 0;
  constructor(private readonly seconds: number) {}

  /** `ready`: whether what comes is made, and what is there may go. */
  step(to: string, dt: number, ready: (next: string) => boolean): void {
    if (this.next === null) {
      if (to === this.on) return;
      this.next = to;
    } else if (to !== this.next) {
      if (this.k === 0) this.next = to === this.on ? null : to;
      else if (to === this.on) [this.on, this.next, this.k] = [this.next, this.on, 1 - this.k];
    }
    if (this.next === null || (this.k === 0 && !ready(this.next))) return;
    this.k += dt / this.seconds;
    if (this.k >= 1) [this.on, this.next, this.k] = [this.next, null, 0];
  }
  /** At once: nobody sees it. */
  jump(to: string): void {
    [this.on, this.next, this.k] = [to, null, 0];
  }
  get turning(): boolean {
    return this.k > 0;
  }
  /** How much of a picture there is, eased; the two together are one. */
  share(key: string): number {
    const k = this.k * this.k * (3 - 2 * this.k);
    return key === this.next ? k : key === this.on ? 1 - k : 0;
  }
}
