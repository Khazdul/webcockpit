// The Timers pane's pictures (src/panes/timers.css): a group's header, a
// timer as a chip whose fill drains or as a ring, the list of herblores to
// start. Each is a sheet of its own, so that a second that passes paints
// only the timers whose text or fill has changed.

import { ringDash } from '../../../src/panes/icons';
import { signalColors } from '../../../src/panes/palette';
import type { TimerGroupView, TimerItem } from '../../../src/panes/timers-model';
import type { TimersSettings } from '../../../src/settings/types';
import type { SurfaceColors } from '../../../src/theme/surface';
import type { HerbEntry } from '../../../src/timers/entry';
import { shadows } from './bar';
import { type Corner, cut } from './comm';
export type { Corner };
import { lch } from './ink';
import { type PaneInk, dropped, hack, line, mixSrgb, sign, thin } from './pane';
import { type Font, type Rect, type Shadow, Svg, type TextStyle, corners, width } from './svg';

export interface TimersInk {
  c: PaneInk;
  dpr: number;
  /** The font's size, and the items' (0.85 of it). */
  em: number;
  f: number;
  ch: number;
  style: TimersSettings['style'];
  /** A clear pane's ground under a chip. */
  back: string;
  card: string;
  charm: string;
  lit: Shadow[];
  drop: Shadow;
  tint: number;
  edge: number;
  head: string;
  rule: string;
  time: string;
  ending: string;
}
/** `border`: the pane's border colour; `fill`: its ground, also of a clear pane. */
export function timersInk(c: PaneInk, border: string, fill: string, style: TimersSettings['style'], cell: { h: number; dpr: number }, em: number): TimersInk {
  const back = c.clear ? thin(fill, 0.62) : 'rgba(0,0,0,0)';
  const all = { c, dpr: cell.dpr, em, f: 0.85 * em, ch: cell.h, style, back, charm: mixSrgb(c.lamp, 0.04, back), ending: signalColors(c.light).ending };
  return c.light
    ? { ...all, card: mixSrgb('#fffdf8', 0.92, back), lit: [], drop: { y: 1, blur: 2, color: 'rgba(60,40,10,0.22)' }, tint: 0.22, edge: 0.5, head: lch(border, 0.3, (q) => Math.min(q * 0.9, 0.06)), rule: thin(c.lo, 0.45), time: mixSrgb(c.label, 0.5, c.ink) }
    : { ...all, card: mixSrgb(c.lamp, 0.08, back), lit: [{ y: 1, color: thin(c.lamp, 0.22), inset: true }], drop: { y: 1, blur: 2, color: 'rgba(0,0,0,0.4)' }, tint: 0.28, edge: 0.45, head: mixSrgb(c.lamp, 0.3, c.ink), rule: thin(c.lamp, 0.38), time: c.label };
}

/** A fill in half-percent steps: under a px, so a long timer is not painted every second. */
export const fillStep = (pct: number): number => Math.round(Math.max(0, Math.min(1, pct)) * 200) / 200;

/** The row under a list that does not fit: `above` once scrolled at all. */
export function indicator(above: number, below: number): { text: string; up: boolean } | null {
  if (above > 0) return { text: `↑ ${above} ${above === 1 ? 'timer' : 'timers'} above`, up: true };
  if (below > 0) return { text: `↓ ${below} more ${below === 1 ? 'timer' : 'timers'}`, up: false };
  return null;
}

/** The timers' letters: their advance is what the model counts names in. */
export const letter = (em: number): number => width(hack(0.85 * em), '0');

// ----------------------------------------------------------------- the layout

export interface ItemBox {
  g: TimerGroupView;
  t: TimerItem;
  b: Rect;
}
export interface GroupBox {
  g: TimerGroupView;
  /** The header, when it is shown. */
  head: Rect | null;
  add: Rect | null;
}
export interface Layout {
  groups: GroupBox[];
  items: ItemBox[];
  h: number;
}
interface Within {
  /** From the item's left edge. */
  icon: number;
  name: number;
  /** The most the name gets. */
  nameW: number;
  time: number | null;
  x: number | null;
}
/** A length as Chromium lays out: whole 64ths, or a row of them ends a px off. */
const u = (v: number): number => Math.floor(v * 64 + 1e-6) / 64;
const inset = (k: TimersInk): [number, number] => (k.style === 'bars' ? [1 + u(0.5 * k.f), 1 + u(0.6 * k.f)] : [u(0.25 * k.f), u(0.25 * k.f)]);
/** What an item takes beside its name. */
function rest(k: TimersInk, t: TimerItem): number {
  const { f } = k;
  const [l, r] = inset(k);
  const lead = k.style === 'circles' ? u(1.4 * f) + u(0.45 * f) : t.chipIcon ? u(0.95 * f) + u(0.45 * f) : 0;
  return l + lead + (t.time === null ? 0 : u(0.45 * f) + width(hack(f), t.time)) + (t.remove === 'charm' ? u(0.45 * f) + u(1.2 * f) - u(0.35 * f) : 0) + r;
}
function within(k: TimersInk, t: TimerItem, w: number): Within {
  const { f } = k;
  const [l, r] = inset(k);
  const lead = k.style === 'circles' ? u(1.85 * f) : t.chipIcon ? u(1.4 * f) : 0;
  const x = t.remove === 'charm' ? w - r - u(0.85 * f) : t.remove === 'herb' ? w - (k.style === 'bars' ? 1 : 0) - u(1.55 * f) : null;
  const end = t.remove === 'charm' ? x! - u(0.45 * f) : w - r;
  return { icon: l, name: l + lead, nameW: Math.max(0, w - rest(k, t)), time: t.time === null ? null : end - width(hack(f), t.time), x };
}

/** Everything's place in a list `w` px wide, from its own top. */
export function layout(k: TimersInk, groups: readonly TimerGroupView[], headers: boolean, w: number): Layout {
  const { em, f } = k;
  const bars = k.style === 'bars';
  const [x0, room] = [u(0.25 * em), Math.max(1, w - u(0.5 * em))];
  const [h, gapX, gapY] = bars ? [u(1.7 * f), u(0.3 * f), u(0.3 * f)] : [u(1.55 * f), u(0.8 * f), u(0.1 * f)];
  const out: Layout = { groups: [], items: [], h: 0 };
  let y = u(0.15 * em);
  groups.forEach((g, i) => {
    if (i) y += u(0.35 * em);
    const head = headers || g.pinnedHeader ? { x: x0, y, w: room, h: u(1.27 * f) } : null;
    const side = u(1.5 * 1.06 * f);
    const add = head && g.addHerb ? { x: x0 + headName(k, g.label) - u(0.2 * 1.06 * f), y: y + (head.h - side) / 2, w: side, h: side } : null;
    out.groups.push({ g, head, add });
    if (head) y += head.h;
    const grid = g.layout === 'grid';
    const col = (room - gapX * (g.cols - 1)) / g.cols;
    let x = 0;
    g.items.forEach((t, n) => {
      const full = rest(k, t) + width(hack(f), t.name);
      const iw = grid ? col : Math.min(room, full);
      if (n && (grid ? n % g.cols === 0 : x + iw > room + 0.02)) {
        x = 0;
        y += h + gapY;
      }
      out.items.push({ g, t, b: { x: x0 + x, y, w: iw, h } });
      x += iw + gapX;
    });
    if (g.items.length) y += h;
  });
  out.h = y + u(0.3 * em);
  return out;
}
const headFont = (k: TimersInk): Font => ({ ...hack(k.f, true), track: 0.03 });
/** From a header's left edge to what follows its name. */
const headName = (k: TimersInk, label: string): number => u(1.06 * k.f) + 2 * u(0.45 * k.f) + width(headFont(k), label);

/** The × of an item, from its left top corner. */
export function cross(k: TimersInk, t: TimerItem, b: Rect): Rect | null {
  const { x } = within(k, t, b.w);
  const side = 1.2 * k.f;
  return x === null ? null : { x, y: (b.h - side) / 2, w: side, h: side };
}

// --------------------------------------------------------------- the pictures

const sheet = (k: TimersInk, p: Corner, w: number, h: number, m: number): Svg => new Svg({ x: -m, y: -m, w: Math.ceil(p.x + w) + 2 * m, h: Math.ceil(p.y + h) + 2 * m }, 1, k.dpr);
/** On whole px, as a browser paints a box. */
function whole(b: Rect): Rect {
  const [x, y] = [Math.round(b.x), Math.round(b.y)];
  return { x, y, w: Math.round(b.x + b.w) - x, h: Math.round(b.y + b.h) - y };
}

/** Text whose own line (a row high, or `lh`) stands in the middle of `h`. */
const mid = (k: TimersInk, s: Svg, x: number, top: number, h: number, text: string, f: Font, style: TextStyle, lh = k.ch): number => line(s, x, top + (h - lh) / 2, lh, text, f, style, k.dpr);

/** A group's header; `hot`: its + is under the pointer or its list open. */
export function head(k: TimersInk, p: Corner, q: GroupBox, hot: boolean): Svg {
  const { f } = k;
  const { g } = q;
  const b = q.head!;
  const s = sheet(k, p, b.w, b.h, 5);
  const size = 1.06 * f;
  const at: Rect = { x: Math.round(p.x), y: Math.round(p.y + (b.h - size) / 2), w: size, h: size };
  const icon = (): void => sign(s, at.x, at.y, size, g.icon, g.color, 2);
  if (k.c.light) icon();
  else dropped(s, at, { blur: 2, color: thin(g.color, 0.7) }, icon);
  mid(k, s, p.x + 1.51 * f, p.y, b.h, g.label, headFont(k), { color: k.head });
  let x = p.x + headName(k, g.label);
  if (q.add) {
    const a = { ...q.add, x: p.x + q.add.x - b.x, y: p.y + q.add.y - b.y };
    if (hot) s.box(a, { r: 0.3 * 1.06 * f, fill: [thin(g.color, 0.18)] });
    mid(k, s, a.x + a.w / 2, a.y, a.h, '+', hack(1.06 * f, true), { color: g.color, anchor: 'middle' }, 1.06 * f);
    x = a.x + a.w + 0.45 * f;
  }
  x += 0.2 * f;
  const w = p.x + b.w - x;
  if (w > 0) s.box({ x, y: p.y + (b.h - 1) / 2, w, h: 1 }, { fill: [{ deg: 90, stops: [[0, k.rule], [0.85, 'rgba(0,0,0,0)']] }] });
  return s;
}

/** A dashed line round a box as Chromium lays its dashes: 3 px and about 2 between, evenly. */
function dashed(s: Svg, b: Rect, r: number, color: string): void {
  const mid = { x: b.x + 0.5, y: b.y + 0.5, w: b.w - 1, h: b.h - 1 };
  const q = r - 1;
  const long = 2 * (mid.w + mid.h) - 8 * q + 2 * Math.PI * q;
  const n = Math.max(1, Math.floor(long / 5));
  const [few, many] = [long / n - 3, long / (n + 1) - 3];
  const gap = many <= 0 || Math.abs(few - 2) < Math.abs(many - 2) ? few : many;
  s.raw(`<path d="${corners(mid, q)}" fill="none" stroke="${color}" stroke-dasharray="3 ${gap.toFixed(3)}"/>`);
}

/** What an item's picture follows from, its place and the colours apart. */
export const itemSig = (q: ItemBox, over: string): string => `${q.b.w.toFixed(2)}|${q.g.color}|${q.t.kind}|${q.t.name}|${q.t.time}|${fillStep(q.t.pct)}|${q.t.ending}|${q.t.icon}${q.t.chipIcon}|${q.t.remove}|${over}`;

/** A timer; `over`: '' or what of it is under the pointer ('row', 'x'). */
export function item(k: TimersInk, p: Corner, { g, t, b }: ItemBox, over: string): Svg {
  const { f, c } = k;
  const s = sheet(k, p, b.w, b.h, 6);
  const at = within(k, t, b.w);
  const bars = k.style === 'bars';
  const untimed = t.kind === 'untimed';
  // (The web's pulses: here it is lit as at the top of its beat, and stands still.)
  const pulse = t.ending === 'pulse';
  const glyph = (x: number, y: number, size: number, stroke: number): void => {
    const draw = (): void => sign(s, x, y, size, t.icon, g.color, stroke);
    if (pulse) dropped(s, { x, y, w: size, h: size }, { blur: 0.18 * f, color: g.color }, draw);
    else draw();
  };
  if (bars) {
    const box = whole({ x: p.x, y: p.y, w: b.w, h: b.h });
    const r = 0.3 * f;
    const pad = { x: box.x + 1, y: box.y + 1, w: Math.max(0, box.w - 2), h: Math.max(0, box.h - 2) };
    if (untimed) s.box(box, { r, fill: [k.back] });
    else s.box(box, { r, fill: [t.kind === 'charm' ? k.charm : k.card], shadow: [k.drop] }).box(pad, { r: r - 1, shadow: k.lit });
    const fill = Math.round(pad.w * fillStep(t.pct) * k.dpr) / k.dpr;
    if (fill > 0) s.clip(pad, () => void s.raw(`<rect x="${pad.x}" y="${pad.y}" width="${fill}" height="${pad.h}" fill="${thin(g.color, k.tint)}"/>`), r);
    if (untimed) dashed(s, box, r, thin(c.label, 0.8));
    else s.box(box, { r, border: thin(g.color, k.edge) });
    const size = 0.95 * f;
    if (t.chipIcon) glyph(Math.round(p.x + at.icon), Math.round(p.y + (b.h - size) / 2), size, 2);
  } else {
    const side = 1.4 * f;
    const box = whole({ x: p.x + at.icon, y: p.y + (b.h - side) / 2, w: side, h: side });
    const q = side / 24;
    const arc = `transform="translate(${box.x} ${box.y}) scale(${q}) rotate(-90 12 12)" fill="none" stroke-width="2.6"`;
    s.raw(`<g ${arc}><circle cx="12" cy="12" r="10" stroke="${c.light ? c.track : 'rgba(0,0,0,0.5)'}"/>`);
    if (untimed) s.raw(`<circle cx="12" cy="12" r="10" stroke="${c.label}" stroke-linecap="round" stroke-dasharray="2.4 3.2"/>`);
    else s.raw(`<circle cx="12" cy="12" r="10" stroke="${g.color}" stroke-linecap="round" stroke-dasharray="${ringDash(t.kind === 'timed' ? fillStep(t.pct) : 1)}"/>`);
    s.raw('</g>');
    glyph(Math.round(p.x + at.icon + 0.3 * side), Math.round(p.y + (b.h - side) / 2 + 0.3 * side), 0.4 * side, 2.6);
  }
  mid(k, s, p.x + at.name, p.y, b.h, cut(hack(f), t.name, at.nameW), hack(f), { color: untimed ? c.label : c.ink });
  const x = cross(k, t, b);
  const stop = t.remove === 'herb' && over !== '';
  if (at.time !== null && !stop) {
    const ends = t.ending === 'text';
    mid(k, s, p.x + at.time, p.y, b.h, t.time!, hack(f, ends), { color: ends ? k.ending : k.time, ...(ends && !c.light ? { shadow: [{ blur: 5, color: thin(k.ending, 0.45) }] } : {}) });
  }
  if (x && (t.remove === 'charm' || stop)) {
    const q = { ...x, x: p.x + x.x, y: p.y + x.y };
    if (over === 'x') s.box(q, { r: 0.2 * f, fill: [thin(c.ink, 0.12)] });
    const size = 0.7 * f;
    sign(s, Math.round(q.x + (q.w - size) / 2), Math.round(q.y + (q.h - size) / 2), size, 'close', over === 'x' ? '#e88888' : c.label, 2);
  }
  return s;
}

export function more(k: TimersInk, text: string, w: number): Svg {
  const s = new Svg({ x: 0, y: 0, w, h: k.ch }, 1, k.dpr);
  line(s, 0.25 * k.em, 0, k.ch, text, hack(k.em, false, true), { color: '#d4a04e' }, k.dpr);
  return s;
}

// ------------------------------------------------------- the herblores to start

const mark = (k: TimersInk): number => 0.82 * k.em;
/** The card's size and a row's height, unscrolled. */
export function menuSize(k: TimersInk, herbs: readonly HerbEntry[]): { w: number; h: number; row: number } {
  const f = mark(k);
  const row = k.ch + 0.4 * f;
  const w = Math.max(12 * f, 10 + 2.6 * f + Math.max(0, ...herbs.map((h) => width(hack(f), h.name))));
  return { w, h: 10 + row * herbs.length, row };
}
export function menuCard(k: TimersInk, sf: SurfaceColors, w: number, h: number): Svg {
  const s = new Svg({ x: -30, y: -20, w: w + 60, h: h + 60 }, 1, k.dpr);
  return s.box({ x: 0, y: 0, w, h }, { r: 5, fill: [sf.bg], border: sf.border, shadow: shadows(sf.shadow) });
}
export function menuRow(k: TimersInk, p: Corner, sf: SurfaceColors, h: HerbEntry, w: number, row: number, over: boolean): Svg {
  const f = mark(k);
  const s = sheet(k, p, w, row, 1);
  const hot = over && !h.active;
  if (hot) s.box({ x: p.x, y: p.y, w, h: row }, { r: 3, fill: [sf.hover] });
  // (The panes' font has no check mark.)
  if (h.active) s.drawing(Math.round(p.x + 0.4 * f), Math.round(p.y + (row - f) / 2), f, 16, '<path d="M3.5 8.8 6.6 12 12.4 4.4"/>', sf.gold, 1.5);
  else mid(k, s, p.x + 0.9 * f, p.y, row, '+', hack(f, true), { color: sf.gold, anchor: 'middle' });
  mid(k, s, p.x + 2 * f, p.y, row, h.name, hack(f), { color: h.active ? sf.faint : hot ? sf.hot : sf.fg });
  return s;
}
