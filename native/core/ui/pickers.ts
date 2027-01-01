// Colours to choose from (src/chrome/popups/color-picker.tsx): the button
// that names a colour, its panel of swatches with Auto and Custom, and the
// app's own mixer in the place of the browser's: a field of shades, a strip
// of hues and the hex.

import { parseHex } from '../../../src/chrome/appearance-model';
import { colorName } from '../../../src/chrome/pane-options-model';
import { PICKER_COLORS } from '../../../src/panes/palette';
import type { ColorSetting } from '../../../src/settings/types';
import { parseColor } from './color';
import { Field } from './lantern';
import { type Float, type Pen, alpha } from './popup';
import { type Rect, width } from './svg';

/** Hue 0..360, saturation and value 0..1. */
export type Hsv = [number, number, number];
export function toHsv(hex: string): Hsv {
  const [r, g, b] = parseColor(hex);
  const top = Math.max(r, g, b);
  const d = top - Math.min(r, g, b);
  const h = d === 0 ? 0 : top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, top ? d / top : 0, top];
}
export function fromHsv([h, s, v]: Hsv): string {
  const one = (n: number): string => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${one(5)}${one(3)}${one(1)}`;
}
const unit = (v: number): number => Math.max(0, Math.min(1, v));

/** `#rrggbb` to type in: gives a colour as soon as it is one. */
export class HexField {
  bad = false;
  private readonly field = new Field('hex', false, 7);
  constructor(private readonly set: (hex: string) => void) {}
  show(hex: string): void {
    this.bad = false;
    if (this.field.text.toLowerCase() === hex.toLowerCase()) return;
    this.field.set(hex);
    this.field.mark = 0;
  }
  key(name: string, text: string): boolean {
    const f = this.field;
    if (name === 'Enter' || name === 'NumpadEnter') {
      const v = parseHex(f.text);
      this.bad = !v;
      if (v) f.set(v), this.set(v);
      return true;
    }
    if (name.endsWith('Tab') || name === 'ArrowUp' || name === 'ArrowDown') return false;
    f.key(name, text.replace(/[^#0-9a-f]/gi, ''));
    this.bad = false;
    if (/^#?[0-9a-f]{6}$/i.test(f.text)) this.set(parseHex(f.text)!);
    return true;
  }
  /** With its hint at the right end; `focus`: it has the keys. Gives its left. */
  draw(p: Pen, id: string, right: number, y: number, focus: boolean): number {
    const { e, sf, s } = p;
    const k = 0.846;
    const hint = this.bad ? 'Use #rrggbb' : '#rrggbb';
    const hw = width(p.font(k), hint);
    p.text(right - hw, y, e(1.69), hint, sf.faint, { k });
    const r = { x: right - hw - e(0.615) - e(6.2), y, w: e(6.2), h: e(1.69) };
    s.box(r, { r: 3, fill: [sf.field], border: this.bad ? sf.danger : focus ? sf.focus : sf.border });
    const f = p.font();
    const tx = r.x + 1 + e(0.46);
    const at = (i: number): number => tx + width(f, 'x') * i;
    const { caret, mark, text } = this.field;
    if (focus && caret !== mark) s.box({ x: at(Math.min(caret, mark)), y: r.y + e(0.23), w: at(Math.abs(caret - mark)) - tx, h: r.h - e(0.46) }, { fill: [alpha(sf.focus, 0.45)] });
    p.text(tx, r.y, r.h, text, sf.fg);
    if (focus) s.box({ x: at(caret), y: r.y + e(0.23), w: 1, h: r.h - e(0.46) }, { fill: [sf.fg] });
    p.control({ id, rect: r, plain: true, press: () => {}, key: (n, t) => this.key(n, t) }, { cursor: 'text' });
    return r.x;
  }
}

const HUES = 1.08;
/** The field of shades, the hues under it, and the hex. */
export class Mixer implements Float {
  readonly wide = 14.6;
  private hsv: Hsv;
  private readonly hex: HexField;
  constructor(readonly id: string, value: string, private readonly set: (hex: string) => void) {
    this.hsv = toHsv(value);
    this.hex = new HexField((v) => {
      this.hsv = toHsv(v);
      set(v);
    });
    this.hex.show(value);
  }
  private to(hsv: Hsv): void {
    this.hsv = hsv;
    const v = fromHsv(hsv);
    this.hex.show(v);
    this.set(v);
  }
  key(name: string, text: string): boolean {
    const [h, s, v] = this.hsv;
    // The arrows move the shade, with Ctrl the hue; the rest is the hex field's.
    const by: Record<string, Hsv> = {
      ArrowUp: [h, s, v + 0.02], ArrowDown: [h, s, v - 0.02],
      'Ctrl+ArrowLeft': [h + 356, s, v], 'Ctrl+ArrowRight': [h + 4, s, v],
    };
    const to = by[name];
    if (to) this.to([to[0] % 360, unit(to[1]), unit(to[2])]);
    return !!to || this.hex.key(name, text);
  }
  draw(p: Pen): void {
    const { e, s, sf, at } = p;
    const [h, sat, v] = this.hsv;
    const area: Rect = { x: at.x, y: p.y, w: at.w, h: e(8) };
    s.box(area, { r: 2, fill: [{ deg: 180, stops: [[0, 'rgba(0,0,0,0)'], [1, '#000000']] }, { deg: 90, stops: [[0, '#ffffff'], [1, 'rgba(255,255,255,0)']] }, fromHsv([h, 1, 1])] });
    const shade = (x: number, y: number): void => this.to([this.hsv[0], unit((x - area.x) / area.w), unit(1 - (y - area.y) / area.h)]);
    this.grip(p, 'shade', area, shade);
    const d = e(0.85);
    this.knob(p, area.x + sat * area.w, area.y + (1 - v) * area.h, d, fromHsv(this.hsv));
    p.y += area.h + e(0.62);

    const strip: Rect = { x: at.x, y: p.y, w: at.w, h: e(HUES) };
    s.box(strip, { r: 2, fill: [{ deg: 90, stops: [0, 1, 2, 3, 4, 5, 6].map((i) => [i / 6, fromHsv([(i * 60) % 360, 1, 1])]) }] });
    this.grip(p, 'hue', strip, (x) => this.to([Math.min(359.9, unit((x - strip.x) / strip.w) * 360), this.hsv[1], this.hsv[2]]));
    this.knob(p, strip.x + (h / 360) * strip.w, strip.y + strip.h / 2, d, fromHsv([h, 1, 1]));
    p.y += strip.h + e(0.62);

    s.box({ x: at.x, y: p.y, w: e(1.69), h: e(1.69) }, { r: 3, border: alpha(sf.hot, 0.18), fill: [fromHsv(this.hsv)] });
    this.hex.draw(p, `${this.id}-hex`, at.x + at.w, p.y, true);
    p.y += e(1.69);
  }
  private knob(p: Pen, x: number, y: number, d: number, fill: string): void {
    p.s.box({ x: x - d / 2, y: y - d / 2, w: d, h: d }, { r: d / 2, border: '#ffffff', fill: [fill], shadow: [{ spread: 1, color: 'rgba(0,0,0,.55)' }] });
  }
  private grip(p: Pen, what: string, rect: Rect, to: (x: number, y: number) => void): void {
    const go = (x: number, y: number): void => (to(x, y), p.p.ui.changed());
    p.hots.push({ id: `${this.id}-${what}`, rect, cursor: 'crosshair', press: go, drag: go });
  }
}

const COLS = 6;
const N = PICKER_COLORS.length;
/** The twelve colours, Auto and Custom; Custom has the mixer in their place. */
export class Swatches implements Float {
  /** Under the keys: a colour, then Auto, then Custom. */
  private active: number;
  private mixer: Mixer | null = null;
  constructor(readonly id: string, private value: ColorSetting, private readonly auto: string, private readonly set: (v: ColorSetting) => void, private readonly close: () => void) {
    this.active = value === 'auto' ? N : Math.max(0, this.chosen);
  }
  private get chosen(): number {
    return PICKER_COLORS.findIndex((c) => c.hex.toLowerCase() === this.value.toLowerCase());
  }
  get wide(): number {
    return this.mixer?.wide ?? 17.3;
  }
  private put(v: ColorSetting): void {
    if (v !== this.value) this.set((this.value = v));
  }
  private pick(i: number): void {
    if (i > N) {
      this.mixer = new Mixer(this.id, this.value === 'auto' ? this.auto : this.value, (v) => this.put(v));
      return;
    }
    this.put(i === N ? 'auto' : PICKER_COLORS[i]!.hex);
    this.close();
  }
  key(name: string, text: string): boolean {
    if (this.mixer) return this.mixer.key(name, text);
    const at = this.active;
    const to: Record<string, number> = {
      ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: N - 1,
      ArrowDown: at >= N ? at + 1 : at + COLS < N ? at + COLS : N,
      ArrowUp: at >= N ? at - 1 : at >= COLS ? at - COLS : at,
    };
    if (name in to) this.active = Math.max(0, Math.min(N + 1, to[name]!));
    else if (name === 'Enter' || name === 'NumpadEnter' || text === ' ') this.pick(at);
    else return false;
    return true;
  }
  draw(p: Pen): void {
    if (this.mixer) return this.mixer.draw(p);
    const { e, s, sf, at } = p;
    const go = (i: number): (() => void) => () => (this.pick(i), p.p.ui.changed());
    const over = (i: number) => (on: boolean): void => {
      if (on) this.active = i;
    };
    const [d, gap] = [e(1.54), e(0.38)];
    PICKER_COLORS.forEach((c, i) => {
      const r = { x: at.x + (i % COLS) * (d + gap), y: p.y + Math.floor(i / COLS) * (d + gap), w: d, h: d };
      const on = i === this.chosen;
      s.box(r, { r: 3, fill: [c.hex], border: on || i === this.active ? sf.hot : alpha(sf.hot, 0.14), ...(on ? { shadow: [{ spread: 1, color: sf.bg }, { spread: 2, color: sf.dim }] } : {}) });
      p.hots.push({ id: `${this.id}-${i}`, rect: r, press: go(i), over: over(i) });
    });
    p.y += Math.ceil(N / COLS) * (d + gap) - gap + e(0.54);
    p.rule(p.y);
    p.y += 1 + e(0.46);
    const row = (i: number, color: string, on: boolean, name: string, note: string): void => {
      const r = { x: at.x, y: p.y, w: at.w, h: e(1.77) };
      const lit = i === this.active;
      if (lit) s.box(r, { r: 3, fill: [sf.hover] });
      p.swatch(r.x + e(0.38), r.y + r.h / 2, color);
      const x = r.x + e(0.38 + 0.923 + 0.54);
      const w = p.text(x, r.y, r.h, name, lit || on ? sf.hot : sf.fg);
      p.text(x + w, r.y, r.h, note, sf.faint);
      p.hots.push({ id: `${this.id}-${i}`, rect: r, press: go(i), over: over(i) });
      p.y += r.h;
    };
    row(N, this.auto, this.value === 'auto', 'Auto', ' (follows background)');
    p.y += e(0.15);
    row(N + 1, this.value === 'auto' ? this.auto : this.value, this.value !== 'auto' && this.chosen < 0, 'Custom', '');
  }
}

/** The button of a colour setting, its right end at `x`. */
export const COLOR_BUTTON = 7.4;
export function colorPicker(p: Pen, id: string, x: number, mid: number, value: ColorSetting, auto: string, set: (v: ColorSetting) => void): void {
  const { e, sf, s } = p;
  const box = p.p;
  const r = { x: x - e(COLOR_BUTTON), y: mid - e(1.846) / 2, w: e(COLOR_BUTTON), h: e(1.846) };
  const open = box.float?.id === id;
  if (open) p.listAt = r;
  s.box(r, { r: 3, border: open || p.hot(id) ? sf.borderHot : sf.border, fill: [sf.field] });
  const left = r.x + 1 + e(0.54);
  p.swatch(left, mid, value === 'auto' ? auto : value);
  const chev = e(0.77);
  const cx = r.x + r.w - 1 - e(0.54) - chev;
  const tx = left + e(0.923 + 0.46);
  p.text(tx, r.y, r.h, colorName(value), sf.fg, { max: cx - e(0.46) - tx });
  s.drawing(cx, mid - chev / 2, chev, 10, '<path d="M2 3.5l3 3 3-3"/>', sf.icon, 1.6);
  const show = (): void => {
    box.float = open ? null : new Swatches(id, value, auto, set, () => (box.float = null));
  };
  p.control({ id, rect: r, press: show, key: (n) => n === 'ArrowDown' && !open && (show(), true) });
  p.ring(id, r);
}
