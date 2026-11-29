// Lit shapes on the iron band and the hood (owner items 45, 49; ADR 0091
// addendum: glass rim and nameplate; ADR 0123: the band and hood are iron).
// Whatever lights a frame line on the front layer (glints, the sun's faint
// lift, the lightning bands) keeps to the band: its rounded outer corners
// and the hood's rounded lower corners are followed in columns (rows on the
// sides) one device px wide, so no square corner shows outside the band. Only
// rects: no paths or clips on the GPU canvas (ADR 0091); the columns meet on
// whole device px, so an additive fill leaves no seam between them.
//
// A dock (ADR 0178, stage 82 part D) is a box whose outline is rim only
// along its `rims` (the stretches that face the game or the input row):
// square corners, no hood. `rimSpans`, `hasRim` and `onRim` answer "is
// this side rim, and where"; for a pane the whole side is.

import { RIM_R } from '../../panes/frame';
import type { PanePlate, RimSeg } from '../protocol';

/** A frame box (env.panes): the band's outer edge, its thickness, the hood; a dock's `rims`. */
export interface RimBox {
  x: number;
  y: number;
  w: number;
  h: number;
  border: number;
  plate?: Pick<PanePlate, 'x' | 'w' | 'y1' | 'r'>;
  /** A dock: only these stretches are rim (protocol `PaneGeom.rims`); absent, a pane's whole frame. */
  rims?: readonly RimSeg[];
}

export type RimSide = 't' | 'b' | 'l' | 'r';

/** True for a dock (it has `rims`), which has no hood, no rounded corners and casts no shadow yet. */
export const isDock = (p: { rims?: readonly RimSeg[] }): boolean => p.rims !== undefined;

/**
 * Calls `fn(a0, a1)` for every stretch of `side` that is rim, within the
 * box (x on t/b, y on l/r): a pane's whole side, a dock's `rims` on that
 * side. Returns how many there were.
 */
export function rimSpans(p: Pick<RimBox, 'x' | 'y' | 'w' | 'h' | 'rims'>, side: RimSide, fn?: (a0: number, a1: number) => void): number {
  const horiz = side === 't' || side === 'b';
  const lo = horiz ? p.x : p.y, hi = horiz ? p.x + p.w : p.y + p.h;
  if (!p.rims) {
    if (hi > lo) fn?.(lo, hi);
    return hi > lo ? 1 : 0;
  }
  let n = 0;
  for (const r of p.rims) {
    if (r.side !== side) continue;
    const a0 = Math.max(lo, r.a0), a1 = Math.min(hi, r.a1);
    if (a1 - a0 <= 1e-6) continue;
    fn?.(a0, a1);
    n++;
  }
  return n;
}

/** Whether `side` has any rim (a pane's always does). */
export const hasRim = (p: Pick<RimBox, 'x' | 'y' | 'w' | 'h' | 'rims'>, side: RimSide): boolean => rimSpans(p, side) > 0;

/** Whether the point `c` along `side` (x on t/b, y on l/r) lies on its rim, give or take `pad` px. A pane: always within the side. */
export function onRim(p: Pick<RimBox, 'x' | 'y' | 'w' | 'h' | 'rims'>, side: RimSide, c: number, pad = 0): boolean {
  const horiz = side === 't' || side === 'b';
  const lo = horiz ? p.x : p.y, hi = horiz ? p.x + p.w : p.y + p.h;
  if (!p.rims) return c >= lo - pad && c <= hi + pad;
  for (const r of p.rims) if (r.side === side && c >= Math.max(lo, r.a0) - pad && c <= Math.min(hi, r.a1) + pad) return true;
  return false;
}

/** How far in from the box edge the rounded outer edge lies, `u` px along the line from the corner (0 ≤ u ≤ R). */
function cornerDepth(R: number, u: number): number {
  const v = R - Math.min(R, Math.max(0, u));
  return R - Math.sqrt(Math.max(0, R * R - v * v));
}

/**
 * Pushes (x, y, w, h) rects onto `out` covering the stretch `[a0, a1]` (x
 * on t/b, y on l/r) of the rim's `side`, `th` px deep from its outer edge
 * (no deeper than the rim), the rounded outer corners (frame.ts RIM_R)
 * followed in device-px columns. A dock: only where `side` is rim, square
 * cornered.
 */
export function rimRects(out: number[], p: RimBox, side: RimSide, a0: number, a1: number, th: number, dpr: number): void {
  if (p.rims) {
    if (th <= 0) return;
    const dep = Math.min(th, Math.max(th, p.border));
    rimSpans(p, side, (r0, r1) => {
      const s0 = Math.max(a0, r0), s1 = Math.min(a1, r1);
      if (s1 - s0 <= 1e-6) return;
      if (side === 't') out.push(s0, p.y, s1 - s0, dep);
      else if (side === 'b') out.push(s0, p.y + p.h - dep, s1 - s0, dep);
      else if (side === 'l') out.push(p.x, s0, dep, s1 - s0);
      else out.push(p.x + p.w - dep, s0, dep, s1 - s0);
    });
    return;
  }
  const d = dpr > 0 ? dpr : 1;
  const R = Math.min(RIM_R, p.border || th);
  const horiz = side === 't' || side === 'b';
  const lo = horiz ? p.x : p.y, hi = horiz ? p.x + p.w : p.y + p.h;
  const b0 = Math.max(a0, lo), b1 = Math.min(a1, hi);
  if (b1 - b0 <= 0 || th <= 0) return;
  const emit = (s0: number, s1: number, e: number): void => {
    s0 = Math.max(s0, b0);
    s1 = Math.min(s1, b1);
    // th deep from the curved outer edge, never past the rim's inner edge
    const dep = Math.min(e + th, Math.max(th, p.border)) - e;
    if (s1 - s0 <= 1e-6 || dep <= 1e-6) return;
    if (side === 't') out.push(s0, p.y + e, s1 - s0, dep);
    else if (side === 'b') out.push(s0, p.y + p.h - e - dep, s1 - s0, dep);
    else if (side === 'l') out.push(p.x + e, s0, dep, s1 - s0);
    else out.push(p.x + p.w - e - dep, s0, dep, s1 - s0);
  };
  const c0 = Math.min(lo + R, (lo + hi) / 2), c1 = Math.max(hi - R, (lo + hi) / 2);
  const n = Math.ceil((c0 - lo) * d - 1e-6);
  if (b0 < c0)
    for (let i = 0; i < n; i++) {
      const s = lo + i / d, s1 = Math.min(c0, lo + (i + 1) / d);
      if (s1 <= b0) continue;
      if (s >= b1) break;
      emit(s, s1, cornerDepth(R, (s + s1) / 2 - lo));
    }
  emit(c0, c1, 0);
  if (b1 > c1)
    for (let i = 0; i < n; i++) {
      const s1 = hi - i / d, s = Math.max(c1, hi - (i + 1) / d);
      if (s >= b1) continue;
      if (s1 <= b0) break;
      emit(s, s1, cornerDepth(R, hi - (s + s1) / 2));
    }
}

/**
 * Pushes rects onto `out` covering the hood below the band within `[a0,
 * a1]` (x): its body and rounded lower corners (the shape of frame.ts
 * `frameHolePath`; no fillets, ADR 0123), so a light on the top band lights
 * the hood as part of it (owner item 49).
 */
export function plateRects(out: number[], p: RimBox, a0: number, a1: number, dpr: number): void {
  const g = p.plate;
  if (!g || p.rims) return;
  const d = dpr > 0 ? dpr : 1;
  const yt = p.y + p.border, H = g.y1 - yt;
  if (H <= 0) return;
  const X0 = Math.round(g.x * d) / d, X1 = Math.round((g.x + g.w) * d) / d;
  const br = Math.max(0, Math.min(g.r, (X1 - X0) / 2, H));
  // columns one device px wide over [from, to], each `hgt(mid)` px down from the band
  const cols = (from: number, to: number, hgt: (x: number) => number): void => {
    const m = Math.ceil((to - from) * d - 1e-6);
    for (let i = 0; i < m; i++) {
      const s = from + i / d, s1 = Math.min(to, from + (i + 1) / d);
      const x0 = Math.max(s, a0), x1 = Math.min(s1, a1);
      if (x1 - x0 <= 1e-6) continue;
      const h = Math.min(H, hgt((s + s1) / 2));
      if (h > 0) out.push(x0, yt, x1 - x0, h);
    }
  };
  const lower = (u: number): number => H - br + Math.sqrt(Math.max(0, br * br - (br - u) * (br - u)));
  cols(X0, X0 + br, (x) => lower(x - X0));
  const m0 = Math.max(a0, X0 + br), m1 = Math.min(a1, X1 - br);
  if (m1 - m0 > 1e-6) out.push(m0, yt, m1 - m0, H);
  cols(X1 - br, X1, (x) => lower(X1 - x));
}
