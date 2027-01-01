// The bar's popups (src/menubar/popup.ts, src/chrome/popups/controls.tsx):
// a small panel over the bar with rows and controls. The numbers are em of
// the popup's own font, as in menubar.css and popups.css.
//
// A popup is worked out twice: first for its height, for it stands on the
// bar, then in its place. The controls make themselves known as they are
// drawn, in the order of Tab.

import { CLOSE_X } from '../../../src/menubar/icons';
import { besidePlace } from '../../../src/menubar/popup';
import type { SettingsStore } from '../../../src/settings/store';
import { isLight, mix } from '../../../src/theme/color';
import { type SurfaceColors, surfaceColors } from '../../../src/theme/surface';
import { type Bar, type BarButton, shadows, webFont, webMono } from './bar';
import { parseColor } from './color';
import { type Font, type Rect, Svg, baseline, fit, width, wrap } from './svg';
import type { Hot, Page, Sheet, Ui, View } from './ui';

const LINE = 1.23;
const LIST_ROWS = 12;
/** What a popup keeps from the bar and the window's edge. */
const GAP = 6;
const MARGIN = 4;

export const alpha = (hex: string, a: number): string => {
  const [r, g, b] = parseColor(hex);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
};

interface Control {
  id: string;
  rect: Rect;
  press(x: number, y: number): void;
  /** True when it took the key. */
  key?: ((name: string, text: string) => boolean) | undefined;
  /** A row shows the keys' place by its wash, not by a ring. */
  plain?: boolean | undefined;
}
export interface Option<T> {
  value: T;
  label: string;
  swatch?: string;
  /** The label in this family (ui/svg.ts `MONO`). */
  family?: string;
}
interface List {
  id: string;
  options: Option<unknown>[];
  at: number;
  active: number;
  from: number;
  pick(i: number): void;
}

/** A small panel of a control's own, under it or over it: a colour picker. */
export interface Float {
  /** The control it belongs to. What is pressed in it has ids that begin with it. */
  readonly id: string;
  draw(p: Pen): void;
  /** Its width in em. */
  readonly wide: number;
  /** True when it took the key. */
  key(name: string, text: string): boolean;
}

/** What a popup's content is drawn with. */
export class Pen {
  readonly controls: Control[] = [];
  readonly hots: Hot[] = [];
  /** Sheets over the popup's own: pictures, which are not painted again for a hovered button. */
  readonly over: Sheet[] = [];
  /** What shows of a body that scrolls. */
  view: Rect | null = null;
  /** The button of the list or the panel that is open. */
  listAt: Rect | null = null;
  /** The next free place. */
  y: number;
  constructor(public s: Svg, readonly p: Popup, readonly at: Rect, readonly em: number, readonly sf: SurfaceColors, readonly light: boolean) {
    this.y = at.y;
  }
  e = (n: number): number => n * this.em;
  font = (k = 1, track = 0, bold = false): Font => webMono(this.em * k, bold, track);
  hot = (id: string): boolean => this.p.ui.hot === id;
  /** Text in a line of height `h` from `y`. */
  text(x: number, y: number, h: number, text: string, color: string, o: { k?: number; track?: number; anchor?: 'start' | 'middle' | 'end'; max?: number; family?: string | undefined } = {}): number {
    const f = o.family ? { family: o.family, size: this.em * (o.k ?? 1) } : this.font(o.k, o.track);
    const t = o.max === undefined ? text : fit(f, text, o.max);
    this.s.text(x, baseline(f, y, h), t, f, { color, anchor: o.anchor ?? 'start' });
    return width(f, t);
  }
  /** Pictures over `r`, no further than what shows. */
  pictures(id: string, r: Rect, draw: (s: Svg) => void): void {
    const v = this.view ?? r;
    const [y0, y1] = [Math.max(r.y, v.y), Math.min(r.y + r.h, v.y + v.h)];
    if (y1 <= y0) return;
    const s = new Svg({ ...r, y: y0, h: y1 - y0 });
    draw(s);
    this.over.push({ id, z: 31, rect: s.area, svg: s.toString() });
  }
  control(c: Control, more: Partial<Hot> = {}): void {
    this.controls.push(c);
    this.hots.push({
      id: c.id, rect: c.rect, ...more,
      press: (x, y) => {
        this.p.pressed(c.id);
        c.press(x, y);
        this.p.ui.changed();
      },
    });
  }
  /** The keys' place, once a key has been used. */
  ring(id: string, r: Rect, d = 0): void {
    if (this.p.ringed(id)) this.s.box({ x: r.x - 1 - d, y: r.y - 1 - d, w: r.w + 2 + 2 * d, h: r.h + 2 + 2 * d }, { r: 3 + d, border: this.sf.focus });
  }
  rule(y: number): void {
    this.s.box({ x: this.at.x, y, w: this.at.w, h: 1 }, { fill: [this.sf.line] });
  }

  // ------------------------------------------------------------- controls

  /** The groove and knob; `x` is its right end. */
  switch(x: number, mid: number, on: boolean, hot = false): Rect {
    const { e, sf } = this;
    const r = { x: x - e(2), y: mid - e(1.077) / 2, w: e(2), h: e(1.077) };
    this.s.box(r, { r: e(0.54), border: hot ? sf.borderHot : on ? sf.onTrack : sf.border, fill: [on ? sf.onTrack : sf.field] });
    const d = e(0.615);
    this.s.box({ x: r.x + 1 + e(on ? 1.077 : 0.154), y: r.y + 1 + e(0.154), w: d, h: d }, { r: d / 2, fill: [on ? sf.onKnob : sf.off] });
    return r;
  }
  toggle(id: string, x: number, mid: number, on: boolean, set: (on: boolean) => void): void {
    const r = this.switch(x, mid, on, this.hot(id));
    this.control({ id, rect: r, press: () => set(!on) });
    this.ring(id, r);
  }

  /** The control being drawn stands under its name, in a row so wide, px; 0: beside it. */
  private spread = 0;
  /** What a row's control takes from its right end and from its middle down, px. It is drawn on nothing for it. */
  private sizeOf(ctl: (x: number, mid: number) => void): { w: number; under: number } {
    const own = { s: this.s, listAt: this.listAt, y: this.y };
    const [c, h, o] = [this.controls.length, this.hots.length, this.over.length];
    this.s = new Svg(own.s.area);
    ctl(0, 0);
    const all = [...this.controls.splice(c), ...this.hots.splice(h)].map((q) => q.rect);
    this.over.length = o;
    Object.assign(this, own);
    return { w: -Math.min(0, ...all.map((r) => r.x)), under: Math.max(0, ...all.map((r) => r.y + r.h)) };
  }
  /** Draws it under its name: a row of buttons over all of the width, the rest at the right. */
  private beneath(ctl: (x: number, mid: number) => void, right: number, mid: number, room: number): void {
    this.spread = room;
    ctl(right, mid);
    this.spread = 0;
  }

  /** How wide a segmented control is. */
  segments(options: readonly { label: string }[]): number {
    return options.reduce((w, o, i) => w + width(this.font(), o.label) + 2 * this.e(0.77) + (i ? 1 : 0), 2);
  }
  segmented<T>(id: string, x: number, mid: number, options: readonly Option<T>[], value: T, set: (v: T) => void, whole = 0): void {
    const { e, sf } = this;
    const f = this.font();
    // `whole`: as wide as that, shared alike. Under its name (`spread`) it has the row's width too, and each what its word
    // needs: with less air about them, then in smaller letters, where that is narrow.
    const names = options.map((o) => width(f, o.label));
    const [sum, n] = [names.reduce((q, w) => q + w, 0), options.length];
    const to = this.spread - 1 - n;
    const air = this.spread ? Math.max(e(0.3), (to - sum) / (2 * n)) : e(0.77);
    const k = this.spread ? Math.min(1, (to - 2 * n * air) / sum) : 1;
    const wide = names.map((w, i) => (whole ? (whole - 2) / n : w * k + 2 * air + (i ? 1 : 0)));
    const h = e(1.69);
    const r = { x: x - wide.reduce((a, b) => a + b, 0) - 2, y: mid - h / 2 - 1, w: wide.reduce((a, b) => a + b, 0) + 2, h: h + 2 };
    const at = options.findIndex((o) => o.value === value);
    this.s.clip(r, () => {
      let sx = r.x + 1;
      options.forEach((o, i) => {
        const cell = { x: sx, y: r.y + 1, w: wide[i]!, h };
        const hot = this.hot(`${id}-${i}`);
        if (i === at || hot) this.s.box(cell, { fill: [i === at ? sf.raised : sf.hover] });
        if (i) this.s.box({ ...cell, w: 1 }, { fill: [sf.border] });
        const pad = whole ? (cell.w - names[i]!) / 2 : (i ? 1 : 0) + air;
        this.text(cell.x + pad, cell.y, h, o.label, i === at ? sf.hot : hot ? sf.fg : sf.dim, { k });
        sx += wide[i]!;
      });
    }, 3);
    this.s.box(r, { r: 3, border: sf.border });
    const step = (d: number): true => (set(options[(Math.max(0, at) + d + options.length) % options.length]!.value), true);
    this.controls.push({ id, rect: r, press: () => step(1), key: (n) => (n === 'ArrowLeft' ? step(-1) : n === 'ArrowRight' ? step(1) : false) });
    let sx = r.x + 1;
    options.forEach((o, i) => {
      this.hots.push({ id: `${id}-${i}`, rect: { x: sx, y: r.y, w: wide[i]!, h: r.h }, press: () => (this.p.pressed(id), set(o.value), this.p.ui.changed()) });
      sx += wide[i]!;
    });
    this.ring(id, r);
  }

  slider(id: string, x: number, mid: number, value: number, min: number, max: number, unit: string, set: (v: number) => void, by = 1): void {
    const { e, sf } = this;
    this.text(x, mid - e(1), e(2), `${value} ${unit}`, sf.fg, { anchor: 'end' });
    const r = { x: x - e(3.38) - e(0.615) - e(11.54), y: mid - e(1.077) / 2, w: e(11.54), h: e(1.077) };
    const t = (Math.max(min, Math.min(max, value)) - min) / (max - min);
    this.s.box({ x: r.x, y: mid - 1, w: r.w, h: 2 }, { r: 1, fill: [sf.border] });
    this.s.box({ x: r.x, y: mid - 1, w: r.w * t, h: 2 }, { r: 1, fill: [sf.dim] });
    const d = e(0.846);
    const thumb = { x: r.x + r.w * t - d / 2, y: mid - d / 2, w: d, h: d };
    const lit = this.hot(id) || this.p.held;
    this.s.box(thumb, { r: d / 2, fill: [lit ? sf.hot : sf.fg], ...(this.p.ringed(id) ? { shadow: [{ spread: 2, color: sf.bg }, { spread: 3, color: sf.focus }] } : {}) });
    // (While it is held this is still the control that was pressed.)
    let now = value;
    const to = (v: number): true => {
      const n = Math.max(min, Math.min(max, min + Math.round((v - min) / by) * by));
      if (n !== now) set((now = n));
      return true;
    };
    const from = (px: number): void => void to(min + ((px - r.x) / r.w) * (max - min));
    const big = Math.max(by, Math.round((max - min) / 10));
    const keys: Record<string, number> = { ArrowLeft: value - by, ArrowDown: value - by, ArrowRight: value + by, ArrowUp: value + by, PageDown: value - big, PageUp: value + big, Home: min, End: max };
    this.control(
      { id, rect: r, press: (px) => (this.p.hold(true), from(px)), key: (n) => (n in keys ? to(keys[n]!) : false) },
      { drag: (px) => (from(px), this.p.ui.changed()), release: () => this.p.hold(false) },
    );
  }

  swatch(x: number, mid: number, color: string): void {
    const d = this.e(0.923);
    const r = { x, y: mid - d / 2, w: d, h: d };
    if (color === 'transparent') {
      // The checkerboard of image editors.
      this.s.clip(r, () => {
        this.s.box(r, { fill: [this.sf.field] });
        for (let i = 0; i < 25; i++) if (i % 2 === 0) this.s.box({ x: r.x + (i % 5) * 3, y: r.y + Math.floor(i / 5) * 3, w: 3, h: 3 }, { fill: [this.sf.off] });
      }, 2);
    }
    this.s.box(r, { r: 2, border: alpha(this.sf.hot, 0.18), ...(color === 'transparent' ? {} : { fill: [color] }) });
  }

  dropdown<T>(id: string, x: number, mid: number, options: Option<T>[], value: T, set: (v: T) => void, wide = 14.6): void {
    const { e, sf, p } = this;
    const r = { x: x - e(wide), y: mid - e(1.846) / 2, w: e(wide), h: e(1.846) };
    const at = options.findIndex((o) => o.value === value);
    const open = p.list?.id === id;
    if (open) this.listAt = r;
    this.s.box(r, { r: 3, border: open || this.hot(id) ? sf.borderHot : sf.border, fill: [sf.field] });
    let tx = r.x + 1 + e(0.615);
    const cur = options[at];
    if (cur?.swatch) {
      this.swatch(tx, mid, cur.swatch);
      tx += e(0.923 + 0.615);
    }
    const chev = e(0.77);
    const cx = r.x + r.w - 1 - e(0.615) - chev;
    this.text(tx, r.y, r.h, cur?.label ?? String(value), sf.fg, { max: cx - e(0.615) - tx, family: cur?.family });
    this.s.drawing(cx, mid - chev / 2, chev, 10, '<path d="M2 3.5l3 3 3-3"/>', sf.icon, 1.6);
    const show = (): void => {
      p.list = open ? null : { id, options, at, active: Math.max(0, at), from: Math.max(0, Math.min(at - 5, options.length - LIST_ROWS)), pick: (i) => options[i]!.value !== value && set(options[i]!.value) };
    };
    this.control({ id, rect: r, press: show, key: (n) => ((n === 'ArrowDown' || n === 'ArrowUp') && !open ? (show(), true) : false) });
    this.ring(id, r);
  }

  buttonWidth(label: string, pad = 0.69): number {
    return width(this.font(), label) + 2 * this.e(pad) + 2;
  }
  /** A small bordered button with its right end at `x`; gives its left. `h` and `pad` in em; `wide` in px. */
  button(id: string, x: number, y: number, label: string, press: () => void, o: { h?: number; pad?: number; keyName?: string; danger?: boolean; wide?: number; off?: boolean } = {}): number {
    const { e, sf } = this;
    const { h = 1.69, pad = 0.69, keyName, danger, off } = o;
    const f = this.font();
    const kw = keyName ? e(0.46) + width(f, keyName) : 0;
    const need = width(f, label) + kw + 2 * e(pad) + 2;
    const w = Math.max(need, o.wide ?? 0);
    const r = { x: x - w, y, w, h: e(h) };
    const hot = !off && this.hot(id);
    this.s.box(r, { r: 3, border: danger ? (hot ? sf.danger : sf.dangerBorder) : hot ? sf.borderHot : sf.border, ...(hot ? { fill: [danger ? sf.dangerHover : sf.hover] } : {}) });
    this.text(r.x + 1 + e(pad) + (w - need) / 2, y, r.h, label, off ? sf.off : danger ? sf.danger : hot ? sf.hot : sf.dim);
    if (keyName) this.text(r.x + w - 1 - e(pad), y, r.h, keyName, danger ? sf.dangerBorder : sf.faint, { anchor: 'end' });
    if (off) return r.x;
    this.control({ id, rect: r, press });
    this.ring(id, r);
    return r.x;
  }

  // ----------------------------------------------------------------- rows

  /** `.wc-pop-row`: a wide row that is pressed; `draw` gets the row and whether it is lit. */
  row(id: string, press: () => void, draw: (r: Rect) => void, h = 2): void {
    const r = { x: this.at.x, y: this.y, w: this.at.w, h: this.e(h) };
    if (this.hot(id) || this.p.ringed(id)) this.s.box(r, { fill: [this.sf.hover] });
    this.control({ id, rect: r, press, plain: true });
    draw(r);
    this.y += r.h;
  }
  /** A small heading (`.wc-pop-sub`). */
  sub(text: string, top = 0.73): void {
    const k = 0.846;
    this.text(this.at.x + this.e(1.09 * k), this.y + this.e(top * k), this.e(LINE * k), text.toUpperCase(), this.sf.faint, { k, track: 0.06 });
    this.y += this.e((top + 0.27 + LINE) * k);
  }
  /** A hairline between a list and what follows it (`.wc-ck-sep`). */
  sep(): void {
    this.y += this.e(0.31);
    this.rule(this.y);
    this.y += 1 + this.e(0.31);
  }
  /**
   * A row of a pane's own settings: label and help in the middle of its
   * height, the control, `cw` px wide, right of them. A row of buttons that the
   * label does not fit beside goes under it. `wrap`: all that leaves the label less than 9 em does.
   */
  line(label: string, cw: number, ctl: (x: number, mid: number) => void, o: { help?: string; wrap?: boolean; dim?: boolean } = {}): void {
    const { e, sf, at } = this;
    const [x, right, gap, k] = [at.x + e(1.077), at.x + at.w - e(1.077), e(0.92), 0.846];
    const under = cw > right - x - gap - (o.wrap ? e(9.1) : cw > e(4) ? width(this.font(), label) : 0);
    const max = under ? right - x : right - x - cw - gap;
    const pad = o.wrap ? e(0.2) : 0;
    const names = wrap(this.font(), label, max);
    const help = o.help ? wrap(this.font(k), o.help, max) : [];
    const text = e(LINE) * names.length + (help.length ? 2 + e(1.27 * k) * help.length : 0);
    const ch = e(1.69) + 2;
    const high = under ? text + e(0.3) + ch : Math.max(text, e(1.077));
    const h = Math.max(e(2.46), high) + 2 * pad;
    let y = this.y + (h - high) / 2 + (under ? 0 : (high - text) / 2);
    for (const l of names) {
      this.text(x, y, e(LINE), l, o.dim ? sf.off : mix(sf.dim, sf.fg, 0.3));
      y += e(LINE);
    }
    y += 2;
    for (const l of help) {
      this.text(x, y, e(1.27 * k), l, o.dim ? mix(sf.off, sf.bg, 0.3) : sf.faint, { k });
      y += e(1.27 * k);
    }
    const mid = under ? this.y + (h + high) / 2 - ch / 2 : this.y + h / 2;
    const draw = (): void => (under ? this.beneath(ctl, right, mid, right - x) : ctl(right, mid));
    if (o.dim) this.s.group('opacity="0.55"', draw);
    else draw();
    this.y += h;
  }
  /**
   * A setting's row (`.wc-ck-row`): label and help on the left, the control's right end and middle to `ctl`. A control
   * that the label does not fit beside goes under it.
   */
  setting(label: string, ctl: (x: number, mid: number) => void, o: { help?: string; helpColor?: string; high?: number; from?: number; wide?: number } = {}): void {
    const { e, sf } = this;
    const x = (o.from ?? this.at.x) + e(1.077);
    const right = (o.from ?? this.at.x) + (o.wide ?? this.at.w) - e(1.077);
    const [room, gap, k] = [right - x, e(0.92), 0.846];
    const name = (y: number, h: number): void => void this.text(x, y, h, label, mix(sf.dim, sf.fg, 0.3), { max: room });
    const help = (y: number, lines: readonly string[]): number => {
      for (const l of lines) {
        this.text(x, y, e(1.27 * k), l, o.helpColor ?? sf.faint, { k });
        y += e(1.27 * k);
      }
      return y;
    };
    const said = (w: number): string[] => (o.help ? wrap(this.font(k), o.help, w, true) : []);
    const { w, under } = this.sizeOf(ctl);
    if (width(this.font(), label) + gap + w > room + 0.5) {
      const top = this.y + e(0.46);
      name(top, e(LINE));
      const ch = Math.max(e(1.69) + 2, 2 * under);
      const mid = top + e(LINE + 0.31) + ch / 2;
      this.beneath(ctl, right, mid, room);
      const end = Math.max(mid + ch / 2, mid + under);
      this.y = (o.help ? help(end + e(0.2), said(room)) : end) + e(0.46);
      return;
    }
    if (o.help === undefined) {
      const h = e(2.46);
      name(this.y, h);
      ctl(right, this.y + h / 2);
      this.y += h;
      return;
    }
    // Top-aligned, with help under the name: beside the control, or under it too where that saves a line.
    const top = this.y + e(0.54);
    const mid = top + e(1.846) / 2;
    name(top + e(0.3), e(LINE));
    const [beside, over] = [said(room - w - gap), said(room)];
    const long = !o.high && over.length < beside.length;
    const hy = Math.max(top + e(0.3 + LINE) + 2, long ? mid + under + e(0.1) : 0);
    const end = help(hy, long ? over : beside);
    ctl(right, mid);
    this.y = Math.max(end, top + e(o.high ?? 1.846)) + e(0.54);
  }
  /** Switches beside each other, as many in a row as have air between them, in columns. */
  switches(all: readonly { label: string; id: string; on: boolean; set(on: boolean): void }[]): void {
    const { e, at } = this;
    const own = all.map((q) => width(this.font(), q.label) + e(0.92 + 2));
    const [room, air] = [at.w - 2 * e(1.077), e(2)];
    const row = (of: typeof all, wide: readonly number[], gap: number): void => {
      const { y } = this;
      let x = at.x;
      of.forEach((q, i) => {
        this.y = y;
        this.setting(q.label, (r, m) => this.toggle(q.id, r, m, q.on, q.set), { from: x, wide: wide[i]! + 2 * e(1.077) });
        x += wide[i]! + gap;
      });
    };
    const more = (room - own.reduce((w, v) => w + v, 0)) / (all.length - 1);
    const half = (room - air) / 2;
    if (all.length > 2 && more >= air) row(all, own, more);
    else if (own.every((w) => w <= half)) for (let i = 0; i < all.length; i += 2) row(all.slice(i, i + 2), [half, half], air);
    else for (const q of all) row([q], [room], 0);
  }
}

export abstract class Popup implements Page {
  abstract readonly id: BarButton | 'dock' | 'gear' | 'test';
  protected abstract readonly wide: number;
  /** In the head, with the cross; none: no head. */
  protected readonly title: string | null = null;
  protected readonly headRule: boolean = true;
  /** What it was opened from, when that is no button of the bar. */
  protected get by(): Rect | null {
    return null;
  }
  /** The pane it stands beside, and the game text, px; `row`: a row's height. */
  protected beside(): { pane: Rect; game: Rect; row: number } | null {
    return null;
  }
  list: List | null = null;
  float: Float | null = null;
  held = false;
  protected at = '';
  private keys = false;
  private controls: Control[] = [];
  private top = 0;
  /** The body is never lower than this, px: what it shows may be shorter for a while. */
  protected least = 0;
  /** How high it is with all that it shows now, px. */
  private allPx = 0;
  /** What shows of the body, and the first control in it. */
  private seen: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private first = 0;
  /** While a slider is held, the popup stays as it is. */
  private kept: { em: number; bottom: number; left: number } | null = null;

  constructor(readonly ui: Ui, protected readonly bar: Pick<Bar, 'hots' | 'anchor'>, protected readonly store: SettingsStore) {}

  /** Draws under `p.y` and leaves it at the end. */
  protected abstract body(p: Pen): void;
  /** Stays while the body scrolls: the tabs. */
  protected fixed(_p: Pen): void {}
  /** A key nobody took; true when it is done. */
  protected other(_name: string, _text: string): boolean {
    return false;
  }

  close(): void {
    this.ui.pop(this);
  }
  ringed(id: string): boolean {
    return this.keys && this.at === id;
  }
  pressed(id: string): void {
    if (this.list && this.list.id !== id) this.list = null;
    if (this.float && !id.startsWith(this.float.id)) this.float = null;
    this.at = id;
    this.keys = false;
  }
  /** The body from its start again. */
  toTop(): void {
    this.top = 0;
  }
  focusOn(id: string): void {
    this.at = id;
  }
  hold(on: boolean): void {
    this.held = on;
    if (!on) this.kept = null;
    this.ui.changed();
  }

  draw(v: View): { sheets: Sheet[]; hots: Hot[] } {
    const settings = this.store.get();
    const sf = surfaceColors(settings.appearance.bg);
    const light = isLight(settings.appearance.bg);
    const { by } = this;
    const near = this.beside();
    const a = this.id === 'dock' || this.id === 'gear' || this.id === 'test' ? { left: 0, top: v.h, right: v.w } : this.bar.anchor(this.id);
    const now = { em: webFont(settings, v.dpr) * 0.867, bottom: a.top - GAP, left: Math.min(a.right, v.w) };
    const k = this.held ? (this.kept ??= now) : now;
    const em = k.em;
    const w = Math.min(this.wide * em, v.w - 2 * MARGIN);
    const icon = Math.min(k.left - w, a.left);
    let x = Math.round(Math.max(MARGIN, Math.min(by ? by.x + by.w / 2 - w / 2 : icon, v.w - w - MARGIN)));
    const pen = (at: Rect): Pen => new Pen(new Svg(at), this, at, em, sf, light);
    const at = { x: x + 1, y: 0, w: w - 2, h: 0 };
    const [top, body] = [pen(at), pen(at)];
    this.head(top);
    this.fixed(top);
    this.body(body);
    const own = (this.allPx = top.y + body.y + 2);
    const whole = Math.max(own, top.y + this.least + 2);
    // Beside a pane's button: under it, or over it where there is more room (popup.ts `placeNear`).
    const [below, above] = by ? [v.h - by.y - by.h - GAP - MARGIN, by.y - GAP - MARGIN] : [0, k.bottom - MARGIN];
    const down = !!by && (whole <= below || below >= above);
    let h = Math.min(whole, Math.max(60, down ? below : above));
    let y = Math.round(down ? by.y + by.h + GAP : Math.max(MARGIN, (by ? by.y - GAP : k.bottom) - h));
    if (near) {
      const box = (r: Rect) => ({ left: r.x, top: r.y, right: r.x + r.w, bottom: r.y + r.h });
      const to = besidePlace(box(near.pane), box(near.game), w, whole, v.w, v.h, near.row);
      x = to.left;
      y = to.top;
      h = Math.min(whole, to.maxHeight ?? whole);
    }
    const inner = { ...at, x: x + 1 };
    this.top = Math.max(0, Math.min(this.top, own - h));

    // The panel is a sheet of its own: its shadow takes most of the painting, and only what is on it changes.
    const back = new Svg({ x: x - 40, y: y - 30, w: w + 80, h: h + 74 }, v.dpr);
    const panel = { x, y, w, h };
    const s = new Svg(panel, v.dpr);
    back.box(panel, { r: 5, border: sf.border, fill: [sf.bg], shadow: shadows(sf.shadow) });
    const head = new Pen(s, this, { ...inner, y: y + 1 }, em, sf, light);
    this.head(head);
    this.fixed(head);
    const view = { x: x + 1, y: head.y, w: w - 2, h: y + h - 1 - head.y };
    const p = new Pen(s, this, { ...inner, y: head.y - this.top }, em, sf, light);
    p.view = view;
    if (own > h) {
      s.clip(view, () => this.body(p));
      const bar = Math.max(24, (view.h * view.h) / body.y);
      s.box({ x: x + w - 6, y: view.y + ((view.h - bar) * this.top) / (own - h), w: 4, h: bar }, { r: 2, fill: [sf.border] });
    } else this.body(p);
    this.controls = [...head.controls, ...p.controls];
    this.first = head.controls.length;
    this.seen = view;
    // What is scrolled away is not pressed.
    const cut = p.hots.flatMap((q) => {
      const y0 = Math.max(q.rect.y, view.y);
      const y1 = Math.min(q.rect.y + q.rect.h, view.y + view.h);
      return y1 > y0 ? [{ ...q, rect: { ...q.rect, y: y0, h: y1 - y0 } }] : [];
    });
    const wheel: Hot = { id: 'popup', rect: panel, press: () => void ((this.list = this.float = null), this.ui.changed()), cursor: 'default', wheel: (n) => ((this.top += n * em), (this.float = null), this.ui.changed()) };
    const sheets: Sheet[] = [{ id: 'popup-back', z: 29, rect: back.area, svg: back.toString() }, { id: 'popup', z: 30, rect: s.area, svg: s.toString() }, ...p.over];
    const hots = [...this.bar.hots, wheel, ...head.hots, ...cut];
    if (this.list && p.listAt) this.drop(p.listAt, em, sf, light, v, sheets, hots);
    if (this.float && p.listAt) this.hang(p.listAt, em, sf, light, v, sheets, hots);
    return { sheets, hots };
  }

  private head(p: Pen): void {
    if (this.title === null) return;
    const { e, sf, at } = p;
    const h = e(2.3);
    const k = 0.846;
    p.text(at.x + e(0.92), p.y, h, this.title.toUpperCase(), sf.dim, { k, track: 0.08 });
    const d = e(1.7);
    const r = { x: at.x + at.w - e(0.46) - d, y: p.y + (h - d) / 2, w: d, h: d };
    if (p.hot('close')) p.s.box(r, { r: 3, fill: [sf.hover] });
    const c = e(0.846);
    p.s.drawing(r.x + (d - c) / 2, r.y + (d - c) / 2, c, 12, `<path d="${CLOSE_X}"/>`, p.hot('close') ? sf.hot : sf.icon, 1.8);
    p.control({ id: 'close', rect: r, press: () => this.close() });
    p.ring('close', r);
    p.y += h;
    if (this.headRule) p.rule(p.y++);
  }

  /** The open list of a dropdown: under its button, or over it. */
  private drop(b: Rect, em: number, sf: SurfaceColors, light: boolean, v: View, sheets: Sheet[], hots: Hot[]): void {
    const l = this.list!;
    const row = 1.846 * em;
    const pad = 0.23 * em + 1;
    const below = v.h - (b.y + b.h) - 6;
    const above = b.y - 6;
    const want = Math.min(l.options.length, LIST_ROWS) * row + 2 * pad;
    const down = want <= below || below >= above;
    const n = Math.max(1, Math.min(l.options.length, LIST_ROWS, Math.floor(((down ? below : above) - 2 * pad) / row)));
    const h = n * row + 2 * pad;
    const at = { x: Math.round(b.x), y: Math.round(down ? b.y + b.h + 2 : b.y - 2 - h), w: Math.round(b.w), h };
    l.from = Math.max(0, Math.min(l.from, l.options.length - n));
    if (l.active < l.from) l.from = l.active;
    if (l.active >= l.from + n) l.from = l.active - n + 1;
    const s = new Svg({ x: at.x - 40, y: at.y - 30, w: at.w + 80, h: at.h + 74 }, v.dpr);
    s.box(at, { r: 3, border: mix(sf.border, sf.borderHot, 0.3), fill: [sf.bg], shadow: shadows(sf.shadow) });
    const p = new Pen(s, this, at, em, sf, light);
    hots.push({
      id: 'list', rect: at, press: () => {}, cursor: 'default',
      wheel: (d) => {
        l.from = Math.max(0, Math.min(l.options.length - n, l.from + d));
        l.active = Math.max(l.from, Math.min(l.from + n - 1, l.active));
        this.ui.changed();
      },
    });
    for (let k = 0; k < n; k++) {
      const i = l.from + k;
      const o = l.options[i]!;
      const r = { x: at.x + 1, y: at.y + pad + k * row, w: at.w - 2, h: row };
      if (i === l.active) s.box(r, { fill: [sf.hover] });
      let x = r.x + 0.615 * em;
      if (o.swatch) {
        p.swatch(x, r.y + row / 2, o.swatch);
        x += (0.923 + 0.615) * em;
      }
      p.text(x, r.y, row, o.label, i === l.active || i === l.at ? sf.hot : sf.fg, { max: r.x + r.w - 0.615 * em - x, family: o.family });
      hots.push({ id: `list-${i}`, rect: r, over: (on) => on && (l.active = i), press: () => this.pick(i) });
    }
    if (n < l.options.length) {
      const track = h - 4;
      const bar = (track * n) / l.options.length;
      s.box({ x: at.x + at.w - 6, y: at.y + 2 + ((track - bar) * l.from) / (l.options.length - n), w: 4, h: bar }, { r: 2, fill: [sf.border] });
    }
    sheets.push({ id: 'popup-list', z: 35, rect: s.area, svg: s.toString() });
  }
  /** The panel of a control: under it, or over it. */
  private hang(b: Rect, em: number, sf: SurfaceColors, light: boolean, v: View, sheets: Sheet[], hots: Hot[]): void {
    const f = this.float!;
    const [pad, w] = [0.62 * em + 1, f.wide * em + 2 * (0.62 * em + 1)];
    const x = Math.round(Math.max(MARGIN, Math.min(b.x, v.w - w - MARGIN)));
    const pen = (s: Svg, y: number): Pen => new Pen(s, this, { x: x + pad, y: y + pad, w: w - 2 * pad, h: 0 }, em, sf, light);
    const dry = pen(new Svg({ x, y: 0, w, h: 1 }), 0);
    f.draw(dry);
    const h = dry.y + pad;
    const [below, above] = [v.h - (b.y + b.h) - 6, b.y - 6];
    const y = Math.round(h <= below || below >= above ? b.y + b.h + 2 : b.y - 2 - h);
    const at = { x, y: Math.max(MARGIN, y), w, h };
    const s = new Svg({ x: x - 40, y: at.y - 30, w: w + 80, h: h + 74 }, v.dpr);
    s.box(at, { r: 4, border: mix(sf.border, sf.borderHot, 0.3), fill: [sf.bg], shadow: shadows(sf.shadow) });
    const p = pen(s, at.y);
    f.draw(p);
    hots.push({ id: `${f.id}-float`, rect: at, press: () => {}, cursor: 'default' }, ...p.hots);
    sheets.push({ id: 'popup-list', z: 35, rect: s.area, svg: s.toString() });
  }
  private pick(i: number): void {
    const l = this.list;
    this.list = null;
    l?.pick(i);
    this.ui.changed();
  }

  outside(): void {
    if (!this.list && !this.float) return this.close();
    this.list = this.float = null;
    this.ui.changed();
  }
  hidden(): void {
    this.list = this.float = null;
    this.held = false;
  }

  key(name: string, text: string): void {
    this.keys = true;
    this.ui.changed();
    const l = this.list;
    if (l) {
      const last = l.options.length - 1;
      const to: Record<string, number> = { ArrowUp: l.active - 1, ArrowDown: l.active + 1, PageUp: l.active - LIST_ROWS, PageDown: l.active + LIST_ROWS, Home: 0, End: last };
      if (name in to) l.active = Math.max(0, Math.min(last, to[name]!));
      else if (name === 'Enter' || name === 'NumpadEnter' || text === ' ') this.pick(l.active);
      else if (name === 'Escape' || name.endsWith('Tab')) this.list = null;
      return;
    }
    if (this.float) {
      if (name === 'Escape' || name.endsWith('Tab')) this.float = null;
      else this.float.key(name, text);
      return;
    }
    if (name === 'Escape') return this.close();
    const all = this.controls;
    const at = all.findIndex((c) => c.id === this.at);
    const c = all[at];
    if (c?.key?.(name, text) || this.other(name, text)) return;
    const by = name === 'Tab' || name === 'ArrowDown' ? 1 : name === 'Shift+Tab' || name === 'ArrowUp' ? -1 : 0;
    if (by !== 0 && all.length) {
      const i = at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length;
      this.at = all[i]!.id;
      // What the keys come to is scrolled into sight, with a little room round it.
      const [{ rect: r }, v] = [all[i]!, this.seen];
      if (i >= this.first) this.top += Math.min(0, r.y - 12 - v.y) || Math.max(0, r.y + r.h + 12 - v.y - v.h);
    } else if (name === 'PageDown' || name === 'PageUp') this.top += (name === 'PageDown' ? 1 : -1) * 200;
    else if (c && (name === 'Enter' || name === 'NumpadEnter' || text === ' ')) c.press(c.rect.x, c.rect.y);
  }
}
