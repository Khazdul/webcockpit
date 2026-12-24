// The Room pane's pictures (views/room.ts): the room's head, a heading for
// each kind of company, and a row for each who is there. A row is one line,
// or a card of two with a picture where there is room; made of the Group
// pane's parts (ui/group.ts), so that the two stand beside each other.

import type { BarView, IconView } from '../../../src/panes/group-model';
import type { Kind, RoomHead, RoomRow } from '../room-chars';
import type { Face } from '../looks';
import { type GroupInk, bar, cut, disc, foeInk, icon, middle, pad, rowCard, sheet, tube } from './group';
import { hack, line, sign, thin } from './pane';
import { type Rect, type Svg, width } from './svg';

export interface RowPlan {
  lines: 1 | 2;
  h: number;
  token: Rect;
  name: Rect;
  nameText: string;
  /** `× 4`, `you`. */
  tag: { b: Rect; text: string } | null;
  icons: { v: IconView; b: Rect }[];
  bar: Rect | null;
  says: { x: number; y: number; w: number; text: string; hot: boolean }[];
}
const small = (k: GroupInk) => hack(k.px * 0.8);
const tagFont = (k: GroupInk) => hack(k.px * 0.76, true);
export const rowHeight = (k: GroupInk, lines: 1 | 2): number => (lines === 1 ? Math.round(k.ch * 1.22) : Math.round(k.ch * 2.12));

export function plan(k: GroupInk, r: RoomRow, icons: readonly IconView[], hp: BarView | null, lines: 1 | 2): RowPlan {
  const { cw, ch, w } = k;
  const h = rowHeight(k, lines);
  const [x0, x1] = [pad(k), w - pad(k)];
  const d = lines === 2 ? h - 9 : Math.round(ch * 0.92);
  const token = { x: x0 + 2, y: Math.round((h - 1 - d) / 2), w: d, h: d };
  const x = token.x + d + cw * 0.75;
  // (A card with nothing under the name has it in the middle.)
  const top = lines === 2 && (hp || r.says.length) ? Math.round((h - 1 - 1.86 * ch) / 2) : (h - 1 - ch) / 2;
  const f = hack(k.px, r.player || r.kind === 'foe');
  const tagText = r.you ? 'you' : r.count > 1 ? `×${r.count}` : '';
  const tagW = tagText ? width(tagFont(k), tagText) + cw * 0.9 : 0;
  const iw = ch * 0.95;
  const right = x1 - icons.length * iw;
  const f2 = small(k);
  const texts = r.says.map((q) => q.text);
  // One line: what it is about stands after the name, as much as there is room for.
  const nameMost = Math.max(0, right - x - (tagW ? tagW + cw * 0.6 : 0) - cw * 0.4);
  const nameW = Math.min(width(f, r.name), nameMost);
  const p: RowPlan = {
    lines, h, token,
    name: { x, y: top, w: nameW, h: ch }, nameText: cut(f, r.name, nameW),
    tag: tagText ? { text: tagText, b: { x: x + nameW + cw * 0.6, y: top + ch * 0.14, w: tagW, h: ch * 0.74 } } : null,
    icons: icons.map((v, i) => ({ v, b: { x: right + i * iw, y: top, w: iw, h: ch } })),
    bar: null, says: [],
  };
  let at = x;
  let y = top + ch * 0.9;
  let end = x1 - 2;
  if (lines === 1) {
    at = x + nameW + (tagW ? tagW + cw * 0.6 : 0) + cw;
    y = top;
    end = right - cw * 0.5;
  }
  if (hp) {
    const most = lines === 2 ? Math.min(cw * 13, (x1 - x) * 0.42) : Math.min(cw * 7, end - at);
    if (most > cw * 3) {
      p.bar = { x: at, y, w: most, h: ch };
      at += most + cw * 0.8;
    }
  }
  texts.forEach((t, i) => {
    const text = i ? `· ${t}` : t;
    const room = end - at;
    if (room < cw * 5) return;
    const full = width(f2, text);
    // (Half a word tells nothing where the row is short: the tooltip has it all.)
    if (full > room && lines === 1) return void (at = end);
    const s = cut(f2, text, room);
    const wide = width(f2, s);
    p.says.push({ x: at, y, w: wide, text: s, hot: r.says[i]!.tone === 'hot' });
    at += wide + cw * 0.7;
  });
  return p;
}

const TINT: Partial<Record<Kind, string>> = { foe: '#ff4d4d' };
export function row(k: GroupInk, p: RowPlan, r: RoomRow, color: string, hot: boolean): Svg {
  const { c, dpr, ch } = k;
  const s = sheet(k, { x: 0, y: 0, w: k.w, h: p.h }, c.light ? 6 : 3);
  if (p.lines === 2 || hot || r.kind === 'foe') rowCard(s, k, p.h, p.lines === 1, hot);
  const tint = TINT[r.kind];
  if (tint) s.box({ x: 0, y: 1, w: k.w, h: p.h - (p.lines === 1 ? 2 : 3) }, { r: p.lines === 1 ? 3 : 4, fill: [{ deg: 90, stops: [[0, thin(tint, r.opponent ? 0.2 : 0.1)], [r.opponent ? 0.9 : 0.55, 'transparent']] }] });
  // One line has no picture: its kind's sign stands there.
  if (p.lines === 1) sign(s, ...middle(p.token, ch * 0.76), signOf(r), color, 2);
  const dim = r.flags.includes('linkless') ? 0.55 : 1;
  if (p.name.w > 0) line(s, p.name.x, p.name.y, ch, p.nameText, hack(k.px, r.player || r.kind === 'foe'), { color: r.kind === 'foe' ? foeInk(k) : r.player ? c.ink : r.member ? c.ink : c.label, opacity: dim }, dpr);
  if (p.tag) {
    const { b, text } = p.tag;
    s.box(b, { r: b.h / 2, fill: [thin(r.you ? c.lamp : color, c.light ? 0.16 : 0.2)] });
    line(s, b.x + b.w / 2, b.y, b.h, text, tagFont(k), { color: r.you ? c.hot : r.kind === 'foe' ? foeInk(k) : c.ink, anchor: 'middle' }, dpr);
  }
  for (const q of p.icons) icon(s, k, q.b, q.v, 0.74);
  for (const q of p.says) line(s, q.x, q.y, ch, q.text, small(k), { color: q.hot ? foeInk(k) : c.label }, dpr);
  return s;
}
export const signOf = (r: RoomRow): 'foe' | 'player' | 'npc' | 'people' => (r.kind === 'foe' && !r.player ? 'foe' : r.player || r.you ? 'player' : r.count > 1 ? 'people' : 'npc');

export function condition(k: GroupInk, p: RowPlan, v: BarView): Svg {
  const b = p.bar!;
  const s = sheet(k, b, 2);
  bar(s, k, tube(b, Math.max(4, k.ch * (p.lines === 2 ? 0.36 : 0.26))), v, 1);
  return s;
}
export function token(k: GroupInk, p: RowPlan, r: RoomRow, ring: string, face: Face): Svg {
  const s = sheet(k, p.token, 3);
  const dim = r.flags.includes('linkless') ? 0.55 : 1;
  const draw = (): void => disc(s, p.token, ring, face, 2, () => sign(s, ...middle(p.token, p.token.w * 0.6), signOf(r), ring, 2));
  if (dim < 1) s.group(`opacity="${dim}"`, draw);
  else draw();
  return s;
}

// ------------------------------------------------------------- head and headings

export const headHeight = (k: GroupInk): number => Math.round(k.ch * 2.35);
export function head(k: GroupInk, h: RoomHead): { svg: Svg; exits: Rect } {
  const { c, dpr, ch, cw, w } = k;
  const H = headHeight(k);
  const s = sheet(k, { x: 0, y: 0, w, h: H });
  const [x0, x1] = [pad(k) + 2, w - pad(k) - 2];
  const name = hack(k.px * 1.06, true);
  line(s, x0, 1, ch, cut(name, h.name, x1 - x0), name, { color: c.hot }, dpr);
  // The way out, as a compass that keeps its places: what is not there is only a trace.
  const f = hack(k.px * 0.86, true);
  const step = cw * 1.55;
  const dirs = ['n', 'e', 's', 'w', 'u', 'd'];
  const from = x1 - step * dirs.length;
  const y = 1 + ch * 1.02;
  dirs.forEach((d, i) => {
    const e = h.exits.find((q) => q.dir === d);
    const mid = from + step * (i + 0.5);
    line(s, mid, y, ch, d, f, { color: !e ? thin(c.label, 0.3) : e.door ? k.gold : c.ink, anchor: 'middle' }, dpr);
    // A door: a line under it, whole when it is closed.
    if (e?.door) {
      const b = { x: Math.round(mid - cw * 0.5), y: Math.round(y + ch * 0.93), w: Math.round(cw), h: 1.5 };
      if (e.closed) s.box(b, { fill: [k.gold] });
      else for (const x of [b.x, b.x + b.w - 3]) s.box({ ...b, x, w: 3 }, { fill: [k.gold] });
    }
  });
  const sub = small(k);
  const about = [h.terrain, h.dark ? 'dark' : ''].filter(Boolean).join(' · ');
  line(s, x0, y, ch, cut(sub, about, from - x0 - cw), sub, { color: c.label }, dpr);
  s.box({ x: 0, y: H - 5, w, h: 1 }, { fill: [{ deg: 90, stops: [[0, thin(c.lamp, 0.34)], [0.7, thin(c.lamp, 0.12)], [1, 'transparent']] }] });
  return { svg: s, exits: { x: from, y, w: x1 - from, h: ch } };
}

export const headingHeight = (k: GroupInk): number => Math.round(k.ch * 1.02);
export function heading(k: GroupInk, text: string, count: number, color: string): Svg {
  const h = headingHeight(k);
  const s = sheet(k, { x: 0, y: 0, w: k.w, h });
  const f = { ...hack(k.px * 0.76, true), track: 0.08 };
  const at = line(s, pad(k) + 2, 1, h, text.toUpperCase(), f, { color }, k.dpr);
  const n = hack(k.px * 0.74);
  const end = count ? line(s, at + k.cw * 0.7, 1, h, String(count), n, { color: k.c.label }, k.dpr) : at;
  s.box({ x: end + k.cw * 0.8, y: Math.round(h / 2) + 1, w: Math.max(0, k.w - end - k.cw * 1.2), h: 1 }, { fill: [{ deg: 90, stops: [[0, thin(color, 0.4)], [1, 'transparent']] }] });
  return s;
}
export function word(k: GroupInk, text: string): Svg {
  const s = sheet(k, { x: 0, y: 0, w: k.w, h: k.ch });
  line(s, pad(k) + 2, 0, k.ch, text, small(k), { color: k.c.label }, k.dpr);
  return s;
}
/** Over the list's foot when there is more of it. */
export function more(k: GroupInk, n: number, over: boolean): Svg {
  const f = hack(k.px * 0.8);
  const text = `↓ ${n} more`;
  const w = Math.ceil(width(f, text) + k.cw * 1.8);
  const s = sheet(k, { x: 0, y: 0, w, h: k.ch * 1.1 }, 5);
  s.box({ x: 0, y: 0, w, h: k.ch * 1.1 }, { r: k.ch * 0.55, fill: [k.c.light ? '#fffdf8' : over ? '#33291b' : '#1d1812'], border: thin(k.c.lamp, over ? 0.7 : 0.4), shadow: [{ y: 1, blur: 4, color: 'rgba(0,0,0,0.5)' }] });
  line(s, w / 2, 0, k.ch * 1.1, text, f, { color: k.c.ink, anchor: 'middle' }, k.dpr);
  return s;
}
