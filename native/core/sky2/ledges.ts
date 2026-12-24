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

/** `q` lies before `p`. */
const before = (p: PaneGeom, q: PaneGeom): boolean => q !== p && q.floating && (!p.floating || q.z > p.z);
/** What of an edge of `p` is seen: from `a` to `b`, `at` across (`down`: it goes downwards), without what lies before it. */
export function seen(p: PaneGeom, a: number, b: number, at: number, down: boolean, all: readonly PaneGeom[]): [number, number][] {
  let spans: [number, number][] = [[a, b]];
  for (const q of all) {
    if (!before(p, q)) continue;
    const [c0, c1, l0, l1] = down ? [q.x, q.x + q.w, q.y, q.y + q.h] : [q.y, q.y + q.h, q.x, q.x + q.w];
    if (at < c0 || at > c1) continue;
    spans = spans.flatMap(([s, e]) => [[s, Math.min(e, l0)], [Math.max(s, l1), e]] as [number, number][]).filter(([s, e]) => e > s);
  }
  return spans;
}

export function ledges(rims: readonly PaneGeom[]): Ledge[] {
  const all: Ledge[] = [];
  for (const p of rims) {
    if (p.y < ROOM) continue;
    // (The corners are round: nothing lies on them.)
    const whole: [number, number][] = p.rims ? p.rims.filter((r) => r.side === 't').map((r) => [r.a0, r.a1]) : [[p.x + 3, p.x + p.w - 3]];
    whole.flatMap(([a, b]) => seen(p, a, b, p.y, false, rims)).filter(([a, b]) => b - a >= LEAST).forEach(([x0, x1], i) => all.push({ id: `${p.id} ${i}`, x0, x1, y: p.y }));
  }
  return all;
}
export function sides(rims: readonly PaneGeom[]): Side[] {
  return rims.flatMap((p) =>
    (p.rims ?? []).flatMap((r, i): Side[] => {
      if (r.side !== 'l' && r.side !== 'r') return [];
      const [x, out] = r.side === 'l' ? [p.x, -1 as const] : [p.x + p.w, 1 as const];
      return seen(p, r.a0, r.a1, x, true, rims).map(([y0, y1], k) => ({ id: `${p.id} ${i} ${k}`, x, y0, y1, out }));
    }),
  );
}
