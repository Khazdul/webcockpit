// The Character card's pictures (src/panes/character.css, character-dom.ts):
// the frame with the portrait, the ring, the icons, the folder, the status,
// the stones, the data and the bars, each a sheet of its own.

import type { ClickView, IconButtonView, LoreView, RingView, StatsView, StatusFieldView, VitalView } from '../../../src/panes/character-model';
import { CARD_TABS, type CardTab, SENSES, SHIELDS, type ShieldView, VITAL_LABEL } from '../../../src/panes/character-model';
import type { VitalKind } from '../../../src/gmcp/bands';
import { heatColor } from '../../../src/panes/character-heat';
import { type CardLayout, TAB_BACK, folioPaths } from '../../../src/panes/character-layout';
import type { Purse, StoneRows, StoneTone } from '../../../src/panes/character-stones';
import { lch, toLab } from './ink';
import { type PaneInk, cinzel, cormorant, dropped, hack, line, mixSrgb, sign, thin } from './pane';
import { type Font, type Layer, type Rect, type Shadow, Svg, fit, width } from './svg';

/** What every part needs. */
export interface Card {
  l: CardLayout;
  c: PaneInk;
  dpr: number;
  /** The terminal font's size, px. */
  px: number;
  /** The pane's own fill, as the glass has it. */
  base: string;
}
const DANGER = '#ff5a50';
const off = ({ c }: Card): string => (c.light ? thin(c.label, 0.45) : thin(c.label, 0.52));
const dim = ({ c }: Card): string => (c.light ? mixSrgb(c.label, 0.7, c.ink) : c.label);
/** An area on whole px that holds `r` and `m` round it. */
const round = (r: Rect, m = 0): Rect => {
  const [x, y] = [Math.floor(r.x - m), Math.floor(r.y - m)];
  return { x, y, w: Math.ceil(r.x + r.w + m) - x, h: Math.ceil(r.y + r.h + m) - y };
};

// -------------------------------------------------------------- the portrait

/** The iron frame, the picture in it and the name's band. `art` is SVG that fills 200 × 200, or a picture's place. */
export function frame(k: Card, name: string, art: { svg: string } | { image: string } | null): Svg {
  const { c, l, dpr } = k;
  const { left: f } = l;
  const b = { x: f.x + f.discX, y: f.y, w: f.disc, h: f.disc };
  const s = new Svg(round(b, 9), 1, dpr);
  s.box(b, {
    r: f.radius,
    fill: [c.light ? { deg: 160, stops: [[0, c.hi], [0.42, c.iron], [1, c.lo]] } : { deg: 160, stops: [[0, '#62666e'], [0.42, '#2c2f35'], [1, '#17191c']] }],
    shadow: c.light
      ? [{ spread: 1, color: thin(c.lo, 0.8) }, { y: 1, color: 'rgba(255,255,255,0.6)', inset: true }, { y: 1, blur: 4, color: 'rgba(50,35,10,0.25)' }]
      : [{ spread: 1, color: '#000000' }, { y: 1, color: 'rgba(255,255,255,0.2)', inset: true }, { y: 2, blur: 6, color: 'rgba(0,0,0,0.6)' }],
  });
  const d = { x: b.x + f.frame, y: b.y + f.frame, w: f.disc - 2 * f.frame, h: f.disc - 2 * f.frame };
  const r = Math.max(1, f.radius - f.frame + 1);
  // (`circle at 50% 40%` reaches the farthest corner.)
  const far = Math.hypot(d.w / 2, d.h * 0.6);
  const at = { rx: far, ry: far, cx: d.w / 2, cy: d.h * 0.4 };
  const ground: Layer = c.light
    ? { ...at, stops: [[0, '#f4e9d2'], [0.78, mixSrgb(c.iron, 0.75, '#ffffff')]] }
    : art && 'image' in art
      ? { ...at, cy: d.h * 0.38, rx: Math.hypot(d.w / 2, d.h * 0.62), ry: Math.hypot(d.w / 2, d.h * 0.62), stops: [[0, '#6f685b'], [0.78, '#2a2620']] }
      : { ...at, stops: [[0, mixSrgb(c.lamp, 0.24, '#14110c')], [0.72, '#14110c']] };
  s.box(d, { r, fill: [ground], shadow: [{ spread: 1, color: c.light ? thin(c.lo, 0.8) : '#000000' }] });
  s.clip(d, () => {
    if (art && 'svg' in art) s.raw(`<g transform="translate(${d.x} ${d.y}) scale(${d.w / 200})">${art.svg}</g>`);
    else if (art) s.raw(`<image x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" preserveAspectRatio="xMidYMid slice" href="${art.image}"/>`);
  }, r);
  s.box(d, { r, shadow: [{ blur: c.light ? 10 : 14, color: c.light ? 'rgba(60,40,10,0.35)' : 'rgba(0,0,0,0.85)', inset: true }] });
  const band = { x: d.x, y: d.y, w: f.nameW, h: f.nameH };
  const br = Math.max(0, f.radius - f.frame);
  s.box(band, { r: [br, br, 0, 0], fill: [c.light ? 'rgba(255,253,248,0.72)' : 'rgba(10,12,16,0.58)'], shadow: [{ y: -1, color: c.light ? thin(c.lo, 0.45) : thin(c.lamp, 0.35), inset: true }] });
  const font = cinzel(f.namePx, 0.14);
  const shadow: Shadow[] = c.light ? [] : [{ blur: 5, color: thin(c.lamp, 0.8) }, { y: 1, blur: 1, color: '#000000' }];
  s.clip(band, () => line(s, band.x + band.w / 2, band.y, band.h, fit(font, name, band.w - 0.6 * f.namePx), font, { color: c.hot, anchor: 'middle', shadow }, dpr));
  return s;
}

const R_XP = 14.2;
const R_TP = 11;
export function ringBox(l: CardLayout): Rect {
  const f = l.left;
  return { x: f.x + f.ringX, y: f.y + f.ringY, w: f.ring, h: f.ring };
}
export function ring(k: Card, v: RingView): Svg {
  const { c, l, dpr } = k;
  const b = ringBox(l);
  const s = new Svg(round(b), 1, dpr);
  const q = b.w / 32;
  const ground = c.light ? '#f7efdf' : '#15130f';
  s.box(b, { r: b.w / 2, fill: [{ rx: b.w / 2, ry: b.w / 2, cx: b.w / 2, cy: b.w / 2, stops: [[0, ground], [0.94, ground], [1, 'transparent']] }] });
  s.group(`transform="translate(${b.x} ${b.y}) scale(${q}) rotate(-90 16 16)" fill="none" stroke-linecap="round"`, () => {
    const arc = (r: number, w: number, color: string, from: number, part: number, more = ''): void => {
      if (part < 0.002) return;
      const all = 2 * Math.PI * r;
      s.raw(`<circle cx="16" cy="16" r="${r}" stroke="${color}" stroke-width="${w}" stroke-dasharray="${(part * all).toFixed(2)} ${(all + 4).toFixed(2)}"${from ? ` stroke-dashoffset="${(-from * all).toFixed(2)}"` : ''}${more}/>`);
    };
    s.raw(`<circle cx="16" cy="16" r="${R_XP}" stroke="${c.light ? mixSrgb(c.lo, 0.35, '#f7efdf') : 'rgba(0,0,0,0.7)'}" stroke-width="2.6"/>`);
    arc(R_XP, 2.6, c.light ? '#6e5220' : '#6e5832', 0, v.base);
    arc(R_XP, 2.6, c.light ? '#d09a1c' : '#efc96e', v.base, v.gain);
    arc(R_TP, 1.4, c.light ? '#00737e' : '#62c3b2', 0, v.tp, ' opacity="0.85"');
  });
  const size = b.w * (v.level.length > 2 ? 0.29 : 0.38);
  line(s, b.x + b.w / 2, b.y + (b.h - size) / 2, size, v.level, cinzel(size, 0), { color: c.hot, anchor: 'middle' }, dpr);
  return s;
}

/** The five icons' boxes, and the line before the last. */
export function iconBoxes(l: CardLayout): { boxes: Rect[]; sep: Rect } {
  const f = l.left;
  const [x0, y0] = l.compact ? [l.main.x, stonesTop(l)] : [f.x + f.iconsX, f.y + f.iconsY];
  const step = f.icon + 2 + f.iconGap;
  const h = f.icon + 4;
  const boxes = [0, 1, 2, 3].map((i) => ({ x: x0 + i * step, y: y0, w: f.icon + 2, h }));
  boxes.push({ x: x0 + 4 * step + 1 + f.iconGap, y: y0, w: f.icon + 2, h });
  return { boxes, sep: { x: x0 + 4 * step, y: y0 + h * 0.1, w: 1, h: h * 0.8 } };
}
const live = (v: ClickView): boolean => v.command !== null && !v.pending;
export function icons(k: Card, views: readonly IconButtonView[], fighting: boolean, over: string | null): Svg {
  const { c, l, dpr } = k;
  const { boxes, sep } = iconBoxes(l);
  const all = { x: boxes[0]!.x, y: boxes[0]!.y, w: boxes[4]!.x + boxes[4]!.w - boxes[0]!.x, h: boxes[0]!.h };
  const s = new Svg(round(all, 6), 1, dpr);
  const size = l.left.icon;
  views.forEach((v, i) => {
    const b = boxes[i]!;
    const place = v.id === 'position';
    if (over === v.id && live(v)) s.box(b, { r: 3, fill: [thin(c.lamp, 0.12)] });
    const color = place && fighting ? DANGER : v.on ? (place ? c.text : c.hot) : off(k);
    const [x, y] = [b.x + 1, b.y + 2];
    const draw = (): void => sign(s, x, y, size, v.icon, color, 1.9, v.pending ? 0.4 : 1);
    if (v.on && !place && !c.light) dropped(s, { x, y, w: size, h: size }, { blur: 3, color: thin(c.lamp, 0.7) }, draw);
    else draw();
    if (v.pending) line(s, b.x + b.w / 2, b.y + (b.h - size * 0.95) / 2, size * 0.95, '⋯', hack(size * 0.95, true), { color: c.light ? c.ink : c.lamp, anchor: 'middle' }, dpr);
  });
  s.box(sep, { fill: [thin(c.lamp, 0.22)] });
  return s;
}

// ---------------------------------------------------------------- the folder

const NOISE = '<filter id="noise" filterUnits="userSpaceOnUse" x="0" y="0" width="80" height="80"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .3 0"/></filter>';

/** The sheet of the chosen tab, those behind, and their words. */
export function folder(k: Card, tab: CardTab, stones: boolean, over: string | null): Svg {
  const { c, l, base, dpr } = k;
  const { sheet, tabs } = l;
  const o = sheet.box;
  const s = new Svg(round(o, 7), 1, dpr);
  const chosen = Math.max(0, CARD_TABS.findIndex((t) => t.id === tab));
  const p = folioPaths(l, chosen, stones);
  const steel = '#a0b2cd';
  // `oklch(from color-mix(in srgb, base p, other) max(l, least) c h)`.
  const tone = (share: number, other: string, least: number): string => {
    const m = mixSrgb(base, share, other);
    const [L, , , a] = toLab(m);
    return lch(m, Math.max(L, least), (v) => v, a);
  };
  const back: Layer = c.light ? { deg: 180, stops: [[0, mixSrgb(base, 0.88, '#6b5530')], [1, mixSrgb(base, 0.8, '#6b5530')]] } : { deg: 180, stops: [[0, tone(0.97, '#000000', 0.2)], [1, tone(0.8, '#000000', 0.17)]] };
  const front: Layer = c.light
    ? { deg: 180, stops: [[0, mixSrgb(base, 0.4, '#ffffff')], [0.55, mixSrgb(base, 0.55, '#ffffff')], [1, mixSrgb(base, 0.7, '#ffffff')]] }
    : { deg: 180, stops: [[0, tone(0.93, steel, 0.245)], [0.55, tone(0.955, steel, 0.225)], [1, tone(0.97, steel, 0.205)]] };
  const [outer, inner, behind] = c.light
    ? [mixSrgb(base, 0.48, '#1c1000'), 'rgba(255,255,255,0.8)', mixSrgb(base, 0.62, '#1c1000')]
    : ['rgba(10,12,15,0.95)', 'rgba(205,215,228,0.16)', 'rgba(205,215,228,0.1)'];
  const local = { x: 0, y: 0, w: o.w, h: o.h };
  const cut = (d: string): string => `clip-path="${s.def((id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`)}"`;
  const stroke = (d: string, color: string): void => void s.raw(`<path d="${d}" fill="none" stroke="${color}"/>`);
  s.group(`transform="translate(${o.x} ${o.y})"`, () => {
    for (const d of p.back) if (d) s.group(cut(d), () => s.box(local, { fill: [back] }));
    for (const d of p.back) if (d) stroke(d, behind);
    if (!p.ground) return;
    const shadow: Shadow = c.light ? { y: 1, blur: 1.5, color: 'rgba(60,40,10,0.3)' } : { y: 1, blur: 2, color: 'rgba(0,0,0,0.85)' };
    // The sheet lets the lamp through, and its own shadow with it.
    dropped(s, local, shadow, () =>
      s.group(cut(p.ground), () => {
        s.box(local, { fill: [front] });
        if (!c.light) {
          const grain = s.def((id) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="80" height="80"><rect width="80" height="80" filter="url(#noise)"/></pattern>${NOISE}`);
          s.raw(`<rect width="${o.w}" height="${o.h}" fill="${grain}"/>`);
        }
      }),
    );
    stroke(p.ground, outer);
    stroke(p.edge, inner);
  });
  // The words.
  const plain = c.light ? mixSrgb(dim(k), 0.6, '#85775a') : mixSrgb(c.label, 0.8, '#8a92a3');
  const lit = c.light ? '#3b2b10' : mixSrgb(c.text, 0.85, '#dfe3ea');
  const deep = Math.round(tabs.depth * (1 - TAB_BACK) * 10) / 10;
  CARD_TABS.forEach((t, i) => {
    const r = tabs.items[i]!;
    const b = { x: tabs.x + r.x, y: tabs.y + r.y, w: r.w, h: r.h };
    const on = i === chosen;
    const color = on ? (c.light ? lit : c.hot) : over === t.id ? lit : plain;
    const shadow: Shadow[] = c.light ? [] : on ? [{ blur: 4, color: thin(c.lamp, 0.6) }] : [{ y: -1, color: 'rgba(0,0,0,0.7)' }];
    const top = tabs.side === 'top';
    const size = tabs.words ? tabs.px : on ? tabs.num : tabs.numBack;
    const word = tabs.words ? t.label : t.numeral;
    const f = cinzel(size, tabs.words ? (top ? 0.14 : 0.12) : 0.04);
    // (The space after the last letter is taken back under the hood.)
    const w = width(f, word) - (top && tabs.words ? 0.14 * size : 0);
    if (top || !tabs.words) {
      const inset = on || !top ? 0 : deep;
      const x = b.x + (b.w - (on || top ? 0 : deep) - w) / 2;
      line(s, x, b.y + inset + (b.h - inset - size) / 2, size, word, f, { color, shadow }, dpr);
    } else {
      // Upright letters would be `vertical-rl`: Latin lies on its side.
      const x = b.x + (b.w - (on ? 0 : deep)) / 2;
      s.group(`transform="translate(${x} ${b.y + (b.h - w) / 2}) rotate(90)"`, () => line(s, 0, -size / 2, size, word, f, { color, shadow }, dpr));
    }
  });
  return s;
}
export const tabBoxes = (l: CardLayout): Rect[] => l.tabs.items.map((r) => ({ x: l.tabs.x + r.x, y: l.tabs.y + r.y, w: r.w, h: r.h }));

// ---------------------------------------------------------------- the status

const NAMES = { mood: ['Mood', 'Mood', 'M'], casts: ['Casts', 'Casts', 'C'], alertness: ['Alertness', 'Alert.', 'A'], weight: ['Weight', 'Weight', 'W'] } as const;

/** Where the status' parts stand: they share what is left over (`space-evenly`) in the low forms. */
export interface StatusPlan {
  cells: Rect[];
  /** The shields' or chips' boxes. */
  shields: Rect[];
  /** The stones' box, its top and height. */
  stones: Rect;
}
/** The stones' row stands at the area's foot; its margin is over it. */
export function stonesTop(l: CardLayout): number {
  const { main, area, sheet } = l;
  if (l.compact) {
    const all = l.status.h + (area.line2 ? area.gapBottom + area.stones.height : 0);
    return main.y + (main.h - all) / 2 + l.status.h + area.gapBottom;
  }
  if (area.even && !sheet.on) return even(l, true).stones;
  return main.y + main.h - area.stones.height;
}
function even(l: CardLayout, stones: boolean): { cells: number; shields: number; stones: number } {
  const { main, area, status, sheet } = l;
  const pad = sheet.on ? sheet.pad : 0;
  const chips = area.chips?.h ?? 0;
  const row = stones && area.stones.rows > 0 ? area.gapBottom + (sheet.on ? pad : 0) + area.stones.height - pad : 0;
  const used = status.h + (chips ? area.gapTop + chips : 0) + row;
  const n = 1 + (chips ? 1 : 0) + (row ? 1 : 0);
  const gap = Math.max(0, main.h - 2 * pad - used) / (n + 1);
  const cells = main.y + pad + gap;
  const shields = cells + status.h + gap + area.gapTop;
  return { cells, shields, stones: shields + (chips ? chips + gap : -area.gapTop) + area.gapBottom + (sheet.on ? pad : 0) };
}

export function statusPlan(l: CardLayout, n: number, stones: boolean): StatusPlan {
  const { main, area, status, sheet, compact } = l;
  const pad = sheet.on ? sheet.pad : 0;
  const inner = { x: main.x + pad, w: main.w - 2 * pad };
  const top = compact ? stonesTop(l) - area.gapBottom - status.h : area.even ? even(l, stones).cells : main.y + pad;
  const wide = compact ? compact.cellsW : inner.w;
  const rows = Math.ceil(n / status.cols);
  const cw = (wide - (status.cols - 1) * status.gap) / status.cols;
  const ch = (status.h - (rows - 1) * status.gap) / rows;
  const cells = Array.from({ length: n }, (_, i) => ({ x: inner.x + (i % status.cols) * (cw + status.gap), y: top + Math.floor(i / status.cols) * (ch + status.gap), w: cw, h: ch }));
  const box: Rect = { x: main.x, y: stonesTop(l), w: main.w, h: area.stones.height };
  const shields: Rect[] = [];
  const { chips } = area;
  if (chips) {
    const x0 = compact ? inner.x + wide + compact.mid : inner.x;
    const w = ((compact ? inner.x + inner.w - x0 : inner.w) - 3 * chips.gap) / 4;
    const y = compact ? top : area.even ? even(l, stones).shields : top + status.h + area.gapTop;
    for (let i = 0; i < 4; i++) shields.push({ x: x0 + i * (w + chips.gap), y, w, h: compact ? status.h : chips.h });
  } else if (area.shield > 0) {
    const gap = 3 * l.scale;
    const cols = area.shieldCols;
    const w = (inner.w - (cols - 1) * gap) / cols;
    const h = area.shield + 1 + area.shieldLabelPx;
    const lines = 4 / cols;
    const from = top + status.h + area.gapTop;
    const to = main.y + main.h - pad - (stones && (area.stones.rows > 0 || area.line2) ? area.stones.height + area.gapBottom : 0);
    const y0 = from + (to - from - lines * h - (lines - 1) * gap) / 2;
    for (let i = 0; i < 4; i++) shields.push({ x: inner.x + (i % cols) * (w + gap), y: y0 + Math.floor(i / cols) * (h + gap), w, h });
  }
  return { cells, shields, stones: box };
}

const glass = 'rgba(0,0,0,0.2)';
export function cell(k: Card, b: Rect, v: StatusFieldView, first: boolean, over: boolean): Svg {
  const { c, l, dpr } = k;
  const st = l.status;
  const q = l.scale;
  const s = new Svg(round(b, 1), 1, dpr);
  const heat = heatColor(v.key, v.step, c.light);
  const flat = !!l.compact?.flat;
  const boxed = st.form !== 'plain' && !(st.form === 'compact' && flat);
  const lit = over && !!v.click && live(v.click);
  if (boxed) {
    const [ground, edge] = c.light ? ['#fffdf8', 'rgba(60,40,10,0.2)'] : [glass, thin(c.lamp, 0.17)];
    s.box(b, {
      r: 3,
      fill: [heat ? { deg: 180, stops: [[0, ground], [1, mixSrgb(heat, c.light ? 0.09 : 0.13, ground)]] } : ground],
      shadow: [{ spread: 1, color: heat && lit ? thin(heat, 0.6) : heat && c.light ? mixSrgb(heat, 0.35, 'rgba(60,40,10,0.15)') : edge, inset: true }],
    });
  } else if (!first) s.box({ x: b.x, y: b.y + 3, w: 1, h: b.h - 6 }, { fill: [thin(c.lamp, 0.16)] });
  // The label over the value, or beside it.
  const [long, short, letter] = NAMES[v.key];
  const label = (st.short ? short : long).toUpperCase();
  const lf = cinzel(st.labelPx, 0.12);
  const vf = hack(st.valuePx, true);
  const value = v.value;
  const color = heat ?? (lit ? c.hot : c.text);
  const shadow: Shadow[] = heat && !c.light && (st.form === 'cells' || st.form === 'line') ? [{ blur: 6, color: thin(heat, 0.35) }] : [];
  const pale = v.click?.pending ? 0.4 : 1;
  const wait = c.light ? c.ink : c.lamp;
  const labelled = st.form === 'cells' || st.label;
  if (st.form === 'cells' || st.form === 'plain') {
    const vh = st.form === 'cells' ? st.valuePx : st.valuePx * 1.2;
    const gap = 3 * q;
    const h = (labelled ? st.labelPx + gap : 0) + vh;
    let y = b.y + (b.h - h) / 2;
    if (labelled) {
      const end = line(s, b.x + b.w / 2, y, st.labelPx, label, lf, { color: dim(k), anchor: 'middle' }, dpr);
      if (v.click?.pending) line(s, end + 2, y, st.labelPx, '⋯', hack(Math.max(11, st.labelPx * 1.35), true), { color: wait }, dpr);
      y += st.labelPx + gap;
    }
    // (The word's box cuts its light off.)
    const w = width(vf, value);
    const word = { x: b.x + (b.w - w) / 2, y, w, h: vh };
    s.clip({ ...word, y: Math.round(y), h: Math.round(y + vh) - Math.round(y) }, () => line(s, word.x, y, vh, value, vf, { color, shadow, opacity: pale }, dpr));
  } else {
    const gap = (st.form === 'line' ? 4 : 3) * q;
    const right = st.form === 'line' ? 3 * q : 2;
    const head = st.form === 'compact' ? width(vf, letter) + (l.compact?.letterGap ?? 0) : labelled ? width(lf, label) + gap : 0;
    let x = b.x + 2 + (b.w - 2 - right - head - width(vf, value)) / 2;
    const vh = st.valuePx * 1.2;
    const y = b.y + (b.h - vh) / 2;
    if (st.form === 'compact') line(s, x, y, vh, letter, vf, { color: c.lamp }, dpr);
    else if (labelled) line(s, x, b.y + (b.h - st.labelPx) / 2, st.labelPx, label, lf, { color: dim(k) }, dpr);
    x += head;
    line(s, x, y, vh, value, vf, { color, shadow, opacity: pale }, dpr);
    if (v.click?.pending) line(s, x + width(vf, value) / 2, y, vh, '⋯', hack(Math.max(11, st.valuePx * 1.2), true), { color: wait, anchor: 'middle' }, dpr);
  }
  // The heat track at the foot.
  if (st.form !== 'compact' || !flat) {
    const low = st.form === 'plain' || st.form === 'compact';
    const [side, foot, h] = low ? [3 * q, 0.5, Math.max(1, 1.2 * q)] : [4 * q, Math.max(1, q), Math.max(1.5, 2 * q)];
    const w = (b.w - 2 * side - (v.steps - 1)) / v.steps;
    s.clip(b, () => {
      for (let i = 0; i < v.steps; i++) {
        const own = heatColor(v.key, i, c.light) ?? c.lamp;
        const [on, past] = [i === v.step, v.step !== null && i < v.step];
        s.box({ x: b.x + side + i * (w + 1), y: b.y + b.h - foot - h, w, h }, { fill: [on ? own : past ? thin(own, 0.55) : c.light ? thin(c.lo, 0.25) : thin(c.lamp, 0.12)], ...(on && !c.light ? { shadow: [{ blur: 4, color: own }] } : {}) });
      }
    }, boxed ? 3 : 0);
  }
  if (boxed && v.click) {
    const m = Math.floor((st.form === 'compact' ? 4 : 6) * q);
    s.clip(b, () => s.raw(`<path d="M${Math.round(b.x + b.w) - m} ${Math.round(b.y)}h${m}v${m}z" fill="${lit ? c.hot : c.light ? thin(c.lo, 0.6) : thin(c.lamp, 0.55)}"/>`), 3);
  }
  return s;
}

const SHIELD_OUTER = 'M20 2L36 7V22C36 33 29 40 20 46C11 40 4 33 4 22V7Z';
const SHIELD_INNER = 'M20 5.2L33 9.3V22C33 31.4 27.2 37.2 20 42.4C12.8 37.2 7 31.4 7 22V9.3Z';
const SHIELD_GEM = 'M20 .8l1.8 1.8-1.8 1.8-1.8-1.8z';
export function shields(k: Card, boxes: readonly Rect[], views: readonly ShieldView[]): Svg {
  const { c, l, px, dpr } = k;
  const { area, scale: q } = l;
  const [a, z] = [boxes[0]!, boxes[3]!];
  const s = new Svg(round({ x: a.x, y: a.y, w: z.x + z.w - a.x, h: z.y + z.h - a.y }, 1), 1, dpr);
  const adv = l.area.purse.charW / l.area.purse.font;
  const plate = (x: number, y: number, h: number): void =>
    void s.raw(
      `<g transform="translate(${x} ${y}) scale(${h / 48})"><path d="${SHIELD_OUTER}" fill="${c.light ? '#fffdf8' : 'rgba(0,0,0,0.32)'}" stroke="${c.light ? thin(c.lo, 0.8) : thin(c.lamp, 0.7)}" stroke-width="1.4"/><path d="${SHIELD_INNER}" fill="none" stroke="${c.light ? thin(c.lo, 0.3) : thin(c.lamp, 0.22)}" stroke-width="0.8"/><path d="${SHIELD_GEM}" fill="${c.light ? c.lo : c.hot}"/></g>`,
    );
  views.forEach((v, i) => {
    const b = boxes[i]!;
    const { icon, label } = SHIELDS[i]!;
    const n = Math.max(3, v.value.length);
    const chips = area.chips;
    if (chips) {
      if (!l.compact?.flat) s.box(b, { r: 3, fill: [c.light ? '#fffdf8' : glass], shadow: [{ spread: 1, color: c.light ? 'rgba(60,40,10,0.2)' : thin(c.lamp, 0.13), inset: true }] });
      const vf = hack(Math.min(chips.px, chips.room / (n * adv)), true);
      const lf = cinzel(chips.labelPx, 0.08);
      const sized = chips.form === 'shape' || chips.form === 'label';
      const gap = 3 * q;
      const parts = [chips.form === 'shape' ? 10 * q : 0, chips.form === 'icon' ? chips.icon : 0, sized ? width(lf, label) : 0, width(vf, v.value)];
      const all = parts.reduce((x, w) => x + (w ? w + gap : 0), -gap);
      let x = b.x + (b.w - all) / 2;
      s.clip(b, () => {
        if (parts[0]) (plate(Math.round(x), Math.round(b.y + (b.h - 12 * q) / 2), 12 * q), (x += parts[0] + gap));
        if (parts[1]) (sign(s, Math.round(x), Math.round(b.y + (b.h - chips.icon) / 2), chips.icon, icon, c.lamp), (x += parts[1] + gap));
        if (parts[2]) (line(s, x, b.y + (b.h - chips.labelPx) / 2, chips.labelPx, label, lf, { color: dim(k) }, dpr), (x += parts[2] + gap));
        line(s, x, b.y + (b.h - vf.size) / 2, vf.size, v.value, vf, { color: c.text }, dpr);
      });
      return;
    }
    const h = area.shield;
    const w = (h * 40) / 48;
    const x = b.x + (b.w - w) / 2;
    // (Drawings stand on whole px.)
    plate(Math.round(x), Math.round(b.y), h);
    const pictured = h >= 30;
    if (pictured) sign(s, Math.round(x + w / 2) - h * 0.135, Math.round(b.y + h * 0.19), h * 0.27, icon, c.light ? c.ink : c.lamp);
    const most = Math.max(8, Math.min(h * 0.25, 16 * Math.max(1, Math.round(q * 1000) / 1000)));
    const vf = hack(Math.min(most, (h * 0.55) / (n * adv)), true);
    line(s, x + w / 2, b.y + h * (pictured ? 0.51 : 0.37), vf.size, v.value, vf, { color: c.hot, anchor: 'middle' }, dpr);
    line(s, b.x + b.w / 2, b.y + h + 1, area.shieldLabelPx, label, cinzel(area.shieldLabelPx, 0.12), { color: dim(k), anchor: 'middle' }, dpr);
  });
  void px;
  return s;
}

// ---------------------------------------------------------------- the stones

export function stoneBoxes(l: CardLayout, box: Rect, rows: StoneRows): Rect[] {
  const st = l.area.stones;
  return rows.entries.map((_, i) => ({ x: box.x + st.x + (i % rows.per) * (st.size + st.gap), y: box.y + Math.floor(i / rows.per) * (st.size + st.bar + st.gap), w: st.size, h: st.size + st.bar }));
}
/** The stones; `fills`: how full their bars are; `add`: the herblore `+` shows (the pointer is on the row). */
export function stones(k: Card, box: Rect, rows: StoneRows, colors: Readonly<Record<StoneTone, string>>, fills: readonly (number | null)[], ending: readonly boolean[], add: boolean, over: string | null): Svg {
  const { c, l, dpr } = k;
  const boxes = stoneBoxes(l, box, rows);
  const size = l.area.stones.size;
  const s = new Svg(round(box, 5), 1, dpr);
  rows.entries.forEach((e, i) => {
    const b = { ...boxes[i]!, h: size };
    if (e.k === 'stone') {
      const { stone: st } = e;
      const color = colors[st.tone];
      const lost = st.expiresAt === null && !st.tracked;
      const face = (): void => {
        const shadow: Shadow[] = ending[i]
          ? [{ spread: 1, color: DANGER }, ...(c.light ? [] : [{ blur: 5, color: thin(DANGER, 0.7) }])]
          : lost
            ? []
            : c.light
              ? [{ spread: 1, color: thin(color, 0.55), inset: true }]
              : [{ y: 1, color: thin(color, 0.6), inset: true }, { spread: 1, color: 'rgba(0,0,0,0.6)' }];
        s.box(b, { r: 3, fill: [c.light ? mixSrgb(color, 0.16, '#fffdf8') : mixSrgb(color, 0.22, 'rgba(0,0,0,0.5)')], shadow });
        if (lost) {
          const [d, r] = [size - 1, 2];
          const all = 4 * (d - 2 * r) + 2 * Math.PI * r;
          const each = all / Math.max(1, Math.round(all / 5));
          const arc = (x: number, y: number): string => `a${r} ${r} 0 0 1 ${x} ${y}`;
          s.raw(`<path d="M${b.x + 0.5 + r} ${b.y + 0.5}h${d - 2 * r}${arc(r, r)}v${d - 2 * r}${arc(-r, r)}h${2 * r - d}${arc(-r, -r)}v${2 * r - d}${arc(r, -r)}z" fill="none" stroke="${thin(color, 0.7)}" stroke-dasharray="3 ${(each - 3).toFixed(3)}"/>`);
        }
        // (The empty text's row under it takes a little of the grid's height.)
        sign(s, Math.round(b.x + size * 0.13) + size * 0.0486, Math.round(b.y + size * 0.113), size * 0.643, st.icon, color, 2.3);
      };
      const f = fills[i];
      if (f != null) {
        const all = boxes[i]!;
        const bar = { x: b.x, y: all.y + all.h - (l.area.stones.bar - 1), w: b.w, h: l.area.stones.bar - 1 };
        s.box(bar, { r: 1, fill: [c.light ? 'rgba(60,40,10,0.18)' : 'rgba(0,0,0,0.6)'] });
        s.clip(bar, () => s.raw(`<rect x="${bar.x}" y="${bar.y}" width="${bar.w * f}" height="${bar.h}" fill="${color}"/>`), 1);
      }
      if (st.dim) s.group('opacity="0.5"', face);
      else face();
    } else if (e.k === 'add') {
      if (!add) return;
      const [up, down] = over === 'add' ? [0.7, 0.9] : c.light ? [0.8, 0.92] : [0.85, 0.8];
      s.box(b, {
        r: size / 2,
        fill: [{ deg: 180, stops: [[0, mixSrgb(colors.herb, up, '#ffffff')], [1, mixSrgb(colors.herb, down, '#000000')]] }],
        shadow: c.light
          ? [{ y: 1, color: 'rgba(255,255,255,0.4)', inset: true }, { spread: 1, color: 'rgba(60,40,10,0.35)' }, { y: 1, blur: 2, color: 'rgba(60,40,10,0.3)' }]
          : [{ y: 1, color: 'rgba(255,255,255,0.35)', inset: true }, { spread: 1, color: 'rgba(0,0,0,0.55)' }, { y: 1, blur: 2, color: 'rgba(0,0,0,0.4)' }],
      });
      const f: Font = { ...hack(size * 0.8, true), track: -0.04 };
      line(s, b.x + size / 2, b.y + (size - f.size) / 2, f.size, '+', f, { color: c.light ? '#fbfff4' : '#f4fbe8', anchor: 'middle', shadow: [{ y: 1, blur: 1, color: 'rgba(0,0,0,0.45)' }] }, dpr);
    } else {
      s.box(b, { r: 3, fill: [c.light ? '#fffdf8' : 'rgba(0,0,0,0.45)'], shadow: [{ spread: 1, color: c.light ? 'rgba(60,40,10,0.3)' : thin(c.lamp, 0.25), inset: true }] });
      const f: Font = { ...hack(size * 0.55, true), track: -0.04 };
      line(s, b.x + size / 2, b.y + (size - f.size) / 2, f.size, `+${e.rest.length}`, f, { color: c.text, anchor: 'middle' }, dpr);
    }
  });
  return s;
}

const METALS = {
  gold: ['#fff3b8', '#e3b84a', '#8a5f12', '#6a4c0e'],
  silver: ['#ffffff', '#c3c7cf', '#6a6e76', '#4a4d54'],
  copper: ['#ffd2a8', '#c27a45', '#6e3414', '#5a2c12'],
} as const;
function coin(s: Svg, x: number, y: number, d: number, metal: keyof typeof METALS): void {
  const [a, b, c, edge] = METALS[metal];
  const line = Math.max(1, Math.floor(d * 0.06));
  const disc = { x, y, w: d, h: d };
  const inside = d - 2 * line;
  const far = Math.hypot(inside * 0.65, inside * 0.7);
  const rim = Math.hypot(inside / 2, inside / 2);
  dropped(s, disc, { y: 1, blur: 1, color: 'rgba(0,0,0,0.6)' }, () => {
    s.box(disc, { r: d / 2, fill: [edge] });
    s.box({ x: x + line, y: y + line, w: inside, h: inside }, {
      r: inside / 2,
      fill: [
        { rx: rim, ry: rim, cx: inside / 2, cy: inside / 2, stops: [[0, 'rgba(255,255,255,0)'], [0.58, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0.38)'], [0.66, 'rgba(255,255,255,0.38)'], [0.68, 'rgba(255,255,255,0)']] },
        { rx: far, ry: far, cx: inside * 0.35, cy: inside * 0.3, stops: [[0, a], [0.45, b], [1, c]] },
      ],
    });
  });
}
/** The first `n` coins, their right end at the box's; `at` gets their left end. */
export function purse(k: Card, box: Rect, top: number, p: Purse, n: number): Svg {
  const { l, c, dpr } = k;
  const { coin: d, font, gap } = l.area.purse;
  const f = hack(font, true);
  const all = (['gold', 'silver', 'copper'] as const).slice(0, n);
  const w = all.reduce((x, m) => x + width(f, String(p[m])) + 2 + d + gap, -gap);
  let x = box.x + box.w - w;
  const y = box.y + top + 1;
  const s = new Svg(round({ x, y, w, h: d }, 4), 1, dpr);
  for (const m of all) {
    x = line(s, x, y + (d - font) / 2, font, String(p[m]), f, { color: c.text }, dpr) + 2;
    coin(s, Math.round(x * dpr) / dpr, y, d, m);
    x += d + gap;
  }
  return s;
}

// ------------------------------------------------------------ Stats and Lore

/** Text in lines `w` wide, broken inside a word only where it must be. */
function lines(f: Font, text: string, w: number): string[] {
  const out: string[] = [];
  let row = '';
  for (const word of text.split(' ')) {
    const next = row ? `${row} ${word}` : word;
    if (width(f, next) <= w + 0.01) {
      row = next;
      continue;
    }
    if (row) out.push(row);
    row = word;
    while (width(f, row) > w + 0.01 && row.length > 1) {
      let n = row.length - 1;
      while (n > 1 && width(f, row.slice(0, n)) > w + 0.01) n--;
      out.push(row.slice(0, n));
      row = row.slice(n);
    }
  }
  return [...out, row];
}

/** A tab's data laid out: its height, what draws it at `top`, and the tooltips. */
export interface Data {
  h: number;
  draw(s: Svg, top: number): void;
  tips: { at: Rect; tip: string }[];
}
const UP = ['#6fd38a', '#2a6e1a'] as const;
const DOWN = ['#ff8a7a', '#a8302b'] as const;
/** The room the data has: Stats leaves the stones' row when it has room for it. */
export function dataRoom(l: CardLayout, foot: boolean, stones: boolean): Rect {
  const pad = l.sheet.on ? l.sheet.pad : 0;
  const { main, area } = l;
  const low = (foot ? 1 + l.info.agePx * 1.2 : 0) + (stones ? area.stones.height + area.gapBottom : 0);
  return { x: main.x + pad, y: main.y + pad, w: main.w - 2 * pad, h: Math.max(0, main.h - 2 * pad - low) };
}

function styles(k: Card) {
  const { c, l } = k;
  const q = l.scale;
  const { dense, valuePx } = l.info;
  const lh = Math.max(7, 8.3 * q);
  const kf = (track: number): Font => cinzel(lh, track);
  const vh = valuePx * (dense ? 1.12 : 1.22);
  const pad = [(dense ? 1.5 : 5) * q, 6 * q] as const;
  const box = (s: Svg, b: Rect): void =>
    void s.box(b, {
      r: 5,
      fill: c.light ? ['rgba(255,253,248,0.92)'] : ['rgba(0,0,0,0.24)'],
      shadow: c.light ? [{ spread: 1, color: 'rgba(60,40,10,0.07)', inset: true }, { y: 1, blur: 2, color: 'rgba(60,40,10,0.18)' }] : [{ spread: 1, color: thin(c.lamp, 0.09), inset: true }],
    });
  return { q, dense, lh, kf, kh: lh * 1.2, vf: hack(valuePx, true), vh, pad, box, side: c.light ? 1 : 0 };
}

export function stats(k: Card, v: StatsView, room: Rect): Data {
  const { c, l, dpr, px } = k;
  const { q, dense, kf, kh, vf, vh, pad, box, side } = styles(k);
  const { valuePx, abilityCols, senseCols, narrowAge } = l.info;
  const color = dim(k);
  const tone = (d: 'up' | 'down' | null, or: string): string => (d === 'up' ? UP[side]! : d === 'down' ? DOWN[side]! : or);
  const tips: Data['tips'] = [];
  const work: ((s: Svg, top: number) => void)[] = [];
  const gap = (dense ? 3 : 6) * q;
  // The abilities.
  const ag = 4 * q;
  const df = hack(Math.max(7.5, valuePx * 0.68));
  const dh = df.size * 1.1;
  const ah = 2 * pad[0] + kh + vh + dh;
  const aw = (room.w - (abilityCols - 1) * ag) / abilityCols;
  v.abilities.forEach((a, i) => {
    const at = { x: room.x + (i % abilityCols) * (aw + ag), y: Math.floor(i / abilityCols) * (ah + ag), w: aw, h: ah };
    if (a.tip) tips.push({ at, tip: a.tip });
    work.push((s, top) => {
      const b = { ...at, y: top + at.y };
      box(s, b);
      const [x, y] = [b.x + b.w / 2, b.y + pad[0]];
      line(s, x, y, kh, a.key.slice(0, 3).toUpperCase(), kf(0.06), { color, anchor: 'middle' }, dpr);
      line(s, x, y + kh, vh, a.value, vf, { color: tone(a.dir, c.text), anchor: 'middle' }, dpr);
      if (a.delta) line(s, x, y + kh + vh, dh, a.delta, df, { color: tone(a.dir, color), anchor: 'middle' }, dpr);
    });
  });
  const rows = Math.ceil(v.abilities.length / abilityCols);
  let y = rows * ah + (rows - 1) * ag + gap;
  // Age, with the senses under it or beside it.
  const sg = 5 * q;
  const ageW = l.info.side ? ((room.w - sg) * 1.3) / 2.3 : room.w;
  const senseX = l.info.side ? room.x + ageW + sg : room.x;
  const senseW = l.info.side ? room.w - ageW - sg : room.w;
  const inner = ageW - 2 * pad[1];
  const nf = hack(Math.max(8, valuePx * 0.76));
  const nh = nf.size * 1.15;
  const cf = cormorant(valuePx * 1.12);
  const em = 0.45 * px;
  const kw = width(kf(0.12), 'AGE');
  const nowW = width(vf, v.age.years) + (v.age.name ? em + width(cf, v.age.name) : 0);
  const nextFits = !v.age.next || (dense ? kw + em + nowW + em : kw + em) + width(nf, v.age.next) <= inner;
  const nowH = Math.max(vh, cf.size);
  const topH = dense ? nowH + (nextFits ? 0 : nh) : Math.max(kh, nh) + (nextFits ? 0 : nh) + nowH;
  const mf = hack(Math.max(8, valuePx * 0.82), true);
  const mh = mf.size * 1.2;
  const mods = v.age.modifiers;
  const modsH = !mods ? 0 : narrowAge ? 3 * kh + 2 * mh + 8 + kh : kh + 2 * (mh + 2);
  const track = Math.max(3, 4 * q);
  const inGap = dense ? 1 : 3 * q;
  const ageH = 2 * pad[0] + topH + (v.age.track ? inGap + 2 + track + 2 : 0) + (mods ? inGap + modsH : 0);
  const sh = 2 * pad[0] + kh + vh;
  const sRows = Math.ceil(SENSES.length / senseCols);
  const sensesH = sRows * sh + (sRows - 1) * sg;
  const restH = l.info.side ? Math.max(ageH, sensesH) : ageH + sg + sensesH;
  // What is left over goes to the rows alike.
  const spare = Math.max(0, room.h - y - restH);
  const ageBoxH = l.info.side ? restH + spare : ageH + spare / 2;
  const sensesTop = y + (l.info.side ? 0 : ageBoxH + sg);
  const sensesAll = l.info.side ? restH + spare : sensesH + spare / 2;
  const ageY = y;
  work.push((s, top) => {
    const b = { x: room.x, y: top + ageY, w: ageW, h: ageBoxH };
    box(s, b);
    const x = b.x + pad[1];
    let ty = b.y + (ageBoxH - ageH) / 2 + pad[0];
    const now = (nx: number, at: number): void => {
      const end = line(s, nx, at, vh, v.age.years, vf, { color: c.text }, dpr);
      // On the number's own baseline.
      const [mine, his] = [Math.round(0.928 * valuePx) + Math.floor((vh - Math.round(0.928 * valuePx) - Math.round(0.236 * valuePx)) / 2), Math.round(0.924 * cf.size)];
      if (v.age.name) s.text(end + em, Math.round(at + mine), v.age.name, cf, { color: c.hot });
      void his;
    };
    const right = b.x + b.w - pad[1];
    if (dense) {
      const base = Math.round(0.928 * valuePx) + Math.floor((vh - Math.round(0.928 * valuePx) - Math.round(0.236 * valuePx)) / 2);
      const up = (f: Font, h: number, a: number, d: number): number => ty + base - (Math.round(a * f.size) + Math.floor((h - Math.round(a * f.size) - Math.round(d * f.size)) / 2));
      line(s, x, up(kf(0.12), kh, 0.976, 0.372), kh, 'AGE', kf(0.12), { color }, dpr);
      now(x + kw + em, ty);
      if (v.age.next) line(s, right, nextFits ? up(nf, nh, 0.928, 0.236) : ty + nowH, nh, v.age.next, nf, { color, anchor: 'end' }, dpr);
    } else {
      line(s, x, ty + Math.max(0, nh - kh), kh, 'AGE', kf(0.12), { color }, dpr);
      if (v.age.next) line(s, right, nextFits ? ty : ty + kh, nh, v.age.next, nf, { color, anchor: 'end' }, dpr);
      now(x, ty + topH - nowH);
    }
    ty += topH;
    if (v.age.track) {
      ty += inGap + 2;
      const w = (inner - 12) / 7;
      for (let i = 0; i < 7; i++) s.box({ x: x + i * (w + 2), y: ty, w, h: track }, { r: 1, fill: [i <= v.age.track.index ? (c.light ? thin(c.lo, 0.55) : thin(c.lamp, 0.55)) : thin(c.ink, 0.14)] });
      s.box({ x: x + (inner * v.age.track.at) / 100 - 1, y: ty - 3, w: 2, h: track + 6 }, { r: 1, fill: [c.hot], ...(c.light ? {} : { shadow: [{ blur: 4, color: c.lamp }] }) });
      ty += track + 2;
    }
    if (!mods) return;
    ty += inGap;
    const heads = ['HP', 'MANA', 'MOVES'];
    const names = ['MODIFIERS', 'POINTS', 'REGEN'];
    const f = kf(0.08);
    const g = 6 * q;
    const most = heads.map((h, i) => Math.max(width(f, h), ...mods.map((r) => width(mf, r[i]!.text))));
    const lead = narrowAge ? 0 : Math.max(...names.map((t) => width(f, t)));
    const free = narrowAge ? 0 : Math.max(0, inner - lead - most.reduce((a, w) => a + w, 0) - 3 * g) / 4;
    const xs = heads.map((_, i) => (narrowAge ? x + (i * (inner + g)) / 3 : x + lead + free + g + most.slice(0, i).reduce((a, w) => a + w + free + g, 0)));
    // The labels stand on the values' baseline.
    const drop = Math.round(0.928 * mf.size) + Math.floor((mh - Math.round(0.928 * mf.size) - Math.round(0.236 * mf.size)) / 2) - (Math.round(0.976 * f.size) + Math.floor((kh - Math.round(0.976 * f.size) - Math.round(0.372 * f.size)) / 2));
    line(s, x, ty, kh, names[0]!, f, { color }, dpr);
    if (narrowAge) ty += kh + 2;
    heads.forEach((h, i) => line(s, xs[i]!, ty, kh, h, f, { color }, dpr));
    ty += kh + 2;
    mods.forEach((r, j) => {
      line(s, x, ty + (narrowAge ? 0 : drop), kh, names[j + 1]!, f, { color }, dpr);
      if (narrowAge) ty += kh + 2;
      r.forEach((m, i) => line(s, xs[i]!, ty, mh, m.text, mf, { color: tone(m.dir, c.text) }, dpr));
      ty += mh + 2;
    });
  });
  const each = (sensesAll - (sRows - 1) * sg) / sRows;
  const sw = (senseW - (senseCols - 1) * sg) / senseCols;
  SENSES.forEach((q2, i) =>
    work.push((s, top) => {
      const b = { x: senseX + (i % senseCols) * (sw + sg), y: top + sensesTop + Math.floor(i / senseCols) * (each + sg), w: sw, h: each };
      box(s, b);
      const at = b.y + (each - sh) / 2 + pad[0];
      line(s, b.x + pad[1], at, kh, fit(kf(0.05), q2.label.toUpperCase(), sw - pad[1]), kf(0.05), { color }, dpr);
      line(s, b.x + pad[1], at + kh, vh, fit(vf, v.senses[i]!, sw - 2 * pad[1]), vf, { color: c.text }, dpr);
    }),
  );
  y += restH + spare;
  return { h: y, tips, draw: (s, top) => work.forEach((w) => w(s, top)) };
}

export function lore(k: Card, v: LoreView, room: Rect): Data {
  const { c, l, dpr, px } = k;
  const { q, dense, kf, kh, vf, vh, pad, box } = styles(k);
  const cols = l.info.loreCols;
  const g = (dense ? 3 : 5) * q;
  const cw = (room.w - (cols - 1) * g) / cols;
  const f = kf(0.12);
  type Item = { label: string; w: number; text?: string[]; coins?: string[]; h: number };
  const item = (label: string, value: string, w: number): Item => {
    const text = lines(vf, value, w - 2 * pad[1]);
    return { label, text, w, h: 2 * pad[0] + kh + text.length * vh };
  };
  const raceW = Math.min(room.w, Math.max((room.w - (cols - 1) * 5 * q) / cols, 2 * pad[1] + Math.max(width(vf, v.race), width(f, 'RACE'))));
  const rows: Item[][] = [[item('Race', v.race, raceW)], [item('Alignment', v.alignment, room.w)]];
  const rest: Item[] = [
    item('Citizen', v.citizen, cw),
    item('War fame', v.warFame, cw),
    item('War points', v.warPoints || '—', cw),
    v.purse ? { label: 'Purse', w: cw, coins: v.purse, h: 0 } : item('Purse', '—', cw),
    item('Height', v.height, cw),
    item('Weight', v.weight, cw),
    item('Birthday', v.birthday, cw),
  ];
  const d = 0.95 * vf.size;
  const coins = (p: Item): number[] => {
    // Each coin's place; a new line where the box is full.
    const at: number[] = [];
    let x = 0;
    let n = 0;
    const most = p.w - 2 * pad[1];
    p.coins!.forEach((t) => {
      const w = width(vf, t) + 2 + d;
      if (x > 0 && x + w > most) (x = 0), n++;
      at.push(x, n);
      x += w + 0.35 * vf.size;
    });
    p.h = 2 * pad[0] + kh + (n + 1) * vh;
    return at;
  };
  for (const p of rest) if (p.coins) coins(p);
  for (let i = 0; i < rest.length; i += cols) rows.push(rest.slice(i, i + cols));
  const hs = rows.map((r) => Math.max(...r.map((p) => p.h)));
  const need = hs.reduce((a, h) => a + h, 0) + (rows.length - 1) * g;
  const more = Math.max(0, room.h - need) / rows.length;
  void px;
  return {
    h: Math.max(need, room.h),
    tips: [],
    draw: (s, top) => {
      let y = top;
      rows.forEach((r, i) => {
        const h = hs[i]! + more;
        r.forEach((p, j) => {
          const b = { x: room.x + j * (cw + g), y, w: p.w, h };
          box(s, b);
          const x = b.x + pad[1];
          let at = y + (h - p.h) / 2 + pad[0];
          line(s, x, at, kh, p.label.toUpperCase(), f, { color: dim(k) }, dpr);
          at += kh;
          p.text?.forEach((t, n) => line(s, x, at + n * vh, vh, t, vf, { color: c.text }, dpr));
          if (p.coins) {
            const places = coins(p);
            p.coins.forEach((t, n) => {
              const [cx, cy] = [x + places[2 * n]!, at + places[2 * n + 1]! * vh];
              const end = line(s, cx, cy, vh, t, vf, { color: c.text }, dpr);
              coin(s, Math.round((end + 2) * dpr) / dpr, Math.round((cy + (vh - d) / 2) * dpr) / dpr, Math.round(d * dpr) / dpr, (['gold', 'silver', 'copper'] as const)[n]!);
            });
          }
        });
        y += h + g;
      });
    },
  };
}

/** The data in its window, scrolled `from` px; faded and with an arrow when there is more below. */
export function dataSheet(k: Card, room: Rect, data: Data, from: number, foot: boolean, word: boolean): Svg {
  const { l, dpr } = k;
  const more = data.h - from - room.h > 2;
  const s = new Svg(round({ ...room, h: room.h + (foot ? 2 + l.info.agePx * 1.2 : 0) }), 1, dpr);
  const attrs = more
    ? `mask="${s.def((id) => `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="${room.y + room.h - 14}" x2="0" y2="${room.y + room.h}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${id}" maskUnits="userSpaceOnUse" x="${room.x}" y="${room.y}" width="${room.w}" height="${room.h}"><rect x="${room.x}" y="${room.y}" width="${room.w}" height="${room.h}" fill="url(#${id}g)"/></mask>`)}"`
    : '';
  s.clip(room, () => s.group(attrs, () => data.draw(s, room.y - from)));
  if (more && foot) line(s, room.x, room.y + room.h + 1, l.info.agePx * 1.2, word ? '↓ more' : '↓', hack(l.info.agePx, false, true), { color: k.c.light ? '#8f5e00' : '#d9a54a' }, dpr);
  return s;
}
export function quiet(k: Card, room: Rect, text: string): Svg {
  const { l, dpr } = k;
  const s = new Svg(round(room), 1, dpr);
  const f = hack(Math.max(8, l.info.valuePx * 0.85));
  const h = f.size * 1.35;
  const rows = lines(f, text, room.w);
  rows.forEach((t, i) => line(s, room.x + room.w / 2, room.y + (room.h - rows.length * h) / 2 + i * h, h, t, f, { color: dim(k), anchor: 'middle' }, dpr));
  return s;
}

// ------------------------------------------------------------------ the bars

export function barBoxes(l: CardLayout, n: number): Rect[] {
  const f = l.foot;
  const w = (f.w - 2 * f.pad - (n - 1) * f.gap) / n;
  return Array.from({ length: n }, (_, i) => ({ x: f.x + f.pad + i * (w + f.gap), y: f.y, w, h: f.h }));
}
export function vital(k: Card, b: Rect, kind: VitalKind, v: VitalView, wimpy: number | null): Svg {
  const { c, l, dpr } = k;
  const f = l.foot;
  // The tube on whole px, as a browser paints it, and its words from there.
  const t = { x: Math.round(b.x), y: b.y, w: b.w, h: f.bar };
  const tube = { ...t, w: Math.round(b.x + b.w) - t.x };
  const s = new Svg(round({ ...b, h: Math.max(b.h, f.bar + f.arrow) }, 1), 1, dpr);
  s.box(tube, {
    r: 2,
    fill: [c.light ? mixSrgb(c.track, 0.3, c.lo) : { deg: 180, stops: [[0, thin(c.lamp, 0.22)], [1, thin(c.lamp, 0.12)]] }],
    shadow: c.light ? [{ y: 1, blur: 2, color: 'rgba(0,0,0,0.3)', inset: true }, { y: 1, color: 'rgba(255,255,255,0.9)' }] : [{ spread: 1, color: 'rgba(0,0,0,0.75)' }, { y: 1, blur: 1, color: 'rgba(0,0,0,0.5)', inset: true }],
  });
  const gloss: Layer = c.light
    ? { deg: 180, stops: [[0, 'rgba(255,255,255,0.3)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.12)']] }
    : { deg: 180, stops: [[0, 'rgba(255,255,255,0.38)'], [0.55, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.15)']] };
  s.clip(tube, () => {
    const w = Math.round((Math.floor(t.w) - t.w * (1 - v.fill / 100)) * dpr) / dpr;
    // The fill comes in from the left, as wide as the bar.
    if (w > 0) s.group(`transform="translate(${w - tube.w} 0)"`, () => s.box(tube, { r: 2, fill: [gloss, v.color] }));
    if (v.span) {
      const id = s.def((q) => `<pattern id="${q}" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)"><rect width="2" height="5" fill="${thin(v.color, 0.75)}"/></pattern>`);
      s.raw(`<rect x="${t.x + (t.w * v.span.lo) / 100}" y="${t.y}" width="${(t.w * (v.span.hi - v.span.lo)) / 100}" height="${t.h}" fill="${id}"/>`);
    }
  }, 2);
  const shadow: Shadow[] = [{ y: 1, blur: 2, color: '#000000' }, { blur: 3, color: '#000000' }];
  const labelled = f.labels && !(f.form === 'number' && v.value !== '');
  if (labelled) line(s, t.x + f.inset, t.y + (t.h - f.labelPx) / 2, f.labelPx, VITAL_LABEL[kind], cinzel(f.labelPx, 0.12), { color: '#ffffff', shadow, opacity: 0.88 }, dpr);
  if (v.value) {
    const nf = hack(f.numberPx, true);
    const mf = hack(f.numberPx * 0.88);
    const y = t.y + (t.h - f.numberPx) / 2;
    const x = t.x + t.w - f.inset - width(nf, v.value) - width(mf, v.max);
    const end = line(s, x, y, f.numberPx, v.value, nf, { color: '#ffffff', shadow }, dpr);
    const base = Math.round(0.928 * nf.size) + Math.floor((nf.size - Math.round(0.928 * nf.size) - Math.round(0.236 * nf.size)) / 2);
    if (v.max) s.text(end, Math.round(y + base), v.max, mf, { color: '#ffffff', shadow, opacity: c.light ? 1 : 0.8 });
  }
  if (wimpy !== null && f.arrow > 0) {
    const x = t.x + (t.w * wimpy) / 100;
    s.raw(`<path d="M${x} ${t.y + t.h}l${f.arrow} ${f.arrow}h${-2 * f.arrow}z" fill="${c.hot}"/>`);
  }
  return s;
}
