// The lantern kit (src/chrome/kit/look*.css) drawn with core/ui/svg.ts: the
// iron box with its hood, glass buttons, fields. Numbers are the style
// sheets'; where a rule changes there it changes here.

import type { IconName } from '../../../src/chrome/kit/look-icons';
import type { Hot, Sheet } from './ui';
import { type BoxStyle, type Font, type Rect, type Shadow, Svg, baseline, display, serif, width } from './svg';

/** look-tokens.css */
export const LK = {
  text: '#eadcc3', dim: '#9a8b76', faint: '#6d6252', item: '#a69679', on: '#fff1d8', icOn: '#ffe2b4', head: '#d6bf96',
  accent: '#e9c47c', gold: '#e9c47c', danger: '#e6a690', dangerHot: '#ffd2c2', ok: '#a9c98e', soon: '#e8a65e', flash: '#ffb870', flashFail: '#f0a08a',
  rule: 'rgba(255,200,130,.18)', sk: 'rgba(255,190,120,.3)', skOn: 'rgba(255,214,160,.7)',
  glassText: '#dcc8a4', glassHot: '#fff1da', glassPrimary: '#f2dcb2', glassOff: '#7d7060', back: '#c8b394',
} as const;
const glass = (a: number, b: number, c: number, d: number, tint = ['255,232,200', '255,220,180', '255,210,160', '255,200,150']): BoxStyle['fill'] => [
  { deg: 180, stops: [[0, `rgba(${tint[0]},${a})`], [0.48, `rgba(${tint[1]},${b})`], [0.52, `rgba(${tint[2]},${c})`], [1, `rgba(${tint[3]},${d})`]] },
];
const GLASS = glass(0.13, 0.04, 0.02, 0.06);
export const GLASS_HOT = glass(0.22, 0.08, 0.05, 0.12, ['255,226,186', '255,210,160', '255,200,150', '255,190,130']);
const GLASS_PRIMARY = glass(0.24, 0.08, 0.05, 0.14, ['255,214,160', '255,200,140', '255,190,120', '255,190,120']);
const GLASS_OFF: BoxStyle['fill'] = [{ deg: 180, stops: [[0, 'rgba(255,232,200,.05)'], [1, 'rgba(255,220,180,.02)']] }];
export const WELL_IN: Shadow[] = [
  { y: 1, blur: 3, color: 'rgba(0,0,0,.7)', inset: true },
  { spread: 1, color: 'rgba(0,0,0,.35)', inset: true },
  { y: 1, color: 'rgba(255,226,186,.14)' },
];

/** The box's shadows reach this far. */
const REACH = { x: 86, top: 60, bottom: 122 };

/** A sheet's area round `r`, inside the window. */
export function around(r: Rect, x: number, top: number, bottom: number, v: { w: number; h: number }): Rect {
  const x0 = Math.max(0, Math.floor(r.x - x));
  const y0 = Math.max(0, Math.floor(r.y - top));
  return { x: x0, y: y0, w: Math.min(v.w, Math.ceil(r.x + r.w + x)) - x0, h: Math.min(v.h, Math.ceil(r.y + r.h + bottom)) - y0 };
}

/** The iron box (look.css `.wc-lk-box`) with its window and hood, a sheet of its own: it is heavy and seldom changes. */
export function ironBox(id: string, z: number, b: Rect, title: string | null, v: { w: number; h: number }, glass = 'rgba(14,11,9,.58)'): Sheet {
  return iron(id, z, b, title, around(b, REACH.x, REACH.top, REACH.bottom, v), glass, true);
}
/** One that fills the window, without the glow round it: a sharp rim, and the soft middle in a few px, or it would take the painter half a second. */
export function ironWall(id: string, z: number, b: Rect, title: string, fill: string): Sheet[] {
  const [top, rim] = [60, 28];
  const mid = { x: b.x + rim, y: b.y + top, w: b.w - 2 * rim, h: b.h - top - rim };
  const part = (name: string, area: Rect): Sheet => iron(`${id}-${name}`, z, b, title, area, fill, false);
  return [
    part('top', { ...b, h: top }), part('left', { ...mid, x: b.x, w: rim }), part('right', { ...mid, x: mid.x + mid.w, w: rim }),
    part('low', { ...b, y: mid.y + mid.h, h: rim }), { ...part('mid', mid), res: 1 / 4 },
  ];
}
function iron(id: string, z: number, b: Rect, title: string | null, area: Rect, glass: string, glow: boolean): Sheet {
  const f = new Svg(area);
  const box: BoxStyle = {
    r: 5, border: '#000', fill: [{ deg: 180, stops: [[0, 'rgba(255,255,255,.1)'], [0.3, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.22)']] }, '#2a2622'],
    shadow: [
      { x: 1, y: 1, color: 'rgba(130,116,100,.55)', inset: true },
      { x: -1, y: -1, color: '#110f0e', inset: true },
      ...(!glow ? [] : [{ blur: 46, spread: -8, color: 'rgba(255,170,90,.24)' }, { y: 30, blur: 80, spread: -12, color: 'rgba(0,0,0,.85)' }]),
    ],
  };
  f.box(b, box);
  // The grain (--lk-grain), under the light: a tile of noise.
  const grain = f.def((q) => `<filter id="${q}" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .9 0"/></filter>`);
  const tile = f.def((q) => `<pattern id="${q}" patternUnits="userSpaceOnUse" x="${b.x + 1}" y="${b.y + 1}" width="160" height="160"><rect width="160" height="160" filter="${grain}" opacity=".16"/></pattern>`);
  f.raw(`<path fill-rule="evenodd" fill="${tile}" d="M${b.x + 2} ${b.y + 2}h${b.w - 4}v${b.h - 4}h${4 - b.w}zM${b.x + 8} ${b.y + 8}v${b.h - 16}h${b.w - 16}v${16 - b.h}z"/>`);
  const win = { x: b.x + 8, y: b.y + 8, w: b.w - 16, h: b.h - 16 };
  const { w, h } = { w: win.w - 2, h: win.h - 2 };
  f.box(win, {
    r: 2, border: '#000',
    fill: [
      { rx: w * 0.55, ry: 70, cx: w / 2, cy: 0, stops: [[0, 'rgba(255,207,143,.14)'], [1, 'rgba(255,207,143,0)']] },
      { rx: w * 1.3, ry: h * 0.9, cx: w / 2, cy: h * 0.3, stops: [[0, 'rgba(255,207,143,.08)'], [0.6, 'rgba(255,207,143,.03)'], [0.9, 'rgba(255,207,143,0)']] },
      glass,
    ],
    shadow: [{ spread: 1, color: 'rgba(255,207,143,.1)', inset: true }, { blur: 40, color: 'rgba(0,0,0,.65)', inset: true }],
  });
  for (const [x, y, sx, sy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x, b.y + b.h, 1, -1], [b.x + b.w, b.y + b.h, -1, -1]] as const) f.group(`transform="translate(${x} ${y}) scale(${sx} ${sy})"`, () => bracket(f));
  hood(f, b, title);
  return { id, z, rect: area, svg: f.toString() };
}

function bracket(s: Svg): void {
  const metal = s.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="24" y2="24"><stop offset="0" stop-color="#6f655a"/><stop offset=".75" stop-color="#2a2622"/></linearGradient>`);
  s.raw(`<path d="M0 0H24V7H7V24H0Z" fill="${metal}"/><path d="M0 0H24V1H1V24H0Z" fill="#fff" fill-opacity=".2"/>`);
  s.raw('<circle cx="3.5" cy="3.5" r="2.85" fill="#1a1412"/><circle cx="3.5" cy="3.5" r="1.6" fill="#ffb35c"/><circle cx="3.5" cy="3.5" r="1.15" fill="#fff1d6"/><circle cx="20.5" cy="3.5" r="1.5" fill="#1a1412"/><circle cx="3.5" cy="20.5" r="1.5" fill="#1a1412"/>');
}

/** The plate of a box alone, for one that something lies in up to the frame. */
export function hoodSheet(id: string, z: number, b: Rect, title: string): Sheet & { plate: Rect } {
  const w = width(HOOD, title) + 52;
  const plate = { x: b.x + (b.w - w) / 2, y: b.y, w, h: 27 };
  const s = new Svg({ x: Math.floor(plate.x - 12), y: b.y, w: Math.ceil(w + 24), h: 42 });
  hood(s, b, title);
  return { id, z, rect: s.area, svg: s.toString(), plate };
}

const HOOD: Font = display(14, 0.14);
function hood(s: Svg, b: Rect, title: string | null): void {
  const w = title === null ? 74 : width(HOOD, title) + 52;
  const r = { x: b.x + (b.w - w) / 2, y: b.y, w, h: 27 };
  s.box(r, {
    r: [0, 0, 13, 13],
    fill: [
      { rx: w * 0.34, ry: 27 * 0.7, cx: w * 0.3, cy: 27 * 0.08, stops: [[0, 'rgba(255,247,232,.72)'], [0.4, 'rgba(255,236,206,.22)'], [0.72, 'rgba(255,236,206,0)']] },
      { deg: 104, stops: [[0.58, 'rgba(255,240,220,0)'], [0.62, 'rgba(255,240,220,.16)'], [0.7, 'rgba(255,255,255,0)']] },
      { deg: 180, stops: [[0, '#7d6a58'], [0.3, '#4c3e33'], [0.47, '#2a211b'], [0.53, '#0f0b09'], [0.7, '#1c1612'], [0.92, '#3d3027'], [1, '#574536']] },
    ],
    shadow: [
      { y: 1, color: 'rgba(255,244,226,.85)', inset: true }, { y: -1, color: 'rgba(255,214,170,.35)', inset: true },
      { x: 1, color: 'rgba(255,232,206,.22)', inset: true }, { x: -1, color: 'rgba(255,232,206,.12)', inset: true },
      { spread: 1, color: '#000' }, { y: 3, blur: 10, color: 'rgba(0,0,0,.6)' },
    ],
  });
  for (const x of [r.x + 9, r.x + w - 15]) {
    s.box({ x, y: r.y + 10, w: 6, h: 6 }, { r: 3, fill: [{ rx: 5, ry: 5, cx: 6 * 0.36, cy: 6 * 0.3, stops: [[0.12, '#fff6e4'], [0.26, '#c9a885'], [0.62, '#5a4636'], [1, '#160f0b']] }], shadow: [{ y: 1, color: 'rgba(255,220,180,.25)' }, { spread: 0.5, color: '#000' }] });
  }
  if (title !== null) {
    s.text(r.x + 26, baseline(HOOD, r.y + (27 - 16) / 2 + 2, 14), title, HOOD, { color: '#ffe6bf', shadow: [{ blur: 5, color: 'rgba(255,200,120,.9)' }, { blur: 14, color: 'rgba(255,150,60,.5)' }] });
  } else {
    s.box({ x: r.x + 22, y: r.y + 13, w: 30, h: 2 }, { r: 1, fill: [{ deg: 90, stops: [[0, 'rgba(8,5,3,0)'], [0.18, 'rgba(8,5,3,.85)'], [0.82, 'rgba(8,5,3,.85)'], [1, 'rgba(8,5,3,0)']] }], shadow: [{ y: 1, color: 'rgba(255,226,190,.28)' }] });
  }
}

/** A label with its shortcut letter's fine line under it (`u.wc-sk`). */
export function label(s: Svg, x: number, y: number, text: string, letter: string | undefined, f: Font, style: { color: string; shadow?: Shadow[]; opacity?: number }, on = false): void {
  s.text(x, y, text, f, style);
  const i = letter ? text.toLowerCase().indexOf(letter) : -1;
  if (i < 0) return;
  const from = x + width(f, text.slice(0, i));
  const w = width(f, text[i]!);
  const under = y + Math.round(0.372 * f.size) + 1;
  s.raw(`<rect x="${(from + w * 0.08).toFixed(2)}" y="${under.toFixed(2)}" width="${(w * 0.84).toFixed(2)}" height="1" fill="${on ? LK.skOn : LK.sk}"/>`);
}

export interface Button {
  id: string;
  label: string;
  letter?: string;
  icon?: IconName;
  small?: boolean;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  /** The keyboard's. */
  selected?: boolean;
  /** At least this wide. */
  min?: number;
  /** Its label at its left end (a column of buttons). */
  left?: boolean;
  press?(): void;
}
const buttonFont = (b: Button): Font => display(b.small ? 10.5 : 12, 0.16);
export function buttonWidth(b: Button): number {
  const ic = b.icon ? (b.small ? 13 + 6 : 15 + 8) : 0;
  return Math.max(b.min ?? 0, width(buttonFont(b), b.label) + ic + (b.small ? 22 : 32) + 2);
}
/** A glass button (look-glass.css `.wc-lk-btn`) with its left top corner at `x`, `y`; gives its place. */
export function button(s: Svg, hots: Hot[], x: number, y: number, b: Button, hot: string): Rect {
  const h = b.small ? 28 : 34;
  const f = buttonFont(b);
  const r = { x, y, w: buttonWidth(b), h };
  const lit = !b.disabled && (hot === b.id || !!b.selected);
  const halo = b.danger ? { blur: 18, spread: -4, color: 'rgba(255,70,40,.6)' } : { blur: 16, spread: -4, color: 'rgba(255,150,60,.5)' };
  const color = b.disabled ? LK.glassOff : b.danger ? (lit ? LK.dangerHot : LK.danger) : lit ? LK.glassHot : b.primary ? LK.glassPrimary : LK.glassText;
  s.group(b.disabled ? 'opacity=".62"' : '', () => {
    s.box(r, {
      r: 5,
      border: b.selected && !b.disabled ? 'rgba(255,214,160,.5)' : b.primary && !b.disabled ? `rgba(255,214,160,${lit ? 0.5 : 0.26})` : 'rgba(255,214,160,.16)',
      fill: b.disabled ? GLASS_OFF! : b.primary ? GLASS_PRIMARY! : lit ? GLASS_HOT! : GLASS!,
      shadow: [
        { y: 1, color: b.disabled ? 'rgba(255,236,206,.17)' : lit ? 'rgba(255,240,215,.6)' : 'rgba(255,236,206,.42)', inset: true },
        ...(b.disabled ? [] : [{ y: -1, color: 'rgba(0,0,0,.25)', inset: true }]),
        ...(lit ? [halo] : []),
        { y: 1, blur: 2, color: 'rgba(0,0,0,.45)' },
      ],
    });
    const [ic, gap] = b.icon ? (b.small ? [13, 6] : [15, 8]) : [0, 0];
    const w = ic + gap + width(f, b.label);
    // (14 px on the left and 18 on the right, 10 and 12 in a small one.)
    let at = x + 1 + (b.small ? 10 : 14) + (b.left ? 0 : 1) * Math.max(0, r.w - 2 - (b.small ? 22 : 32) - w) / 2;
    if (b.icon) s.icon(at, y + (h - ic) / 2, ic, b.icon, color, 1.5, lit ? 1 : 0.8);
    at += ic + gap;
    label(s, at, baseline(f, y + (h - f.size) / 2, f.size), b.label, b.disabled ? undefined : b.letter, f, { color, shadow: b.disabled ? [] : lit ? [{ blur: 7, color: b.danger ? 'rgba(255,90,60,.9)' : 'rgba(255,190,110,.75)' }] : [{ y: 1, blur: 1, color: 'rgba(0,0,0,.6)' }] }, lit);
  });
  if (!b.disabled && b.press) hots.push({ id: b.id, rect: r, press: () => b.press!() });
  return r;
}
/** A small glass button of an icon alone (`.is-small.is-icon`). */
export function iconButton(s: Svg, hots: Hot[], x: number, y: number, id: string, icon: IconName, hot: string, press: () => void): void {
  const lit = hot === id;
  const r = { x, y, w: 28, h: 28 };
  s.box(r, { r: 5, border: 'rgba(255,214,160,.16)', fill: lit ? GLASS_HOT! : GLASS!, shadow: [{ y: 1, color: lit ? 'rgba(255,240,215,.6)' : 'rgba(255,236,206,.42)', inset: true }, { y: -1, color: 'rgba(0,0,0,.25)', inset: true }, ...(lit ? [{ blur: 16, spread: -4, color: 'rgba(255,150,60,.5)' }] : []), { y: 1, blur: 2, color: 'rgba(0,0,0,.45)' }] });
  s.icon(x + 7, y + 7, 14, icon, lit ? LK.glassHot : LK.glassText, 1.5, lit ? 1 : 0.8);
  hots.push({ id, rect: r, press });
}
/** Buttons in a row, centred on `cx`. */
export function buttonRow(s: Svg, hots: Hot[], cx: number, y: number, list: Button[], hot: string, gap = 10): void {
  let x = cx - (list.reduce((w, b) => w + buttonWidth(b), 0) + gap * (list.length - 1)) / 2;
  for (const b of list) x += button(s, hots, x, y, b, hot).w + gap;
}

/** The box's Back (`.wc-lk-back`), always in the same place. */
export function backButton(s: Svg, hots: Hot[], box: Rect, hot: string, press: () => void): void {
  const f = display(10.5, 0.2);
  const r = { x: box.x + 17, y: box.y + 16, w: 7 + 13 + 5 + width(f, 'Back') + 12 + 2, h: 27 };
  const lit = hot === 'back';
  s.box(r, { r: 5, border: 'rgba(255,214,160,.16)', fill: lit ? GLASS_HOT! : GLASS!, shadow: [{ y: 1, color: lit ? 'rgba(255,240,215,.6)' : 'rgba(255,236,206,.42)', inset: true }, { y: -1, color: 'rgba(0,0,0,.25)', inset: true }, ...(lit ? [{ blur: 16, spread: -4, color: 'rgba(255,150,60,.5)' }] : []), { y: 1, blur: 2, color: 'rgba(0,0,0,.45)' }] });
  const color = lit ? LK.glassHot : LK.back;
  s.icon(r.x + 8, r.y + 7, 13, 'back', color, 1.8, 0.8);
  s.text(r.x + 8 + 13 + 5, baseline(f, r.y + (27 - 10.5) / 2, 10.5), 'Back', f, { color, shadow: lit ? [{ blur: 7, color: 'rgba(255,190,110,.75)' }] : [{ y: 1, blur: 1, color: 'rgba(0,0,0,.6)' }] });
  hots.push({ id: 'back', rect: r, press });
}

/** One line of text to type in (`.wc-lk-input`), its caret and selection. */
export class Field {
  text = '';
  caret = 0;
  mark = 0;
  constructor(readonly id: string, readonly secret = false, readonly max = 200, readonly placeholder = '') {}
  set(t: string): void {
    this.text = t;
    this.caret = this.mark = t.length;
  }
  private replace(t: string): boolean {
    const [a, b] = [Math.min(this.caret, this.mark), Math.max(this.caret, this.mark)];
    const next = this.text.slice(0, a) + t + this.text.slice(b);
    if (next.length > this.max) return true;
    this.text = next;
    this.caret = this.mark = a + t.length;
    return true;
  }
  /** True when the key was the field's. */
  key(name: string, text: string): boolean {
    // Several lines go together, as in the input line; in a password nothing comes between them.
    if (name === 'Paste') text = text.replace(/[\r\n]+$/, '').replace(/[\r\n]+/g, this.secret ? '' : ' ').slice(0, Math.max(0, this.max - this.text.length + Math.abs(this.caret - this.mark)));
    const shift = name.includes('Shift+');
    const ctrl = name.includes('Ctrl+');
    const to = (at: number): true => {
      this.caret = Math.max(0, Math.min(this.text.length, at));
      if (!shift) this.mark = this.caret;
      return true;
    };
    const cut = (from: number): boolean => {
      if (this.caret === this.mark) this.mark = Math.max(0, Math.min(this.text.length, from));
      return this.replace('');
    };
    switch (name.split('+').pop()) {
      case 'ArrowLeft':
        return to(this.caret - 1);
      case 'ArrowRight':
        return to(this.caret + 1);
      case 'Home':
        return to(0);
      case 'End':
        return to(this.text.length);
      case 'Backspace':
        return cut(ctrl ? 0 : this.caret - 1);
      case 'Delete':
        return cut(this.caret + 1);
      case 'A':
        if (ctrl) return (this.mark = 0), (this.caret = this.text.length), true;
        break;
      case 'U':
        if (ctrl) return (this.mark = 0), (this.caret = this.text.length), this.replace('');
        break;
    }
    // eslint-disable-next-line no-control-regex
    const typed = text.replace(/[\u0000-\u001f\u007f]/g, '');
    return typed ? this.replace(typed) : false;
  }
  private shown(): string {
    return this.secret ? '•'.repeat(this.text.length) : this.text;
  }
  /** Draws it with its label over it; the field itself stands 17 px under `y`. */
  draw(s: Svg, hots: Hot[], r: Rect, focus: boolean, press: () => void, f: Font = serif(17, false)): void {
    s.box(r, {
      r: 5, fill: ['rgba(6,5,4,.42)'], border: focus ? 'rgba(233,196,124,.55)' : 'rgba(255,214,160,.12)',
      shadow: [...WELL_IN, ...(focus ? [{ spread: 3, color: 'rgba(233,196,124,.14)' }] : [])],
    });
    const text = this.shown();
    const x = (i: number): number => width(f, text.slice(0, i));
    const room = r.w - 26;
    const off = Math.max(0, x(this.caret) - room);
    const y = baseline(f, r.y + (r.h - f.size) / 2, f.size);
    s.clip({ x: r.x + 12, y: r.y + 1, w: room + 3, h: r.h - 2 }, () => {
      const left = r.x + 13 - off;
      if (focus && this.caret !== this.mark) {
        const [a, b] = [Math.min(this.caret, this.mark), Math.max(this.caret, this.mark)];
        s.box({ x: left + x(a), y: r.y + 7, w: x(b) - x(a), h: r.h - 14 }, { fill: ['rgba(233,196,124,.35)'] });
      }
      if (text) s.text(left, y, text, f, { color: LK.text });
      else if (this.placeholder) s.text(left, y, this.placeholder, { ...f, italic: true }, { color: LK.faint });
      if (focus) s.box({ x: left + x(this.caret), y: r.y + (r.h - 20) / 2, w: 1, h: 20 }, { fill: [LK.accent] });
    });
    hots.push({
      id: this.id, rect: r, cursor: 'text',
      press: (px, _y, clicks) => {
        press();
        if (clicks > 1) return void ((this.mark = 0), (this.caret = this.text.length));
        const at = px - (r.x + 13 - off);
        let i = 0;
        while (i < text.length && x(i + 1) - (x(i + 1) - x(i)) / 2 < at) i++;
        this.caret = this.mark = i;
      },
    });
  }
}
export const LABEL: Font = display(10, 0.22);
/** `.wc-lk-rule` in a page: a fine line. */
export const rule = (s: Svg, x: number, y: number, w: number): Svg => s.raw(`<rect x="${x}" y="${y}" width="${w}" height="1" fill="${LK.rule}"/>`);
