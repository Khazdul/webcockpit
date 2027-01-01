// What the lights and the living things share: the plan of what comes when
// (plan.ts), told where and when it is. It stands first among the passes and draws
// nothing; the others ask it in their `step`.

import { prepared } from './gl';
import type { Name, Pass } from './pass';
import type { SkyState } from './state';
import { clamp, sst } from '../../../src/weather/worker/env';
import { seats } from './clear';
import { type LifeWord, Plan, isLife } from './plan';
import type { Seen } from './thing';
import { type Year, within, yearOf } from './world';

/** Real seconds: MUME's hour is a minute. */
const DAWN_S = [-70, -25, 100, 200] as const;
const DUSK_S = [-45, -10, 130, 230] as const;

export class Planner implements Pass {
  readonly id = 'planner';
  readonly plan = new Plan();
  year: Year = yearOf({ area: '', name: '', epoch: 0 }, 0);
  /** 0 to 1: the first of the day, the first of the night. */
  dawn = 0;
  dusk = 0;
  /** Lines of the game lately. */
  private stir = 0;
  private yearAt = -1e9;

  has(w: LifeWord): boolean {
    return this.plan.due.has(w);
  }
  event(s: SkyState, name: Name, data?: unknown): void {
    if (name === 'text') {
      this.stir += Number(data) || 1;
      // (Much is going on: what sits about in the trees rises.)
      if (this.stir > 45 && s.out > 0.5 && s.day > 0.5 && s.mix.rain + s.mix.snow < 0.3) {
        this.stir = 0;
        this.plan.after('crows', 0.35, 900);
      }
    }
    if (isLife(name)) this.told(s), this.plan.ask(name);
  }
  private told(s: SkyState): void {
    [this.plan.only, this.plan.sky, this.plan.living] = [s.only, s.shows.weather, s.shows.life];
  }
  step(s: SkyState, dt: number): void {
    const wall = s.date();
    if (Math.abs(wall - this.yearAt) > 5000 || s.world.month !== undefined) [this.year, this.yearAt] = [yearOf(s.world, wall), wall];
    const near = (atMs: number, r: readonly [number, number, number, number]): number => {
      const t = (wall - atMs) / 1000;
      return atMs < 0 ? 0 : sst(r[0], r[1], t) * (1 - sst(r[2], r[3], t));
    };
    this.dawn = Math.max(near(s.settled.dayAt, DAWN_S), s.turn?.kind === 'rise' ? sst(0.1, 0.6, s.turn.p) : 0);
    this.dusk = Math.max(near(s.settled.nightAt, DUSK_S), s.turn?.kind === 'set' ? sst(0.5, 0.9, s.turn.p) : 0);
    this.stir *= Math.exp(-dt / 6);
    // (What is asked for waits until all of it can be drawn: gl.ts `Later`.)
    this.told(s);
    if (prepared() && (s.shows.weather || s.shows.life)) this.plan.step(dt, () => this.see(s));
    else this.plan.due.clear();
  }
  wants(): number {
    return 0;
  }

  private see(s: SkyState): Seen {
    const { mix: m, world: w } = s;
    const night = clamp(s.dark + s.moonlit, 0, 1);
    return {
      out: s.out * (1 - s.spell), day: s.day, night, dawn: this.dawn, dusk: this.dusk,
      clear: (1 - sst(0.25, 0.7, s.cover)) * (1 - m.fog), clouds: sst(0.3, 0.6, s.cover), /* deck: the rain that is on its way counts too */ rain: clamp(s.director.mix.rain + s.director.mix.heavy, 0, 1), snow: clamp(s.director.mix.snow, 0, 1), fog: m.fog,
      moon: s.moon.show * s.moon.phase, place: s.placeTo, year: this.year,
      north: within(w, 'north'), eagles: within(w, 'eagles'), coast: within(w, 'coast'), evil: within(w, 'evil') || s.look.foul > 0.5, webs: within(w, 'webs') || s.look.web > 0.4, ledge: seats(s, 26, 50, 20).length > 0,
    };
  }
}
