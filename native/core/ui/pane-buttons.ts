// A pane's hover buttons (src/layout/pane-buttons.ts): the cross, and left
// of it the way to a window of its own and the pane's look, or for a docked
// pane the look of the docks; first of all the Gear of a pane with settings.
// Where they stand, and their picture.

import { CROSS_CELLS_BORDERLESS, CROSS_CELLS_FRAMED, LOOK_BUTTON_CELLS, PANE_LOOKS, lookButtonsFit, lookOn } from '../../../src/layout/pane-buttons';
import type { PaneSettings } from '../../../src/settings/types';
import type { CellPx } from '../sheets';
import { ICON } from '../../../src/menubar/icons';
import type { FrameShape } from './frame';
import { lab, lch, mixSrgb, thin } from './ink';
import { dropped, hack } from './pane';
import { type Shadow, Svg, lineBase, width } from './svg';

/** `full`: only in the map's own window. */
export type ButtonId = 'gear' | 'color' | 'border' | 'glass' | 'dock' | 'full' | 'own' | 'close';
export interface ButtonBox {
  what: ButtonId;
  /** From the pane's left edge, cells. */
  x: number;
  w: number;
}

/**
 * The buttons of a pane `cols` wide, from the left. What does not fit goes
 * from the left; the cross and the own window's button always stay. `keep`:
 * cells at the left that stay clear.
 */
export function buttonBoxes(cols: number, o: { framed: boolean; docked: boolean; temp: boolean; gear?: boolean; keep?: number; still?: boolean }): ButtonBox[] {
  const end = cols - (o.framed ? CROSS_CELLS_FRAMED : CROSS_CELLS_BORDERLESS);
  const close: ButtonBox = { what: 'close', x: end, w: 3 };
  if (o.temp) return [close];
  if (o.still) {
    // Of a played run: only what can be done in it.
    const n = PANE_LOOKS.length;
    const looks = o.docked ? [] : PANE_LOOKS.slice(n - lookButtonsFit(cols, 1, o.keep ?? 0, cols - end, n, 0));
    return [...looks.map((what, i) => ({ what, x: end - LOOK_BUTTON_CELLS * (looks.length - i), w: LOOK_BUTTON_CELLS })), close];
  }
  const own: ButtonBox = { what: 'own', x: end - LOOK_BUTTON_CELLS, w: LOOK_BUTTON_CELLS };
  const all: ButtonId[] = [...(o.gear ? (['gear'] as const) : []), ...(o.docked ? (['dock'] as const) : PANE_LOOKS)];
  const fit = lookButtonsFit(cols, 1, o.keep ?? 0, cols - own.x, all.length, 0);
  const some = all.slice(all.length - fit);
  return [...some.map((what, i) => ({ what, x: own.x - LOOK_BUTTON_CELLS * (some.length - i), w: LOOK_BUTTON_CELLS })), own, close];
}

/** Cells from a framed pane's right end that its whole set takes. */
export const hoverCells = (temp: boolean, gear = false): number => CROSS_CELLS_FRAMED + (temp ? 0 : LOOK_BUTTON_CELLS * (PANE_LOOKS.length + (gear ? 2 : 1)));

export interface ButtonLook {
  color: string;
  accent: string;
  /** Behind the marks, so that they are read over text. */
  shadow: Shadow;
  /** The border colour of the pane's tint: the wheel's dot. */
  tint: string;
  light: boolean;
  settings: Readonly<PaneSettings>;
  /** It has all of its screen. */
  full?: boolean;
}

/** Where the set stands in the pane's top row, px. */
export interface ButtonRow {
  top: number;
  h: number;
  /** The font's size: the icons follow it. */
  px: number;
  /** The cross's line, and how far under the row's middle the icons are. */
  line: number;
  nudge: number;
}
/** Under the band of a frame, on the shelf that comes out of its hood, or the whole row. */
export function buttonRow(c: CellPx, f: FrameShape | null, shelf: boolean): ButtonRow {
  const px = c.w / 0.60205;
  if (!f) return { top: 0, h: c.h, px, line: c.h, nudge: 0 };
  const small = 0.82 * px;
  const { g, plate } = f;
  if (shelf && plate) return { top: g.top, h: plate.y1, px: small, line: plate.y1, nudge: 0 };
  const top = g.top + g.t + 1;
  return { top, h: c.h - top, px: small, line: small, nudge: 0.14 * small };
}

/** The set as a picture; the pane's corner is 0, 0. */
export function buttonSheet(list: readonly ButtonBox[], c: CellPx, at: ButtonRow, k: ButtonLook, over: ButtonId | null): Svg {
  const { px } = at;
  const x0 = list[0]!.x * c.w;
  const last = list.at(-1)!;
  // (Under a frame's band the icons reach a little below the row.)
  const s = new Svg({ x: x0, y: 0, w: (last.x + last.w) * c.w - x0, h: c.h + 4 }, 0, c.dpr);
  const icon = 0.66 * px;
  const font = hack(px);
  for (const b of list) {
    const color = over === b.what ? k.accent : k.color;
    const mid = (b.x + b.w / 2) * c.w;
    if (b.what === 'close' || b.what === 'own') {
      const t = b.what === 'close' ? '×' : '↗';
      s.text(mid - width(font, t) / 2, Math.round(lineBase(font, at.top, at.line)), t, font, { color, shadow: [k.shadow] });
      continue;
    }
    const box = { x: Math.round((mid - icon / 2) * c.dpr) / c.dpr, y: Math.round((at.top + (at.h - icon) / 2 + at.nudge) * c.dpr) / c.dpr, w: icon, h: icon };
    const draw = (): void =>
      void s.group(`transform="translate(${box.x} ${box.y}) scale(${icon / 12})"`, () => {
        if (b.what === 'color') wheel(s, k, over === 'color');
        else s.raw(shape(b.what as 'gear' | 'border' | 'glass' | 'dock' | 'full', color, k.settings, k.full));
      });
    // (The wheel's mask cuts its shadow off.)
    if (b.what === 'color') draw();
    else dropped(s, box, k.shadow, draw);
  }
  return s;
}

/** LOOK_ICONS, GEAR_ICON and DOCK_ICON, in a box of 12. */
function shape(what: 'gear' | 'border' | 'glass' | 'dock' | 'full', color: string, p: Readonly<PaneSettings>, full = false): string {
  if (what === 'gear') {
    const ring = (r: number, w: number, more = ''): string => `<circle cx="12" cy="12" r="${r}" stroke-width="${w}"${more}/>`;
    return `<g transform="scale(0.5)" fill="none" stroke="${color}">${ring(8.2, 3.6, ' stroke-dasharray="3.2 3.24"')}${ring(5.6, 2.4)}${ring(1.9, 2)}</g>`;
  }
  if (what === 'full') return `<path transform="translate(-0.6 -0.6) scale(0.55)" d="${full ? ICON.fullscreenExit : ICON.fullscreen}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (what === 'border') return `<rect x="1.5" y="1.5" width="9" height="9" rx="2.25" fill="none" stroke="${color}" stroke-width="1.25"${lookOn('border', p) ? '' : ' opacity="0.4"'}/>`;
  if (what === 'dock') return `<rect x="1" y="2" width="10" height="8" rx="2" fill="none" stroke="${color}" stroke-width="1.25"/><path d="M7.25 2.6h1.5a1.65 1.65 0 0 1 1.65 1.65v3.5a1.65 1.65 0 0 1-1.65 1.65h-1.5z" fill="${color}"/>`;
  if (lookOn('glass', p)) return `<path fill="${thin(color, 0.72)}" fill-rule="evenodd" d="M3.5 1h5A2.5 2.5 0 0 1 11 3.5v5A2.5 2.5 0 0 1 8.5 11h-5A2.5 2.5 0 0 1 1 8.5v-5A2.5 2.5 0 0 1 3.5 1zM2.2 3.4 3.4 2.2H5L2.2 5zM2.2 6.2 6.2 2.2H7.2L2.2 7.2z"/>`;
  return `<path fill="${color}" d="M1 3.5A2.5 2.5 0 0 1 3.5 1H6V6H1z"/><path fill="${color}" d="M6 6h5v2.5A2.5 2.5 0 0 1 8.5 11H6z"/><rect x="1.5" y="1.5" width="9" height="9" rx="2" fill="none" stroke="${color}" stroke-width="1"/>`;
}

/** The muted colour wheel round a dot in the pane's tint. */
function wheel(s: Svg, k: ButtonLook, over: boolean): void {
  const [L, C] = k.light ? [0.62, 0.09] : [0.74, 0.075];
  const chroma = over ? 0.11 : C;
  const [r0, r1] = [0.59 * 6, 0.98 * 6];
  s.group(`opacity="${over ? 1 : 0.8}"`, () => {
    const n = 24;
    for (let i = 0; i < n; i++) {
      // From the top, clockwise; a hair over the next one, so that no seam shows.
      const [a, b] = [(i / n) * 2 * Math.PI, ((i + 1.15) / n) * 2 * Math.PI];
      const p = (r: number, t: number): string => `${(6 + r * Math.sin(t)).toFixed(3)} ${(6 - r * Math.cos(t)).toFixed(3)}`;
      const h = ((25 + ((i + 0.5) / n) * 360) * Math.PI) / 180;
      s.raw(`<path d="M${p(r1, a)}A${r1} ${r1} 0 0 1 ${p(r1, b)}L${p(r0, b)}A${r0} ${r0} 0 0 0 ${p(r0, a)}Z" fill="${lab(L, chroma * Math.cos(h), chroma * Math.sin(h))}"/>`);
    }
    s.raw(`<circle cx="6" cy="6" r="2.7" fill="${lch(k.tint, L, (c) => Math.min(c * 8, 0.12))}"/>`);
  });
}

/** What the buttons are drawn in on a floating pane (layout.css). */
export const framedInk = (border: string, light: boolean, shelf: boolean): string =>
  light ? thin(lch(border, 0.3, (c) => Math.min(c * 0.9, 0.06)), shelf ? 1 : 0.8) : mixSrgb(lch(border, 0.94, (c) => Math.min(c * 3, 0.028)), 0.7, 'transparent');
