// The Lite view of a profile (src/editor/profile/lite.tsx and
// detail-highlight.tsx): the kinds, their entries and one entry's fields.
// The entries and all that is typed are drawn in cells; the rest is sheets.

import { type EntryNode, type ProfileDoc, FIELD_LABELS, addEntry, displayBody, editEntry, listEntries, removeEntry, storeBody, validateEntry } from '../../../src/script/doc';
import {
  HL_COLORS, HL_STYLES, HL_STYLE_NAMES, KINDS, KIND_LABELS, KIND_LETTERS, KIND_ONE, type HighlightSpec, type LiteKind, NEW_BODY,
  ansiIndex, entryWarning, keyLabel, listRows, parseHighlight, previewLine, sentinelPrompt, serializeHighlight, showsAs,
} from '../../../src/editor/logic';
import { type RowMarks, keepPlace, markOf, placeOf, recallPlace } from '../../../src/editor/profile/place';
import { ITALIC, type Op, UNDERLINE } from '../scene';
import { Buffer } from './buffer';
import { CODE, CodeView, cellOf, clipboard, ink } from './code-view';
import { type Drawn, type Flash, type PageParts, caption, well } from './kit';
import { LK, button, label } from './lantern';
import { TT } from './lang-tt';
import { type Rect, baseline, display, fit, mono, serif, wrap } from './svg';
import type { Ui, View } from './ui';

export type LiteZone = 'rail' | 'list' | 'detail';
type DetailField = 'pattern' | 'body' | 'key' | 'style' | 'text' | 'bg';
const FIELDS: Readonly<Record<LiteKind, readonly DetailField[]>> = {
  action: ['pattern', 'body'], alias: ['pattern', 'body'], substitute: ['pattern', 'body'], macro: ['key', 'body'], highlight: ['pattern', 'style', 'text', 'bg'],
};
/** On the `+ New` row. */
const NEW = -1;
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
const INK = { on: ink(LK.on), item: ink(LK.item), dim: ink(LK.dim), idle: ink('#d1c1a5'), faint: ink(LK.faint), bad: ink(LK.danger), warn: ink(LK.accent), rule: ink('#ffc882', 0.16), lit: ink('#ffcf8f', 0.09), chip: ink('#000000', 0.45), text: ink(LK.text) };

export interface LiteHost {
  name: string;
  /** What is stored: a new entry is one that is not in it. */
  base(): ProfileDoc;
  commit(): void;
  /** Asks for a key; null: given up. */
  bind(e: EntryNode, fresh: boolean): void;
  focus(z: LiteZone | 'views'): void;
  /** The game's colours: the sixteen, the text and what is behind it. */
  colors(): { ansi: readonly string[]; fg: string; bg: string };
}

export class Lite {
  doc: ProfileDoc;
  kind: LiteKind;
  field: DetailField = 'pattern';
  private at: Partial<Record<LiteKind, number>> = {};
  private marks: RowMarks = {};
  private pinned: number[] = [];
  private visited = new Set<number>();
  private order: number[] = [];
  private from = 0;
  private reveal = true;
  private draft: { id: number; text: string } | null = null;
  private loaded = 0;
  private styleAt = 0;
  private cell = { text: { r: 0, c: 0 }, bg: { r: 0, c: 0 } };
  private readonly pattern = new Buffer('', { single: true, onChange: (own) => own && this.edit(() => ({ pattern: this.pattern.text })) });
  private readonly body = new Buffer('', { lang: TT, onChange: (own) => own && this.typedBody() });
  private readonly views = { pattern: new CodeView('pe-pattern', this.pattern), body: new CodeView('pe-body', this.body) };

  constructor(private readonly ui: Ui, private readonly h: LiteHost, private readonly flash: Flash, doc: ProfileDoc) {
    this.doc = doc;
    const back = recallPlace(h.name, doc);
    this.kind = back?.kind ?? 'action';
    this.at = back?.cursorIds ?? {};
    this.marks = back?.rows ?? {};
    this.from = back?.scroll ?? 0;
    this.field = FIELDS[this.kind][0]!;
    this.sort();
  }

  /** The order is taken at an apply, a new or gone entry and another kind, never while one types. */
  sort(): void {
    this.order = listRows(this.doc, this.kind, this.pinned).map((e) => e.id);
  }
  /** From the text of the Editor view: the places in the lists are gone. */
  replaced(doc: ProfileDoc): void {
    this.doc = doc;
    this.at = {};
    this.marks = {};
    this.pinned = [];
    this.visited.clear();
    this.draft = null;
    this.from = 0;
    this.sort();
  }
  get list(): EntryNode[] {
    const by = new Map(listEntries(this.doc, this.kind).map((e) => [e.id, e]));
    const out = this.order.map((id) => by.get(id)).filter((e) => e !== undefined);
    for (const e of out) by.delete(e.id);
    return [...out, ...by.values()];
  }
  private index(list = this.list): number {
    const id = this.at[this.kind];
    if (id === NEW) return list.length;
    return Math.max(0, list.findIndex((e) => e.id === id));
  }
  get cur(): EntryNode | undefined {
    const l = this.list;
    return l[this.index(l)];
  }
  get fields(): readonly DetailField[] {
    return this.cur ? FIELDS[this.kind] : [];
  }
  private seen(id: number): boolean {
    return !this.pinned.includes(id) || this.visited.has(id);
  }
  /** The new entry waits for its Commands: from its pattern to a still empty box nothing is applied. */
  get waiting(): boolean {
    const e = this.cur;
    return !!e && !this.h.base().nodes.some((n) => n.id === e.id) && e.body.trim() === '';
  }
  leavePattern(): void {
    if (this.cur) this.visited.add(this.cur.id);
  }

  // ------------------------------------------------------------- changes

  private edit(patch: () => { pattern?: string; body?: string }): void {
    const e = this.cur;
    if (e) this.doc = editEntry(this.doc, e.id, patch());
  }
  private typedBody(): void {
    const e = this.cur;
    if (!e) return;
    this.draft = { id: e.id, text: this.body.text };
    this.edit(() => ({ body: storeBody(e.kind, this.body.text, e.body, this.doc.eol) }));
  }
  bound(id: number, key: string): void {
    this.doc = editEntry(this.doc, id, { pattern: key });
  }
  selectKind(k: LiteKind): void {
    if (k === this.kind) return;
    this.kind = k;
    this.field = FIELDS[k][0]!;
    this.draft = null;
    this.from = 0;
    this.reveal = true;
    this.sort();
  }
  add(): void {
    const r = addEntry(this.doc, { kind: this.kind, pattern: '', body: NEW_BODY[this.kind] });
    this.doc = r.doc;
    this.pinned.push(r.id);
    this.at[this.kind] = r.id;
    this.draft = null;
    this.reveal = true;
    this.sort();
    this.field = FIELDS[this.kind][0]!;
    this.h.focus('detail');
    if (this.kind === 'macro') this.h.bind(this.cur!, true);
  }
  /** Takes away an entry; the one below it (above at the end) is chosen then. */
  remove(id = this.cur?.id): void {
    if (id === undefined) return;
    const list = this.list;
    const i = list.findIndex((e) => e.id === id);
    const next = list[i + 1] ?? list[i - 1];
    this.doc = removeEntry(this.doc, id);
    this.pinned = this.pinned.filter((p) => p !== id);
    this.at[this.kind] = next ? next.id : NEW;
    this.sort();
  }
  delete(): void {
    if (!this.cur) return;
    this.remove();
    this.h.commit();
  }
  private get spec(): HighlightSpec {
    return (this.cur ? parseHighlight(this.cur.body) : null) ?? { styles: [], fg: null, bg: null };
  }
  private paint(s: HighlightSpec): void {
    this.edit(() => ({ body: serializeHighlight(s) }));
    this.h.commit();
  }
  private style(i: number): void {
    const s = this.spec;
    const st = HL_STYLES[i]!;
    this.paint({ ...s, styles: s.styles.includes(st) ? s.styles.filter((x) => x !== st) : [...s.styles, st] });
  }
  private pick(f: 'text' | 'bg'): void {
    const s = this.spec;
    const p = this.cell[f];
    const dim = f === 'text' ? 'fg' : 'bg';
    const was = s[dim];
    const same = was && was.row === p.r && was.bright === (p.c ? 1 : 0);
    this.paint({ ...s, [dim]: same ? null : { row: p.r, bright: p.c ? 1 : 0 } });
  }
  move(to: number): void {
    const l = this.list;
    const i = clamp(to, 0, l.length);
    this.at[this.kind] = i === l.length ? NEW : l[i]!.id;
    this.reveal = true;
  }
  open(i = this.index()): void {
    const e = this.list[i];
    if (!e) return this.add();
    this.draft = null;
    this.field = FIELDS[this.kind][0]!;
    this.h.focus('detail');
  }

  // ---------------------------------------------------------------- keys

  key(zone: LiteZone, name: string, text: string, page: number): boolean {
    if (zone === 'rail') {
      const i = KINDS.indexOf(this.kind);
      if (name === 'ArrowUp' && i === 0) this.h.focus('views');
      else if (name === 'ArrowUp' || name === 'ArrowDown') this.selectKind(KINDS[clamp(i + (name === 'ArrowUp' ? -1 : 1), 0, KINDS.length - 1)]!);
      else if (['ArrowRight', 'Enter', 'Space'].includes(name)) this.h.focus('list');
      else return false;
      return true;
    }
    if (zone === 'list') {
      const i = this.index();
      const to = { ArrowUp: i - 1, ArrowDown: i + 1, PageUp: i - page, PageDown: i + page, Home: 0, End: this.list.length }[name];
      if (to !== undefined) this.move(to);
      else if (name === 'Delete') this.delete();
      else if (name === 'ArrowLeft') this.h.focus('rail');
      else if (['ArrowRight', 'Enter', 'NumpadEnter', 'Space'].includes(name)) this.open();
      else return false;
      return true;
    }
    return this.detailKey(name, text);
  }
  /** The field that takes letters now. */
  get typing(): Buffer | null {
    return this.field === 'pattern' ? this.pattern : this.field === 'body' ? this.body : null;
  }
  private detailKey(name: string, text: string): boolean {
    if (!this.cur) return this.h.focus('list'), true;
    const { typing } = this;
    const press = ['Enter', 'NumpadEnter', 'Space'].includes(name);
    if (typing) {
      const did = clipboard(typing, this.ui, name);
      if (did) return this.flash.show(did), true;
      if (this.field === 'pattern' && ['Enter', 'NumpadEnter', 'ArrowDown'].includes(name)) return this.leavePattern(), (this.field = this.fields[1]!), true;
      if (name === 'ArrowUp' && this.field === 'body' && typing.head === 0) return (this.field = this.fields[0]!), true;
      return typing.key(name, text);
    }
    if (this.field === 'key') {
      if (press) this.h.bind(this.cur, false);
      else if (name === 'ArrowLeft') this.h.focus('list');
      else if (name === 'ArrowDown') this.field = 'body';
      else return false;
      return true;
    }
    if (this.field === 'style') {
      if (name === 'ArrowLeft') this.styleAt ? this.styleAt-- : this.h.focus('list');
      else if (name === 'ArrowRight') this.styleAt = Math.min(HL_STYLES.length - 1, this.styleAt + 1);
      else if (name === 'ArrowUp') this.field = 'pattern';
      else if (name === 'ArrowDown') this.field = 'text';
      else if (press) this.style(this.styleAt);
      else return false;
      return true;
    }
    const f = this.field as 'text' | 'bg';
    const p = this.cell[f];
    if (name === 'ArrowLeft') {
      if (p.c) p.c = 0;
      else if (f === 'text') this.h.focus('list');
      else (this.field = 'text'), (this.cell.text = { r: p.r, c: 1 });
    } else if (name === 'ArrowRight') {
      if (!p.c) p.c = 1;
      else if (f === 'text') (this.field = 'bg'), (this.cell.bg = { r: p.r, c: 0 });
    } else if (name === 'ArrowUp') p.r ? p.r-- : (this.field = 'style');
    else if (name === 'ArrowDown') p.r = Math.min(HL_COLORS.length - 1, p.r + 1);
    else if (press) this.pick(f);
    else return false;
    return true;
  }

  // ------------------------------------------------------------- drawing

  /** The fields hold what the entry has, unless it is being typed. */
  private load(): void {
    const e = this.cur;
    if (!e) return void (this.loaded = 0);
    const body = this.draft?.id === e.id ? this.draft.text : displayBody(e.kind, e.body);
    if (this.loaded !== e.id) {
      this.loaded = e.id;
      this.pattern.reset(e.pattern);
      this.pattern.select(e.pattern.length);
      this.body.reset(body);
    } else {
      if (this.pattern.text !== e.pattern) this.pattern.replace(e.pattern);
      if (this.body.text !== body) this.body.replace(body);
    }
  }

  draw(d: Drawn, parts: PageParts, v: View, r: Rect, zone: LiteZone | null, act: (fn: () => void) => void): void {
    this.load();
    const narrow = r.w < 900;
    const railW = narrow ? 74 : 228;
    this.rail(d, parts, { ...r, w: railW }, narrow, zone === 'rail', act);
    const left = r.x + railW + (narrow ? 12 : 22);
    const room = r.x + r.w - left;
    const listW = Math.round((room - 26) * (narrow ? 0.44 : 0.51));
    this.entries(d, v, { x: left, y: r.y, w: listW, h: r.h }, zone, act);
    this.detail(d, parts, v, { x: left + listW + 26, y: r.y, w: room - listW - 26, h: r.h }, zone === 'detail', act);
    // Where it was left (place.ts), for the next time.
    const list = this.list;
    const i = this.index(list);
    const mark = this.at[this.kind] !== undefined && list[i] ? markOf(listEntries(this.doc, this.kind), list[i]!.id, i) : null;
    if (mark) this.marks[this.kind] = mark;
    else delete this.marks[this.kind];
    if (placeOf(this.h.name)?.scroll !== this.from || mark) keepPlace(this.h.name, { kind: this.kind, rows: { ...this.marks }, scroll: this.from });
  }

  private rail(d: Drawn, parts: PageParts, r: Rect, narrow: boolean, active: boolean, act: (fn: () => void) => void): void {
    const count = (k: LiteKind): number => this.doc.nodes.reduce((n, x) => n + (x.type === 'entry' && x.kind === k ? 1 : 0), 0);
    parts.put(d, this.ui, 'pe-rail', 8, r, [this.kind, active, KINDS.map(count)], (s, hots) => {
      s.raw(`<rect x="${r.x + r.w - 1}" y="${r.y}" width="1" height="${r.h}" fill="${LK.rule}"/>`);
      if (!narrow) caption(s, r.x + 12, r.y + 6, 'Kinds');
      const f = display(13.5, 0.14);
      KINDS.forEach((k, i) => {
        const b = { x: r.x, y: r.y + 26 + i * 40, w: r.w - 18, h: 40 };
        const on = k === this.kind;
        const color = on ? LK.on : this.ui.hot === `kind-${k}` ? LK.text : LK.item;
        if (on && active) s.box({ x: b.x + 2, y: b.y + 12, w: 2, h: 16 }, { r: 1, fill: [LK.skOn] });
        s.icon(b.x + 10, b.y + 11.5, 17, k, color, 1.4, on ? 1 : 0.6);
        if (!narrow) label(s, b.x + 37, baseline(f, b.y + 13, 13.5), KIND_LABELS[k], KIND_LETTERS[k], f, { color, shadow: on ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [] }, on);
        s.text(b.x + b.w - (narrow ? 0 : 10), baseline(serif(14, false), b.y + 13, 14), String(count(k)), serif(14, false), { color: on ? LK.dim : LK.faint, anchor: 'end' });
        hots.push({ id: `kind-${k}`, rect: b, press: () => act(() => (this.selectKind(k), this.h.focus('rail'))) });
      });
    });
  }

  /** Rows of a list in view, for a page of it. */
  rows(v: View, h: number): number {
    return Math.max(1, Math.floor(h / this.rowH(v)));
  }
  private rowH(v: View): number {
    const { h } = cellOf(v);
    return Math.round((2 * h + 14) * v.dpr) / v.dpr;
  }
  private entries(d: Drawn, v: View, r: Rect, zone: LiteZone | null, act: (fn: () => void) => void): void {
    const { w: cw, h: ch } = cellOf(v);
    const list = this.list;
    const n = list.length + 1;
    const H = this.rowH(v);
    const show = this.rows(v, r.h);
    const at = this.index(list);
    if (this.reveal) {
      if (at < this.from) this.from = at;
      if (at >= this.from + show) this.from = at - show + 1;
      this.reveal = false;
    }
    this.from = clamp(this.from, 0, Math.max(0, n - show));
    const ops: Op[] = [];
    const cols = Math.floor((r.w - 34) / cw);
    const cut = (t: string): string => (t.length > cols ? `${t.slice(0, Math.max(0, cols - 1))}…` : t);
    const x = (r.x + 14) / cw;
    const colors = this.h.colors();
    for (let i = this.from; i < Math.min(n, this.from + show + 1); i++) {
      const top = r.y + (i - this.from) * H;
      const y = (top + 5) / ch;
      const on = i === at;
      const color = on ? (zone === 'list' ? INK.on : INK.idle) : INK.item;
      if (on) ops.push(['r', r.x / cw, top / ch, (r.w - 14) / cw, H / ch, INK.lit]);
      if (on && zone === 'list') ops.push(['r', (r.x + 4) / cw, (top + H / 2 - 8) / ch, 2 / cw, 16 / ch, INK.warn]);
      ops.push(['r', r.x / cw, (top + H) / ch, (r.w - 14) / cw, 1 / v.dpr / ch, INK.rule]);
      const e = list[i];
      if (!e) {
        ops.push(['t', x, (top + (H - ch) / 2) / ch, cut(`+ New ${KIND_ONE[this.kind]}`), on ? color : INK.faint, ITALIC]);
        continue;
      }
      const bad = validateEntry(e, { patternVisited: this.seen(e.id) });
      const flag = bad ? INK.bad : entryWarning(e) ? INK.warn : 0;
      if (flag) ops.push(['r', x, (top + 5 + ch / 2 - 3) / ch, 6 / cw, 6 / ch, flag]);
      const px = x + (flag ? 16 / cw : 0);
      if (e.kind === 'macro') {
        const k = keyLabel(e.pattern);
        const t = cut(e.pattern === '' ? 'unbound' : k.custom ? e.pattern : k.text);
        ops.push(['r', px, y, t.length + 1.4, 1, INK.chip], ['t', px + 0.7, y, t, color, e.pattern === '' || k.custom ? ITALIC : 0]);
      } else ops.push(['t', px, y, cut(e.pattern || ' '), color, 0]);
      const body = cut(previewLine(e.kind, e.body));
      const hl = e.kind === 'highlight' ? this.shown(parseHighlight(e.body), colors) : null;
      if (hl?.bg) ops.push(['r', x, y + 1, body.length, 1, ink(hl.bg)]);
      ops.push(['t', x, y + 1, body, hl ? ink(hl.fg) : on ? INK.idle : INK.dim, hl?.under ? UNDERLINE : 0]);
    }
    if (n > show) {
      const h = Math.max(24, (r.h * show) / n);
      ops.push(['r', (r.x + r.w - 7) / cw, (r.y + ((r.h - h) * this.from) / (n - show)) / ch, 5 / cw, h / ch, CODE.thumb]);
    }
    d.cells.push({ id: 'pe-list', z: 9, clip: r, ops });
    d.hots.push({
      id: 'pe-list', rect: r, cursor: 'pointer',
      press: (_x, y, clicks) =>
        act(() => {
          const i = this.from + Math.floor((y - r.y) / H);
          if (i >= n) return this.h.focus('list');
          const again = i === this.index();
          this.move(i);
          if (i === n - 1) this.add();
          else if (again || clicks > 1) this.open(i);
          else this.h.focus('list');
        }),
      wheel: (k) => ((this.from += Math.sign(k) * Math.max(1, Math.round(Math.abs(k) / 2))), this.ui.changed()),
    });
  }
  /** A highlight's colours as the game shows them. */
  private shown(s: HighlightSpec | null, c: ReturnType<LiteHost['colors']>): { fg: string; bg: string | null; under: boolean } | null {
    if (!s || (!s.fg && !s.bg && !s.styles.length)) return null;
    let fg = s.fg ? c.ansi[ansiIndex(s.fg)]! : c.fg;
    let bg = s.bg ? c.ansi[ansiIndex(s.bg)]! : null;
    if (s.styles.includes('reverse')) [fg, bg] = [bg ?? c.bg, fg];
    return { fg, bg, under: s.styles.includes('underscore') };
  }

  private detail(d: Drawn, parts: PageParts, v: View, r: Rect, focus: boolean, act: (fn: () => void) => void): void {
    const e = this.cur;
    const { ui, field } = this;
    const ch = cellOf(v).h;
    const at = focus ? field : null;
    if (!e) {
      parts.put(d, ui, 'pe-detail', 8, r, [this.kind, this.list.length], (s, hots) => {
        const f = serif(18);
        const lines = wrap(f, sentinelPrompt(this.kind, this.list.length), r.w);
        lines.forEach((l, i) => s.text(r.x + r.w / 2, r.y + 70 + i * 23, l, f, { color: LK.dim, anchor: 'middle' }));
        button(s, hots, r.x + r.w / 2 - 70, r.y + 73 + lines.length * 23, { id: 'pe-add', label: `New ${KIND_ONE[this.kind]}`, icon: 'plus', small: true, press: () => act(() => this.add()) }, ui.hot);
      });
      return;
    }
    const labels = FIELD_LABELS[e.kind];
    const bad = validateEntry(e, { patternVisited: this.seen(e.id) });
    const warn = entryWarning(e);
    const k = e.kind === 'macro' ? keyLabel(e.pattern) : null;
    const line = Math.max(36, ch + 14);
    const pr = { x: r.x, y: r.y + 21, w: r.w, h: line };
    const notes = [bad, warn].filter((t) => t !== null).flatMap((t) => wrap(serif(15.5), t, r.w - 16).map((l, i) => ({ l, first: i === 0, color: t === bad ? LK.danger : LK.accent })));
    const notesH = notes.length ? 8 + notes.length * 21 : 0;
    const by = r.y + 21 + (k ? 40 : line) + 14 + 17;
    const br = { x: r.x, y: by + 4, w: r.w, h: Math.max(60, r.y + r.h - by - 4 - notesH) };
    const go = (f: DetailField, then?: () => void) => (): void =>
      act(() => {
        if (this.field === 'pattern' && f !== 'pattern') this.leavePattern();
        this.field = f;
        this.h.focus('detail');
        then?.();
      });
    const colors = this.h.colors();
    parts.put(d, ui, 'pe-detail', 8, r, [e.kind, at, k, notes, br, e.kind === 'highlight' ? [e.pattern, e.body, this.styleAt, this.cell, colors] : 0], (s, hots) => {
      caption(s, r.x, r.y + 4, labels.pattern);
      if (k) {
        const f = k.hint ? serif(16) : mono(15);
        const b = { x: r.x, y: r.y + 21, w: Math.max(110, 40 + host.measure(f.family, false, !!f.italic, f.size, 0, k.text)), h: 40 };
        well(s, b, at === 'key' || ui.hot === 'pe-key');
        s.text(b.x + b.w / 2, baseline(f, b.y + 11, 18), k.text, f, { color: k.hint ? LK.dim : LK.text, anchor: 'middle' });
        s.text(b.x + b.w + 14, baseline(serif(15), b.y + 10, 20), 'Choose it, then press the key.', serif(15), { color: LK.dim });
        hots.push({ id: 'pe-key', rect: b, press: go('key', () => this.h.bind(e, false)) });
      } else well(s, pr, at === 'pattern');
      if (e.kind !== 'highlight') {
        caption(s, r.x, by - 13, labels.body);
        well(s, br, at === 'body');
        let y = br.y + br.h + 8;
        for (const l of notes) this.note(s, r.x, y, l), (y += 21);
        return;
      }
      let y = pr.y + pr.h + 16;
      const spec = parseHighlight(e.body);
      if (!spec && e.body.trim()) {
        for (const l of wrap(serif(15), `Kept as written: ${e.body}. Choosing a style or colour replaces it.`, r.w)) s.text(r.x, baseline(serif(15), y, 20), l, serif(15), { color: LK.dim }), (y += 20);
        y += 8;
      }
      caption(s, r.x, y, 'Style');
      y += 20;
      let x = r.x;
      HL_STYLES.forEach((st, i) => {
        const on = !!spec?.styles.includes(st);
        const f = serif(16.5, false);
        const w = 26 + host.measure(f.family, false, false, f.size, 0, HL_STYLE_NAMES[st]);
        const b = { x, y, w, h: 26 };
        if (at === 'style' && this.styleAt === i) s.box({ x: x - 3, y: y - 1, w: w + 8, h: 28 }, { r: 4, border: LK.skOn });
        s.box({ x, y: y + 4, w: 18, h: 18 }, { r: 4, fill: ['rgba(6,5,4,.42)'], border: 'rgba(255,214,160,.26)' });
        if (on) s.icon(x + 3, y + 7, 12, 'check', LK.accent, 2);
        s.text(x + 26, baseline(f, y + 3, 20), HL_STYLE_NAMES[st], f, { color: LK.text });
        hots.push({ id: `pe-style-${i}`, rect: b, press: go('style', () => ((this.styleAt = i), this.style(i))) });
        x += w + 22;
      });
      y += 26 + 16;
      (['text', 'bg'] as const).forEach((dim, g) => {
        const gx = r.x + g * (68 + 34);
        s.text(gx, baseline(display(9.5, 0.2), y, 10), dim === 'text' ? 'Text' : 'Back', display(9.5, 0.2), { color: LK.dim });
        const pick = spec?.[dim === 'text' ? 'fg' : 'bg'];
        HL_COLORS.forEach((_, row) => {
          for (const c of [0, 1] as const) {
            const b = { x: gx + c * 38, y: y + 18 + row * 26, w: 30, h: 20 };
            s.box(b, { r: 4, fill: [colors.ansi[ansiIndex({ row, bright: c })]!], shadow: [{ spread: 1, color: 'rgba(0,0,0,.45)', inset: true }, { y: 1, color: 'rgba(255,255,255,.18)', inset: true }] });
            if (at === dim && this.cell[dim].r === row && this.cell[dim].c === c) s.box({ x: b.x - 3, y: b.y - 3, w: 36, h: 26 }, { r: 6, border: LK.skOn });
            if (pick && pick.row === row && pick.bright === c) s.raw(`<path d="M${b.x + 9.5} ${b.y + 10.5}l4 4l7 -9" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="4"/><path d="M${b.x + 9.5} ${b.y + 10.5}l4 4l7 -9" fill="none" stroke="#fff" stroke-width="2"/>`);
            hots.push({ id: `pe-${dim}-${row}-${c}`, rect: b, press: go(dim, () => ((this.cell[dim] = { r: row, c }), this.pick(dim))) });
          }
        });
      });
      y += 18 + HL_COLORS.length * 26 + 14;
      const show = { x: r.x, y, w: r.w, h: 42 };
      well(s, show, false, colors.bg);
      caption(s, show.x + 14, y + 16, 'Shows as');
      const look = this.shown(spec, colors) ?? { fg: colors.fg, bg: null, under: false };
      const f = mono(13.5);
      const t = fit(f, showsAs(e.pattern), r.w - 130);
      const tx = show.x + 104;
      const w = host.measure('Hack', false, false, 13.5, 0, t);
      if (look.bg) s.box({ x: tx, y: y + 11, w, h: 20 }, { fill: [look.bg] });
      s.text(tx, baseline(f, y + 11, 20), t, f, { color: look.fg });
      if (look.under) s.raw(`<rect x="${tx}" y="${y + 28}" width="${w}" height="1" fill="${look.fg}"/>`);
      y += 42 + 10;
      for (const l of notes) this.note(s, r.x, y, l), (y += 21);
    });
    const changed = (): void => ui.changed();
    const add = (o: ReturnType<CodeView['draw']>): void => void (d.cells.push(o.cells), d.hots.push(...o.hots));
    if (!k) add(this.views.pattern.draw(v, ui, pr, { focus: at === 'pattern', z: 9 }, go('pattern'), changed));
    if (e.kind !== 'highlight') add(this.views.body.draw(v, ui, { x: br.x + 1, y: br.y + 4, w: br.w - 2, h: br.h - 8 }, { focus: at === 'body', z: 9 }, go('body'), changed));
  }
  private note(s: Parameters<typeof caption>[0], x: number, y: number, n: { l: string; first: boolean; color: string }): void {
    if (n.first) s.raw(`<circle cx="${x + 3}" cy="${y + 11}" r="3" fill="${n.color}"/>`);
    s.text(x + 14, baseline(serif(15.5), y, 21), n.l, serif(15.5), { color: n.color });
  }
}
