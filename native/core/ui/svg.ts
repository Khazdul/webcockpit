// CSS boxes and text as SVG, for the menus' sheets. The names and numbers
// follow the web client's style sheets, so that a rule there can be put
// here as it stands: a box has a radius, layers of gradients (the first on
// top), a border and shadows; text stands on the line CSS would give it.

import { ICONS } from '../../../src/chrome/kit/look-icons';
import type { ComponentChildren, VNode } from 'preact';
import { FONTS } from '../../../src/theme/fonts';
import { faded, parseColor } from './color';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Position 0..1 along the line, or px with `radial`'s radius 1; colour. */
export type Stop = [number, string];
export type Layer =
  | string
  /** `linear-gradient(<deg>, ...)`. */
  | { deg: number; stops: Stop[] }
  /** `radial-gradient(<rx> <ry> at <cx> <cy>, ...)`: px from the box's corner. */
  | { rx: number; ry: number; cx: number; cy: number; stops: Stop[] };
/** `x y blur spread colour`. */
export interface Shadow {
  x?: number;
  y?: number;
  blur?: number;
  spread?: number;
  color: string;
  inset?: boolean;
}
export interface BoxStyle {
  r?: number | [number, number, number, number]; // left top, right top, right bottom, left bottom
  fill?: Layer[]; // the first on top, as CSS
  border?: string | undefined;
  shadow?: Shadow[];
  opacity?: number;
}

export interface Font {
  family: string;
  size: number;
  bold?: boolean;
  italic?: boolean;
  /** Letter spacing, em. */
  track?: number;
  /** Every letter a whole logical px wide and kerned by whole ones, as Chromium sets the panes' small text. */
  whole?: boolean;
}
export interface TextStyle {
  color: string;
  anchor?: 'start' | 'middle' | 'end';
  /** `text-shadow`, the first on top. */
  shadow?: Shadow[];
  opacity?: number;
}

const DISPLAY = 'Cinzel';
const SERIF = 'Cormorant Garamond';
export const display = (size: number, track = 0): Font => ({ family: DISPLAY, size, bold: true, track });
export const serif = (size: number, italic = true, track = 0): Font => ({ family: SERIF, size, italic, track });
/** `serif` with its figures as high as capitals and all as wide (`lining-nums tabular-nums`). */
export const figures = (size: number): Font => ({ family: 'Cormorant Lining', size });
export const caps = (size: number, track = 0): Font => ({ family: 'Cormorant SC', size, bold: true, track });
export const mono = (size: number, bold = false): Font => ({ family: 'Hack', size, bold });

/** Ascent and descent of the bundled files (hhea), em. */
const METRICS: Record<string, [number, number]> = { [DISPLAY]: [0.976, 0.372], [SERIF]: [0.924, 0.287], 'Cormorant SC': [0.924, 0.287], 'Cormorant Lining': [0.924, 0.287], Hack: [0.928, 0.236], 'WCB Engraved': [0.9053, 0.3633], 'WCB Engraved SC': [0.9053, 0.3633] };

/** The other families of the game text, shown in the list of them: every letter as wide (the core never waits for a file of theirs). */
const MONO = new Map(Object.values(FONTS).filter((f) => f.regular && !METRICS[f.family]).map((f) => [f.family, f.advanceEm]));
const metrics = (f: Font): [number, number] => METRICS[f.family] ?? METRICS.Hack!;

const widths = new Map<string, number>();
/** How wide `text` is, with the letter spacing after its last letter, as in CSS. */
export function width(f: Font, text: string): number {
  const each = MONO.get(f.family);
  if (each) return text.length * each * f.size;
  if (f.whole) return [...text].reduce((w, c, i, all) => w + step(f, c, all[i + 1]), 0);
  const key = `${f.family}|${f.size}|${f.bold}|${f.italic}|${f.track}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    if (widths.size > 5000) widths.clear();
    widths.set(key, (w = host.measure(f.family, !!f.bold, !!f.italic, f.size, (f.track ?? 0) * f.size, text)));
  }
  return w;
}
/** What one letter of a `whole` font takes. */
const step = (f: Font, c: string, next = ''): number => {
  const plain = (t: string): number => width({ ...f, whole: false, track: 0 }, t);
  const kern = next && f.family !== 'Hack' ? Math.round(plain(c + next) - plain(c) - plain(next)) : 0;
  return Math.round(plain(c)) + kern + (f.track ?? 0) * f.size;
};
/** `text` cut to `w` with an ellipsis. */
export function fit(f: Font, text: string, w: number): string {
  if (width(f, text) <= w) return text;
  let n = text.length;
  while (n > 0 && width(f, `${text.slice(0, n).trimEnd()}…`) > w) n--;
  return `${text.slice(0, n).trimEnd()}…`;
}
/** `text` in lines at most `w` wide. `balance`: as even as they can be (`text-wrap: balance`); `hyphens`: a line may end at one, too. */
export function wrap(f: Font, text: string, w: number, balance = false, hyphens = false): string[] {
  const words = text.split(/\s+/).filter(Boolean).flatMap((v) => (hyphens ? v.split(/(?<=\p{L}-)(?=\p{L})/u) : [v]));
  const fill = (most: number): string[] => {
    const lines: string[] = [];
    let line = '';
    let last = '';
    for (const word of words) {
      const next = line ? `${line}${hyphens && last.endsWith('-') ? '' : ' '}${word}` : word;
      last = word;
      if (line && width(f, next) > most) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  };
  const lines = fill(w);
  if (!balance || lines.length < 2) return lines;
  let [lo, hi] = [0, w];
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2;
    if (fill(mid).length > lines.length) lo = mid;
    else hi = mid;
  }
  return fill(hi);
}
/** Where text stands (its baseline) in a line `line` px high at `top`, as Chromium has it. */
export function baseline(f: Font, top: number, line: number): number {
  const [a, d] = metrics(f);
  const [asc, desc] = [Math.round(a * f.size), Math.round(d * f.size)];
  return top + (line - asc - desc) / 2 + asc;
}
/** The same in a pane's small text, where Chromium puts the line's room on whole px. */
export function lineBase(f: Font, top: number, line: number): number {
  const [a, d] = metrics(f);
  const [asc, desc] = [Math.round(a * f.size), Math.round(d * f.size)];
  return top + Math.floor((line - asc - desc) / 2) + asc;
}

const n = (v: number): string => String(+v.toFixed(3));
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** The outline of a box with corners `r`. */
export function corners(b: Rect, r: BoxStyle['r'] = 0): string {
  const most = Math.min(b.w, b.h) / 2;
  const [a, c, d, e] = (typeof r === 'number' ? [r, r, r, r] : r).map((v) => Math.max(0, Math.min(v, Math.max(most, b.h)))) as [number, number, number, number];
  const arc = (q: number, x: number, y: number): string => (q > 0 ? `a${n(q)} ${n(q)} 0 0 1 ${n(x)} ${n(y)}` : '');
  return `M${n(b.x + a)} ${n(b.y)}H${n(b.x + b.w - c)}${arc(c, c, c)}V${n(b.y + b.h - d)}${arc(d, -d, d)}H${n(b.x + e)}${arc(e, -e, -e)}V${n(b.y + a)}${arc(a, a, -a)}Z`;
}
const inner = (b: Rect, d: number): Rect => ({ x: b.x + d, y: b.y + d, w: Math.max(0, b.w - 2 * d), h: Math.max(0, b.h - 2 * d) });
const less = (r: BoxStyle['r'], d: number): BoxStyle['r'] => (typeof r === 'object' ? (r.map((v) => (v > 0 ? Math.max(0, v - d) : 0)) as [number, number, number, number]) : r ? Math.max(0, r - d) : 0);

/** The steps between two colours of different alpha, whose light a browser mixes by it and SVG does not. */
function between(at: number, a: string, to: number, b: string): Stop[] {
  const [p, q] = [parseColor(a), parseColor(b)];
  if (p[3] === q[3] || to <= at || p.every((v, i) => i === 3 || v === q[i])) return [];
  return [0.2, 0.4, 0.6, 0.8].map((k) => {
    const alpha = p[3] * (1 - k) + q[3] * k;
    const one = (i: 0 | 1 | 2): number => Math.round((255 * (p[i] * p[3] * (1 - k) + q[i] * q[3] * k)) / alpha);
    return [at + (to - at) * k, `rgba(${one(0)},${one(1)},${one(2)},${+alpha.toFixed(4)})`];
  });
}

/** px² (logical) from which a box's inner shadows are made of gradients. */
const BIG = 300_000;
/** The normal distribution's share below `v`. */
const normal = (v: number): number => {
  const t = 1 / (1 + 0.2316419 * Math.abs(v));
  const p = 0.3989423 * Math.exp((-v * v) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return v > 0 ? 1 - p : p;
};

/** One sheet's SVG in the making. */
export class Svg {
  private defs = '';
  private body = '';
  private seq = 0;
  /** `letters`: the same for the letters of a `whole` font. `snap`: device px a px; boxes and lines of text then stand on whole ones, as a browser has them. */
  constructor(area: Rect, private readonly snap = 0, private readonly letters = snap) {
    // The picture begins and ends on whole ones too, or all in it would be moved.
    const to = snap || 1;
    const [x, y] = [Math.floor(area.x * to + 1e-6) / to, Math.floor(area.y * to + 1e-6) / to];
    this.area = snap ? { x, y, w: Math.ceil((area.x + area.w) * to - 1e-6) / to - x, h: Math.ceil((area.y + area.h) * to - 1e-6) / to - y } : area;
  }
  readonly area: Rect;
  private on = (v: number, to = this.snap): number => (to ? Math.round(v * to) / to : v);

  toString(): string {
    const { x, y, w, h } = this.area;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${this.defs ? `<defs>${this.defs}</defs>` : ''}${this.body}</svg>`;
  }

  raw(s: string): this {
    this.body += s;
    return this;
  }
  /** A definition that needs a name; gives `url(#name)`. */
  def(make: (id: string) => string): string {
    const id = `d${++this.seq}`;
    this.defs += make(id);
    return `url(#${id})`;
  }
  /** What `draw` draws, in a group with `attrs`. */
  group(attrs: string, draw: () => void): this {
    this.body += `<g ${attrs}>`;
    draw();
    this.body += '</g>';
    return this;
  }
  /** Drawn only inside `b`. */
  clip(b: Rect, draw: () => void, r: BoxStyle['r'] = 0): this {
    return this.group(`clip-path="${this.def((id) => `<clipPath id="${id}"><path d="${corners(b, r)}"/></clipPath>`)}"`, draw);
  }

  /** SVG paint for a layer over `b`. */
  private paint(l: Layer, b: Rect): string {
    if (typeof l === 'string') {
      const [r, g, bl, a] = parseColor(l);
      return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(bl * 255)},${n(a)})`;
    }
    // CSS mixes colours by their alpha: a stop with none takes its neighbour's colour.
    const stops: Stop[] = [];
    l.stops.forEach(([at, c], i) => {
      const [before, after] = [l.stops[i - 1]?.[1], l.stops[i + 1]?.[1]];
      if (parseColor(c)[3] > 0) {
        stops.push([at, c]);
        if (after && parseColor(after)[3] > 0) stops.push(...between(at, c, l.stops[i + 1]![0], after));
        return;
      }
      if (before) stops.push([at, faded(before, 0)]);
      if (after) stops.push([at, faded(after, 0)]);
    });
    const s = stops.map(([at, c]) => `<stop offset="${n(at)}" stop-color="${this.paint(c, b)}"/>`).join('');
    if ('deg' in l) {
      const t = (l.deg * Math.PI) / 180;
      const [dx, dy] = [Math.sin(t), -Math.cos(t)];
      const half = (Math.abs(b.w * dx) + Math.abs(b.h * dy)) / 2;
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
      return this.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(cx - dx * half)}" y1="${n(cy - dy * half)}" x2="${n(cx + dx * half)}" y2="${n(cy + dy * half)}">${s}</linearGradient>`);
    }
    return this.def((id) => `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${n(b.x + l.cx)} ${n(b.y + l.cy)}) scale(${n(l.rx)} ${n(l.ry)})">${s}</radialGradient>`);
  }

  private blur(b: Rect, px: number): string {
    if (px <= 0) return '';
    const m = px * 1.6;
    return ` filter="${this.def((id) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="${n(b.x - m)}" y="${n(b.y - m)}" width="${n(b.w + 2 * m)}" height="${n(b.h + 2 * m)}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${n(px / 2)}"/></filter>`)}"`;
  }

  /**
   * An inner shadow of a big box, in gradients along its sides: a filter
   * costs by the px, also where nothing is seen.
   */
  private edges(pad: Rect, hole: Rect, blur: number, color: string): void {
    const [r, g, b, a] = parseColor(color);
    const soft = blur / 2;
    const side = (deg: number, at: Rect, len: number, far: number): void => {
      if (len <= 0) return;
      const stops = Array.from({ length: 13 }, (_, i): Stop => [i / 12, `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${(a * normal((far - (i / 12) * len) / soft)).toFixed(4)})`]);
      this.body += `<path d="${corners(at)}" fill="${this.paint({ deg, stops }, at)}"/>`;
    };
    const reach = 2.6 * soft;
    const [l, t] = [hole.x - pad.x, hole.y - pad.y];
    const [e, d] = [pad.x + pad.w - hole.x - hole.w, pad.y + pad.h - hole.y - hole.h];
    side(90, { ...pad, w: reach + l }, reach + l, l);
    side(180, { ...pad, h: reach + t }, reach + t, t);
    side(270, { ...pad, x: pad.x + pad.w - reach - e, w: reach + e }, reach + e, e);
    side(0, { ...pad, y: pad.y + pad.h - reach - d, h: reach + d }, reach + d, d);
  }

  /** A box as CSS paints it: outer shadows, layers, inner shadows, border. */
  box(at: Rect, s: BoxStyle): this {
    const [x, y] = [this.on(at.x), this.on(at.y)];
    const b = { x, y, w: this.on(at.x + at.w) - x, h: this.on(at.y + at.h) - y };
    if (s.opacity !== undefined && s.opacity < 1) {
      const { opacity, ...rest } = s;
      return this.group(`opacity="${opacity}"`, () => this.box(b, rest));
    }
    const shape = corners(b, s.r);
    const outer = (s.shadow ?? []).filter((q) => !q.inset).reverse();
    for (const q of outer) {
      const d = q.spread ?? 0;
      const from = { x: b.x + (q.x ?? 0) - d, y: b.y + (q.y ?? 0) - d, w: Math.max(0, b.w + 2 * d), h: Math.max(0, b.h + 2 * d) };
      const m = 2 * (q.blur ?? 0) + Math.abs(d) + Math.abs(q.x ?? 0) + Math.abs(q.y ?? 0) + 2;
      // Never under the box itself: it may let light through.
      const out = this.def((id) => `<clipPath id="${id}"><path clip-rule="evenodd" d="${corners(inner(b, -m))}${shape}"/></clipPath>`);
      const r = typeof s.r === 'object' ? s.r : s.r ? Math.max(0, s.r + d) : 0;
      this.body += `<g clip-path="${out}"><path d="${corners(from, r)}" fill="${this.paint(q.color, b)}"${this.blur(from, q.blur ?? 0)}/></g>`;
    }
    const line = s.border ? 1 : 0;
    const pad = inner(b, line);
    for (const l of [...(s.fill ?? [])].reverse()) this.body += `<path d="${typeof l === 'string' ? shape : corners(pad, less(s.r, line))}" fill="${this.paint(l, pad)}"/>`;
    const hollow = (s.shadow ?? []).filter((q) => q.inset).reverse();
    if (hollow.length) {
      this.clip(pad, () => {
        for (const q of hollow) {
          const d = q.spread ?? 0;
          const hole = { x: pad.x + (q.x ?? 0) + d, y: pad.y + (q.y ?? 0) + d, w: Math.max(0, pad.w - 2 * d), h: Math.max(0, pad.h - 2 * d) };
          if ((q.blur ?? 0) > 0 && pad.w * pad.h > BIG) {
            this.edges(pad, hole, q.blur!, q.color);
            continue;
          }
          const m = 2 * (q.blur ?? 0) + d + Math.abs(q.x ?? 0) + Math.abs(q.y ?? 0) + 2;
          this.body += `<path fill-rule="evenodd" d="${corners(inner(pad, -m))}${corners(hole, less(less(s.r, line), d))}" fill="${this.paint(q.color, b)}"${this.blur(pad, q.blur ?? 0)}/>`;
        }
      }, less(s.r, line));
    }
    if (s.border) this.body += `<path fill-rule="evenodd" d="${shape}${corners(pad, less(s.r, 1))}" fill="${this.paint(s.border, b)}"/>`;
    return this;
  }

  /** Text with its baseline at `y`. */
  text(x: number, y: number, text: string, f: Font, s: TextStyle): this {
    const track = (f.track ?? 0) * f.size;
    const w = width(f, text);
    // (CSS centres text together with the space after its last letter.)
    const left = s.anchor === 'middle' ? x - w / 2 : s.anchor === 'end' ? x - w : x;
    const xs = (from: number): string => {
      if (!f.whole) return n(from);
      let at = from;
      return [...text].map((c, i, all) => {
        const here = n(this.on(at, this.letters));
        at += step(f, c, all[i + 1]);
        return here;
      }).join(' ');
    };
    const attrs = `${f.whole && f.family === 'Hack' && !f.italic ? 'data-hint="1" ' : ''}font-family="${f.family}" font-size="${n(f.size)}"${f.bold ? ' font-weight="700"' : ''}${f.italic ? ' font-style="italic"' : ''}${track && !f.whole ? ` letter-spacing="${n(track)}"` : ''} xml:space="preserve"`;
    // (Hack has no italic of its own: it leans, as a browser has it.)
    const lean = f.italic && f.family === 'Hack' ? ` transform="matrix(1 0 -0.25 1 ${n(0.25 * y)} 0)"` : '';
    const one = (dx: number, dy: number, color: string, more = ''): string => `<text x="${xs(left + dx)}" y="${n(this.on(y) + dy)}" ${attrs}${lean} fill="${this.paint(color, this.area)}"${more}>${esc(text)}</text>`;
    const around = { x: left, y: y - f.size, w, h: f.size * 1.4 };
    let out = '';
    for (const q of [...(s.shadow ?? [])].reverse()) out += one(q.x ?? 0, q.y ?? 0, q.color, this.blur({ ...around, x: around.x + (q.x ?? 0), y: around.y + (q.y ?? 0) }, q.blur ?? 0));
    out += one(0, 0, s.color);
    this.body += s.opacity !== undefined && s.opacity < 1 ? `<g opacity="${n(s.opacity)}">${out}</g>` : out;
    return this;
  }

  /** A line drawing (`markup` in a box of `side`), `size` px, its lines `stroke` of the drawing's units wide. */
  drawing(x: number, y: number, size: number, side: number, markup: string, color: string, stroke = 1.4, opacity = 1): this {
    this.body += `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size / side)})" fill="none" stroke="${this.paint(color, this.area)}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"${opacity < 1 ? ` opacity="${opacity}"` : ''}>${markup}</g>`;
    return this;
  }
  /** One of the lantern kit's icons (src/chrome/kit/look-icons.tsx). */
  icon(x: number, y: number, size: number, name: keyof typeof ICONS, color: string, stroke = 1.4, opacity = 1): this {
    return this.drawing(x, y, size, ICON_BOX[name] ?? 16, markup(ICONS[name]), color, stroke, opacity);
  }
}

const ICON_BOX: Partial<Record<keyof typeof ICONS, number>> = { door: 22, person: 18, scroll: 18, hourglass: 18, star: 18, quill: 18, info: 18, key: 18, cameo: 18, back10: 24, fwd10: 24 };

/** A drawing of Preact nodes as markup. */
function markup(v: ComponentChildren): string {
  if (Array.isArray(v)) return v.map(markup).join('');
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? esc(v) : '';
  const { type, props } = v as VNode<Record<string, unknown>>;
  const { children, ...attrs } = props;
  const inside = markup(children as ComponentChildren);
  if (typeof type !== 'string') return inside;
  return `<${type}${Object.entries(attrs).map(([k, a]) => ` ${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${esc(String(a))}"`).join('')}>${inside}</${type}>`;
}
