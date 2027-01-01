// The dock look controls (stage 82 part C, ADR 0178, the owner's decisions
// 2, 5, 8 and 10): the Dock popup that a docked pane's Dock button opens
// (`DockPopup`, anchored to the button). The same four settings are the
// Settings popup's Docks tab (src/chrome/popups/settings-popup.tsx, stage
// 83 part K; until then a "Docks" section of the Panes popup), which uses
// `setDockLook`, `dockLookRows`, `tintToken` and the labels from here.
// Four compact rows, each acting at once on every dock
// (`settings.dockLook`):
//
//   Theme       [Iron|Braid|Light]   one segment per built theme; the row is
//                                    hidden while only one is built
//                                    (dock-themes/built.ts `BUILT_DOCK_THEMES`)
//   Colour      ■ ■ ■ ■ ■ ■ ■        the seven pane tints, Plain first, from
//                                    the root's `--pane-bg-<tint>` and
//                                    `--pane-border-<tint>` tokens
//   Border      (switch)             the edge toward the game and the separators
//   Background  [Themed|Glass|Clear]
//
// Plain DOM in the cockpit chunk, like the Panes popup, in the popups'
// ghost look (menubar.css). Keys: ←→ (Home, End) move the choice within a
// row and apply it (a radio group: the focus follows); Tab and Shift+Tab go
// from row to row (one tab stop per row, the chosen segment or swatch);
// Space and Enter press the focused control. ↑↓ are the container's: the
// Dock popup moves between its rows.
// The controls follow the store while shown (another tab, a layout, undo).
//
// The Dock popup is held by the menu bar like its own popups (one popup at
// a time, Esc in the input, the cockpit hidden: menubar.ts `toggleDock`).
// It takes the focus when it opens (ADR 0108); Esc in it or a press
// outside it closes it. The Dock button never takes the focus (ADR 0095),
// so closing gives the keys to the game input, as a gear popup does.

import { BUILT_DOCK_THEMES, DOCK_THEME_LABELS } from '../layout/dock-themes/built';
import { PANE_COLORS, type PaneColor } from '../layout/types';
import type { SettingsStore } from '../settings';
import { DOCK_BACKGROUNDS, type DockBackground, type DockLook, type DockTheme } from '../settings/types';
import { PANE_TINTS } from '../theme/presets';
import { arrowFocus, closeButton, placeNear, plainKey, popupPanel } from './popup';

/** The Background row's names. */
export const DOCK_BG_LABELS: Readonly<Record<DockBackground, string>> = { themed: 'Themed', glass: 'Glass', clear: 'Clear' };

/** A row of the dock look controls. */
export type DockLookRow = 'theme' | 'color' | 'border' | 'background';

/** The rows shown, from the top: Theme only while more than one theme is built. */
export function dockLookRows(built: readonly DockTheme[] = BUILT_DOCK_THEMES): DockLookRow[] {
  return [...(built.length > 1 ? (['theme'] as const) : []), 'color', 'border', 'background'];
}

/** The root token name of tint `c` (theme/apply.ts `rootTokens`: Plain is `none`). */
export const tintToken = (c: PaneColor): string => (c === 'black' ? 'none' : c);

/** Writes `patch` into the dock look (every dock at once). */
export function setDockLook(settings: SettingsStore, patch: Partial<DockLook>): void {
  settings.update((d) => {
    d.dockLook = { ...d.dockLook, ...patch };
  });
}

/** The index after `at` for a step key among `n` (wrapping), or null for another key. */
function stepKey(key: string, at: number, n: number): number | null {
  switch (key) {
    case 'ArrowLeft':
      return (at - 1 + n) % n;
    case 'ArrowRight':
      return (at + 1) % n;
    case 'Home':
      return 0;
    case 'End':
      return n - 1;
    default:
      return null;
  }
}

interface Choices<T extends string> {
  row: DockLookRow;
  group: HTMLSpanElement;
  btns: Map<T, HTMLButtonElement>;
  get: (l: Readonly<DockLook>) => T;
}

export interface DockLookOptions {
  doc: Document;
  settings: SettingsStore;
  /** The built themes (default `BUILT_DOCK_THEMES`; tests). */
  themes?: readonly DockTheme[];
}

/**
 * The four rows (`.wc-dk`), following the store. `rows()` gives each shown
 * row's tab stop, from the top, for the container's ↑↓.
 */
export class DockLookControls {
  readonly el: HTMLDivElement;
  private readonly o: DockLookOptions;
  private readonly choices: Choices<string>[] = [];
  private readonly border: HTMLButtonElement;
  private readonly off: () => void;

  constructor(o: DockLookOptions) {
    this.o = o;
    const doc = o.doc;
    this.el = doc.createElement('div');
    this.el.className = 'wc-dk';
    const themes = o.themes ?? BUILT_DOCK_THEMES;
    const shown = dockLookRows(themes);
    const row = (id: DockLookRow, label: string, ctl: HTMLElement): void => {
      const r = doc.createElement('div');
      r.className = 'wc-dk-row';
      r.dataset.row = id;
      const l = doc.createElement('span');
      l.className = 'wc-dk-l';
      l.id = `wc-dk-l-${id}-${uid()}`;
      l.textContent = label;
      ctl.setAttribute('aria-labelledby', l.id);
      r.append(l, ctl);
      r.hidden = !shown.includes(id);
      this.el.append(r);
    };
    const theme = this.group<DockTheme>('theme', themes, (t, b) => {
      b.className = 'wc-dk-sg';
      b.textContent = DOCK_THEME_LABELS[t];
    }, (l) => l.theme, (t) => ({ theme: t }));
    theme.group.className = 'wc-dk-seg';
    row('theme', 'Theme', theme.group);
    const color = this.group<PaneColor>('color', PANE_COLORS, (c, b) => {
      b.className = 'wc-dk-sw';
      b.dataset.tint = c;
      b.style.setProperty('--sw-bg', `var(--pane-bg-${tintToken(c)})`);
      b.style.setProperty('--sw-ink', `var(--pane-border-${tintToken(c)})`);
      b.title = PANE_TINTS[c].label;
      b.setAttribute('aria-label', PANE_TINTS[c].label);
      b.append(doc.createElement('i'));
    }, (l) => l.color, (c) => ({ color: c }));
    color.group.className = 'wc-dk-sws';
    row('color', 'Colour', color.group);
    this.border = doc.createElement('button');
    this.border.type = 'button';
    this.border.className = 'wc-dk-tg';
    this.border.setAttribute('role', 'switch');
    this.border.dataset.value = 'border';
    this.border.append(doc.createElement('i'));
    this.border.addEventListener('click', (e) => {
      e.stopPropagation();
      setDockLook(o.settings, { border: !o.settings.get().dockLook.border });
    });
    row('border', 'Border', this.border);
    const bg = this.group<DockBackground>('background', DOCK_BACKGROUNDS, (v, b) => {
      b.className = 'wc-dk-sg';
      b.textContent = DOCK_BG_LABELS[v];
    }, (l) => l.background, (v) => ({ background: v }));
    bg.group.className = 'wc-dk-seg';
    row('background', 'Background', bg.group);
    this.off = o.settings.subscribe(() => this.draw());
    this.draw();
  }

  /** A radio group of `values` (one button each, made by `make`) for row `row`. */
  private group<T extends string>(
    row: DockLookRow,
    values: readonly T[],
    make: (v: T, b: HTMLButtonElement) => void,
    get: (l: Readonly<DockLook>) => T,
    patch: (v: T) => Partial<DockLook>,
  ): Choices<T> {
    const doc = this.o.doc;
    const group = doc.createElement('span');
    group.setAttribute('role', 'radiogroup');
    group.dataset.row = row;
    const btns = new Map<T, HTMLButtonElement>();
    for (const v of values) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      make(v, b);
      b.dataset.value = v;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        setDockLook(this.o.settings, patch(v));
      });
      btns.set(v, b);
      group.append(b);
    }
    group.addEventListener('keydown', (e) => {
      if (!plainKey(e)) return;
      const list = [...btns.keys()];
      const cur = list.indexOf(get(this.o.settings.get().dockLook));
      const next = stepKey(e.key, Math.max(0, cur), list.length);
      if (next === null) return;
      e.preventDefault();
      e.stopPropagation();
      const v = list[next]!;
      setDockLook(this.o.settings, patch(v));
      btns.get(v)?.focus({ preventScroll: true });
    });
    const c: Choices<T> = { row, group, btns, get };
    this.choices.push(c as unknown as Choices<string>);
    return c;
  }

  /** Each shown row's tab stop, from the top (the chosen segment or swatch; the switch). */
  rows(): HTMLElement[] {
    return [...this.el.querySelectorAll<HTMLElement>('.wc-dk-row')]
      .filter((r) => !r.hidden)
      .map((r) => r.querySelector<HTMLElement>('button[tabindex="0"], .wc-dk-tg')!)
      .filter(Boolean);
  }

  /** The controls from the store. */
  private draw(): void {
    const l = this.o.settings.get().dockLook;
    for (const c of this.choices) {
      const v = c.get(l);
      // A stored value this build does not offer (a theme not built): the first one takes the tab stop.
      const has = c.btns.has(v);
      let first = true;
      for (const [k, b] of c.btns) {
        const on = k === v;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on || (!has && first) ? 0 : -1;
        first = false;
      }
    }
    this.border.classList.toggle('is-on', l.border);
    this.border.setAttribute('aria-checked', String(l.border));
  }

  dispose(): void {
    this.off();
    this.el.remove();
  }
}

let uidN = 0;
const uid = (): number => ++uidN;

export interface DockPopupOptions {
  doc: Document;
  settings: SettingsStore;
  /** The Dock button it belongs to: placed next to it, and a press on it is its toggle, not a press outside. */
  anchor: HTMLElement;
  /** Close the popup; `refocus` gives the input its focus back. */
  close: (refocus: boolean) => void;
  themes?: readonly DockTheme[];
}

/** The Dock popup (`.wc-pop-dock`): a head with its title and X over the dock look rows. */
export class DockPopup {
  readonly el: HTMLDivElement;
  readonly controls: DockLookControls;
  private readonly o: DockPopupOptions;
  private readonly offPress: () => void;
  /** The button's box against its pane's top right, from the last place it showed. */
  private at: { right: number; top: number; w: number; h: number } | null = null;

  constructor(o: DockPopupOptions) {
    this.o = o;
    const doc = o.doc;
    this.el = popupPanel(doc, 'wc-pop-dock', 'Dock look');
    const head = doc.createElement('div');
    head.className = 'wc-pop-head';
    const title = doc.createElement('span');
    title.className = 'wc-pop-title';
    title.textContent = 'Dock look';
    head.append(title, closeButton(doc, () => o.close(true)));
    this.controls = new DockLookControls({ doc, settings: o.settings, ...(o.themes ? { themes: o.themes } : {}) });
    this.el.append(head, this.controls.el);
    this.el.addEventListener('keydown', this.onKey);
    // A press outside closes it (the button's own press is its toggle).
    const press = (e: Event): void => {
      const t = e.target as Node | null;
      if (t && (this.el.contains(t) || o.anchor.contains(t))) return;
      o.close(false);
    };
    doc.addEventListener('pointerdown', press, true);
    this.offPress = () => doc.removeEventListener('pointerdown', press, true);
    o.anchor.toggleAttribute('data-open', true);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!plainKey(e)) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.o.close(true);
      return;
    }
    if (arrowFocus(e, this.controls.rows())) e.preventDefault();
  };

  /**
   * Next to its button (below it, or above when there is more room there).
   * The button shows only while the pointer is on its pane: when it does
   * not, the box it had, kept where it was against the pane's top right.
   */
  place(): void {
    const pane = this.o.anchor.closest('.wc-pane');
    const p = pane?.getBoundingClientRect();
    const a = this.o.anchor.getBoundingClientRect();
    if (a.width > 0 && p) this.at = { right: p.right - a.right, top: a.top - p.top, w: a.width, h: a.height };
    const box = a.width > 0 || !p || !this.at ? a : { left: p.right - this.at.right - this.at.w, right: p.right - this.at.right, top: p.top + this.at.top, bottom: p.top + this.at.top + this.at.h };
    placeNear(this.el, box);
  }

  /** True while its button's pane is shown and docked (else the popup has nothing to belong to). */
  get anchored(): boolean {
    const pane = this.o.anchor.closest<HTMLElement>('.wc-pane');
    return !!pane && pane.isConnected && !pane.hidden && pane.hasAttribute('data-docked');
  }

  dispose(): void {
    this.offPress();
    this.o.anchor.removeAttribute('data-open');
    this.controls.dispose();
    this.el.remove();
  }
}
