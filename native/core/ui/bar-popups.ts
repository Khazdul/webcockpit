// The bar's Panes and Exit popups (src/menubar/panes-popup.ts,
// exit-popup.ts), and two of the app's own in the same look: Profile
// chooses one and opens its editor, Scripts turns them on and off.

import { activeLayouts, applyDefaultLayout, applySavedLayout, canSaveLayout, hasPreviousLayout, restorePreviousLayout } from '../../../src/layout/preset-state';
import { DEFAULT_LAYOUT_LABEL } from '../../../src/layout/presets';
import { MENU_HIDDEN, PANE_IDS, PANE_LABELS } from '../../../src/layout/types';
import type { ScriptInfo } from '../../../src/scripts/library';
import type { LayoutAsk } from '../../../src/menubar/panes-popup';
import type { SettingsStore } from '../../../src/settings/store';
import { SAVED_LAYOUTS_MAX } from '../../../src/settings/types';
import { mix } from '../../../src/theme/color';
import type { Cockpit } from '../cockpit';
import type { Bar } from './bar';
import { LayoutDialog } from './layout-dialog';
import { type Pen, Popup } from './popup';
import { type Rect, width } from './svg';
import type { Ui } from './ui';

/** The dot of a row that is one choice of several, or a sign in its place; gives where the name starts. */
function lead(p: Pen, r: Rect, mark: boolean | string): number {
  const { e, sf } = p;
  const x = r.x + e(0.92);
  const d = e(0.77);
  if (typeof mark === 'string') p.text(x + d / 2, r.y, r.h, mark, p.hot(mark === '+' ? 'save' : 'previous') ? sf.hot : sf.dim, { anchor: 'middle' });
  else p.s.box({ x, y: r.y + (r.h - d) / 2, w: d, h: d }, { r: d / 2, border: mark ? sf.onTrack : sf.border, ...(mark ? { fill: [sf.onTrack] } : {}) });
  return x + d + e(0.62);
}

/** The small buttons of a saved layout's row, in a 12-unit box (panes-popup.ts). */
const MINI: readonly { kind: 'rename' | 'overwrite' | 'delete'; label: string; d: string }[] = [
  { kind: 'rename', label: 'Rename', d: 'M2 10l.6-2.4L8.2 2l1.8 1.8l-5.6 5.6z M7 3.2l1.8 1.8' },
  { kind: 'overwrite', label: 'Replace', d: 'M6 1.5v6 M3.5 5.2L6 7.7l2.5-2.5 M2 9v1.5h8V9' },
  { kind: 'delete', label: 'Delete', d: 'M2.5 2.5l7 7M9.5 2.5l-7 7' },
];

export class PanesPopup extends Popup {
  readonly id = 'panes';
  protected readonly wide = 21.5;
  protected override readonly title = 'Panes';
  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly cockpit: Cockpit) {
    super(ui, bar, store);
  }

  private pane(p: Pen, id: Parameters<Cockpit['setOn']>[0], label: string, script: string, on: boolean, own: boolean): void {
    const { e, sf, s } = p;
    const go = `own-${id}`;
    p.row(`pane-${id}`, () => this.cockpit.setOn(id, !on), (r) => {
      const right = r.x + r.w - e(0.92);
      const color = on ? sf.fg : sf.faint;
      const w = p.text(r.x + e(0.92), r.y, r.h, label, color, { max: r.w - e(6.2) });
      if (script) p.text(r.x + e(0.92) + w, r.y, r.h, ` ${script}`, sf.faint, { max: r.w - e(6.2) - w });
      p.switch(right, r.y + r.h / 2, on);
      // A window of its own, for a pane that is shown.
      if (!on) return;
      const d = e(1.54);
      const b = { x: right - e(2) - e(0.46) - d, y: r.y + (r.h - d) / 2, w: d, h: d };
      const hot = p.hot(go);
      if (hot) s.box(b, { r: 3, fill: [sf.raised] });
      const i = e(0.92);
      s.drawing(b.x + (d - i) / 2, b.y + (d - i) / 2, i, 12, own ? '<path d="M10 2L4.5 7.5M4 3.5V8h4.5M2 10.5h8"/>' : '<path d="M5 2.5H2v7.5h7.5V7M7 1.8h3.2V5M10 2L5.8 6.2"/>', hot || own ? sf.hot : sf.dim, 1.2);
    });
    if (!on) return;
    const row = p.controls.at(-1)!.rect;
    const d = e(1.54);
    const b = { x: row.x + row.w - e(0.92 + 2 + 0.46) - d, y: row.y + (row.h - d) / 2, w: d, h: d };
    p.control({ id: go, rect: b, press: () => (own ? this.cockpit.popIn(id) : this.cockpit.popOut(id)) });
    p.ring(go, b);
  }

  private ask(ask: LayoutAsk): void {
    this.ui.push(new LayoutDialog(this.ui, this.store, this, ask, (name) => {
      const i = this.store.get().savedLayouts.findIndex((l) => l.name === name);
      this.focusOn(i < 0 ? 'save' : `saved-${i}`);
    }));
  }

  protected body(p: Pen): void {
    const { e } = p;
    const list = this.cockpit.list();
    p.y += e(0.3);
    // (Only those the app has.)
    for (const id of PANE_IDS) {
      const it = MENU_HIDDEN.has(id) ? undefined : list.find((q) => q.id === id);
      if (it) this.pane(p, id, PANE_LABELS[id], '', it.on, it.own);
    }
    for (const q of list) if (this.cockpit.ofApp.has(q.id)) this.pane(p, q.id, q.title, '', q.on, q.own);
    const scripts = list.filter((q) => q.id.includes('/') && !this.cockpit.ofApp.has(q.id));
    if (scripts.length) p.sub('Script panes');
    for (const q of scripts) this.pane(p, q.id, q.title, q.id.split('/')[0]!, q.on, q.own);
    p.y += e(0.3);

    p.rule(p.y++);
    p.sub('Layouts', 0.46);
    const s = this.store.get();
    const active = activeLayouts(s);
    const layout = (id: string, label: string, mark: boolean | string, press: () => void): void =>
      p.row(id, press, (r) => {
        const x = lead(p, r, mark);
        p.text(x, r.y, r.h, label, p.sf.fg, { max: r.x + r.w - e(0.92) - x });
      });
    /** One of the player's own: its name, and what can be done to it. */
    const own = (i: number, name: string): void => {
      const id = `saved-${i}`;
      const ids = [id, ...MINI.map((m) => `${m.kind}-${i}`)];
      // ←→ go between the row and its buttons.
      const key = (n: number) => (k: string): boolean => {
        const to = ids[n + ({ ArrowLeft: -1, ArrowRight: 1 }[k] ?? 0)];
        if (k !== 'ArrowLeft' && k !== 'ArrowRight') return false;
        if (to) this.focusOn(to);
        return true;
      };
      const hot = ids.find((q) => p.hot(q) || this.ringed(q));
      const r = { x: p.at.x, y: p.y, w: p.at.w, h: e(2) };
      if (hot) p.s.box(r, { fill: [p.sf.hover] });
      p.control({ id, rect: r, press: () => void applySavedLayout(this.store, name), key: key(0), plain: true });
      const x = lead(p, r, !!active.saved[i]);
      const d = e(1.54);
      const from = r.x + r.w - e(0.62) - 3 * d;
      const said = MINI.find((m) => hot === `${m.kind}-${i}`)?.label ?? '';
      const w = said ? width(p.font(0.846), said) + e(0.4) : 0;
      if (said) p.text(from - e(0.3), r.y, r.h, said, p.sf.faint, { k: 0.846, anchor: 'end' });
      p.text(x, r.y, r.h, name, p.sf.fg, { max: from - w - e(0.31) - x });
      MINI.forEach((m, n) => {
        const b = { x: from + n * d, y: r.y + (r.h - d) / 2, w: d, h: d };
        const over = p.hot(ids[n + 1]!);
        if (over) p.s.box(b, { r: 3, fill: [p.sf.raised] });
        const c = e(0.92);
        p.s.drawing(b.x + (d - c) / 2, b.y + (d - c) / 2, c, 12, `<path d="${m.d}"/>`, over || this.ringed(ids[n + 1]!) ? p.sf.hot : p.sf.dim, 1.2);
        p.control({ id: ids[n + 1]!, rect: b, press: () => this.ask({ kind: m.kind, name }), key: key(n + 1) });
        p.ring(ids[n + 1]!, b);
      });
      p.y += r.h;
    };
    layout('default', DEFAULT_LAYOUT_LABEL, active.default, () => applyDefaultLayout(this.store));
    s.savedLayouts.forEach((l, i) => own(i, l.name));
    p.row('save', () => this.ask({ kind: canSaveLayout(this.store.get()) ? 'save' : 'replace' }), (r) => {
      p.text(lead(p, r, '+'), r.y, r.h, 'Save current as…', p.sf.fg);
      p.text(r.x + r.w - e(0.92), r.y, r.h, `${s.savedLayouts.length}/${SAVED_LAYOUTS_MAX}`, p.sf.faint, { k: 0.92, anchor: 'end' });
    });
    if (hasPreviousLayout(s)) layout('previous', 'Previous layout', '↶', () => restorePreviousLayout(this.store));
    p.y += e(0.3);
  }
}

export class ProfilePopup extends Popup {
  readonly id = 'profile';
  protected readonly wide = 21.5;
  protected override readonly title = 'Profile';
  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly names: readonly string[], private readonly chosen: () => string, private readonly choose: (name: string) => Promise<void>, private readonly edit: (name: string) => void) {
    super(ui, bar, store);
    this.focusOn(`profile-${chosen()}`);
  }
  protected override other(_name: string, text: string): boolean {
    if (text !== 'e' && text !== 'E') return false;
    return this.edit(this.chosen()), true;
  }
  protected body(p: Pen): void {
    p.y += p.e(0.3);
    for (const n of this.names) {
      p.row(`profile-${n}`, () => void this.choose(n).finally(() => this.ui.changed()), (r) => {
        const x = lead(p, r, n === this.chosen());
        p.text(x, r.y, r.h, n, p.sf.fg, { max: r.x + r.w - p.e(0.92) - x });
      });
    }
    p.y += p.e(0.3);
    p.rule(p.y++);
    p.y += p.e(0.62);
    p.button('edit', p.at.x + p.at.w - p.e(0.92), p.y, `Edit ${this.chosen()}`, () => this.edit(this.chosen()), { h: 1.85, pad: 0.77, keyName: 'E' });
    p.y += p.e(1.85 + 0.62);
  }
}

export class ScriptsPopup extends Popup {
  readonly id = 'scripts';
  protected readonly wide = 31;
  protected override readonly title = 'Scripts';
  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly scripts: () => ScriptInfo[], private readonly set: (name: string, on: boolean) => Promise<void>, private readonly open: () => void) {
    super(ui, bar, store);
  }
  protected override other(_name: string, text: string): boolean {
    if (text !== 'e' && text !== 'E') return false;
    return this.open(), true;
  }
  protected body(p: Pen): void {
    const { e, sf } = p;
    p.y += e(0.3);
    for (const q of this.scripts()) {
      const bad = q.loadProblem ?? q.lastError;
      p.row(`script-${q.name}`, () => void this.set(q.name, !q.enabled).finally(() => this.ui.changed()), (r) => {
        const x = r.x + e(0.92);
        const max = r.w - e(4.4);
        const about = bad ?? q.header.summary ?? '';
        p.text(x, r.y + (about ? e(0.36) : 0), about ? e(1.23) : r.h, q.name, q.enabled ? sf.fg : sf.faint, { max });
        if (about) p.text(x, r.y + e(0.36 + 1.23) + 2, e(1.27 * 0.846), about, bad ? sf.danger : sf.faint, { k: 0.846, max });
        p.switch(r.x + r.w - e(0.92), r.y + r.h / 2, q.enabled);
      }, 3.15);
    }
    p.y += e(0.3);
    p.rule(p.y++);
    p.y += e(0.62);
    p.button('open', p.at.x + p.at.w - e(0.92), p.y, 'Edit and settings', () => this.open(), { h: 1.85, pad: 0.77, keyName: 'E' });
    p.y += e(1.85 + 0.62);
  }
}

export interface ExitHost {
  /** A run of this program's can be rated. */
  rateable(): boolean;
  /** The stars it has, if it is saved. */
  rating(): Promise<number>;
  /** Saves it with `stars`; 0 leaves it as it is. */
  rate(stars: number): Promise<void>;
  exit(): void;
  /** The window was asked to close: the popup asks about that, and says whether it stands. */
  closing?(on: boolean): void;
}

export class ExitPopup extends Popup {
  readonly id = 'exit';
  protected readonly wide = 21.5;
  private readonly rateable: boolean;
  private stars = 0;
  private touched = false;
  private busy = false;
  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly h: ExitHost) {
    super(ui, bar, store);
    this.rateable = h.rateable();
    if (this.rateable) {
      void h.rating().then((n) => {
        if (!this.touched) this.stars = n;
        ui.changed();
      }, () => {});
    }
  }
  shown(): void {
    this.h.closing?.(true);
  }
  override hidden(): void {
    super.hidden();
    this.h.closing?.(false);
  }
  private rate(n: number): void {
    this.touched = true;
    this.stars = Math.max(0, Math.min(5, n));
    this.ui.changed();
  }
  private async leave(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    // Leaving matters more than the save.
    if (this.rateable) await this.h.rate(this.stars).catch(() => {});
    this.h.exit();
    this.busy = false;
  }
  protected override other(name: string, text: string): boolean {
    if (text === 'y' || text === 'Y' || (this.h.closing && !this.at && /Enter$/.test(name))) return void this.leave(), true;
    if (!this.rateable) return false;
    if (/^[0-5]$/.test(text)) return this.rate(Number(text)), true;
    if (name === 'ArrowLeft' || name === 'ArrowRight') return this.rate(this.stars + (name === 'ArrowLeft' ? -1 : 1)), true;
    return false;
  }

  protected body(p: Pen): void {
    const { e, sf, at } = p;
    const [x, right] = [at.x + e(1.08), at.x + at.w - e(1.08)];
    p.y += e(1.08);
    p.text(x, p.y, e(1.077 * 1.23), this.h.closing ? 'Close the app?' : 'Exit to main menu?', sf.hot, { k: 1.077 });
    p.y += e(1.077 * 1.23);
    if (this.h.closing) {
      p.y += e(0.3);
      p.text(x, p.y, e(1.23), 'Your character is still in the game.', sf.dim, { k: 0.846 });
      p.y += e(1.23);
    }
    if (this.rateable) {
      const k = 0.846;
      p.y += e(1.1 * k);
      p.text(x, p.y, e(1.23 * k), 'Rate & save this run (optional)', sf.faint, { k });
      p.y += e(1.23 * k) + e(0.3);
      const [w, h] = [e(1.1 * 1.54), e(1.2 * 1.54)];
      const over = [1, 2, 3, 4, 5].find((n) => p.hot(`star-${n}`));
      for (let n = 1; n <= 5; n++) {
        const r = { x: x + (n - 1) * (w + 2), y: p.y, w, h };
        star(p, r.x + w / 2, r.y + h / 2 + e(0.17), e(0.43), over === n ? mixHot(p) : n <= this.stars ? sf.gold : sf.off);
        p.control({ id: `star-${n}`, rect: r, press: () => this.rate(n) });
        p.ring(`star-${n}`, r);
      }
      if (this.stars > 0) {
        const cx = x + 5 * w + 10 + e(0.62 * k);
        const cw = width(p.font(k), 'clear');
        p.text(cx, p.y, h, 'clear', p.hot('clear') ? sf.fg : sf.faint, { k });
        p.control({ id: 'clear', rect: { x: cx, y: p.y + h / 2 - e(0.6), w: cw, h: e(1.2) }, press: () => this.rate(0) });
      }
      p.y += h;
    }
    p.y += e(1.23);
    const o = { h: 1.85, pad: 0.77 };
    // (Cancel is the first of the two for Tab, as it stands first.)
    const word = this.h.closing ? 'Close' : 'Exit';
    const exit = width(p.font(), `${word}Y`) + e(0.46 + 2 * 0.77) + 2;
    p.button('cancel', right - exit - e(0.62), p.y, 'Cancel', () => this.close(), { ...o, keyName: 'Esc' });
    p.button('exit', right, p.y, word, () => void this.leave(), { ...o, keyName: 'Y', danger: true });
    p.y += e(1.85) + e(0.92);
  }
}
/** (The code font has no star; this is the size of the one a browser finds for it.) */
function star(p: Pen, x: number, y: number, r: number, color: string): void {
  const at = Array.from({ length: 10 }, (_, i) => {
    const [a, q] = [(i * Math.PI) / 5, i % 2 ? r * 0.382 : r];
    return `${(x + q * Math.sin(a)).toFixed(2)} ${(y - q * Math.cos(a)).toFixed(2)}`;
  });
  p.s.raw(`<path d="M${at.join('L')}Z" fill="${color}"/>`);
}
const mixHot = (p: Pen): string => mix(p.sf.gold, p.sf.hot, 0.3);
