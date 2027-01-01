// The script editor (src/editor/script-frame.tsx) and the script manual, as
// pages: over the Scripts page, or in a window of their own beside the game.

import type { Text, Transaction } from '@codemirror/state';
import { scriptState } from '../../../src/chrome/frames/scripts-model';
import { nameAt } from '../../../src/editor/lua-api';
import { SCRIPT_MANUAL_GROUPS, manualSectionOf } from '../../../src/editor/script-reference';
import type { ScriptLibrary } from '../../../src/scripts';
import { syntaxProblem } from '../../../src/scripts/check';
import { type Draft, draftOf, keepDraft } from '../drafts';
import { appManual } from '../library';
import type { Op } from '../scene';
import { timeAgo } from './ago';
import { cellOf, ink } from './code-view';
import { CodePane, Dialog, type Drawn, Flash, PageParts, ground, nothing } from './kit';
import { LUA, known, luaClass } from './lang-lua';
import { LK, type Button, backButton, button, rule } from './lantern';
import { LuaAssist } from './lua-assist';
import { LuaLint } from './lua-lint';
import { Manual } from './manual';
import { baseline, display, fit, serif, width } from './svg';
import type { Page, Ui, View } from './ui';

type Over = { sheets(v: View): Drawn['sheets'] } | null;
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export interface ScriptEditorHost {
  library: ScriptLibrary;
  name: string;
  /** It lies over the start page's sky; else it has a window of its own. */
  over: Over;
  /** A game is on. */
  playing(): boolean;
  /** Whether it runs; null: no game. */
  running(name: string): boolean | null;
  /** What is written here is not written to the account one is logged in to. */
  stays(): boolean;
  /** The script has another name now. */
  renamed(from: string, to: string): void;
  /** Opens another script's editor. */
  edit(name: string): void;
  closed(said: string | null, bad: boolean): void;
}

const places = new Map<string, { anchor: number; head: number; line: number }>();
export const STAYS = 'Scripts stay in this app: they are not written to your account.';

export class ScriptEditor implements Page {
  name: string;
  private readonly pane: CodePane;
  private readonly assist: LuaAssist;
  private readonly lint: LuaLint;
  private readonly flash: Flash;
  private readonly parts = new PageParts();
  private readonly off: () => void;
  /** The text as it is stored, and the text here when it was. */
  private base: string;
  private baseDoc: Text;
  private busy = false;
  private asking = false;
  private gone = false;
  private savedAny = false;
  private draftTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly readOnly: boolean;

  constructor(private readonly ui: Ui, private readonly h: ScriptEditorHost) {
    this.flash = new Flash(ui);
    this.name = h.name;
    const info = h.library.get(h.name)!;
    this.readOnly = info.readonly;
    this.base = info.source;
    let on: ((tr: Transaction) => void) | null = null;
    this.pane = CodePane.of(ui, 'se-code', info.source, this.flash, { lang: LUA, readOnly: info.readonly, onChange: () => this.soon(), onTr: (tr) => on?.(tr) });
    const { buf, view } = this.pane;
    this.baseDoc = buf.state.doc;
    this.assist = new LuaAssist(ui, () => buf);
    this.lint = new LuaLint(buf, {
      name: () => this.name, check: syntaxProblem, playing: () => h.playing(),
      show: (list) => ((this.pane.problems = list), ui.changed()),
    });
    this.lint.failed(info.lastError);
    on = (tr) => (this.lint.after(tr), this.assist.after(tr));
    view.rest = (pos) => this.assist.rest(this.ui.top === this ? pos : null);
    this.off = h.library.subscribe(() => this.elsewhere());
    const at = places.get(h.name);
    if (at) {
      buf.select(at.anchor, at.head);
      buf.top = { line: Math.min(at.line, buf.state.doc.lines), row: 0 };
      buf.scroll(0);
    }
  }

  unsaved(): boolean {
    return !this.gone && !this.pane.buf.state.doc.eq(this.baseDoc);
  }
  private mark(source: string): void {
    this.base = source;
    this.baseDoc = this.pane.buf.state.toText(source);
    this.lint.stored(source);
  }
  /** The library changed: another version, or what the script failed on. */
  private elsewhere(): void {
    if (this.busy || this.gone) return;
    const info = this.h.library.get(this.name);
    this.ui.changed();
    if (!info) return;
    this.lint.failed(info.lastError);
    if (info.source === this.base || this.unsaved()) return;
    this.pane.buf.replace(info.source);
    this.mark(info.source);
    this.flash.show('Changed elsewhere: this is the new version.', false, 4000);
  }

  // ------------------------------------------------------------- a draft

  offer(): void {
    const d = draftOf('script', this.name);
    if (!d) return;
    if (this.readOnly || d.text === this.base) return keepDraft('script', this.name, null);
    const other = d.base !== this.base;
    const box = new Dialog(this.ui, {
      title: 'Script',
      question: 'There is text here that was never saved.',
      note: `It is from ${timeAgo(d.at) || 'before'}.${other ? ' The script has another version since.' : ''} Bring it back, or go on with the script as it is stored?`,
      buttons: [
        { id: 'back', label: 'Bring it back', letter: 'b', primary: true, enter: true, press: () => (box.done(), this.bring(d, other)) },
        { id: 'throw', label: 'Throw it away', letter: 't', danger: true, press: () => (box.done(), keepDraft('script', this.name, null)) },
      ],
      cancel: () => box.done(),
    });
    this.ui.push(box);
  }
  private bring(d: Draft, other: boolean): void {
    const { buf } = this.pane;
    buf.apply({ changes: { from: 0, to: buf.state.doc.length, insert: buf.state.toText(d.text) } });
    // (Saved as a script of its own beside the version that came since.)
    if (other) this.base = d.base;
    this.flash.show('The text is back. Save keeps it.', false, 4000);
  }
  private readonly keep = (): void => {
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    keepDraft('script', this.name, this.unsaved() ? { text: this.pane.buf.text, base: this.base, at: Date.now() } : null);
  };
  leaving(): void {
    if (this.unsaved()) this.keep();
  }
  private soon(): void {
    this.draftTimer ??= setTimeout(this.keep, 700);
  }

  // ---------------------------------------------------------------- save

  /** True when the text is stored. */
  private async save(): Promise<boolean> {
    if (this.busy) return false;
    if (this.readOnly) return true;
    const { library: lib } = this.h;
    this.busy = true;
    const from = this.name;
    const text = this.pane.buf.text;
    try {
      const now = lib.get(from);
      const own = now?.source === this.base || now?.source === text;
      let said: string;
      let bad = false;
      if (now && own) {
        const { name, warnings } = await lib.save(from, text);
        this.name = name;
        said = warnings[0] ?? (name !== from ? `Saved as ${name}.` : !now.enabled ? 'Saved. Turn it on in the list to run it.' : this.h.playing() ? 'Saved. The script reloads.' : 'Saved.');
        bad = warnings.length > 0;
      } else {
        // Another version came while this one was written: both are kept.
        this.name = (await lib.create(now ? undefined : from, text)).name;
        said = now ? `${from} was changed elsewhere while you edited. Your version is saved as ${this.name}.` : `Saved. ${from} was gone from the list and is there again.`;
        bad = !!now;
      }
      const stored = lib.get(this.name)!.source;
      // (Typed meanwhile: it is still here, and not saved.)
      if (stored !== text && this.pane.buf.text === text) this.pane.buf.replace(stored);
      this.mark(stored);
      this.savedAny = true;
      if (this.name !== from) {
        keepDraft('script', from, null);
        this.h.renamed(from, this.name);
      }
      this.keep();
      this.flash.show(said, bad, bad || said.length > 24 ? 6000 : 1500);
      return true;
    } catch (e) {
      this.flash.show(`Not saved: ${why(e)}`, true, 8000);
      return false;
    } finally {
      this.busy = false;
    }
  }
  private async duplicate(): Promise<void> {
    try {
      const { name } = await this.h.library.duplicate(this.name);
      this.leave(`${name} is a copy to change.`);
      this.h.edit(name);
    } catch (e) {
      this.flash.show(why(e), true);
    }
  }

  private leave(said: string | null, bad = false): void {
    this.gone = true;
    clearTimeout(this.draftTimer);
    this.assist.dispose();
    this.lint.dispose();
    this.off();
    keepDraft('script', this.name, null);
    const { buf } = this.pane;
    places.set(this.name, { anchor: buf.state.selection.main.anchor, head: buf.head, line: buf.top.line });
    this.ui.pop(this);
    this.h.closed(said, bad);
  }
  close(): void {
    if (this.asking || this.gone) return;
    const said = this.savedAny ? `Saved ${this.name}.` : null;
    if (!this.unsaved()) return this.leave(said);
    this.asking = true;
    const end = (): void => ((this.asking = false), box.done());
    const box = new Dialog(this.ui, {
      title: 'Script', question: `Save changes to ${this.name}?`, wide: 560,
      buttons: [
        { id: 'yes', label: 'Yes, save', letter: 'y', primary: true, enter: true, press: () => (end(), void this.save().then((ok) => ok && this.leave(this.flash.bad ? this.flash.text : `Saved ${this.name}.`, this.flash.bad))) },
        { id: 'no', label: 'No, discard', letter: 'n', danger: true, press: () => (end(), this.leave(said)) },
        { id: 'keep', label: 'Keep editing', press: end },
      ],
      cancel: end,
    });
    this.ui.push(box);
  }

  // ---------------------------------------------------------------- keys

  private manual(): void {
    const { buf } = this.pane;
    const line = buf.state.doc.lineAt(buf.head);
    const hit = nameAt(line.text, buf.head - line.from);
    this.ui.push(new ScriptManual(this.ui, this.h.over, hit?.doc.name));
  }
  hidden(): void {
    this.assist.away();
  }
  key(name: string, text: string): void {
    const { pane, assist } = this;
    this.ui.changed();
    if (name === 'Ctrl+S') return void this.save();
    if (name === 'F1') return this.manual();
    if (pane.writing && !this.readOnly && assist.key(name)) return;
    if (pane.key(name, text)) return;
    if (name === 'Escape') this.close();
  }

  // ------------------------------------------------------------- drawing

  draw(v: View): Drawn {
    const d = nothing();
    const { ui, h, parts, pane, name } = this;
    const { box, r, top } = ground(d, parts, ui, v, 'se-box', 'Script', h.over);
    const dirty = this.unsaved();
    const info = h.library.get(name);
    const st = info ? scriptState(info, h.running(name)) : { text: 'gone from the list', cls: 'err' };
    const state = this.readOnly ? `comes with the app, read-only · ${st.text}` : st.text;
    const stays = !this.readOnly && h.stays();
    parts.put(d, ui, 'se-head', 7, { x: box.x, y: box.y + (h.over ? 14 : 4), w: box.w, h: top + 36 }, [name, dirty, state, stays], (s, hots) => {
      if (h.over) backButton(s, hots, box, ui.hot, () => this.close());
      const f = display(22, 0.1);
      const title = fit(f, name, r.w * 0.5);
      s.text(r.x, baseline(f, r.y + 5, 24), title, f, { color: LK.head });
      let x = r.x + width(f, title) + 14;
      if (dirty) s.raw(`<circle cx="${x + 2}" cy="${r.y + 19}" r="4" fill="${LK.accent}"/>`), (x += 18);
      const g = serif(15);
      s.raw(`<circle cx="${x + 7}" cy="${r.y + 19}" r="3.5" fill="${st.cls === 'ok' ? LK.ok : st.cls === 'err' ? LK.danger : LK.faint}"/>`);
      const right = r.x + r.w;
      const note = stays ? fit(g, STAYS, Math.max(0, r.w - 260)) : '';
      const nw = note ? width(g, note) + 20 : 0;
      const below = nw && right - nw - x - 18 < 60;
      s.text(x + 18, baseline(g, r.y + 10, 18), fit(g, state, right - x - 18 - (below ? 0 : nw)), g, { color: LK.dim });
      if (note) s.text(right, baseline(g, r.y + (below ? 28 : 10), 18), note, g, { color: LK.accent, anchor: 'end' });
    });

    const { w: cw, h: ch } = cellOf(v);
    const footH = 48;
    const main = { x: r.x, y: r.y + 50, w: r.w, h: r.h - 50 - footH - 12 };
    const mine = ui.top === this;
    pane.draw(d, parts, v, main, 8, mine, () => {});
    if (mine) {
      const a = this.assist.draw(v, 12, { x: r.x, y: r.y, w: r.w, h: r.h }, (pos) => pane.view.place(pos));
      d.cells.push(...a.cells);
      d.hots.push(...a.hots);
    }

    const fy = r.y + r.h - footH;
    const list: Button[] = [
      this.readOnly ? { id: 'copy', label: 'Duplicate', icon: 'duplicate', primary: true, press: () => void this.duplicate() } : { id: 'save', label: 'Save', icon: 'save', primary: true, press: () => void this.save() },
      { id: 'find', label: 'Find', icon: 'find', press: () => (pane.find(), ui.changed()) },
      { id: 'manual', label: 'Manual', icon: 'info', press: () => this.manual() },
    ];
    const first = pane.problems.find((p) => p.bad) ?? pane.problems[0];
    const say = this.flash.text || (first ? `Line ${first.line}: ${first.text}` : '');
    const bad = this.flash.text ? this.flash.bad : !!first?.bad;
    parts.put(d, ui, 'se-foot', 7, { x: r.x, y: fy, w: r.w, h: footH + 8 }, [say, bad, dirty], (s, hots) => {
      rule(s, r.x, fy, r.w);
      let x = r.x;
      for (const b of list) x += button(s, hots, x, fy + 14, { ...b, small: true }, ui.hot).w + 8;
      const g = serif(15);
      const right = r.x + r.w - 17 * cw;
      const words = dirty ? 'Modified' : '';
      if (words) s.text(right, baseline(g, fy + 19, 18), words, g, { color: LK.accent, anchor: 'end' });
      const room = right - (words ? width(g, words) + 24 : 0) - x;
      if (say && room > 40) s.text(x + room / 2, baseline(serif(16), fy + 18, 20), fit(serif(16), say, room), serif(16), { color: bad ? (this.flash.text ? LK.flashFail : LK.danger) : this.flash.text ? LK.flash : LK.accent, anchor: 'middle' });
    });
    const { buf } = pane;
    const line = buf.state.doc.lineAt(buf.head);
    const t = `Ln ${line.number}, Col ${buf.head - line.from + 1}`;
    const ops: Op[] = [['t', (r.x + r.w) / cw - t.length, (fy + 28 - ch / 2) / ch, t, ink(LK.faint), 0]];
    d.cells.push({ id: 'se-status', z: 8, clip: { x: r.x, y: fy, w: r.w, h: footH }, ops });
    return d;
  }
}

/** Where the manual was left. */
let read = 0;

export class ScriptManual implements Page {
  private readonly flash: Flash;
  private readonly parts = new PageParts();
  private readonly manual: Manual;
  private zone: 'toc' | 'help' = 'toc';
  constructor(private readonly ui: Ui, private readonly over: Over, name?: string) {
    this.flash = new Flash(ui);
    this.manual = new Manual(ui, 'sm', {
      sections: appManual, groups: SCRIPT_MANUAL_GROUPS, luaNames: known,
      cls: (c) => luaClass(c as Parameters<typeof luaClass>[0]), take: (z) => (this.zone = z),
    }, this.flash);
    const at = name ? manualSectionOf(name) : -1;
    this.manual.goto(at >= 0 ? at : read);
  }
  close(): void {
    read = this.manual.section;
    this.ui.pop(this);
  }
  key(name: string, text: string): void {
    this.ui.changed();
    const to = this.manual.key(this.zone, name, text);
    if (to) return void (this.zone = to);
    if (name === 'Tab' || name === 'Shift+Tab') this.zone = this.zone === 'toc' ? 'help' : 'toc';
    else if (name === 'Escape' || name === 'F1') this.close();
  }
  draw(v: View): Drawn {
    const d = nothing();
    const { ui, parts } = this;
    const { box, r, top } = ground(d, parts, ui, v, 'sm-box', 'Script Manual', this.over);
    const footH = 46;
    parts.put(d, ui, 'sm-head', 7, { x: box.x, y: box.y, w: box.w, h: top + 10 }, 0, (s, hots) => this.over && backButton(s, hots, box, ui.hot, () => this.close()));
    this.manual.draw(d, parts, v, { ...r, h: r.h - footH - 10 }, 8, ui.top === this ? this.zone : null);
    const fy = r.y + r.h - footH;
    parts.put(d, ui, 'sm-foot', 7, { x: r.x, y: fy, w: r.w, h: footH + 8 }, [this.flash.text], (s, hots) => {
      rule(s, r.x, fy, r.w);
      let x = r.x;
      const list: Button[] = [...(this.over ? [] : [{ id: 'back', label: 'Back', icon: 'back', press: () => this.close() } as const]), { id: 'find', label: 'Find', icon: 'find', press: () => ((this.zone = 'help'), this.manual.find(), ui.changed()) }];
      for (const b of list) x += button(s, hots, x, fy + 14, { ...b, small: true }, ui.hot).w + 8;
      s.text(r.x + r.w, baseline(serif(15), fy + 19, 18), this.flash.text || 'N and P go to the next section and the one before.', serif(15), { color: LK.dim, anchor: 'end' });
    });
    return d;
  }
}
