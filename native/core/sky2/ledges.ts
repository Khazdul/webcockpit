// Where rain strikes and snow lies: the upper edges of the panes, without what
// a pane before them hides, and the docks' sides. Pure.

import type { PaneGeom } from '../../../src/weather/protocol';

export interface Ledge {
  /** The pane's, with its place among the pane's own: the same after a move. */
  id: string;
  x0: number;
  x1: number;
  y: number;
}
/** A dock's long side: x of its outer edge, outwards to the left (-1) or right (1). */
export interface Side {
  id: string;
  x: number;
  y0: number;
  y1: number;
  out: -1 | 1;
}

/** Less room above than this: nothing lies there (the window's own upper edge). */
const ROOM = 10;
/** Shorter ones are left out. */
const LEAST = 24;

export function ledges(rims: readonly PaneGeom[]): Ledge[] {
  const all: Ledge[] = [];
  const over = (p: PaneGeom, q: PaneGeom): boolean => q !== p && q.floating && (!p.floating || q.z > p.z);
  for (const p of rims) {
    if (p.y < ROOM) continue;
    // (The corners are round: nothing lies on them.)
    let spans: [number, number][] = p.rims ? p.rims.filter((r) => r.side === 't').map((r) => [r.a0, r.a1]) : [[p.x + 3, p.x + p.w - 3]];
    for (const q of rims) {
      if (!over(p, q) || q.y > p.y || q.y + q.h < p.y - 2) continue;
      spans = spans.flatMap(([a, b]) => [[a, Math.min(b, q.x)], [Math.max(a, q.x + q.w), b]] as [number, number][]).filter(([a, b]) => b > a);
    }
    spans.filter(([a, b]) => b - a >= LEAST).forEach(([x0, x1], i) => all.push({ id: `${p.id} ${i}`, x0, x1, y: p.y }));
  }
  return all;
}
export function sides(rims: readonly PaneGeom[]): Side[] {
  return rims.flatMap((p) => (p.rims ?? []).flatMap((r, i): Side[] => (r.side === 'l' ? [{ id: `${p.id} ${i}`, x: p.x, y0: r.a0, y1: r.a1, out: -1 }] : r.side === 'r' ? [{ id: `${p.id} ${i}`, x: p.x + p.w, y0: r.a0, y1: r.a1, out: 1 }] : [])));
}
