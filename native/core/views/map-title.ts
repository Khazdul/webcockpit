// "Entering Moria", over the map for a moment: when the character has come
// into a place with a map of its own (core/map3d/areas.ts) and stays there.

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Settings } from '../../../src/settings/types';
import { type Sides, placeName } from '../map-apart';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { enterTitle, mapTitle } from '../ui/map-title';
import { ADVANCE } from '../ui/map-card';
import type { Rect } from '../ui/svg';
import { cardInkOf } from './map-finder';

/** So long inside before it comes; it comes in so long, stands, and goes in so long; ms. */
const WAIT = 500;
const COMES = 1200;
const STANDS = 3000;
const GOES = 1500;
const STEP = 32;
/** When they are off again it still stands so long (back at once, it has not stirred), and goes in so long. */
const STAYS = 700;
const LEAVES = 600;
/** The name of a map that is being made comes in so long. */
const SOFT = 500;
/** From the top, and what it keeps from other things there, px. */
const TOP = 8;
const GAP = 8;

const ease = (t: number): number => ((q) => q * q * (3 - 2 * q))(Math.min(1, Math.max(0, t)));
/** When `ease` is so much. */
const easeAt = (y: number): number => 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, y))) / 3);
/** How much of it is seen `t` ms after the step. */
export const titleAt = (t: number): number => ease(Math.min((t - WAIT) / COMES, (WAIT + COMES + STANDS + GOES - t) / GOES));

/** Its place, `w` x `h`, on a map so wide: at the top in the middle, under what lies there already (px). */
export function titleBox(W: number, top: number, w: number, h: number, taken: readonly (Rect | null)[]): Rect {
  const r = { x: Math.round((W - w) / 2), y: Math.round(top + TOP), w, h };
  for (const q of taken.filter((t): t is Rect => !!t && t.w > 0).sort((a, b) => a.y - b.y)) {
    if (r.x < q.x + q.w + GAP && q.x < r.x + w + GAP && r.y < q.y + q.h + GAP && q.y < r.y + h + GAP) r.y = Math.round(q.y + q.h + GAP);
  }
  return r;
}

export interface TitleAt {
  /** The map, logical px; `top`: so much of it is the pane's own. */
  w: number;
  h: number;
  top: number;
  /** What lies at its top. */
  taken: readonly (Rect | null)[];
  /** Nothing lies over the map that it would cover. */
  free: boolean;
}

export class MapTitle {
  private readonly parts = new Parts();
  private now: { place: string; name: string; at: number; /** They were off again then. */ left?: number } | null = null;
  /** Where it stands: it keeps its place while it is seen, whatever slides by. */
  private stands: { key: string; box: Rect } | null = null;
  /** The map of a place that is looked at from afar is still being made: its name stands in the dark (`since`, and till when). */
  private made: { name: string; since: number; till: number } | null = null;
  /** The names of the map have been told to give way. */
  private clears = '';
  constructor(private readonly env: { now(): number; wake(ms: number): void; fights(): boolean; /** The map's own names give way there (null: nowhere). */ clear(at: Rect | null): void }) {}

  /** The map of `place` is shown (null: of none); `title`: the character has come in there. Every time, but what is still up only stays: who goes back and forth over a gate sees it stand. */
  entered(place: string | null, name: string, title: boolean): void {
    const at = this.env.now();
    if (!title || place === null) return this.leave();
    const { now } = this;
    const seen = now?.place === place ? this.seen(at) : 0;
    const falls = !!now && (at - now.at > WAIT + COMES + STANDS || (now.left !== undefined && at - now.left > STAYS));
    if (now && seen > 0 && !falls) now.left = undefined;
    // (On its way out it comes back from what is left of it.)
    else this.now = { place, name, at: seen > 0 ? at - WAIT - COMES * easeAt(seen) : at };
  }
  /** What of it is over the map. */
  get box(): Rect | null {
    return this.now && this.stands ? this.stands.box : null;
  }
  private seen(at: number): number {
    const { now } = this;
    return now ? titleAt(at - now.at) * (now.left === undefined ? 1 : 1 - ease((at - now.left - STAYS) / LEAVES)) : 0;
  }

  /** What the thread says of the maps: the title is gone when the character is, and what is being made has its name. */
  sides(s: Readonly<Sides>): void {
    const at = this.env.now();
    if (this.now && (s.making || s.owns !== this.now.place)) this.leave();
    // (They have gone nowhere, and look at another map: over that it has nothing to say.)
    else if (this.now?.left !== undefined) this.now.left = Math.min(this.now.left, at - STAYS);
    const name = s.making && s.owns !== s.making ? placeName(s.making) : '';
    if (name) this.made = { name, since: this.made?.name === name && this.made.till > at ? this.made.since : at, till: Infinity };
    else if (this.made) this.made.till = Math.min(this.made.till, at);
  }
  /** Softly, if it is seen. */
  private leave(): void {
    const { now } = this;
    if (!now || now.left !== undefined) return;
    const at = this.env.now();
    if (this.seen(at) > 0) now.left = at;
    else this.now = null;
  }

  render(s: Scene, to: TitleAt, t: PaneTheme, st: Readonly<Settings>): void {
    const { now } = this;
    const { w, h, free } = to;
    if (now) {
      const at = this.env.now();
      const gone = at - now.at;
      const off = now.left === undefined ? 0 : (at - now.left - STAYS) / LEAVES;
      if (gone >= WAIT + COMES + STANDS + GOES || off >= 1 || !free || this.env.fights()) this.now = null;
      else {
        const box = this.write(s, to, t, st, now.name, true, this.seen(at));
        // (The names go before it comes, and come again as it goes.)
        this.clear(gone < WAIT + COMES + STANDS && off <= 0 ? box : null);
        const still = gone >= WAIT + COMES && gone < WAIT + COMES + STANDS && off <= 0;
        this.env.wake(gone < WAIT ? WAIT - gone : still ? Math.max(STEP, Math.min(WAIT + COMES + STANDS - gone, now.left === undefined ? Infinity : now.left + STAYS - at)) : STEP);
      }
    }
    if (!this.now) this.stands = null;
    if (!this.now) this.clear(null);
    const { made } = this;
    if (made) {
      const at = this.env.now();
      const seen = Math.min(1, Math.max(0, (at - made.since - LEAVES) / SOFT)) * Math.max(0, 1 - Math.max(0, at - made.till) / LEAVES);
      if (at >= made.till && seen === 0) this.made = null;
      else {
        if (free) this.write(s, to, t, st, made.name, false, seen);
        if (seen < 1) this.env.wake(STEP);
      }
    }
    this.parts.sweep();
  }
  private write(s: Scene, to: TitleAt, t: PaneTheme, st: Readonly<Settings>, name: string, enters: boolean, seen: number): Rect {
    const { w, h } = to;
    const em = Math.min((0.88 * s.cell.w) / ADVANCE, w / 20);
    const svg = this.parts.get(enters ? 'title' : 'name', `${name}|${Math.round(w)}|${em}|${s.cell.dpr}`, () => (enters ? enterTitle : mapTitle)(cardInkOf(s, st, t, em), name, 0.8 * w));
    const { area } = svg.svg;
    // (Without its air.)
    const size = { w: area.w + 2 * area.x, h: area.h + 2 * area.y };
    const key = `${name}|${Math.round(w)}|${Math.round(h)}|${em}|${to.top}`;
    if (enters && this.stands?.key !== key) this.stands = { key, box: titleBox(w, to.top, size.w, size.h, to.taken) };
    const at = enters ? this.stands!.box : { x: Math.round((w - size.w) / 2), y: Math.round(0.16 * h), ...size };
    if (seen > 0) s.above.push({ ...svg, at: { x: at.x, y: at.y }, fade: seen });
    return at;
  }
  private clear(at: Rect | null): void {
    const key = JSON.stringify(at);
    if (key === this.clears || (!at && !this.clears)) return;
    this.clears = at ? key : '';
    this.env.clear(at);
  }
}
