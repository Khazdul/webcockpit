// Where a small thing can be without standing before anything one plays by:
// what is written in the panes and the map (cockpit.ts `words`), and how far
// the game's own lines reach (reach.ts). Pure.

import type { SkyState } from './state';
import { lerp } from '../../../src/weather/worker/env';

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

/** Narrower than this, px, there is no strip of free sky to speak of. */
const STRIP = 40;
/**
 * Where the open sky is, px: from the dark by the text to the dock, however narrow that is. Without a dock, or with one that
 * leaves no sky at all, to the window's edge: then it is seen through the half-clear panes. What is far away and rare is shown
 * there; `spot` keeps it off the map.
 */
export function openSky(s: SkyState): readonly [number, number] {
  const { W, panes } = s.geom;
  const dock = panes.filter((p) => !p.floating && p.x > W * 0.4 && p.y < s.geom.H * 0.3).reduce((x, p) => Math.min(x, p.x), W);
  // (Beside the lines that are there now, if they leave room.)
  const least = Math.max(W * 0.5, s.band * 0.82);
  const from = Math.min(Math.max(least, s.reach.far(s.geom.H * 0.2) + 60), Math.max(least, dock - 260));
  return dock - from >= STRIP ? [from, dock] : [from, W];
}
/** A place in the open sky, px, so far along it (0 to 1) and at that height, or the nearest to that where no map hides it (`r` px around); null: it hides all of it. */
export function spot(s: SkyState, u: number, y: number, r = 0): readonly [number, number] | null {
  const { H, panes } = s.geom;
  const [from, to] = openSky(s);
  const maps = panes.filter((p) => p.id === 'map');
  let best: readonly [number, number] | null = null;
  let least = Infinity;
  for (let i = 0; i <= 20; i++) for (let k = 0; k <= 20; k++) {
    // (Its own place first; then all over the sky, over the land.)
    const [x, h] = [i ? lerp(from, to, (i - 0.5) / 20) : lerp(from, to, u), k ? H * (0.05 + 0.0205 * k) : y];
    const d = Math.hypot(x - lerp(from, to, u), h - y);
    if (d < least && !maps.some((p) => x > p.x - r && x < p.x + p.w + r && h > p.y - r && h < p.y + p.h + r)) [best, least] = [[x, h], d];
  }
  return best;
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
