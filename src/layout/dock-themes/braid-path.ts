// The Braid theme's contour cut (stage 82 part E2, ADR 0178; plan §2
// "Braid's contour cut"). Pure: no DOM.
//
// The braid floats over the game: there is no rule on the game's side, and
// the dock surface under the braid ends where the braid does, so the game
// (or the sky) shows between its scallops. The surface's one `clip-path`
// does it, cutting fill and glass blur alike: the dock's box less, along
// every strip toward the game or the input row, the part between the game
// edge and the braid's outer contour (`BRAID_CONTOUR.depth`, scaled to the
// braid's lane and stretched to a whole number of periods per run), and at
// the joints the matching corner shapes (a quarter disc round a corner of
// the game; at the elbow the lane less a quarter disc round its far corner).
//
// The braid lies in the lane: the whole strip, `lane` CSS px from the game
// (its edge line, metrics.ts `line`, over the drawing's empty top). A run is a dock's
// strips along one line that touch end to end (a side strip passes from the
// game to the input row at a `through` joint): it holds a whole number of
// periods so it begins and ends in the middle of an eye, where a corner
// takes the strands over; each strip draws its piece of the run from
// `phase` on (braid.css reads `--braid-per` and `--braid-phase`).

import type { DockPx, EdgePx, JointPx, PxBox } from '../dock-frame';
import { BRAID_CONTOUR } from './braid-contour.gen';

/** A strip's place in its run: the period (CSS px) and how far into the run it starts. */
export interface BraidRun {
  per: number;
  phase: number;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;
const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** A strip's extent along its line. */
const span = (e: Pick<EdgePx, 'axis' | 'px'>): [number, number] => (e.axis === 'v' ? [e.px.y, e.px.y + e.px.h] : [e.px.x, e.px.x + e.px.w]);

/**
 * The period and phase of every strip of `edges` (same order) for a braid
 * lane `lane` CSS px thick: the strips of one dock along one line that
 * touch end to end make a run of a whole number of periods (at least one),
 * each as near the lane's own period as the run's length allows.
 */
export function braidRuns(edges: readonly Pick<EdgePx, 'dock' | 'side' | 'axis' | 'line' | 'px'>[], lane: number): BraidRun[] {
  const C = BRAID_CONTOUR;
  const per0 = (C.period * lane) / C.lane;
  const out: BraidRun[] = edges.map(() => ({ per: per0, phase: 0 }));
  const groups = new Map<string, number[]>();
  edges.forEach((e, i) => {
    const k = `${e.dock}|${e.side}|${e.axis}|${e.line}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  for (const idx of groups.values()) {
    idx.sort((a, b) => span(edges[a]!)[0] - span(edges[b]!)[0]);
    let i = 0;
    while (i < idx.length) {
      // One run: pieces that touch end to end.
      let j = i;
      while (j + 1 < idx.length && Math.abs(span(edges[idx[j + 1]!]!)[0] - span(edges[idx[j]!]!)[1]) < 0.01) j++;
      const start = span(edges[idx[i]!]!)[0];
      const len = span(edges[idx[j]!]!)[1] - start;
      const n = per0 > 0 ? Math.max(1, Math.round(len / per0)) : 1;
      const per = r4(len / n);
      for (let q = i; q <= j; q++) out[idx[q]!] = { per, phase: r4(span(edges[idx[q]!]!)[0] - start) };
      i = j + 1;
    }
  }
  return out;
}

/** The contour's depth (lane units) at `x` lane units along the tile (linear between samples, the tile repeats). */
export function braidDepth(x: number): number {
  const C = BRAID_CONTOUR;
  const n = C.depth.length;
  const t = (((x / C.step) % n) + n) % n;
  const i = Math.floor(t);
  const u = t - i;
  return C.depth[i]! * (1 - u) + C.depth[(i + 1) % n]! * u;
}

/** Points of a quarter circle round (cx, cy), radius r, from angle a0 to a1 (radians), in `steps` pieces. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, steps: number): [number, number][] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/** How far (lane units, about a CSS px each) the cut's polyline may leave the contour's samples: a tenth of a device px at ratio 2. */
const CONTOUR_EPS = 0.04;
let kept: number[] | null = null;

/**
 * The indices of the tile's samples (`BRAID_CONTOUR.depth`, ascending, the
 * first always) that a polyline needs to stay within `CONTOUR_EPS` of all
 * of them (stage 83 H). A sample every half lane unit made a path of two
 * points per CSS px along every strip, built, parsed and cut again at
 * each step of a dock's resize: about a third of them carry the shape.
 */
export function keptSamples(): readonly number[] {
  if (kept) return kept;
  const d = BRAID_CONTOUR.depth;
  const n = d.length;
  const out = [0];
  for (let a = 0; a < n; ) {
    // The longest chord from `a` (to the next tile's first sample at most) that no sample between leaves by more than the bound.
    let b = a + 1;
    while (b < n) {
      const c = b + 1;
      let ok = true;
      for (let i = a + 1; i < c && ok; i++) ok = Math.abs(d[a]! + ((d[c % n]! - d[a]!) * (i - a)) / (c - a) - d[i]!) <= CONTOUR_EPS;
      if (!ok) break;
      b = c;
    }
    if (b < n) out.push(b);
    a = b;
  }
  kept = out;
  return out;
}

const poly = (pts: readonly (readonly [number, number])[]): string => `M${pts.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L')}Z`;

/**
 * The part of strip `s` (in the dock's box at `box`) the surface leaves
 * uncovered: from the game edge to the braid's contour, as a closed path in
 * the box's coordinates moved by (`ox`, `oy`).
 */
export function stripCut(s: Pick<EdgePx, 'side' | 'px'>, run: BraidRun, lane: number, box: Pick<PxBox, 'x' | 'y'>, ox = 0, oy = 0): string {
  const C = BRAID_CONTOUR;
  const scale = lane / C.lane;
  const v = s.side === 'l' || s.side === 'r';
  const len = v ? s.px.h : s.px.w;
  const t = v ? s.px.w : s.px.h;
  const x0 = s.px.x - box.x + ox;
  const y0 = s.px.y - box.y + oy;
  // Lying down (x along the strip, y across it, the game at y = t), turned into place as the strip is (dock-layer.ts `stripTransform`).
  const put = (x: number, y: number): [number, number] => {
    if (s.side === 'l') return [x0 + t - y, y0 + x];
    if (s.side === 'r') return [x0 + y, y0 + x];
    if (s.side === 't') return [x0 + x, y0 + t - y];
    return [x0 + x, y0 + y];
  };
  const pts: [number, number][] = [put(0, t)];
  const at = (x: number, depth: number): void => void pts.push(put(x, t - Math.min(t, depth * scale)));
  if (!(run.per > 0)) {
    at(0, braidDepth(0));
    at(len, braidDepth(0));
  } else {
    // The contour's own samples, thinned (`keptSamples`), between the strip's two ends.
    const unit = run.per / C.period; // CSS px per lane unit along the strip
    const u0 = run.phase / unit;
    const u1 = u0 + len / unit;
    const keep = keptSamples();
    const n = C.depth.length;
    at(0, braidDepth(u0));
    for (let tile = Math.floor(u0 / (n * C.step)); ; tile++) {
      let past = false;
      for (const i of keep) {
        const u = (tile * n + i) * C.step;
        if (u <= u0 + 1e-6) continue;
        if (u >= u1 - 1e-6) {
          past = true;
          break;
        }
        at((u - u0) * unit, C.depth[i]!);
      }
      if (past) break;
    }
    at(len, braidDepth(u1));
  }
  pts.push(put(len, t));
  return poly(pts);
}

/**
 * The part of joint `j` the surface leaves uncovered, in the dock's box at
 * `box` moved by (`ox`, `oy`); empty for a `through` joint. Convex: a
 * quarter disc of `rIn` round the game's corner. Concave (the elbow): the
 * box less a quarter disc of `rOut` round its far corner (the dock's).
 */
export function jointCut(j: Pick<JointPx, 'kind' | 'dx' | 'dy' | 'px'>, lane: number, box: Pick<PxBox, 'x' | 'y'>, ox = 0, oy = 0): string {
  if (j.kind === 'through' || j.px.w <= 0 || j.px.h <= 0) return '';
  const C = BRAID_CONTOUR;
  const scale = lane / C.lane;
  const e = j.px.w;
  // The corner point (the box's corner at I's corner), and (u, v) into the box from it.
  const px = j.px.x - box.x + ox + (j.dx > 0 ? 0 : e);
  const py = j.px.y - box.y + oy + (j.dy > 0 ? 0 : e);
  const put = ([u, v]: readonly [number, number]): [number, number] => [px + j.dx * u, py + j.dy * v];
  const rIn = Math.min(e, C.rIn * scale);
  if (j.kind === 'convex') return poly(([[0, 0], ...arc(0, 0, rIn, 0, Math.PI / 2, 12)] as [number, number][]).map(put));
  const rOut = Math.min(e, C.rOut * scale);
  const near = e - rOut;
  const pts: [number, number][] = [[0, 0], [e, 0], [e, near], ...arc(e, e, rOut, -Math.PI / 2, -Math.PI, 12), [near, e], [0, e]];
  return poly(pts.map(put));
}

/**
 * The braid's surface clip for dock `k` as SVG path data (for
 * `clip-path: path(evenodd, '…')`) in its box's coordinates moved by
 * (`ox`, `oy`), as dock-frame.ts `surfacePath`: the box, less the cut of
 * each of its strips (`edges`, with their `runs`) and joints.
 */
export function braidSurfacePath(
  k: Pick<DockPx, 'id' | 'px'>,
  edges: readonly EdgePx[],
  runs: readonly BraidRun[],
  joints: readonly JointPx[],
  lane: number,
  ox = 0,
  oy = 0,
): string {
  const n = (v: number): string => String(r4(v));
  const { w, h } = k.px;
  let d = `M${n(ox)} ${n(oy)}H${n(ox + w)}V${n(oy + h)}H${n(ox)}Z`;
  edges.forEach((s, i) => {
    if (s.dock === k.id) d += stripCut(s, runs[i]!, lane, k.px, ox, oy);
  });
  for (const j of joints) if (j.dock === k.id) d += jointCut(j, lane, k.px, ox, oy);
  return d;
}
