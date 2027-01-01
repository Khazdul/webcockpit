// A text being edited, without a window: CodeMirror's state (its document,
// changes, undo and selection; `@codemirror/state` and `commands`, the same
// as the web client's editors) with what its view does in a browser done
// here in cells: wrapping, moving, scrolling. See notes/editor.md.

import { history, indentLess, indentMore, redo, toggleLineComment, undo } from '@codemirror/commands';
import { SearchQuery } from '@codemirror/search';
import { Annotation, EditorSelection, EditorState, type Extension, Prec, Transaction, type TransactionSpec, findClusterBreak } from '@codemirror/state';

export interface Token {
  from: number;
  to: number;
  cls: string;
}
export interface Problem {
  /** 1 for the first line. */
  line: number;
  text: string;
  bad: boolean;
}

/** What a kind of text adds: its colours, and what some keys do in it. Each gives null for the plain way. */
export interface Language {
  tokens(line: string, number: number, s: EditorState): readonly Token[];
  /** Lines of `#nop` are comments (tt++). */
  notes?: boolean;
  typed?(s: EditorState, text: string): TransactionSpec | null;
  enter?(s: EditorState): TransactionSpec | null;
  backspace?(s: EditorState): TransactionSpec | null;
  extensions?: Extension;
  /** Two places that belong together at the caret. */
  match?(s: EditorState): readonly [number, number] | null;
}

export const PLAIN: Language = { tokens: () => [] };
const TAB = 4;
/** Not the player's own change (an apply, a save from outside). */
const outside = Annotation.define<boolean>();

/** The columns of a line's characters, and of its end: only a tab is wider than one. */
function columns(line: string): number[] | null {
  if (!line.includes('\t')) return null;
  const out: number[] = [];
  let c = 0;
  for (let i = 0; i < line.length; i++) {
    out.push(c);
    c += line[i] === '\t' ? TAB - (c % TAB) : 1;
  }
  out.push(c);
  return out;
}

/** Where a line's rows begin, at most `cols` wide; broken after a space where there is one. */
export function wrapLine(line: string, cols: number): number[] {
  const at = columns(line);
  if ((at ? at[line.length]! : line.length) <= cols) return [0];
  const out = [0];
  let from = 0;
  for (;;) {
    let end = from;
    const room = (at ? at[from]! : from) + cols;
    while (end < line.length && (at ? at[end + 1]! : end + 1) <= room) end++;
    if (end >= line.length) return out;
    let cut = end;
    while (cut > from && line[cut - 1] !== ' ' && line[cut - 1] !== '\t') cut--;
    // (A pair that is one character is never parted.)
    if (cut === from) cut = end > from + 1 && /[\udc00-\udfff]/.test(line[end]!) ? end - 1 : Math.max(end, from + 1);
    out.push((from = cut));
  }
}

export interface Row {
  /** The line's number, from 1, and where it starts in the text. */
  line: number;
  start: number;
  text: string;
  /** The row's part of the line. */
  from: number;
  to: number;
  first: boolean;
  last: boolean;
  /** Columns of the line's characters when it has tabs. */
  cols: number[] | null;
}
export const colOf = (r: Row, i: number): number => (r.cols ? r.cols[i]! - r.cols[r.from]! : i - r.from);

const isWord = (c: string | undefined): boolean => !!c && /[\p{L}\p{N}_]/u.test(c);

export class Buffer {
  state: EditorState;
  /** The first row in view: a line and how many of its rows are over it. */
  top = { line: 1, row: 0 };
  cols = 80;
  rows = 24;
  private follow = true;
  private goal: number | null = null;
  private readonly heights = new Map<string, number[]>();
  query: SearchQuery | null = null;

  constructor(
    text: string,
    private readonly o: { lang?: Language; single?: boolean; readOnly?: boolean; eol?: string; onChange?: (own: boolean) => void; onTr?: (tr: Transaction) => void } = {},
  ) {
    this.state = this.fresh(text);
  }
  get lang(): Language {
    return this.o.lang ?? PLAIN;
  }
  get single(): boolean {
    return !!this.o.single;
  }
  get readOnly(): boolean {
    return !!this.o.readOnly;
  }
  private fresh(text: string): EditorState {
    return EditorState.create({
      doc: text,
      extensions: [
        ...(this.o.eol ? [EditorState.lineSeparator.of(this.o.eol)] : []),
        EditorState.tabSize.of(TAB),
        history({ minDepth: 500 }),
        Prec.high(this.lang.extensions ?? []),
      ],
    });
  }

  /** Another text, with nothing to undo. */
  reset(text: string): void {
    this.state = this.fresh(text);
    this.top = { line: 1, row: 0 };
    this.follow = true;
  }
  get text(): string {
    return this.state.sliceDoc();
  }
  get head(): number {
    return this.state.selection.main.head;
  }
  get selected(): string {
    const { from, to } = this.state.selection.main;
    return this.state.sliceDoc(from, to);
  }

  apply(spec: TransactionSpec | Transaction, keep = false): void {
    const tr = spec instanceof Transaction ? spec : this.state.update(spec);
    if (tr.docChanged && this.readOnly) return;
    this.state = tr.state;
    if (!keep) this.goal = null;
    if (!tr.annotation(outside)) this.follow = true;
    if (tr.docChanged) {
      this.top.line = Math.min(this.top.line, this.state.doc.lines);
      this.o.onChange?.(!tr.annotation(outside));
    }
    this.o.onTr?.(tr);
  }

  /** Another text laid over this one, changed only where it differs, outside the undo (src/editor/cm.ts `replaceText`). */
  replace(text: string): void {
    const next = this.state.toText(text);
    const [a, b] = [this.state.doc.toString(), next.toString()];
    if (a === b) return;
    const max = Math.min(a.length, b.length);
    let p = 0;
    while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
    let s = 0;
    while (s < max - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
    this.apply(this.state.update({ changes: { from: p, to: a.length - s, insert: next.slice(p, b.length - s) }, annotations: [Transaction.addToHistory.of(false), outside.of(true)] }));
  }

  // ------------------------------------------------------------ changing

  insert(text: string, event = 'input.type'): void {
    if (this.readOnly) return;
    // eslint-disable-next-line no-control-regex
    let t = text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
    if (this.single) t = t.replace(/[\n\t]+/g, ' ');
    if (!t) return;
    const own = event === 'input.type' ? this.lang.typed?.(this.state, t) : null;
    this.apply(own ?? { ...this.state.replaceSelection(this.state.toText(t)), userEvent: event });
  }
  private erase(to: number, event: string): void {
    const { from, to: end, empty } = this.state.selection.main;
    const [a, b] = empty ? [Math.min(from, to), Math.max(from, to)] : [from, end];
    if (a < b) this.apply({ changes: { from: a, to: b }, selection: { anchor: a }, userEvent: event });
  }
  private enter(): void {
    const own = this.lang.enter?.(this.state);
    if (own) return this.apply(own);
    const { from } = this.state.selection.main;
    const line = this.state.doc.lineAt(from);
    const lead = /^[ \t]*/.exec(line.text)![0].slice(0, from - line.from);
    this.apply({ ...this.state.replaceSelection(this.state.toText(`\n${lead}`)), userEvent: 'input' });
  }
  private run(cmd: (t: { state: EditorState; dispatch: (tr: Transaction) => void }) => boolean): void {
    if (!this.readOnly) cmd({ state: this.state, dispatch: (tr) => this.apply(tr) });
  }
  undo(): void {
    this.run(undo);
  }
  redo(): void {
    this.run(redo);
  }
  /** The lines of the selection, moved over the one before or after them. */
  private shift(dir: -1 | 1): void {
    const { doc, selection } = this.state;
    const { from, to } = selection.main;
    const [a, b] = [doc.lineAt(from), doc.lineAt(to)];
    if (dir < 0 ? a.number === 1 : b.number === doc.lines) return;
    const other = doc.line(dir < 0 ? a.number - 1 : b.number + 1);
    const nl = this.state.toText('\n');
    const own = doc.slice(a.from, b.to);
    const by = dir * (other.length + 1);
    this.apply({
      changes: dir < 0 ? { from: other.from, to: b.to, insert: own.append(nl).append(doc.slice(other.from, other.to)) } : { from: a.from, to: other.to, insert: doc.slice(other.from, other.to).append(nl).append(own) },
      selection: { anchor: selection.main.anchor + by, head: selection.main.head + by },
      userEvent: 'move.line',
    });
  }

  // -------------------------------------------------------------- moving

  select(anchor: number, head = anchor, keep = false): void {
    const at = (n: number): number => Math.max(0, Math.min(this.state.doc.length, n));
    this.apply({ selection: EditorSelection.single(at(anchor), at(head)), userEvent: 'select' }, keep);
  }
  private go(to: number, extend: boolean, keep = false): void {
    this.select(extend ? this.state.selection.main.anchor : to, to, keep);
  }
  private beside(dir: -1 | 1): number {
    const at = this.head;
    const line = this.state.doc.lineAt(at);
    if (dir < 0 && at === line.from) return Math.max(0, at - 1);
    if (dir > 0 && at === line.to) return Math.min(this.state.doc.length, at + 1);
    return line.from + findClusterBreak(line.text, at - line.from, dir > 0);
  }
  private word(dir: -1 | 1): number {
    const doc = this.state.doc;
    const line = doc.lineAt(this.head);
    let i = this.head - line.from;
    const t = line.text;
    const next = (): string | undefined => t[dir < 0 ? i - 1 : i];
    if (next() === undefined) return this.beside(dir);
    while (next() !== undefined && /\s/.test(next()!)) i += dir;
    const kind = isWord(next());
    while (next() !== undefined && !/\s/.test(next()!) && isWord(next()) === kind) i += dir;
    return line.from + i;
  }

  private starts(line: string): number[] {
    if (this.single) return [0];
    if (line.length <= this.cols && !line.includes('\t')) return [0];
    let s = this.heights.get(line);
    if (!s) {
      if (this.heights.size > 400) this.heights.clear();
      this.heights.set(line, (s = wrapLine(line, this.cols)));
    }
    return s;
  }
  private rowAt(pos: number): { line: number; row: number } {
    const line = this.state.doc.lineAt(pos);
    const s = this.starts(line.text);
    let row = s.length - 1;
    while (row > 0 && s[row]! > pos - line.from) row--;
    return { line: line.number, row };
  }
  /** `by` rows from a row; stops at the ends. */
  private away(from: { line: number; row: number }, by: number): { line: number; row: number } {
    let { line, row } = from;
    const doc = this.state.doc;
    while (by < 0) {
      if (row + by >= 0) return { line, row: row + by };
      if (line === 1) return { line, row: 0 };
      by += row + 1;
      row = this.starts(doc.line(--line).text).length - 1;
    }
    while (by > 0) {
      const last = this.starts(doc.line(line).text).length - 1;
      if (row + by <= last) return { line, row: row + by };
      if (line === doc.lines) return { line, row: last };
      by -= last - row + 1;
      line++;
      row = 0;
    }
    return { line, row };
  }
  private row(at: { line: number; row: number }): Row {
    const l = this.state.doc.line(at.line);
    const s = this.starts(l.text);
    const row = Math.min(at.row, s.length - 1);
    return { line: at.line, start: l.from, text: l.text, from: s[row]!, to: s[row + 1] ?? l.length, first: row === 0, last: row === s.length - 1, cols: columns(l.text) };
  }
  /** The place in the text nearest to a column of a row. */
  private atCol(r: Row, col: number): number {
    // The end of a row that goes on is the next one's start.
    const most = r.last ? r.to : Math.max(r.from, r.to - 1);
    let i = r.from;
    while (i < most && colOf(r, i + 1) <= col) i++;
    if (i < most && col - colOf(r, i) > colOf(r, i + 1) - col) i++;
    if (i > r.from && /[\udc00-\udfff]/.test(r.text[i] ?? '')) i--;
    return r.start + i;
  }
  private vertical(by: number, extend: boolean): void {
    const at = this.rowAt(this.head);
    const r = this.row(at);
    const goal = this.goal ?? colOf(r, this.head - r.start);
    const to = this.away(at, by);
    if (to.line === at.line && to.row === at.row) this.go(by < 0 ? 0 : this.state.doc.length, extend);
    else this.go(this.atCol(this.row(to), goal), extend, true);
    this.goal = goal;
  }

  // ------------------------------------------------------------- the view

  /** The place is laid out for so many cells: the caret is brought in when it was moved. */
  fit(cols: number, rows: number): void {
    cols = Math.max(4, cols);
    rows = Math.max(1, rows);
    if (cols !== this.cols) {
      this.cols = cols;
      this.heights.clear();
    }
    if (rows !== this.rows) this.rows = rows;
    if (this.follow) this.reveal();
    this.clamp();
  }
  private before(a: { line: number; row: number }, b: { line: number; row: number }): boolean {
    return a.line < b.line || (a.line === b.line && a.row < b.row);
  }
  private reveal(): void {
    const at = this.rowAt(this.head);
    if (this.before(at, this.top)) {
      const far = this.before(this.away(at, this.rows), this.top);
      this.top = far ? this.away(at, -(this.rows >> 1)) : at;
      return;
    }
    const most = this.away(at, 1 - this.rows);
    if (this.before(this.top, most)) this.top = this.before(this.away(this.top, this.rows * 2), at) ? this.away(at, -(this.rows >> 1)) : most;
  }
  private clamp(): void {
    const doc = this.state.doc;
    if (this.top.line > doc.lines) this.top = { line: doc.lines, row: 0 };
    const most = this.away({ line: doc.lines, row: this.starts(doc.line(doc.lines).text).length - 1 }, 1 - this.rows);
    if (this.before(most, this.top)) this.top = most;
    this.top.row = Math.min(this.top.row, this.starts(doc.line(this.top.line).text).length - 1);
  }
  scroll(rows: number): void {
    this.top = this.away(this.top, rows);
    this.follow = false;
    this.clamp();
  }
  /** How far down it is, 0..1, and how much of it is in view. */
  get bar(): { at: number; part: number } {
    const lines = this.state.doc.lines;
    const seen = this.visible();
    const last = seen.at(-1)!;
    const shown = last.line - this.top.line + 1;
    if (this.top.line === 1 && this.top.row === 0 && last.line === lines && last.last) return { at: 0, part: 1 };
    const end = last.line === lines && last.last;
    return { at: end ? 1 : (this.top.line - 1) / Math.max(1, lines - shown), part: Math.min(0.98, shown / lines) };
  }
  /** The scroll bar was dragged there. */
  scrollTo(share: number): void {
    this.top = { line: 1 + Math.round(Math.max(0, Math.min(1, share)) * (this.state.doc.lines - 1)), row: 0 };
    this.follow = false;
    this.clamp();
  }
  visible(): Row[] {
    const out: Row[] = [];
    let at = this.top;
    while (out.length < this.rows) {
      out.push(this.row(at));
      const next = this.away(at, 1);
      if (next.line === at.line && next.row === at.row) break;
      at = next;
    }
    return out;
  }

  /** The place of the text at a column and row of the view; null beside it. */
  over(col: number, row: number): number | null {
    const r = this.visible()[row];
    return !r || col < 0 || col >= colOf(r, r.to) ? null : this.atCol(r, Math.floor(col));
  }
  /** Where a place of the text is seen: its column and row; null out of view. */
  seen(pos: number): { col: number; row: number } | null {
    const rows = this.visible();
    const i = rows.findIndex((r) => pos >= r.start + r.from && (pos < r.start + r.to || (r.last && pos === r.start + r.to)));
    return i < 0 ? null : { col: colOf(rows[i]!, pos - rows[i]!.start), row: i };
  }

  /** The mouse at a column and row of the view. `clicks`: 2 a word, 3 a line. */
  point(col: number, row: number, clicks: number, extend: boolean): void {
    if (row < 0 || row >= this.rows) this.scroll(row < 0 ? Math.max(-3, row) : Math.min(3, row - this.rows + 1));
    const seen = this.visible();
    const r = seen[Math.max(0, Math.min(seen.length - 1, row))]!;
    const at = this.atCol(r, col);
    if (clicks === 1) this.go(at, extend);
    else if (clicks === 2) {
      const line = this.state.doc.lineAt(at);
      let [a, b] = [at - line.from, at - line.from];
      while (a > 0 && isWord(line.text[a - 1])) a--;
      while (b < line.length && isWord(line.text[b])) b++;
      this.select(line.from + a, line.from + Math.max(b, Math.min(a + 1, line.length)));
    } else {
      const line = this.state.doc.lineAt(at);
      this.select(line.from, Math.min(this.state.doc.length, line.to + 1));
    }
    // What was pressed is in view already.
    this.follow = false;
  }

  /** A key's name and what it types; true when it was the text's. */
  key(name: string, text: string): boolean {
    const parts = name.split('+');
    const k = name.endsWith('+') ? '+' : parts.pop()!;
    const [ctrl, alt, shift] = [parts.includes('Ctrl'), parts.includes('Alt'), parts.includes('Shift')];
    const { doc, selection } = this.state;
    const sel = selection.main;
    switch (k) {
      case 'Paste':
        return this.insert(text, 'input.paste'), true;
      case 'ArrowLeft':
      case 'ArrowRight': {
        if (alt) return false;
        const dir = k === 'ArrowLeft' ? -1 : 1;
        if (!sel.empty && !shift && !ctrl) return this.go(dir < 0 ? sel.from : sel.to, false), true;
        return this.go(ctrl ? this.word(dir) : this.beside(dir), shift), true;
      }
      case 'ArrowUp':
      case 'ArrowDown': {
        const dir = k === 'ArrowUp' ? -1 : 1;
        if (this.single) return false;
        if (alt) return this.readOnly || this.shift(dir), true;
        if (ctrl) return this.scroll(dir), true;
        return this.vertical(dir, shift), true;
      }
      case 'PageUp':
      case 'PageDown':
        if (this.single) return false;
        return this.vertical((k === 'PageUp' ? -1 : 1) * Math.max(1, this.rows - 1), shift), true;
      case 'Home':
      case 'End': {
        if (ctrl) return this.go(k === 'Home' ? 0 : doc.length, shift), true;
        const r = this.row(this.rowAt(sel.head));
        if (k === 'End') return this.go(r.start + (r.last ? r.to : Math.max(r.from, r.to - 1)), shift), true;
        // First to the line's first letter, then to its edge.
        const lead = r.first ? /^\s*/.exec(r.text)![0].length : r.from;
        return this.go(r.start + (sel.head - r.start === lead ? r.from : Math.min(lead, r.to)), shift), true;
      }
      case 'Backspace': {
        const own = this.lang.backspace?.(this.state);
        if (own) return this.apply(own), true;
        return this.erase(ctrl || alt ? this.word(-1) : this.beside(-1), 'delete.backward'), true;
      }
      case 'Delete':
        return this.erase(ctrl ? this.word(1) : this.beside(1), 'delete.forward'), true;
      case 'Enter':
      case 'NumpadEnter':
        if (this.single || ctrl || alt) return false;
        return this.readOnly || this.enter(), true;
      case 'Tab':
        if (this.single || ctrl || alt) return false;
        if (shift) this.run(indentLess);
        else if (sel.empty) this.insert(' '.repeat(2 - ((sel.head - doc.lineAt(sel.head).from) % 2)), 'input.indent');
        else this.run(indentMore);
        return true;
    }
    if (ctrl && !alt) {
      switch (k) {
        case 'A':
          return this.apply({ selection: { anchor: 0, head: doc.length } }), (this.follow = false), true;
        case 'Z':
          return shift ? this.redo() : this.undo(), true;
        case 'Y':
          return this.redo(), true;
        case 'D': {
          if (this.single) return false;
          const line = doc.lineAt(sel.head);
          if (!this.readOnly) this.apply({ changes: { from: line.to, insert: this.state.toText(`\n${line.text}`) }, selection: { anchor: sel.head + line.length + 1 }, userEvent: 'input.copyline' });
          return true;
        }
        case 'K':
          if (!shift || this.single) return false;
          {
            const [a, b] = [doc.lineAt(sel.from), doc.lineAt(sel.to)];
            const from = b.to < doc.length ? a.from : Math.max(0, a.from - 1);
            this.apply({ changes: { from, to: Math.min(doc.length, b.to + (b.to < doc.length ? 1 : 0)) }, userEvent: 'delete.line' });
          }
          return true;
        case 'Slash':
          return this.run(toggleLineComment), true;
      }
      return false;
    }
    if (alt || !text || text < ' ' || this.readOnly) return false;
    return this.insert(text), true;
  }
  /** The selection, cut out of the text; without one its line. */
  cut(): string {
    const { from, to, empty } = this.state.selection.main;
    if (!empty) {
      const t = this.selected;
      this.erase(from, 'delete.cut');
      return t;
    }
    const line = this.state.doc.lineAt(to);
    const t = `${line.text}\n`;
    this.apply({ changes: { from: line.from, to: Math.min(this.state.doc.length, line.to + 1) }, userEvent: 'delete.cut' });
    return t;
  }

  // ---------------------------------------------------------------- find

  private *found(q: SearchQuery, from = 0, to?: number): Generator<{ from: number; to: number; match?: RegExpExecArray }> {
    if (!q.valid) return;
    const c = q.getCursor(this.state, from, to);
    for (let r = c.next(); !r.done; r = c.next()) if (r.value.to > r.value.from) yield r.value;
  }
  matches(from: number, to: number): { from: number; to: number }[] {
    const q = this.query;
    return q ? [...this.found(q, from, to)] : [];
  }
  /** `3 of 12`, as the web's panel (src/editor/search.ts `countText`). */
  count(): string {
    const q = this.query;
    if (!q?.search) return '';
    if (!q.valid) return 'Bad regex';
    const sel = this.state.selection.main;
    let [n, at] = [0, 0];
    for (const m of this.found(q)) {
      n++;
      if (m.from === sel.from && m.to === sel.to) at = n;
      if (n >= 1000) return '1000+ matches';
    }
    return n === 0 ? 'No matches' : at ? `${at} of ${n}` : `${n} match${n === 1 ? '' : 'es'}`;
  }
  /** Selects the next match from `at` (round the end), or the one before. */
  find(dir: 1 | -1, at?: number): boolean {
    const q = this.query;
    if (!q?.search || !q.valid) return false;
    const sel = this.state.selection.main;
    const from = at ?? (dir > 0 ? sel.to : sel.from);
    let hit: { from: number; to: number } | undefined;
    if (dir > 0) {
      hit = this.found(q, from).next().value ?? this.found(q, 0).next().value;
    } else {
      for (const m of this.found(q, 0, from)) hit = m;
      if (!hit) for (const m of this.found(q)) hit = m;
    }
    if (hit) this.select(hit.from, hit.to);
    return !!hit;
  }
  private put(q: SearchQuery, m: { from: number; to: number; match?: RegExpExecArray }): string {
    const r = q.replace.replace(/\\([nrt\\])/g, (_, c: string) => ({ n: '\n', r: '\r', t: '\t' })[c] ?? '\\');
    if (!q.regexp || !m.match) return r;
    return r.replace(/\$([$&]|\d+)/g, (all, i: string) => (i === '$' ? '$' : i === '&' ? m.match![0] : (m.match![+i] ?? (+i < m.match!.length ? '' : all))));
  }
  /** Replaces the match that is selected and goes on to the next. */
  replaceNext(): boolean {
    const q = this.query;
    if (!q?.search || !q.valid || this.readOnly) return false;
    const sel = this.state.selection.main;
    const m = this.found(q, sel.from).next().value;
    if (!m || m.from !== sel.from || m.to !== sel.to) return this.find(1, sel.from);
    const t = this.state.toText(this.put(q, m));
    this.apply({ changes: { from: m.from, to: m.to, insert: t }, selection: { anchor: m.from + t.length }, userEvent: 'input.replace' });
    this.find(1);
    return true;
  }
  replaceAll(): number {
    const q = this.query;
    if (!q?.search || !q.valid || this.readOnly) return 0;
    const changes = [...this.found(q)].map((m) => ({ from: m.from, to: m.to, insert: this.state.toText(this.put(q, m)) }));
    if (changes.length) this.apply({ changes, userEvent: 'input.replace.all' });
    return changes.length;
  }
}
