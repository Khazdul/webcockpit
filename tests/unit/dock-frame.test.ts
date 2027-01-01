// The docks' outline and the frame round the game (ADR 0178; src/layout/dock-frame.ts).
import { describe, expect, it } from 'vitest';
import { legacyLayout } from './legacy-defaults';
import { type AllocateInput, type LayoutResult, type Rect, allocate } from '../../src/layout/allocate';
import { type DockFrame, type DockFramePx, dockFrame, dockFramePx, dockInset, edgeThickness, surfacePath } from '../../src/layout/dock-frame';
import { themeMetrics } from '../../src/layout/dock-themes/metrics';
import { type LayoutModel, PANE_IDS, type PaneId } from '../../src/layout/types';
import { movePane, moveToNewTrack, setTrackSize } from '../../src/layout/model';

const toggles = (off: PaneId[] = []): AllocateInput['panes'] =>
  Object.fromEntries(PANE_IDS.map((id) => [id, { on: id !== 'map' && id !== 'statistics' && !off.includes(id), border: true }])) as AllocateInput['panes'];

const lay = (cols: number, rows: number, layout: LayoutModel = legacyLayout(), bar = 26, off: PaneId[] = []): LayoutResult =>
  allocate({ layout, panes: toggles(off), cols, rows, barCells: bar });

/** Left (20): Comm; right: Character, Timers, UI; top: Group; bottom: UI moved there. */
const allFour = (): LayoutModel => {
  let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
  m = setTrackSize(m, 'left', 0, 20);
  m = movePane(m, 'group', 'top', { track: 0 }, 0);
  m = setTrackSize(m, 'top', 0, 5);
  m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
  return setTrackSize(m, 'bottom', 0, 6);
};

/** Every cell of the grid lies in exactly one dock box, the game pane or the input row (where docks are shown). */
function coverage(f: DockFrame): number[][] {
  const grid = Array.from({ length: f.rows }, () => Array<number>(f.cols).fill(0));
  const add = (r: Rect): void => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y]![x]!++;
  };
  for (const d of f.docks) add(d.box);
  add(f.game);
  add(f.input);
  return grid;
}

describe('dockFrame', () => {
  it('right dock only, wide case: one strip down the gap column, a through joint at the input row, screen ends', () => {
    const r = lay(120, 50);
    expect(r.inputSpan).toBe('game');
    const f = dockFrame(r);
    expect(f.docks).toEqual([{ id: 'right', box: { x: 86, y: 0, w: 34, h: 50 }, screen: ['t', 'r', 'b'] }]);
    expect(f.edges).toEqual([
      { dock: 'right', side: 'l', toward: 'game', axis: 'v', line: 86, a: 0, b: 49, meetsA: 'screen', meetsB: 'joint' },
      { dock: 'right', side: 'l', toward: 'input', axis: 'v', line: 86, a: 49, b: 50, meetsA: 'joint', meetsB: 'screen' },
    ]);
    expect(f.joints).toEqual([{ corner: 'ir', kind: 'through', dock: 'right', x: 86, y: 49, dx: 1, dy: 0, arms: [] }]);
    // Separators along the tops of the four lower panes, their game end at the dock's left.
    const tops = r.panes.filter((p) => p.dock === 'right').slice(1).map((p) => p.rect.y);
    expect(f.seps).toEqual(tops.map((y) => ({ dock: 'right', y, x0: 87, x1: 120, gameEnd: 'l' })));
  });

  it('right dock only, narrow case: the strip turns along the input row in the edge row, a concave elbow', () => {
    const r = lay(120, 50, legacyLayout(), 40);
    expect(r.inputSpan).toBe('screen');
    expect(r.docks.right!.edgeRow).toEqual({ x: 87, y: 48, w: 33, h: 1 });
    const f = dockFrame(r);
    expect(f.docks).toEqual([{ id: 'right', box: { x: 86, y: 0, w: 34, h: 49 }, screen: ['t', 'r'] }]);
    expect(f.edges).toEqual([
      { dock: 'right', side: 'l', toward: 'game', axis: 'v', line: 86, a: 0, b: 49, meetsA: 'screen', meetsB: 'joint' },
      { dock: 'right', side: 'b', toward: 'input', axis: 'h', line: 49, a: 86, b: 120, meetsA: 'joint', meetsB: 'screen' },
    ]);
    expect(f.joints).toEqual([
      {
        corner: 'br',
        kind: 'concave',
        dock: 'right',
        x: 86,
        y: 49,
        dx: 1,
        dy: -1,
        arms: [
          { dir: 'n', dock: 'right', side: 'l', toward: 'game' },
          { dir: 'e', dock: 'right', side: 'b', toward: 'input' },
        ],
      },
    ]);
  });

  it('all four docks: convex mitres at the game and input corners, strips between joints, dock-to-dock stretches bare', () => {
    for (const bar of [26, 60]) {
      const r = lay(160, 50, allFour(), bar);
      const f = dockFrame(r);
      expect(f.docks.map((d) => d.id)).toEqual(['left', 'right', 'top', 'bottom']);
      const g = r.game, i = r.input;
      const top = f.edges.find((e) => e.dock === 'top')!;
      expect(top).toMatchObject({ side: 'b', toward: 'game', axis: 'h', line: g.y, a: g.x, b: g.x + g.w, meetsA: 'joint', meetsB: 'joint' });
      const bottom = f.edges.find((e) => e.dock === 'bottom')!;
      expect(bottom).toMatchObject({ side: 't', toward: 'input', line: i.y + 1, a: g.x, meetsA: 'joint' });
      const left = f.edges.filter((e) => e.dock === 'left');
      expect(left.map((e) => [e.toward, e.a, e.b, e.meetsA, e.meetsB])).toEqual([
        ['game', g.y, i.y, 'joint', 'joint'],
        ['input', i.y, i.y + 1, 'joint', 'joint'],
      ]);
      const corners = f.joints.map((j) => `${j.corner}:${j.kind}`);
      if (r.inputSpan === 'game') {
        expect(corners).toEqual(['tl:convex', 'tr:convex', 'il:through', 'ir:through', 'bl:convex', 'br:convex']);
        expect(bottom).toMatchObject({ b: g.x + g.w, meetsB: 'joint' });
      } else {
        expect(corners).toEqual(['tl:convex', 'tr:convex', 'il:through', 'bl:convex', 'br:concave']);
        expect(bottom).toMatchObject({ b: 160, meetsB: 'screen' });
      }
      // The left dock's box holds the gap column beside the top dock (a dock-to-dock stretch: no strip there).
      expect(f.docks[0]!.box).toEqual({ x: 0, y: 0, w: g.x, h: i.y + 1 });
      expect(f.edges.some((e) => e.dock === 'left' && e.a < g.y)).toBe(false);
      expect(coverage(f).flat().every((n) => n === 1)).toBe(true);
    }
    // Both cases were met.
    expect(lay(160, 50, allFour(), 26).inputSpan).toBe('game');
    expect(lay(160, 50, allFour(), 60).inputSpan).toBe('screen');
  });

  it('left and bottom docks: the left strip from the screen top to the bottom joint, the bottom strip to the screen edge', () => {
    let m = movePane(legacyLayout(), 'comm', 'left', { track: 0 }, 0);
    m = setTrackSize(m, 'left', 0, 20);
    m = movePane(m, 'ui', 'bottom', { track: 0 }, 0);
    m = setTrackSize(m, 'bottom', 0, 6);
    const r = lay(120, 40, m, 26, ['character', 'timers', 'group']);
    expect(r.docks.right).toBeUndefined();
    const f = dockFrame(r);
    expect(f.docks).toEqual([
      { id: 'left', box: { x: 0, y: 0, w: 21, h: 33 }, screen: ['t', 'l'] },
      { id: 'bottom', box: { x: 0, y: 33, w: 120, h: 7 }, screen: ['r', 'b', 'l'] },
    ]);
    expect(f.edges).toEqual([
      { dock: 'left', side: 'r', toward: 'game', axis: 'v', line: 21, a: 0, b: 32, meetsA: 'screen', meetsB: 'joint' },
      { dock: 'left', side: 'r', toward: 'input', axis: 'v', line: 21, a: 32, b: 33, meetsA: 'joint', meetsB: 'joint' },
      { dock: 'bottom', side: 't', toward: 'input', axis: 'h', line: 33, a: 21, b: 120, meetsA: 'joint', meetsB: 'screen' },
    ]);
    expect(f.joints.map((j) => [j.corner, j.kind, j.dock, j.x, j.y, j.dx, j.dy])).toEqual([
      ['il', 'through', 'left', 21, 32, -1, 0],
      ['bl', 'convex', 'bottom', 21, 33, -1, 1],
    ]);
    expect(f.joints[1]!.arms.map((a) => a.dir)).toEqual(['n', 'e']);
    expect(coverage(f).flat().every((n) => n === 1)).toBe(true);
  });

  it('top dock only: one strip from screen edge to screen edge, no joints', () => {
    const m = setTrackSize(movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0), 'top', 0, 6);
    const r = lay(120, 40, m, 26, ['character', 'timers', 'group', 'ui']);
    const f = dockFrame(r);
    expect(f.docks).toEqual([{ id: 'top', box: { x: 0, y: 0, w: 120, h: 7 }, screen: ['t', 'r', 'l'] }]);
    expect(f.edges).toEqual([{ dock: 'top', side: 'b', toward: 'game', axis: 'h', line: 7, a: 0, b: 120, meetsA: 'screen', meetsB: 'screen' }]);
    expect(f.joints).toEqual([]);
    expect(f.seps).toEqual([]);
  });

  it('separators: between stacked lanes of the bottom dock, merged across touching panes; never on the first row', () => {
    let m = moveToNewTrack(legacyLayout(), 'comm', 'bottom', 0, 6);
    m = moveToNewTrack(m, 'ui', 'bottom', 1, 4);
    m = movePane(m, 'group', 'bottom', { track: 1 }, 1);
    const r = lay(120, 50, m);
    const f = dockFrame(r);
    const b = r.docks.bottom!;
    // Lane 1 (inner, at the top) is under the edge; lane 0 below it: one separator along its top, the whole width.
    expect(f.seps.filter((s) => s.dock === 'bottom')).toEqual([{ dock: 'bottom', y: b.rect.y + 4, x0: 0, x1: 120, gameEnd: null }]);
  });

  it("headings' ends at the game: every titled pane against a side dock's edge toward the game, none away from it or in the top and bottom docks", () => {
    const r = lay(120, 50, allFour());
    const f = dockFrame(r);
    const R = r.docks.right!, L = r.docks.left!;
    const right = r.panes.filter((p) => p.dock === 'right' && p.docked?.head && p.rect.x === R.rect.x);
    const left = r.panes.filter((p) => p.dock === 'left' && p.docked?.head && p.rect.x + p.rect.w === L.rect.x + L.rect.w);
    expect(right.length).toBeGreaterThan(0);
    expect(left.length).toBeGreaterThan(0);
    expect(f.nodes.filter((n) => n.dock === 'right')).toEqual(right.map((p) => ({ dock: 'right', y: p.rect.y, x0: f.game.x + f.game.w, x1: R.rect.x, gameEnd: 'l' })));
    expect(f.nodes.filter((n) => n.dock === 'left')).toEqual(left.map((p) => ({ dock: 'left', y: p.rect.y, x0: L.rect.x + L.rect.w, x1: f.game.x, gameEnd: 'r' })));
    expect(f.nodes.filter((n) => n.dock === 'top' || n.dock === 'bottom')).toEqual([]);
    // In px: the strip's stretch beside the heading row.
    const px = dockFramePx(f, { w: 10, h: 19 }, 1, 1200, 950, themeMetrics('light', 10, 1));
    const n = px.nodes.find((k) => k.dock === 'right')!;
    expect(n.px).toEqual({ x: (f.game.x + f.game.w) * 10, y: n.y * 19, w: 10, h: 19 });
  });

  it('collapsed docks take no part: the frame is as without them', () => {
    const narrow = lay(63, 30);
    expect(narrow.collapsed).toEqual(['right']);
    const f = dockFrame(narrow);
    expect(f.docks).toEqual([]);
    expect(f.edges).toEqual([]);
    expect(f.joints).toEqual([]);
    expect(dockFrame(lay(59, 30)).docks).toEqual([]);
  });

  it('every strip lies on the edge of I and its joint ends land on joints, over many layouts', () => {
    const layouts = [legacyLayout(), allFour(), setTrackSize(movePane(legacyLayout(), 'comm', 'top', { track: 0 }, 0), 'top', 0, 4)];
    for (const m of layouts)
      for (const [c, rw, bar] of [[120, 50, 26], [100, 30, 26], [200, 60, 60], [90, 20, 0], [160, 40, 40]] as const) {
        const r = lay(c, rw, m, bar);
        const f = dockFrame(r);
        expect(coverage(f).flat().every((n) => n <= 1)).toBe(true);
        const pts = new Set(f.joints.map((j) => `${j.x},${j.y}`));
        for (const e of f.edges) {
          const ends = [e.a, e.b].map((t) => (e.axis === 'v' ? `${e.line},${t}` : `${t},${e.line}`));
          if (e.meetsA === 'joint') expect(pts.has(ends[0]!)).toBe(true);
          if (e.meetsB === 'joint') expect(pts.has(ends[1]!)).toBe(true);
          if (e.meetsA === 'screen') expect(e.a).toBe(0);
          if (e.meetsB === 'screen') expect(e.b).toBe(e.axis === 'v' ? rw : c);
        }
      }
  });
});

describe('dockFramePx', () => {
  const cell = { w: 10, h: 19 };
  const iron = (c: { w: number; h: number }, dpr: number) => themeMetrics('iron', edgeThickness(c, dpr), dpr);

  it('E: the smaller of a cell width and half its height rounded up, device px', () => {
    expect(edgeThickness({ w: 10, h: 19 }, 1)).toBe(10);
    expect(edgeThickness({ w: 10, h: 19 }, 2)).toBe(19);
    expect(edgeThickness({ w: 9, h: 21 }, 1)).toBe(9);
    expect(edgeThickness({ w: 8, h: 12 }, 1)).toBe(6);
    expect(edgeThickness({ w: 8, h: 15.2 }, 1.25)).toBe(10);
  });

  it('the right dock: its box to the cockpit edges (the slack), the strip E thick against the game, square joints', () => {
    const r = lay(120, 50, legacyLayout(), 40); // narrow: the elbow
    const W = 1207, H = 957; // 7 and 7 px past the last whole cell
    const px = dockFramePx(dockFrame(r), cell, 1, W, H, iron(cell, 1));
    expect(px.E).toBe(10);
    const d = px.docks[0]!;
    expect(d.px).toEqual({ x: 860, y: 0, w: W - 860, h: 49 * 19 });
    const [v, h] = px.edges;
    // It stops at the elbow's box.
    expect(v!.px).toEqual({ x: 860, y: 0, w: 10, h: 49 * 19 - 10 });
    expect(v).toMatchObject({ len: 49 * 19 - 10, t: 10 });
    // The edge row's strip lies against the input row, in the row's lower part, to the slack's end.
    expect(h!.px).toEqual({ x: 870, y: 49 * 19 - 10, w: W - 870, h: 10 });
    expect(px.joints[0]!.px).toEqual({ x: 860, y: 49 * 19 - 10, w: 10, h: 10 });
    // The surface leaves the free px and the band's glow uncovered (Iron: 3 of 10), as one L.
    expect(d.cuts).toEqual([
      { x: 0, y: 0, w: 3, h: 49 * 19 - 3 },
      { x: 0, y: 49 * 19 - 3, w: W - 860, h: 3 },
    ]);
    expect(surfacePath(d)).toBe(`M0 0H${W - 860}V931H0ZM0 0H3V928H0ZM0 928H${W - 860}V931H0Z`);
    // Wide: the strip runs to the screen bottom, through the slack.
    const w = dockFramePx(dockFrame(lay(120, 50)), cell, 1, W, H, iron(cell, 1));
    expect(w.edges.map((e) => e.px)).toEqual([
      { x: 860, y: 0, w: 10, h: 49 * 19 },
      { x: 860, y: 49 * 19, w: 10, h: H - 49 * 19 },
    ]);
    expect(w.docks[0]!.px).toEqual({ x: 860, y: 0, w: W - 860, h: H });
  });

  it('separators: a hairline at the lower pane top, from the game edge to the screen edge', () => {
    const r = lay(120, 50);
    const px = dockFramePx(dockFrame(r), cell, 2, 1200, 950, iron(cell, 2));
    for (const s of px.seps) expect(s.px).toMatchObject({ x: 870, w: 330, h: 1 });
  });

  /** Every edge of every box on the page's device grid (but the screen edges), every strip `e` thick. */
  function onGrid(px: DockFramePx, ox: number, oy: number, dpr: number, W: number, H: number): void {
    const dev = (v: number, o: number): void => expect(Math.abs((v + o) * dpr - Math.round((v + o) * dpr))).toBeLessThan(1e-3);
    const isScreen = (v: number, max: number): boolean => Math.abs(v) < 1e-6 || Math.abs(v - max) < 1e-3;
    const check = (b: { x: number; y: number; w: number; h: number }): void => {
      for (const x of [b.x, b.x + b.w]) if (!isScreen(x, W)) dev(x, ox);
      for (const y of [b.y, b.y + b.h]) if (!isScreen(y, H)) dev(y, oy);
    };
    for (const e of px.edges) {
      check(e.px);
      expect((e.axis === 'v' ? e.px.w : e.px.h) * dpr).toBeCloseTo(px.E, 3);
    }
    for (const j of px.joints) {
      check(j.px);
      expect(j.px.w * dpr).toBeCloseTo(px.E, 3);
      if (j.kind !== 'through') expect(j.px.h).toBeCloseTo(j.px.w, 6);
    }
    for (const s of px.seps) check(s.px);
    for (const d of px.docks) check(d.px);
  }

  it('snaps to the device grid of the page at fractional ratios and offsets; strips abut their joints', () => {
    for (const dpr of [1, 1.25, 1.5, 2]) {
      const c = { w: Math.round(10 * dpr) / dpr, h: Math.round(19 * dpr) / dpr, ox: 3.3, oy: 1.7 };
      const r = lay(160, 50, allFour(), 60);
      const W = 160 * c.w + 5.5, H = 50 * c.h + 3.25;
      const m = iron(c, dpr);
      const px = dockFramePx(dockFrame(r), c, dpr, W, H, m);
      onGrid(px, c.ox, c.oy, dpr, W, H);
      // The top strip ends where the tl and tr joints begin.
      const top = px.edges.find((e) => e.dock === 'top')!;
      const tl = px.joints.find((j) => j.corner === 'tl')!;
      const tr = px.joints.find((j) => j.corner === 'tr')!;
      expect(top.px.x).toBeCloseTo(tl.px.x + tl.px.w, 6);
      expect(top.px.x + top.px.w).toBeCloseTo(tr.px.x, 6);
      expect(top.px.y).toBeCloseTo(tl.px.y, 6);
      // The left strip starts under the tl joint.
      const left = px.edges.find((e) => e.dock === 'left')!;
      expect(left.px.y).toBeCloseTo(tl.px.y + tl.px.h, 6);
      expect(left.px.x).toBeCloseTo(tl.px.x, 6);
      // The narrow case's elbow: the right strip ends on it, the edge row's strip starts after it.
      const br = px.joints.find((j) => j.corner === 'br')!;
      expect(br.kind).toBe('concave');
      const rv = px.edges.find((e) => e.dock === 'right' && e.axis === 'v')!;
      const rh = px.edges.find((e) => e.dock === 'right' && e.axis === 'h')!;
      expect(rv.px.y + rv.px.h).toBeCloseTo(br.px.y, 6);
      expect(rv.px.x).toBeCloseTo(br.px.x, 6);
      expect(rh.px.x).toBeCloseTo(br.px.x + br.px.w, 6);
      expect(rh.px.y).toBeCloseTo(br.px.y, 6);
      expect(rh.px.x + rh.px.w).toBeCloseTo(W, 6);
      // The cuts lie inside their dock's box and do not overlap.
      for (const d of px.docks) {
        for (const k of d.cuts) {
          expect(k.x).toBeGreaterThanOrEqual(-1e-6);
          expect(k.y).toBeGreaterThanOrEqual(-1e-6);
          expect(k.x + k.w).toBeLessThanOrEqual(d.px.w + 1e-6);
          expect(k.y + k.h).toBeLessThanOrEqual(d.px.h + 1e-6);
        }
        for (const [a, k] of d.cuts.entries())
          for (const q of d.cuts.slice(a + 1)) {
            const ox2 = Math.min(k.x + k.w, q.x + q.w) - Math.max(k.x, q.x);
            const oy2 = Math.min(k.y + k.h, q.y + q.h) - Math.max(k.y, q.y);
            expect(ox2 > 1e-6 && oy2 > 1e-6).toBe(false);
          }
      }
    }
  });

  it('border off: a zero gap leaves the surface whole', () => {
    const px = dockFramePx(dockFrame(lay(160, 50, allFour())), cell, 1, 1600, 950, { E: 10, hair: 1, surfaceGap: 0 });
    for (const d of px.docks) expect(d.cuts).toEqual([]);
  });

  it('dockInset: half a cell on the device grid, the other half on the right', () => {
    expect(dockInset(10, 1)).toEqual({ padL: 5, padR: 5 });
    expect(dockInset(9, 1)).toEqual({ padL: 5, padR: 4 });
    expect(dockInset(8.8, 1.25)).toEqual({ padL: 4.8, padR: 4 });
    expect(dockInset(10, 2)).toEqual({ padL: 5, padR: 5 });
  });

  it('a too-small layout has no frame', () => {
    const f = dockFrame(lay(50, 30));
    expect(f).toMatchObject({ docks: [], edges: [], joints: [], seps: [] });
    expect(dockFramePx(f, cell, 1, 500, 570, iron(cell, 1)).docks).toEqual([]);
  });
});
