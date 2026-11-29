// The Panes popup (stage 30 S4, mockup 30a-2, ADR 0099): one row per pane
// with a toggle switch, the built-in panes first (PANE_IDS order, without
// MENU_HIDDEN: the UI pane, ADR 0167), then
// the running script panes under a "Script panes" subhead (label and a
// dim script name). Then the "Layouts" section (stage 81, ADR 0175; stage
// 83 part K):
//
//   LAYOUTS
//   ● Default                         the bundled layout; a click goes back to it
//   ○ Fighting            ✎  ⤓  ×     a layout of the player's own (at most three):
//   ○ Exploring           ✎  ⤓  ×     click = apply; rename, save here, delete
//   + Save current as…         2/3
//   ↶ Previous layout                 while the undo slot differs from what is shown
//
// A row whose layout is what is shown now has its dot lit (`aria-current`);
// more than one can be. Applying is at once and undoable with "Previous
// layout". Save, rename, "save here" and delete ask first in a dialog of
// the look kit (`askLayout`, drawn by the chrome chunk over the cockpit:
// src/chrome/layout-dialogs.tsx); the popup stays open under it and takes
// the focus back, on the row the dialog was about, when it closes. Without
// `askLayout` (no chrome to draw the dialogs) the own-layout controls are
// left out and saved layouts can only be applied.
// The dock look's controls (stage 82) moved to the Settings popup's Docks
// tab in part K. Every change goes straight to the settings store, and the
// rows follow the store and the script panes while open. Statistics is the
// last built-in row (ADR 0109); switched on without a place of its own it
// opens as a float centred over the game text.
//
// It takes the focus when it opens, on its first row (ADR 0108): Esc
// closes and gives the game its keys back; ↑↓ move between the rows; in a
// saved layout's row ←→ move between the row and its three buttons; Enter
// or Space press the focused one; Tab and Shift+Tab wrap inside it
// (popup.ts). A click on a row keeps the focus on that row.

import { activeLayouts, applyDefaultLayout, applySavedLayout, canSaveLayout, hasPreviousLayout, restorePreviousLayout } from '../layout/preset-state';
import { DEFAULT_LAYOUT_DESCRIPTION, DEFAULT_LAYOUT_LABEL } from '../layout/presets';
import { MENU_HIDDEN, PANE_IDS, PANE_LABELS, type PaneId } from '../layout/types';
import type { ScriptPaneInfo } from '../layout/cockpit';
import type { SettingsStore } from '../settings';
import { SAVED_LAYOUTS_MAX, paneSettingsOf } from '../settings/types';
import { strokeIcon } from './icons';
import { arrowFocus, closeButton, plainKey, popupPanel } from './popup';

/** The running script panes, following changes (the cockpit's). */
export interface ScriptPaneSource {
  list(): ScriptPaneInfo[];
  subscribe(fn: () => void): () => void;
}

/**
 * A question about the player's own layouts, answered in a dialog:
 * `save` asks for the name of a new one; `replace` (three exist) asks
 * which one the present layout replaces; `rename` asks for the new name;
 * `overwrite` and `delete` ask yes or no. The dialog does the work itself
 * (src/layout/preset-state.ts).
 */
export type LayoutAsk = { kind: 'save' } | { kind: 'replace' } | { kind: 'rename'; name: string } | { kind: 'overwrite'; name: string } | { kind: 'delete'; name: string };

/**
 * Opens the dialog for `ask`; `done` is called once when it closes, with
 * the saved layout it was about (still there or new), or null.
 */
export type LayoutAsker = (ask: LayoutAsk, done: (name: string | null) => void) => void;

export interface PanesPopupOptions {
  doc: Document;
  settings: SettingsStore;
  scriptPanes: ScriptPaneSource;
  /** Draws the own-layout dialogs. Absent: no saving, renaming or deleting. */
  askLayout?: LayoutAsker | undefined;
  /** Close the popup; `refocus` gives the input its focus back. */
  close: (refocus: boolean) => void;
  /** Its height changed while open (rows came or went): the bar places it again above itself. */
  resized?: () => void;
}

export interface PaneRow {
  id: PaneId;
  label: string;
  /** The owning script, for a script pane. */
  script?: string;
}

/** The popup's rows: the built-in panes, then the script panes. */
export function paneRows(scripts: readonly ScriptPaneInfo[]): PaneRow[] {
  return [
    ...PANE_IDS.filter((id) => !MENU_HIDDEN.has(id)).map((id) => ({ id, label: PANE_LABELS[id] })),
    ...scripts.map((p) => ({ id: p.id, label: p.title, script: p.script })),
  ];
}

/** Shows or hides pane `id` (its `on`; colour, border and glass stay). */
export function togglePane(settings: SettingsStore, id: PaneId): void {
  settings.update((d) => {
    const p = paneSettingsOf(d.panes, id);
    d.panes[id] = { ...p, on: !p.on };
  });
}

/**
 * The reset: back to the Default layout (ADR 0175; it replaced the Standard
 * preset, which replaced "Reset layout"), undoable with "Previous layout",
 * temporary script panes at their default place.
 */
export function resetLayout(settings: SettingsStore): void {
  applyDefaultLayout(settings);
}

/** The small buttons of a saved layout's row: stroke paths in a 12-unit box. */
const MINI = {
  rename: { d: 'M2 10l.6-2.4L8.2 2l1.8 1.8l-5.6 5.6z M7 3.2l1.8 1.8', tip: 'Rename' },
  overwrite: { d: 'M6 1.5v6 M3.5 5.2L6 7.7l2.5-2.5 M2 9v1.5h8V9', tip: 'Save the present layout here' },
  delete: { d: 'M2.5 2.5l7 7M9.5 2.5l-7 7', tip: 'Delete' },
} as const;
type MiniAct = keyof typeof MINI;

interface RowEls {
  btn: HTMLButtonElement;
  label: HTMLSpanElement;
  toggle: HTMLSpanElement;
}

export class PanesPopup {
  readonly el: HTMLDivElement;
  private readonly o: PanesPopupOptions;
  private readonly list: HTMLDivElement;
  private readonly layouts: HTMLDivElement;
  /** The rows of the named layouts: Default, then the saved ones. */
  private readonly layoutList: HTMLDivElement;
  private readonly defaultBtn: HTMLButtonElement;
  private readonly saveBtn: HTMLButtonElement;
  private readonly saveCount: HTMLSpanElement;
  private readonly prevBtn: HTMLButtonElement;
  /** The saved rows drawn, by name (`\u0000`-joined), and their apply buttons in that order. */
  private savedKey = '\u0000';
  private savedBtns: HTMLButtonElement[] = [];
  private alive = true;
  private rows = new Map<string, RowEls>();
  private rowKey = '';
  private readonly offs: Array<() => void> = [];

  constructor(o: PanesPopupOptions) {
    this.o = o;
    const doc = o.doc;
    this.el = popupPanel(doc, 'wc-pop-panes', 'Panes');
    const head = doc.createElement('div');
    head.className = 'wc-pop-head';
    const title = doc.createElement('span');
    title.className = 'wc-pop-title';
    title.textContent = 'Panes';
    head.append(title, closeButton(doc, () => o.close(true)));
    this.list = doc.createElement('div');
    this.list.className = 'wc-pop-list';
    this.layouts = doc.createElement('div');
    this.layouts.className = 'wc-pop-layouts';
    const sub = doc.createElement('div');
    sub.className = 'wc-pop-sub';
    sub.id = 'wc-pop-layouts-h';
    sub.textContent = 'Layouts';
    this.layoutList = doc.createElement('div');
    this.layoutList.setAttribute('role', 'group');
    this.layoutList.setAttribute('aria-labelledby', sub.id);
    this.defaultBtn = this.layoutRow(DEFAULT_LAYOUT_LABEL, () => applyDefaultLayout(o.settings));
    this.defaultBtn.dataset.layout = 'default';
    this.defaultBtn.title = DEFAULT_LAYOUT_DESCRIPTION;
    this.defaultBtn.setAttribute('aria-description', DEFAULT_LAYOUT_DESCRIPTION);
    this.saveCount = doc.createElement('span');
    this.saveCount.className = 'wc-pop-n';
    this.saveBtn = this.actionRow('save', '+', 'Save current as…', () => this.ask(canSaveLayout(o.settings.get()) ? { kind: 'save' } : { kind: 'replace' }));
    this.saveBtn.append(this.saveCount);
    this.saveBtn.hidden = !o.askLayout;
    this.prevBtn = this.actionRow('previous', '↶', 'Previous layout', () => restorePreviousLayout(o.settings));
    this.prevBtn.hidden = true;
    this.prevBtn.title = 'Back to the layout before the last one picked here';
    this.layouts.append(sub, this.layoutList, this.saveBtn, this.prevBtn);
    this.el.append(head, this.list, this.layouts);
    this.el.addEventListener('keydown', this.onKey);
    this.offs.push(
      o.settings.subscribe(() => this.draw()),
      o.scriptPanes.subscribe(() => this.draw()),
    );
    this.draw();
  }

  /** A named layout's row: a dot (lit while it is what is shown) and its name; a click applies it. */
  private layoutRow(label: string, fn: () => void): HTMLButtonElement {
    const doc = this.o.doc;
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'wc-pop-row wc-pop-lay';
    const dot = doc.createElement('span');
    dot.className = 'wc-pop-dot';
    dot.setAttribute('aria-hidden', 'true');
    const lb = doc.createElement('span');
    lb.className = 'wc-pop-lb';
    lb.textContent = label;
    btn.append(dot, lb);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    return btn;
  }

  /** A row that does something to the layouts (`data-act`): a sign and its label. */
  private actionRow(act: string, sign: string, label: string, fn: () => void): HTMLButtonElement {
    const doc = this.o.doc;
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'wc-pop-row wc-pop-lay';
    btn.dataset.act = act;
    const sg = doc.createElement('span');
    sg.className = 'wc-pop-back';
    sg.setAttribute('aria-hidden', 'true');
    sg.textContent = sign;
    const lb = doc.createElement('span');
    lb.className = 'wc-pop-lb';
    lb.textContent = label;
    btn.append(sg, lb);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
    return btn;
  }

  /** A saved layout's row: its apply button and, with the dialogs, Rename, Save here and Delete. */
  private savedRow(name: string): { row: HTMLDivElement; btn: HTMLButtonElement } {
    const doc = this.o.doc;
    const row = doc.createElement('div');
    row.className = 'wc-pop-lrow';
    row.dataset.saved = name;
    const btn = this.layoutRow(name, () => void applySavedLayout(this.o.settings, name));
    btn.dataset.layout = 'saved';
    btn.title = name;
    row.append(btn);
    if (this.o.askLayout) {
      for (const act of Object.keys(MINI) as MiniAct[]) {
        const m = doc.createElement('button');
        m.type = 'button';
        m.className = 'wc-pop-mini';
        m.dataset.act = act;
        m.title = MINI[act].tip;
        m.setAttribute('aria-label', `${MINI[act].tip}: ${name}`);
        m.append(strokeIcon(doc, MINI[act].d, 'wc-pop-mini-svg', 12).svg);
        m.addEventListener('click', (e) => {
          e.stopPropagation();
          this.ask({ kind: act, name });
        });
        row.append(m);
      }
    }
    return { row, btn };
  }

  /** Opens the dialog for `ask`; when it closes the focus comes back, to the row it was about. */
  private ask(ask: LayoutAsk): void {
    this.o.askLayout?.(ask, (name) => {
      if (this.alive) this.focusLayout(name);
    });
  }

  /** Puts the focus on the saved layout `name`'s row, or on "Save current as…" (null, or no such row). */
  focusLayout(name: string | null): void {
    const row = name === null ? null : [...this.layoutList.querySelectorAll<HTMLElement>('.wc-pop-lrow')].find((r) => r.dataset.saved?.toLowerCase() === name.toLowerCase());
    const to = row?.querySelector<HTMLElement>('.wc-pop-lay') ?? (this.saveBtn.hidden ? this.defaultBtn : this.saveBtn);
    to.focus({ preventScroll: true });
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!plainKey(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.o.close(true);
      return;
    }
    const doc = this.o.doc;
    const row = (doc.activeElement as HTMLElement | null)?.closest?.<HTMLElement>('.wc-pop-lrow');
    if (row && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      // In a saved layout's row: the row, then its three buttons (no wrap).
      const ctl = [...row.querySelectorAll<HTMLElement>('button')];
      const at = ctl.indexOf(doc.activeElement as HTMLElement);
      ctl[Math.max(0, Math.min(ctl.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1)))]?.focus({ preventScroll: true });
      e.preventDefault();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    // From one of a row's small buttons ↑↓ go on from the row.
    if (row && doc.activeElement !== row.firstElementChild) (row.firstElementChild as HTMLElement).focus({ preventScroll: true });
    const items = [...this.list.querySelectorAll<HTMLElement>('button'), ...this.layouts.querySelectorAll<HTMLElement>('button.wc-pop-row')].filter((b) => !b.hidden);
    if (arrowFocus(e, items)) e.preventDefault();
  };

  /** Rows and switches from the store; rebuilt only when the set of rows changed. */
  private draw(): void {
    const doc = this.o.doc;
    const rows = paneRows(this.o.scriptPanes.list());
    const key = rows.map((r) => `${r.id}\u0000${r.label}`).join('\u0001');
    let grew = false;
    if (key !== this.rowKey) {
      grew = this.rowKey !== '';
      const focused = [...this.rows].find(([, r]) => r.btn === doc.activeElement)?.[0];
      this.rowKey = key;
      this.rows = new Map();
      const nodes: HTMLElement[] = [];
      rows.forEach((r, i) => {
        if (r.script !== undefined && (i === 0 || rows[i - 1]!.script === undefined)) {
          const sub = doc.createElement('div');
          sub.className = 'wc-pop-sub';
          sub.textContent = 'Script panes';
          nodes.push(sub);
        }
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'wc-pop-row';
        btn.dataset.pane = r.id;
        const label = doc.createElement('span');
        label.className = 'wc-pop-lb';
        label.textContent = r.label;
        if (r.script !== undefined) {
          const sc = doc.createElement('span');
          sc.className = 'wc-pop-sc';
          sc.textContent = ` ${r.script}`;
          label.append(sc);
        }
        const toggle = doc.createElement('span');
        toggle.className = 'wc-pop-tg';
        toggle.append(doc.createElement('i'));
        btn.append(label, toggle);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          togglePane(this.o.settings, r.id);
        });
        this.rows.set(r.id, { btn, label, toggle });
        nodes.push(btn);
      });
      this.list.replaceChildren(...nodes);
      if (focused) this.rows.get(focused)?.btn.focus({ preventScroll: true });
    }
    const s = this.o.settings.get();
    for (const [id, r] of this.rows) {
      const on = paneSettingsOf(s.panes, id as PaneId).on;
      r.btn.setAttribute('aria-pressed', String(on));
      r.label.classList.toggle('is-off', !on);
      r.toggle.classList.toggle('is-on', on);
    }
    if (this.drawLayouts()) grew = true;
    if (grew) this.o.resized?.();
  }

  /** The Layouts section from the store; true when a row came or went. */
  private drawLayouts(): boolean {
    const doc = this.o.doc;
    const s = this.o.settings.get();
    let grew = false;
    const names = s.savedLayouts.map((l) => l.name);
    const key = names.join('\u0000');
    if (key !== this.savedKey) {
      grew = this.savedKey !== '\u0000';
      this.savedKey = key;
      // The focus stays in the row it was in (by its place), or goes to the row before a deleted one.
      const rows = [...this.layoutList.querySelectorAll<HTMLElement>('.wc-pop-lrow')];
      const at = rows.findIndex((r) => r.contains(doc.activeElement));
      const act = (doc.activeElement as HTMLElement | null)?.dataset?.act;
      const made = names.map((n) => this.savedRow(n));
      this.savedBtns = made.map((m) => m.btn);
      this.layoutList.replaceChildren(this.defaultBtn, ...made.map((m) => m.row));
      if (at >= 0) {
        const row = made[Math.min(at, made.length - 1)]?.row;
        const to = (act ? row?.querySelector<HTMLElement>(`[data-act="${act}"]`) : null) ?? row?.querySelector<HTMLElement>('.wc-pop-lay') ?? this.defaultBtn;
        to.focus({ preventScroll: true });
      }
    }
    const mark = (btn: HTMLButtonElement | undefined, on: boolean): void => {
      if (!btn) return;
      if (on) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
      btn.querySelector('.wc-pop-dot')?.classList.toggle('is-on', on);
    };
    const active = activeLayouts(s);
    mark(this.defaultBtn, active.default);
    active.saved.forEach((on, i) => mark(this.savedBtns[i], on));
    this.saveCount.textContent = `${names.length}/${SAVED_LAYOUTS_MAX}`;
    this.saveBtn.title = canSaveLayout(s) ? 'Save the present layout under a name of your own' : `${SAVED_LAYOUTS_MAX} layouts are saved: choose one to replace`;
    const prev = hasPreviousLayout(s);
    if (!prev && doc.activeElement === this.prevBtn) this.defaultBtn.focus({ preventScroll: true });
    if (this.prevBtn.hidden === prev) {
      this.prevBtn.hidden = !prev;
      grew = true;
    }
    return grew;
  }

  dispose(): void {
    this.alive = false;
    for (const off of this.offs.splice(0)) off();
    this.el.remove();
  }
}
