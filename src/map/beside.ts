// Where the box of a room stands: beside the room on the map, never over it,
// and over what matters least. Both clients place it so (the app:
// native/core/views/map-box.ts; the web: src/panes/room-box.ts). Pure.

import type { Rect } from './view';

/** What it does not show of itself matters so much (the map it covers is 1). */
const HIDDEN = 0.5;
/** What it does last of all: lie over the player's token. */
const LAST = 1e7;
/** (So much of its square may: the token stands at the upper end of it.) */
export const SLIVER = 0.25;

export type Side = 'right' | 'left' | 'below' | 'above';
const SIDES: readonly Side[] = ['right', 'left', 'below', 'above'];
export const within = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Where a box of `w` x `h` stands beside `room` in `free`: on the side it is on (`keep`; `up`: how far its top is over the room's middle) while there is room, else where it covers what matters least (`cost`); null: nowhere. Over or under the room it may be lower than `h`, but not than `low`: its text rolls. */
export function beside(room: Rect, w: number, h: number, free: Rect, gap: number, keep?: { side: Side | null; up: number } | null, cost: (at: Rect) => number = () => 0, low = h): { side: Side; x: number; y: number; h: number; up: number } | null {
  if (w > free.w) return null;
  const [right, foot] = [free.x + free.w - w, free.y + free.h - h];
  const under = Math.min(h, free.y + free.h - (room.y + room.h + gap));
  const over = Math.min(h, room.y - gap - free.y);
  const across = within(room.x + room.w / 2 - w / 2, free.x, right);
  // (Beside it, it keeps its height when it grows by a row: a button stays under the pointer.)
  const up = keep?.side ? keep.up : 0.3 * h;
  const down = within(room.y + room.h / 2 - up, free.y, foot);
  const at = { right: [room.x + room.w + gap, down, h], left: [room.x - gap - w, down, h], below: [across, room.y + room.h + gap, under], above: [across, room.y - gap - over, over] } as const;
  const fits = SIDES.flatMap((side) => {
    const [x, y, high] = at[side];
    return high >= Math.min(low, h) && x >= free.x - 0.5 && x <= right + 0.5 && y >= free.y - 0.5 && y + high <= free.y + free.h + 0.5 ? [{ side, x, y, h: high, up }] : [];
  });
  return fits.find((p) => p.side === keep?.side) ?? fits.map((p) => ({ p, c: cost({ x: p.x, y: p.y, w, h: p.h }) + (HIDDEN * (h - p.h) * w) })).sort((a, b) => a.c - b.c)[0]?.p ?? null;
}

/** So much of `b` lies under `a`, px². */
export const covers = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** How much of `b` lies under `a`, 0..1. */
export const hidden = (a: Rect, b: Rect): number => covers(a, b) / Math.max(1, b.w * b.h);
/** What a place costs: over the player's token (`you`) last of all, then over the `map` and what else there is to be seen (`mind`: how much it matters, the map being 1). */
export const costOf = (you: Rect | null, map: Rect, mind: readonly (readonly [Rect, number])[] = []) => (at: Rect): number =>
  (you ? LAST * Math.max(0, hidden(at, you) - SLIVER) : 0) + covers(at, map) + mind.reduce((n, [r, much]) => n + much * covers(at, r), 0);
