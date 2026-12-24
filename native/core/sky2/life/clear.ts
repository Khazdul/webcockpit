// Where a small thing can be without standing before anything one plays by:
// what is written in the panes and the map (cockpit.ts `words`), and how far
// the game's own lines reach (reach.ts). Pure.

import type { SkyState } from '../state';
import { type Ledge, ledges } from './life';

/** Nothing is written in this box, no map is in it, and no line of the game's comes near it. */
export function clear(s: SkyState, x0: number, y0: number, x1: number, y1: number): boolean {
  const { words, reach, geom } = s;
  for (let y = Math.max(0, y0); y <= y1; y += 14) if (y < geom.protect.solidTop && reach.at(y) > x0 - 14) return false;
  if (!words) return !geom.panes.some((p) => !p.rims && x0 < p.x + p.w && x1 > p.x && y0 < p.y + p.h && y1 > p.y + 1);
  for (let i = 0; i + 3 < words.length; i += 4) if (x0 < words[i + 2]! && x1 > words[i]! && y0 < words[i + 3]! && y1 > words[i + 1]!) return false;
  return true;
}

/** A stretch of an edge where the middle of something can stand. */
export interface Seat {
  ledge: Ledge;
  y: number;
  x0: number;
  x1: number;
}
/** The free stretches of the panes' upper edges for something that is `half` to each side and `tall`, px; at the least `long` px of them. */
export function seats(s: SkyState, half: number, tall: number, long = 0): Seat[] {
  const out: Seat[] = [];
  const STEP = 10;
  for (const l of ledges(s)) {
    let from = NaN;
    const end = l.x + l.w - half;
    for (let x = Math.max(l.x + half + 4, s.geom.W * 0.44); ; x += STEP) {
      const ok = x <= end && !(l.hood && x + half > l.hood[0] - 4 && x - half < l.hood[1] + 4) && clear(s, x - half, l.y - tall, x + half, l.y - 1);
      if (ok) from = from === from ? from : x;
      else if (from === from) {
        if (x - STEP - from >= long) out.push({ ledge: l, y: l.y, x0: from, x1: x - STEP });
        from = NaN;
      }
      if (x > end) break;
    }
  }
  return out;
}
/** Still so where it sits. */
export const seated = (s: SkyState, a: Seat, x: number, half: number, tall: number): boolean =>
  ledges(s).some((l) => Math.abs(l.y - a.y) < 1 && x > l.x && x < l.x + l.w) && clear(s, x - half, a.y - tall, x + half, a.y - 1);

/** An iron that stands upright with open sky to its left: the dock's, or a float's. `y0` to `y1`: where nothing of the game's text comes near. */
export interface Wall {
  x: number;
  b: number;
  y0: number;
  y1: number;
}
export function wall(s: SkyState, out = 26): Wall | null {
  const { geom } = s;
  const p = geom.panes.find((q) => q.rims?.some((r) => r.side === 'l') && q.x > geom.W * 0.4) ?? geom.panes.find((q) => q.floating && q.border > 2 && q.x > geom.W * 0.46 && q.h > 160);
  if (!p) return null;
  let best: Wall | null = null;
  let from = NaN;
  const end = Math.min(p.y + p.h, geom.protect.fadeTop - 8);
  for (let y = Math.max(8, p.y + 8); ; y += 12) {
    const ok = y <= end && clear(s, p.x - out, y - 12, p.x - 1, y + 12);
    if (ok) from = from === from ? from : y;
    else if (from === from) {
      if (!best || y - 12 - from > best.y1 - best.y0) best = { x: p.x, b: Math.max(1, p.border), y0: from, y1: y - 12 };
      from = NaN;
    }
    if (y > end) break;
  }
  return best && best.y1 - best.y0 > 60 ? best : null;
}
