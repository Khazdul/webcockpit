// The profile editor (src/editor/profile/editor.tsx) as a page: over the
// start page in the client's window, or in a window of its own beside the
// game. The web's model applies and rebases (src/editor/profile/model.ts);
// Lite, Editor and Help are its three views.

import { type EditorHost, type Mode, type Outcome, type CommitWhy, ProfileModel } from '../../../src/editor/profile/model';
import { type EditorViewName, KINDS, KIND_LETTERS, type SaveState, VIEW_LABELS, liveText, pendingDoc, statusText, stepView } from '../../../src/editor/logic';
import { captureStep } from './capture';
import { type HelpSection, helpSections } from '../../../src/editor/help';
import { balanceText } from '../../../src/editor/syntax';
import { type EntryNode, alignDoc, parseProfile, rebaseDoc, serialize } from '../../../src/script/doc';
import { displayKey } from '../../../src/script/keys';
import { keepView, viewOf } from '../../../src/editor/profile/place';
import { type Draft, draftOf, keepDraft } from '../drafts';
import type { Op } from '../scene';
import { cellOf, ink } from './code-view';
import { CodePane, Dialog, type Drawn, Flash, PageParts, ground, nothing, seg } from './kit';
import { LK, type Button, backButton, button, rule } from './lantern';
import { TT, hintOf, problems, scanned } from './lang-tt';
import { Manual } from './manual';
import { Lite, type LiteHost, type LiteZone } from './profile-lite';
import { timeAgo } from './ago';
import { type Rect, baseline, display, fit, serif } from './svg';
import type { Page, Ui, View } from './ui';

type Zone = 'views' | 'buffer' | 'help' | 'toc' | LiteZone;

export interface ProfileEditorHost extends EditorHost {
  colors: LiteHost['colors'];
  /** A game is on, with this profile or another. */
  connected(): boolean;
  /** What loading the text would warn of. */
  lint(text: string): string[];
  /** It lies over the start page's sky; else it has a window of its own. */
  over: { sheets(v: View): Drawn['sheets'] } | null;
  /** It is closed; what this visit did, in words. */
  closed(said: string | null, bad: boolean): void;
}

/** The web's manual, where its words on dropping files are the app's own way. */
export const manual = (): HelpSection[] => helpSections().map((q) => ({ ...q, text: q.text?.map((t) => t.replace(/Drop the files on its page or choose them, .* files it #reads; a receipt then shows .*$/, 'Name the file there; Tab completes its path. A file it #reads is imported on its own. The page then says how much was translated, kept as #nop or skipped.')) }));

/** Where a text's caret and scrolling were left, for as long as the app runs. */
const places = new Map<string, { anchor: number; head: number; line: number }>();
/** A text this long is tried only when it is saved; beside a game one shorter than that is not tried. */
const LONG = 400_000;
const LONG_LIVE = 60_000;

export class ProfileEditor implements Page {
  private mode: Mode;
  private help = false;
  private zone: Zone;
  private readonly model: ProfileModel;
  private readonly lite: Lite;
  private readonly code: CodePane;
  private readonly flash: Flash;
  private readonly parts = new PageParts();
  private readonly off: (() => void)[] = [];
  private held = false;
  private saveFailed = false;
  private warnings: string[] = [];
  private slow = false;
  private lintTimer: ReturnType<typeof setTimeout> | undefined;
  private draftTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly manual: Manual;
  private asking = false;

  constructor(private readonly ui: Ui, private readonly h: ProfileEditorHost) {
    this.flash = new Flash(ui);
    this.manual = new Manual(ui, 'pe', { sections: manual, take: (z) => this.act(() => (this.zone = z)) }, this.flash);
    this.mode = viewOf(h.name);
    this.zone = this.mode === 'editor' ? 'buffer' : 'list';
    const doc = parseProfile(h.text);
    this.lite = new Lite(ui, { name: h.name, base: () => this.model.base, commit: () => this.commit(), bind: (e, fresh) => this.bind(e, fresh), focus: (z) => (this.zone = z), colors: () => h.colors() }, this.flash, doc);
    this.code = CodePane.of(ui, 'pe-code', h.text, this.flash, { lang: TT, eol: doc.eol, onChange: () => this.typed() });
    this.model = new ProfileModel(h, {
      mode: () => this.mode,
      doc: () => this.lite.doc,
      setDoc: (f) => (this.lite.doc = f(this.lite.doc)),
      buffer: () => this.code.buf.text,
      setBuffer: (t) => this.code.buf.replace(t),
      baseChanged: () => (this.lite.sort(), this.look(0), ui.changed()),
      report: (out, why) => this.report(out, why),
    }, doc);
    this.off.push(this.model.follow(), h.onLiveChange?.(() => ui.changed()) ?? (() => {}));
    const at = places.get(h.name);
    if (at) {
      this.code.buf.select(at.anchor, at.head);
      this.code.buf.top = { line: Math.min(at.line, this.code.buf.state.doc.lines), row: 0 };
      this.code.buf.scroll(0);
    }
    this.look(0);
  }

  get name(): string {
    return this.h.name;
  }
  /** Something here is not in the profile yet. */
  unsaved(): boolean {
    return this.model.alive && !this.model.closing && this.model.unapplied();
  }

  // ------------------------------------------------------------- a draft

  /** Text from before that was never saved is offered. */
  offer(): void {
    const d = draftOf('profile', this.h.name);
    if (!d) return;
    if (d.text === this.h.text) return keepDraft('profile', this.h.name, null);
    const box = new Dialog(this.ui, {
      title: 'Profile',
      question: 'There is text here that was never saved.',
      note: `It is from ${timeAgo(d.at) || 'before'}. Bring it back, or go on with the profile as it is stored?`,
      buttons: [
        { id: 'back', label: 'Bring it back', letter: 'b', primary: true, enter: true, press: () => (box.done(), this.bring(d)) },
        { id: 'throw', label: 'Throw it away', letter: 't', danger: true, press: () => (box.done(), keepDraft('profile', this.h.name, null)) },
      ],
      cancel: () => box.done(),
    });
    this.ui.push(box);
  }
  private bring(d: Draft): void {
    const from = parseProfile(d.base);
    const onto = this.model.base;
    const text = d.base === serialize(onto) ? d.text : serialize(rebaseDoc(from, alignDoc(from, parseProfile(d.text)), alignDoc(from, onto)));
    this.view('editor');
    this.code.buf.apply({ changes: { from: 0, to: this.code.buf.state.doc.length, insert: this.code.buf.state.toText(text) } });
    this.flash.show('The text is back. Save keeps it.', false, 4000);
  }
  private text(): string {
    return this.mode === 'editor' ? this.code.buf.text : serialize(pendingDoc(this.model.base, this.lite.doc));
  }
  private readonly keep = (): void => {
    clearTimeout(this.draftTimer);
    this.draftTimer = undefined;
    keepDraft('profile', this.h.name, this.unsaved() ? { text: this.text(), base: serialize(this.model.base), at: Date.now() } : null);
  };
  /** The app ends: what is written is kept. */
  leaving(): void {
    if (this.unsaved()) this.keep();
  }
  private soon(): void {
    this.draftTimer ??= setTimeout(this.keep, 700);
  }

  private typed(): void {
    this.soon();
    this.look();
  }
  /** Looks for problems when the typing has paused. */
  private look(ms = 500): void {
    clearTimeout(this.lintTimer);
    this.lintTimer = setTimeout(() => {
      if (!this.model.alive || this.mode !== 'editor') return;
      const { state } = this.code.buf;
      scanned(state, false);
      // Loading a text takes some of the game's time: beside a game only one that takes little is tried.
      if (state.doc.length < (this.h.isLive() ? (this.slow ? 0 : LONG_LIVE) : ms === 0 ? Infinity : LONG)) {
        const from = performance.now();
        this.warnings = this.h.lint(state.doc.toString());
        this.slow = performance.now() - from > 8;
      } else this.warnings = [];
      this.code.problems = problems(state, this.warnings);
      this.ui.changed();
    }, ms);
  }

  // --------------------------------------------------------------- apply

  private commit(): void {
    void this.model.commit('auto').then(this.keep);
  }
  private save(): void {
    void this.model.commit('save').then(this.keep);
  }
  private report(out: Outcome, why: CommitWhy): void {
    const live = this.h.isLive();
    const word = live ? 'Applied' : 'Saved';
    this.ui.changed();
    if (out.kind === 'clean') {
      this.saveFailed = this.held = false;
      if (!out.changed) {
        if (why === 'save') this.flash.show(live ? 'Nothing to apply.' : 'Nothing to save.');
      } else if (out.added.length) this.flash.show(`${word} · ${out.added.length === 1 ? 'a new warning' : `${out.added.length} new warnings`}: ${out.added[0]}`, false, 6000);
      else if (why === 'save' || !this.flash.text) this.flash.show(word);
    } else if (out.kind === 'held' || out.kind === 'failed') {
      this.held = true;
      if (out.message) this.flash.show(out.message, true);
    }
  }
  /** Lite applies where an edit is finished: another field, entry, kind or place (editor.tsx `spot`). */
  private act(fn: () => void): void {
    const spot = (): [Zone, string, number | undefined, string, Mode] => [this.zone, this.lite.field, this.lite.cur?.id, this.lite.kind, this.mode];
    const [zone, field, id, kind, mode] = spot();
    fn();
    this.ui.changed();
    if (mode !== 'lite' || this.mode !== 'lite') return;
    const [z, f, i, k] = spot();
    const left = zone === 'detail' && (z !== 'detail' || f !== field || i !== id);
    if (zone === 'detail' && field === 'pattern' && left) this.lite.leavePattern();
    if (!left && i === id && k === kind) return void (this.lite.doc !== this.model.base && this.soon());
    if (field === 'pattern' && z === 'detail' && f === 'body' && i === id && this.lite.waiting) return;
    this.commit();
  }
  blur(): void {
    if (this.mode === 'lite' && !this.help && this.unsaved()) this.commit();
  }

  private leave(): void {
    this.model.closing = true;
    const said = !this.model.savedAny ? null : this.h.isLive() ? 'Profile updated.' : `Saved ${this.h.name}.`;
    this.gone(said);
  }
  private gone(said: string | null, bad = false): void {
    this.model.closing = true;
    clearTimeout(this.lintTimer);
    clearTimeout(this.draftTimer);
    keepDraft('profile', this.h.name, null);
    const { buf } = this.code;
    places.set(this.h.name, { anchor: buf.state.selection.main.anchor, head: buf.head, line: buf.top.line });
    for (const off of this.off) off();
    this.model.dispose();
    this.ui.pop(this);
    this.h.closed(said, bad);
  }
  close(): void {
    if (this.asking) return;
    this.asking = true;
    void this.ask().finally(() => (this.asking = false));
  }
  private async ask(): Promise<void> {
    await this.model.settle();
    if (!this.model.alive) return;
    if (!this.model.unapplied()) return this.leave();
    if (this.saveFailed) return this.gone(`Changes to ${this.h.name} were not saved.`, true);
    if (this.h.isLive()) {
      const why = this.model.nothingApplicable();
      if (why) return this.notApplied(why);
      const box = new Dialog(this.ui, {
        title: 'Profile', question: 'Apply changes to your profile?', note: 'They go into the running game.',
        buttons: [
          { id: 'yes', label: 'Yes, apply', letter: 'y', primary: true, enter: true, press: () => (box.done(), void this.last('modal')) },
          { id: 'no', label: 'No, discard', letter: 'n', danger: true, press: () => (box.done(), this.gone(null)) },
          { id: 'keep', label: 'Keep editing', press: () => box.done() },
        ],
        wide: 560, cancel: () => box.done(),
      });
      return this.ui.push(box);
    }
    await this.last('close');
  }
  private async last(why: 'modal' | 'close'): Promise<void> {
    const out = await this.model.commit(why);
    if (out.kind === 'clean') this.leave();
    else if (out.kind === 'failed') {
      this.saveFailed = true;
      this.flash.show(`${out.message} · Esc again leaves without saving`, true, 8000);
    } else if (out.kind === 'held') this.notApplied(out.message);
  }
  private notApplied(why: string): void {
    const box = new Dialog(this.ui, {
      title: 'Profile', question: why, note: 'Fix it to keep it, or leave without it.', bad: true, wide: 520,
      buttons: [
        { id: 'no', label: 'No, discard', letter: 'n', danger: true, press: () => (box.done(), this.gone(null)) },
        { id: 'keep', label: 'Keep editing', enter: true, press: () => box.done() },
      ],
      cancel: () => box.done(),
    });
    this.ui.push(box);
  }

  // --------------------------------------------------------------- views

  private view(v: EditorViewName, stay = false): void {
    this.flash.clear();
    this.help = v === 'help';
    if (v !== 'help' && v !== this.mode) {
      const { model, lite, code } = this;
      if (v === 'editor') {
        code.buf.replace(serialize((lite.doc = pendingDoc(model.base, lite.doc))));
        this.mode = v;
        this.look(0);
      } else {
        const doc = alignDoc(model.base, parseProfile(code.buf.text));
        this.mode = v;
        lite.replaced(doc);
        // Back in Lite, the text is applied (ADR 0105).
        this.commit();
      }
      keepView(this.h.name, v);
    }
    this.zone = stay ? 'views' : v === 'lite' ? 'list' : v === 'editor' ? 'buffer' : 'help';
  }
  private bind(e: EntryNode, fresh: boolean): void {
    const end = (): void => {
      box.done();
      this.ui.out(['resetDead']);
    };
    const cancel = (): void => {
      end();
      if (fresh) this.act(() => (this.lite.remove(e.id), (this.zone = 'list')));
    };
    const box = new Dialog(this.ui, {
      title: 'Bind key', question: 'Press the key to bind…', note: fresh || !e.pattern ? 'For the new macro.' : `For the macro on ${displayKey(e.pattern)}.`, wide: 420,
      buttons: [{ id: 'cancel', label: 'Cancel', press: cancel }],
      keys: (_n, _t, raw) => {
        const step = captureStep(raw);
        if (step.kind === 'cancel') cancel();
        else if (step.kind === 'error') box.fail(step.error);
        else if (step.kind === 'bind') {
          end();
          this.act(() => {
            this.lite.bound(e.id, step.name);
            this.zone = 'detail';
            if (fresh) this.lite.field = 'body';
          });
          this.commit();
          this.flash.show(`Bound to ${displayKey(step.name)}.`, false, 2000);
        }
        return true;
      },
      cancel,
    });
    this.ui.push(box);
  }

  // ---------------------------------------------------------------- keys

  private ring(): { z: Zone; f?: Lite['field'] }[] {
    if (this.help) return [{ z: 'views' }, { z: 'toc' }, { z: 'help' }];
    if (this.mode === 'editor') return [{ z: 'views' }, { z: 'buffer' }];
    return [{ z: 'views' }, { z: 'rail' }, { z: 'list' }, ...this.lite.fields.map((f) => ({ z: 'detail' as const, f }))];
  }
  private readonly page = { rows: 10 };

  key(name: string, text: string): void {
    this.act(() => this.press(name, text));
  }
  private press(name: string, text: string): void {
    const { lite, zone } = this;
    if (name === 'Ctrl+S') return this.save();
    const shown: EditorViewName = this.help ? 'help' : this.mode;
    // The text with the keys goes first; its Tab is an indent.
    if (zone === 'buffer' && this.code.key(name, text)) return;
    if (this.help && (zone !== 'views' || /^(Ctrl\+|F3$)/.test(name) || /^[np]$/i.test(text))) {
      const to = this.manual.key(zone === 'help' ? 'help' : 'toc', name, text);
      if (to) return void (this.zone = zone === 'views' && to === 'toc' ? zone : to);
    }
    const typing = zone === 'detail' && lite.typing;
    if (typing && lite.key('detail', name, text, 0)) return;
    if (name === 'Escape') {
      if (zone === 'buffer') this.zone = 'views';
      else if (zone === 'detail') this.zone = 'list';
      else this.close();
      return;
    }
    if (name === 'Tab' || name === 'Shift+Tab') {
      const ring = this.ring();
      const at = Math.max(0, ring.findIndex((o) => o.z === zone && (o.z !== 'detail' || o.f === lite.field)));
      const next = ring[(at + (name === 'Tab' ? 1 : ring.length - 1)) % ring.length]!;
      this.zone = next.z;
      if (next.f) lite.field = next.f;
      return;
    }
    if (!this.help && this.mode === 'editor' && (name === 'Ctrl+F' || name === 'Ctrl+H')) return void ((this.zone = 'buffer'), this.code.key(name, text));
    const l = text.length === 1 && !typing ? text.toLowerCase() : '';
    const view = VIEW_LABELS.find((v) => v.letter === l);
    if (view && !(zone === 'buffer')) return this.view(view.view);
    if (!this.help && this.mode === 'lite') {
      const kind = KINDS.find((k) => KIND_LETTERS[k] === l);
      if (kind) return lite.selectKind(kind), void (zone !== 'rail' && (this.zone = 'list'));
      if (l === 'n') return lite.add();
      if (l === 'd') return lite.delete(), void (zone === 'detail' && (this.zone = 'list'));
    }
    if (zone === 'views') {
      if (name === 'ArrowLeft' || name === 'ArrowRight') this.view(stepView(shown, name === 'ArrowLeft' ? -1 : 1), true);
      else if (['ArrowDown', 'Enter', 'Space'].includes(name)) this.zone = this.help ? 'toc' : this.mode === 'editor' ? 'buffer' : 'rail';
      return;
    }
    if (zone === 'rail' || zone === 'list' || zone === 'detail') lite.key(zone, name, text, this.page.rows);
  }

  // ------------------------------------------------------------- drawing

  draw(v: View): Drawn {
    const d = nothing();
    const { ui, h, parts, lite } = this;
    const { over } = h;
    const { box, r, top } = ground(d, parts, ui, v, 'pe-box', 'Profile', over);
    const live = h.isLive();
    const shown: EditorViewName = this.help ? 'help' : this.mode;

    const head = { x: box.x, y: box.y + (over ? 14 : 4), w: box.w, h: top + 36 };
    parts.put(d, ui, 'pe-head', 7, head, [shown, live, h.connected(), this.zone === 'views'], (s, hots) => {
      if (over) backButton(s, hots, box, ui.hot, () => this.close());
      const f = display(22, 0.1);
      const name = fit(f, h.name, r.w - 420);
      s.text(r.x, baseline(f, r.y + 5, 24), name, f, { color: LK.head });
      const at = r.x + host.measure(f.family, true, false, 22, 2.2, name) + 18;
      const fl = serif(15);
      s.raw(`<circle cx="${at + 3.5}" cy="${r.y + 19}" r="3.5" fill="${live ? LK.ok : LK.faint}"/>`);
      if (r.w > 640) s.text(at + 15, baseline(fl, r.y + 10, 18), fit(fl, over ? 'Changes are saved' : !live && h.connected() ? 'Another profile is in play · changes are saved' : liveText(live), r.x + r.w - 270 - at - 15), fl, { color: LK.dim });
      seg(s, hots, r.x + r.w, r.y, VIEW_LABELS.map((q) => ({ id: `view-${q.view}`, label: q.label, letter: q.letter, on: q.view === shown, press: () => this.act(() => this.view(q.view)) })), ui.hot, this.zone === 'views');
    });

    const footH = 48;
    const main: Rect = { x: r.x, y: r.y + 50, w: r.w, h: r.h - 50 - footH - 12 };
    const { w: cw, h: ch } = cellOf(v);
    const take = (z: Zone) => (): void => this.act(() => (this.zone = z));
    const top_ = ui.top === this;
    if (shown === 'editor') this.code.draw(d, parts, v, main, 8, top_ && this.zone === 'buffer', take('buffer'));
    else if (shown === 'help') {
      this.manual.draw(d, parts, v, main, 8, top_ && (this.zone === 'help' || this.zone === 'toc') ? this.zone : null);
    } else {
      this.page.rows = Math.max(1, lite.rows(v, main.h) - 1);
      lite.draw(d, parts, v, main, top_ && ['rail', 'list', 'detail'].includes(this.zone) ? (this.zone as LiteZone) : null, (fn) => this.act(fn));
    }

    // The foot: what can be done, what was, and how it stands.
    const fy = r.y + r.h - footH;
    const list: Button[] =
      shown === 'lite'
        ? [
            { id: 'new', label: 'New entry', letter: 'n', icon: 'plus', press: () => this.act(() => lite.add()) },
            { id: 'delete', label: 'Delete', letter: 'd', icon: 'trash', danger: true, disabled: !lite.cur, press: () => this.act(() => (lite.delete(), (this.zone = 'list'))) },
          ]
        : shown === 'editor'
          ? [
              { id: 'save', label: live ? 'Apply' : 'Save', icon: 'save', primary: true, press: () => this.save() },
              { id: 'find', label: 'Find', icon: 'find', press: () => this.act(() => ((this.zone = 'buffer'), this.code.find())) },
            ]
          : [{ id: 'find', label: 'Find', icon: 'find', press: () => this.act(() => ((this.zone = 'help'), this.manual.find())) }];
    const modified = shown === 'editor' && this.model.unapplied();
    const editing = shown === 'lite' && this.model.unapplied();
    const state: SaveState = editing ? (this.held ? 'held' : 'editing') : 'clean';
    const { buf } = this.code;
    const line = buf.state.doc.lineAt(buf.head);
    const hint = shown === 'editor' ? hintOf(line.text) : null;
    const scan = shown === 'editor' ? scanned(buf.state) : null;
    const balance = scan ? balanceText(scan.scan) : '';
    const say = this.flash.text || hint || '';
    parts.put(d, ui, 'pe-foot', 7, { x: r.x, y: fy, w: r.w, h: footH + 8 }, [shown, live, !!lite.cur, say, this.flash.bad, modified, state, balance], (s, hots) => {
      rule(s, r.x, fy, r.w);
      let x = r.x;
      for (const b of list) x += button(s, hots, x, fy + 14, { ...b, small: true }, ui.hot).w + 8;
      const f = serif(16);
      const right = r.x + r.w - (shown === 'editor' ? 17 * cw : 0);
      const st = serif(15);
      // In a narrow window what was just done goes first.
      const words = fit(st, shown === 'lite' ? statusText(state, live) : [balance, modified ? 'Modified' : ''].filter(Boolean).join('  ·  '), Math.max(0, right - x - 24 - (say ? Math.min(260, (right - x) / 2) : 0)));
      const w = words ? host.measure(st.family, false, true, 15, 0, words) : 0;
      if (words) s.text(right, baseline(st, fy + 19, 18), words, st, { color: balance ? LK.danger : modified ? LK.accent : LK.dim, anchor: 'end' });
      if (shown === 'lite') s.raw(`<circle cx="${right - w - 11}" cy="${fy + 29}" r="3" fill="${state === 'clean' ? LK.ok : state === 'held' ? LK.danger : LK.accent}"/>`);
      const room = right - w - 24 - x;
      if (say && room > 40) s.text(x + room / 2, baseline(f, fy + 18, 20), fit(f, say, room), f, { color: this.flash.text ? (this.flash.bad ? LK.flashFail : LK.flash) : LK.accent, anchor: 'middle' });
    });
    if (shown === 'editor') {
      const t = `Ln ${line.number}, Col ${buf.head - line.from + 1}`;
      const ops: Op[] = [['t', (r.x + r.w) / cw - t.length, (fy + 28 - ch / 2) / ch, t, ink(LK.faint), 0]];
      d.cells.push({ id: 'pe-status', z: 8, clip: { x: r.x, y: fy, w: r.w, h: footH }, ops });
    }
    return d;
  }
}
