// The legend on the map while any of its layers is lit: a small plate in
// the corner, a heading with a cross that puts all of them out, and a row
// for each colour, which puts its own out. In a small pane only the colours
// and the cross are left.

import { TERRAIN_COLORS, TERRAIN_LAYER, TERRAIN_NAMES, shownLayers } from '../map-layers';
import { alpha } from './popup';
import type { SurfaceColors } from '../../../src/theme/surface';
import { hack } from './pane';
import { type Rect, Svg, lineBase, width } from './svg';

const css = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
/** The ground's colours in the legend: those that are of a kind are one. */
const GROUND: readonly (readonly [name: string, of: string])[] = [['road', 'road'], ['city', 'city'], ['indoors', 'indoors'], ['caves', 'cavern'], ['fields', 'field'], ['forest', 'forest'], ['heights', 'hills'], ['water', 'water']];
const HEAD = 'Layers';
const groundColor = (of: string): string => css(TERRAIN_COLORS[TERRAIN_NAMES.indexOf(of)]!);

export interface LegendPart {
  /** A layer's id, `all`, or null: only the plate. */
  id: string | null;
  rect: Rect;
  tip: string;
}
export interface Legend {
  svg: Svg;
  at: { x: number; y: number };
  parts: LegendPart[];
}

/** `W`, `H`: the map, px; `px`: the terminal font's size; `over`: the part under the pointer. */
export function legend(ids: readonly string[], sf: SurfaceColors, W: number, H: number, px: number, dpr: number, over: string | null): Legend | null {
  const lit = shownLayers(ids);
  const ground = ids.includes(TERRAIN_LAYER);
  if (!lit.length && !ground) return null;
  const size = Math.max(10, Math.min(14, px * 0.8));
  const f = hack(size);
  const small = hack(size * 0.88);
  const line = Math.round(size * 1.62);
  const pad = Math.round(size * 0.6);
  const d = Math.round(size * 0.82);
  const gap = Math.round(size * 0.55);
  const cross = line;
  const rows = lit.map((k) => ({ id: k.id, label: k.label, color: css(k.color), tip: `Put out: ${k.label}` }));
  if (ground) rows.push({ id: TERRAIN_LAYER, label: 'Terrain', color: '', tip: 'Put out: Terrain' });
  const kinds = ground ? GROUND.map(([name, of]) => ({ name, color: groundColor(of) })) : [];
  const col = Math.max(0, ...kinds.map((k) => width(small, k.name))) + d + gap * 1.6;
  const fine = Math.round(size * 1.3);
  const wide = Math.max(width(small, HEAD) + gap + cross, ...rows.map((r) => d + gap + width(f, r.label)), ground ? 2 * col : 0) + 2 * pad;
  const high = (rows.length + 1) * line + 2 * pad * 0.7 + (ground ? Math.ceil(kinds.length / 2) * fine + gap * 0.6 : 0);
  const margin = Math.round(size * 0.7);
  const full = wide <= W * 0.62 && high <= H * 0.62;
  const w = Math.round(full ? wide : rows.length * (d + gap) + gap * 0.4 + cross + pad);
  const h = Math.round(full ? high : line + pad * 0.6);
  if (w + 2 * margin > W || h + 2 * margin > H) return null;
  const at = { x: margin, y: Math.round(H - margin - h) };

  const s = new Svg({ x: -8, y: -6, w: w + 16, h: h + 18 }, 1, dpr);
  s.box({ x: 0, y: 0, w, h }, { r: 4, border: alpha(sf.borderHot, 0.55), fill: [alpha(sf.bg, 0.86)], shadow: [{ y: 2, blur: 7, color: 'rgba(0,0,0,0.45)' }] });
  const parts: LegendPart[] = [{ id: null, rect: { x: 0, y: 0, w, h }, tip: '' }];
  const swatch = (x: number, y: number, color: string, faint: boolean): void => {
    if (color) return void s.box({ x, y, w: d, h: d }, { r: 2, fill: [faint ? alpha(color, 0.4) : color] });
    ['road', 'forest', 'water', 'hills'].forEach((n, i) => s.box({ x: x + ((i % 2) * d) / 2, y: y + (Math.floor(i / 2) * d) / 2, w: d / 2, h: d / 2 }, { fill: [alpha(groundColor(n), faint ? 0.4 : 1)] }));
  };
  const top = full ? pad * 0.7 : pad * 0.3;
  // Under the heading.
  const list = top + line;
  if (full) s.text(pad, Math.round(lineBase(small, top, line)), HEAD, small, { color: sf.dim });
  rows.forEach((r, i) => {
    const hot = over === r.id;
    const y = full ? list + i * line : top;
    const x = full ? pad : pad + i * (d + gap);
    const rect = full ? { x: 0, y, w, h: line } : { x: x - gap / 2, y: 0, w: d + gap, h };
    swatch(x, Math.round(y + (line - d) / 2), r.color, hot);
    if (full) {
      const base = Math.round(lineBase(f, y, line));
      s.text(x + d + gap, base, r.label, f, { color: hot ? sf.dim : sf.fg });
      if (hot) s.box({ x: x + d + gap, y: Math.round(y + line / 2), w: width(f, r.label), h: 1 }, { fill: [sf.dim] });
    }
    parts.push({ id: r.id, rect, tip: full ? r.tip : `${r.label}. Click: put out` });
  });
  if (full) {
    kinds.forEach((k, i) => {
      const half = Math.ceil(kinds.length / 2);
      const x = pad + Math.floor(i / half) * col;
      const y = list + rows.length * line + gap * 0.3 + (i % half) * fine;
      s.box({ x, y: Math.round(y + (fine - d * 0.8) / 2), w: d, h: Math.round(d * 0.8) }, { r: 1.5, fill: [k.color] });
      s.text(x + d + gap * 0.8, Math.round(lineBase(small, y, fine)), k.name, small, { color: sf.dim });
    });
  }
  const c = Math.round(size * 0.72);
  const box = { x: w - cross - 2, y: Math.round(top), w: cross, h: line };
  s.drawing(Math.round(box.x + (cross - c) / 2), Math.round(box.y + (line - c) / 2), c, 12, '<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>', over === 'all' ? sf.hot : sf.icon, 1.7);
  parts.push({ id: 'all', rect: box, tip: 'Put all layers out' });
  return { svg: s, at, parts };
}
