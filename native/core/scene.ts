// What a pane shows, as drawing for the window (app/src/scene.rs): text,
// boxes and icons at places in cells (fractions allowed), drawn in order.

export type Op =
  | ['t', number, number, string, number, number] // x, y, text, colour, flags
  | ['r', number, number, number, number, number] // x, y, w, h, colour (0xttrrggbb, tt how much shows through)
  | ['i', number, number, number, string, number] // x, y, size in rows, SVG path (24 × 24, stroked), colour
  | ['m', number, number] // the map's picture, its top left corner
  | ['s', number, number, number, number]; // x, y, w, h: the page and the weather on it, over what is there

export const BOLD = 1;
export const ITALIC = 2;
export const UNDERLINE = 4;

import type { HoverStyle } from '../../src/panes/script-content';
import type { CellPx, SceneSheet } from './sheets';

/** `#rrggbb`, `#rgb` or `rgb(r g b)` as a number. */
export function hex(css: string): number {
  if (css[0] === '#') {
    const h = css.length === 4 ? css.slice(1).replace(/./g, '$&$&') : css.slice(1, 7);
    return parseInt(h, 16);
  }
  const m = css.match(/[\d.]+/g);
  return m ? (Math.round(+m[0]!) << 16) | (Math.round(+m[1]!) << 8) | Math.round(+m[2]!) : 0xc0c0c0;
}

/** Colour `a` with `t` of `b` in it. */
export function mix(a: number, b: number, t: number): number {
  const c = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return c(16) | c(8) | c(0);
}

export interface Hot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The tooltip. */
  tip?: string;
  /** The tooltip stands under this row (cells of the content), not under the pointer, where it would cover what one chooses among. */
  tipAt?: number;
  /** The click; none: a tooltip only. */
  go?: () => void;
  /** The pane draws it lit itself: it is `Scene.over` when the pointer is on it. */
  name?: string;
  /** How it lights up under the pointer; none given: `band`. */
  glow?: HoverStyle;
}

export interface Field {
  id: number;
  x: number;
  y: number;
  w: number;
  value: string;
  placeholder: string;
  max: number;
  fg: number;
  /** As a box's: 0xttrrggbb. */
  bg: number;
  /** Key names the field gives away instead of editing. */
  keys: readonly string[];
  /** The placeholder's and the caret's colour. */
  ink?: readonly [number, number];
}

export class Scene {
  readonly ops: Op[] = [];
  readonly hots: Hot[] = [];
  readonly fields: Field[] = [];
  /** Pictures under the text, in logical px of the pane's content. */
  readonly sheets: SceneSheet[] = [];
  /** Pictures over all the pane draws, the map's too. */
  readonly above: SceneSheet[] = [];

  constructor(
    readonly cell: CellPx = { w: 10, h: 18, dpr: 1 },
    /** Where the pane stands; only a docked one lets the dock through. */
    readonly place: 'dock' | 'float' | 'own' = 'own',
    /** The named link under the pointer. */
    readonly over: string | null = null,
    readonly framed = false,
    /** It has a title row; else its buttons come over the content's first row. */
    readonly titled = false,
    /** The pointer in the content, in cells. */
    readonly pointer: { x: number; y: number } | null = null,
  ) {}
  /** A link in logical px, which the pane itself draws lit. */
  spot(x: number, y: number, w: number, h: number, name: string | null, tip: string, go?: (() => void) | null): void {
    const c = this.cell;
    this.hots.push({ x: x / c.w, y: y / c.h, w: w / c.w, h: h / c.h, glow: 'none', ...(name ? { name } : {}), ...(tip ? { tip } : {}), ...(go ? { go } : {}) });
  }

  text(x: number, y: number, s: string, color: number, flags = 0): number {
    if (s !== '') this.ops.push(['t', x, y, s, color, flags]);
    return x + s.length;
  }
  right(x: number, y: number, s: string, color: number, flags = 0): void {
    this.text(x - s.length, y, s, color, flags);
  }
  /** `alpha` 0..1. */
  rect(x: number, y: number, w: number, h: number, color: number, alpha = 1): void {
    if (w > 0 && h > 0) this.ops.push(['r', x, y, w, h, color + Math.round((1 - alpha) * 255) * 0x1000000]);
  }
  icon(x: number, y: number, size: number, path: string, color: number): void {
    this.ops.push(['i', x, y, size, path, color]);
  }
  map(x: number, y: number): void {
    this.ops.push(['m', x, y]);
  }
  hot(h: Hot): void {
    this.hots.push(h);
  }
  /** A bar in the middle of a row, `h` of it high. */
  bar(x: number, y: number, w: number, h: number, share: number, color: number, track: number): void {
    const top = y + (1 - h) / 2;
    this.rect(x, top, w, h, track);
    this.rect(x, top, w * Math.max(0, Math.min(1, share)), h, color);
  }
}

/** `s` in at most `n` cells, with an ellipsis when cut. */
export const fit = (s: string, n: number): string => (s.length <= n ? s : n < 1 ? '' : `${s.slice(0, n - 1)}…`);
