// What stands round one out of doors, low in the window, in the sky's own light, in depths of air (land/): a town
// of men, orcs, elves or hobbits, woods, a water and what is under it, mountains, open land.
//
// Which land a place has: land/which.ts. How each is made: notes/lab/weather-night.md, W12. Where the zone one is in has pictures of its
// own those stand there instead: land/zoned.ts, notes/lab/scenery-zones.md.

import { type Draw, type Name, type Pass, SLOW } from '../pass';
import type { SkyState } from '../state';
import { Air, LANDS, type LandName, type Look } from './land/air';
import { Deep } from './land/deep';
import { Lay } from './land/place';
import type { Which } from './land/which';
import { Woods } from './land/woods';
import { Zoned } from './land/zoned';

/** Smoke, mist and boughs: pictures a second. */
const MIST = 15;
const SEEN = 0.004;

export class Ground implements Pass {
  readonly id = 'ground';
  private readonly air = new Air();
  /** The lands one stands in: Mirkwood, the light wood; under water. */
  private readonly woods = new Woods();
  private readonly deep = new Deep();
  private readonly zoned = new Zoned(this.air, this.woods);
  private readonly where = new Lay();

  /** How much there is of each of today's lands. (Times how far the switch has turned, also for the one that a roof does not take.) */
  private much(s: SkyState): Record<Which, number> {
    const l = this.zoned.left(s);
    if (s.lands < 1) for (const k of Object.keys(l) as Which[]) l[k] *= s.lands;
    return l;
  }

  wants(s: SkyState): number {
    const l = this.much(s);
    if (this.zoned.busy && s.out > SEEN) return 45;
    if (!(this.zoned.here && s.out > SEEN) && !Object.values(l).some((k) => k > SEEN)) return 0;
    // (While a land is drawn part by part, close pictures: it is soon there.)
    if ((this.woods.making && Math.max(l.mirkwood, l.lightwood) > SEEN) || (this.deep.making && l.under > SEEN)) return 45;
    return Math.max(l.under > SEEN || l.water > SEEN || this.zoned.wet ? SLOW : MIST, this.where.fps);
  }
  event(s: SkyState, name: Name): void {
    if (name === 'jump') this.air.jump(s), this.woods.jump(), this.deep.jump(), this.zoned.jump();
  }
  step(s: SkyState, dt: number): void {
    this.air.step(s, dt);
    this.woods.step(s, dt);
    this.deep.step(s, dt);
    this.zoned.step(s, dt);
    this.where.step(s, dt, this.zoned.here || Object.values(this.much(s)).some((k) => k > SEEN));
  }
  back(d: Draw): void {
    const l = this.much(d.s);
    this.air.rest(l);
    // The farthest first, as they lie over each other while one goes over into another.
    for (const name of Object.keys(LANDS) as LandName[]) this.one(d, l, name, Math.min(LANDS[name].from, (LANDS[name] as Look).nightly ?? 1), (k) => this.air.land(d, name, k), (LANDS[name] as Look).above?.(d.s.geom.W, d.s.geom.H));
    this.one(d, l, 'mirkwood', 0, (mirk) => this.woods.back(d, { mirk, light: 0 }));
    this.one(d, l, 'lightwood', 0, (light) => this.woods.back(d, { mirk: 0, light }));
    this.one(d, l, 'under', 0, (k) => this.deep.back(d, k));
    this.zoned.back(d, this.where);
    this.air.done();
  }
  private one(d: Draw, l: Record<Which, number>, which: Which, top: number, draw: (k: number) => void, above: readonly (readonly [number, number])[] = []): void {
    if (l[which] > SEEN) this.where.one(d, which, top, above, () => draw(l[which]));
  }
}
