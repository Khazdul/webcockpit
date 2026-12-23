// A `Buffer` drawn in cells (the game text's own letters): the web's code
// look (src/editor/look-code.css) with line numbers, problems at their
// lines, matches and the caret; and what the mouse does in it.

import { type Op, BOLD, ITALIC, UNDERLINE, hex } from '../scene';
import { type Buffer, type Problem, type Row, colOf } from './buffer';
import type { Rect } from './svg';
import type { Cells, Hot, Ui, View } from './ui';

/** `#rrggbb` as an op's colour; `a`: how much of it covers. */
export const ink = (css: string, a = 1): number => hex(css) + Math.round((1 - a) * 255) * 0x1000000;
export const CODE = {
  text: ink('#d8d0c2'), number: ink('#5a5348'), numberOn: ink('#a8987f'), gutter: ink('#0b0908', 0.75), line: ink('#ffd6a0', 0.05), edge: ink('#ffcf8f', 0.3),
  selection: ink('#ffc882', 0.26), caret: ink('#ffd9a0'), match: ink('#ffc86e', 0.18), hit: ink('#ffc86e', 0.3), brace: ink('#ffd6a0', 0.28),
  bad: ink('#e0705a'), warn: ink('#e9c47c'), thumb: ink('#ffd6a0', 0.22), faint: ink('#6d6252'),
} as const;
const TOKENS: Record<string, number> = {
  cmd: ink('#e6b874'), kw: ink('#e6b874'), str: ink('#a9c98e'), comment: ink('#6f6a5e'), num: ink('#d99a6c'), code: ink('#d99a6c'),
  var: ink('#8fcfd2'), std: ink('#8fcfd2'), fn: ink('#8fcfd2'), brace: ink('#b5a58a'), delim: ink('#b5a58a'), op: ink('#b5a58a'),
};
/** The manual's lines (src/editor/help.ts). */
Object.assign(TOKENS, { 'help-group': ink('#9a8b76'), 'help-heading': ink('#e9c47c'), 'help-syntax': ink('#fff1d8'), 'help-note': ink('#9a8b76') });
/** A class's colour, for text beside the editor. */
export const CLASS_INK = (cls: string): number | undefined => TOKENS[cls];
const STYLE: Record<string, number> = { comment: ITALIC, 'help-heading': BOLD, 'help-syntax': BOLD, 'help-note': ITALIC };
/** A comment's line in a profile, which its tokenizer leaves alone. */
const NOTE = /^\s*#nop\b/i;

export interface CodeLook {
  focus: boolean;
  numbers?: boolean;
  problems?: readonly Problem[];
  /** Shown while the text is empty. */
  hint?: string;
  z: number;
}

/** The view's cell in logical px (before the window has said it: a guess). */
export const cellOf = (v: View): { w: number; h: number } => v.cell ?? { w: 9, h: 18 };

export class CodeView {
  /** The mouse rests over a place of the text, or beside it. */
  rest: ((pos: number | null) => void) | null = null;
  private o = { x: 0, y: 0, cw: 1, ch: 1 };
  constructor(readonly id: string, readonly buf: Buffer) {}

  /** Where a place of the text is drawn (its left top corner, px); null out of view. */
  place(pos: number): { x: number; y: number } | null {
    const at = this.buf.seen(pos);
    return at && { x: this.o.x + at.col * this.o.cw, y: this.o.y + at.row * this.o.ch };
  }

  draw(v: View, ui: Ui, r: Rect, look: CodeLook, focus: () => void, changed: () => void): { cells: Cells; hots: Hot[] } {
    const { buf } = this;
    const { w: cw, h: ch } = cellOf(v);
    const digits = look.numbers ? Math.max(3, String(buf.state.doc.lines).length) : 0;
    const gut = digits ? digits + 2.5 : 0;
    // Everything is on the grid's own dots, wherever the box is.
    const dpr = v.dpr;
    const snap = (n: number): number => Math.round(n * dpr) / dpr;
    const pad = buf.single ? 0 : 0.35;
    const x0 = snap(r.x) / cw + gut + (digits ? 0.5 : 0.8);
    const rowsPx = r.h - 2 * pad * ch;
    buf.fit(Math.floor(r.w / cw - gut - (digits ? 1.8 : buf.single ? 1.4 : 2)), buf.single ? 1 : Math.floor(rowsPx / ch));
    const y0 = snap(buf.single ? r.y + (r.h - ch) / 2 : r.y + pad * ch) / ch;
    const ops: Op[] = [];
    const { state } = buf;
    const sel = state.selection.main;
    const rows = buf.visible();
    if (digits) ops.push(['r', r.x / cw, r.y / ch, gut, r.h / ch, CODE.gutter]);
    // One line that is longer than its place is moved along under the caret.
    let off = 0;
    if (buf.single) off = Math.max(0, colOf(rows[0]!, sel.head) - buf.cols);
    const problems = new Map<number, Problem>();
    for (const p of look.problems ?? []) if (!problems.has(p.line) || p.bad) problems.set(p.line, p);
    const pair = look.focus && sel.empty ? buf.lang.match?.(state) : null;
    const span = (row: Row, y: number, from: number, to: number, color: number, more = 0): void => {
      const [a, b] = [Math.max(from - row.start, row.from), Math.min(to - row.start, row.to)];
      if (a > b || (a === b && !more)) return;
      ops.push(['r', x0 - off + colOf(row, a), y, colOf(row, b) - colOf(row, a) + more, 1, color]);
    };
    const seen = rows.length ? [rows[0]!.start + rows[0]!.from, rows.at(-1)!.start + rows.at(-1)!.to] : [0, 0];
    const matches = buf.query ? buf.matches(seen[0]!, seen[1]!) : [];
    rows.forEach((row, i) => {
      const y = y0 + i;
      const here = sel.head >= row.start && sel.head <= row.start + row.text.length;
      if (here && look.focus && !buf.single && sel.empty) {
        ops.push(['r', r.x / cw, y, r.w / cw, 1, CODE.line]);
        ops.push(['r', r.x / cw + gut, y, 1.5 / cw, 1, CODE.edge]);
      }
      const p = problems.get(row.line);
      if (digits && row.first) {
        const n = String(row.line);
        ops.push(['t', r.x / cw + 0.8 + digits - n.length, y, n, p ? (p.bad ? CODE.bad : CODE.warn) : here ? CODE.numberOn : CODE.number, 0]);
        if (p) ops.push(['r', r.x / cw + 0.2, y + 0.18, 0.28, 0.64, p.bad ? CODE.bad : CODE.warn]);
      }
      for (const m of matches) span(row, y, m.from, m.to, m.from === sel.from && m.to === sel.to ? CODE.hit : CODE.match);
      // (The line's end is part of the selection when it goes on.)
      if (!sel.empty && !matches.some((m) => m.from === sel.from && m.to === sel.to)) span(row, y, sel.from, sel.to, CODE.selection, row.last && sel.to > row.start + row.to && sel.from <= row.start + row.to ? 0.5 : 0);
      if (pair) for (const at of pair) if (at >= row.start + row.from && at < row.start + row.to) span(row, y, at, at + 1, CODE.brace);
      this.text(ops, row, x0 - off, y);
      if (p && row.last) {
        const x = x0 + colOf(row, row.to) + 3;
        const room = Math.floor((r.x + r.w) / cw - x - 1.5);
        if (room > 12) ops.push(['t', x, y, p.text.length > room ? `${p.text.slice(0, room - 1)}…` : p.text, p.bad ? CODE.bad : CODE.warn, ITALIC]);
      }
      const at = sel.head - row.start;
      const mine = at >= row.from && (row.last ? at <= row.to : at < row.to);
      if (look.focus && mine && here) ops.push(['r', x0 - off + colOf(row, at) - 0.5 / cw, y, Math.max(1.5, 0.12 * cw) / cw, 1, CODE.caret]);
    });
    if (look.hint && buf.state.doc.length === 0) ops.push(['t', x0 + 0.4, y0, look.hint, CODE.faint, ITALIC]);
    this.o = { x: (x0 - off) * cw, y: y0 * ch, cw, ch };
    const hots: Hot[] = [this.hot(ui, r, this.o, focus, changed)];
    if (!buf.single) {
      const { at, part } = buf.bar;
      if (part < 1) {
        const h = Math.max(24, (r.h - 6) * part);
        const thumb = { x: r.x + r.w - 9, y: r.y + 3 + (r.h - 6 - h) * at, w: 5, h };
        ops.push(['r', thumb.x / cw, thumb.y / ch, thumb.w / cw, h / ch, CODE.thumb]);
        let grip = 0;
        const to = (y: number): void => {
          buf.scrollTo((y - grip - r.y - 3) / Math.max(1, r.h - 6 - h));
          changed();
        };
        hots.push({ id: `${this.id}-bar`, rect: { x: r.x + r.w - 12, y: r.y, w: 12, h: r.h }, press: (_x, y) => ((grip = y >= thumb.y && y < thumb.y + h ? y - thumb.y : h / 2), to(y)), drag: (_x, y) => to(y), wheel: (n) => (buf.scroll(n), changed()) });
      }
    }
    return { cells: { id: this.id, z: look.z, clip: r, ops }, hots };
  }

  private text(ops: Op[], row: Row, x: number, y: number): void {
    const { text, from, to } = row;
    const put = (a: number, b: number, color: number, flags = 0): void => {
      // (A tab is room, not a letter.)
      let at = a;
      for (const part of text.slice(a, b).split('\t')) {
        if (part.trim()) ops.push(['t', x + colOf(row, at), y, part, color, flags]);
        at += part.length + 1;
      }
    };
    if (!this.buf.readOnly && this.buf.lang.notes && NOTE.test(text)) return put(from, to, TOKENS.comment!, ITALIC);
    let at = from;
    for (const t of this.buf.lang.tokens(text, row.line, this.buf.state)) {
      if (t.to <= from) continue;
      if (t.from >= to) break;
      const a = Math.max(from, t.from);
      const b = Math.min(to, t.to);
      if (a > at) put(at, a, CODE.text);
      const hinted = 'hint' in t && !!t.hint;
      put(a, b, TOKENS[t.cls] ?? CODE.text, (STYLE[t.cls] ?? 0) | (hinted ? UNDERLINE : 0));
      at = b;
    }
    if (at < to) put(at, to, CODE.text);
  }

  private hot(ui: Ui, r: Rect, o: { x: number; y: number; cw: number; ch: number }, focus: () => void, changed: () => void): Hot {
    const { buf } = this;
    const at = (x: number, y: number): [number, number] => [(x - o.x) / o.cw, buf.single ? 0 : Math.floor((y - o.y) / o.ch)];
    let clicks = 1;
    return {
      id: this.id, rect: r, cursor: 'text',
      press: (x, y, n) => {
        clicks = n;
        focus();
        if (buf.single && n > 1) buf.select(0, buf.state.doc.length);
        else buf.point(...at(x, y), n, ui.shift);
        changed();
      },
      drag: (x, y) => {
        if (clicks > 1) return;
        buf.point(...at(x, y), 1, true);
        changed();
      },
      release: () => ui.copy(buf.selected, true),
      ...(this.rest && {
        move: (x, y) => this.rest!(buf.over(...at(x, y))),
        over: (on) => on || this.rest!(null),
      }),
      wheel: (n) => {
        if (buf.single) return;
        buf.scroll(n);
        changed();
      },
    };
  }
}

/** Ctrl+C and Ctrl+X, for any text that has the keys; true when it was one. */
export function clipboard(buf: Buffer, ui: Ui, name: string): 'Copied' | 'Cut' | null {
  if (name === 'Ctrl+C' || name === 'Ctrl+Insert') {
    ui.copy(buf.selected);
    return buf.selected ? 'Copied' : null;
  }
  if ((name === 'Ctrl+X' || name === 'Shift+Delete') && !buf.readOnly) {
    ui.copy(buf.cut());
    return 'Cut';
  }
  return null;
}
