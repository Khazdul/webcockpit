// A manual to read in a page: the sections at the left, the whole text at
// the right with the find of the editors (src/editor/look-manual.tsx laid
// out by src/editor/help.ts). The profile's and the scripts'.

import { type HelpSection, helpLayout } from '../../../src/editor/help';
import { Buffer, type Token } from './buffer';
import { cellOf } from './code-view';
import { CodePane, type Drawn, type Flash, type PageParts, caption } from './kit';
import { LK } from './lantern';
import { type Rect, baseline, display, fit, serif } from './svg';
import type { Ui, View } from './ui';

export interface ManualHost {
  sections(): readonly HelpSection[];
  /** Groups with a name of their own; only the one that is read is unfolded. */
  groups?: Readonly<Record<string, string>>;
  /** What a class of an example is called in the editor's colours. */
  cls?(c: string): string;
  luaNames?(name: string): boolean;
  /** Something was pressed: the keys go there. */
  take(zone: 'toc' | 'help'): void;
}
type Entry = { at: number; text: string; group?: boolean };

export class Manual {
  private laid: { cols: number; pane: CodePane; heads: number[]; styles: Token[][] } | null = null;
  private from = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private want: number | null = null;
  private all: readonly HelpSection[] | null = null;
  constructor(private readonly ui: Ui, private readonly id: string, private readonly h: ManualHost, private readonly flash: Flash) {}

  private get sections(): readonly HelpSection[] {
    return (this.all ??= this.h.sections());
  }
  find(): void {
    this.laid?.pane.find();
  }
  /** Where one reads. */
  get section(): number {
    const m = this.laid;
    if (!m) return this.want ?? 0;
    const line = m.pane.buf.top.line - 1;
    let at = 0;
    while (at + 1 < m.heads.length && m.heads[at + 1]! <= line) at++;
    // (At the very end the last ones cannot come to the top.)
    return this.want !== null && this.want > at && m.pane.buf.bar.at === 1 ? this.want : at;
  }
  goto(i: number): void {
    this.want = Math.max(0, Math.min(this.sections.length - 1, i));
    const m = this.laid;
    if (m) {
      m.pane.buf.top = { line: m.heads[this.want]! + 1, row: 0 };
      m.pane.buf.scroll(0);
    }
    this.ui.changed();
  }
  /** Laid out for so many columns; the place and the find stay when the window is resized. */
  private lay(cols: number, now = false): NonNullable<Manual['laid']> {
    clearTimeout(this.timer);
    if (this.laid?.cols === cols) return this.laid;
    // It takes the game's thread some 15 ms: not at every step of a window being drawn wider.
    if (this.laid && !now) {
      this.timer = setTimeout(() => (this.lay(cols, true), this.ui.changed()), 200);
      return this.laid;
    }
    const was = this.section;
    const { lines, headings } = helpLayout(cols, this.sections, { ...(this.h.luaNames ? { luaNames: this.h.luaNames } : {}) });
    const cls = this.h.cls ?? ((c: string): string => c);
    const styles = lines.map((l) => {
      let at = l.indent;
      return l.segs.map((s): Token => ({ from: at, to: (at += s.text.length), cls: s.cls ? cls(s.cls) : l.kind === 'text' || l.kind === 'code' ? '' : `help-${l.kind}` }));
    });
    const text = lines.map((l) => ' '.repeat(l.indent) + l.segs.map((s) => s.text).join('')).join('\n');
    if (this.laid) this.laid.pane.buf.reset(text);
    this.laid = { cols, heads: headings, styles, pane: this.laid?.pane ?? new CodePane(this.ui, `${this.id}-help`, new Buffer(text, { readOnly: true, lang: { tokens: (_l, n) => this.laid?.styles[n - 1] ?? [] } }), this.flash, false) };
    this.goto(was);
    return this.laid;
  }

  // ---------------------------------------------------------------- keys

  /** A key while it is shown; the zone the keys go to after it, null when it was not the manual's. */
  key(zone: 'toc' | 'help', name: string, text: string): 'toc' | 'help' | null {
    const l = text.length === 1 ? text.toLowerCase() : '';
    const pane = this.laid?.pane;
    if (pane && (zone === 'help' || name.startsWith('Ctrl+') || name === 'F3')) {
      if (pane.key(name, text)) return 'help';
      if (name === 'ArrowLeft') return 'toc';
    }
    const at = this.section;
    if (l === 'n' || l === 'p') return this.goto(at + (l === 'n' ? 1 : -1)), zone;
    if (zone !== 'toc') return null;
    const to = { ArrowUp: at - 1, ArrowDown: at + 1, PageUp: at - 10, PageDown: at + 10, Home: 0, End: this.sections.length - 1 }[name];
    if (to !== undefined) return this.goto(to), 'toc';
    return ['ArrowRight', 'Enter', 'Space'].includes(name) ? 'help' : null;
  }

  // ------------------------------------------------------------- drawing

  private entries(at: number): Entry[] {
    const { groups } = this.h;
    if (!groups) return this.sections.map((q, i) => ({ at: i, text: q.heading }));
    const out: Entry[] = [];
    let last = '';
    const here = this.sections[at]!.group;
    this.sections.forEach((q, i) => {
      if (q.group !== last) {
        const n = this.sections.filter((o) => o.group === q.group).length;
        out.push({ at: i, text: `${groups[q.group] ?? q.group}  ${n}`, group: true });
        last = q.group;
      }
      if (q.group === here) out.push({ at: i, text: q.heading });
    });
    return out;
  }
  draw(d: Drawn, parts: PageParts, v: View, r: Rect, z: number, focus: 'toc' | 'help' | null): void {
    const railW = r.w > 760 ? 250 : 0;
    const at: Rect = { x: r.x + railW, y: r.y, w: r.w - railW, h: r.h };
    const man = this.lay(Math.max(24, Math.min(100, Math.floor(at.w / cellOf(v).w) - 4)));
    man.pane.draw(d, parts, v, at, z, focus === 'help', () => this.h.take('help'));
    if (railW) this.toc(d, parts, { ...r, w: railW }, z, focus === 'toc');
  }
  private toc(d: Drawn, parts: PageParts, r: Rect, z: number, active: boolean): void {
    const { ui } = this;
    const at = this.section;
    const list = this.entries(at);
    const cur = list.findIndex((e) => e.at === at && !e.group);
    const show = Math.max(1, Math.floor((r.h - 26) / 26));
    if (cur < this.from) this.from = cur;
    if (cur >= this.from + show) this.from = cur - show + 1;
    this.from = Math.max(0, Math.min(this.from, list.length - show));
    // (A group's own row is seen with its first section.)
    if (list[this.from - 1]?.group && cur < this.from + show - 1) this.from--;
    parts.put(d, ui, `${this.id}-toc`, z, r, [at, this.from, active, list.length], (s, hots) => {
      caption(s, r.x + 12, r.y + 6, 'Sections');
      const [f, g] = [serif(16, false), display(11, 0.12)];
      list.slice(this.from, this.from + show).forEach((q, k) => {
        const b = { x: r.x, y: r.y + 26 + k * 26, w: r.w - 18, h: 26 };
        const id = `toc-${q.group ? 'g' : ''}${q.at}`;
        const on = !q.group && q.at === at;
        if (on && active) s.box({ x: b.x + 2, y: b.y + 5, w: 2, h: 16 }, { r: 1, fill: [LK.skOn] });
        if (q.group) s.text(b.x + 12, baseline(g, b.y + 8, 11), fit(g, q.text, b.w - 16), g, { color: ui.hot === id ? LK.text : LK.dim });
        else s.text(b.x + (this.h.groups ? 22 : 12), baseline(f, b.y + 3, 20), fit(f, q.text, b.w - 26), f, { color: on ? LK.on : ui.hot === id ? LK.text : LK.item });
        hots.push({ id, rect: b, press: () => (this.h.take('toc'), this.goto(q.at)), wheel: (n) => this.goto(this.section + Math.sign(n)) });
      });
    });
  }
}
