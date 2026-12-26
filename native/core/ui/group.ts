// The Group pane's pictures (src/panes/group.css, token.css): the fight's
// card or strip and a member's row, token, HP arc and bars, each a sheet of
// its own, so that a value that moves is one small picture. A row's are
// drawn from the row's own corner: one that only moves stays as it is.

import type { BarView, FightView, GroupRows, IconView, MemberView } from '../../../src/panes/group-model';
import { COMPACT_ICONS, tankIcon } from '../../../src/panes/group-model';
import { ringDash } from '../../../src/panes/icons';
import type { Face } from '../looks';
import { lch } from './ink';
import { sight } from './map-card';
import { type PaneInk, cinzel, hack, line, mixSrgb, sign, thin } from './pane';
import { type Font, type Layer, type Rect, type Shadow, Svg, width } from './svg';

export interface GroupInk {
  c: PaneInk;
  /** The pane's border colour, and what a card lies on in a clear pane. */
  border: string;
  engrave: string;
  back: string;
  mid: string;
  gold: string;
  foe: string;
  dpr: number;
  /** The pane's content, px; a cell; the terminal font's size. */
  w: number;
  cw: number;
  ch: number;
  px: number;
}

const FOE_NAME = { dark: '#ff9b8f', light: '#a01c1c' };
export const foeInk = (k: GroupInk): string => (k.c.light ? FOE_NAME.light : FOE_NAME.dark);
export const pad = (k: GroupInk): number => k.cw * 0.4;
/** A sheet of the pane at `r`, cut at its sides, with `m` round it. */
export const sheet = (k: GroupInk, r: Rect, m = 0): Svg => {
  const x = Math.max(0, Math.floor(r.x - m));
  const y = Math.floor(r.y - m);
  return new Svg({ x, y, w: Math.max(1, Math.min(k.w, Math.ceil(r.x + r.w + m)) - x), h: Math.max(1, Math.ceil(r.y + r.h + m) - y) }, 1, k.dpr);
};
/** `text-overflow: ellipsis`: the first letter stays, cut if it must be. */
export function cut(f: Font, text: string, w: number): string {
  if (width(f, text) <= w + 0.01) return text;
  let n = text.length;
  while (n > 0 && width(f, `${text.slice(0, n)}…`) > w) n--;
  return n > 0 ? `${text.slice(0, n)}…` : text.slice(0, 1);
}
/** A box on whole px, as a browser paints it. */
const whole = (b: Rect): Rect => {
  const [x, y] = [Math.round(b.x), Math.round(b.y)];
  return { x, y, w: Math.round(b.x + b.w) - x, h: Math.round(b.y + b.h) - y };
};
/** Where an icon stands in its box: a browser puts a drawing on whole px. */
export const middle = (b: Rect, size: number): [number, number, number] => [Math.round(b.x + (b.w - size) / 2), Math.round(b.y + (b.h - size) / 2), size];

// ----------------------------------------------------------------- the cards

const card = (k: GroupInk, hot: boolean): string => (k.c.light ? mixSrgb(hot ? '#ffffff' : '#fffdf8', hot ? 1 : 0.92, k.back) : mixSrgb(k.c.lamp, hot ? 0.13 : 0.08, k.back));
const rim = (k: GroupInk, p: number): string => (k.c.light ? 'rgba(0,0,0,0.06)' : thin(k.c.lamp, p));
const frostEdge = (k: GroupInk): string => (k.c.light ? thin(k.c.lo, 0.45) : thin(k.c.lamp, 0.24));
export function rowCard(s: Svg, k: GroupInk, h: number, one: boolean, hot: boolean): void {
  const shadow: Shadow[] = k.c.light
    ? [{ spread: 1, color: 'rgba(60,40,10,0.05)', inset: true }, { y: 1, blur: 2, color: 'rgba(60,40,10,0.22)' }, { y: 2, blur: 5, color: 'rgba(60,40,10,0.08)' }]
    : [{ y: 1, color: thin(k.c.lamp, 0.26), inset: true }, { spread: 1, color: rim(k, 0.05), inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,0.45)' }];
  s.box({ x: 0, y: 1, w: k.w, h: h - (one ? 2 : 3) }, { r: one ? 3 : 4, fill: [card(k, hot)], shadow });
}

// ------------------------------------------------------------------ the bars

export interface Bar {
  b: Rect;
  r: number;
  /** Fills from the right. */
  foe?: boolean;
  num?: Rect;
}
/** A tube of `h` px in the middle of `b`. */
export const tube = (b: Rect, h: number, r = 3): Bar => ({ b: { x: b.x, y: b.y + (b.h - h) / 2, w: b.w, h }, r });
export function bar(s: Svg, k: GroupInk, { b: at, r, foe, num }: Bar, v: BarView | null, dim: number): void {
  const b = whole(at);
  const { light, track, lo, lamp } = k.c;
  const draw = (): void => {
    s.box(b, {
      r,
      fill: [light ? mixSrgb(track, 0.75, lo) : 'rgba(0,0,0,0.55)'],
      shadow: light ? [{ y: 1, blur: 2, color: 'rgba(0,0,0,0.3)', inset: true }, { y: 1, color: 'rgba(255,255,255,0.9)' }] : [{ y: 1, blur: 1, color: 'rgba(0,0,0,0.7)', inset: true }, { y: 1, color: thin(lamp, 0.14) }],
    });
    if (!v || v.pct <= 0) return;
    const by = (Math.round((at.w * (100 - v.pct) * k.dpr) / 100) / k.dpr) * (foe ? 1 : -1);
    const gloss: Layer = { deg: 180, stops: light ? [[0, 'rgba(255,255,255,0.35)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.1)']] : [[0, 'rgba(255,255,255,0.38)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.15)']] };
    s.clip(b, () => s.group(`transform="translate(${by} 0)"`, () => s.box(b, { r, fill: v.color ? [gloss, v.color] : [gloss] })), r);
  };
  if (dim < 1) s.group(`opacity="${dim}"`, draw);
  else draw();
  if (num && v?.num) {
    const f = hack(k.px * 0.76);
    line(s, num.x + num.w, num.y, num.h, cut(f, v.num, num.w), f, { color: k.c.label, anchor: 'end', opacity: dim }, k.dpr);
  }
}

// ------------------------------------------------------------------ the icons

/** The sight that the map's own buttons have, for whom it follows. */
export interface SightView extends IconView { sight: true }
/** One of the pane's icons in `b`; `size`: of the font's line. */
export function icon(s: Svg, k: GroupInk, b: Rect, v: Pick<IconView, 'icon' | 'color' | 'ring'>, size: number, hot = false): void {
  if (hot) s.box(b, { r: 3, fill: [thin(k.c.ink, 0.07)] });
  if (v.ring) {
    const q = Math.min(b.w, b.h) / 24;
    const at = `transform="translate(${Math.round(b.x) + (b.w - 24 * q) / 2} ${Math.round(b.y) + (b.h - 24 * q) / 2}) scale(${q}) rotate(-90 12 12)" fill="none" stroke-width="2.2"`;
    s.group(at, () => {
      s.raw(`<circle cx="12" cy="12" r="10" stroke="${k.c.light ? mixSrgb(k.c.track, 0.75, k.c.lo) : 'rgba(0,0,0,0.55)'}"/>`);
      const { frac } = v.ring!;
      if (frac === null) s.raw(`<circle cx="12" cy="12" r="10" stroke="${v.color}" stroke-linecap="round" stroke-dasharray="2.4 3.2" opacity="0.6"/>`);
      else s.raw(`<circle cx="12" cy="12" r="10" stroke="${v.color}" stroke-linecap="round" stroke-dasharray="${ringDash(frac)}"/>`);
    });
  }
  const at = middle(b, k.ch * size);
  if ('sight' in v) sight(s, at[0] + at[2] / 2, at[1] + at[2] / 2, at[2], v.color);
  else sign(s, ...at, v.icon, v.color, 2);
}

// ------------------------------------------------------------------ a member

/** Where a row's parts are, from its corner. */
export interface RowPlan {
  one: boolean;
  h: number;
  /** The token, or the marker's box. */
  token: Rect | null;
  mark: Rect | null;
  /** What takes the pointer for either. */
  lead: Rect;
  name: Rect;
  nameText: string;
  tag: Rect | null;
  where: Rect | null;
  /** The status icons and the position. */
  icons: { v: IconView; b: Rect; time: { x: number; w: number } | null }[];
  sep: Rect | null;
  more: { b: Rect; text: string; rest: IconView[] } | null;
  bars: Bar[];
}
const tagFont = (k: GroupInk): Font => ({ ...hack(k.px * 0.72), track: 0.06 });
/** (A hair less: its letters are half a px over a whole number wide, which a browser rounds down.) */
const moreFont = (k: GroupInk): Font => hack(k.px * 0.7499);
export function plan(k: GroupInk, v: MemberView, l: GroupRows, token: boolean): RowPlan {
  const { w, cw, ch, px } = k;
  const { h } = l;
  const gap = cw * 0.7;
  const [x0, x1] = [pad(k), w - pad(k)];
  const nameFont = hack(px, v.player);
  const nameW = width(nameFont, v.name);
  const d = l.token;
  if (l.lines === 1) {
    const top = (h - ch) / 2;
    const leadW = token ? d + 4 : ch * 0.95;
    const mini = Math.max(4 * px, (x1 - x0) * 0.3);
    const all = v.tank ? [tankIcon(k.gold, false), ...v.statuses] : v.statuses;
    const shown = all.slice(0, COMPACT_ICONS);
    const rest = all.slice(COMPACT_ICONS);
    const moreText = `+${rest.length}`;
    const iw = ch * 0.95;
    const moreW = rest.length ? 2 + width(moreFont(k), moreText) : 0;
    const x = x1 - mini - gap - moreW - shown.length * iw;
    const nx = x0 + leadW + gap;
    const nw = Math.max(0, x - gap - nx);
    const n = v.bars.length;
    const bw = (mini - 3 * (n - 1)) / n;
    return {
      one: true, h,
      token: token ? { x: x0 + 2, y: (h - d) / 2, w: d, h: d } : null,
      mark: token ? null : { x: x0, y: top, w: leadW, h: ch },
      lead: { x: x0, y: 0, w: leadW, h },
      name: { x: nx, y: top, w: nw, h: ch },
      nameText: cut(nameFont, v.name, nw),
      tag: null, where: null, sep: null,
      icons: shown.map((q, i) => ({ v: q, b: { x: x + i * iw, y: top, w: iw, h: ch }, time: null })),
      more: rest.length ? { b: { x: x + shown.length * iw, y: top, w: moreW, h: ch }, text: moreText, rest } : null,
      bars: v.bars.map((_, i) => tube({ x: x1 - mini + i * (bw + 3), y: 0, w: bw, h }, Math.max(3, ch * 0.24))),
    };
  }
  const leadW = token ? d + 4 : 0;
  const bx = token ? x0 + leadW + cw * 0.6 : x0;
  // The name's line: from the right, what keeps its width.
  const timeFont = hack(px * 0.78);
  const parts: { v: IconView; w: number; time: number }[] = [...(v.tank ? [tankIcon(k.gold, true)] : []), ...v.statuses].map((q) => ({ v: q, w: ch, time: q.time === undefined ? 0 : width(timeFont, q.time) }));
  let sw = parts.reduce((a, q) => a + q.w + (q.time ? 2 + 3 + q.time : 0), 0) + 2 * Math.max(0, parts.length - 1);
  if (v.position) sw += (parts.length ? 2 + 7 + 2 : 0) + ch;
  const tagW = v.tag ? width(tagFont(k), v.tag) + 0.8 * 0.72 * px + 2 : 0;
  const small = hack(px * 0.8);
  const pin = 1.05 * 0.8 * px;
  const roomW = v.room ? pin + 0.3 * 0.8 * px + width(small, v.room) : 0;
  const mark = token ? 0 : ch * 0.95;
  const room = x1 - bx - (mark ? mark + gap : 0) - gap - sw - (v.tag ? tagW + gap : 0) - (v.room ? gap : 0);
  const free = room - nameW - roomW;
  const share = free < 0 ? Math.max(0, room) / (nameW + roomW) : 1;
  const nw = free >= 0 ? nameW + free : nameW * share;
  const rw = roomW * share;
  const top = 1;
  let x = bx + (mark ? mark + gap : 0);
  const name = { x, y: top, w: nw, h: ch };
  x += nw + gap;
  const tagH = 1.35 * 0.72 * px + 2;
  const tag = v.tag ? { x, y: top + (ch - tagH) / 2, w: tagW, h: tagH } : null;
  if (tag) x += tagW + gap;
  const where = v.room ? { x, y: top, w: rw, h: ch } : null;
  if (where) x += rw + gap;
  const icons: RowPlan['icons'] = [];
  for (const q of parts) {
    if (icons.length) x += 2;
    const b = { x, y: top, w: ch, h: ch };
    x += ch;
    icons.push({ v: q.v, b, time: q.time ? { x: x + 3, w: q.time } : null });
    if (q.time) x += 5 + q.time;
  }
  let sep: Rect | null = null;
  if (v.position) {
    if (parts.length) {
      sep = { x: x + 5, y: top + (ch - ch * 0.65) / 2, w: 1, h: ch * 0.65 };
      x += 11;
    }
    icons.push({ v: v.position, b: { x, y: top, w: ch, h: ch }, time: null });
  }
  const n = v.bars.length;
  const bw = x1 - bx;
  const one = (bw - gap * (n - 1)) / n;
  // Three lines: evenly under the name, with a column of numbers (a bar without one is only as high as itself).
  const items = v.bars.map((q) => (q.num ? Math.max(l.bar, 0.76 * px) : l.bar));
  const even = Math.max(0, (h - ch - 2 - items.reduce((a, q) => a + q, 0)) / (n + 1));
  let down = ch;
  const numW = 9 * width(hack(px * 0.76), '0');
  return {
    one: false, h,
    token: token ? { x: x0 + 2, y: (h - d) / 2, w: d, h: d } : null,
    mark: token ? null : { x: x0, y: top, w: mark, h: ch },
    lead: token ? { x: x0, y: 0, w: leadW, h } : { x: x0, y: top, w: mark, h: ch },
    name, nameText: cut(nameFont, v.name, nw),
    tag, where, icons, sep, more: null,
    bars: v.bars.map((_, i) => {
      if (l.lines === 2) return tube({ x: bx + i * (one + gap), y: ch, w: one, h: h - ch }, l.bar);
      const item = items[i]!;
      const y = down + even;
      down = y + item;
      const nx = x1 - numW;
      return { ...tube({ x: bx, y, w: nx - cw * 0.6 - bx, h: item }, l.bar), num: { x: nx, y: y + (item - 0.76 * px) / 2, w: numW, h: 0.76 * px } };
    }),
  };
}

/** True: the icon counts down, and is a sheet of its own. */
export const ticks = (v: IconView): boolean => v.ring !== undefined && v.ring.frac !== null;

/** An icon's size in its box, of a cell's height. */
const inBox = (p: RowPlan, v: IconView): number => (p.one ? 0.7 : v.ring ? 0.52 : 0.78);

/** A row's card and all on it that no value moves. `over`: what of it the pointer is on ('': the row). */
export function row(k: GroupInk, p: RowPlan, v: MemberView, over: string | null): Svg {
  const { c, px, dpr } = k;
  const s = sheet(k, { x: 0, y: 0, w: k.w, h: p.h }, c.light ? 6 : 3);
  rowCard(s, k, p.h, p.one, over !== null);
  const dim = v.dim ? 0.5 : 1;
  const { ch } = k;
  if (p.mark) sign(s, ...middle(p.mark, ch * 0.8), v.marker.icon, v.marker.color, 2, dim);
  const name = (): unknown => line(s, p.name.x, p.name.y, ch, p.nameText, hack(px, v.player), { color: v.player ? c.ink : c.label, opacity: dim }, dpr);
  if (p.name.w > 2 * k.cw) name();
  else if (p.name.w > 0) s.clip({ ...p.name, y: p.name.y - 2, h: ch + 4 }, name);
  if (p.tag) {
    s.box(p.tag, { r: 3, fill: [c.light ? c.hi : 'rgba(0,0,0,0.3)'], border: frostEdge(k) });
    line(s, p.tag.x + 1 + 0.4 * 0.72 * px, p.tag.y + 1, p.tag.h - 2, v.tag!, tagFont(k), { color: c.light ? lch(k.border, 0.3, (q) => Math.min(q * 0.9, 0.06)) : c.label }, dpr);
  }
  if (p.where) {
    const f = hack(px * 0.8);
    const pin = 1.05 * f.size;
    const { where } = p;
    s.clip({ ...where, y: where.y - 2, h: where.h + 4 }, () => {
      sign(s, Math.round(where.x), Math.round(where.y + (where.h - pin) / 2), pin, 'pin', c.label, 2);
      line(s, where.x + pin + 0.3 * f.size, where.y, where.h, v.room!, f, { color: c.label }, dpr);
    });
  }
  if (p.sep) s.box(p.sep, { fill: [frostEdge(k)] });
  for (const q of p.icons) if (!ticks(q.v)) icon(s, k, q.b, q.v, inBox(p, q.v), over === q.v.icon);
  if (p.more) line(s, p.more.b.x + 2, p.more.b.y, ch, p.more.text, moreFont(k), { color: c.label }, dpr);
  return s;
}
/** An icon that counts down, with its time. */
export function timed(k: GroupInk, p: RowPlan, q: RowPlan['icons'][number], over: boolean): Svg {
  const s = sheet(k, { ...q.b, w: q.time ? q.time.x + q.time.w - q.b.x : q.b.w }, 1);
  icon(s, k, q.b, q.v, inBox(p, q.v), over);
  if (q.time) line(s, q.time.x, q.b.y, q.b.h, q.v.time!, hack(k.px * 0.78), { color: q.v.color }, k.dpr);
  return s;
}
export function bars(k: GroupInk, p: RowPlan, v: MemberView): Svg {
  const [a, z] = [p.bars[0]!, p.bars.at(-1)!];
  const end = z.num ?? z.b;
  const s = sheet(k, { x: a.b.x, y: Math.min(a.b.y, a.num?.y ?? a.b.y), w: end.x + end.w - a.b.x, h: Math.max(z.b.y + z.b.h, end.y + end.h) - Math.min(a.b.y, a.num?.y ?? a.b.y) }, 2);
  p.bars.forEach((b, i) => bar(s, k, b, v.bars[i]!, v.dim ? 0.5 : 1));
  return s;
}

// ----------------------------------------------------------------- the token

/** A face in the round `b` (whole px), its ring and a dark line `out` px round it. `icon`: for who has no picture. */
export function disc(s: Svg, b: Rect, ring: string, { look, art }: Face, out: number, icon?: () => void): void {
  const [cx, cy, r] = [b.x + b.w / 2, b.y + b.h / 2, b.w / 2];
  const lib = look.kind === 'lib';
  const at = lib ? 0.38 : 0.4;
  const far = b.w * Math.hypot(0.5, 1 - at);
  s.box(b, {
    r,
    fill: look.kind === 'icon' ? ['#1a1c20'] : [{ rx: far, ry: far, cx: b.w / 2, cy: b.w * at, stops: lib ? [[0, '#6f685b'], [0.78, '#2a2620']] : [[0, '#3a2222'], [0.72, '#120c0c']] }],
    shadow: [{ spread: 1, color: ring }, { spread: out, color: '#000000' }],
  });
  // (An own image is a square cut round as it is, on the drawings' ground.)
  const own = look.kind === 'own' || look.kind === 'pub';
  const by = own ? 1 : lib ? 1.12 : 1.2;
  const [x, y, side] = [b.x - (b.w * (by - 1)) / 2, b.y - b.w * (by - 1) * (lib ? 0.08 : 0.12), b.w * by];
  s.group(`clip-path="${s.def((id) => `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>`)}"`, () => {
    if (art && 'image' in art) s.raw(`<image x="${x}" y="${y}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" href="${art.image}"/>`);
    else if (art) s.raw(`<g transform="translate(${x} ${y}) scale(${side / 200})">${art.svg}</g>`);
    else if (look.kind === 'icon') icon?.();
  });
}
export function token(k: GroupInk, place: Rect, ring: string, face: Face, marker: IconView, dim: number): Svg {
  const b = whole(place);
  const s = sheet(k, b, 3);
  const draw = (): void => disc(s, b, ring, face, 2, () => sign(s, ...middle(b, b.w * 0.62), marker.icon, marker.color, 2));
  if (dim < 1) s.group(`opacity="${dim}"`, draw);
  else draw();
  return s;
}
/** The HP round the token, below full. */
export function arc(k: GroupInk, place: Rect, hp: number, color: string, dim: number): Svg {
  const b = whole(place);
  const w = Math.max(1, Math.round(b.w * 0.035 * 2) / 2);
  const r = b.w / 2 + 2.5 + w / 2;
  const len = 2 * Math.PI * r;
  const side = Math.ceil(2 * (r + w / 2 + 1));
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  const s = sheet(k, { x: cx - side / 2, y: cy - side / 2, w: side, h: side });
  s.group(`transform="translate(${cx} ${cy}) rotate(-90)" fill="none"${dim < 1 ? ` opacity="${dim}"` : ''}`, () => {
    s.raw(`<circle r="${r}" stroke="#000000" stroke-opacity="0.78" stroke-width="${w + 1}"/>`);
    if (hp > 0) s.raw(`<circle r="${r}" stroke="${color}" stroke-width="${w}" stroke-dasharray="${(len * hp).toFixed(2)} ${len.toFixed(2)}"/>`);
  });
  return s;
}

// ----------------------------------------------------------------- the fight

export interface FightPlan {
  h: number;
  /** The card, else the strip. */
  card: boolean;
  shield: Rect | null;
  foeIcon: Rect;
  tank: Rect | null;
  foe: Rect | null;
  tankText: string;
  foeText: string;
  tankBar: Bar | null;
  foeBar: Bar;
  tankSub: Rect | null;
  foeSub: Rect | null;
  /** The medallion, or the strip's word. */
  vs: Rect | null;
}
export function fightPlan(k: GroupInk, f: FightView, form: 'card' | 'strip'): FightPlan {
  const { w, ch, px } = k;
  const gap = 0.4 * px;
  const bold = hack(px, true);
  const { tank } = f;
  if (form === 'strip') {
    const [x0, x1] = [pad(k), w - pad(k)];
    const th = Math.max(4, ch * 0.3);
    if (!tank) {
      const x = x0 + ch + gap;
      const nw = Math.min(width(bold, f.foe.name), Math.max(0, x1 - x - gap));
      return { h: ch, card: false, shield: null, foeIcon: { x: x0, y: 0, w: ch, h: ch }, tank: null, tankText: '', foe: { x, y: 0, w: nw, h: ch }, foeText: cut(bold, f.foe.name, nw), tankBar: null, foeBar: tube({ x: x + nw + gap, y: 0, w: Math.max(0, x1 - x - nw - gap), h: ch }, th), tankSub: null, foeSub: null, vs: null };
    }
    const vw = width(hack(px * 0.7), 'vs');
    const bw = (x1 - x0 - 2 * ch - vw - 4 * gap) / 2;
    const a = x0 + ch + gap;
    const v = a + bw + gap;
    const z = v + vw + gap;
    return { h: ch, card: false, shield: { x: x0, y: 0, w: ch, h: ch }, foeIcon: { x: x1 - ch, y: 0, w: ch, h: ch }, tank: null, foe: null, tankText: '', foeText: '', tankBar: tube({ x: a, y: 0, w: bw, h: ch }, th), foeBar: { ...tube({ x: z, y: 0, w: bw, h: ch }, th), foe: true }, tankSub: null, foeSub: null, vs: { x: v, y: 0, w: vw, h: ch } };
  }
  const x0 = 1 + (tank ? pad(k) : 0.3 * px);
  const x1 = w - x0;
  const side = tank ? (x1 - x0 - 2 * ch) / 2 : x1 - x0;
  const th = Math.max(6, ch * 0.45);
  const most = Math.max(0, side - ch - gap);
  const fw = Math.min(most, width(bold, f.foe.name));
  const fx = x1 - side;
  const foe = tank ? { x: x1 - ch - gap - fw, y: 1, w: fw, h: ch } : { x: x0 + ch + gap, y: 1, w: fw, h: ch };
  const tw = tank ? Math.min(most, width(bold, tank.name)) : 0;
  return {
    h: 3 * ch, card: true,
    shield: tank ? { x: x0, y: 1, w: ch, h: ch } : null,
    foeIcon: { x: tank ? x1 - ch : x0, y: 1, w: ch, h: ch },
    tank: tank ? { x: x0 + ch + gap, y: 1, w: tw, h: ch } : null,
    foe,
    tankText: tank ? cut(bold, tank.name, tw) : '',
    foeText: cut(bold, f.foe.name, fw),
    tankBar: tank ? (tank.bar ? tube({ x: x0, y: 1 + ch, w: side, h: ch }, th, 4) : tube({ x: x0, y: 1 + ch, w: side, h: ch }, Math.max(4, ch * 0.3))) : null,
    foeBar: { ...tube({ x: fx, y: 1 + ch, w: side, h: ch }, th, 4), foe: tank !== null },
    tankSub: tank ? { x: x0, y: 1 + 2 * ch, w: side, h: ch } : null,
    foeSub: { x: fx, y: 1 + 2 * ch, w: side, h: ch },
    vs: tank ? { x: x0 + side + ch / 4, y: 1 + 0.75 * ch, w: 1.5 * ch, h: 1.5 * ch } : null,
  };
}
export function fight(k: GroupInk, p: FightPlan, f: FightView, over: string | null): Svg {
  const { c, px, dpr, w } = k;
  const { light } = c;
  const s = sheet(k, { x: 0, y: 0, w, h: p.h }, light ? 10 : 5);
  const [gold, red] = light ? ['rgba(143,106,0,0.08)', 'rgba(196,32,32,0.07)'] : ['rgba(232,195,90,0.07)', 'rgba(255,77,77,0.08)'];
  const sides: Layer = { deg: 90, stops: f.tank ? [[0, gold], [0.45, 'transparent'], [0.55, 'transparent'], [1, red]] : [[0, red], [0.7, 'transparent']] };
  const drop: Shadow[] = [{ y: 1, blur: 2, color: 'rgba(60,40,10,0.25)' }, { y: 3, blur: 8, color: 'rgba(60,40,10,0.1)' }];
  const lit: Shadow = { y: 1, color: thin(c.lamp, 0.3), inset: true };
  s.box({ x: 0, y: 0, w, h: p.h }, {
    r: p.card ? 5 : 3,
    fill: [sides, card(k, false)],
    ...(p.card ? { border: light ? 'rgba(60,40,10,0.1)' : frostEdge(k) } : {}),
    shadow: light ? drop : p.card ? [lit, { y: 1, blur: 3, color: 'rgba(0,0,0,0.5)' }] : [lit, { spread: 1, color: frostEdge(k), inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,0.45)' }],
  });
  const bold = hack(px, true);
  if (p.shield) icon(s, k, p.shield, tankIcon(k.gold, true), 0.78, over === 'tank');
  icon(s, k, p.foeIcon, { icon: 'foe', color: k.foe }, 0.78, over === 'foe');
  if (p.tank) line(s, p.tank.x, p.tank.y, k.ch, p.tankText, bold, { color: c.ink }, dpr);
  if (p.foe) line(s, p.foe.x, p.foe.y, k.ch, p.foeText, bold, { color: foeInk(k) }, dpr);
  if (p.vs && !p.card) line(s, p.vs.x, 0, k.ch, 'vs', hack(px * 0.7), { color: k.mid }, dpr);
  else if (p.vs) {
    const b = p.vs;
    const side = b.w - 2;
    const at = light ? 0.3 : 0.4;
    const far = side * Math.hypot(0.5, 1 - at);
    s.box(b, {
      r: b.w / 2,
      fill: [{ rx: far, ry: far, cx: side / 2, cy: side * at, stops: light ? [[0, c.hi], [0.75, 'transparent']] : [[0, thin(c.lamp, 0.3)], [0.7, 'transparent']] }, light ? c.iron : 'rgba(0,0,0,0.4)'],
      border: light ? k.engrave : frostEdge(k),
      ...(light ? { shadow: [{ y: 1, blur: 2, color: 'rgba(50,35,10,0.35)' }] } : {}),
    });
    const font = cinzel(px * 0.68, 0.04);
    line(s, b.x + b.w / 2, b.y + (b.h - k.ch) / 2, k.ch, 'vs', font, { color: light ? lch(k.border, 0.3, (q) => Math.min(q * 0.9, 0.06)) : mixSrgb(c.lamp, 0.6, '#dddddd'), anchor: 'middle', ...(light ? { shadow: [{ y: 1, color: 'rgba(255,255,255,0.6)' }] } : {}) }, dpr);
  }
  return s;
}
/** One side's bar and what stands under it. */
export function fightSide(k: GroupInk, b: Bar, v: BarView | null, sub: Rect | null, text: string, foe: boolean): Svg {
  const s = sheet(k, { ...b.b, h: (sub ? sub.y + sub.h : b.b.y + b.b.h) - b.b.y }, 2);
  bar(s, k, b, v, 1);
  if (sub && text) {
    const f = hack(k.px * 0.8);
    const right = foe && b.foe;
    line(s, right ? sub.x + sub.w : sub.x, sub.y, sub.h, cut(f, text, sub.w), f, { color: foe ? foeInk(k) : k.c.label, anchor: right ? 'end' : 'start' }, k.dpr);
  }
  return s;
}
export function over(k: GroupInk, more: number): Svg {
  const s = sheet(k, { x: 0, y: 0, w: k.w, h: k.ch });
  line(s, pad(k), 0, k.ch, `↓ ${more} more member${more === 1 ? '' : 's'}`, hack(k.px * 0.85), { color: '#d9a54a' }, k.dpr);
  return s;
}
