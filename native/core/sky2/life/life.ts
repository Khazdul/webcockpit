// What all the living things share: the plan of what comes when (plan.ts),
// told where and when it is. It stands first among the passes and draws
// nothing; the others ask it in their `step`.

import { prepared } from '../gl';
import type { Name, Pass } from '../pass';
import type { SkyState } from '../state';
import { clamp, sst } from '../../../../src/weather/worker/env';
import { type LifeWord, Plan, type Seen, isLife } from './plan';
import { type Year, shower, within, yearOf } from './world';

/** Real seconds: MUME's hour is a minute. */
const DAWN_S = [-70, -25, 100, 200] as const;
const DUSK_S = [-45, -10, 130, 230] as const;

export class Life implements Pass {
  readonly id = 'life';
  readonly plan = new Plan();
  year: Year = yearOf({ area: '', name: '', epoch: 0 }, 0);
  /** 0 to 1: the first of the day, the first of the night. */
  dawn = 0;
  dusk = 0;
  private yearAt = -1e9;

  /** `glimpse`: lets the sun's rays out (passes/rays.ts), for the dust in them. */
  constructor(private readonly glimpse: (s: SkyState) => void) {}

  has(w: LifeWord): boolean {
    return this.plan.due.has(w);
  }
  event(_s: SkyState, name: Name): void {
    if (isLife(name)) this.plan.ask(name);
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
    // (What is asked for waits until all of it can be drawn: gl.ts `Later`.)
    if (prepared()) this.plan.step(dt, () => this.see(s));
    else this.plan.due.clear();
    if (this.has('dust')) this.glimpse(s);
  }
  wants(): number {
    return 0;
  }

  private see(s: SkyState): Seen {
    const { mix: m, world: w } = s;
    const night = clamp(s.dark + s.moonlit, 0, 1);
    return {
      out: s.out * (1 - s.spell), day: s.day, night, dawn: this.dawn, dusk: this.dusk,
      clear: (1 - sst(0.25, 0.7, s.cover)) * (1 - m.fog), clouds: sst(0.3, 0.6, s.cover), rain: clamp(m.rain + m.heavy, 0, 1), snow: clamp(m.snow, 0, 1), fog: m.fog,
      moon: s.moon.show * s.moon.phase, place: s.placeTo, year: this.year,
      north: within(w, 'north'), dragon: within(w, 'dragon'), shire: within(w, 'shire'), shadow: within(w, 'shadow'), eagles: within(w, 'eagles'), swans: within(w, 'swans'),
      shower: shower(this.year.day), ledge: ledges(s).length > 0,
    };
  }
}

/** Where the open sky is, px: from the dark by the text to the dock, or to the window's edge. What is far away and rare is shown there. */
export function openSky(s: SkyState): readonly [number, number] {
  const { W, panes } = s.geom;
  const dock = panes.filter((p) => !p.floating && p.x > W * 0.4 && p.y < s.geom.H * 0.3).reduce((x, p) => Math.min(x, p.x), W);
  // (Beside the lines that are there now, if they leave room.)
  const least = Math.max(W * 0.5, s.band * 0.82);
  const from = Math.min(Math.max(least, s.reach.at(s.geom.H * 0.2) + 60), Math.max(least, dock - 260));
  return dock - from > 170 ? [from, dock] : [from, W];
}

/** An edge that something can sit on or hang from: a pane's top, with room over it. */
export interface Ledge {
  x: number;
  y: number;
  w: number;
  /** Its iron's thickness, px (a line in a dock: 1). */
  b: number;
  floating: boolean;
  /** The hood hangs here: from, to. */
  hood: readonly [number, number] | null;
}
const ROOM = 46;
let of: { laid: number; geom: unknown; list: Ledge[] } = { laid: -1, geom: null, list: [] };
export function ledges(s: SkyState): readonly Ledge[] {
  const { geom } = s;
  if (of.geom === geom) return of.list;
  const list: Ledge[] = [];
  for (const p of geom.panes) {
    if (p.rims || p.y < ROOM || p.w < 120 || p.y > geom.protect.fadeTop - 20) continue;
    // (One that lies over it hides the edge.)
    if (geom.panes.some((q) => q !== p && !q.rims && q.floating && q.z > p.z && q.x < p.x + p.w && q.x + q.w > p.x && q.y < p.y && q.y + q.h > p.y)) continue;
    list.push({ x: p.x, y: p.y, w: p.w, b: Math.max(1, p.border), floating: p.floating, hood: p.plate ? [p.plate.x, p.plate.x + p.plate.w] : null });
  }
  of = { laid: s.laid, geom, list };
  return list;
}
