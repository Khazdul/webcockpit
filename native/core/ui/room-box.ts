// The room under a resting pointer (src/panes/map-hover.ts, `.wc-map-hover`)
// as a picture near the pointer.

import type { RoomHoverInfo } from '../../../src/map/hover';
import { hoverLines, placeHoverBox } from '../../../src/panes/map-hover';
import type { Settings } from '../../../src/settings/types';
import { themeColors } from '../../../src/theme/apply';
import { lineHighlight, mix } from '../../../src/theme/color';
import type { OwnNote } from '../own-notes';
import { webCell, webMono } from './bar';
import { type Font, Svg, baseline, width, wrap } from './svg';

const SIZE = { small: 0.72, medium: 0.85, large: 1 } as const;
const MARGIN = 4;
type Line = readonly [string, string, string?];
const OWN: Line[] = [];

/** `sign`: what the sign says that the mouse is on (map3d/badges.ts). */
export type Hovered = RoomHoverInfo & { sign?: string };

/** `x`, `y`: the pointer; `v`: the window. Logical px. */
export function roomBox(info: Hovered, s: Readonly<Settings>, x: number, y: number, v: { w: number; h: number; dpr: number }, mine?: Pick<OwnNote, 'text'>, more = false): Svg {
  const k = SIZE[s.mapper.hoverSize];
  const cell = webCell(s, v.dpr);
  const line = cell.h * k;
  const plain = webMono(cell.px * k);
  const ch = width(plain, 'x');
  const { ui } = themeColors(s.appearance.bg);
  const looks: Record<string, [string, Partial<Font>]> = {
    'wc-map-hover-name': [ui.ok!, { bold: true }],
    'wc-map-hover-desc': [ui.body!, {}],
    'wc-map-hover-contents': [ui.body!, { italic: true }],
    'wc-map-hover-exits': [ui.item!, {}],
    'wc-map-hover-note': [ui.hint!, { italic: true }],
    sign: [ui.item!, { bold: true }],
    own: [ui.item!, { italic: true }],
    more: [mix(ui.body!, lineHighlight(s.appearance.bg), 0.45), {}],
  };
  const most = Math.min((info.desc !== undefined ? 56 : 36) * ch, v.w - 2 * MARGIN) - 2 * ch;
  const own: typeof OWN = mine?.text ? [[mine.text, 'own', 'My note: ']] : [];
  const hint: Line[] = more ? [['Right-click for the way and notes', 'more']] : [];
  const [name, ...rest] = hoverLines(info) as readonly Line[];
  const sign: Line[] = info.sign ? [[info.sign, 'sign']] : [];
  const rows = [name!, ...sign, ...rest, ...own, ...hint].flatMap(([text, cls, label = '']) => {
    const [color, more] = looks[cls]!;
    const f = { ...plain, ...more };
    // (Two spaces before a line of a longer note are kept.)
    const lead = /^ */.exec(text)![0];
    const lines = wrap(f, label + text, most - lead.length * ch);
    return (lines.length ? lines : ['']).map((t, i) => ({ text: i === 0 ? t.slice(label.length).trimStart() : t, label: i === 0 ? label : '', lead: lead.length, color, f, cut: cls === 'wc-map-hover-desc' || cls === 'wc-map-hover-contents' }));
  });
  // Higher than the window: the description and the contents give way from their end.
  const room = Math.max(1, Math.floor((v.h - 2 * MARGIN) / line));
  while (rows.length > room) {
    const at = rows.map((r) => r.cut).lastIndexOf(true);
    if (at < 1) break;
    if (rows[at + 1] && !rows[at + 1]!.cut) rows[at]!.text = '…';
    if (rows[at - 1]!.cut) rows.splice(at - 1, 1);
    else rows.splice(at, 1);
  }
  const w = Math.max(...rows.map((r) => (r.label.length + r.lead + r.text.length) * ch)) + 2 * ch;
  const h = rows.length * line;
  const at = placeHoverBox(w, h, x, y, v.w, v.h);
  const out = new Svg({ x: Math.round(at.x), y: Math.round(at.y), w, h }, v.dpr);
  out.box(out.area, { fill: [lineHighlight(s.appearance.bg)] });
  rows.forEach((r, i) => {
    const base = baseline(r.f, out.area.y + i * line, line);
    const left = out.area.x + ch;
    if (r.label) out.text(left, base, r.label, { ...plain, bold: true }, { color: ui.body! });
    if (r.text) out.text(left + (r.label.length + r.lead) * ch, base, r.text, r.f, { color: r.color });
  });
  return out;
}
