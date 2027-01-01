// The Statistics pane's pictures (src/chrome/stats-pane.css): the header,
// the four tiles, the list of kills with their bars, the last kill's card.
// Each part is a sheet of its own, and so is a kill: a second that passes
// paints the clock, a new kill two rows and the card.

import { RATING_LABEL, RATING_ORDER, type KillRating } from '../../../src/runs/kill-rating';
import { scaleBands, scalePos } from '../../../src/chrome/stats-pane-model';
import { type Corner, cut } from './comm';
export type { Corner };
import { type PaneInk, hack, line, mixSrgb, thin } from './pane';
import { type BoxStyle, type Font, type Rect, type Shadow, Svg, type TextStyle, lineBase, width } from './svg';

const LINE = 1.35;
type Tone = KillRating | 'pk' | null;

export interface StatsInk {
  c: PaneInk;
  dpr: number;
  /** The pane's own size of letters: 0.85 of the game text's. */
  e: number;
  hot: string;
  head: string;
  rule: string;
  card: string;
  edge: Shadow[];
  track: string;
  trackEdge: Shadow[];
  gloss: Exclude<BoxStyle['fill'], undefined>[number];
  tick: string;
  alt: string;
  on: string;
  badge: string;
  halo: boolean;
  star: string;
  teal: string;
  /** Text and fill of a rating, and of a pkill. */
  tones: Record<KillRating | 'pk', [string, string]>;
  /** What a card lies on; under a clear pane's rows too. */
  back: string;
  /** Behind the bare labels of a clear pane. */
  lift: Shadow[];
  pill: string;
}
/** `fill`: the pane's own ground, also of a clear pane. */
export function statsInk(c: PaneInk, fill: string, dpr: number, em: number): StatsInk {
  const back = c.clear ? thin(fill, 0.62) : 'rgba(0,0,0,0)';
  const all = { c, dpr, e: 0.85 * em, back, pill: mixSrgb(fill, 0.8, c.lamp) };
  const gloss = (a: number, b: number): StatsInk['gloss'] => ({ deg: 180, stops: [[0, `rgba(255,255,255,${a})`], [0.55, 'rgba(255,255,255,0)'], [1, `rgba(0,0,0,${b})`]] });
  const same = (t: Record<KillRating | 'pk', string>): StatsInk['tones'] => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [v, v]])) as StatsInk['tones'];
  return c.light
    ? {
        ...all, hot: mixSrgb(c.ink, 0.75, '#000000'), head: c.ink, rule: thin(c.lo, 0.45), card: mixSrgb('#fffdf8', 0.92, back),
        edge: [{ y: 1, blur: 2, color: 'rgba(60,40,10,0.22)' }, { spread: 1, color: 'rgba(0,0,0,0.06)', inset: true }],
        track: thin(c.track, 0.6), trackEdge: [{ y: 1, blur: 2, color: 'rgba(0,0,0,0.25)', inset: true }, { y: 1, color: 'rgba(255,255,255,0.7)' }],
        gloss: gloss(0.35, 0.1), tick: thin(c.lo, 0.6), alt: 'rgba(0,0,0,0.03)', on: '#000000', badge: '#fffdf8', halo: false, star: '#8a5a0e', teal: '#2e6f74',
        tones: { poor: ['#b0301e', '#d4553c'], meh: ['#985200', '#e0902e'], good: ['#2a56c8', '#4a7fd8'], great: ['#256e33', '#3f9a52'], superb: ['#7d5c00', '#e3b21e'], pk: ['#a5521c', '#d07a3a'] },
        lift: c.clear ? [{ blur: 3, color: 'rgba(255,253,245,0.95)' }] : [],
      }
    : {
        ...all, hot: mixSrgb(c.ink, 0.4, '#ffffff'), head: mixSrgb(c.lamp, 0.3, c.ink), rule: thin(c.lamp, 0.34), card: mixSrgb(c.lamp, 0.08, back),
        edge: [{ y: 1, color: thin(c.lamp, 0.26), inset: true }, { spread: 1, color: thin(c.lamp, 0.05), inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,0.45)' }],
        track: 'rgba(0,0,0,0.55)', trackEdge: [{ y: 1, blur: 1, color: 'rgba(0,0,0,0.7)', inset: true }, { y: 1, color: thin(c.lamp, 0.14) }],
        gloss: gloss(0.38, 0.15), tick: thin(c.lamp, 0.55), alt: 'rgba(255,255,255,0.018)', on: '#ffffff', badge: 'rgba(0,0,0,0.35)', halo: true, star: '#e3b341', teal: '#7cc4c8',
        tones: same({ poor: '#e0553c', meh: '#e8963a', good: '#86b6dc', great: '#5cc785', superb: '#ffd54a', pk: '#e0915a' }),
        lift: c.clear ? [{ blur: 3, color: 'rgba(0,0,0,0.9)' }] : [],
      };
}

// ----------------------------------------------------------------- the layout

export interface Layout {
  top: Rect;
  /** None in a small pane. */
  tiles: Rect[];
  section: Rect | null;
  list: Rect;
  row: number;
  card: Rect;
  /** The card without its scale and with smaller figures. */
  short: boolean;
  /** No column of ages. */
  narrow: boolean;
}
/** Everything's place in a pane `w` by `h` px; `scale`: the card has room for it (a pkill has none). */
export function layout(k: StatsInk, w: number, h: number, scale: boolean): Layout {
  const { e } = k;
  const [x, room, tall] = [0.4 * e, Math.max(1, w - 0.8 * e), h - 0.75 * e];
  const [short, bare, narrow] = [tall <= 26 * e, tall <= 21 * e, room <= 24 * e];
  const gap = 0.45 * e;
  let y = 0.35 * e;
  const next = (high: number): Rect => {
    const r = { x, y, w: room, h: high };
    y += high + gap;
    return r;
  };
  const top = next(LINE * e);
  let tiles: Rect[] = [];
  if (!bare && !(narrow && tall <= 30 * e)) {
    const [n, g, th] = [narrow ? 2 : 4, 0.35 * e, (0.65 + LINE * 1.98) * e];
    const all = next(narrow ? 2 * th + g : th);
    const tw = (room - g * (n - 1)) / n;
    tiles = [0, 1, 2, 3].map((i) => ({ x: x + (i % n) * (tw + g), y: all.y + Math.floor(i / n) * (th + g), w: tw, h: th }));
  }
  const section = bare ? null : next(LINE * 0.88 * e);
  const ch = cardHeight(k, short, scale);
  const list = next(Math.max(2.5 * e, h - 0.4 * e - ch - gap - y));
  return { top, tiles, section, list, row: Math.round(1.7 * e), card: { x, y, w: room, h: ch }, short, narrow };
}
const big = (short: boolean): number => (short ? 1.6 : 2.2);
const cardHeight = ({ e }: StatsInk, short: boolean, scale: boolean): number =>
  (1.1 + LINE * 0.78 + 0.2 + LINE * 1.08 + 0.2 + 1.1 * big(short) + (scale && !short ? 0.2 + SCALE_H : 0)) * e;
const SCALE_H = 0.7 + 0.45 + 0.15 * 0.78 + LINE * 0.78;

// --------------------------------------------------------------- the pictures

const sheet = (k: StatsInk, p: Corner, w: number, h: number, m = 0): Svg => new Svg({ x: -m, y: -m, w: Math.ceil(p.x + w) + 2 * m, h: Math.ceil(p.y + h) + 2 * m }, 1, k.dpr);
const say = (k: StatsInk, s: Svg, x: number, top: number, h: number, text: string, f: Font, style: TextStyle): number => line(s, x, top, h, text, f, style, k.dpr);
/** Five points round `x`, `y`: the panes' font has none. */
function star(s: Svg, x: number, y: number, r: number, color: string): void {
  const at = (i: number): string => {
    const [a, q] = [(Math.PI * i) / 5 - Math.PI / 2, i % 2 ? r * 0.4 : r];
    return `${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`;
  };
  s.raw(`<path d="M${Array.from({ length: 10 }, (_, i) => at(i)).join('L')}z" fill="${color}"/>`);
}

export interface Head {
  name: string;
  level: string;
  /** The run's clock, or that there is none. */
  clock: string;
  /** There is no run: the words are dim. */
  none: boolean;
  ended: boolean;
  stars: number;
  allies: string;
}
/** Where the clock stands in the header, and what comes after it: the clock's own sheet is all a second paints. */
export function headPlaces(k: StatsInk, h: Head): { clock: number; after: number } {
  const [f, g] = [hack(k.e), 0.55 * k.e];
  const clock = width(hack(k.e, true), h.name) + g + (h.level ? width(f, h.level) : 0) + g + width(f, '·') + g;
  return { clock, after: clock + (h.clock ? width(f, h.clock) : 0) + g };
}
/** The header but for its clock. */
export function head(k: StatsInk, p: Corner, h: Head, w: number): Svg {
  const [f, g, lh] = [hack(k.e), 0.55 * k.e, LINE * k.e];
  const s = sheet(k, p, w, lh, 4);
  const dim = { color: k.c.label, shadow: k.lift };
  s.clip({ x: p.x, y: -4, w, h: lh + 9 }, () => {
    let x = say(k, s, p.x, p.y, lh, h.name, hack(k.e, true), { color: k.hot, shadow: k.lift }) + g;
    if (h.level) x = say(k, s, x, p.y, lh, h.level, f, dim);
    say(k, s, x + g, p.y, lh, '·', f, dim);
    x = p.x + headPlaces(k, h).after;
    if (h.ended) x = say(k, s, x, p.y, lh, 'ended', f, dim) + g;
    for (let i = 0; i < h.stars; i++) star(s, x + (i + 0.5) * 0.9 * k.e, p.y + 0.52 * lh, 0.42 * k.e, k.star);
    if (h.stars) x += h.stars * 0.9 * k.e + g;
    const room = p.x + w - x - g;
    if (h.allies && room > 2 * k.e) say(k, s, p.x + w, p.y, lh, cut(f, h.allies, room), f, { color: k.teal, anchor: 'end', shadow: k.lift });
  });
  return s;
}
export function clock(k: StatsInk, p: Corner, h: Head): Svg {
  const f = hack(k.e);
  const s = sheet(k, p, width(f, h.clock), LINE * k.e, 4);
  say(k, s, p.x, p.y, LINE * k.e, h.clock, f, { color: h.none ? k.c.label : k.c.ink, shadow: k.lift });
  return s;
}

const key = (k: StatsInk): Font => ({ ...hack(0.78 * k.e), track: 0.08 });
export function tile(k: StatsInk, p: Corner, b: Rect, name: string, value: string): Svg {
  const { e } = k;
  const s = sheet(k, p, b.w, b.h, 4);
  s.box({ x: p.x, y: p.y, w: b.w, h: b.h }, { r: 4, fill: [k.card], shadow: k.edge });
  const [x, room, y] = [p.x + 0.5 * e, b.w - e, p.y + 0.3 * e];
  say(k, s, x, y, LINE * 0.78 * e, cut(key(k), name.toUpperCase(), room), key(k), { color: k.c.label });
  s.clip({ x, y, w: Math.max(1, room), h: b.h }, () => void say(k, s, x, y + LINE * 0.78 * e, LINE * 1.2 * e, value, hack(1.2 * e, true), { color: k.hot }));
  return s;
}

export function section(k: StatsInk, p: Corner, w: number, count: string): Svg {
  const [f, h] = [0.88 * k.e, LINE * 0.88 * k.e];
  const s = sheet(k, p, w, h, 4);
  let x = say(k, s, p.x, p.y, h, 'KILLS', { ...hack(f, true), track: 0.08 }, { color: k.head, shadow: k.lift }) + 0.6 * f;
  x = say(k, s, x, p.y, h, count, hack(f), { color: k.c.label, shadow: k.lift }) + 0.6 * f;
  const room = p.x + w - x;
  if (room > 0) s.box({ x, y: p.y + (h - 1) / 2, w: room, h: 1 }, { fill: [{ deg: 90, stops: [[0, k.rule], [0.85, 'rgba(0,0,0,0)']] }] });
  return s;
}

/** A row's columns, from its left edge: age, name, bar, XP. */
export function columns(k: StatsInk, w: number, narrow: boolean): { name: [number, number]; age: number; bar: [number, number]; xp: number } {
  const { e } = k;
  const [pad, gap, inner] = [0.3 * e, 0.55 * e, w - 0.6 * e];
  const [bar, xp, age] = narrow ? [Math.max(2.5 * e, 0.28 * inner), 3.6 * e, 0] : [Math.max(3 * e, 0.3 * inner), 3.8 * e, 3.4 * e];
  const x = pad + (age ? age + gap : 0);
  const at = w - pad - xp - gap - bar;
  return { age: pad + age, name: [x, Math.max(0, at - gap - x)], bar: [at, bar], xp: w - pad };
}
export interface Row {
  name: string;
  age: string;
  xp: string;
  /** The bar, 0 to 1. */
  fill: number;
  tone: Tone;
  alt: boolean;
  newest: boolean;
  marked: boolean;
}
export function row(k: StatsInk, r: Row, w: number, h: number, narrow: boolean): Svg {
  const { e, dpr } = k;
  const s = new Svg({ x: 0, y: 0, w, h }, 1, dpr);
  const [text, fill] = r.tone ? k.tones[r.tone] : [k.c.label, k.c.label];
  const ground = k.c.clear ? (r.newest ? mixSrgb(text, 0.12, k.back) : k.back) : r.newest ? mixSrgb(text, 0.09, r.alt ? k.alt : 'rgba(0,0,0,0)') : r.alt ? k.alt : null;
  const b = { x: 0, y: 0, w, h };
  if (ground) s.box(b, { r: 3, fill: [ground] });
  if (r.marked) s.box(b, { r: 3, fill: [thin(k.c.light ? k.c.lo : k.c.lamp, 0.24)] });
  const c = columns(k, w, narrow);
  const f = hack(e);
  if (!narrow) say(k, s, c.age, 0, h, r.age, hack(0.88 * e), { color: k.c.label, anchor: 'end' });
  say(k, s, c.name[0], 0, h, cut(f, r.name, c.name[1]), f, { color: r.tone === 'pk' ? text : k.c.ink });
  say(k, s, c.xp, 0, h, r.xp, f, { color: k.hot, anchor: 'end' });
  const bar = { x: c.bar[0], y: (h - 0.6 * e) / 2, w: c.bar[1], h: 0.6 * e };
  s.box(bar, { r: 3, fill: [k.track], shadow: k.trackEdge });
  const long = bar.w * r.fill;
  if (long > 0.5) {
    const y = Math.round(bar.y) + 1;
    s.box({ x: Math.round(bar.x), y, w: Math.max(1, long), h: Math.round(bar.y + bar.h) - 1 - y }, { r: Math.min(3, long / 2), fill: [k.gloss, fill] });
  }
  return s;
}
/** The median, across the bars. */
export function median(k: StatsInk, h: number): Svg {
  return new Svg({ x: 0, y: 0, w: 1, h }, 1, k.dpr).raw(`<path d="M.5 0V${h.toFixed(1)}" stroke="${k.tick}" stroke-dasharray="3 3"/>`);
}

export const moreSize = (k: StatsInk, text: string): { w: number; h: number } => ({ w: width(hack(0.9 * k.e), text) + 1.4 * 0.9 * k.e + 2, h: 1.5 * 0.9 * k.e + 2 });
export function more(k: StatsInk, text: string, over: boolean): Svg {
  const { w, h } = moreSize(k, text);
  const s = new Svg({ x: -16, y: -14, w: Math.ceil(w) + 32, h: Math.ceil(h) + 34 }, 1, k.dpr);
  s.box({ x: 0, y: 0, w, h }, { r: h / 2, fill: [k.pill], border: thin(k.c.lamp, over ? 0.8 : 0.45), shadow: [{ y: 2, blur: 8, color: 'rgba(0,0,0,0.5)' }] });
  say(k, s, w / 2, 0, h, text, hack(0.9 * k.e), { color: k.hot, anchor: 'middle' });
  return s;
}

/** The last kill; null: none yet. */
export interface Last {
  name: string;
  xp: string;
  pk: boolean;
  /** None while there are too few kills to judge by. */
  rated: { rating: KillRating; ratio: number } | null;
}
const PVP = 'M4 4l9.5 9.5 M11.5 15.5l4-4 M14 14l4.5 4.5 M20 4l-9.5 9.5 M8.5 11.5l4 4 M10 14l-4.5 4.5';
export function card(k: StatsInk, p: Corner, b: Rect, last: Last | null, short: boolean): Svg {
  const { e, c } = k;
  const s = sheet(k, p, b.w, b.h, 8);
  const tone = last?.pk ? 'pk' : last?.rated ? last.rated.rating : null;
  const [text] = tone ? k.tones[tone] : [c.lamp];
  s.box({ x: p.x, y: p.y, w: b.w, h: b.h }, { r: 4, fill: [k.card], shadow: [...k.edge, { x: 3, spread: -1, color: text, inset: true }] });
  const [x, room] = [p.x + 0.65 * e, b.w - 1.3 * e];
  let y = p.y + 0.5 * e;
  say(k, s, x, y, LINE * 0.78 * e, cut(key(k), 'LAST KILL', room), key(k), { color: c.label });
  if (!last) return s;
  y += (LINE * 0.78 + 0.2) * e;
  const mob = hack(1.08 * e, true);
  say(k, s, x, y, LINE * 1.08 * e, cut(mob, last.name, room), mob, { color: last.pk ? text : k.hot });
  y += (LINE * 1.08 + 0.2) * e;
  const [bf, bh] = [hack(big(short) * e, true), 1.1 * big(short) * e];
  const xp = `+${last.xp}`;
  const end = say(k, s, x, y, bh, xp, bf, { color: mixSrgb(text, 0.55, k.on) });
  const base = lineBase(bf, y, bh);
  const f = hack(e);
  const after = say(k, s, end + 0.6 * e, base - lineBase(f, 0, LINE * e), LINE * e, 'XP', f, { color: c.label });
  if (tone) {
    const [bold, lead] = [{ ...hack(e, true), track: 0.04 }, last.pk ? 0.95 * e : 21];
    const word = last.pk ? 'PvP' : RATING_LABEL[last.rated!.rating];
    const w = e + lead + 0.35 * e + width(bold, word);
    const at = { x: Math.round(Math.max(after + 0.6 * e, x + room - w)), y: Math.round(y + (bh - LINE * e) / 2), w, h: LINE * e };
    const ink = mixSrgb(text, 0.85, k.on);
    s.box(at, {
      r: 3, fill: [mixSrgb(text, 0.14, k.badge)],
      ...(tone === 'superb' ? { shadow: [{ spread: 1, color: thin(text, 0.6), inset: true }, ...(k.halo ? [{ blur: 6, spread: -1, color: thin(text, 0.55) }] : [])] } : {}),
    });
    const left = at.x + 0.5 * e;
    if (last.pk) s.drawing(left, at.y + 0.2 * e, 0.95 * e, 24, `<path d="${PVP}"/>`, ink, 2);
    else {
      const on = RATING_ORDER.indexOf(last.rated!.rating);
      RATING_ORDER.forEach((_, i) => s.raw(`<rect x="${left + i * 4.5}" y="${(at.y + (at.h - 0.65 * e) / 2).toFixed(2)}" width="3" height="${(0.65 * e).toFixed(2)}" rx="1" fill="${ink}" opacity="${i <= on ? 1 : 0.22}"/>`));
    }
    say(k, s, left + lead + 0.35 * e, at.y, at.h, word, bold, { color: ink });
  }
  if (!last.rated || last.pk || short) return s;
  y += bh + 0.2 * e;
  const { rating, ratio } = last.rated;
  const bands = scaleBands();
  const wide = room - 2 * (bands.length - 1);
  let at = x;
  const small = hack(0.78 * e);
  for (const q of bands) {
    const w = wide * q.frac;
    const here = q.rating === rating;
    const fill = k.tones[q.rating][1];
    s.box({ x: at, y: y + 0.7 * e, w, h: 0.45 * e }, { r: 2, fill: [here ? fill : mixSrgb(fill, 0.55, 'rgba(0,0,0,0.4)')], ...(here && k.halo ? { shadow: [{ blur: 6, spread: -1, color: fill }] } : {}) });
    const [word, top] = [RATING_LABEL[q.rating], y + (1.15 + 0.15 * 0.78) * e];
    const ww = width(small, word);
    // (Wider than its band it begins at the band's edge, and is cut there.)
    s.clip({ x: at, y: top, w, h: LINE * 0.78 * e + 1 }, () => void say(k, s, ww > w ? at : at + (w - ww) / 2, top, LINE * 0.78 * e, word, small, { color: here ? k.hot : c.label }));
    at += w + 2;
  }
  const mk = x + room * scalePos(ratio);
  s.raw(`<path d="M${(mk - 0.35 * e).toFixed(2)} ${y.toFixed(2)}h${(0.7 * e).toFixed(2)}l${(-0.35 * e).toFixed(2)} ${(0.5 * e).toFixed(2)}z" fill="${k.hot}"/>`);
  return s;
}
