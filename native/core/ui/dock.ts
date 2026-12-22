// The docks as the web client's Iron theme draws them (src/layout/
// dock-themes/iron.css): the lantern's light on the surface, the iron band
// toward the game, scored separators, and the titles engraved in the iron.

import type { LayoutResult } from '../../../src/layout/allocate';
import { type EdgePx, dockFrame, dockFramePx, edgeThickness } from '../../../src/layout/dock-frame';
import { type StripRole, themeMetrics } from '../../../src/layout/dock-themes/metrics';
import { titlePx } from '../../../src/panes/frame';
import type { Settings } from '../../../src/settings/types';
import { dockLight } from '../../../src/theme/apply';
import { paneBorder, paneContentBg } from '../../../src/theme/color';
import type { CellPx, SceneSheet } from '../sheets';
import { type Metal, lch, metalOf, mixSrgb, thin } from './ink';
import { type Rect, type Stop, Svg, display, width } from './svg';

/** `[x, y, w, h, colour]`, logical px. */
export type Patch = [number, number, number, number, string];

interface Ink {
  metal: Metal;
  light: boolean;
  clear: boolean;
  plain: boolean;
}
export function dockInk(s: Readonly<Settings>): Ink {
  const { color, background } = s.dockLook;
  const light = dockLight(s);
  return { metal: metalOf(paneBorder(color, s.appearance.bg), light), light, clear: background === 'clear', plain: color === 'black' };
}
const engrave = (s: Readonly<Settings>): string => lch(paneBorder(s.dockLook.color, s.appearance.bg), 0.24, (c) => Math.min(c * 0.5, 0.035), 0.85);
const rivet = (m: Metal, light: boolean): Stop[] => {
  const pin = light ? '#ffffff' : mixSrgb(m.lamp, 0.7, '#ffffff');
  return [[0, pin], [0.3, pin], [0.52, m.lo], [0.74, m.lo], [0.96, 'transparent']];
};

/** The docks of layout `r`: plain patches, and the light and the rivets as sheets. */
export function drawDocks(r: LayoutResult, s: Readonly<Settings>, c: CellPx, W: number, H: number): { patches: Patch[]; sheets: SceneSheet[] } {
  const patches: Patch[] = [];
  const sheets: SceneSheet[] = [];
  if (r.tooSmall) return { patches, sheets };
  const { metal, light, clear } = dockInk(s);
  const { color, border } = s.dockLook;
  const m = themeMetrics('iron', edgeThickness(c, c.dpr), c.dpr);
  const f = dockFramePx(dockFrame(r), c, c.dpr, W, H, { ...m, surfaceGap: border ? m.surfaceGap : 0 });
  const u = 1 / c.dpr;
  const fill = paneContentBg(color, s.appearance.bg, !clear);
  for (const d of f.docks) {
    if (clear) break;
    const b = d.px;
    const svg = new Svg(b);
    const outline = `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}Z${d.cuts.map((q) => `M${b.x + q.x} ${b.y + q.y}h${q.w}v${q.h}h${-q.w}Z`).join('')}`;
    const at = svg.def((id) => `<clipPath id="${id}"><path clip-rule="evenodd" d="${outline}"/></clipPath>`);
    svg.group(`clip-path="${at}"`, () =>
      svg.box(b, light
        ? {
            fill: [
              { rx: b.w * 0.42, ry: 3 * c.h, cx: b.w / 2, cy: 0, stops: [[0, 'rgba(255,255,255,0.3)'], [1, 'transparent']] },
              { rx: b.w * 1.25, ry: b.h * 0.9, cx: b.w / 2, cy: b.h * 0.35, stops: [[0, 'rgba(255,253,245,0.42)'], [0.6, 'rgba(255,253,245,0.26)'], [1, 'rgba(255,253,245,0.2)']] },
              fill,
            ],
            shadow: [{ blur: 1.2 * c.h, color: 'rgba(122,90,42,0.16)', inset: true }],
          }
        : {
            fill: [{ rx: b.w * 1.2, ry: b.h * 0.8, cx: b.w / 2, cy: 0, stops: [[0, thin(metal.lamp, 0.09)], [0.55, thin(metal.lamp, 0.03)], [0.88, 'transparent']] }, fill],
            shadow: [{ blur: 1.3 * c.h, color: 'rgba(0,0,0,0.35)', inset: true }],
          }),
    );
    // Soft light needs few px, but its edge toward the game lies on whole ones.
    sheets.push({ key: d.id, svg, scale: 1 });
  }
  if (!border) return { patches, sheets };

  const cut = engrave(s);
  const lit = light ? 'rgba(255,255,255,0.75)' : thin(metal.hi, 0.8);
  const dark = light ? thin(metal.lo, 0.45) : metal.lo;
  const strip = (e: EdgePx): void => {
    const first = e.side === 'l' || e.side === 't';
    let contours = 0;
    /** From the game: `from` for `px` device px. */
    const put = (from: number, px: number, color: string): void => {
      if (px <= 0) return;
      const [a, n] = [from * u, px * u];
      const b = e.px;
      if (e.axis === 'v') patches.push([e.side === 'l' ? b.x + a : b.x + b.w - a - n, b.y, n, b.h, color]);
      else patches.push([b.x, e.side === 't' ? b.y + a : b.y + b.h - a - n, b.w, n, color]);
    };
    const role: Record<StripRole, (at: number, px: number) => void> = {
      glow: (at, px) => put(at, px, light ? 'rgba(255,255,255,0.55)' : thin(metal.lamp, 0.16)),
      contour: (at, px) => put(at, px, light ? (contours++ ? thin(metal.lo, 0.75) : cut) : 'rgba(0,0,0,0.9)'),
      'hair-game': (at, px) => (put(at, px, metal.iron), put(at, px, first ? lit : dark)),
      'hair-pane': (at, px) => (put(at, px, metal.iron), put(at, px, first ? dark : lit)),
      'body-game': (at, px) => (put(at, px, metal.iron), put(at, m.hair, 'rgba(0,0,0,0.14)')),
      'body-pane': (at, px) => (put(at, px, metal.iron), put(at + px - m.hair, m.hair, 'rgba(255,255,255,0.08)')),
      braid: () => {},
      line: (at, px) => put(at, px, metal.hi),
    };
    for (const k of m.marks) role[k.role](k.at, k.px);
  };
  f.edges.forEach(strip);
  // Rivets where the band runs into the screen, from the lit hairline to the dark one.
  const thick = m.marks.length > 5;
  const rc = thick ? m.marks[2]!.at * u : 0;
  const size = thick ? m.marks.at(-1)!.at * u - rc : 0;
  const pin = (key: string, x: number, y: number): void => {
    const b = { x, y, w: size, h: size };
    sheets.push({ key, svg: new Svg(b).box(b, { fill: [{ rx: size / 2, ry: size / 2, cx: size / 2, cy: size / 2, stops: rivet(metal, light) }] }) });
  };
  f.edges.forEach((e, i) => {
    if (!thick) return;
    const b = e.px;
    const across = e.side === 'l' ? b.x + rc : e.side === 't' ? b.y + rc : 0;
    const from = e.side === 'r' ? b.x + b.w - rc - size : e.side === 'b' ? b.y + b.h - rc - size : across;
    if (e.meetsA === 'screen') pin(`pin${i}a`, e.axis === 'v' ? from : b.x + rc, e.axis === 'v' ? b.y + rc : from);
    if (e.meetsB === 'screen') pin(`pin${i}b`, e.axis === 'v' ? from : b.x + b.w - rc - size, e.axis === 'v' ? b.y + b.h - rc - size : from);
  });
  // The corners: the band's middle crosses there.
  for (const j of f.joints) {
    if (j.arms.length === 0) continue;
    const b = j.px;
    for (const k of m.marks) {
      if (k.role === 'glow') continue;
      const [a, n] = [k.at * u, k.px * u];
      const color = k.role === 'contour' ? (light ? cut : 'rgba(0,0,0,0.9)') : k.role === 'hair-game' ? lit : k.role === 'hair-pane' ? dark : metal.iron;
      // An L round the corner, `a` px from the game on both sides.
      const x = j.dx > 0 ? b.x + a : b.x + b.w - a - n;
      const y = j.dy > 0 ? b.y + a : b.y + b.h - a - n;
      const [x0, x1] = j.dx > 0 ? [b.x, x + n] : [x, b.x + b.w];
      const [y0, y1] = j.dy > 0 ? [b.y, y + n] : [y, b.y + b.h];
      patches.push([x0, y, x1 - x0, n, color], [x, y0, n, y1 - y0, color]);
    }
  }
  for (const q of f.seps) {
    const b = q.px;
    const [score, lip] = light ? [thin(cut, 0.32), 'rgba(255,255,255,0.6)'] : clear ? [thin(metal.hi, 0.9), 'rgba(0,0,0,0.6)'] : ['rgba(0,0,0,0.8)', thin(metal.hi, 0.55)];
    patches.push([b.x, b.y, b.w, b.h, score], [b.x, b.y + b.h, b.w, b.h, lip]);
  }
  return { patches, sheets };
}

/** A docked pane's heading: the light spot, the forged rules and the title; the pane's corner is 0, 0. */
export function headSheet(title: string, s: Readonly<Settings>, c: CellPx, w: number): SceneSheet {
  const { metal: m, light, clear, plain } = dockInk(s);
  const font = { ...display(titlePx(c.h), 0.08), whole: true };
  const [rw, rh] = [5.5 * c.w, 2.6 * c.h];
  const tw = Math.min(width(font, title), w - 24);
  const right = Math.max(0, Math.min(2.4 * c.w, w - 15 - tw - 6));
  const area: Rect = { x: 0, y: 0, w: Math.min(w, Math.ceil(Math.max(2 * rw, 15 + tw + 6 + right + 2))), h: Math.ceil(rh + 2) };
  const svg = new Svg(area, c.dpr);
  if (!clear) svg.box(area, { fill: [{ rx: rw, ry: rh, cx: rw, cy: 0, stops: [[0, light ? 'rgba(255,255,255,0.4)' : thin(m.lamp, 0.14)], [1, 'transparent']] }] });
  const pen = light ? lch(m.lo, 0.27, (v) => v) : mixSrgb(lch(m.lamp, plain ? 0.75 : 0.8, (v) => v * (plain ? 0.72 : 0.75)), 0.88, '#ffffff');
  // The rules stand on the row's middle less one px (iron.css: the box's last px is empty).
  const top = (c.h - 1) / 2 - 2;
  const lit = light ? 'rgba(255,255,255,0.85)' : m.hi;
  const bars: [number, string][] = [[-1, lit], [0, lit], [1, m.iron], [2, m.lo]];
  // (Their drop shadows in iron.css never show: the clip cuts them off.)
  const rule = (d: string): void => {
    const clip = svg.def((id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
    svg.group(`clip-path="${clip}"`, () => bars.forEach(([dy, color]) => svg.box({ x: 0, y: Math.round(top) + dy, w: area.w, h: 1 }, { fill: [color] })));
  };
  rule(`M3 ${top + 1.5}L10 ${top}V${top + 3}Z`);
  const tail = Math.round(15 + tw + 6);
  if (right > 2) rule(`M${tail} ${top}L${tail + right} ${top + 1.5}L${tail} ${top + 3}Z`);
  const shadow = light
    ? [{ y: 1, color: 'rgba(255,255,255,0.7)' }]
    : [{ y: -1, color: 'rgba(0,0,0,0.85)' }, { y: 1, color: thin(pen, 0.22) }, { blur: 3, color: 'rgba(0,0,0,0.7)' }];
  // (A line of one em round the letters, in a box whose last px is empty.)
  svg.text(15, titleBase(font.size, c.h - 1), title, font, { color: pen, shadow });
  return { key: '_head', svg };
}
const titleBase = (size: number, h: number): number => {
  const [asc, desc] = [Math.round(0.976 * size), Math.round(0.372 * size)];
  return Math.round(((h - size) / 2 + (size - asc - desc) / 2 + asc) * 2) / 2;
};
