// What the Panes popup asks before it saves, renames, replaces or deletes a
// layout of the player's own (src/chrome/layout-dialogs.tsx): an iron box
// over the game, with the popup still open under its veil.

import { deleteLayout, findSavedLayout, overwriteLayout, renameLayout, saveLayout } from '../../../src/layout/preset-state';
import type { LayoutAsk } from '../../../src/menubar/panes-popup';
import { cleanLayoutName } from '../../../src/settings/migrate';
import type { SettingsStore } from '../../../src/settings/store';
import { LAYOUT_NAME_MAX, SAVED_LAYOUTS_MAX } from '../../../src/settings/types';
import { type Button, Field, LK, buttonRow, ironBox } from './lantern';
import { type Font, type Rect, Svg, baseline, fit, serif, width, wrap } from './svg';
import type { Hot, Page, Sheet, Ui, View } from './ui';

const Q: Font = { ...serif(20, false), bold: true };
const NOTE = serif(16);
const HINT = serif(14.5);
const ROW = serif(14, false);
const KEY = serif(16, false);
const DARK = 'rgba(16,12,10,.94)';
const [WIDE, SIDE, TOP, FOOT] = [460, 32, 46, 26];

export class LayoutDialog implements Page {
  private readonly field = new Field('name', false, LAYOUT_NAME_MAX + 8, 'My layout');
  private error = '';
  /** The button that the keys stand at; none walked to: the one that is `primary`. */
  private walked = '';
  private row = 0;

  /** `under`: the popup it was asked from; `done`: the layout it was about, if it is there, or null. */
  constructor(private readonly ui: Ui, private readonly store: SettingsStore, readonly under: Page, private readonly ask: LayoutAsk, private readonly done: (name: string | null) => void) {
    if (ask.kind === 'rename') {
      this.field.set(ask.name);
      this.field.mark = 0;
    }
  }

  private get typing(): boolean {
    return this.ask.kind === 'save' || this.ask.kind === 'rename';
  }
  private get sure(): boolean {
    return this.ask.kind === 'delete' || this.ask.kind === 'overwrite';
  }
  private end(name: string | null): void {
    this.ui.pop(this);
    this.done(name);
  }
  private readonly cancel = (): void => this.end('name' in this.ask ? this.ask.name : null);
  private readonly confirm = (): void => {
    const { ask, store } = this;
    if (ask.kind === 'delete') {
      deleteLayout(store, ask.name);
      return this.end(null);
    }
    if (ask.kind === 'overwrite') overwriteLayout(store, ask.name);
    if (ask.kind === 'overwrite' || ask.kind === 'replace') return this.cancel();
    const text = this.field.text;
    this.error = (ask.kind === 'rename' ? renameLayout(store, ask.name, text) : saveLayout(store, text)) ?? '';
    if (this.error) return this.ui.changed();
    this.end(findSavedLayout(store.get(), cleanLayoutName(text))?.name ?? null);
  };
  private replace(i: number): void {
    const l = this.store.get().savedLayouts[i];
    if (!l) return;
    overwriteLayout(this.store, l.name);
    this.end(l.name);
  }

  private buttons(): Button[] {
    const { ask, sure } = this;
    const cancel: Button = { id: 'cancel', label: 'Cancel', primary: sure, press: this.cancel, ...(sure ? { letter: 'n' } : {}) };
    if (ask.kind === 'replace') return [cancel];
    const label = { save: 'Save', rename: 'Rename', overwrite: 'Yes, replace', delete: 'Yes, delete' }[ask.kind];
    return [cancel, { id: 'ok', label, primary: !sure, danger: ask.kind === 'delete', press: this.confirm, ...(sure ? { letter: 'y' } : {}) }];
  }

  key(name: string, text: string): void {
    const { ask, typing } = this;
    const list = this.buttons();
    this.ui.changed();
    if (name === 'Escape') return this.cancel();
    if (ask.kind === 'replace') {
      const n = this.store.get().savedLayouts.length;
      if (/^[1-9]$/.test(text)) return this.replace(Number(text) - 1);
      const by = { ArrowDown: 1, ArrowUp: -1 }[name];
      if (by) this.row = (this.row + by + n) % n;
      else if (name.endsWith('Tab')) this.walked = this.walked ? '' : 'cancel';
      else if (name === 'Enter' || name === 'NumpadEnter' || text === ' ') this.walked ? this.cancel() : this.replace(this.row);
      return;
    }
    const at = Math.max(0, list.findIndex((b) => (this.walked ? b.id === this.walked : b.primary)));
    if (name === 'Enter' || name === 'NumpadEnter') return list[at]!.press!();
    if (name === 'Tab' || name === 'Shift+Tab') return void (this.walked = list[1 - at]!.id);
    if (typing) {
      const was = this.field.text;
      this.field.key(name, text);
      if (was !== this.field.text) this.error = '';
      return;
    }
    if (name === 'ArrowLeft' || name === 'ArrowRight') return void (this.walked = list[name === 'ArrowLeft' ? 0 : 1]!.id);
    if (text === ' ') return list[at]!.press!();
    // Only a yes is one.
    return text.toLowerCase() === 'y' ? this.confirm() : this.cancel();
  }
  outside(): void {
    if (this.sure) this.cancel();
  }

  /** The question and what stands under it; gives where it ends. */
  private content(s: Svg, hots: Hot[], at: Rect): number {
    const { ask } = this;
    const mid = at.x + at.w / 2;
    let y = at.y + 2;
    const lines = (text: string, f: Font, line: number, color: string): void => {
      for (const l of wrap(f, text, at.w, true)) {
        s.text(mid, baseline(f, y, line), l, f, { color, anchor: 'middle' });
        y += line;
      }
    };
    const question = {
      save: () => 'Save the present layout as:',
      replace: () => 'Replace which layout with the present one?',
      rename: (n: string) => `Rename ${n} to:`,
      overwrite: (n: string) => `Replace ${n} with the present layout?`,
      delete: (n: string) => `Delete the layout ${n}?`,
    }[ask.kind]('name' in ask ? ask.name : '');
    lines(question, Q, 26, LK.text);
    y += 6;
    if (this.typing) {
      y += 4;
      this.field.draw(s, hots, { x: at.x, y, w: at.w, h: 36 }, true, () => {
        this.walked = '';
        this.ui.changed();
      });
      y += 36 + 5;
      s.text(at.x, baseline(HINT, y, 19), `1 to ${LAYOUT_NAME_MAX} characters`, HINT, { color: LK.faint });
      y += 19 + 2;
      if (this.error) {
        y += 8;
        lines(this.error, NOTE, 22, LK.danger);
      }
      return y;
    }
    const note = { replace: `${SAVED_LAYOUTS_MAX} layouts are saved, and that is the most. The one you choose keeps its name.`, overwrite: 'What it holds now is lost.', delete: 'What is on the screen now stays as it is.' };
    lines(note[ask.kind as keyof typeof note], NOTE, 22, LK.dim);
    y += 4;
    if (ask.kind !== 'replace') return y;
    y += 4;
    this.store.get().savedLayouts.forEach((l, i) => {
      const b = { x: at.x, y, w: at.w, h: 46 };
      const on = i === this.row && !this.walked;
      s.box(b, {
        r: 5, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }],
        shadow: [{ y: 1, color: 'rgba(255,207,143,.12)', inset: true }, { spread: 1, color: 'rgba(255,207,143,.04)', inset: true }, { y: 1, blur: 3, color: 'rgba(0,0,0,.5)' }],
      });
      if (on) s.box({ x: b.x + 4, y: y + 15, w: 2, h: 16 }, { r: 1, fill: [LK.skOn] });
      s.text(b.x + 18, baseline(ROW, y + 14, 18), fit(ROW, l.name, at.w - 70), ROW, { color: on ? LK.on : LK.item, shadow: on ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [] });
      s.text(b.x + b.w - 18 - width(KEY, String(i + 1)), baseline(KEY, y + 13, 20), String(i + 1), KEY, { color: LK.dim });
      hots.push({ id: `layout-${i}`, rect: b, press: () => this.replace(i), over: (o) => o && ((this.row = i), (this.walked = '')) });
      y += 46 + 7;
    });
    return y - 7 + 2;
  }

  draw(v: View, ui: Ui): { sheets: Sheet[]; hots: Hot[] } {
    const w = Math.min(WIDE, v.w - 32);
    const paint = (top: number): { s: Svg; hots: Hot[]; h: number } => {
      const at = { x: Math.round((v.w - w) / 2) + SIDE, y: top + TOP, w: w - 2 * SIDE, h: 0 };
      const s = new Svg({ x: at.x - SIDE, y: top, w, h: v.h });
      const hots: Hot[] = [];
      const y = this.content(s, hots, at) + 18;
      buttonRow(s, hots, v.w / 2, y, this.buttons().map((b) => ({ ...b, selected: b.id === this.walked })), ui.hot);
      return { s, hots, h: y + 34 + FOOT - top };
    };
    const { h } = paint(0);
    const b = { x: Math.round((v.w - w) / 2), y: Math.max(8, Math.round((v.h - h) / 2)), w, h: Math.round(h) };
    const { s, hots } = paint(b.y);
    s.area.h = b.h;
    const veil = new Svg({ x: 0, y: 0, w: v.w, h: v.h });
    veil.box(veil.area, { fill: [{ rx: v.w * 0.7, ry: v.h * 0.7, cx: v.w / 2, cy: v.h * 0.45, stops: [[0, 'rgba(8,6,4,.42)'], [1, 'rgba(4,3,2,.7)']] }] });
    const title = { save: 'Save Layout', replace: 'Save Layout', rename: 'Rename Layout', overwrite: 'Replace Layout', delete: 'Delete Layout' }[this.ask.kind];
    return {
      sheets: [
        ...this.under.draw(v, ui).sheets,
        { id: 'dialog-veil', z: 50, rect: veil.area, svg: veil.toString() },
        ironBox('dialog-box', 51, b, title, v, DARK),
        { id: 'dialog', z: 52, rect: s.area, svg: s.toString() },
      ],
      // (Beside the buttons it is only the box.)
      hots: [{ id: 'dialog', rect: b, cursor: 'default', press: () => {} }, ...hots],
    };
  }
}
