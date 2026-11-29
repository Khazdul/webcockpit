// The dock layer (ADR 0178; stage 82 plan §2): draws each shown dock as one
// unit behind its panes. The cockpit (cockpit.ts) calls `sync` from
// `relayoutNow` after the panes are placed and before the float holes are
// cut. Keyed diffing: an element is made when its key first shows, removed
// when it goes, and its style written only when its own values change.
//
//   .wc-cockpit [data-dock-theme=iron|braid|light] [data-dock-bg=themed|glass|clear] [data-dock-border=on|off]
//     .wc-dock [data-dock=left|right|top|bottom] [data-screen="t r b"] [data-light]
//              before the panes; its box is the dock's whole box (dock-frame.ts `FrameDock.box`:
//              its panes, the edge strip and the slack to the screen's edge); the tint tokens
//              (`--pane-bg`, `--pane-border`, `--pane-fill`, `--pane-shade-*`), the box
//              (`--dock-x/y/w/h`), the strip profile (`--edge`, `--hair`, `--strip-*`, `--mark-*`)
//       .wc-dock-surface > i.wc-dock-tex + i.wc-dock-light
//              the fill, the glass blur and the clip (the dock less its cuts toward the game,
//              `surfacePath`), all on this one element
//       .wc-dock-edge [data-side] [data-axis=v|h] [data-toward=game|input] [data-meets-a|b=screen|joint] [data-hot]
//              > i.wc-dock-edge-bg + i.wc-dock-edge-line + i.wc-dock-edge-orn
//              a strip, drawn lying down: a `--len` × `--t` box, x along the strip, y across it,
//              the game (or the input row) at the bottom, turned into place by a 90° matrix (so
//              one rule draws all four sides). `--off`: where it starts along the whole edge
//              (screen px), `--g`: the px at its bottom the surface leaves uncovered
//       .wc-dock-joint [data-corner=tl|tr|bl|br] [data-kind=convex|concave]
//         .wc-dock-arm [data-arm=n|s|e|w] > .wc-dock-edge[data-arm] …   one per strip that turns
//              here, over the whole E × E box, clipped on the diagonal (a mitre)
//         i    empty, over the joint box
//       .wc-dock-sep [data-game-end=l|r]   a separator between stacked panes (a hairline)
//
// The trap (plan §2 "Glass blur once per dock"): nothing on `.wc-dock` or
// above it gets `filter`, `opacity`, `mask`, `transform` or `will-change`,
// and no `clip-path` but the float holes' (float-holes.ts): each makes the
// dock a backdrop root and the surface's glass would blur nothing. The
// strips' transforms are on siblings of the surface, never its ancestors.
//
// `weatherGeometry()` gives what the weather needs of the docks (part D
// wires it into `measureGeometry`): until then the docks are not sent.

import { dockLight, dockTokens } from '../theme/apply';
import type { DockLook, Settings } from '../settings/types';
import { type DockFrame, type DockFramePx, type DockPx, type EdgePx, type FrameCell, type JointPx, type PxBox, type SepPx, type Side, dockFramePx, edgeThickness, surfacePath } from './dock-frame';
import { type StripMetrics, themeMetrics } from './dock-themes/metrics';
import type { DockId } from './types';

/** A stretch of a dock's outline that faces the game or the input row (screen px along that side). */
export interface DockRim {
  /** The side of the dock's box (`l` for the right dock, as `FrameEdge.side`). */
  side: Side;
  /** Its extent along the side, cockpit px: y for `l`/`r`, x for `t`/`b` (`a0` < `a1`). */
  a0: number;
  a1: number;
}

/**
 * A dock for the weather (part D, plan §4), shaped as the weather's
 * `PaneGeom` plus `rims`: one entry per shown dock, cockpit px.
 */
export interface DockWeather {
  /** `dock:<id>`. */
  id: string;
  dock: DockId;
  /** The surface box: the dock's box with its game-facing sides moved in to the band's outer edge (`StripMetrics.free`). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The dock's whole box. */
  box: PxBox;
  /** The band's thickness, CSS px; 0 with the border off. */
  border: number;
  /** The stretches of the outline that are rim (face the game or the input row); square corners, never a plate. */
  rims: DockRim[];
  floating: false;
  z: 0;
  /** The background is clear (no surface). */
  clear: boolean;
  /** The tint, only for glass with a tint other than the page's (themed is opaque: null). */
  bg: string | null;
  label: '';
}

/** The cockpit's view for `sync`: its size (CSS px) and the device pixel ratio. */
export interface DockView {
  W: number;
  H: number;
  dpr: number;
}

export interface DockLayer {
  /**
   * Draws the docks of `frame` (null: none, e.g. too small) in `look`, on
   * the grid `cell`, under `settings`' appearance, in a cockpit `view`.
   */
  sync(frame: DockFrame | null, look: Readonly<DockLook>, cell: FrameCell, settings: Readonly<Settings>, view: DockView): void;
  /** Marks the edge strip of `dock` (and its arms) hot (a grip under the pointer or dragged); null: none. */
  setHot(dock: DockId | null): void;
  /** The docks for the weather, as of the last `sync` (see `DockWeather`). */
  weatherGeometry(): DockWeather[];
  /** The last frame in px (null before a sync with docks). */
  readonly px: DockFramePx | null;
  /** The strip profile of the last sync (null before one). */
  readonly metrics: StripMetrics | null;
  /** Removes every dock element. */
  clear(): void;
}

const r4 = (v: number): number => Math.round(v * 1e4) / 1e4;
const px = (v: number): string => `${r4(v)}px`;

/** The transform that turns a `len` × `t` box lying down into a strip on `side` (the mockups' scheme). */
export function stripTransform(side: Side, t: number): string {
  // l: (x, y) → (t − y, x); r: (y, x); t: (x, t − y); b: as is.
  if (side === 'l') return `matrix(0, 1, -1, 0, ${r4(t)}, 0)`;
  if (side === 'r') return 'matrix(0, 1, 1, 0, 0, 0)';
  if (side === 't') return `matrix(1, 0, 0, -1, 0, ${r4(t)})`;
  return 'none';
}

/**
 * The clip of a joint's arm (`polygon`): the half of the joint box on the
 * arm's side of the diagonal through the frame's corner. A vertical arm
 * (n, s) of a convex joint keeps the corner beside the game corner along
 * the box's bottom or top; a concave elbow the other way round.
 */
export function armClip(j: Pick<JointPx, 'dx' | 'dy' | 'kind'>, dir: 'n' | 's' | 'e' | 'w'): string {
  // The frame's corner in the box (0 or 100 %): a box left of the corner has it on its right.
  const cx = j.dx < 0 ? 1 : 0;
  const cy = j.dy < 0 ? 1 : 0;
  const vertical = dir === 'n' || dir === 's';
  const third = vertical !== (j.kind === 'concave') ? [1 - cx, cy] : [cx, 1 - cy];
  const p = (x: number, y: number): string => `${x * 100}% ${y * 100}%`;
  return `polygon(${p(cx, cy)}, ${p(third[0]!, third[1]!)}, ${p(1 - cx, 1 - cy)})`;
}

/** The marks as CSS variables: `--mark-<role>[-n]-at` and `--mark-<role>[-n]` (CSS px; `-2` for a role's second mark). */
function stripVars(m: StripMetrics, dpr: number, border: boolean): Record<string, string> {
  const c = (n: number): string => px(n / dpr);
  const out: Record<string, string> = {
    '--edge': c(m.E),
    '--hair': c(m.hair),
    '--strip-free': c(m.free),
    '--strip-band-at': c(m.band.at),
    '--strip-band': c(m.band.px),
    '--strip-gap': c(border ? m.surfaceGap : 0),
    '--strip-grip-at': c(m.grip.at),
    '--strip-grip': c(m.grip.px),
  };
  const seen = new Map<string, number>();
  for (const k of m.marks) {
    const n = (seen.get(k.role) ?? 0) + 1;
    seen.set(k.role, n);
    const name = `--mark-${k.role}${n > 1 ? `-${n}` : ''}`;
    out[`${name}-at`] = c(k.at);
    out[name] = c(k.px);
  }
  return out;
}

/** Writes `vars` as properties of `el` where they differ from the last write (`last`). */
function writeVars(el: HTMLElement, vars: Record<string, string>, last: Map<string, string>): void {
  for (const [k, v] of Object.entries(vars)) {
    if (last.get(k) === v) continue;
    el.style.setProperty(k, v);
    last.set(k, v);
  }
  for (const k of [...last.keys()]) {
    if (k in vars) continue;
    el.style.removeProperty(k);
    last.delete(k);
  }
}

function placeBox(el: HTMLElement, b: PxBox): void {
  const st = el.style;
  st.left = px(b.x);
  st.top = px(b.y);
  st.width = px(b.w);
  st.height = px(b.h);
}

/** An element with a key of what it was last drawn with. */
interface Keyed {
  el: HTMLElement;
  key: string;
}

interface DockEls {
  el: HTMLDivElement;
  surface: HTMLDivElement;
  key: string;
  clip: string;
  vars: Map<string, string>;
  edges: Map<string, Keyed & { owner: DockId; line: HTMLElement[] }>;
  joints: Map<string, Keyed & { arms: { el: HTMLElement; owner: DockId }[] }>;
  seps: Map<string, Keyed>;
}

export function dockLayer(root: HTMLElement, after: () => Element | null): DockLayer {
  const doc = root.ownerDocument;
  const docks = new Map<DockId, DockEls>();
  let last: DockFramePx | null = null;
  let lastMetrics: StripMetrics | null = null;
  let lastLook: Readonly<DockLook> | null = null;
  let lastSettings: Readonly<Settings> | null = null;
  let hot: DockId | null = null;
  const rootKey = { theme: '', bg: '', border: '' };

  const make = (tag: string, cls: string): HTMLElement => {
    const e = doc.createElement(tag);
    e.className = cls;
    return e;
  };
  const edgeEl = (): HTMLElement => {
    const e = make('div', 'wc-dock-edge');
    e.append(make('i', 'wc-dock-edge-bg'), make('i', 'wc-dock-edge-line'), make('i', 'wc-dock-edge-orn'));
    return e;
  };
  /** Lays a strip of `side`, `len` × `t` lying down, into box `b` (relative to its parent). */
  const layStrip = (e: HTMLElement, b: PxBox, side: Side, off: number, gap: number): void => {
    const v = side === 'l' || side === 'r';
    const len = v ? b.h : b.w;
    const t = v ? b.w : b.h;
    const st = e.style;
    st.left = px(b.x);
    st.top = px(b.y);
    st.width = px(len);
    st.height = px(t);
    st.transform = stripTransform(side, t);
    st.setProperty('--t', px(t));
    st.setProperty('--len', px(len));
    st.setProperty('--off', px(off));
    st.setProperty('--g', px(gap));
  };

  const dockEls = (id: DockId): DockEls => {
    let d = docks.get(id);
    if (d) return d;
    const el = make('div', 'wc-dock') as HTMLDivElement;
    el.dataset.dock = id;
    el.setAttribute('aria-hidden', 'true');
    const surface = make('div', 'wc-dock-surface') as HTMLDivElement;
    surface.append(make('i', 'wc-dock-tex'), make('i', 'wc-dock-light'));
    el.append(surface);
    // Before the panes: after the last dock, else after the anchor (the input row).
    const prev = [...docks.values()].pop()?.el ?? after();
    if (prev) prev.after(el);
    else root.prepend(el);
    d = { el, surface, key: '', clip: '', vars: new Map(), edges: new Map(), joints: new Map(), seps: new Map() };
    docks.set(id, d);
    return d;
  };

  const markHot = (): void => {
    for (const d of docks.values()) {
      for (const e of d.edges.values()) e.el.toggleAttribute('data-hot', e.owner === hot);
      for (const j of d.joints.values()) for (const a of j.arms) a.el.toggleAttribute('data-hot', a.owner === hot);
    }
  };

  const setRoot = (look: Readonly<DockLook>): void => {
    const border = look.border ? 'on' : 'off';
    if (rootKey.theme !== look.theme) root.dataset.dockTheme = rootKey.theme = look.theme;
    if (rootKey.bg !== look.background) root.dataset.dockBg = rootKey.bg = look.background;
    if (rootKey.border !== border) root.dataset.dockBorder = rootKey.border = border;
  };

  const syncDock = (d: DockEls, k: DockPx, f: DockFramePx, vars: Record<string, string>, light: boolean, gap: number): void => {
    const key = `${k.px.x},${k.px.y},${k.px.w},${k.px.h}|${k.screen.join(' ')}`;
    if (key !== d.key) {
      d.key = key;
      placeBox(d.el, k.px);
      d.el.dataset.screen = k.screen.join(' ');
    }
    d.el.toggleAttribute('data-light', light);
    writeVars(d.el, { ...vars, '--dock-x': px(k.px.x), '--dock-y': px(k.px.y), '--dock-w': px(k.px.w), '--dock-h': px(k.px.h) }, d.vars);
    const clip = k.cuts.length ? `path(evenodd, "${surfacePath(k)}")` : '';
    if (clip !== d.clip) {
      d.clip = clip;
      if (clip) d.surface.style.clipPath = clip;
      else d.surface.style.removeProperty('clip-path');
    }
    const rel = (b: PxBox): PxBox => ({ x: r4(b.x - k.px.x), y: r4(b.y - k.px.y), w: b.w, h: b.h });

    // The strips of this dock.
    const edges = f.edges.filter((e) => e.dock === k.id);
    const seenE = new Set<string>();
    for (const s of edges) {
      const id = `${s.side}|${s.toward}|${s.axis}|${s.line}|${s.a}`;
      seenE.add(id);
      let e = d.edges.get(id);
      if (!e) {
        const el = edgeEl();
        d.el.append(el);
        e = { el, key: '', owner: s.dock, line: [] };
        d.edges.set(id, e);
      }
      const b = rel(s.px);
      const off = s.axis === 'v' ? s.px.y : s.px.x;
      const ek = `${b.x},${b.y},${b.w},${b.h}|${s.meetsA}|${s.meetsB}|${off}|${gap}`;
      if (ek === e.key) continue;
      e.key = ek;
      const ds = e.el.dataset;
      ds.side = s.side;
      ds.axis = s.axis;
      ds.toward = s.toward;
      ds.meetsA = s.meetsA;
      ds.meetsB = s.meetsB;
      layStrip(e.el, b, s.side, off, gap);
    }
    for (const [id, e] of [...d.edges]) {
      if (seenE.has(id)) continue;
      e.el.remove();
      d.edges.delete(id);
    }

    // The joints this dock holds (a `through` joint draws nothing: the strip runs on).
    const joints = f.joints.filter((j) => j.dock === k.id && j.kind !== 'through');
    const seenJ = new Set<string>();
    for (const j of joints) {
      const id = `${j.corner}|${j.kind}`;
      seenJ.add(id);
      const b = rel(j.px);
      const jk = `${b.x},${b.y},${b.w},${b.h}|${j.arms.map((a) => `${a.dir}${a.side}${a.toward}${a.dock}`).join(',')}|${gap}`;
      let e = d.joints.get(id);
      if (e && e.key === jk) continue;
      if (!e) {
        const el = make('div', 'wc-dock-joint');
        d.el.append(el);
        e = { el, key: '', arms: [] };
        d.joints.set(id, e);
      }
      e.key = jk;
      e.el.dataset.corner = j.corner;
      e.el.dataset.kind = j.kind;
      placeBox(e.el, b);
      e.el.replaceChildren();
      e.arms = [];
      for (const a of j.arms) {
        const arm = make('div', 'wc-dock-arm');
        arm.dataset.arm = a.dir;
        arm.style.clipPath = armClip(j, a.dir);
        const s = edgeEl();
        const ds = s.dataset;
        ds.arm = a.dir;
        ds.side = a.side;
        ds.axis = a.side === 'l' || a.side === 'r' ? 'v' : 'h';
        ds.toward = a.toward;
        const v = ds.axis === 'v';
        layStrip(s, { x: 0, y: 0, w: j.px.w, h: j.px.h }, a.side, v ? j.px.y : j.px.x, gap);
        arm.append(s);
        e.el.append(arm);
        e.arms.push({ el: s, owner: a.dock });
      }
      e.el.append(make('i', ''));
    }
    for (const [id, e] of [...d.joints]) {
      if (seenJ.has(id)) continue;
      e.el.remove();
      d.joints.delete(id);
    }

    // The separators between stacked panes.
    const seps = f.seps.filter((s) => s.dock === k.id);
    const seenS = new Set<string>();
    seps.forEach((s: SepPx, i) => {
      const id = String(i);
      seenS.add(id);
      let e = d.seps.get(id);
      if (!e) {
        const el = make('div', 'wc-dock-sep');
        d.el.append(el);
        e = { el, key: '' };
        d.seps.set(id, e);
      }
      const b = rel(s.px);
      const sk = `${b.x},${b.y},${b.w},${b.h}|${s.gameEnd ?? ''}`;
      if (sk === e.key) return;
      e.key = sk;
      placeBox(e.el, b);
      if (s.gameEnd) e.el.dataset.gameEnd = s.gameEnd;
      else delete e.el.dataset.gameEnd;
    });
    for (const [id, e] of [...d.seps]) {
      if (seenS.has(id)) continue;
      e.el.remove();
      d.seps.delete(id);
    }
  };

  const clearAll = (): void => {
    for (const d of docks.values()) d.el.remove();
    docks.clear();
    last = null;
  };

  return {
    sync(frame, look, cell, settings, view) {
      setRoot(look);
      lastLook = look;
      lastSettings = settings;
      const dpr = view.dpr > 0 ? view.dpr : 1;
      const E = edgeThickness(cell, dpr);
      const m = themeMetrics(look.theme, E, dpr);
      lastMetrics = m;
      if (!frame || frame.docks.length === 0) {
        clearAll();
        return;
      }
      const f = dockFramePx(frame, cell, dpr, view.W, view.H, { E: m.E, hair: m.hair, surfaceGap: look.border ? m.surfaceGap : 0 });
      last = f;
      const gap = look.border ? r4(m.surfaceGap / dpr) : 0;
      const vars = { ...dockTokens(settings), ...stripVars(m, dpr, look.border) };
      const light = dockLight(settings);
      const shown = new Set<DockId>();
      for (const k of f.docks) {
        shown.add(k.id);
        syncDock(dockEls(k.id), k, f, vars, light, gap);
      }
      for (const [id, d] of [...docks]) {
        if (shown.has(id)) continue;
        d.el.remove();
        docks.delete(id);
      }
      markHot();
    },
    setHot(dock) {
      if (dock === hot) return;
      hot = dock;
      markHot();
    },
    weatherGeometry() {
      const f = last, m = lastMetrics, look = lastLook, s = lastSettings;
      if (!f || !m || !look || !s) return [];
      const dpr = f.dpr;
      const free = look.border ? m.free / dpr : 0;
      const tint = dockTokens(s)['--pane-bg']!.toLowerCase();
      const page = s.appearance.bg.toLowerCase();
      const bg = look.background === 'glass' && tint !== page ? tint : null;
      return f.docks.map((k): DockWeather => {
        const rims: DockRim[] = f.edges
          .filter((e: EdgePx) => e.dock === k.id)
          .map((e) => (e.axis === 'v' ? { side: e.side, a0: e.px.y, a1: r4(e.px.y + e.px.h) } : { side: e.side, a0: e.px.x, a1: r4(e.px.x + e.px.w) }));
        // The joints' boxes belong to the rims of the strips that turn there.
        for (const j of f.joints) {
          if (j.kind === 'through') continue;
          for (const a of j.arms) {
            if (a.dock !== k.id) continue;
            const v = a.side === 'l' || a.side === 'r';
            rims.push(v ? { side: a.side, a0: j.px.y, a1: r4(j.px.y + j.px.h) } : { side: a.side, a0: j.px.x, a1: r4(j.px.x + j.px.w) });
          }
        }
        const sides = new Set(rims.map((r) => r.side));
        let { x, y, w, h } = k.px;
        if (sides.has('l')) { x += free; w -= free; }
        if (sides.has('r')) w -= free;
        if (sides.has('t')) { y += free; h -= free; }
        if (sides.has('b')) h -= free;
        return {
          id: `dock:${k.id}`,
          dock: k.id,
          x: r4(x),
          y: r4(y),
          w: r4(w),
          h: r4(h),
          box: { ...k.px },
          border: look.border ? r4(m.band.px / dpr) : 0,
          rims: mergeRims(rims),
          floating: false,
          z: 0,
          clear: look.background === 'clear',
          bg,
          label: '',
        };
      });
    },
    get px() {
      return last;
    },
    get metrics() {
      return lastMetrics;
    },
    clear() {
      clearAll();
      hot = null;
    },
  };
}

/** `rims` with touching stretches of one side merged, sorted by side and start. */
function mergeRims(rims: readonly DockRim[]): DockRim[] {
  const sorted = [...rims].sort((a, b) => a.side.localeCompare(b.side) || a.a0 - b.a0);
  const out: DockRim[] = [];
  for (const r of sorted) {
    const p = out[out.length - 1];
    if (p && p.side === r.side && r.a0 <= p.a1 + 1e-3) p.a1 = Math.max(p.a1, r.a1);
    else out.push({ ...r });
  }
  return out;
}
