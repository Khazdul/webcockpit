// The problems of a script while it is written (src/editor/lua-lint.ts in
// terms of a page's view there): syntax, header, and the last error of the
// saved version, held back while the line is being typed (lua-holdback.ts).

import { ChangeSet, Text, type Transaction } from '@codemirror/state';
import { type ScriptDiagnostic, SOURCE_LABEL, headerDiagnostics, runtimeDiagnostic, syntaxDiagnostic } from '../../../src/editor/lua-diagnostics';
import { HoldBack } from '../../../src/editor/lua-holdback';
import type { Buffer, Problem } from './buffer';

const DELAY = 300;
/** Compiling takes the game's time: beside a game only what took little the last time, and is not long. */
const MOST_MS = 8;
const LONG = 60_000;

export class LuaLint {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private version = 0;
  private gone = false;
  private saved: Text;
  private since: ChangeSet;
  private error: string | null = null;
  /** The error there was at the last save: it is of an older text. */
  private old: string | null = null;
  private slow = false;
  private readonly hold = new HoldBack(() => this.show());
  private found: { version: number; ds: ScriptDiagnostic[]; lines: string[] } | null = null;
  private line = 1;

  constructor(
    private readonly buf: Buffer,
    private readonly h: { name(): string; check(name: string, source: string): Promise<string | null>; playing(): boolean; show(list: Problem[]): void },
  ) {
    this.saved = buf.state.doc;
    this.since = ChangeSet.empty(this.saved.length);
    this.soon(0);
  }
  dispose(): void {
    this.gone = true;
    clearTimeout(this.timer);
    this.hold.dispose();
  }

  after(tr: Transaction): void {
    const line = tr.newDoc.lineAt(tr.newSelection.main.head).number;
    const moved = line !== this.line;
    this.line = line;
    if (tr.docChanged) {
      this.since = this.since.compose(tr.changes);
      this.version++;
      this.hold.edited();
      this.soon(DELAY);
    } else if (moved) queueMicrotask(() => this.show());
  }
  /** `source` is what is stored and run now. */
  stored(source: string): void {
    const { doc } = this.buf.state;
    this.saved = this.buf.state.toText(source);
    this.since = doc.eq(this.saved) ? ChangeSet.empty(doc.length) : ChangeSet.of([{ from: 0, to: this.saved.length, insert: doc }], this.saved.length);
    this.old = this.error;
    this.hold.reveal();
    this.soon(0);
  }
  /** What the running script last failed on. */
  failed(e: string | null): void {
    if (e === this.error) return;
    this.error = e;
    if (e === null) this.old = null;
    this.soon(0);
  }

  private soon(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), ms);
  }
  private async run(): Promise<void> {
    const { version } = this;
    const name = this.h.name();
    const source = this.buf.state.doc.toString();
    let error: string | null = null;
    if (!this.h.playing() || (!this.slow && source.length < LONG)) {
      const from = performance.now();
      error = await this.h.check(name, source).catch(() => null);
      this.slow = performance.now() - from > MOST_MS && this.found !== null;
    }
    if (this.gone || version !== this.version) return;
    const lines = source.split('\n');
    const ds = headerDiagnostics(source);
    if (error) ds.push(syntaxDiagnostic(name, error, lines));
    const rt = this.runtime(name);
    if (rt && !ds.some((d) => d.line === rt.line && d.message === rt.message)) ds.push(rt);
    this.found = { version, ds: ds.sort((a, b) => a.line - b.line), lines };
    this.show();
  }
  private show(): void {
    if (this.gone || !this.found || this.found.version !== this.version) return;
    const { state } = this.buf;
    const { head } = state.selection.main;
    const line = state.doc.lineAt(head);
    const list = this.hold.filter(this.found.ds, { line: line.number, col: head - line.from }, this.found.lines);
    this.h.show(list.map((d) => ({ line: Math.min(d.line, state.doc.lines), text: `${SOURCE_LABEL[d.source]}: ${d.message}`, bad: d.source !== 'header' || d.message.startsWith('Cannot load') })));
  }
  /** The saved version's error at its line of the text now; null when that line was changed since. */
  private runtime(name: string): ScriptDiagnostic | null {
    if (!this.error || this.error === this.old) return null;
    const d = runtimeDiagnostic(name, this.error, this.saved.toString().split('\n'));
    if (!d) return null;
    const line = this.saved.line(d.line);
    if (this.since.touchesRange(line.from, line.to)) return null;
    return { ...d, line: this.buf.state.doc.lineAt(this.since.mapPos(line.from, 1)).number };
  }
}
