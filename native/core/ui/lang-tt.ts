// The profile's language (tt++) in the editor: the web's tokenizer and
// brace scan (src/editor/syntax.ts), and its closing of braces (cm.ts, in
// terms of a page's view there).

import { type EditorState, StateEffect, StateField, type TransactionSpec } from '@codemirror/state';
import { type BraceScan, braceMatchAt, scanBraces, tokenizeLine } from '../../../src/editor/syntax';
import { checkBraces } from '../../../src/script/doc';
import type { Language, Problem } from './buffer';

const pushClose = StateEffect.define<number>();
/** The `}` that came with their `{` and may be typed over, innermost last. */
const pending = StateField.define<readonly number[]>({
  create: () => [],
  update(value, tr) {
    for (const e of tr.effects) if (e.is(pushClose)) return [...value.map((p) => tr.changes.mapPos(p, 1)), e.value];
    if (tr.isUserEvent('select') || tr.isUserEvent('undo') || tr.isUserEvent('redo')) return [];
    if (!value.length || (!tr.docChanged && !tr.selection)) return value;
    const head = tr.newSelection.main.head;
    return value.map((p) => tr.changes.mapPos(p, 1)).filter((p) => p >= head && tr.newDoc.sliceString(p, p + 1) === '}');
  },
});

function typed(s: EditorState, text: string): TransactionSpec | null {
  const { from, to } = s.selection.main;
  if (text === '}' && from === to && s.field(pending).at(-1) === from) return { selection: { anchor: from + 1 }, userEvent: 'input.type' };
  if (text !== '{') return null;
  const next = s.doc.sliceString(to, to + 1);
  if (next !== '' && !/\s|\}/.test(next)) return null;
  return { changes: { from, to, insert: '{}' }, selection: { anchor: from + 1 }, effects: pushClose.of(from + 1), userEvent: 'input.type' };
}

function enter(s: EditorState): TransactionSpec | null {
  const { from, to } = s.selection.main;
  const line = s.doc.lineAt(from);
  const before = line.text.slice(0, from - line.from);
  if (!before.trimEnd().endsWith('{')) return null;
  const lead = /^[ \t]*/.exec(before)![0];
  const closes = /^\s*\}/.exec(s.doc.lineAt(to).text.slice(to - s.doc.lineAt(to).from));
  const insert = s.toText(`\n${lead}  ${closes ? `\n${lead}` : ''}`);
  return { changes: { from, to: to + (closes ? closes[0].length - 1 : 0), insert }, selection: { anchor: from + 1 + lead.length + 2 }, userEvent: 'input' };
}

function backspace(s: EditorState): TransactionSpec | null {
  const { head, empty } = s.selection.main;
  if (!empty || s.field(pending).at(-1) !== head || s.doc.sliceString(head - 1, head + 1) !== '{}') return null;
  return { changes: { from: head - 1, to: head + 1 }, userEvent: 'delete.backward' };
}

/** The scan of a text, kept while it is the same; one this long waits for a pause (`scanned`). */
const LONG = 200_000;
type Scanned = { doc: EditorState['doc']; text: string; scan: BraceScan };
let last: Scanned | null = null;
export function scanned(s: EditorState, wait = true): Scanned | null {
  if (last?.doc === s.doc) return last;
  if (wait && s.doc.length > LONG) return null;
  const text = s.doc.toString();
  return (last = { doc: s.doc, text, scan: scanBraces(text) });
}

export const TT: Language = {
  tokens: (line) => tokenizeLine(line),
  notes: true,
  typed,
  enter,
  backspace,
  extensions: pending,
  match(s) {
    const r = scanned(s);
    return r && braceMatchAt(r.scan, r.text, s.selection.main.head);
  },
};

const lineOf = (s: EditorState, at: number): number => s.doc.lineAt(Math.min(at, s.doc.length)).number;
/** The commands the client does not carry out, as the web's editor hints at them. */
export function hintOf(line: string): string | null {
  for (const t of tokenizeLine(line)) if (t.hint) return `#${line.slice(t.from + 1, t.to)}: ${t.hint}`;
  return null;
}
/** What is wrong in the text, at its line: a brace, and what a load warns of (`line 12: ...`). */
export function problems(s: EditorState, warnings: readonly string[]): Problem[] {
  const out: Problem[] = [];
  const braces = checkBraces(s.doc.toString());
  if (!braces.ok) out.push({ line: lineOf(s, braces.index), text: braces.kind === 'unclosed' ? 'This { is never closed.' : 'This } closes nothing.', bad: true });
  for (const w of warnings) {
    const m = /^line (\d+): (.*)$/s.exec(w);
    if (m) out.push({ line: Math.min(s.doc.lines, +m[1]!), text: m[2]!, bad: false });
  }
  return out;
}
