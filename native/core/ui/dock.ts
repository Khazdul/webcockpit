// The docks as the web client draws them (src/layout/dock-layer.ts), in the
// theme the dock look has: Iron, Braid or Light, each in a file of its own.
// `sky`: there is weather behind the docks, which Glass lets through; else
// its surface is full and only the textures on it are thinner, as there.

import type { LayoutResult } from '../../../src/layout/allocate';
import { dockFrame, dockFramePx, dockInset, edgeThickness } from '../../../src/layout/dock-frame';
import { themeMetrics } from '../../../src/layout/dock-themes/metrics';
import type { DockId } from '../../../src/layout/types';
import type { PaneGeom, RimSeg } from '../../../src/weather/protocol';
import type { DockTheme, Settings } from '../../../src/settings/types';
import { accentOn } from '../look';
import type { CellPx, SceneSheet } from '../sheets';
import { braidButtons, braidCut, braidEdges, braidGrain, braidHead, braidSurface } from './dock-braid';
import { ironEdges, ironEnds, ironHead, ironRivet, ironSurface } from './dock-iron';
import { lightEdges, lightHead, lightSurface } from './dock-light';
import { type DockArt, type Head, type Patch, across, dockInk, pin, putArms, putCuts } from './dock-parts';
import { mixSrgb, thin } from './ink';
import { type Rect, type Shadow, Svg } from './svg';

export type { Patch } from './dock-parts';

const SURFACE = { iron: ironSurface, braid: braidSurface, light: lightSurface } satisfies Record<DockTheme, unknown>;
const EDGES = { iron: ironEdges, braid: braidEdges, light: lightEdges } satisfies Record<DockTheme, unknown>;
const HEAD = { iron: ironHead, braid: braidHead, light: lightHead } satisfies Record<DockTheme, unknown>;

function artOf(r: LayoutResult, s: Readonly<Settings>, c: CellPx, W: number, H: number, sky: boolean): DockArt {
  const { theme, border } = s.dockLook;
  const m = themeMetrics(theme, edgeThickness(c, c.dpr), c.dpr);
  const f = dockFramePx(dockFrame(r), c, c.dpr, W, H, { ...m, surfaceGap: border ? m.surfaceGap : 0 });
  return { ink: dockInk(s, sky), c, f, m, border, patches: [], sheets: [] };
}

/** The docks of layout `r`: plain patches and sheets. */
export function drawDocks(r: LayoutResult, s: Readonly<Settings>, c: CellPx, W: number, H: number, sky: boolean): { patches: Patch[]; sheets: SceneSheet[] } {
  if (r.tooSmall) return { patches: [], sheets: [] };
  const { theme, border } = s.dockLook;
  const art = artOf(r, s, c, W, H, sky);
  if (!art.ink.clear) {
    const cut = theme === 'braid' && border && sky;
    for (const d of art.f.docks) {
      const svg = new Svg(d.px);
      if (cut) braidCut(svg, art, () => braidSurface(svg, d, art));
      else SURFACE[theme](svg, d, art);
      // Soft light needs few px.
      art.sheets.push({ key: d.id, svg, scale: 1 });
      if (theme === 'braid') art.sheets.push({ key: `${d.id}-grain`, svg: braidGrain(d, art, cut) });
    }
  }
  if (border) {
    if (theme !== 'braid') putCuts(art);
    EDGES[theme](art);
  }
  return { patches: art.patches, sheets: art.sheets };
}

/** The docks as the weather sees them (src/layout/dock-layer.ts `weatherGeometry`): what is glass, and where its rim faces the game. */
export function docksInWeather(r: LayoutResult, s: Readonly<Settings>, c: CellPx, W: number, H: number): PaneGeom[] {
  if (r.tooSmall) return [];
  const { f, m, border, ink } = artOf(r, s, c, W, H, true);
  const free = border ? m.free / c.dpr : 0;
  return f.docks.map((k): PaneGeom => {
    const rims = f.edges.filter((e) => e.dock === k.id).map((e): RimSeg => (e.axis === 'v' ? { side: e.side, a0: e.px.y, a1: e.px.y + e.px.h } : { side: e.side, a0: e.px.x, a1: e.px.x + e.px.w }));
    // The joints belong to the rims of the strips that turn there.
    for (const j of f.joints) {
      if (j.kind === 'through') continue;
      for (const a of j.arms) {
        if (a.dock !== k.id) continue;
        rims.push(a.side === 'l' || a.side === 'r' ? { side: a.side, a0: j.px.y, a1: j.px.y + j.px.h } : { side: a.side, a0: j.px.x, a1: j.px.x + j.px.w });
      }
    }
    const on = (side: RimSeg['side']): number => (rims.some((q) => q.side === side) ? free : 0);
    const { x, y, w, h } = k.px;
    return {
      id: `dock:${k.id}`, label: '', floating: false, z: 0, bg: null, clear: ink.clear, box: { x, y, w, h }, border: border ? m.band.px / c.dpr : 0, rims: joined(rims),
      x: x + on('l'), y: y + on('t'), w: w - on('l') - on('r'), h: h - on('t') - on('b'),
    };
  });
}
/** Rims that touch, as one. */
function joined(rims: RimSeg[]): RimSeg[] {
  const out: RimSeg[] = [];
  for (const q of rims.sort((a, b) => (a.side === b.side ? a.a0 - b.a0 : a.side < b.side ? -1 : 1))) {
    const last = out.at(-1);
    if (last?.side === q.side && q.a0 <= last.a1 + 0.5) last.a1 = Math.max(last.a1, q.a1);
    else out.push({ ...q });
  }
  return out;
}

/** What of the docks can be dragged and is under the pointer: a dock's edge, or the line between two of its panes (logical px). */
export type HotLine = { dock: DockId } | { line: Rect };

/** The amber line where a drag would take. */
export function hotSheets(hot: HotLine, r: LayoutResult, s: Readonly<Settings>, c: CellPx, W: number, H: number, sky: boolean): SceneSheet[] {
  if (r.tooSmall) return [];
  const { theme, border } = s.dockLook;
  const art = artOf(r, s, c, W, H, sky);
  const { light } = art.ink;
  const amber = accentOn(art.ink.page);
  const lit = (svg: Svg, b: Rect): void => void svg.box(b, { fill: [amber], shadow: glow });
  if ('line' in hot) {
    pin(art, 'hot', hot.line, (svg, b) => svg.box(b, { fill: [amber], shadow: theme === 'light' && light ? [] : [{ blur: 6, color: thin(amber, 0.5) }] }), 10);
    return art.sheets;
  }
  if (!border) return [];
  const { at, px } = art.m.grip;
  const glow: Shadow[] = theme === 'light' ? (light ? [] : [{ blur: 6, color: thin(amber, 0.5) }]) : !light ? [{ blur: 6, color: thin(amber, 0.75) }] : theme === 'iron' ? [{ blur: 4, color: thin(amber, 0.55) }] : [{ spread: art.m.hair / c.dpr, color: 'rgba(255,255,255,0.55)' }];
  art.f.edges.forEach((e, i) => {
    if (e.dock !== hot.dock) return;
    const b = across(e.side, e.px, at, px, c.dpr);
    // (Iron's brackets and rivets lie over it.)
    const [from, to] = theme === 'iron' ? ironEnds(art, e) : [0, 0];
    if (e.axis === 'v') pin(art, `hot${i}`, { ...b, y: b.y + from, h: b.h - from - to }, lit, 10);
    else pin(art, `hot${i}`, { ...b, x: b.x + from, w: b.w - from - to }, lit, 10);
  });
  art.f.joints.forEach((j, i) => {
    const arms = j.arms.filter((a) => a.dock === hot.dock);
    if (!arms.length) return;
    pin(art, `hot-joint${i}`, j.px, (svg) => {
      putArms(svg, { ...j, arms }, c.dpr, () => [[at, px, amber]]);
      if (theme === 'iron') ironRivet(svg, art, j);
    });
  });
  return art.sheets;
}

/** A docked pane's heading; the pane's corner is 0, 0. */
export function headSheet(h: Omit<Head, 'x' | 'border'>, s: Readonly<Settings>, c: CellPx, sky: boolean): SceneSheet {
  const { theme, border } = s.dockLook;
  return { key: '_head', svg: HEAD[theme]({ ...h, x: dockInset(c.w, c.dpr).padL, border }, dockInk(s, sky), c) };
}

/** The hover buttons of a docked pane, whose own ink would be `label`. */
export function dockButtons(s: Readonly<Settings>, label: string): string {
  const ink = dockInk(s, false);
  if (ink.light || s.dockLook.theme === 'light') return label;
  return s.dockLook.theme === 'braid' ? braidButtons(ink) : mixSrgb(ink.metal.lamp, 0.5, label);
}
