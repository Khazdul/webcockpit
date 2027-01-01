// The compass of the map in 3D: a small coin in the lower right corner that leans as the map does, and, under the
// mouse, the rose it opens into (views/map-compass.ts). Where things are, CSS px, for both threads: the map's draws the
// coin, the core's the rose, and takes the presses. Pure.

import type { Rect } from '../ui/svg';
import type { Facing } from './camera';

export interface Round {
  x: number;
  y: number;
  r: number;
}
/** The coin: its middle and half its side. `up`: so much higher, over what lies in the corner. */
export const compassBox = (w: number, h: number, up = 0): Round => ({ x: w - 27, y: h - 27 - up, r: 17 });

const GAP = 7;
/** How much higher the coin must be for what lies there; it stays at the bottom when there is no room above it. */
export function compassUp(w: number, h: number, taken: readonly (Rect | null)[]): number {
  const c = compassBox(w, h);
  let y = c.y;
  for (const t of taken.filter((q): q is Rect => !!q).sort((a, b) => b.y - a.y)) {
    if (c.x + c.r + GAP > t.x && c.x - c.r - GAP < t.x + t.w && y + c.r + GAP > t.y && y - c.r - GAP < t.y + t.h) y = Math.floor(t.y - GAP - c.r);
  }
  return y < c.r + 6 ? 0 : c.y - y;
}

/** From the rose to the pane's edges. */
const EDGE = 6;
/** The rose with letters of `em` px, wholly in the pane; null: it would be too small to hit. */
export function roseBox(w: number, h: number, em: number, up = 0): Round | null {
  const r = Math.floor(Math.min(Math.max(48, Math.min(64, 3.9 * em)), (w - 2 * EDGE) / 2, (h - 2 * EDGE) / 2));
  if (r < 34) return null;
  const c = compassBox(w, h, up);
  // (Its edge is a little outside the coin's, but never outside the pane.)
  return { x: Math.max(EDGE + r, Math.min(w - EDGE - r, c.x)), y: Math.max(EDGE + r, Math.min(h - EDGE - r, c.y + c.r + 2 - r)), r };
}

export type Way = 'n' | 'e' | 's' | 'w' | 'top';
export const HEADINGS: Readonly<Record<Exclude<Way, 'top'>, number>> = { n: 0, e: 90, s: 180, w: 270 };
/** Its five places, by the rose's own size. */
export const PLACES: Readonly<Record<Way, readonly [x: number, y: number, r: number]>> = {
  n: [0, -0.7, 0.235], e: [0.7, 0, 0.235], s: [0, 0.7, 0.235], w: [-0.7, 0, 0.235], top: [0, 0, 0.37],
};
export const onRound = (c: Round, x: number, y: number, more = 0): boolean => Math.hypot(x - c.x, y - c.y) <= c.r + more;
/** What is lit: the way that is up, when it is one of the four, and TOP. */
export const litAt = (f: Readonly<Facing>): readonly Way[] => [...(Object.keys(HEADINGS) as (keyof typeof HEADINGS)[]).filter((k) => HEADINGS[k] === f.heading), ...(f.top ? ['top' as const] : [])];
/** What a press on that place makes of it. */
export const turnedTo = (f: Readonly<Facing>, way: Way): Facing => (way === 'top' ? { heading: f.heading, top: !f.top } : { heading: HEADINGS[way], top: f.top });
