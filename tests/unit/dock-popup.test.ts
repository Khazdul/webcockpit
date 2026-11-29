// @vitest-environment happy-dom
// Stage 82 part C (ADR 0178): the dock look controls, the Dock popup and the
// Panes popup's Docks section.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppStatusView } from '../../src/app/status';
import { GameState } from '../../src/gmcp/state';
import { BUILT_DOCK_THEMES, DOCK_THEME_LABELS } from '../../src/layout/dock-themes/built';
import { PANE_COLORS } from '../../src/layout/types';
import { DockLookControls, DockPopup, dockLookRows, tintToken } from '../../src/menubar/dock-look';
import { MenuBar, type MenuBarActions } from '../../src/menubar/menubar';
import { SettingsStore } from '../../src/settings';
import { DEFAULT_DOCK_LOOK } from '../../src/settings/types';

const store = () => new SettingsStore({ factory: null, storage: null, win: null });

const key = (target: Element, k: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(e);
  return e;
};

const shownRows = (el: HTMLElement): string[] =>
  [...el.querySelectorAll<HTMLElement>('.wc-dk-row')].filter((r) => !r.hidden).map((r) => r.dataset.row!);

const checked = (el: HTMLElement, row: string): string[] =>
  [...el.querySelectorAll<HTMLElement>(`[role=radiogroup][data-row="${row}"] [aria-checked="true"]`)].map((b) => b.dataset.value!);

afterEach(() => document.body.replaceChildren());

describe('the built dock themes', () => {
  it('start with Iron and hold Braid (E2) and Light (E1), so the Theme row shows; with one theme it is hidden', () => {
    expect(BUILT_DOCK_THEMES[0]).toBe('iron');
    expect(BUILT_DOCK_THEMES).toContain('braid');
    expect(BUILT_DOCK_THEMES).toContain('light');
    expect(dockLookRows()).toEqual(['theme', 'color', 'border', 'background']);
    expect(dockLookRows(['iron'])).toEqual(['color', 'border', 'background']);
    expect(dockLookRows(['iron', 'light'])).toEqual(['theme', 'color', 'border', 'background']);
    expect(DOCK_THEME_LABELS).toEqual({ iron: 'Iron', braid: 'Braid', light: 'Light' });
  });
});

describe('dock look controls', () => {
  it('show Colour, Border and Background with one built theme; Theme too with more, one segment per built theme', () => {
    const s = store();
    const one = new DockLookControls({ doc: document, settings: s, themes: ['iron'] });
    expect(shownRows(one.el)).toEqual(['color', 'border', 'background']);
    const three = new DockLookControls({ doc: document, settings: s, themes: ['iron', 'braid', 'light'] });
    expect(shownRows(three.el)).toEqual(['theme', 'color', 'border', 'background']);
    expect([...three.el.querySelectorAll('[data-row="theme"] .wc-dk-sg')].map((b) => b.textContent)).toEqual(['Iron', 'Braid', 'Light']);
    const two = new DockLookControls({ doc: document, settings: s, themes: ['iron', 'light'] });
    expect([...two.el.querySelectorAll('[data-row="theme"] .wc-dk-sg')].map((b) => b.textContent)).toEqual(['Iron', 'Light']);
    expect([...one.el.querySelectorAll('.wc-dk-l')].map((l) => l.textContent)).toEqual(['Theme', 'Colour', 'Border', 'Background']);
  });

  it('show the stored look: seven swatches Plain first from the root tint tokens, the switch, the background', () => {
    const s = store();
    const c = new DockLookControls({ doc: document, settings: s });
    document.body.append(c.el);
    expect(s.get().dockLook).toEqual(DEFAULT_DOCK_LOOK);
    const sw = [...c.el.querySelectorAll<HTMLElement>('.wc-dk-sw')];
    expect(sw.map((b) => b.dataset.value)).toEqual([...PANE_COLORS]);
    expect(sw.map((b) => b.title)).toEqual(['Plain', 'Red', 'Green', 'Blue', 'Grey', 'Orange', 'Purple']);
    expect(sw[0]!.style.getPropertyValue('--sw-bg')).toBe('var(--pane-bg-none)');
    expect(sw[3]!.style.getPropertyValue('--sw-ink')).toBe('var(--pane-border-blue)');
    expect(tintToken('black')).toBe('none');
    expect(checked(c.el, 'color')).toEqual(['black']);
    expect(checked(c.el, 'background')).toEqual(['glass']);
    expect([...c.el.querySelectorAll('[data-row="background"] .wc-dk-sg')].map((b) => b.textContent)).toEqual(['Themed', 'Glass', 'Clear']);
    const tg = c.el.querySelector<HTMLElement>('.wc-dk-tg')!;
    expect(tg.getAttribute('role')).toBe('switch');
    expect(tg.getAttribute('aria-checked')).toBe('true');
    // Every control is named by its row's label.
    for (const g of c.el.querySelectorAll('.wc-dk-row > :last-child')) {
      expect(document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent).toBeTruthy();
    }
  });

  it('write dockLook at once on a click, and follow the store', () => {
    const s = store();
    const c = new DockLookControls({ doc: document, settings: s, themes: ['iron', 'light'] });
    document.body.append(c.el);
    c.el.querySelector<HTMLElement>('[data-value="orange"]')!.click();
    expect(s.get().dockLook.color).toBe('orange');
    c.el.querySelector<HTMLElement>('.wc-dk-tg')!.click();
    expect(s.get().dockLook.border).toBe(false);
    c.el.querySelector<HTMLElement>('[data-value="clear"]')!.click();
    expect(s.get().dockLook.background).toBe('clear');
    c.el.querySelector<HTMLElement>('[data-row="theme"] [data-value="light"]')!.click();
    expect(s.get().dockLook).toEqual({ theme: 'light', color: 'orange', border: false, background: 'clear' });
    expect(checked(c.el, 'color')).toEqual(['orange']);
    expect(c.el.querySelector('.wc-dk-tg')!.classList.contains('is-on')).toBe(false);
    // Another writer (a preset, undo, another tab).
    s.update((d) => {
      d.dockLook = { ...DEFAULT_DOCK_LOOK };
    });
    expect(checked(c.el, 'color')).toEqual(['black']);
    expect(checked(c.el, 'background')).toEqual(['glass']);
    expect(checked(c.el, 'theme')).toEqual(['iron']);
    expect(c.el.querySelector('.wc-dk-tg')!.getAttribute('aria-checked')).toBe('true');
    // Floating panes' own looks are not touched.
    expect(s.get().panes.comm).toEqual(store().get().panes.comm);
  });

  it('←→ move the choice within a row and apply it; one tab stop per row', () => {
    const s = store();
    const c = new DockLookControls({ doc: document, settings: s });
    document.body.append(c.el);
    const stops = () => c.rows().map((b) => b.dataset.value);
    expect(stops()).toEqual(['iron', 'black', 'border', 'glass']);
    // Only the chosen segment or swatch of each row is tabbable.
    expect([...c.el.querySelectorAll<HTMLElement>('.wc-dk-row:not([hidden]) button')].filter((b) => b.tabIndex >= 0).map((b) => b.dataset.value)).toEqual(['iron', 'black', 'border', 'glass']);
    const plain = c.el.querySelector<HTMLElement>('[data-value="black"]')!;
    plain.focus();
    key(plain, 'ArrowLeft');
    expect(s.get().dockLook.color).toBe('purple');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('purple');
    key(document.activeElement!, 'ArrowRight');
    key(document.activeElement!, 'ArrowRight');
    expect(s.get().dockLook.color).toBe('red');
    key(document.activeElement!, 'End');
    expect(s.get().dockLook.color).toBe('purple');
    key(document.activeElement!, 'Home');
    expect(s.get().dockLook.color).toBe('black');
    const glass = c.el.querySelector<HTMLElement>('[data-value="glass"]')!;
    glass.focus();
    const e = key(glass, 'ArrowRight');
    expect(e.defaultPrevented).toBe(true);
    expect(s.get().dockLook.background).toBe('clear');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('clear');
    expect(stops()).toEqual(['iron', 'black', 'border', 'clear']);
    // ↑↓ and modified keys are the container's.
    expect(key(document.activeElement!, 'ArrowDown').defaultPrevented).toBe(false);
    expect(key(document.activeElement!, 'ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(s.get().dockLook.background).toBe('clear');
  });

  it('give a stored theme that is not built a tab stop on the first one', () => {
    const s = store();
    s.update((d) => {
      d.dockLook = { ...d.dockLook, theme: 'braid' };
    });
    const c = new DockLookControls({ doc: document, settings: s, themes: ['iron', 'light'] });
    expect(checked(c.el, 'theme')).toEqual([]);
    expect(c.rows()[0]!.dataset.value).toBe('iron');
  });
});

describe('Dock popup', () => {
  function popup() {
    const s = store();
    const pane = document.createElement('div');
    pane.className = 'wc-pane';
    pane.toggleAttribute('data-docked', true);
    const anchor = document.createElement('div');
    pane.append(anchor);
    const outside = document.createElement('div');
    document.body.append(pane, outside);
    const close = vi.fn();
    const p = new DockPopup({ doc: document, settings: s, anchor, close });
    document.body.append(p.el);
    return { s, p, anchor, pane, outside, close };
  }

  it('is a dialog titled Dock look over the rows; it marks its button open while it shows', () => {
    const t = popup();
    expect(t.p.el.getAttribute('role')).toBe('dialog');
    expect(t.p.el.getAttribute('aria-label')).toBe('Dock look');
    expect(t.p.el.querySelector('.wc-pop-title')!.textContent).toBe('Dock look');
    expect(t.p.el.classList.contains('wc-pop-dock')).toBe(true);
    expect(t.anchor.hasAttribute('data-open')).toBe(true);
    t.p.dispose();
    expect(t.anchor.hasAttribute('data-open')).toBe(false);
    expect(t.p.el.isConnected).toBe(false);
  });

  it('Esc closes it and gives the input its keys; ↑↓ move between the rows', () => {
    const t = popup();
    const rows = t.p.controls.rows();
    rows[0]!.focus();
    key(rows[0]!, 'ArrowDown');
    expect(document.activeElement).toBe(rows[1]);
    for (let i = 1; i < rows.length; i++) key(rows[i]!, 'ArrowDown');
    expect(document.activeElement).toBe(rows[0]);
    key(rows[0]!, 'Escape');
    expect(t.close).toHaveBeenCalledWith(true);
  });

  it('a press outside closes it; a press in it or on its button does not', () => {
    const t = popup();
    t.p.el.querySelector('.wc-dk-sw')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    t.anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(t.close).not.toHaveBeenCalled();
    t.outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(t.close).toHaveBeenCalledWith(false);
    // Gone with the popup.
    t.p.dispose();
    t.close.mockClear();
    t.outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(t.close).not.toHaveBeenCalled();
  });

  it('belongs to its button only while the pane is docked and shown', () => {
    const t = popup();
    expect(t.p.anchored).toBe(true);
    t.pane.hidden = true;
    expect(t.p.anchored).toBe(false);
    t.pane.hidden = false;
    t.pane.removeAttribute('data-docked');
    expect(t.p.anchored).toBe(false);
  });
});

describe('the menu bar holds the Dock popup', () => {
  function bar() {
    const row = document.createElement('div');
    const input = document.createElement('input');
    const clockEl = document.createElement('span');
    row.append(input, clockEl);
    const layer = document.createElement('div');
    layer.append(row);
    const pane = document.createElement('div');
    pane.className = 'wc-pane';
    pane.toggleAttribute('data-docked', true);
    const a = document.createElement('div');
    const b = document.createElement('div');
    pane.append(a, b);
    layer.append(pane);
    document.body.append(layer);
    const settings = store();
    const status: AppStatusView = {
      get: () => ({ conn: 'idle', replay: false, character: '', linkMs: null, linkSuspect: false, capture: '', xml: false }),
      subscribe: () => () => {},
    };
    const focusInput = vi.fn(() => input.focus());
    const m = new MenuBar({
      clockEl,
      layer,
      game: new GameState({ now: () => 0 }),
      settings,
      status,
      scriptPanes: { list: () => [], subscribe: () => () => {} },
      focusInput,
      actions: { profile: vi.fn(), scripts: vi.fn(), settings: vi.fn(), exit: vi.fn(), reconnect: vi.fn() } as unknown as MenuBarActions,
      now: () => 0,
    });
    return { m, a, b, pane, layer, focusInput, settings };
  }

  it('toggles on its button, moves to another button, one popup at a time', () => {
    const t = bar();
    t.m.toggleDock(t.a);
    expect(t.m.openPopup).toBe('dock');
    expect(t.layer.querySelectorAll('.wc-pop-dock')).toHaveLength(1);
    expect(t.a.hasAttribute('data-open')).toBe(true);
    // It takes the focus (ADR 0108), on its first row.
    expect(t.m.popupEl!.contains(document.activeElement)).toBe(true);
    t.m.toggleDock(t.b);
    expect(t.layer.querySelectorAll('.wc-pop-dock')).toHaveLength(1);
    expect(t.a.hasAttribute('data-open')).toBe(false);
    expect(t.b.hasAttribute('data-open')).toBe(true);
    t.m.toggleDock(t.b);
    expect(t.m.openPopup).toBeNull();
    expect(t.layer.querySelector('.wc-pop')).toBeNull();
    t.m.toggleDock(t.a);
    t.m.open('panes');
    expect(t.m.openPopup).toBe('panes');
    expect(t.layer.querySelector('.wc-pop-dock')).toBeNull();
    expect(t.a.hasAttribute('data-open')).toBe(false);
  });

  it('closes with Esc in it, giving the input the keys, and when its pane stops being docked', () => {
    const t = bar();
    t.m.toggleDock(t.a);
    key(t.m.popupEl!, 'Escape');
    expect(t.m.openPopup).toBeNull();
    expect(t.focusInput).toHaveBeenCalled();
    t.m.toggleDock(t.a);
    t.m.followDock();
    expect(t.m.openPopup).toBe('dock');
    t.pane.removeAttribute('data-docked');
    t.m.followDock();
    expect(t.m.openPopup).toBeNull();
  });
});

describe('Panes popup: the Docks section', () => {
  function panes() {
    const settings = store();
    const row = document.createElement('div');
    const clockEl = document.createElement('span');
    row.append(document.createElement('input'), clockEl);
    const layer = document.createElement('div');
    layer.append(row);
    document.body.append(layer);
    const m = new MenuBar({
      clockEl,
      layer,
      game: new GameState({ now: () => 0 }),
      settings,
      status: {
        get: () => ({ conn: 'idle', replay: false, character: '', linkMs: null, linkSuspect: false, capture: '', xml: false }),
        subscribe: () => () => {},
      },
      scriptPanes: { list: () => [], subscribe: () => () => {} },
      focusInput: vi.fn(),
      actions: { profile: vi.fn(), scripts: vi.fn(), settings: vi.fn(), exit: vi.fn(), reconnect: vi.fn() } as unknown as MenuBarActions,
      now: () => 0,
    });
    m.open('panes');
    return { m, el: m.popupEl!, settings };
  }

  it('sits between the panes and Layouts, with the same rows as the Dock popup', () => {
    const t = panes();
    expect([...t.el.children].map((c) => c.className)).toEqual(['wc-pop-head', 'wc-pop-list', 'wc-pop-docks', 'wc-pop-layouts']);
    const docks = t.el.querySelector<HTMLElement>('.wc-pop-docks')!;
    expect(docks.querySelector('.wc-pop-sub')!.textContent).toBe('Docks');
    expect(shownRows(docks)).toEqual(['theme', 'color', 'border', 'background']);
    docks.querySelector<HTMLElement>('[data-value="green"]')!.click();
    expect(t.settings.get().dockLook.color).toBe('green');
    // The popup stays open.
    expect(t.m.openPopup).toBe('panes');
  });

  it('↑↓ pass through a Docks row as one stop', () => {
    const t = panes();
    const last = t.el.querySelector<HTMLElement>('.wc-pop-row[data-pane="statistics"]')!;
    last.focus();
    key(last, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('iron');
    key(document.activeElement!, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('black');
    key(document.activeElement!, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('border');
    key(document.activeElement!, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('glass');
    key(document.activeElement!, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.preset).toBe('standard');
    key(document.activeElement!, 'ArrowUp');
    key(document.activeElement!, 'ArrowRight');
    expect(t.settings.get().dockLook.background).toBe('clear');
    expect((document.activeElement as HTMLElement).dataset.value).toBe('clear');
  });
});
