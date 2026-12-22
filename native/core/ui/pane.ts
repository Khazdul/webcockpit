// What the panes' pictures have in common: text in a CSS line, the web's
// line icons, its bars, and the colours of a pane.

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { PaneLook, Settings } from '../../../src/settings/types';
import { paneBorder } from '../../../src/theme/color';
import { ICONS, type IconName } from '../../../src/panes/icons';
import { type Metal, metalOf, mixSrgb, thin } from './ink';
import { type Font, type Rect, type Shadow, type Svg, type TextStyle, lineBase, width } from './svg';

/** The panes' small text: whole letters, as Chromium sets it. */
export const hack = (size: number, bold = false, italic = false): Font => ({ family: 'Hack', size, bold, italic, whole: true });
export const cinzel = (size: number, track: number): Font => ({ family: 'Cinzel', size, bold: true, track, whole: true });
export const cormorant = (size: number): Font => ({ family: 'Cormorant Garamond', size, italic: true, whole: true });

export interface PaneInk extends Metal {
  light: boolean;
  /** A see-through pane, no lamp. */
  clear: boolean;
  /** The ramp's own. */
  ink: string;
  label: string;
  track: string;
  /** Lit text, and plain. */
  hot: string;
  text: string;
}
/** `look`: how the pane is drawn, the dock's or its own (`paneLook`). */
export function paneInk(s: Readonly<Settings>, t: PaneTheme, look: PaneLook): PaneInk {
  const { light } = t;
  const metal = metalOf(paneBorder(look.color, s.appearance.bg), light);
  const clear = !look.glass;
  const { vtext, label, track } = t.ramp as { vtext: string; label: string; track: string };
  return { ...metal, light, clear, ink: vtext, label, track, hot: light ? vtext : mixSrgb(metal.lamp, 0.7, '#ffffff'), text: light ? vtext : mixSrgb(vtext, 0.45, '#ffffff') };
}

/** Text in a CSS line `h` px high whose top is `top`; its right end. Its foot is on a whole px. */
export function line(s: Svg, x: number, top: number, h: number, text: string, f: Font, style: TextStyle, dpr = 2): number {
  const w = width(f, text);
  const left = style.anchor === 'middle' ? x - w / 2 : style.anchor === 'end' ? x - w : x;
  // (Leaning letters: the upright face, as a browser makes an italic it has not.)
  const lean = f.italic && f.family === 'Hack';
  const at = lean ? Math.round(left * dpr) / dpr : left;
  const y = Math.round(lineBase(f, top, h));
  if (!lean) s.text(at, y, text, f, { ...style, anchor: 'start' });
  else s.group(`transform="matrix(1 0 -0.25 1 ${0.25 * y} 0)"`, () => s.text(at, y, text, { ...f, italic: false }, { ...style, anchor: 'start' }));
  return left + w;
}

/** One of the panes' icons in a box of `size` px. */
export function sign(s: Svg, x: number, y: number, size: number, name: IconName, color: string, stroke = 1.9, opacity = 1): void {
  s.drawing(x, y, size, 24, `<path d="${ICONS[name]}"/>`, color, stroke, opacity);
}

/** `drop-shadow(0 y blur color)` on what `draw` draws inside `b`. */
export function dropped(s: Svg, b: Rect, q: Shadow, draw: () => void): void {
  const m = 2 * (q.blur ?? 0) + 2;
  // (CSS names the deviation itself here, not twice it.)
  const f = s.def((id) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="${b.x - m}" y="${b.y - m}" width="${b.w + 2 * m}" height="${b.h + 2 * m}" color-interpolation-filters="sRGB"><feDropShadow dx="${q.x ?? 0}" dy="${q.y ?? 0}" stdDeviation="${q.blur ?? 0}" flood-color="${solid(q.color)}" flood-opacity="${alphaOf(q.color)}"/></filter>`);
  s.group(`filter="${f}"`, draw);
}
const parts = (c: string): string[] => c.match(/[\d.]+/g) ?? ['0', '0', '0'];
const solid = (c: string): string => (c[0] === '#' ? c : `rgb(${parts(c).slice(0, 3).join(',')})`);
const alphaOf = (c: string): number => (c[0] === '#' ? 1 : +(parts(c)[3] ?? 1));

export { mixSrgb, thin };
