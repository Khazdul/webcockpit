// The docks' outline and the one frame round the game (ADR 0178; stage 82
// plan §1, §2 "New modules"). Pure: no DOM.
//
// Let I be the union of the game pane and the input row (a rectangle, or
// an L when the input row runs on under the right dock, `inputSpan` =
// `screen`). Every side of I that faces a shown dock gets an edge strip
// in the edge cell that `allocate` leaves there (DOCK_GAP): a vertical
// strip in the gap column, a horizontal one in the gap row, or, in the
// narrow case, in the right dock's edge row (`DockBox.edgeRow`). The strip
// lies against I; the rest of its cell is dock surface. At each end a strip
// either meets a joint (the neighbouring side of I has a strip too: a
// convex mitre at the game's corners, the concave elbow where the input
// row runs on under the right dock, or a `through` joint where a side
// strip passes from the game to the input row) or runs to the screen edge.
// Stretches where two docks meet (the gap column beside the top dock, the
// gap row under the side docks) are surface only.
//
//   +----+-+---------+-+----+     tl, tr: convex joints at the game's top corners
//   |left|E| top     |E|rght|     il, ir: through joints (game → input row)
//   |    tlEEEEEEEEEEtr|    |     bl, br: convex joints at the input row's bottom corners
//   |    E|  game     |E    |     (narrow case: br is the concave elbow at the game's
//   |    il-----------ir    |      bottom right, and the right dock's edge row
//   |    E|  input    |E    |      runs on to the screen edge)
//   +---blEEEEEEEEEEEEbr----+
//   |       bottom          |
//   +-----------------------+
//
// `dockFrame` works in cells on the layout result; `dockFramePx` snaps it
// to the page's device pixels the way `frameGeometry` does (src/panes/
// frame.ts): every edge of a strip, joint or separator is rounded on the
// device grid of the page from `PaneCell.ox/oy`, so a strip is equally thick
// everywhere and the joints are square. Screen edges are not snapped: a
// dock's box runs to the cockpit's box (`W` × `H`, the slack past the last
// whole cell included).

import type { LayoutResult, Rect } from './allocate';
import type { StripMetrics } from './dock-themes/metrics';
import type { DockId } from './types';

/** A side of a box. */
export type Side = 'l' | 'r' | 't' | 'b';

/** A dock's outline (cells). */
export interface FrameDock {
  id: DockId;
  /**
   * The dock's whole box: its rect, its edge cells (the gap column or row,
   * the edge row, the joints it owns) and the dock-to-dock stretches next to
   * it. The boxes of the shown docks and I tile the grid. Its screen sides
   * run on to the cockpit's edge in px (`dockFramePx`).
   */
  box: Rect;
  /** The sides of `box` on the screen's edge, in the order t, r, b, l. */
  screen: Side[];
}

/** What one end of a strip meets. */
export type StripEnd = 'screen' | 'joint';

/** A straight edge strip (cells). */
export interface FrameEdge {
  /** The dock whose box holds the strip. */
  dock: DockId;
  /**
   * The side of that dock the strip is on (the mockups' `data-side`): `l`
   * on the right dock (the game to its left), `r` on the left dock, `b` on
   * the top dock and on the right dock's edge row, `t` on the bottom dock.
   */
  side: Side;
  /** What the strip faces. */
  toward: 'game' | 'input';
  /** `v`: a vertical strip (side docks); `h`: a horizontal one. */
  axis: 'v' | 'h';
  /** The grid line of I's edge the strip lies against: an x for `v`, a y for `h`. */
  line: number;
  /**
   * Its extent along the line, grid lines (`a` < `b`): y for `v`, x for `h`.
   * A joint end is the joint's point; in px (`dockFramePx`) a strip that
   * meets the concave elbow stops at the elbow's box instead.
   */
  a: number;
  b: number;
  /** What its ends meet: `a` the start (top or left), `b` the end. */
  meetsA: StripEnd;
  meetsB: StripEnd;
}

/** A piece of strip that turns at a joint, from the joint outward. */
export interface FrameArm {
  /** The direction the arm's strip leaves the joint in. */
  dir: 'n' | 's' | 'e' | 'w';
  dock: DockId;
  side: Side;
  toward: 'game' | 'input';
}

/** Where the frame turns or changes what it faces (cells). */
export interface FrameJoint {
  /**
   * `tl`, `tr`: the game's top corners (the top dock's strip meets a side
   * dock's). `bl`, `br`: the input row's bottom corners (a side dock's
   * strip lands on the bottom dock's); in the narrow case `br` is the
   * concave elbow at the game's bottom right instead. `il`, `ir`: a side
   * strip passes from the game to the input row.
   */
  corner: 'tl' | 'tr' | 'bl' | 'br' | 'il' | 'ir';
  /** `convex`: a mitre round a corner of I; `concave`: the elbow; `through`: no turn, no arms. */
  kind: 'convex' | 'concave' | 'through';
  /** The dock whose box holds the joint. */
  dock: DockId;
  /** The corner point of I, grid lines. */
  x: number;
  y: number;
  /**
   * Which quadrant of the point the joint box lies in: `dx` -1 left of `x`,
   * 1 right; `dy` -1 above `y`, 1 below, 0 for a `through` joint (no
   * height).
   */
  dx: -1 | 1;
  dy: -1 | 0 | 1;
  /** The strips that turn here (none for `through`). */
  arms: FrameArm[];
}

/** A separator between stacked panes of a dock (cells): along the top of the lower pane(s). */
export interface FrameSep {
  dock: DockId;
  /** Its grid line (the lower pane's top). */
  y: number;
  /** Its extent, grid lines (`x0` < `x1`): pieces of touching panes merged. */
  x0: number;
  x1: number;
  /** The end that meets the dock's edge toward the game: `l` in the right dock, `r` in the left; null in the top/bottom dock or away from the game. */
  gameEnd: 'l' | 'r' | null;
}

/**
 * A docked heading's end at the edge toward the game (cells): the strip's
 * stretch beside a side dock's heading row, from the grid line at the game
 * (`x0` in the right dock, `x1` in the left) to the pane's edge. Light
 * carries the line through its heading on to the lit edge here (the pane
 * clips its own paint); the other themes draw nothing in it.
 */
export interface FrameNode {
  dock: DockId;
  /** The heading row's grid line (the pane's top). */
  y: number;
  /** Its extent, grid lines (`x0` < `x1`). */
  x0: number;
  x1: number;
  /** Which end of the heading meets the game: `l` in the right dock, `r` in the left. */
  gameEnd: 'l' | 'r';
}

/** The whole frame (cells). */
export interface DockFrame {
  cols: number;
  rows: number;
  /** I: the game pane and the input row (`LayoutResult.game`, `.input`). */
  game: Rect;
  input: Rect;
  docks: FrameDock[];
  edges: FrameEdge[];
  joints: FrameJoint[];
  seps: FrameSep[];
  nodes: FrameNode[];
}

const SIDES: readonly Side[] = ['t', 'r', 'b', 'l'];

/** The docks' outline, the frame round the game and the separators of layout `r`, in cells (see the file header). */
export function dockFrame(r: LayoutResult): DockFrame {
  const out: DockFrame = { cols: r.cols, rows: r.rows, game: r.game, input: r.input, docks: [], edges: [], joints: [], seps: [], nodes: [] };
  if (r.tooSmall) return out;
  const { cols, rows } = r;
  const G = r.game;
  const In = r.input;
  const narrow = r.inputSpan === 'screen';
  const L = r.docks.left, R = r.docks.right, T = r.docks.top, B = r.docks.bottom;
  const gx = G.x, gR = G.x + G.w, gy = G.y;
  const inTop = In.y, inBot = In.y + In.h;

  const addDock = (id: DockId, box: Rect): void => {
    const on: Record<Side, boolean> = { t: box.y === 0, r: box.x + box.w === cols, b: box.y + box.h === rows, l: box.x === 0 };
    out.docks.push({ id, box, screen: SIDES.filter((s) => on[s]) });
  };
  if (L) addDock('left', { x: 0, y: 0, w: gx, h: inBot });
  if (R) addDock('right', { x: gR, y: 0, w: cols - gR, h: narrow ? inTop : inBot });
  if (T) addDock('top', { x: gx, y: 0, w: G.w, h: gy });
  if (B) addDock('bottom', { x: 0, y: inBot, w: cols, h: rows - inBot });

  const edge = (e: FrameEdge): void => {
    if (e.b > e.a) out.edges.push(e);
  };
  const end = (joint: boolean): StripEnd => (joint ? 'joint' : 'screen');
  // The top dock's strip, along the game's top.
  if (T) edge({ dock: 'top', side: 'b', toward: 'game', axis: 'h', line: gy, a: gx, b: gR, meetsA: end(!!L), meetsB: end(!!R) });
  // The left dock's strip: beside the game, then beside the input row.
  if (L) {
    edge({ dock: 'left', side: 'r', toward: 'game', axis: 'v', line: gx, a: gy, b: inTop, meetsA: end(!!T), meetsB: 'joint' });
    edge({ dock: 'left', side: 'r', toward: 'input', axis: 'v', line: gx, a: inTop, b: inBot, meetsA: 'joint', meetsB: end(!!B) });
  }
  // The right dock's strip; in the narrow case it turns along the input row in the edge row.
  if (R) {
    edge({ dock: 'right', side: 'l', toward: 'game', axis: 'v', line: gR, a: gy, b: inTop, meetsA: end(!!T), meetsB: 'joint' });
    if (narrow) edge({ dock: 'right', side: 'b', toward: 'input', axis: 'h', line: inTop, a: gR, b: cols, meetsA: 'joint', meetsB: 'screen' });
    else edge({ dock: 'right', side: 'l', toward: 'input', axis: 'v', line: gR, a: inTop, b: inBot, meetsA: 'joint', meetsB: end(!!B) });
  }
  // The bottom dock's strip, along the input row's bottom.
  if (B) {
    const b = narrow ? cols : gR;
    edge({ dock: 'bottom', side: 't', toward: 'input', axis: 'h', line: inBot, a: gx, b, meetsA: end(!!L), meetsB: end(!narrow && !!R) });
  }

  const arm = (dir: FrameArm['dir'], dock: DockId, side: Side, toward: FrameArm['toward']): FrameArm => ({ dir, dock, side, toward });
  if (T && L) out.joints.push({ corner: 'tl', kind: 'convex', dock: 'left', x: gx, y: gy, dx: -1, dy: -1, arms: [arm('e', 'top', 'b', 'game'), arm('s', 'left', 'r', 'game')] });
  if (T && R) out.joints.push({ corner: 'tr', kind: 'convex', dock: 'right', x: gR, y: gy, dx: 1, dy: -1, arms: [arm('w', 'top', 'b', 'game'), arm('s', 'right', 'l', 'game')] });
  if (L) out.joints.push({ corner: 'il', kind: 'through', dock: 'left', x: gx, y: inTop, dx: -1, dy: 0, arms: [] });
  if (R && !narrow) out.joints.push({ corner: 'ir', kind: 'through', dock: 'right', x: gR, y: inTop, dx: 1, dy: 0, arms: [] });
  if (L && B) out.joints.push({ corner: 'bl', kind: 'convex', dock: 'bottom', x: gx, y: inBot, dx: -1, dy: 1, arms: [arm('n', 'left', 'r', 'input'), arm('e', 'bottom', 't', 'input')] });
  if (R && narrow) {
    out.joints.push({ corner: 'br', kind: 'concave', dock: 'right', x: gR, y: inTop, dx: 1, dy: -1, arms: [arm('n', 'right', 'l', 'game'), arm('e', 'right', 'b', 'input')] });
  } else if (R && B) {
    out.joints.push({ corner: 'br', kind: 'convex', dock: 'bottom', x: gR, y: inBot, dx: 1, dy: 1, arms: [arm('n', 'right', 'l', 'input'), arm('w', 'bottom', 't', 'input')] });
  }

  // Separators: along the top of every docked pane with a pane of its dock above it.
  for (const d of ['left', 'right', 'top', 'bottom'] as const) {
    const box = r.docks[d];
    if (!box) continue;
    const pieces = r.panes
      .filter((p) => p.dock === d && p.rect.y > box.rect.y)
      .map((p) => ({ y: p.rect.y, x0: p.rect.x, x1: p.rect.x + p.rect.w }))
      .sort((p, q) => p.y - q.y || p.x0 - q.x0);
    const merged: { y: number; x0: number; x1: number }[] = [];
    for (const p of pieces) {
      const last = merged[merged.length - 1];
      if (last && last.y === p.y && p.x0 <= last.x1) last.x1 = Math.max(last.x1, p.x1);
      else merged.push({ ...p });
    }
    const gameX = d === 'left' ? box.rect.x + box.rect.w : d === 'right' ? box.rect.x : null;
    for (const m of merged) {
      const gameEnd = d === 'left' && m.x1 === gameX ? 'r' : d === 'right' && m.x0 === gameX ? 'l' : null;
      out.seps.push({ dock: d, ...m, gameEnd });
    }
  }

  // The headings' ends at the game: every titled pane of a side dock against its edge toward the game.
  for (const p of r.panes) {
    if (!p.docked?.head) continue;
    if (p.dock === 'right' && R && p.rect.x === R.rect.x && p.rect.x > gR) out.nodes.push({ dock: 'right', y: p.rect.y, x0: gR, x1: p.rect.x, gameEnd: 'l' });
    else if (p.dock === 'left' && L && p.rect.x + p.rect.w === L.rect.x + L.rect.w && gx > p.rect.x + p.rect.w) out.nodes.push({ dock: 'left', y: p.rect.y, x0: p.rect.x + p.rect.w, x1: gx, gameEnd: 'r' });
  }
  return out;
}

// ------------------------------------------------------------------- px

/** The cell grid as the cockpit lays it out (CSS px; `ox`/`oy` the cockpit's place on the page, as `PaneCell`). */
export interface FrameCell {
  w: number;
  h: number;
  ox?: number;
  oy?: number;
}

/** A box in CSS px. */
export interface PxBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A dock's box in CSS px, relative to the cockpit. */
export interface DockPx extends FrameDock {
  /** The box, its screen sides at the cockpit's edges (0, `W`, `H`). */
  px: PxBox;
  /**
   * The parts of `px` the dock surface leaves uncovered toward the game
   * (the strips' and joints' first `metrics.surfaceGap` device px),
   * relative to `px`, disjoint. `surfacePath` makes the clip.
   */
  cuts: PxBox[];
}

/** A strip in CSS px, relative to the cockpit. */
export interface EdgePx extends FrameEdge {
  /** The strip's box: `E` thick against I's edge, from end to end (screen ends at the cockpit's edges). */
  px: PxBox;
  /** Its length and thickness (CSS px): the box "lying down" (the mockups' `--len`, `--t`). */
  len: number;
  t: number;
}

/** A joint in CSS px, relative to the cockpit. */
export interface JointPx extends FrameJoint {
  /** The joint box: `E` × `E` (`E` × 0 for a `through` joint). */
  px: PxBox;
}

/** A separator in CSS px, relative to the cockpit. */
export interface SepPx extends FrameSep {
  /** Its box: a hairline (`metrics.hair` device px) down from the line. */
  px: PxBox;
}

/** A heading's end at the game in CSS px, relative to the cockpit. */
export interface NodePx extends FrameNode {
  /** Its box: the strip's stretch beside the heading row, one row high. */
  px: PxBox;
}

/** The frame in CSS px (`dockFramePx`). */
export interface DockFramePx {
  /** The strip thickness, device px, and in CSS px. */
  E: number;
  e: number;
  dpr: number;
  docks: DockPx[];
  edges: EdgePx[];
  joints: JointPx[];
  seps: SepPx[];
  nodes: NodePx[];
}

/**
 * The edge strip's thickness in device px for a `cell` at `dpr`: the
 * smaller of a cell's width and half its height rounded up (10 at Hack 17,
 * dpr 1), so one thickness serves both orientations and the joints are
 * square (ADR 0178).
 */
export function edgeThickness(cell: { w: number; h: number }, dpr: number): number {
  const d = dpr > 0 ? dpr : 1;
  const wd = Math.round(cell.w * d);
  const hd = Math.round(cell.h * d);
  return Math.max(1, Math.min(wd, Math.ceil(hd / 2)));
}

/**
 * A docked pane's half-cell insets in CSS px (ADR 0178): the content
 * starts `padL` right of the pane's left edge and is `cellW - padL`
 * (`padR`) short of its right edge; `padL` is whole device px.
 */
export function dockInset(cellW: number, dpr: number): { padL: number; padR: number } {
  const d = dpr > 0 ? dpr : 1;
  const padL = round4(Math.round((cellW * d) / 2) / d);
  return { padL, padR: round4(cellW - padL) };
}

const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/**
 * `frame` in CSS px relative to the cockpit (see the file header): a
 * `cell` grid at `dpr` in a `W` × `H` cockpit, strips `metrics.E` device
 * px thick (`themeMetrics(theme, edgeThickness(cell, dpr), dpr)`), the
 * surface cut by `metrics.surfaceGap`.
 */
export function dockFramePx(
  frame: DockFrame,
  cell: FrameCell,
  dpr: number,
  W: number,
  H: number,
  metrics: Pick<StripMetrics, 'E' | 'surfaceGap' | 'hair'>,
): DockFramePx {
  const d = dpr > 0 ? dpr : 1;
  const ox = cell.ox ?? 0, oy = cell.oy ?? 0;
  const E = metrics.E;
  const e = round4(E / d);
  const gap = Math.max(0, Math.min(E, metrics.surfaceGap));
  const { cols, rows } = frame;
  // Grid lines to CSS px on the page's device grid; the screen edges as they are.
  const X = (c: number): number => (c <= 0 ? 0 : c >= cols ? W : round4(Math.round((ox + c * cell.w) * d) / d - ox));
  const Y = (r: number): number => (r <= 0 ? 0 : r >= rows ? H : round4(Math.round((oy + r * cell.h) * d) / d - oy));
  // Inner grid lines only (never a screen edge): the lines strips and joints lie against.
  const Xi = (c: number): number => round4(Math.round((ox + c * cell.w) * d) / d - ox);
  const Yi = (r: number): number => round4(Math.round((oy + r * cell.h) * d) / d - oy);
  const box = (x0: number, y0: number, x1: number, y1: number): PxBox => ({ x: x0, y: y0, w: round4(x1 - x0), h: round4(y1 - y0) });

  // A strip that ends at the concave elbow stops at the elbow's box (it lies inside the strips' run;
  // a convex joint lies past the strip's end).
  const concave = new Set(frame.joints.filter((j) => j.kind === 'concave').map((j) => `${j.x},${j.y}`));
  const at = (s: FrameEdge, t: number): string => (s.axis === 'v' ? `${s.line},${t}` : `${t},${s.line}`);
  const edges: EdgePx[] = frame.edges.map((s) => {
    let a = s.axis === 'v' ? Y(s.a) : X(s.a);
    let b = s.axis === 'v' ? Y(s.b) : X(s.b);
    if (s.meetsA === 'joint' && concave.has(at(s, s.a))) a = round4(a + e);
    if (s.meetsB === 'joint' && concave.has(at(s, s.b))) b = round4(b - e);
    const line = s.axis === 'v' ? Xi(s.line) : Yi(s.line);
    // The strip lies on the dock's side of the line.
    const lo = s.side === 'r' || s.side === 'b' ? round4(line - e) : line;
    const px = s.axis === 'v' ? box(lo, a, round4(lo + e), b) : box(a, lo, b, round4(lo + e));
    return { ...s, px, len: round4(b - a), t: e };
  });

  const joints: JointPx[] = frame.joints.map((j) => {
    const x = Xi(j.x), y = Yi(j.y);
    const x0 = j.dx < 0 ? round4(x - e) : x;
    const y0 = j.dy < 0 ? round4(y - e) : y;
    return { ...j, px: { x: x0, y: y0, w: e, h: j.dy === 0 ? 0 : e } };
  });

  // The uncovered part toward the game: I's rectangles grown by the gap.
  const g = round4(gap / d);
  const iRects: PxBox[] = [];
  if (frame.docks.length > 0 && g > 0) {
    for (const r of [frame.game, frame.input]) {
      if (r.w <= 0 || r.h <= 0) continue;
      const x0 = X(r.x), y0 = Y(r.y), x1 = X(r.x + r.w), y1 = Y(r.y + r.h);
      iRects.push(box(round4(x0 - g), round4(y0 - g), round4(x1 + g), round4(y1 + g)));
    }
  }
  const docks: DockPx[] = frame.docks.map((k) => {
    const x0 = X(k.box.x), y0 = Y(k.box.y), x1 = X(k.box.x + k.box.w), y1 = Y(k.box.y + k.box.h);
    const px = box(x0, y0, x1, y1);
    const local = iRects
      .map((r) => clipBox(r, px))
      .filter((r): r is PxBox => r !== null)
      .map((r) => ({ x: round4(r.x - px.x), y: round4(r.y - px.y), w: r.w, h: r.h }));
    return { ...k, px, cuts: disjoint(local) };
  });

  const hair = round4(Math.max(1, metrics.hair) / d);
  const seps: SepPx[] = frame.seps.map((s) => {
    const y = Yi(s.y);
    return { ...s, px: box(X(s.x0), y, X(s.x1), round4(y + hair)) };
  });

  const nodes: NodePx[] = frame.nodes.map((n) => ({ ...n, px: box(Xi(n.x0), Yi(n.y), Xi(n.x1), Yi(n.y + 1)) }));

  return { E, e, dpr: d, docks, edges, joints, seps, nodes };
}

/** The intersection of `a` and `b`, or null when it is empty. */
function clipBox(a: PxBox, b: PxBox): PxBox | null {
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  if (x1 - x0 <= 1e-6 || y1 - y0 <= 1e-6) return null;
  return { x: x0, y: y0, w: round4(x1 - x0), h: round4(y1 - y0) };
}

/** The union of `rs` as disjoint boxes (by coordinate compression, merged along rows). */
function disjoint(rs: readonly PxBox[]): PxBox[] {
  if (rs.length <= 1) return rs.map((r) => ({ ...r }));
  const xs = [...new Set(rs.flatMap((r) => [r.x, round4(r.x + r.w)]))].sort((a, b) => a - b);
  const ys = [...new Set(rs.flatMap((r) => [r.y, round4(r.y + r.h)]))].sort((a, b) => a - b);
  const inside = (x: number, y: number): boolean => rs.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const out: PxBox[] = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    const cy = (ys[j]! + ys[j + 1]!) / 2;
    let start: number | null = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const hit = inside((xs[i]! + xs[i + 1]!) / 2, cy);
      if (hit && start === null) start = i;
      if ((!hit || i + 2 === xs.length) && start !== null) {
        const stop = hit ? i + 1 : i;
        out.push({ x: xs[start]!, y: ys[j]!, w: round4(xs[stop]! - xs[start]!), h: round4(ys[j + 1]! - ys[j]!) });
        start = null;
      }
    }
  }
  return out;
}

/**
 * The surface's clip for dock `k` as SVG path data in its own box's
 * coordinates, for `clip-path: path(evenodd, '…')`: the box less its cuts;
 * moved by (`ox`, `oy`) for a surface that reaches past the box's top left.
 */
export function surfacePath(k: DockPx, ox = 0, oy = 0): string {
  const n = (v: number): string => String(round4(v));
  const rect = (r: PxBox): string => `M${n(r.x + ox)} ${n(r.y + oy)}H${n(r.x + ox + r.w)}V${n(r.y + oy + r.h)}H${n(r.x + ox)}Z`;
  return rect({ x: 0, y: 0, w: k.px.w, h: k.px.h }) + k.cuts.map(rect).join('');
}
