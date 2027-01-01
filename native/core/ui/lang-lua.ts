// Lua in the editor: the web's highlighter, indentation, closing of blocks
// (src/editor/lua-*.ts), with the closing of brackets a page's view has
// there (`closeBrackets`, `indentOnInput` in lua-cm.ts) done here.

import { EditorState, StateEffect, StateField, type TransactionSpec } from '@codemirror/state';
import { apiDoc } from '../../../src/editor/lua-api';
import { autoCloseAt, codeTokens } from '../../../src/editor/lua-blocks';
import { type LuaTokenClass, luaHighlightLine } from '../../../src/editor/lua-highlight';
import { luaIndent } from '../../../src/editor/lua-indent';
import type { Language, Token } from './buffer';

export const UNIT = 2;
const CLS: Readonly<Record<LuaTokenClass, string>> = { cmd: 'kw', var: 'str', code: 'num', delim: 'std', comment: 'comment', brace: '' };
/** An API or library name. */
export const known = (name: string): boolean => apiDoc(name) !== null;
/** The web's classes as the editor's. */
export const luaClass = (c: LuaTokenClass): string => CLS[c];

/** Strings and comments over more than one line: `[[ ]]`, `--[==[ ]==]`. The highlighter sees one line. */
export function longSpans(text: string): Token[] {
  const out: Token[] = [];
  if (!/\[=*\[/.test(text)) return out;
  const re = /--\[(=*)\[|--[^\n]*|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|\[(=*)\[/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const eq = m[1] ?? m[2];
    if (eq === undefined) continue;
    const close = `]${eq}]`;
    const at = text.indexOf(close, re.lastIndex);
    const to = at < 0 ? text.length : at + close.length;
    out.push({ from: m.index, to, cls: m[1] === undefined ? 'str' : 'comment' });
    re.lastIndex = to;
  }
  return out;
}
let spans: { doc: EditorState['doc']; list: Token[] } | null = null;
function spansOf(s: EditorState): Token[] {
  if (spans?.doc !== s.doc) spans = { doc: s.doc, list: longSpans(s.doc.toString()) };
  return spans.list;
}

export function luaTokens(line: string, number: number, s: EditorState): Token[] {
  const plain = luaHighlightLine(line, known).map((t): Token => ({ from: t.from, to: t.to, cls: CLS[t.cls] })).filter((t) => t.cls);
  const list = spansOf(s);
  if (!list.length || number > s.doc.lines) return plain;
  const { from: at, to: end } = s.doc.line(number);
  const over = list.filter((q) => q.from < end && q.to > at).map((q): Token => ({ from: Math.max(0, q.from - at), to: Math.min(line.length, q.to - at), cls: q.cls }));
  if (!over.length) return plain;
  // What the highlighter took for code after a long part ends is looked at again by itself.
  const out: Token[] = [];
  let from = 0;
  for (const o of [...over, { from: line.length, to: line.length, cls: '' }]) {
    if (o.from > from) for (const t of luaHighlightLine(line.slice(from, o.from), known)) if (CLS[t.cls]) out.push({ from: from + t.from, to: from + t.to, cls: CLS[t.cls] });
    if (o.cls) out.push(o);
    from = o.to;
  }
  return out;
}

// ------------------------------------------------------------- brackets

const PAIRS: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
const pushClose = StateEffect.define<number>();
/** Closers that came with their openers and may be typed over, innermost last. */
const pending = StateField.define<readonly number[]>({
  create: () => [],
  update(value, tr) {
    const moved = value.map((p) => tr.changes.mapPos(p, 1));
    for (const e of tr.effects) if (e.is(pushClose)) return [...moved, e.value];
    if (tr.isUserEvent('undo') || tr.isUserEvent('redo')) return [];
    if (!value.length) return value;
    const line = tr.newDoc.lineAt(tr.newSelection.main.head);
    return moved.filter((p) => p >= tr.newSelection.main.head && p < line.to && /[)\]}"']/.test(tr.newDoc.sliceString(p, p + 1)));
  },
});

const quoted = (before: string): boolean => {
  let q = '';
  for (let i = 0; i < before.length; i++) {
    const c = before[i]!;
    if (q) {
      if (c === '\\') i++;
      else if (c === q) q = '';
    } else if (c === '"' || c === "'") q = c;
    else if (c === '-' && before[i + 1] === '-') return true;
  }
  return !!q;
};
const lead = (t: string): string => /^[ \t]*/.exec(t)![0];
const wide = (ws: string): number => [...ws].reduce((n, c) => n + (c === '\t' ? UNIT : 1), 0);
/** The indentation of a line whose text begins with `after`, by the last one before `pos` with something on it. */
function indentAt(s: EditorState, pos: number, after: string): number {
  let line = s.doc.lineAt(pos);
  let text = line.text.slice(0, pos - line.from);
  while (!text.trim() && line.number > 1) {
    line = s.doc.line(line.number - 1);
    text = line.text;
  }
  return luaIndent(text.trim() ? { text, indent: wide(lead(text)) } : null, after, UNIT);
}

function typed(s: EditorState, text: string): TransactionSpec | null {
  const { from, to, empty } = s.selection.main;
  if (text.length !== 1) return null;
  if (empty && s.field(pending).at(-1) === from && s.doc.sliceString(from, from + 1) === text) return { selection: { anchor: from + 1 }, userEvent: 'input.type' };
  const close = PAIRS[text];
  const line = s.doc.lineAt(from);
  const before = line.text.slice(0, from - line.from);
  if (close) {
    if (!empty) return { changes: [{ from, insert: text }, { from: to, insert: close }], selection: { anchor: from + 1, head: to + 1 }, userEvent: 'input.type' };
    const next = s.doc.sliceString(to, to + 1);
    if (next && !/[\s)\]},;]/.test(next)) return null;
    if (quoted(before) || (close === text && /\w$/.test(before))) return null;
    return { changes: { from, insert: text + close }, selection: { anchor: from + 1 }, effects: pushClose.of(from + 1), userEvent: 'input.type' };
  }
  // `end`, `else`, `until`, a closer first on its line: back to its block's place.
  const now = before + text;
  if (empty && /^\s*(?:end|else|elseif|until|[)\]}])$/.test(now) && line.number > 1 && !s.doc.sliceString(to, line.to).trim()) {
    const at = lead(now);
    const n = indentAt(s, line.from - 1, now.trim());
    if (n < wide(at)) return { changes: { from: line.from, to: from, insert: ' '.repeat(n) + before.slice(at.length) + text }, selection: { anchor: line.from + n + now.length - at.length }, userEvent: 'input.type' };
  }
  return null;
}

function enter(s: EditorState): TransactionSpec | null {
  const { from, to, empty } = s.selection.main;
  if (empty) {
    const r = autoCloseAt(s.doc.toString(), from, ' '.repeat(UNIT));
    if (r) return { changes: { from: r.from, to: r.to, insert: s.toText(r.insert) }, selection: { anchor: r.cursor }, userEvent: 'input' };
  }
  const end = s.doc.lineAt(to);
  const rest = end.text.slice(to - end.from);
  const gap = lead(rest).length;
  const before = s.doc.sliceString(from - 1, from);
  const n = indentAt(s, from, rest.trim());
  // Between two brackets: a line of their own for each.
  if (/[({[]/.test(before) && rest.slice(gap).startsWith(PAIRS[before]!)) {
    const own = s.doc.lineAt(from);
    const base = lead(own.text);
    const mid = `\n${base}${' '.repeat(UNIT)}`;
    return { changes: { from, to: to + gap, insert: s.toText(`${mid}\n${base}`) }, selection: { anchor: from + mid.length }, userEvent: 'input' };
  }
  // (An empty line's own indentation does not stay behind.)
  const own = s.doc.lineAt(from);
  const start = own.text.slice(0, from - own.from).trim() ? from : own.from;
  return { changes: { from: start, to: to + gap, insert: s.toText(`\n${' '.repeat(n)}`) }, selection: { anchor: start + 1 + n }, userEvent: 'input' };
}

function backspace(s: EditorState): TransactionSpec | null {
  const { head, empty } = s.selection.main;
  if (!empty) return null;
  const two = s.doc.sliceString(head - 1, head + 1);
  if (s.field(pending).at(-1) === head && PAIRS[two[0]!] === two[1]) return { changes: { from: head - 1, to: head + 1 }, userEvent: 'delete.backward' };
  const line = s.doc.lineAt(head);
  const before = line.text.slice(0, head - line.from);
  if (before.length > 1 && !/[^ ]/.test(before)) return { changes: { from: head - (before.length % UNIT || UNIT), to: head }, userEvent: 'delete.backward' };
  return null;
}

/** Too long a text to look for a bracket's other half at every key. */
const LONG = 120_000;
let tokens: { doc: EditorState['doc']; list: ReturnType<typeof codeTokens> } | null = null;
function match(s: EditorState): readonly [number, number] | null {
  const { head } = s.selection.main;
  const near = [head, head - 1].filter((p) => p >= 0 && /[()[\]{}]/.test(s.doc.sliceString(p, p + 1)));
  if (!near.length || s.doc.length > LONG) return null;
  if (tokens?.doc !== s.doc) tokens = { doc: s.doc, list: codeTokens(s.doc.toString()) };
  const open: { at: number; c: string }[] = [];
  const at = new Map<number, number>();
  for (const t of tokens.list) {
    if (t.type !== 'op') continue;
    if ('([{'.includes(t.text)) open.push({ at: t.from, c: t.text });
    else if (')]}'.includes(t.text)) {
      const o = open.pop();
      if (!o) continue;
      if (PAIRS[o.c] !== t.text) return null;
      at.set(o.at, t.from);
      at.set(t.from, o.at);
    }
  }
  for (const p of near) if (at.has(p)) return [p, at.get(p)!];
  return null;
}

export const LUA: Language = {
  tokens: luaTokens,
  typed,
  enter,
  backspace,
  match,
  extensions: [pending, EditorState.languageData.of(() => [{ commentTokens: { line: '--' } }])],
};
