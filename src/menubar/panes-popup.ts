// The Panes popup (stage 30 S4, mockup 30a-2, ADR 0099): one row per pane
// with a toggle switch, the built-in panes first (PANE_IDS order, without
// MENU_HIDDEN: the UI pane, ADR 0167), then
// the running script panes under a "Script panes" subhead (label and a
// dim script name). Under them the "Docks" section (stage 82, ADR 0178):
// the dock look's rows, the same component as the Dock popup
// (dock-look.ts). Then the "Layouts" section (stage 81, ADR 0175):
// one row per preset (src/layout/presets.ts), applied at once with a
// click, the one the current layout matches marked with a dot; and
// "Previous layout" while the last preset's undo slot differs from what
// is shown. Standard replaced the old "Reset layout" and its confirm.
// Every change goes straight to the settings store, and the rows
// follow the store and the script panes while open. Statistics is the last
// built-in row (ADR 0109); switched on without a place of its own it opens
// as a float centred over the game text.
//
// It takes the focus when it opens, on its first row (ADR 0108): Esc
// closes and gives the game its keys back; ↑↓ move between the rows and
// buttons (a Docks row counts as one; ←→ change it); Enter or Space press the focused one; Tab and Shift+Tab wrap
// inside it (popup.ts). A click on a row keeps the focus on that row.

import { activePreset, applyPreset, hasPreviousLayout, restorePreviousLayout } from '../layout/preset-state';
import { LAYOUT_PRESETS, STANDARD_PRESET } from '../layout/presets';
import { MENU_HIDDEN, PANE_IDS, PANE_LABELS, type PaneId } from '../layout/types';
import type { ScriptPaneInfo } from '../layout/cockpit';
import type { SettingsStore } from '../settings';
import { paneSettingsOf } from '../settings/types';
import { DockLookControls } from './dock-look';
import { arrowFocus, closeButton, plainKey, popupPanel } from './popup';

/** The running script panes, following changes (the cockpit's). */
export interface ScriptPaneSource {
  list(): ScriptPaneInfo[];
  subscribe(fn: () => void): () => void;
}

export interface PanesPopupOptions {
  doc: Document;
  settings: SettingsStore;
  scriptPanes: ScriptPaneSource;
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
 * The reset: the Standard preset (ADR 0175; it replaced "Reset layout"),
 * undoable with "Previous layout", temporary script panes at their default place.
 */
export function resetLayout(settings: SettingsStore): void {
  applyPreset(settings, STANDARD_PRESET);
}

interface RowEls {
  btn: HTMLButtonElement;
  label: HTMLSpanElement;
  toggle: HTMLSpanElement;
}

export class PanesPopup {
  readonly el: HTMLDivElement;
  private readonly o: PanesPopupOptions;
  private readonly list: HTMLDivElement;
  private readonly docks: DockLookControls;
  private readonly layouts: HTMLDivElement;
  private readonly presetBtns = new Map<string, HTMLButtonElement>();
  private readonly prevBtn: HTMLButtonElement;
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
    const docks = doc.createElement('div');
    docks.className = 'wc-pop-docks';
    const dockSub = doc.createElement('div');
    dockSub.className = 'wc-pop-sub';
    dockSub.textContent = 'Docks';
    this.docks = new DockLookControls({ doc, settings: o.settings });
    docks.append(dockSub, this.docks.el);
    this.layouts = doc.createElement('div');
    this.layouts.className = 'wc-pop-layouts';
    this.prevBtn = this.buildLayouts();
    this.el.append(head, this.list, docks, this.layouts);
    this.el.addEventListener('keydown', this.onKey);
    this.offs.push(
      o.settings.subscribe(() => this.draw()),
      o.scriptPanes.subscribe(() => this.draw()),
    );
    this.draw();
  }

  /** The "Layouts" section: a row per preset, then "Previous layout"; returns that row. */
  private buildLayouts(): HTMLButtonElement {
    const doc = this.o.doc;
    const sub = doc.createElement('div');
    sub.className = 'wc-pop-sub';
    sub.id = 'wc-pop-layouts-h';
    sub.textContent = 'Layouts';
    const group = doc.createElement('div');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-labelledby', sub.id);
    const row = (label: string, mark: HTMLElement, fn: () => void): HTMLButtonElement => {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'wc-pop-row';
      const lb = doc.createElement('span');
      lb.className = 'wc-pop-lb';
      lb.textContent = label;
      btn.append(lb, mark);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
      return btn;
    };
    for (const p of LAYOUT_PRESETS) {
      const dot = doc.createElement('span');
      dot.className = 'wc-pop-dot';
      dot.setAttribute('aria-hidden', 'true');
      const btn = row(p.label, dot, () => applyPreset(this.o.settings, p));
      btn.dataset.preset = p.id;
      btn.setAttribute('role', 'radio');
      btn.title = p.description;
      btn.setAttribute('aria-description', p.description);
      this.presetBtns.set(p.id, btn);
      group.append(btn);
    }
    const back = doc.createElement('span');
    back.className = 'wc-pop-back';
    back.setAttribute('aria-hidden', 'true');
    back.textContent = '↶';
    const prev = row('Previous layout', back, () => restorePreviousLayout(this.o.settings));
    prev.dataset.act = 'previous';
    prev.hidden = true;
    prev.title = 'Back to the layout before the last one picked here';
    this.layouts.append(sub, group, prev);
    return prev;
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && plainKey(e)) {
      e.preventDefault();
      e.stopPropagation();
      this.o.close(true);
      return;
    }
    const items = [
      ...this.list.querySelectorAll<HTMLElement>('button'),
      ...this.docks.rows(),
      ...this.layouts.querySelectorAll<HTMLElement>('button'),
    ].filter((b) => !b.hidden);
    if (plainKey(e) && arrowFocus(e, items)) e.preventDefault();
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
    const active = activePreset(s);
    for (const [id, btn] of this.presetBtns) {
      btn.setAttribute('aria-checked', String(id === active));
      btn.querySelector('.wc-pop-dot')?.classList.toggle('is-on', id === active);
    }
    const prev = hasPreviousLayout(s);
    if (!prev && doc.activeElement === this.prevBtn) this.presetBtns.values().next().value?.focus({ preventScroll: true });
    if (this.prevBtn.hidden === prev) {
      this.prevBtn.hidden = !prev;
      grew = true;
    }
    if (grew) this.o.resized?.();
  }

  dispose(): void {
    for (const off of this.offs.splice(0)) off();
    this.docks.dispose();
    this.el.remove();
  }
}
