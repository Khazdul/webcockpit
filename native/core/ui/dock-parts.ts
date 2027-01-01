// What the docks' three themes share (dock.ts): the colours of a look, the
// strip toward the game as stripes across it, and the joints whose two arms
// meet on the diagonal. The shapes are the web client's own
// (src/layout/dock-frame.ts, dock-themes/metrics.ts).

import type { DockFramePx, JointPx, PxBox, Side } from '../../../src/layout/dock-frame';
import { armClip } from '../../../src/layout/dock-layer';
import type { StripMetrics } from '../../../src/layout/dock-themes/metrics';
import type { Settings } from '../../../src/settings/types';
import { dockLight } from '../../../src/theme/apply';
import { paneBorder, paneContentBg } from '../../../src/theme/color';
import type { CellPx, SceneSheet } from '../sheets';
import { type Metal, lch, metalOf, mixLab, thin } from './ink';
import { type Rect, Svg } from './svg';

/** `[x, y, w, h, colour]`, logical px; `SKY` for a colour: the page with the weather on it. */
export type Patch = [number, number, number, number, string];
export const SKY = 'sky';
/** A stripe across a strip: device px from the game, thickness, colour. */
export type Stripe = [number, number, string];

export interface DockInk {
  metal: Metal;
  /** The tint's border colour, all else comes of it. */
  border: string;
  light: boolean;
  clear: boolean;
  /** Glass: with no weather behind it the web paints it full, only its textures are thinner. */
  glass: boolean;
  /** There is weather behind the panes. */
  sky: boolean;
  /** The tint Plain. */
  plain: boolean;
  color: string;
  /** The surface, the page beside it. */
  fill: string;
  page: string;
  /** Paper's cut lines, its titles' ink, the shade at its edges (layout.css). */
  engrave: string;
  ink: string;
  shade: string;
}
/** What is left of a glass's own colour over the weather (weather.css, without the blur). */
export const GLASS = 0.64;
export function dockInk(s: Readonly<Settings>, sky: boolean): DockInk {
  const { color, background } = s.dockLook;
  const page = s.appearance.bg;
  const light = dockLight(s);
  const border = paneBorder(color, page);
  const fill = paneContentBg(color, page, true);
  const most = (k: number, top: number) => (c: number): number => Math.min(c * k, top);
  return {
    metal: metalOf(border, light),
    border,
    light,
    clear: background === 'clear',
    glass: background === 'glass',
    sky,
    plain: color === 'black',
    color,
    fill: sky && background === 'glass' ? thin(fill, GLASS) : fill,
    page,
    engrave: lch(border, 0.24, most(0.5, 0.035), 0.85),
    ink: lch(border, 0.3, most(0.9, 0.06)),
    shade: thin(mixLab(lch(border, 0.48, most(1.2, 0.07)), 0.5, '#7a5a2a'), 0.2),
  };
}

/** What a theme draws with, and on. A sheet whose key begins with `pin` lies over the patches. */
export interface DockArt {
  ink: DockInk;
  c: CellPx;
  f: DockFramePx;
  m: StripMetrics;
  /** Off: no edge and no separators. */
  border: boolean;
  patches: Patch[];
  sheets: SceneSheet[];
}

/** The part of a strip on `side` in box `b` that is `px` device px thick, `at` from the game. */
export function across(side: Side, b: PxBox, at: number, px: number, dpr: number): Rect {
  const [a, n] = [at / dpr, px / dpr];
  if (side === 'l') return { x: b.x + a, y: b.y, w: n, h: b.h };
  if (side === 'r') return { x: b.x + b.w - a - n, y: b.y, w: n, h: b.h };
  if (side === 't') return { x: b.x, y: b.y + a, w: b.w, h: n };
  return { x: b.x, y: b.y + b.h - a - n, w: b.w, h: n };
}
export function putStripes(art: DockArt, side: Side, b: PxBox, list: readonly Stripe[]): void {
  for (const [at, px, color] of list) {
    if (px <= 0) continue;
    const r = across(side, b, at, px, art.c.dpr);
    art.patches.push([r.x, r.y, r.w, r.h, color]);
  }
}
/** A small sheet over the patches, drawn as if box `b` lay at 0, 0; `room` px round it. */
export function pin(art: DockArt, key: string, b: PxBox, draw: (svg: Svg, b: Rect) => void, room = 0): void {
  const own = { x: 0, y: 0, w: b.w, h: b.h };
  const svg = new Svg({ x: -room, y: -room, w: b.w + 2 * room, h: b.h + 2 * room }, art.c.dpr);
  draw(svg, own);
  art.sheets.push({ key: `pin-${key}`, svg, at: { x: b.x, y: b.y } });
}
/** A joint's two arms in its own box, each on its half of it. */
export function putArms(svg: Svg, j: JointPx, dpr: number, stripes: (side: Side) => readonly Stripe[]): void {
  const box = { ...j.px, x: 0, y: 0 };
  for (const arm of j.arms) {
    const at = [...armClip(j, arm.dir, Math.round(j.px.w * dpr), dpr).matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)];
    const d = at.map(([, x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
    const clip = svg.def((id) => `<clipPath id="${id}"><path d="${d}Z"/></clipPath>`);
    svg.group(`clip-path="${clip}"`, () => {
      for (const [from, px, color] of stripes(arm.side)) if (px > 0) svg.box(across(arm.side, box, from, px, dpr), { fill: [color] });
    });
  }
}
/** The separators between stacked panes: a line, and its lip under it. */
export function putSeps(art: DockArt, line: string, lip: string): void {
  for (const { px: b } of art.f.seps) art.patches.push([b.x, b.y, b.w, b.h, line], [b.x, b.y + b.h, b.w, b.h, lip]);
}
/** Where the surface leaves the strip free, the page shows. */
export function putCuts(art: DockArt): void {
  if (art.ink.clear) return;
  for (const d of art.f.docks) for (const q of d.cuts) art.patches.push([d.px.x + q.x, d.px.y + q.y, q.w, q.h, art.ink.sky ? SKY : art.ink.page]);
}

/** A docked pane's heading; the pane's corner is 0, 0. */
export interface Head {
  title: string;
  /** The pane's width, logical px. */
  w: number;
  /** Where the content begins (`--dock-title-x`). */
  x: number;
  border: boolean;
  /** The pane is under the pointer: the row shows what to drag it by. */
  hot: boolean;
  /** The title is gone from here on, under the hover buttons. */
  until: number | null;
}
/** Draws a title, faded out before `until`. */
export function faded(svg: Svg, h: Head, c: CellPx, draw: () => void): void {
  if (h.until === null) return void draw();
  const [a, b] = [h.until - 1.5 * c.w, h.until];
  const fade = svg.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${a}" y1="0" x2="${b}" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
  const mask = svg.def((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="${h.w + 40}" height="${c.h + 60}"><rect x="-20" y="-20" width="${h.w + 40}" height="${c.h + 60}" fill="${fade}"/></mask>`);
  svg.group(`mask="${mask}"`, draw);
}
/** The baseline of a title of `size` px centred in a line of `h`: on a whole px, as Chromium puts it. */
export const titleBase = (size: number, h: number): number => {
  const [asc, desc] = [Math.round(0.976 * size), Math.round(0.372 * size)];
  return Math.round((h - size) / 2 + Math.floor((size - asc - desc) / 2) + asc);
};
/** Six studs, two rows of three, in the middle of the row: `one` draws a stud in a box of 5 × 4. */
export function studs(h: Head, c: CellPx, one: (b: Rect) => void): void {
  const [x, y] = [h.w / 2 - 7, c.h / 2 - 4];
  for (let i = 0; i < 6; i++) one({ x: x + (i % 3) * 5, y: y + (i > 2 ? 4 : 0), w: i % 3 === 2 ? 4 : 5, h: 4 });
}
