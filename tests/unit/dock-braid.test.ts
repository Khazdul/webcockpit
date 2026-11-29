// Stage 82 part E2 (ADR 0178): the Braid theme's generator and its contour
// cut (scripts/build-dock-braid.ts, src/layout/dock-themes/braid-path.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOCK_BRAID_FILES, buildDockBraid } from '../../scripts/build-dock-braid';
import { legacyLayout } from './legacy-defaults';
import { type AllocateInput, type LayoutResult, type Rect, allocate } from '../../src/layout/allocate';
import { type DockFramePx, type PxBox, dockFrame, dockFramePx } from '../../src/layout/dock-frame';
import { BRAID_CONTOUR } from '../../src/layout/dock-themes/braid-contour.gen';
import { braidDepth, braidRuns, braidSurfacePath, jointCut, keptSamples, stripCut } from '../../src/layout/dock-themes/braid-path';
import { themeMetrics } from '../../src/layout/dock-themes/metrics';
import { movePane, setTrackSize } from '../../src/layout/model';
import { type LayoutModel, PANE_IDS } from '../../src/layout/types';

describe('the Braid generator', () => {
  it('writes the committed files byte for byte, the same on every run', () => {
    const a = buildDockBraid();
    const b = buildDockBraid();
    expect(b).toEqual(a);
    const root = new URL('../../', import.meta.url);
    expect(readFileSync(new URL(DOCK_BRAID_FILES.css, root), 'utf8')).toBe(a.css);
    expect(readFileSync(new URL(DOCK_BRAID_FILES.ts, root), 'utf8')).toBe(a.ts);
  });

  it('gives the contour over one whole tile, inside the lane, and corner radii that meet the strips', () => {
    const C = BRAID_CONTOUR;
    expect(C.depth.length * C.step).toBe(C.period * C.periods);
    for (const d of C.depth) {
      expect(d).toBeGreaterThan(0.5);
      expect(d).toBeLessThan(C.lane / 2);
    }
    // A run ends in the middle of an eye: there the contour lies as deep as the corner's disc
    // (within the jitter of the eye's amplitude).
    for (let k = 0; k < C.periods; k++) expect(Math.abs(braidDepth(k * C.period) - C.rIn)).toBeLessThan(0.2);
    // The elbow's covered disc reaches the lane's near side as far in as the convex corner's uncovered one.
    expect(C.rIn + C.rOut).toBeCloseTo(C.lane, 6);
    // The tile repeats.
    expect(braidDepth(-1)).toBeCloseTo(braidDepth(C.period * C.periods - 1), 6);
  });
});

const toggles = (): AllocateInput['panes'] =>
  Object.fromEntries(PANE_IDS.map((id) => [id, { on: id !== 'map' && id !== 'statistics', border: true }])) as AllocateInput['panes'];
const lay = (cols: number, rows: number, layout: LayoutModel = legacyLayout(), bar = 26): LayoutResult => allocate({ layout, panes: toggles(), cols, rows, barCells: bar });
const allFour = (): LayoutModel => {
  let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
  m = setTrackSize(m, 'left', 0, 20);
  m = movePane(m, 'group', 'top', { track: 0 }, 0);
  m = setTrackSize(m, 'top', 0, 5);
  m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
  return setTrackSize(m, 'bottom', 0, 6);
};

/** The sub-paths of path data made of M, L, H, V and Z (as braid-path.ts and surfacePath write it). */
function polygons(d: string): [number, number][][] {
  const out: [number, number][][] = [];
  let cur: [number, number][] = [];
  let x = 0, y = 0;
  for (const m of d.matchAll(/([MLHVZ])([^MLHVZ]*)/g)) {
    const n = m[2]!.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (m[1] === 'M') {
      if (cur.length) out.push(cur);
      [x, y] = [n[0]!, n[1]!];
      cur = [[x, y]];
    } else if (m[1] === 'L') cur.push([(x = n[0]!), (y = n[1]!)]);
    else if (m[1] === 'H') cur.push([(x = n[0]!), y]);
    else if (m[1] === 'V') cur.push([x, (y = n[0]!)]);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Whether (px, py) is inside path `d` by the even-odd rule. */
function inside(polys: [number, number][][], px: number, py: number): boolean {
  let c = false;
  for (const pts of polys)
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]!;
      const [xj, yj] = pts[j]!;
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
    }
  return c;
}

const inBox = (b: PxBox, x: number, y: number): boolean => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
const distTo = (r: PxBox, x: number, y: number): number => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));

describe("the Braid's contour cut", () => {
  const cell = { w: 10, h: 19 };
  const cases: [string, LayoutResult, number][] = [
    ['the right dock (wide)', lay(120, 50), 1],
    ['the right dock (narrow: the elbow)', lay(120, 50, legacyLayout(), 40), 1],
    ['all four docks', lay(160, 50, allFour()), 1],
    ['all four docks at dpr 2', lay(160, 50, allFour()), 2],
  ];
  for (const [name, r, dpr] of cases)
    it(`${name}: covers all but the cuts, leaves the game's side of the braid open and the pane's side covered`, () => {
      const W = r.cols * cell.w, H = r.rows * cell.h;
      const m = themeMetrics('braid', Math.round(10 * dpr), dpr);
      const f: DockFramePx = dockFramePx(dockFrame(r), cell, dpr, W, H, m);
      const lane = m.E / dpr;
      const s = lane / BRAID_CONTOUR.lane;
      const runs = braidRuns(f.edges, lane);
      const I: PxBox[] = [r.game, r.input].filter((g: Rect) => g.w > 0 && g.h > 0).map((g) => ({ x: g.x * cell.w, y: g.y * cell.h, w: g.w * cell.w, h: g.h * cell.h }));
      for (const k of f.docks) {
        const polys = polygons(braidSurfacePath(k, f.edges, runs, f.joints, lane)).map((pts) => {
          const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
          return { pts, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
        });
        // Even-odd over the sub-paths whose bounds hold the point.
        const covered = (x: number, y: number): boolean => inside(polys.filter((p) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1).map((p) => p.pts), x, y);
        // Finely round the cuts (2 px either side), coarsely elsewhere.
        const pts: [number, number][] = [];
        for (const c of k.cuts) {
          const step = 0.61;
          for (let y = Math.max(0, c.y - 2) + step / 2; y < Math.min(k.px.h, c.y + c.h + 2); y += step)
            for (let x = Math.max(0, c.x - 2) + step / 2; x < Math.min(k.px.w, c.x + c.w + 2); x += step) pts.push([x, y]);
        }
        for (let y = 1.3; y < k.px.h; y += 9.7) for (let x = 1.3; x < k.px.w; x += 9.7) pts.push([x, y]);
        for (const [x, y] of pts) {
            const cov = covered(x, y);
            const inCut = k.cuts.some((c) => inBox(c, x, y));
            if (!inCut) {
              expect(cov, `${k.id} (${x}, ${y}) outside the cuts`).toBe(true);
              continue;
            }
            const dI = Math.min(...I.map((g) => distTo(g, x + k.px.x, y + k.px.y)));
            if (dI < BRAID_CONTOUR.rIn * s - 0.15) expect(cov, `${k.id} (${x}, ${y}) beside the game, ${dI}`).toBe(false);
            if (dI > (BRAID_CONTOUR.lane / 2) * s + 0.15) expect(cov, `${k.id} (${x}, ${y}) past the braid, ${dI}`).toBe(true);
          }
      }
    }, 30_000);

  it('runs hold whole periods and run on through the input row; a strip follows the contour', () => {
    const r = lay(120, 50);
    const m = themeMetrics('braid', 10, 1);
    const f = dockFramePx(dockFrame(r), cell, 1, 1200, 950, m);
    const runs = braidRuns(f.edges, 10);
    // The right dock's strip beside the game and beside the input row: one run of the screen's height.
    expect(f.edges.map((e) => e.toward)).toEqual(['game', 'input']);
    expect(runs[0]!.per).toBe(runs[1]!.per);
    expect(runs[0]!.phase).toBe(0);
    expect(runs[1]!.phase).toBeCloseTo(f.edges[1]!.px.y, 6);
    const n = 950 / runs[0]!.per;
    expect(Math.abs(n - Math.round(n))).toBeLessThan(1e-3);
    expect(Math.abs(runs[0]!.per - 40)).toBeLessThan(40 / Math.round(n));
    // Along the strip (side l: the game at its left) the cut's inner edge is the contour.
    const s = f.edges[0]!;
    const pts = polygons(stripCut(s, runs[0]!, 10, { x: 0, y: 0 }))[0]!;
    const xs = pts.map(([x]) => x - s.px.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
    for (const [x, y] of pts.slice(1, -1)) expect(x - s.px.x).toBeCloseTo(braidDepth(((y - s.px.y) / runs[0]!.per) * BRAID_CONTOUR.period), 1);
    // Thinned (stage 83 H): the polyline stays within a tenth of a px of the contour everywhere along the strip,
    // with far fewer points than its samples (one per half px).
    const line = pts.slice(1, -1).map(([x, y]) => [y - s.px.y, x - s.px.x] as const);
    for (let y = 0.25; y < s.px.h; y += 0.25) {
      const i = line.findIndex(([at]) => at >= y);
      const [a, b] = [line[Math.max(0, i - 1)]!, line[i < 0 ? line.length - 1 : i]!];
      const d = b[0] === a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
      expect(Math.abs(d - braidDepth((y / runs[0]!.per) * BRAID_CONTOUR.period))).toBeLessThan(0.1);
    }
    expect(pts.length).toBeLessThan(s.px.h);
    expect(pts.length).toBeGreaterThan(s.px.h / 20);
  });

  it('the thinned samples: the first of the tile always, ascending, each chord within the bound of the samples it skips', () => {
    const keep = keptSamples();
    const d = BRAID_CONTOUR.depth;
    expect(keep[0]).toBe(0);
    expect(keep.length).toBeLessThan(d.length / 2);
    for (let k = 0; k < keep.length; k++) {
      const a = keep[k]!;
      const c = keep[k + 1] ?? d.length;
      expect(c).toBeGreaterThan(a);
      for (let i = a + 1; i < c; i++) expect(Math.abs(d[a]! + ((d[c % d.length]! - d[a]!) * (i - a)) / (c - a) - d[i]!)).toBeLessThanOrEqual(0.04 + 1e-9);
    }
  });

  it('a joint is cut round the right corner: convex round the game corner, the elbow round the dock corner', () => {
    const box = { x: 0, y: 0 };
    const e = 10;
    // tr: the box above right of the game corner (its bottom left).
    const tr = polygons(jointCut({ kind: 'convex', dx: 1, dy: -1, px: { x: 50, y: 20, w: e, h: e } }, e, box))[0]!;
    for (const [x, y] of tr) expect(Math.hypot(x - 50, y - 30)).toBeLessThanOrEqual(BRAID_CONTOUR.rIn + 0.01);
    // tl: mirrored, round the box's bottom right.
    const tl = polygons(jointCut({ kind: 'convex', dx: -1, dy: -1, px: { x: 50, y: 20, w: e, h: e } }, e, box))[0]!;
    for (const [x, y] of tl) expect(Math.hypot(x - 60, y - 30)).toBeLessThanOrEqual(BRAID_CONTOUR.rIn + 0.01);
    // The elbow (dx 1, dy -1): the box less a disc round its top right corner (the dock's).
    const el = polygons(jointCut({ kind: 'concave', dx: 1, dy: -1, px: { x: 50, y: 20, w: e, h: e } }, e, box));
    expect(inside(el, 51, 29)).toBe(true);
    expect(inside(el, 59, 21)).toBe(false);
    expect(inside(el, 55, 25)).toBe(false);
    // A through joint has no box: nothing.
    expect(jointCut({ kind: 'through', dx: 1, dy: 0, px: { x: 50, y: 20, w: e, h: 0 } }, e, box)).toBe('');
  });
});
