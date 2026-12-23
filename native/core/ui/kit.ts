// More of the lantern kit (src/chrome/kit) for the pages that edit: parts
// of a page that are drawn again only when they change, a row of choices,
// a dialog, a text with its find row.

import { SearchQuery } from '@codemirror/search';
import type { Transaction } from '@codemirror/state';
import { Buffer, type Language, type Problem } from './buffer';
import { CodeView, clipboard } from './code-view';
import { type Button, Field, GLASS_HOT, LABEL, LK, WELL_IN, around, buttonRow, button, ironBox, ironWall, label } from './lantern';
import { type Rect, Svg, baseline, display, mono, serif, wrap } from './svg';
import type { Cells, Hot, Page, Sheet, Ui, View } from './ui';

/** What a page draws, put together. */
export interface Drawn {
  sheets: Sheet[];
  hots: Hot[];
  cells: Cells[];
}
export const nothing = (): Drawn => ({ sheets: [], hots: [], cells: [] });

/** A page's sheets by their names: one is made again only when what it is made of has changed. */
export class PageParts {
  private readonly made = new Map<string, { key: string; sheets: Sheet[]; hots: Hot[] }>();
  put(d: Drawn, ui: Ui, id: string, z: number, r: Rect, state: unknown, make: (s: Svg, hots: Hot[]) => void): void {
    const was = this.made.get(id);
    const key = (hots: Hot[]): string => JSON.stringify([r, z, state, hots.some((h) => h.id === ui.hot) ? ui.hot : '']);
    if (was && key(was.hots) === was.key) {
      d.sheets.push(...was.sheets);
      d.hots.push(...was.hots);
      return;
    }
    const hots: Hot[] = [];
    const s = new Svg({ x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.w) + 1, h: Math.ceil(r.h) + 1 });
    make(s, hots);
    const sheet = { id, z, rect: s.area, svg: s.toString() };
    this.made.set(id, { key: key(hots), sheets: [sheet], hots });
    d.sheets.push(sheet);
    d.hots.push(...hots);
  }
  /** An iron box, which draws its own sheets; one with a `fill` fills the window. */
  box(d: Drawn, id: string, z: number, b: Rect, title: string | null, v: View, fill: boolean | string): void {
    const key = JSON.stringify([b, title, v.w, v.h, fill]);
    let m = this.made.get(id);
    if (m?.key !== key) this.made.set(id, (m = { key, sheets: typeof fill === 'string' ? ironWall(id, z, b, title ?? '', fill) : [ironBox(id, z, b, title, v, fill ? 'rgba(19,17,13,.84)' : undefined)], hots: [] }));
    d.sheets.push(...m!.sheets);
  }
}

export function well(s: Svg, r: Rect, focus = false, fill = 'rgba(5,4,3,.62)'): void {
  s.box(r, { r: 5, fill: [fill], border: focus ? 'rgba(233,196,124,.45)' : 'rgba(255,214,160,.12)', shadow: WELL_IN });
}

/** A page's box over the start page's sky (`over`), or the ground of a window of its own; gives the room in it. */
export function ground(d: Drawn, parts: PageParts, ui: Ui, v: View, id: string, title: string, over: { sheets(v: View): Sheet[] } | null): { box: Rect; r: Rect; top: number } {
  const m = over ? Math.max(12, Math.min(28, v.w * 0.019)) : 0;
  const box: Rect = { x: Math.round(m), y: Math.round(m), w: Math.round(v.w - 2 * m), h: Math.round(v.h - 2 * m) };
  const [side, top, foot] = over ? [30, 52, 22] : [18, 14, 12];
  if (over) {
    d.sheets.push(...over.sheets(v));
    parts.box(d, id, 6, box, title, v, 'rgba(13,10,8,.86)');
  } else {
    parts.put(d, ui, id, 6, { x: 0, y: 0, w: v.w, h: v.h }, 0, (s) => s.box({ x: 0, y: 0, w: v.w, h: v.h }, {
      fill: [{ rx: v.w * 0.55, ry: 90, cx: v.w / 2, cy: 0, stops: [[0, 'rgba(255,207,143,.12)'], [1, 'rgba(255,207,143,0)']] }, '#15120e'],
    }));
  }
  return { box, r: { x: box.x + side, y: box.y + top, w: box.w - 2 * side, h: box.h - top - foot }, top };
}

const OPT = display(11.5, 0.14);
export interface Choice {
  id: string;
  label: string;
  letter?: string;
  on: boolean;
  press(): void;
}
/** A row of choices in a well (`.wc-lk-seg`), its right end at `right`; gives its place. */
export function seg(s: Svg, hots: Hot[], right: number, y: number, list: Choice[], hot: string, ring = false, min = 72): Rect {
  const ws = list.map((c) => Math.max(min, width2(c.label) + 28));
  const w = ws.reduce((a, b) => a + b, 0) + 2 * (list.length - 1) + 8;
  const r = { x: right - w, y, w, h: 36 };
  s.box(r, { r: 7, fill: ['rgba(6,5,4,.42)'], border: 'rgba(255,214,160,.12)', shadow: WELL_IN });
  let x = r.x + 4;
  list.forEach((c, i) => {
    const b = { x, y: y + 4, w: ws[i]!, h: 28 };
    if (c.on) s.box(b, { r: 5, fill: GLASS_HOT!, ...(ring ? { border: LK.skOn } : {}), shadow: [{ y: 1, color: 'rgba(255,236,206,.42)', inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,.35)' }] });
    const color = c.on ? LK.on : hot === c.id ? LK.text : LK.item;
    label(s, b.x + (b.w - width2(c.label)) / 2, baseline(OPT, b.y + 8, 11.5), c.label, c.letter, OPT, { color, shadow: c.on ? [{ blur: 8, color: 'rgba(255,196,128,.28)' }] : [] }, c.on);
    hots.push({ id: c.id, rect: b, press: () => c.press() });
    x += ws[i]! + 2;
  });
  return r;
}
const width2 = (t: string): number => host.measure(OPT.family, true, false, OPT.size, OPT.track! * OPT.size, t);

export const caption = (s: Svg, x: number, y: number, text: string): void => void s.text(x, baseline(LABEL, y, 10), text.toUpperCase(), LABEL, { color: LK.dim });

export interface DialogButton extends Button {
  /** Enter presses it. */
  enter?: boolean;
}
export interface DialogSpec {
  title: string;
  question?: string;
  note?: string | undefined;
  bad?: boolean;
  /** A line to write in. */
  field?: { value: string; hint: string; max: number; mono?: boolean; all?: boolean; tab?(text: string): string | null };
  /** Rows to choose from. */
  rows?: { label: string; note?: string; letter?: string; mono?: boolean; run(): void }[];
  /** What it draws of its own over the buttons. */
  body?: { high(wide: number): number; draw(s: Svg, hots: Hot[], at: Rect, hot: string): void };
  /** A text to read, so many of its lines high. */
  pane?: { pane: CodePane; rows: number };
  buttons: DialogButton[];
  wide?: number;
  /** Every key first; true when it was the dialog's. */
  keys?(name: string, text: string, raw: string): boolean;
  cancel(): void;
  /** Pressed beside it. */
  outside?(): void;
}

/** A small iron box over the page (look-overlay.css `.wc-lk-dialog`). */
export class Dialog implements Page {
  readonly overlay = true;
  error: string | null = null;
  readonly field: Field | null;
  private at = 0;
  private from = 0;
  private readonly parts = new PageParts();
  constructor(protected readonly ui: Ui, protected spec: DialogSpec) {
    this.field = spec.field ? new Field('dlg-field', false, spec.field.max) : null;
    if (spec.field) {
      this.field!.set(spec.field.value);
      if (spec.field.all) this.field!.mark = 0;
    }
  }
  fail(why: string | null): void {
    this.error = why;
    this.ui.changed();
  }
  say(spec: Partial<DialogSpec>): void {
    this.spec = { ...this.spec, ...spec };
    this.ui.changed();
  }
  done(): void {
    this.ui.pop(this);
  }
  close(): void {
    this.spec.cancel();
  }
  note(text: string): void {
    this.spec.note = text;
    this.ui.changed();
  }
  outside(): void {
    this.spec.outside?.();
  }

  key(name: string, text: string, raw: string): void {
    const { spec, field } = this;
    this.ui.changed();
    if (spec.keys?.(name, text, raw)) return;
    if (name === 'Escape') return spec.cancel();
    if (name === 'Enter' || name === 'NumpadEnter') {
      if (spec.rows?.length) return spec.rows[this.at]!.run();
      return void (spec.buttons.find((b) => b.enter && !b.disabled) ?? null)?.press?.();
    }
    if (spec.rows?.length) {
      const n = spec.rows.length;
      const to = { ArrowDown: this.at + 1, Tab: this.at + 1, ArrowUp: this.at - 1, 'Shift+Tab': this.at - 1, PageDown: Math.min(n - 1, this.at + 8), PageUp: Math.max(0, this.at - 8), Home: 0, End: n - 1 }[name];
      if (to !== undefined) return void (this.at = (to + n) % n);
    }
    if (spec.pane && !text && spec.pane.pane.key(name, text)) return;
    if (field) {
      if (name === 'Tab' && spec.field!.tab) {
        const t = spec.field!.tab(field.text);
        if (t !== null) field.set(t);
        return;
      }
      const c = name === 'Ctrl+C' || name === 'Ctrl+X' ? field.text.slice(Math.min(field.caret, field.mark), Math.max(field.caret, field.mark)) : '';
      if (c) this.ui.copy(c);
      if (name === 'Ctrl+C') return;
      if (field.key(name === 'Ctrl+X' ? 'Delete' : name, text)) this.error = null;
      return;
    }
    const l = text.toLowerCase();
    if (l.length !== 1) return;
    const row = spec.rows?.find((r) => r.letter === l);
    if (row) return row.run();
    spec.buttons.find((b) => b.letter === l && !b.disabled)?.press?.();
  }

  draw(v: View): Drawn {
    const d = nothing();
    const { spec, field } = this;
    d.sheets.push({ id: 'dlg-veil', z: 20, rect: { x: 0, y: 0, w: v.w, h: v.h }, res: 1 / 8, svg: new Svg({ x: 0, y: 0, w: v.w, h: v.h }).box({ x: 0, y: 0, w: v.w, h: v.h }, { fill: [{ rx: v.w * 0.7, ry: v.h * 0.7, cx: v.w / 2, cy: v.h * 0.45, stops: [[0, 'rgba(8,6,4,.42)'], [1, 'rgba(4,3,2,.7)']] }] }).toString() });
    const w = Math.min(spec.wide ?? 460, v.w - 32);
    const inner = w - 16 - 48;
    const [fq, fn, fm] = [{ ...serif(20, false), bold: true }, serif(16), mono(14)];
    const q = spec.question ? wrap(fq, spec.question, inner, true) : [];
    const n = spec.note ? wrap(fn, spec.note, inner, true) : [];
    const e = this.error ? wrap(fn, this.error, inner, true) : [];
    const rows = spec.rows ?? [];
    const show = Math.max(1, Math.min(rows.length, Math.floor((v.h - 260) / 47)));
    if (this.at < this.from) this.from = this.at;
    if (this.at >= this.from + show) this.from = this.at - show + 1;
    const paneH = spec.pane ? Math.min(v.h - 280, spec.pane.rows * (v.cell?.h ?? 18) + 20) : 0;
    const h = 8 + 40 + (paneH ? paneH + 14 : 0) + q.length * 26 + (q.length ? 6 : 0) + n.length * 22 + (spec.body?.high(inner) ?? 0) + (field ? 36 + 12 + 26 : 0) + (rows.length ? show * 47 + 10 : 0) + (e.length ? 8 + e.length * 22 : 0) + (spec.buttons.length ? 18 + 34 : 0) + 16 + 8;
    const b = { x: Math.round((v.w - w) / 2), y: Math.round(Math.max(8, (v.h - h) / 2)), w, h };
    this.parts.box(d, 'dlg-box', 21, b, spec.title, v, 'rgba(16,12,10,.94)');
    const s = new Svg(around(b, 0, 0, 0, v));
    const cx = b.x + w / 2;
    let y = b.y + 8 + 40;
    for (const l of q) s.text(cx, baseline(fq, y, 26), l, fq, { color: spec.bad ? LK.danger : LK.text, anchor: 'middle' }), (y += 26);
    if (q.length) y += 6;
    for (const l of n) s.text(cx, baseline(fn, y, 22), l, fn, { color: LK.dim, anchor: 'middle' }), (y += 22);
    if (spec.body) {
      const high = spec.body.high(inner);
      spec.body.draw(s, d.hots, { x: b.x + 32, y, w: inner, h: high }, this.ui.hot);
      y += high;
    }
    if (spec.pane) {
      y += 14;
      spec.pane.pane.draw(d, this.parts, v, { x: b.x + 32, y, w: inner, h: paneH }, 23, true, () => {});
      y += paneH;
    }
    if (field) {
      y += 12;
      field.draw(s, d.hots, { x: b.x + 32, y, w: inner, h: 36 }, true, () => this.ui.changed(), spec.field!.mono === false ? serif(17, false) : fm);
      y += 36;
      s.text(b.x + 33, baseline(serif(14.5), y + 5, 19), spec.field!.hint, serif(14.5), { color: LK.dim });
      y += 26;
    }
    if (rows.length) {
      y += 6;
      rows.slice(this.from, this.from + show).forEach((r, k) => {
        const i = this.from + k;
        const at = { x: b.x + 32, y: y + k * 47, w: inner, h: 40 };
        const on = i === this.at;
        s.box(at, { r: 5, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }], shadow: [{ y: 1, color: `rgba(255,207,143,${on ? 0.24 : 0.12})`, inset: true }, { spread: 1, color: `rgba(255,207,143,${on ? 0.16 : 0.04})`, inset: true }] });
        if (on) s.box({ x: at.x + 4, y: at.y + 12, w: 2, h: 16 }, { r: 1, fill: [LK.skOn] });
        const f = r.mono ? mono(13.5) : display(13, 0.1);
        label(s, at.x + 18, baseline(f, at.y + (40 - f.size) / 2, f.size), r.label, r.letter, f, { color: on ? LK.on : LK.item }, on);
        if (r.note) s.text(at.x + at.w - 16, baseline(serif(15), at.y + 11, 18), r.note, serif(15), { color: LK.dim, anchor: 'end' });
        d.hots.push({ id: `dlg-row-${i}`, rect: at, press: () => ((this.at = i), r.run()), over: (o) => void (o && ((this.at = i), this.ui.changed())), wheel: (z) => this.wheel(z, rows.length, show) });
      });
      y += show * 47 + 4;
    }
    if (e.length) {
      y += 8;
      for (const l of e) s.text(cx, baseline(fn, y, 22), l, fn, { color: LK.danger, anchor: 'middle' }), (y += 22);
    }
    if (spec.buttons.length) buttonRow(s, d.hots, cx, y + 18, spec.buttons, this.ui.hot);
    d.sheets.push({ id: 'dlg', z: 22, rect: s.area, svg: s.toString() });
    return d;
  }
  private wheel(n: number, all: number, show: number): void {
    this.from = Math.max(0, Math.min(all - show, this.from + Math.sign(n)));
    this.at = Math.max(this.from, Math.min(this.from + show - 1, this.at));
    this.ui.changed();
  }
}

/** What was done, for a while at a page's foot. */
export class Flash {
  text = '';
  bad = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private readonly ui: Ui) {}
  show(text: string, bad = false, ms = bad ? 6000 : 1500): void {
    clearTimeout(this.timer);
    this.text = text;
    this.bad = bad;
    this.timer = setTimeout(() => this.clear(), ms);
    this.ui.changed();
  }
  clear(): void {
    clearTimeout(this.timer);
    if (this.text) this.ui.changed();
    this.text = '';
  }
}

/** A text with everything the editors share: its well, find and replace, clipboard, problems. */
export class CodePane {
  readonly view: CodeView;
  problems: readonly Problem[] = [];
  private findOn = false;
  private at: 'text' | 'find' | 'replace' = 'text';
  private readonly what: Buffer;
  private readonly by: Buffer;
  private readonly fields: [CodeView, CodeView];
  private readonly how = { caseSensitive: false, wholeWord: false, regexp: false };
  private counted: { doc: unknown; sel: unknown; q: unknown; text: string } | null = null;
  constructor(private readonly ui: Ui, readonly id: string, readonly buf: Buffer, private readonly flash: Flash, private readonly numbers = true) {
    this.view = new CodeView(id, buf);
    this.what = new Buffer('', { single: true, onChange: () => this.search(true) });
    this.by = new Buffer('', { single: true, onChange: () => this.search(false) });
    this.fields = [new CodeView(`${id}-find`, this.what), new CodeView(`${id}-by`, this.by)];
  }
  static of(ui: Ui, id: string, text: string, flash: Flash, o: { lang?: Language; readOnly?: boolean; eol?: string; numbers?: boolean; onChange?: (own: boolean) => void; onTr?: (tr: Transaction) => void }): CodePane {
    return new CodePane(ui, id, new Buffer(text, o), flash, o.numbers ?? true);
  }

  private search(go: boolean): void {
    const q = new SearchQuery({ search: this.what.text, replace: this.by.text, ...this.how });
    const from = this.buf.state.selection.main.from;
    this.buf.query = q.search ? q : null;
    if (go && q.search) this.buf.find(1, from);
    this.ui.changed();
  }
  find(on = true, replace = false): void {
    if (on) {
      const sel = this.buf.selected;
      const was = this.findOn;
      this.findOn = true;
      if (sel && !sel.includes('\n') && !(was && this.at !== 'text')) this.what.reset(sel);
      this.what.select(0, this.what.state.doc.length);
      this.at = replace && this.what.text && !this.buf.readOnly ? 'replace' : 'find';
      this.search(false);
    } else {
      this.findOn = false;
      this.at = 'text';
      this.buf.query = null;
    }
    this.ui.changed();
  }
  get finding(): boolean {
    return this.findOn;
  }
  /** The keys are the text's, not its find row's. */
  get writing(): boolean {
    return this.at === 'text';
  }

  /** True when the key was the text's or its find row's. */
  key(name: string, text: string): boolean {
    const { buf } = this;
    this.ui.changed();
    if (name === 'Ctrl+F' || name === 'Ctrl+H') return this.find(true, name === 'Ctrl+H'), true;
    if (name === 'F3' || name === 'Shift+F3' || name === 'Ctrl+G' || name === 'Ctrl+Shift+G') return buf.query ? buf.find(name.includes('Shift') ? -1 : 1) : this.find(), true;
    if (this.findOn) {
      if (name === 'Escape') return this.find(false), true;
      const how = ({ 'Alt+C': 'caseSensitive', 'Alt+W': 'wholeWord', 'Alt+R': 'regexp' } as const)[name];
      if (how) return this.toggle(how), true;
      if (name === 'Alt+A' && !buf.readOnly) return this.all(), true;
    }
    if (this.at === 'text') {
      const c = clipboard(buf, this.ui, name);
      if (c) return this.flash.show(c), true;
      return buf.key(name, text);
    }
    const field = this.at === 'find' ? this.what : this.by;
    switch (name) {
      case 'Tab':
      case 'Shift+Tab':
        this.at = this.at === 'find' && !buf.readOnly ? 'replace' : 'find';
        return true;
      case 'Enter':
      case 'NumpadEnter':
        if (this.at === 'replace') buf.replaceNext();
        else buf.find(1);
        return true;
      case 'Shift+Enter':
        return buf.find(-1), true;
      case 'ArrowDown':
        this.at = 'text';
        return true;
    }
    if (clipboard(field, this.ui, name)) return true;
    return field.key(name, text);
  }
  private toggle(k: keyof CodePane['how']): void {
    this.how[k] = !this.how[k];
    this.search(true);
  }
  private all(): void {
    const n = this.buf.replaceAll();
    this.flash.show(n ? `${n} replaced` : 'Nothing to replace', !n, 2500);
  }
  private count(): string {
    const { buf } = this;
    const [doc, sel, q] = [buf.state.doc, buf.state.selection, buf.query];
    if (this.counted?.doc !== doc || this.counted.sel !== sel || this.counted.q !== q) this.counted = { doc, sel, q, text: buf.count() };
    return this.counted.text;
  }

  /** Draws it in `r` with its box; `focus`: the page's keys go to it. */
  draw(d: Drawn, parts: PageParts, v: View, r: Rect, z: number, focus: boolean, take: () => void): void {
    const { ui, buf, id } = this;
    const [ch, changed] = [Math.max(26, (v.cell?.h ?? 18) + 8), () => ui.changed()];
    const replace = !buf.readOnly;
    const strip = this.findOn ? 8 + (ch + 8) * (replace ? 2 : 1) : 0;
    const count = this.findOn ? this.count() : '';
    const bx = (i: number): Rect => ({ x: r.x + 84, y: r.y + 8 + i * (ch + 8), w: Math.min(420, Math.max(80, r.w - 84 - 470)), h: ch });
    parts.put(d, ui, `${id}-well`, z, r, [focus, this.at, this.findOn, count, this.how], (s, hots) => {
      well(s, r, focus, 'rgba(5,4,3,.84)');
      if (!this.findOn) return;
      s.box({ x: r.x + 1, y: r.y + 1, w: r.w - 2, h: strip }, { r: [4, 4, 0, 0], fill: ['rgba(30,24,18,.9)'] });
      s.raw(`<rect x="${r.x + 1}" y="${r.y + strip}" width="${r.w - 2}" height="1" fill="${LK.rule}"/>`);
      const mid = (i: number, size: number): number => bx(i).y + (ch - size) / 2;
      const press = (what: () => void) => (): void => (take(), what(), ui.changed());
      const small = (x: number, i: number, b: Button): number => x + button(s, hots, x, bx(i).y + (ch - 28) / 2, { ...b, small: true, press: press(b.press!) }, ui.hot).w + 6;
      caption(s, r.x + 14, mid(0, 10), 'Find');
      well(s, bx(0), focus && this.at === 'find');
      let x = bx(0).x + bx(0).w + 12;
      s.text(x, baseline(mono(12), mid(0, 15), 15), count, mono(12), { color: /^(No|Bad)/.test(count) ? LK.danger : LK.dim });
      x += 112;
      for (const [k, l, w] of [['caseSensitive', 'Case', 'c'], ['wholeWord', 'Word', 'w'], ['regexp', 'Regex', 'r']] as const) x = small(x, 0, { id: `${id}-${k}`, label: l, letter: w, selected: this.how[k], primary: this.how[k], press: () => this.toggle(k) });
      for (const [k, ic, what] of [['prev', 'up', () => buf.find(-1)], ['next', 'down', () => buf.find(1)], ['shut', 'close', () => this.find(false)]] as const) {
        const b = { x, y: mid(0, 26), w: 26, h: 26 };
        if (ui.hot === `${id}-${k}`) s.box(b, { r: 5, fill: GLASS_HOT! });
        s.icon(x + 6, b.y + 6, 14, ic, ui.hot === `${id}-${k}` ? LK.glassHot : LK.glassText);
        hots.push({ id: `${id}-${k}`, rect: b, press: press(() => void what()) });
        x += 28;
      }
      if (!replace) return;
      caption(s, r.x + 14, mid(1, 10), 'Replace');
      well(s, bx(1), focus && this.at === 'replace');
      x = bx(1).x + bx(1).w + 12;
      x = small(x, 1, { id: `${id}-one`, label: 'Replace', press: () => void buf.replaceNext() });
      small(x, 1, { id: `${id}-all`, label: 'All', letter: 'a', press: () => this.all() });
    });
    const inner = { x: r.x + 1, y: r.y + 1 + strip, w: r.w - 2, h: r.h - 2 - strip };
    const add = (o: { cells: Cells; hots: Hot[] }): void => void (d.cells.push(o.cells), d.hots.push(...o.hots));
    add(this.view.draw(v, ui, inner, { focus: focus && this.at === 'text', numbers: this.numbers, problems: this.problems, z: z + 1 }, () => ((this.at = 'text'), take()), changed));
    if (this.findOn) {
      const fields = this.fields.slice(0, replace ? 2 : 1);
      fields.forEach((f, i) => add(f.draw(v, ui, bx(i), { focus: focus && this.at === (i ? 'replace' : 'find'), z: z + 1 }, () => ((this.at = i ? 'replace' : 'find'), take()), changed)));
    }
  }
}
