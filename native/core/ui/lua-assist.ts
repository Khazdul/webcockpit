// What helps one who writes a script (src/editor/lua-cm.ts, on the web's own
// tables): the list of names with their description, what a call takes, the
// fields of a snippet, a name's right spelling, and a name's text under the
// mouse. All of it is drawn in cells: it comes with the letter that was typed.

import { isolateHistory } from '@codemirror/commands';
import { type ChangeDesc, Transaction } from '@codemirror/state';
import { type ApiDoc, completeLua, nameAt, stillCompletes } from '../../../src/editor/lua-api';
import { caseCorrection } from '../../../src/editor/lua-case';
import { luaHighlightLine } from '../../../src/editor/lua-highlight';
import { reopensAfter } from '../../../src/editor/lua-reopen';
import { type Signature, callContext, paramLabel, signatureFor } from '../../../src/editor/lua-sig';
import { type SettingDecl, parseHeader } from '../../../src/scripts/header';
import { wrapWords } from '../../../src/scripts/help-text';
import { BOLD, ITALIC, type Op } from '../scene';
import type { Buffer } from './buffer';
import { CLASS_INK, cellOf, ink } from './code-view';
import { UNIT, known, luaClass } from './lang-lua';
import type { Rect } from './svg';
import type { Cells, Hot, Ui, View } from './ui';

const POP = {
  bg: ink('#1d1712'), edge: ink('#6b5638'), lit: ink('#ffe2b4', 0.16), sel: ink('#ffcf8f', 0.2), text: ink('#d8d0c2'), head: ink('#ffe6bf'), dim: ink('#a8987f'), faint: ink('#7d705d'), thumb: ink('#ffd6a0', 0.25),
};
const ROWS = 10;
/** How far back a call is looked for. */
const SCAN = 4000;
const WORD_END = /^[(.: \n,)]/;

export interface Option {
  label: string;
  detail: string;
  doc: ApiDoc;
  /** `${1:name}` fields, `${0}` the last stop, `\t` one indent. */
  template?: string;
}
interface List {
  /** Where the name begins, and as far as it was typed when the list was made. */
  from: number;
  word: string;
  options: Option[];
  at: number;
  top: number;
}
type Field = { n: number; from: number; to: number };

const detailOf = (d: ApiDoc, method: boolean): string => (d.kind === 'function' ? (d.params ? `(${(method ? d.params.slice(1) : d.params).map(paramLabel).join(', ')})` : d.sig.slice(d.name.length).replace(/ → .*/, '')) : d.lua && d.kind === 'table' ? 'library' : '');
/** The options as the web's list has them: the client's own names, keywords, Lua's; each by the letters. */
export function optionsOf(list: readonly ApiDoc[], word: string, method: boolean): Option[] {
  const boost = (d: ApiDoc): number => (d.kind === 'keyword' ? 1 : d.lua ? 2 : 0);
  const short = (d: ApiDoc): string => (method ? d.name.slice(Math.max(d.name.indexOf('.'), d.name.indexOf(':')) + 1) : d.name);
  const near = (d: ApiDoc): number => (short(d).startsWith(word) ? 0 : 1);
  return [...list]
    .sort((a, b) => near(a) - near(b) || boost(a) - boost(b) || (short(a) < short(b) ? -1 : 1))
    .flatMap((d): Option[] => (d.snippets ? d.snippets.map((q) => ({ label: d.name, detail: q.detail, doc: d, template: q.template })) : [{ label: short(d), detail: d.kind === 'keyword' ? '' : detailOf(d, method), doc: d }]));
}

/** A template laid out behind an indentation: its text and its fields. */
export function expand(template: string, indent: string): { text: string; fields: Field[] } {
  const fields: Field[] = [];
  let text = '';
  const src = template.replace(/\n/g, `\n${indent}`).replace(/\t/g, ' '.repeat(UNIT));
  let last = 0;
  for (const m of src.matchAll(/\$\{(\d+)(?::([^}]*))?\}/g)) {
    text += src.slice(last, m.index);
    fields.push({ n: +m[1]! || Infinity, from: text.length, to: text.length + (m[2]?.length ?? 0) });
    text += m[2] ?? '';
    last = m.index + m[0].length;
  }
  return { text: text + src.slice(last), fields: fields.sort((a, b) => a.n - b.n) };
}

export class LuaAssist {
  list: List | null = null;
  sig: { sig: Signature; pos: number; open: number } | null = null;
  private quiet = -1;
  private fields: Field[] = [];
  private field = 0;
  private hover: { doc: ApiDoc; pos: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly refused = new Set<string>();
  private spots: { pos: number; typed: string }[] = [];
  private typing: number | null = null;
  private busy = false;
  private header: { text: string; settings: readonly SettingDecl[] } = { text: '', settings: [] };
  constructor(private readonly ui: Ui, private readonly buf: () => Buffer) {}

  dispose(): void {
    clearTimeout(this.timer);
  }

  // -------------------------------------------------------- after an edit

  private settings(): readonly SettingDecl[] {
    // The header is the comment lines on top: only they are read.
    const { doc } = this.buf().state;
    let n = 0;
    for (let i = 1; i <= doc.lines; i++) {
      const l = doc.line(i);
      if (l.text.trim() && !/^\s*--/.test(l.text)) break;
      n = l.to;
    }
    const text = doc.sliceString(0, n);
    if (text !== this.header.text) this.header = { text, settings: parseHeader(text).header.settings };
    return this.header.settings;
  }
  private ask(explicit: boolean): void {
    const { state } = this.buf();
    const { head, empty } = state.selection.main;
    this.list = null;
    if (!empty) return;
    const line = state.doc.lineAt(head);
    const before = line.text.slice(0, head - line.from);
    const r = completeLua(before, explicit, this.settings());
    if (!r) return;
    const word = before.slice(r.from);
    this.list = { from: line.from + r.from, word, options: optionsOf(r.options, word, r.method === true), at: 0, top: 0 };
  }
  private call(): LuaAssist['sig'] {
    const { state } = this.buf();
    const { head, empty } = state.selection.main;
    if (!empty) return null;
    const base = state.doc.lineAt(Math.max(0, head - SCAN)).from;
    const ctx = callContext(state.sliceDoc(base, head));
    const sig = ctx && signatureFor(ctx);
    return sig ? { sig, pos: base + ctx.from, open: base + ctx.open } : null;
  }

  /** Every change of the text or of the caret comes by here. */
  after(tr: Transaction): void {
    if (this.buf().readOnly) return;
    this.leaveHover();
    const { changes } = tr;
    const was = this.list;
    if (tr.docChanged) this.map(changes);
    // The list.
    if (reopensAfter(tr, was !== null) && !tr.isUserEvent('input.paste')) {
      const head = tr.newSelection.main.head;
      if (was && head >= was.from && tr.isUserEvent('input.type') && stillCompletes(was.word, tr.newDoc.sliceString(was.from, head))) {
        const now = tr.newDoc.sliceString(was.from, head).toLowerCase();
        const options = was.options.filter((o) => o.label.toLowerCase().startsWith(now));
        const exact = options.some((o) => o.doc.kind === 'keyword' && o.label === now);
        this.list = options.length && !exact ? { ...was, options, at: 0, top: 0 } : null;
      } else this.ask(false);
    } else if (tr.docChanged || tr.selection) this.list = null;
    this.after2(tr);
    if (tr.docChanged || tr.selection) this.spell(tr);
  }
  private map(c: ChangeDesc): void {
    this.spots = this.spots.map((s) => ({ ...s, pos: c.mapPos(s.pos, -1) }));
    if (this.typing !== null) this.typing = c.mapPos(this.typing, -1);
    if (this.quiet >= 0) this.quiet = c.mapPos(this.quiet, -1);
    this.fields = this.fields.map((f) => ({ n: f.n, from: c.mapPos(f.from, -1), to: c.mapPos(f.to, 1) }));
  }
  /** What the call takes: from its bracket on, till one leaves it or Esc. */
  private after2(tr: Transaction): void {
    const { head } = tr.newSelection.main;
    if (this.fields.length && !this.fields.some((f) => head >= f.from && head <= f.to)) this.fields = [];
    if (!tr.docChanged && !tr.selection) return;
    const typed = tr.docChanged && (tr.isUserEvent('input') || tr.isUserEvent('delete'));
    if (!this.sig && !typed) return;
    const next = this.call();
    if (typed) tr.changes.iterChanges((_a, _b, _c, _d, ins) => void (/[(,]/.test(ins.toString()) && (this.quiet = -1)));
    this.sig = next && next.open !== this.quiet ? next : null;
  }
  /** A known name in the wrong case is put right when its word is done, as an undo step of its own; one turned back stays. */
  private spell(tr: Transaction): void {
    if (this.busy) return;
    let end: number | null = null;
    if (tr.docChanged) {
      this.spots = this.spots.filter((s) => {
        if (tr.newDoc.sliceString(s.pos, s.pos + s.typed.length) !== s.typed) return true;
        this.refused.add(s.typed);
        return false;
      });
      if (!tr.isUserEvent('input') || tr.isUserEvent('input.complete')) return;
      tr.changes.iterChanges((_fa, _ta, fb, tb, ins) => {
        const t = ins.toString();
        if (WORD_END.test(t)) (end = fb), (this.typing = null);
        else if (/^\w+$/.test(t)) this.typing = tb;
      });
    } else if (this.typing !== null && tr.newSelection.main.head !== this.typing) {
      end = this.typing;
      this.typing = null;
    }
    if (end === null || !/\w/.test(tr.newDoc.sliceString(end - 1, end))) return;
    const fix = caseCorrection(tr.newDoc.toString(), end, this.refused);
    if (!fix) return;
    this.busy = true;
    this.spots.push({ pos: fix.from, typed: fix.typed });
    this.buf().apply({ changes: { from: fix.from, to: fix.to, insert: fix.canonical }, annotations: [isolateHistory.of('full'), Transaction.userEvent.of('input.autocorrect')] });
    this.busy = false;
  }

  // ---------------------------------------------------------------- keys

  private choose(o: Option): void {
    const buf = this.buf();
    const { state } = buf;
    const at = this.list!.from;
    const head = state.selection.main.head;
    this.list = null;
    if (!o.template) {
      buf.apply({ changes: { from: at, to: head, insert: o.label }, selection: { anchor: at + o.label.length }, userEvent: 'input.complete' });
      return;
    }
    const line = state.doc.lineAt(at);
    const { text, fields } = expand(o.template, /^[ \t]*/.exec(line.text)![0]);
    this.fields = [];
    buf.apply({ changes: { from: at, to: head, insert: state.toText(text) }, selection: { anchor: at + text.length }, userEvent: 'input.complete' });
    this.fields = fields.map((f) => ({ n: f.n, from: at + f.from, to: at + f.to }));
    this.go(0);
  }
  private go(i: number): boolean {
    const f = this.fields[i];
    if (!f) return false;
    this.field = i;
    const all = this.fields;
    this.buf().select(f.from, f.to);
    // The last stop: the snippet is written.
    this.fields = i === all.length - 1 ? [] : all;
    return true;
  }
  private step(by: number): void {
    const l = this.list!;
    const n = l.options.length;
    l.at = Math.abs(by) === 1 ? (l.at + by + n) % n : Math.max(0, Math.min(n - 1, l.at + by));
    this.seen();
  }
  private seen(): void {
    const l = this.list!;
    l.top = Math.max(Math.min(l.top, l.at), l.at - ROWS + 1, 0);
  }

  /** True when the key was for what is open here. */
  key(name: string): boolean {
    const { list } = this;
    this.leaveHover();
    if (name === 'Ctrl+Space') return this.ask(true), true;
    if (name === 'Ctrl+Shift+Space') return (this.quiet = -1), (this.sig = this.call()), true;
    if (list) {
      const by = { ArrowUp: -1, ArrowDown: 1, PageUp: -ROWS, PageDown: ROWS }[name];
      if (by) return this.step(by), true;
      if (name === 'Enter' || name === 'NumpadEnter' || name === 'Tab') return this.choose(list.options[list.at]!), true;
    }
    if (name === 'Tab' && this.fields.length) return this.go(this.field + 1);
    if (name === 'Shift+Tab' && this.fields.length && this.field > 0) return this.go(this.field - 1);
    if (name === 'Escape') return this.shut();
    return false;
  }
  /** Closes the innermost thing that is open; false when nothing is. */
  shut(): boolean {
    if (this.list) return (this.list = null), true;
    if (this.sig) return (this.quiet = this.sig.open), (this.sig = null), true;
    if (this.fields.length) return (this.fields = []), true;
    return false;
  }
  away(): void {
    this.list = this.sig = null;
    this.leaveHover();
  }

  // --------------------------------------------------------------- mouse

  private leaveHover(): void {
    clearTimeout(this.timer);
    if (this.hover) this.ui.changed();
    this.hover = null;
  }
  /** The mouse rests at a place of the text (null: beside it). */
  rest(pos: number | null): void {
    const { state } = this.buf();
    const line = pos === null ? null : state.doc.lineAt(pos);
    const hit = line && nameAt(line.text, pos! - line.from);
    if (hit && this.hover?.doc === hit.doc && this.hover.pos === line!.from + hit.from) return;
    this.leaveHover();
    if (!hit) return;
    this.timer = setTimeout(() => {
      this.hover = { doc: hit.doc, pos: line!.from + hit.from };
      this.ui.changed();
    }, 350);
  }

  // ------------------------------------------------------------- drawing

  private words(d: ApiDoc, w: number): Line[] {
    const out: Line[] = d.sig.split('\n').flatMap((l) => wrapWords(l, w).map((t) => [t, POP.head, BOLD] as const)).map((t) => [t]);
    const add = (t: string, color = POP.text): void => void wrapWords(t, w).forEach((l) => out.push([[l, color, 0]]));
    if (d.doc) out.push([]), add(d.doc);
    if (d.params?.length) {
      out.push([]);
      for (const p of d.params) wrapWords(`${p.name} (${p.type}) ${p.doc}`, w).forEach((l, i) => out.push(i ? [[`  ${l}`, POP.text, 0]] : [[p.name, POP.head, 0], [l.slice(p.name.length), POP.text, 0]]));
    }
    if (d.returns) out.push([]), add(`Returns ${d.returns}`, POP.dim);
    if (d.example) {
      out.push([]);
      for (const l of d.example.split('\n')) {
        const line: Line = [];
        let at = 0;
        for (const t of luaHighlightLine(l, known)) {
          if (t.from > at) line.push([l.slice(at, t.from), POP.text, 0]);
          line.push([l.slice(t.from, t.to), CLASS_INK(luaClass(t.cls)) ?? POP.text, 0]);
          at = t.to;
        }
        line.push([l.slice(at), POP.text, 0]);
        out.push(line);
      }
    }
    return out;
  }

  /** The plates over the text; `at`: where a place of the text is drawn (px), `room`: what they stay in. */
  draw(v: View, z: number, room: Rect, at: (pos: number) => { x: number; y: number } | null): { cells: Cells[]; hots: Hot[] } {
    const out = { cells: [] as Cells[], hots: [] as Hot[] };
    const { w: cw, h: ch } = cellOf(v);
    const snap = (n: number): number => Math.round(n * v.dpr) / v.dpr;
    /** A plate of `w` by `h` cells at `x`, `y`; what is in it is told from its corner. */
    const plate = (id: string, x: number, y: number, w: number, h: number, inside: Op[]): Rect => {
      const r = { x: snap(x), y: snap(y), w: w * cw, h: h * ch };
      const [X, Y] = [r.x / cw, r.y / ch];
      const px = 1 / v.dpr;
      const ops: Op[] = [['r', X, Y, w, h, POP.bg], ['r', X, Y, w, px / ch, POP.edge], ['r', X, Y + h - px / ch, w, px / ch, POP.edge], ['r', X, Y, px / cw, h, POP.edge], ['r', X + w - px / cw, Y, px / cw, h, POP.edge], ['r', X, Y + px / ch, w, px / ch, POP.lit]];
      for (const o of inside) ops.push([o[0], o[1] + X, o[2] + Y, ...o.slice(3)] as unknown as Op);
      out.cells.push({ id, z, clip: r, ops });
      return r;
    };
    const lines = (list: Line[]): Op[] =>
      list.flatMap((l, i) => {
        let x = 1;
        return l.filter(([t]) => t).map(([t, color, flags]): Op => {
          const op: Op = ['t', x, i + 0.4, t, color, flags];
          x += t.length;
          return op;
        });
      });
    const wide = (list: Line[]): number => Math.max(0, ...list.map((l) => l.reduce((n, [t]) => n + t.length, 0))) + 2;
    const most = (px: number): number => Math.max(20, Math.floor(px / cw));

    const { list, sig, hover } = this;
    if (list) {
      const o = at(list.from);
      if (!o) return out;
      const rows = Math.min(ROWS, list.options.length);
      const w = Math.min(most(room.w) - 2, Math.max(28, ...list.options.map((q) => q.label.length + (q.detail ? q.detail.length + 3 : 0))) + 3);
      const h = rows + 0.5;
      const x = Math.max(room.x, Math.min(o.x - cw, room.x + room.w - w * cw));
      const under = o.y + ch + h * ch <= room.y + room.h;
      const y = under ? o.y + ch + 2 : Math.max(room.y, o.y - h * ch - 2);
      const ops: Op[] = [];
      const typed = list.word.length;
      list.options.slice(list.top, list.top + rows).forEach((q, k) => {
        const on = list.top + k === list.at;
        if (on) ops.push(['r', 0.3, k + 0.25, w - 0.6, 1, POP.sel]);
        ops.push(['t', 1, k + 0.25, q.label.slice(0, typed), on ? POP.head : POP.dim, BOLD], ['t', 1 + Math.min(typed, q.label.length), k + 0.25, q.label.slice(typed), on ? POP.head : POP.text, 0]);
        const left = w - q.label.length - 5;
        const t = q.detail.length > left ? `${q.detail.slice(0, Math.max(0, left - 1))}…` : q.detail;
        if (t && left > 3) ops.push(['t', w - 2 - t.length, k + 0.25, t, on ? POP.dim : POP.faint, 0]);
      });
      const n = list.options.length;
      if (n > rows) ops.push(['r', w - 0.7, 0.25 + ((rows * list.top) / n), 0.35, (rows * rows) / n, POP.thumb]);
      const r = plate('assist-list', x, y, w, h, ops);
      list.options.slice(list.top, list.top + rows).forEach((q, k) => out.hots.push({
        id: `assist-${k}`, rect: { x: r.x, y: r.y + (k + 0.25) * ch, w: r.w, h: ch },
        press: () => (this.choose(q), this.ui.changed()),
        wheel: (by) => ((list.top = Math.max(0, Math.min(n - rows, list.top + by))), (list.at = Math.max(list.top, Math.min(list.top + rows - 1, list.at))), this.ui.changed()),
      }));
      // What the chosen one is, on the side with room.
      const right = room.x + room.w - (r.x + r.w) - 4;
      const left = r.x - room.x - 4;
      const dw = Math.min(56, Math.max(most(Math.max(right, left)), 0)) - 2;
      const doc = list.options[list.at]!.doc;
      if (Math.max(right, left) > 26 * cw && (doc.doc || doc.params)) {
        const all = this.words(doc, dw - 2);
        const text = all.slice(0, Math.max(3, Math.floor((room.h - ch) / ch)));
        const iw = Math.min(dw, wide(text));
        const ih = text.length + 0.8;
        plate('assist-info', right >= left ? r.x + r.w + 4 : r.x - 4 - iw * cw, Math.max(room.y, Math.min(r.y, room.y + room.h - ih * ch)), iw, ih, lines(text));
      }
      return out;
    }
    const about = (pos: number, text: Line[], id: string): void => {
      const o = at(pos);
      if (!o) return;
      const w = wide(text);
      const fit = text.slice(0, Math.max(2, Math.floor(room.h / ch) - 2));
      const h = fit.length + 0.8;
      const over = o.y - h * ch - 2 >= room.y;
      plate(id, Math.max(room.x, Math.min(o.x - cw, room.x + room.w - w * cw)), over ? o.y - h * ch - 2 : o.y + ch + 2, w, h, lines(fit));
    };
    const w = Math.min(64, most(room.w) - 4);
    if (hover) about(hover.pos, this.words(hover.doc, w), 'assist-hover');
    else if (sig) {
      const { name, params, active, returns, doc } = sig.sig;
      const head: Line = [[`${name}(`, POP.dim, 0]];
      params.forEach((p, i) => head.push([i ? ', ' : '', POP.dim, 0], [paramLabel(p), i === active ? POP.head : POP.dim, i === active ? BOLD : 0]));
      head.push([`)${returns}`, POP.dim, 0]);
      const p = params[active];
      const text = p ? wrapWords(`${p.name} (${p.type}) ${p.doc}`, w) : wrapWords(doc.doc, w);
      about(sig.pos, [head, ...text.map((t): Line => [[t, POP.text, p ? 0 : ITALIC]])], 'assist-sig');
    }
    return out;
  }
}
type Line = (readonly [string, number, number])[];
