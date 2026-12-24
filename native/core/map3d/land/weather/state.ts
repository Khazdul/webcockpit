// What the land remembers of its weather: rain that comes over it from the
// wind's side and goes the same way, ground that grows wet and dries, snow
// that settles and thaws, lightning now and then in a storm. The light
// (../../light.ts) says what the weather is; this says what has come of it.
// Pure: the time and the chances are given.

import type { Light } from '../../light';

/** The way the wind goes: as in the weather behind the text (core/sky2/state.ts), to the left. */
export const WIND = [-0.97, -0.24] as const;

/** Seconds: a shower's edge over the picture; ground wet through, dry again; snow that covers, thaws, and goes in the rain. */
const SWEEP = 7;
const SOAK = 16;
const DRY = 95;
const SETTLE = 45;
const THAW = 80;
const WASH = 20;
/** Seconds between the storm's own flashes, and between any two. */
const FLASHES = [9, 26] as const;
const APART = 2.5;
/** A flash: two beats, then it dies away. Never more, for those whom flicker hurts. */
const BEATS = [[0, 1, 9], [0.22, 0.75, 6]] as const;
const FLASH = 0.9;

export const flashAt = (t: number): number => (t < 0 || t > FLASH ? 0 : BEATS.reduce((m, [at, much, fall]) => Math.max(m, t < at ? 0 : much * Math.min(1, (t - at) / 0.03) * Math.exp(-(t - at) * fall)), 0) * Math.min(1, (FLASH - t) / 0.2));

/** What falls: so much before the edge has come, so much behind it; `at` 0..1 is how far over the picture the edge is. */
export class Fall {
  from = 0;
  to = 0;
  at = 1;
  /** `wanted`: how much falls when it has come. */
  step(wanted: number, dt: number, atOnce: boolean): void {
    if (atOnce) [this.from, this.to, this.at] = [wanted, wanted, 1];
    else if (Math.abs(wanted - this.to) > 0.02) {
      // (The light glides to a new weather: a small change is taken in, not swept.)
      const small = this.at < 0.25 || (this.at < 1 && Math.abs(wanted - this.to) < 0.4);
      if (!small) [this.from, this.at] = [this.now, 0];
      this.to = wanted;
    }
    this.at = Math.min(1, this.at + dt / SWEEP);
  }
  /** Over the whole picture. */
  get now(): number {
    return this.from + (this.to - this.from) * this.at;
  }
  /** Something of it is in the picture, or comes. */
  get any(): boolean {
    return Math.max(this.at < 1 ? this.from : 0, this.to) > 0.02;
  }
}

const towards = (x: number, to: number, dt: number, up: number, down: number): number => (x < to ? Math.min(to, x + dt / up) : Math.max(to, x - dt / down));

export class Weather {
  readonly rain = new Fall();
  readonly snow = new Fall();
  /** 0..1: the ground is wet, white. */
  wet = 0;
  lying = 0;
  /** The flash of now, 0..1, and where it stands: a turn (radians) and a distance (parts of the picture). */
  flash = 0;
  spot: readonly [number, number] = [0, 0];
  private fresh = true;
  private struck = 0;
  private since = Infinity;
  private next = 12;
  private drawn = '';

  constructor(private readonly chance: () => number = Math.random) {}

  /** `still`: as it is when it has been so for long. */
  step(l: Pick<Light, 'wet' | 'snow' | 'outside' | 'strikes'>, dt: number, still = false): void {
    const once = this.fresh || still;
    // Under a roof the game tells of no weather: what lies out there stays as it was.
    const out = l.outside > 0.6;
    this.rain.step(out ? l.wet : 0, dt, once || !out);
    this.snow.step(out ? l.snow : 0, dt, once || !out);
    if (out) {
      const [r, s] = [this.rain.now, this.snow.now];
      this.wet = once ? l.wet : towards(this.wet, r > 0.05 ? r : this.lying > 0.05 && s < 0.05 ? Math.max(this.wet, 0.45) : 0, dt, SOAK, DRY);
      this.lying = once ? l.snow : towards(this.lying, s > 0.05 ? 1 : 0, dt, SETTLE, r > 0.05 ? WASH : THAW);
    }
    if (this.fresh) this.struck = l.strikes;
    this.fresh = false;
    this.since += dt;
    this.next -= dt;
    const told = l.strikes !== this.struck;
    this.struck = l.strikes;
    const storm = out && this.rain.now > 0.9;
    if ((told && out) || (storm && this.next <= 0)) this.strike();
    else if (!storm) this.next = Math.max(this.next, 4);
    this.flash = still ? this.flash : flashAt(this.since);
  }
  private strike(): void {
    if (this.since < APART) return;
    this.since = 0;
    this.next = FLASHES[0] + (FLASHES[1] - FLASHES[0]) * this.chance();
    this.spot = [this.chance() * 2 * Math.PI, 0.25 + 0.55 * this.chance()];
  }
  /** Something falls, or is on its way over the picture. */
  get airy(): boolean {
    return this.rain.any || this.snow.any;
  }
  /** Ms until the land has to be drawn again for this: often in a flash, now and then while it grows wet or white. */
  get wait(): number {
    if (this.since < FLASH) return 33;
    if (this.rain.now > 0.9) return Math.min(this.settling, Math.max(33, this.next * 1000));
    return this.settling;
  }
  private get settling(): number {
    const now = `${this.wet.toFixed(4)}|${this.lying.toFixed(4)}`;
    const same = now === this.drawn;
    this.drawn = now;
    return same && this.rain.at === 1 && this.snow.at === 1 ? Infinity : 250;
  }
}
