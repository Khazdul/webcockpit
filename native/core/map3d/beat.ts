// When the map's next picture begins: in time with the screen, so that what moves goes as far from each picture to the next.
// A clock of one's own (a picture each 15 or 100 ms) meets the screen's 16.7 unevenly: some pictures are seen twice, some never. Pure.

/** From a finished picture until the window with it lies on the screen, ms: the window's own drawing, and what the compositor needs. */
const HAND_OVER = 4;
/** The card's share must be this much under what a quicker pace may take before it is taken up, and for so long, ms. */
const SURE = 0.82;
const FOR = 10000;
/** Back to 30 a second it goes sooner: what is slower than that is seen as jerks. */
const BACK = 2500;
/** And a slower one, ms: something else had the card for a moment. (Four times as long before it is under 30 a second.) */
const AGAIN = 250;
/** Pictures that take longer than this, ms, leave the card free the rest of the time: the text and what is typed are drawn by it as well. */
const LONG = 45;
const REST = 0.8;

/** While the view goes: so large a share of pictures that come late makes them fewer, for so long (ms; twice that each time it was tried too early, at the most). */
const MANY = 0.35;
const FEWER = [6000, 60000] as const;

/** A timer is a little late, parts of the screen's picture: that is still the same beat. */
const LATE = 0.12;

export class Beat {
  /** Ms between two pictures of the screen. */
  screen = 1000 / 60;
  /** What a picture has taken of late, ms, till the card was done with it. */
  took = 6;
  /** The same, but the middle of them and not the longer ones: `took` is for being in time, this for how often there is time. */
  private usual = 6;
  /** What moves by itself is drawn at every so many of the screen's pictures. */
  every = 1;
  /** Of a view on its way: how many of the screen's pictures went without one of ours, to each that had it. */
  missed = 0;
  /** While it goes, every so many of the screen's pictures: fewer and even is better than now one, now two. */
  stride = 1;
  private goes = false;
  private since = 0;
  private hold: number = FEWER[0];
  private shown = 0;
  private begun = -Infinity;
  private low = Infinity;
  private high = Infinity;
  private slow = 0;

  /** The screen has shown one of ours at `at`; it has so many pictures a second (0: not known). */
  screened(at: number, hz: number): void {
    if (hz > 20) this.screen = 1000 / hz;
    const n = (at - this.shown) / this.screen;
    // (That one was shown is sometimes heard a picture late: then the next says two. Only the mean is true.)
    if (this.goes && n < 6) this.count(Math.max(at, this.shown), Math.max(0, n) - this.stride);
    if (at > 0) this.shown = at;
  }
  /** When what is begun now will be seen: what moves is drawn as it is then, for a picture's beginning is not in time to the ms, but the screen is. */
  seen(now: number): number {
    if (!this.shown || now - this.shown > 1000) return now + this.screen;
    return this.shown + Math.ceil((now + this.took + HAND_OVER - this.shown) / this.screen - LATE) * this.screen;
  }
  private count(now: number, over: number): void {
    this.missed += (over - this.missed) / 100;
    if (this.missed > MANY && (this.stride + 1) * this.screen < 34.5) {
      this.stride++;
      this.hold = Math.min(FEWER[1], now - this.since < 2 * this.hold ? this.hold * 2 : FEWER[0]);
      [this.since, this.missed] = [now, MANY / 2];
    } else if (this.stride > 1 && this.missed < 0.08 && now - this.since > this.hold && this.usual + HAND_OVER < 0.95 * (this.stride - 1) * this.screen) {
      this.stride--;
      [this.since, this.missed] = [now, MANY / 2];
    }
  }
  began(now: number): void {
    this.begun = now;
  }
  /** (A little longer one is believed at once, a single long one hardly: something else held it up.) */
  ended(now: number): void {
    const ms = now - this.begun;
    this.slow = ms > this.took * 1.5 + 2 ? this.slow + 1 : 0;
    this.usual += (ms - this.usual) * (this.slow === 1 ? 0.05 : 0.2);
    this.took += (ms - this.took) * (this.slow === 1 ? 0.05 : ms > this.took ? 0.5 : 0.1);
  }
  /** How long before the screen wants it a picture begins: in the middle of the time there is, so that a longer one is not late nor a shorter one a turn too early. */
  private lead(every: number): number {
    const needs = this.took + HAND_OVER;
    return needs + Math.max(0, Math.min(this.screen, every * this.screen - needs)) / 2;
  }
  /** When a picture that is asked for now may begin: in time for one of the screen's, and never two for the same one. `goes`: the view does, at every one. */
  next(now: number, goes = false): number {
    this.goes = goes;
    const from = Math.max(now, this.begun + ((goes ? this.stride : 1) - 0.4) * this.screen);
    // (After a rest there is nothing to be in time with, and a hand waits.)
    if (now - this.begun > 6 * this.screen || !this.shown) return Math.max(now, this.begun + this.screen);
    const at = this.shown - this.lead(goes ? this.stride : this.every);
    return at + Math.ceil((from - at) / this.screen - LATE) * this.screen;
  }
  /** When what moves by itself, and wants a picture `wait` ms after the last one began, asks again: just when that one may begin. */
  due(wait: number): number {
    return this.next(this.begun + Math.max(0, wait - 0.5 * this.screen));
  }
  /** How often that is, from what a picture usually takes: at most `fps`, with at most `share` of the card's time down to 30 a second, and never oftener than there is time for. */
  settle(now: number, fps: number, share: number): number {
    const { screen, usual: took } = this;
    const least = Math.max(1, Math.round(1000 / fps / screen));
    const thirty = Math.max(least, Math.round(1000 / 30 / screen));
    const of = (ms: number): number => Math.max(least, Math.min(thirty, Math.ceil(ms / (share * screen))), Math.ceil((ms + HAND_OVER + Math.max(0, ms - LONG) * REST) / screen));
    const need = of(took);
    if (need >= this.every || this.every < least) this.low = Infinity;
    if (need <= this.every) this.high = Infinity;
    if (need > this.every && this.every >= least && need - this.every < 2) {
      if (this.high === Infinity) this.high = now;
      if (now - this.high > (this.every >= thirty ? 4 * AGAIN : AGAIN)) [this.every, this.high] = [need, Infinity];
    } else if (need > this.every || this.every < least) this.every = need;
    else if (of(took / SURE) < this.every) {
      // (It stays quicker only if it surely can: a pace that comes and goes is what one sees.)
      if (this.low === Infinity) this.low = now;
      if (now - this.low > (this.every > thirty ? BACK : FOR)) [this.every, this.low] = [of(took / SURE), Infinity];
    } else this.low = Infinity;
    return this.every * screen;
  }
}
