// The Comm pane's pictures (src/panes/comm.css): the chat column's entries,
// the messages, the search's hits, the reply line's card and the round
// buttons, each a sheet of its own. A message's is drawn from its own top:
// one that only moves up as new talk comes is not painted again.

import type { IconName } from '../../../src/panes/icons';
import { type Spot, clusterLayout } from '../../../src/panes/token-model';
import type { Face } from '../looks';
import { disc as tokenDisc } from './group';
import { lch, mixLab } from './ink';
import { type PaneInk, hack, line, mixSrgb, sign, thin } from './pane';
import { type Font, type Rect, type Shadow, Svg, corners, lineBase, width } from './svg';

export interface CommInk {
  c: PaneInk;
  dpr: number;
  cw: number;
  ch: number;
  /** The font's size: the style sheet's em. */
  em: number;
  dim: string;
  self: string;
  hot: string;
  sel: string;
  card: string;
  /** Under a disc's or a bubble's tint, and under a line in a clear pane. */
  base: string;
  back: string;
  float: string;
  soft: string;
  edge: string;
  lit: Shadow[];
  drop: Shadow;
  badge: string;
  badgeInk: string;
  bub: number;
  rim: number;
  mine: number;
  mineBub: number;
  mineEdge: number;
}
/** `fill`: the tint's own ground, also of a clear pane; `border` its border colour. */
export function commInk(c: PaneInk, border: string, fill: string, cell: { w: number; h: number; dpr: number }, em: number): CommInk {
  const back = c.clear ? thin(fill, 0.62) : 'rgba(0,0,0,0)';
  const all = { c, dpr: cell.dpr, cw: cell.w, ch: cell.h, em, dim: c.label, back };
  if (c.light) {
    const self = lch(border, 0.45, (q) => Math.min(q * 1.6, 0.09));
    return {
      ...all, self, hot: lch(border, 0.3, (q) => Math.min(q * 0.9, 0.06)), sel: thin(self, 0.14), card: mixSrgb('#fffdf8', 0.92, back), base: mixSrgb('#fffdf8', 0.9, back),
      float: '#fffdf8', soft: 'rgba(0,0,0,0.06)', edge: thin(c.lo, 0.45), lit: [], drop: { y: 1, blur: 2, color: 'rgba(60,40,10,0.22)' }, badge: '#8a5a0e', badgeInk: '#fffaf0',
      bub: 0.14, rim: 0.3, mine: 0.09, mineBub: 0.09, mineEdge: 0.22,
    };
  }
  return {
    ...all, self: mixLab(c.lamp, 0.62, '#fff1cf'), hot: mixSrgb(c.ink, 0.55, '#ffffff'), sel: thin(c.lamp, 0.15), card: mixSrgb(c.lamp, 0.08, back), base: back,
    float: mixSrgb(c.lamp, 0.1, fill), soft: thin(c.lamp, 0.05), edge: thin(c.lamp, 0.24), lit: [{ y: 1, color: thin(c.lamp, 0.22), inset: true }], drop: { y: 1, blur: 2, color: 'rgba(0,0,0,0.45)' }, badge: '#f0b84f', badgeInk: '#170f03',
    bub: 0.18, rim: 0.18, mine: 0.07, mineBub: 0.1, mineEdge: 0.12,
  };
}

const LINE = 1.3;
const sheet = (k: CommInk, r: Rect, m = 0): Svg => new Svg({ x: Math.floor(r.x - m), y: Math.floor(r.y - m), w: Math.ceil(r.w + 2 * m) + 1, h: Math.ceil(r.h + 2 * m) + 1 }, 1, k.dpr);
/** `text-overflow: ellipsis`: spaces stay before it, and so does the first letter. */
export function cut(f: Font, text: string, w: number): string {
  if (width(f, text) <= w + 0.01) return text;
  const all = [...text];
  let n = Math.min(all.length, Math.ceil(w / Math.max(1, width(f, '0'))) + 1);
  while (n > 0 && width(f, `${all.slice(0, n).join('')}…`) > w) n--;
  return n > 0 ? `${all.slice(0, n).join('')}…` : (all[0] ?? '');
}

/** Where a picture's corner is: a browser rounds each part's own place, so what a picture is of a px counts. */
export interface Corner {
  x: number;
  y: number;
}

// ------------------------------------------------------------------- a token

/** A character's token: the look and its picture (looks.ts), and its ring. */
export interface Token {
  /** Changes with what is seen. */
  key: string;
  face: Face;
  ring: string;
}
function disc(s: Svg, at: Rect, t: Token, out: number): void {
  const [x, y] = [Math.round(at.x), Math.round(at.y)];
  const d = Math.round(at.x + at.w) - x;
  tokenDisc(s, { x, y, w: d, h: d }, t.ring, t.face, out);
}

// ------------------------------------------------------------------- the text

export interface Run {
  text: string;
  color: string;
  bold?: boolean;
  italic?: boolean;
  under?: boolean;
  bg?: string;
}
export interface FlowLine {
  /** Its characters, those of a break left out at its end. */
  from: number;
  to: number;
  /** Where each begins, and the last one ends. */
  xs: number[];
}
/** Words in lines, as `white-space: pre-wrap; overflow-wrap: anywhere`. */
export interface Flow {
  chars: string[];
  /** Which run each character is of. */
  of: number[];
  runs: readonly Run[];
  lines: FlowLine[];
  size: number;
  /** The widest line; `w` when a line was broken. */
  w: number;
}
const steps = new Map<number, number>();
function step(size: number, c: string): number {
  if (c.length > 1 || c < ' ' || c > '~') return width(hack(size), c);
  let v = steps.get(size);
  if (v === undefined) steps.set(size, (v = width(hack(size), '0')));
  return v;
}
/** `lead`: what the token takes before the first word. */
export function flow(runs: readonly Run[], size: number, w: number, lead = 0): Flow {
  const chars: string[] = [];
  const of: number[] = [];
  runs.forEach((r, i) => {
    for (const c of r.text) {
      chars.push(c === '\n' || c === '\t' ? ' ' : c);
      of.push(i);
    }
  });
  const lines: FlowLine[] = [];
  let from = 0;
  let x = lead;
  let xs: number[] = [];
  /** Where the line may end: the next one's first character. */
  let gap = -1;
  const end = (to: number): void => {
    lines.push({ from, to, xs: [...xs.slice(0, to - from), to - from < xs.length ? xs[to - from]! : x] });
    from = to;
    x = 0;
    xs = [];
    gap = -1;
  };
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const before = chars[i - 1];
    if (i > from && c !== ' ' && (before === ' ' || (before === '-' && /\p{L}/u.test(c) && chars[i - 2] !== ' ') || (before === '?' && /[\p{L}\d]/u.test(c)))) gap = i;
    const by = step(size, c);
    // (Spaces hang over the end.)
    if (c !== ' ' && x + by > w + 0.01 && i > from) {
      const to = gap > from ? gap : i;
      end(to);
      for (let j = to; j < i; j++) {
        xs.push(x);
        x += step(size, chars[j]!);
      }
    }
    xs.push(x);
    x += by;
  }
  end(chars.length);
  let wide = 0;
  if (lines.length > 1) wide = w;
  else wide = lines[0]!.xs.at(-1)!;
  return { chars, of, runs, lines, size, w: wide };
}
/** The text with its first line's top at `y`. */
function put(s: Svg, k: CommInk, f: Flow, x: number, y: number): void {
  const lh = f.size * LINE;
  f.lines.forEach((l, n) => {
    const top = y + n * lh;
    for (let i = l.from; i < l.to; ) {
      let j = i + 1;
      while (j < l.to && f.of[j] === f.of[i]) j++;
      const r = f.runs[f.of[i]!]!;
      const font = hack(f.size, r.bold, r.italic);
      const [a, b] = [x + l.xs[i - l.from]!, x + l.xs[j - l.from]!];
      const foot = Math.round(lineBase(font, top, lh));
      if (r.bg) s.box({ x: a, y: foot - Math.round(0.928 * f.size), w: b - a, h: Math.round(0.928 * f.size) + Math.round(0.236 * f.size) }, { r: 2, fill: [r.bg] });
      line(s, a, top, lh, f.chars.slice(i, j).join(''), font, { color: r.color }, k.dpr);
      if (r.under) s.box({ x: a, y: foot + 2, w: b - a, h: 1 }, { fill: [r.color] });
      i = j;
    }
  });
}

// ------------------------------------------------------------- the messages

/** One thing in the thread or among the hits, drawn from its own top. */
export interface Block {
  h: number;
  draw(over: boolean): Svg;
  /** Its text, for marking, and where the first line begins. */
  text: { flow: Flow; x: number; y: number } | null;
  /** What the pointer lights, and is over for the tooltip. */
  box: Rect;
  /** It is another picture under the pointer. */
  lights: boolean;
  tip: string;
}
export const NOTHING: Block = { h: 0, draw: () => new Svg({ x: 0, y: 0, w: 1, h: 1 }), text: null, box: { x: 0, y: 0, w: 0, h: 0 }, lights: false, tip: '' };
export interface Message {
  /** A line, an action in a chat, a bubble, a note of the Group's. */
  kind: 'line' | 'act' | 'bubble' | 'note';
  runs: Run[];
  /** The time above it. */
  sep: string | null;
  /** Nothing above it. */
  first: boolean;
  mine: boolean;
  /** The sender's colour. */
  ink: string;
  face: Token | null;
  /** Right after another of the same. */
  cont: boolean;
  whisper: boolean;
  /** The channel's word and the time, beside a bubble. */
  meta: readonly [string, string];
  tip: string;
}
export function message(k: CommInk, m: Message, x0: number, w: number): Block {
  const { em } = k;
  const size = m.kind === 'act' ? em * 0.9 : m.kind === 'note' ? em * 0.8 : em;
  const small = em * 0.75;
  const lead = m.face ? 1.45 * size : 0;
  const [padX, padY] = { line: [0.35, 0.05], act: [0.35, 0.05], bubble: [0.6, 0.15], note: [0.6, 0] }[m.kind].map((v) => v * size) as [number, number];
  const most = m.kind === 'bubble' ? w * 0.8 : w;
  const f = flow(m.runs, size, most - 2 * padX, lead);
  const above = { line: m.first || m.sep !== null ? 0 : 1, act: 0.4 * size, bubble: (m.cont ? 0.12 : 0.4) * em, note: 0.5 * size }[m.kind];
  const below = { line: 0, act: 0.05 * size, bubble: 0, note: 0.1 * size }[m.kind];
  let y = 0;
  let sep: Rect | null = null;
  if (m.sep !== null) {
    const sw = width(hack(small * 0.9999), m.sep) + small;
    sep = { x: x0 + (w - sw) / 2, y: 0.7 * small, w: sw, h: LINE * small };
    y = sep.y + sep.h + Math.max(0.15 * small, above);
  } else y = above;
  const bw = m.kind === 'line' || m.kind === 'act' ? w : f.w + 2 * padX;
  const box = { x: m.kind === 'note' ? x0 + (w - bw) / 2 : m.kind === 'bubble' && m.mine ? x0 + w - bw : x0, y, w: bw, h: f.lines.length * LINE * size + 2 * padY };
  const at = { x: box.x + padX, y: y + padY };
  const h = y + box.h + below;
  const draw = (over: boolean): Svg => {
    const s = sheet(k, { x: x0, y: 0, w, h }, 4);
    if (sep) {
      if (k.c.clear) s.box(sep, { r: small / 2, fill: [k.back] });
      line(s, sep.x + small / 2, sep.y, sep.h, m.sep!, hack(small * 0.9999), { color: k.dim }, k.dpr);
    }
    if (m.kind === 'bubble') {
      const [r, q] = [0.75 * em, 0.2 * em];
      const ink = m.mine ? k.self : m.ink;
      const radii: [number, number, number, number] = m.mine ? [r, r, q, r] : [r, r, r, q];
      s.box(box, { r: radii, fill: [mixSrgb(ink, m.mine ? k.mineBub : k.bub, k.base)], shadow: [{ spread: 1, color: thin(ink, m.mine ? k.mineEdge : k.rim), inset: true }, ...(k.c.light ? [k.drop] : [])] });
      if (m.whisper) {
        const [x, t] = [Math.round(box.x), Math.round(box.y)];
        const b = { x: x + 0.5, y: t + 0.5, w: Math.round(box.x + box.w) - x - 1, h: Math.round(box.y + box.h) - t - 1 };
        const rr = radii.map((v) => Math.min(v, (b.h + 1) / 2) - 0.5) as typeof radii;
        // Dashes of 3 and gaps of 2, a whole number of them round it.
        const len = 2 * (b.w + b.h) - rr.reduce((a, v) => a + v * (2 - Math.PI / 2), 0);
        const n = Math.max(1, Math.round(len / 5));
        s.raw(`<path d="${corners(b, rr)}" fill="none" stroke="${thin(ink, 0.55)}" stroke-dasharray="3 ${(len / n - 3).toFixed(3)}"/>`);
      }
      if (over) {
        const mf = hack(em * 0.62);
        const lh = 1.15 * mf.size;
        const top = box.y + box.h - 0.1 * mf.size - 2 * lh;
        const x = m.mine ? box.x - 0.45 * mf.size : box.x + box.w + 0.45 * mf.size;
        m.meta.forEach((t, i) => line(s, x, top + i * lh, lh, t, mf, { color: thin(k.dim, 0.75), anchor: m.mine ? 'end' : 'start' }, k.dpr));
      }
    } else if (m.kind === 'note') s.box(box, { r: 0.6 * size, fill: k.c.clear ? [k.back] : [], shadow: [{ spread: 1, color: k.edge, inset: true }] });
    else if (m.mine || k.c.clear) s.box(box, { r: 0.2 * size, fill: [m.mine ? mixSrgb(k.self, k.mine, k.back) : k.back] });
    if (m.face) {
      const d = 1.1 * size;
      const foot = lineBase(hack(size), at.y, LINE * size) + 0.22 * size;
      disc(s, { x: at.x, y: foot - d, w: d, h: d }, m.face, 2);
    }
    put(s, k, f, at.x, at.y);
    return s;
  };
  return { h, draw, text: { flow: f, ...at }, box, lights: m.kind === 'bubble', tip: m.tip };
}

// -------------------------------------------------------------- the search

/** What lies between two of the hits. */
export const hitGap = (k: CommInk): number => 0.25 * k.em;
export function heading(k: CommInk, text: string, x0: number, w: number): Block {
  const f: Font = { ...hack(k.em * 0.72, true), track: 0.12 };
  const y = 0.4 * f.size;
  const h = LINE * f.size;
  const draw = (): Svg => {
    const s = sheet(k, { x: x0, y: 0, w, h: y + h });
    const x = line(s, x0, y, h, text.toUpperCase(), f, { color: k.dim }, k.dpr) + 0.5 * f.size;
    s.box({ x, y: y + (h - 1) / 2, w: Math.max(0, x0 + w - x), h: 1 }, { fill: [k.edge] });
    return s;
  };
  return { h: y + h, draw, text: null, box: { x: x0, y, w, h }, lights: false, tip: '' };
}
export function person(k: CommInk, p: { name: Run[]; ink: string; initial: string; ago: string }, x0: number, w: number): Block {
  const { em } = k;
  const d = 1.9 * em;
  const sub = hack(em * 0.8);
  const b = { x: x0, y: 0, w, h: Math.max(d, 1.2 * (em + sub.size)) + 0.5 * em };
  const draw = (over: boolean): Svg => {
    const s = sheet(k, b, 4);
    s.box(b, { r: 0.4 * em, fill: [mixSrgb(p.ink, 0.12, k.base)], shadow: [{ spread: 1, color: thin(p.ink, over ? 0.6 : 0.24), inset: true }, k.drop] });
    round(s, k, { x: x0 + 0.3 * em, y: (b.h - d) / 2, w: d, h: d }, p.ink, p.initial, null, 1.15);
    const x = x0 + 0.3 * em + d + 0.5 * em;
    const go = width(sub, 'Open chat →');
    const top = (b.h - 1.2 * (em + sub.size)) / 2;
    s.clip({ x, y: 0, w: Math.max(0, x0 + w - 0.5 * em - go - 0.5 * em - x), h: b.h }, () => {
      const f = flow(p.name, em, 1e6);
      f.runs.forEach((r, i) => {
        const at = f.of.indexOf(i);
        if (at < 0) return;
        const [a, z] = [x + f.lines[0]!.xs[at]!, x + f.lines[0]!.xs[f.of.lastIndexOf(i) + 1]!];
        if (r.bg) s.box({ x: a, y: top, w: z - a, h: 1.2 * em }, { r: 2, fill: [r.bg] });
        line(s, a, top, 1.2 * em, r.text, hack(em, true), { color: r.color }, k.dpr);
      });
      line(s, x, top + 1.2 * em, 1.2 * sub.size, p.ago, sub, { color: k.dim }, k.dpr);
    });
    line(s, x0 + w - 0.5 * em, (b.h - LINE * sub.size) / 2, LINE * sub.size, 'Open chat →', sub, { color: k.hot, anchor: 'end' }, k.dpr);
    return s;
  };
  return { h: b.h, draw, text: null, box: b, lights: true, tip: '' };
}
export function hit(k: CommInk, p: { head: string; runs: Run[]; ink: string }, x0: number, w: number): Block {
  const { em } = k;
  const small = hack(em * 0.72);
  const x = x0 + 2 + 0.45 * em;
  const f = flow(p.runs, em, x0 + w - 0.35 * em - x);
  const y = 0.15 * em + LINE * small.size;
  const b = { x: x0, y: 0, w, h: y + f.lines.length * LINE * em + 0.2 * em };
  const draw = (): Svg => {
    const s = sheet(k, b, 1);
    if (k.c.clear) s.box(b, { r: [0, 0.3 * em, 0.3 * em, 0], fill: [k.back] });
    s.box({ ...b, w: 2 }, { fill: [thin(p.ink, 0.7)] });
    line(s, x, 0.15 * em, LINE * small.size, p.head, small, { color: k.dim }, k.dpr);
    put(s, k, f, x, y);
    return s;
  };
  return { h: b.h, draw, text: { flow: f, x, y }, box: b, lights: false, tip: '' };
}
export function none(k: CommInk, text: string, x0: number, w: number): Block {
  const f = hack(k.em * 0.85);
  const h = LINE * f.size;
  const draw = (): Svg => {
    const s = sheet(k, { x: x0, y: 0, w, h });
    line(s, x0, 0, h, text, f, { color: k.dim }, k.dpr);
    return s;
  };
  return { h, draw, text: null, box: { x: x0, y: 0, w, h }, lights: false, tip: '' };
}

// -------------------------------------------------------------- the column

export interface Cluster {
  key: string;
  lead: Token;
  small: Token[];
  more: number;
}
export interface Entry {
  name: string;
  ink: string;
  /** The disc's letter or icon, or the token or tokens in its place. */
  initial: string;
  icon: IconName | null;
  tokens: Cluster | null;
  age: string;
  snip: string;
  /** What is unread: a number, a dot (''), or nothing (null). */
  badge: string | null;
  selected: boolean;
  dim: boolean;
}
/** How the column is laid: names or only discs, and one line an entry in a low pane. */
export interface ColumnForm {
  list: boolean;
  compact: boolean;
}
const discSize = (k: CommInk, o: ColumnForm): number => (o.compact ? 1.45 : 1.9) * k.em;
export function entryHeight(k: CommInk, o: ColumnForm): number {
  const text = o.list ? 1.2 * k.em * (o.compact ? 1 : 1.82) : 0;
  return Math.max(discSize(k, o), text) + 2 * (o.list && o.compact ? 0.1 : 0.2) * k.em;
}
/** An entry's round mark. */
function round(s: Svg, k: CommInk, b: Rect, ink: string, initial: string, icon: IconName | null, iconSize: number): void {
  s.box(b, { r: b.w / 2, fill: [mixSrgb(ink, 0.16, k.base)], shadow: [{ spread: 1, color: thin(ink, 0.45), inset: true }] });
  const size = iconSize * k.em;
  if (icon) sign(s, Math.round(b.x + (b.w - size) / 2), Math.round(b.y + (b.h - size) / 2), size, icon, ink, 2);
  else line(s, b.x + b.w / 2, b.y + (b.h - k.em) / 2, k.em, initial, hack(k.em, true), { color: ink, anchor: 'middle' }, k.dpr);
}
function cluster(s: Svg, k: CommInk, b: Rect, t: Cluster): void {
  if (!t.small.length && !t.more) return disc(s, b, t.lead, 2);
  const l = clusterLayout(1 + t.small.length + t.more);
  const at = (q: Spot, edge: number): Rect => ({ x: b.x + (q.x - q.d / 2) * b.w + edge, y: b.y + (q.y - q.d / 2) * b.w + edge, w: q.d * b.w - 2 * edge, h: q.d * b.w - 2 * edge });
  if (l.more) {
    const m = at(l.more, 1);
    s.box(m, { r: m.w / 2, fill: ['#1a1c20'], shadow: [{ spread: 1, color: '#000000' }] });
    const f: Font = { ...hack(k.em * 0.36, true), track: -0.08 };
    s.clip(m, () => void line(s, m.x + m.w / 2, m.y + (m.h - f.size) / 2, f.size, `+${l.moreN}`, f, { color: '#e8e2d4', anchor: 'middle' }, k.dpr), m.w / 2);
  }
  for (let i = t.small.length - 1; i >= 0; i--) disc(s, at(l.small[i]!, 1.5), t.small[i]!, 1.5);
  disc(s, at(l.lead, 2), t.lead, 2);
}
/** A see-through end of the list the entry is in: its place from the entry's top, and which ends. */
export interface Fade {
  y: number;
  h: number;
  up: boolean;
  down: boolean;
}
export function entry(k: CommInk, p: Corner, e: Entry, o: ColumnForm, w: number, over: boolean, fade: Fade | null): Svg {
  const { em } = k;
  const h = entryHeight(k, o);
  const s = sheet(k, { ...p, w, h }, 2);
  const draw = (): void => {
    if (e.selected) s.box({ ...p, w, h }, { r: 0.35 * em, fill: [k.sel], shadow: [{ spread: 1, color: thin(e.ink, 0.3), inset: true }] });
    else if (over) s.box({ ...p, w, h }, { r: 0.35 * em, fill: [k.soft] });
    const d = discSize(k, o);
    const av = { x: p.x + (o.list ? 0.25 * em : (w - d) / 2), y: p.y + (h - d) / 2, w: d, h: d };
    if (!e.tokens) round(s, k, av, e.ink, e.initial, e.icon, o.compact ? 0.95 : 1.15);
    else if (e.icon) cluster(s, k, { x: av.x - 0.25 * em, y: av.y - 0.25 * em, w: d + 0.5 * em, h: d + 0.5 * em }, e.tokens);
    else disc(s, av, e.tokens.lead, 2);
    const bf = hack(em * 0.72, true);
    const side = 1.35 * bf.size;
    const dot = 0.55 * bf.size;
    const bw = e.badge === null ? 0 : e.badge === '' ? dot : Math.max(side, width(bf, e.badge) + 0.6 * bf.size);
    const bh = e.badge === '' ? dot : side;
    if (o.list) {
      const x = p.x + 0.7 * em + d;
      const right = p.x + w - 0.35 * em - bw - 0.45 * em;
      const af = hack(em * 0.78);
      const sf = hack(em * 0.82);
      const nf = hack(em, true);
      const top = p.y + (h - 1.2 * (o.compact ? em : em + sf.size)) / 2;
      const aw = e.age ? width(af, e.age) : 0;
      // (An empty age keeps its gap.)
      const nw = Math.max(0, right - x - aw - 0.4 * em);
      line(s, x, top, 1.2 * em, cut(nf, e.name, nw), nf, { color: e.ink }, k.dpr);
      const foot = lineBase(nf, top, 1.2 * em);
      if (e.age) line(s, right - aw, foot - lineBase(af, 0, 1.2 * af.size), 1.2 * af.size, e.age, af, { color: k.dim }, k.dpr);
      if (!o.compact && e.snip) line(s, x, top + 1.2 * em, 1.2 * sf.size, cut(sf, e.snip, right - x), sf, { color: k.dim }, k.dpr);
    }
    if (e.badge !== null) {
      const b = o.list ? { x: p.x + w - 0.35 * em - bw, y: p.y + (h - bh) / 2, w: bw, h: bh } : { x: p.x + w - 0.1 * bf.size - bw, y: p.y, w: bw, h: bh };
      s.box(b, { r: Math.min(bw, bh) / 2, fill: [k.badge] });
      if (e.badge) line(s, b.x + bw / 2, b.y, side, e.badge, bf, { color: k.badgeInk, anchor: 'middle' }, k.dpr);
    }
  };
  const dimmed = (): void => void (e.dim ? s.group('opacity="0.45"', draw) : draw());
  if (!fade) dimmed();
  else {
    const top = p.y + fade.y;
    const part = Math.min(0.5, (2.2 * em) / fade.h);
    const stops = [...(fade.up ? [[0, 0], [part, 1]] : [[0, 1]]), ...(fade.down ? [[1 - part, 1], [1, 0]] : [[1, 1]])];
    const g = s.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${top + fade.h}">${stops.map(([at, a]) => `<stop offset="${at}" stop-color="#fff" stop-opacity="${a}"/>`).join('')}</linearGradient>`);
    const m = s.def((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="-9" y="${top}" width="${w + 18}" height="${fade.h}"><rect x="-9" y="${top}" width="${w + 18}" height="${fade.h}" fill="${g}"/></mask>`);
    s.group(`mask="${m}"`, dimmed);
  }
  return s;
}
/** The line between Group and the private chats, at `y`. */
export function gapLine(k: CommInk, p: Corner, w: number): Svg {
  const s = sheet(k, { ...p, w, h: 1 });
  s.box({ x: p.x + 0.5 * k.em, y: p.y, w: w - k.em, h: 1 }, { fill: [k.edge], opacity: 0.6 });
  return s;
}
/** More chats that way; a dot: one of them has unread talk. */
export function chevron(k: CommInk, up: boolean, dot: boolean): Svg {
  const { em } = k;
  const s = sheet(k, { x: 0, y: 0, w: 1.5 * em, h: em }, 1);
  sign(s, 0.25 * em, 0, em, up ? 'chevUp' : 'chevDown', thin(k.self, 0.6), 2);
  if (dot) s.box({ x: 1.1 * em, y: 0, w: 0.4 * em, h: 0.4 * em }, { r: 0.2 * em, fill: [k.badge] });
  return s;
}
/** The line and the handle between the column and the thread, `h` px high. */
export function spine(k: CommInk, h: number, over: boolean): Svg {
  const { em } = k;
  const [w, hh] = [1.15 * em, 1.6 * em];
  const s = sheet(k, { x: 3.5 - w / 2, y: 0, w, h }, 3);
  const c = thin(k.self, 0.55);
  const [top, len] = [0.06 * h, 0.88 * h];
  const by = (1.2 * em) / len;
  const at = { x: 3, y: top, w: 1, h: len };
  s.box({ ...at, h: len * (0.5 - by) }, { fill: [{ deg: 180, stops: [[0, 'transparent'], [Math.min(0.9, 0.12 / (0.5 - by)), c], [1, c]] }] });
  s.box({ ...at, y: top + len * (0.5 + by), h: len * (0.5 - by) }, { fill: [{ deg: 180, stops: [[0, c], [Math.max(0.1, 1 - 0.12 / (0.5 - by)), c], [1, 'transparent']] }] });
  const b = { x: 3.5 - w / 2, y: (h - hh) / 2, w, h: hh };
  s.box(b, { r: 0.4 * em, fill: [k.float], shadow: [{ spread: 1, color: over ? thin(k.self, 0.45) : k.edge, inset: true }, k.drop] });
  const i = 0.95 * em;
  sign(s, Math.round(b.x + (w - i) / 2), Math.round(b.y + (hh - i) / 2), i, 'chevLeft', over ? k.self : mixSrgb(k.self, 0.75, k.dim), 2.4);
  return s;
}

// ----------------------------------------------------------------- the rest

const raised = (k: CommInk, rim: string): Shadow[] => [...k.lit, { spread: 1, color: rim, inset: true }, k.drop];
/** The search: a round button, or the field it grows into, `w` px wide. */
export function search(k: CommInk, p: Corner, w: number, open: boolean, over: string | null): Svg {
  const { em } = k;
  const d = 1.7 * em;
  const s = sheet(k, { ...p, w, h: d }, 4);
  s.box({ ...p, w, h: d }, { r: d / 2, fill: [k.float], shadow: raised(k, k.soft) });
  const mid = (from: number, size: number): number => Math.round(from + (d - size) / 2);
  sign(s, mid(p.x, em), mid(p.y, em), em, 'search', over === 'find' ? k.hot : thin(k.c.ink, 0.8), 2);
  if (open) sign(s, mid(p.x + w - d, 0.75 * em), mid(p.y, 0.75 * em), 0.75 * em, 'close', k.dim, 2);
  return s;
}
/** Folded: the button that shows the chats. */
export function unfold(k: CommInk, p: Corner, over: boolean, dot: boolean): Svg {
  const { em } = k;
  const d = 1.7 * em;
  const s = sheet(k, { ...p, w: d, h: d }, 4);
  s.box({ ...p, w: d, h: d }, { r: d / 2, fill: [k.float], shadow: raised(k, k.soft) });
  sign(s, Math.round(p.x + (d - em) / 2), Math.round(p.y + (d - em) / 2), em, 'unfold', over ? k.hot : thin(k.c.ink, 0.8), 2);
  if (dot) s.box({ x: p.x + d - 0.4 * em, y: p.y, w: 0.4 * em, h: 0.4 * em }, { r: 0.2 * em, fill: [k.badge] });
  return s;
}
/** Folded: the open chat. */
export function chip(k: CommInk, p: Corner, e: Pick<Entry, 'name' | 'ink' | 'initial' | 'icon' | 'tokens'>, w: number): Svg {
  const { em } = k;
  const h = 1.7 * em;
  const s = sheet(k, { ...p, w, h }, 4);
  s.box({ ...p, w, h }, { r: h / 2, fill: [k.float], shadow: raised(k, thin(e.ink, 0.3)) });
  const d = 1.4 * 0.9 * em;
  const av = { x: p.x + 0.15 * em, y: p.y + (h - d) / 2, w: d, h: d };
  if (e.tokens) disc(s, av, e.tokens.lead, 2);
  else round(s, { ...k, em: 0.9 * em }, av, e.ink, e.initial, e.icon, 1.15);
  const f = hack(em, true);
  const x = av.x + d + 0.4 * em;
  line(s, x, p.y + (h - LINE * em) / 2, LINE * em, cut(f, e.name, p.x + w - 0.65 * em - x), f, { color: e.ink }, k.dpr);
  return s;
}
export const chipWidth = (k: CommInk, name: string, most: number): number => Math.min(most, (0.15 + 1.4 * 0.9 + 0.4 + 0.65) * k.em + width(hack(k.em, true), name));

/** Talk below the view: its height, and its picture `w` px wide. */
export const moreSize = (k: CommInk, text: string): { w: number; h: number; gap: number } => ({ w: width(hack(k.em * 0.8), text) + 1.4 * 0.8 * k.em, h: 1.6 * 0.8 * k.em, gap: 0.2 * 0.8 * k.em });
export function more(k: CommInk, p: Corner, text: string): Svg {
  const f = hack(k.em * 0.8);
  const { w, h } = moreSize(k, text);
  const s = sheet(k, { ...p, w, h });
  s.box({ ...p, w, h }, { r: 0.7 * f.size, fill: [k.badge] });
  line(s, p.x + 0.7 * f.size, p.y, h, text, f, { color: k.badgeInk }, k.dpr);
  return s;
}
export const replyHeight = (k: CommInk): number => (LINE + 0.3) * k.em;
/** The reply line's card. */
export function reply(k: CommInk, p: Corner, w: number, ink: string): Svg {
  const h = replyHeight(k);
  const r = 0.35 * k.em;
  const s = sheet(k, { ...p, w, h }, 4);
  s.box({ ...p, w, h }, { r, fill: [k.card], shadow: [k.drop] });
  const [x, y] = [Math.round(p.x), Math.round(p.y)];
  const [W, H] = [Math.round(p.x + w) - x, Math.round(p.y + h) - y];
  // Its left border alone: it thins out along the round corners.
  s.raw(`<path transform="translate(${x} ${y})" d="M${r} 0A${r} ${r} 0 0 0 0 ${r}V${H - r}A${r} ${r} 0 0 0 ${r} ${H}A${r - 2} ${r} 0 0 1 2 ${H - r}V${r}A${r - 2} ${r} 0 0 1 ${r} 0Z" fill="${thin(ink, 0.7)}"/>`);
  s.box({ x: x + 2, y, w: W - 2, h: H }, { r: [r - 2, r, r, r - 2], shadow: [...k.lit, { spread: 1, color: k.soft, inset: true }] });
  return s;
}
/** Where a field's row of cells stands, for text in a line `h` px high at `top`. */
export const fieldTop = (k: CommInk, top: number): number => Math.round(lineBase(hack(k.em), top, LINE * k.em)) - lineBase(hack(k.em), 0, k.ch);
