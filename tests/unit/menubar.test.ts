// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppStatusState, AppStatusView } from '../../src/app/status';
import { resetFullscreenRefusal } from '../../src/core/fullscreen';
import { momentSeconds } from '../../src/gmcp/clock';
import { GameState } from '../../src/gmcp/state';
import type { ScriptPaneInfo } from '../../src/layout/cockpit';
import { TEMP_PLACES_KEY } from '../../src/layout/temp-places';
import { PANE_IDS, defaultLayout } from '../../src/layout/types';
import { ExitPopup, ratingFromKey } from '../../src/menubar/exit-popup';
import { MenuBar, type MenuBarActions, barCells } from '../../src/menubar/menubar';
import { applyDefaultLayout, deleteLayout, renameLayout, saveLayout } from '../../src/layout/preset-state';
import { type LayoutAsk, type LayoutAsker, paneRows } from '../../src/menubar/panes-popup';
import { TIP_DELAY_MS } from '../../src/menubar/tooltip';
import type { LiveRuns } from '../../src/runs/live';
import { SettingsStore } from '../../src/settings';

const T = 1_790_449_200_000;

function statusView(p: Partial<AppStatusState> = {}): AppStatusView & { set(p: Partial<AppStatusState>): void } {
  let cur: AppStatusState = {
    conn: 'idle',
    replay: false,
    character: '',
    linkMs: null,
    linkSuspect: false,
    capture: '',
    xml: false,
    ...p,
  };
  const fns = new Set<(s: AppStatusState) => void>();
  return {
    get: () => cur,
    subscribe: (fn) => {
      fns.add(fn);
      return () => fns.delete(fn);
    },
    set(q) {
      cur = { ...cur, ...q };
      for (const f of [...fns]) f(cur);
    },
  };
}

function fakeRuns(o: { anchor?: string | null; saved?: number; save?: (r: number) => Promise<void> } = {}) {
  const saveChain = vi.fn(o.save ?? (async () => {}));
  const runs = {
    anchor: () => (o.anchor === undefined ? 'run-1' : o.anchor),
    chain: async () => (o.saved === undefined ? null : { saved: true, rating: o.saved }),
    saveChain,
  };
  return { runs: runs as unknown as LiveRuns, saveChain };
}

function setup(opts: { runs?: LiveRuns; fullscreen?: boolean; askLayout?: LayoutAsker } = {}) {
  document.body.replaceChildren();
  if (opts.fullscreen) Object.assign(document.documentElement, { requestFullscreen: vi.fn(() => Promise.resolve()) });
  const row = document.createElement('div');
  row.className = 'wc-input';
  const input = document.createElement('input');
  const clockEl = document.createElement('span');
  clockEl.className = 'wc-input-clock';
  row.append(input, clockEl);
  const layer = document.createElement('div');
  layer.append(row);
  document.body.append(layer);
  let now = T + 300;
  const game = new GameState({ now: () => now });
  const settings = new SettingsStore({ factory: null, storage: null, win: null });
  const status = statusView();
  let panes: ScriptPaneInfo[] = [];
  const paneFns = new Set<() => void>();
  const scriptPanes = {
    list: () => panes,
    subscribe: (fn: () => void) => {
      paneFns.add(fn);
      return () => paneFns.delete(fn);
    },
  };
  const setPanes = (p: ScriptPaneInfo[]) => {
    panes = p;
    for (const f of [...paneFns]) f();
  };
  const actions: { [K in keyof Omit<MenuBarActions, 'askLayout'>]: ReturnType<typeof vi.fn> } & Pick<MenuBarActions, 'askLayout'> = {
    profile: vi.fn(),
    scripts: vi.fn(),
    settings: vi.fn(),
    exit: vi.fn(),
    reconnect: vi.fn(),
    ...(opts.askLayout ? { askLayout: opts.askLayout } : {}),
  };
  const focusInput = vi.fn(() => input.focus());
  const cells: number[] = [];
  const bar = new MenuBar({
    clockEl,
    layer,
    game,
    settings,
    status,
    runs: opts.runs,
    scriptPanes,
    focusInput,
    actions: actions as unknown as MenuBarActions,
    now: () => now,
    onCells: (n) => cells.push(n),
  });
  const btn = (id: string) => bar.bar.querySelector<HTMLButtonElement>(`[data-mb="${id}"]`);
  const tip = (el: HTMLElement) => {
    bar.tooltip.show(el);
    return bar.tooltip.el.hidden ? null : bar.tooltip.el.textContent;
  };
  const key = (target: HTMLElement, k: string, init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(e);
    return e;
  };
  return { bar, row, input, clockEl, layer, game, settings, status, setPanes, actions, focusInput, btn, tip, key, cells, setNow: (n: number) => (now = n) };
}

afterEach(() => {
  delete (document.documentElement as { requestFullscreen?: unknown }).requestFullscreen;
  resetFullscreenRefusal();
  vi.useRealTimers();
});

describe('menu bar layout', () => {
  it('takes the clock strip’s place: clock, dot | profile scripts settings | panes exit', () => {
    const t = setup();
    expect(t.row.lastElementChild).toBe(t.bar.el);
    expect(t.bar.bar.firstElementChild).toBe(t.clockEl);
    const parts = [...t.bar.bar.children].map((e) => (e as HTMLElement).dataset.mb ?? e.className);
    expect(parts).toEqual([
      'wc-input-clock wc-mb-clock',
      'wc-mb-dotw',
      'wc-mb-sep',
      'profile',
      'scripts',
      'settings',
      'wc-mb-sep',
      'panes',
      'exit',
    ]);
    expect(t.bar.bar.style.width).toBe(`calc(${barCells(false)} * var(--cell-w))`);
    expect(t.clockEl.querySelector('svg.wc-mb-ring')).not.toBeNull();
  });

  it('is a whole number of cells wide, with or without fullscreen', () => {
    expect(barCells(true)).toBe(21);
    expect(barCells(false)).toBe(19);
    // One cell wider while the clock is approximate (hour precision, stage 31a).
    expect(barCells(true, true)).toBe(22);
    expect(barCells(false, true)).toBe(20);
  });

  it('widens by a cell while the clock is synced to the hour only, and tells the cockpit', () => {
    const t = setup();
    const at = (h: number, precision: 'hour' | 'minute') => {
      t.game.clock.state = { epoch: Math.floor(T / 1000) - momentSeconds(2973, 3, 12, h, 0), precision, lastSync: T / 1000, reason: 't' };
      t.bar.clock.update();
    };
    at(14, 'hour');
    expect(t.bar.bar.style.width).toBe(`calc(${barCells(false, true)} * var(--cell-w))`);
    expect(t.clockEl.dataset.sync).toBe('hour');
    expect(t.tip(t.clockEl)).toBe('Night in ~5 game hours');
    at(14, 'minute');
    expect(t.bar.bar.style.width).toBe(`calc(${barCells(false)} * var(--cell-w))`);
    expect(t.tip(t.clockEl)).toBe('Night in 4:59');
    expect(t.cells).toEqual([barCells(false), barCells(false, true), barCells(false)]);
  });

  it('has a fullscreen button where the browser has page fullscreen, dropped on a refusal', async () => {
    vi.useFakeTimers();
    const t = setup({ fullscreen: true });
    const fs = t.btn('fullscreen')!;
    expect(fs).not.toBeNull();
    // Stage 81: `| PANES FULLSCREEN EXIT`.
    expect((fs.previousElementSibling as HTMLElement | null)?.dataset.mb).toBe('panes');
    expect((fs.nextElementSibling as HTMLElement | null)?.dataset.mb).toBe('exit');
    expect(t.bar.bar.style.width).toBe(`calc(${barCells(true)} * var(--cell-w))`);
    expect(t.tip(fs)).toBe('Fullscreen');
    fs.click();
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.btn('fullscreen')).toBeNull();
    expect(t.bar.bar.style.width).toBe(`calc(${barCells(false)} * var(--cell-w))`);
    // The cockpit is told each width: it decides the input row's case (ADR 0102).
    expect(t.cells).toEqual([barCells(true), barCells(false)]);
  });

  it('never takes the focus on a mouse down', () => {
    const t = setup();
    t.input.focus();
    for (const id of ['profile', 'panes', 'exit']) {
      const e = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
      t.btn(id)!.dispatchEvent(e);
      expect(e.defaultPrevented, id).toBe(true);
    }
    expect(document.activeElement).toBe(t.input);
  });

  it('marks a light terminal so the greys flip', () => {
    const t = setup();
    expect(t.bar.el.hasAttribute('data-light')).toBe(false);
    t.settings.update({ appearance: { bg: '#f4ecd8' } });
    expect(t.bar.el.hasAttribute('data-light')).toBe(true);
  });

  it('sends Profile, Scripts and Settings out of the bar', () => {
    const t = setup();
    t.btn('profile')!.click();
    t.btn('scripts')!.click();
    t.btn('settings')!.click();
    expect(t.actions.profile).toHaveBeenCalledOnce();
    expect(t.actions.scripts).toHaveBeenCalledOnce();
    expect(t.actions.settings).toHaveBeenCalledOnce();
  });
});

describe('menu bar tooltips', () => {
  it('names each button and follows the profile live', () => {
    const t = setup();
    expect(t.tip(t.btn('profile')!)).toBe('Profile: default');
    t.settings.update({ profile: 'scout' });
    expect(t.bar.tooltip.el.textContent).toBe('Profile: scout');
    expect(t.tip(t.btn('scripts')!)).toBe('Scripts');
    expect(t.tip(t.btn('panes')!)).toBe('Panes');
    expect(t.tip(t.btn('settings')!)).toBe('Settings');
    expect(t.tip(t.btn('exit')!)).toBe('Exit to main menu');
  });

  it('shows after the hover delay and hides on leave and on a press', () => {
    vi.useFakeTimers();
    const t = setup();
    const b = t.btn('exit')!;
    b.dispatchEvent(new Event('pointerenter'));
    expect(t.bar.tooltip.el.hidden).toBe(true);
    vi.advanceTimersByTime(TIP_DELAY_MS);
    expect(t.bar.tooltip.el.hidden).toBe(false);
    b.dispatchEvent(new Event('pointerleave'));
    expect(t.bar.tooltip.el.hidden).toBe(true);
    b.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(TIP_DELAY_MS);
    b.dispatchEvent(new Event('pointerdown'));
    expect(t.bar.tooltip.el.hidden).toBe(true);
  });

  it('counts the clock down live, with the capture state while the dot is hidden', () => {
    const t = setup();
    expect(t.tip(t.clockEl)).toBe('Game clock unknown: type time');
    // 18:55 in Astron (dusk 19): 5 game minutes (real seconds) to the night.
    t.game.clock.state = {
      epoch: Math.floor(T / 1000) - momentSeconds(2973, 3, 12, 18, 55),
      precision: 'minute',
      lastSync: T / 1000,
      reason: 't',
    };
    t.bar.clock.update();
    expect(t.bar.tooltip.el.textContent).toBe('Night in 0:04');
    t.setNow(T + 1300);
    t.bar.clock.update();
    expect(t.bar.tooltip.el.textContent).toBe('Night in 0:03');
    t.status.set({ capture: 'capture: recording' });
    expect(t.bar.tooltip.el.textContent).toBe('Night in 0:03 · capture: recording');
  });

  it('does not show a popup button’s tooltip while its popup is open', () => {
    const t = setup();
    t.bar.open('panes');
    expect(t.tip(t.btn('panes')!)).toBeNull();
    expect(t.tip(t.btn('exit')!)).toBe('Exit to main menu');
  });
});

describe('link dot and Disconnected notice', () => {
  const dot = (t: ReturnType<typeof setup>) => t.bar.bar.querySelector<HTMLElement>('.wc-mb-dot')!;

  it('stays hidden on a good link and turns red with no RTT 10 s after login', () => {
    vi.useFakeTimers();
    const t = setup();
    t.status.set({ conn: 'connecting' });
    t.status.set({ conn: 'login' });
    expect(dot(t).hidden).toBe(true);
    vi.advanceTimersByTime(9999);
    expect(dot(t).hidden).toBe(true);
    vi.advanceTimersByTime(1);
    expect(dot(t).hidden).toBe(false);
    expect(dot(t).dataset.state).toBe('broken');
    expect(t.tip(t.bar.bar.querySelector<HTMLElement>('.wc-mb-dotw')!)).toBe('Link: — · unknown');
    t.status.set({ linkMs: 40 });
    expect(dot(t).hidden).toBe(true);
    expect(t.bar.tooltip.el.hidden).toBe(true);
  });

  it('turns yellow while lagging, with the capture state in its tooltip', () => {
    const t = setup();
    t.status.set({ conn: 'connecting' });
    t.status.set({ conn: 'playing', linkMs: 38, capture: 'capture: recording' });
    t.status.set({ linkMs: 1800, linkSuspect: true });
    expect(dot(t).dataset.state).toBe('lagging');
    expect(t.tip(t.bar.bar.querySelector<HTMLElement>('.wc-mb-dotw')!)).toBe('Link: 1.8s · lagging · capture: recording');
    // With the dot showing, the clock's tooltip leaves the capture out.
    expect(t.tip(t.clockEl)).toBe('Game clock unknown: type time');
  });

  it('turns red and shows the notice after a live drop, until the next connection starts', () => {
    const t = setup();
    const notice = t.bar.notice;
    expect(notice.hidden).toBe(true);
    t.status.set({ conn: 'connecting' });
    t.status.set({ conn: 'playing', linkMs: 38 });
    t.status.set({ conn: 'disconnected' });
    expect(notice.hidden).toBe(false);
    expect(notice.textContent).toBe('DisconnectedReconnect Enter');
    expect(dot(t).dataset.state).toBe('broken');
    expect(t.tip(t.bar.bar.querySelector<HTMLElement>('.wc-mb-dotw')!)).toBe('Link: broken');
    const rc = notice.querySelector<HTMLButtonElement>('.wc-mb-rc')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    rc.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    rc.click();
    expect(t.actions.reconnect).toHaveBeenCalledOnce();
    t.status.set({ conn: 'connecting', linkMs: null });
    expect(notice.hidden).toBe(true);
    expect(dot(t).hidden).toBe(true);
  });

  it('never shows the dot or the notice for a replay', () => {
    vi.useFakeTimers();
    const t = setup();
    t.status.set({ replay: true });
    t.status.set({ conn: 'connecting' });
    t.status.set({ conn: 'playing' });
    vi.advanceTimersByTime(20_000);
    expect(dot(t).hidden).toBe(true);
    t.status.set({ conn: 'disconnected', replay: false });
    expect(dot(t).hidden).toBe(true);
    expect(t.bar.notice.hidden).toBe(true);
  });
});

describe('bar popups', () => {
  it('toggles on its icon, one at a time', () => {
    const t = setup();
    t.btn('panes')!.click();
    expect(t.bar.openPopup).toBe('panes');
    expect(t.btn('panes')!.classList.contains('is-open')).toBe(true);
    expect(t.layer.querySelector('.wc-pop-panes')).not.toBeNull();
    t.btn('exit')!.click();
    expect(t.bar.openPopup).toBe('exit');
    expect(t.layer.querySelector('.wc-pop-panes')).toBeNull();
    expect(t.btn('panes')!.classList.contains('is-open')).toBe(false);
    t.btn('exit')!.click();
    expect(t.bar.openPopup).toBeNull();
    expect(t.layer.querySelector('.wc-pop')).toBeNull();
  });

  it('closes when a button leaves the bar', () => {
    const t = setup();
    t.bar.open('panes');
    t.btn('scripts')!.click();
    expect(t.bar.openPopup).toBeNull();
    expect(t.actions.scripts).toHaveBeenCalledOnce();
  });

  it('Settings is the chrome popup’s toggle: the bar’s popup stays until that popup is adopted (ADR 0107)', () => {
    const t = setup();
    t.bar.open('panes');
    t.btn('settings')!.click();
    expect(t.actions.settings).toHaveBeenCalledOnce();
    expect(t.bar.openPopup).toBe('panes');
    // The chrome opens its popup and hands it over: Panes closes.
    const el = document.createElement('div');
    t.layer.append(el);
    const close = vi.fn();
    t.bar.adopt({ key: 'settings', el, close });
    expect(t.bar.openPopup).toBe('settings');
    expect(t.layer.querySelector('.wc-pop-panes')).toBeNull();
    expect(t.btn('settings')!.classList.contains('is-open')).toBe(true);
    expect(close).not.toHaveBeenCalled();
    // Adopting it again changes nothing.
    t.bar.adopt({ key: 'settings', el, close });
    expect(close).not.toHaveBeenCalled();
    // Panes closes it (one popup at a time) and is marked instead.
    t.btn('panes')!.click();
    expect(close).toHaveBeenCalledOnce();
    expect(t.bar.openPopup).toBe('panes');
    expect(t.btn('settings')!.classList.contains('is-open')).toBe(false);
  });

  it('an adopted popup that closes itself is released; Esc, reset and hiding close it', () => {
    const t = setup();
    const el = document.createElement('div');
    el.tabIndex = -1;
    t.layer.append(el);
    const close = vi.fn();
    t.bar.adopt({ key: 'settings', el, close });
    // A release for another key, or for one of the bar's own, does nothing.
    t.bar.release('pane:map');
    expect(t.bar.openPopup).toBe('settings');
    t.bar.release('settings');
    expect(t.bar.openPopup).toBeNull();
    expect(t.btn('settings')!.classList.contains('is-open')).toBe(false);
    expect(close).not.toHaveBeenCalled();
    t.bar.open('panes');
    t.bar.release('panes');
    expect(t.bar.openPopup).toBe('panes');
    // closePopup (Esc in the input) closes it; focus in it goes back to the input.
    t.bar.adopt({ key: 'settings', el, close });
    el.focus();
    t.focusInput.mockClear();
    expect(t.bar.closePopup()).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    expect(t.focusInput).toHaveBeenCalledOnce();
    t.bar.adopt({ key: 'pane:map', el, close });
    t.bar.setShown(false);
    expect(close).toHaveBeenCalledTimes(2);
    expect(t.bar.openPopup).toBeNull();
  });

  it('the Settings tooltip is off while its popup is open; anchor() finds the icon', () => {
    const t = setup();
    const b = t.btn('settings')!;
    expect(t.tip(b)).toBe('Settings');
    t.bar.tooltip.hide();
    t.bar.adopt({ key: 'settings', el: document.createElement('div'), close: () => {} });
    expect(t.tip(b)).toBeNull();
    expect(t.bar.anchor('settings')).toBe(b);
    expect(t.bar.anchor('nope')).toBeNull();
  });

  it('reports whether it closed one, and gives the input the focus back on request', () => {
    const t = setup();
    expect(t.bar.closePopup()).toBe(false);
    t.bar.open('panes');
    expect(t.bar.closePopup(true)).toBe(true);
    expect(t.focusInput).toHaveBeenCalledOnce();
    t.bar.open('panes');
    t.bar.setShown(false);
    expect(t.bar.openPopup).toBeNull();
  });

  it('marks the popup as owning its keys; every popup takes the focus when it opens (ADR 0108)', () => {
    const t = setup();
    t.input.focus();
    t.bar.open('panes');
    expect(t.bar.popupEl!.hasAttribute('data-wc-own-keys')).toBe(true);
    // Panes: on its first row.
    expect((document.activeElement as HTMLElement).dataset.pane).toBe('character');
    // A click in the game gives the keys back and leaves it open; a press in it takes them again.
    t.input.focus();
    expect(t.bar.openPopup).toBe('panes');
    t.bar.popupEl!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(t.bar.popupEl);
    t.key(t.bar.popupEl!, 'Escape');
    expect(t.bar.openPopup).toBeNull();
    expect(document.activeElement).toBe(t.input);
    // Exit: on its panel, so Y and Esc answer it.
    t.bar.open('exit');
    expect(document.activeElement).toBe(t.bar.popupEl);
    t.key(t.bar.popupEl!, 'Escape');
    expect(t.bar.openPopup).toBeNull();
    expect(document.activeElement).toBe(t.input);
  });

  it('a press on a control focuses that control and hides the focus ring until a key', () => {
    const t = setup();
    t.bar.open('panes');
    const pop = t.bar.popupEl!;
    const r = pop.querySelector<HTMLElement>('[data-pane="comm"]')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    r.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(r);
    expect(pop.hasAttribute('data-pointer')).toBe(true);
    // The toggle keeps the focus in the popup.
    r.click();
    expect(t.bar.openPopup).toBe('panes');
    expect(document.activeElement).toBe(r);
    t.key(pop, 'ArrowDown');
    expect(pop.hasAttribute('data-pointer')).toBe(false);
  });

  it('a popup opened by a press hides its ring; by a key it shows it', () => {
    const t = setup();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    t.bar.open('panes');
    expect(t.bar.popupEl!.hasAttribute('data-pointer')).toBe(false);
    t.bar.closePopup();
    t.btn('panes')!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    t.btn('panes')!.click();
    expect(t.bar.openPopup).toBe('panes');
    expect(t.bar.popupEl!.hasAttribute('data-pointer')).toBe(true);
  });

  it('Tab and Shift+Tab wrap inside a popup; Page Up/Down are swallowed', () => {
    const t = setup();
    t.bar.open('panes');
    const pop = t.bar.popupEl!;
    const items = [...pop.querySelectorAll<HTMLElement>('button')].filter((b) => !b.hidden);
    expect(items.length).toBeGreaterThan(2);
    const last = items[items.length - 1]!;
    // Shift+Tab from the first row goes back over the X to the last button and on.
    const first = items[1]!;
    expect(document.activeElement).toBe(first);
    expect(t.key(first, 'Tab', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    t.key(items[0]!, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);
    expect(t.key(last, 'Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[0]);
    expect(t.key(items[0]!, 'PageDown').defaultPrevented).toBe(true);
    expect(t.key(items[0]!, 'PageUp').defaultPrevented).toBe(true);
    expect(pop.contains(document.activeElement)).toBe(true);
  });

  it('the bar icons and the Reconnect button are not in the Tab order', () => {
    const t = setup();
    const btns = [...t.row.querySelectorAll<HTMLButtonElement>('button')];
    expect(btns.length).toBeGreaterThan(4);
    for (const b of btns) expect(b.tabIndex).toBe(-1);
  });

  it('closes the Panes popup on its X', () => {
    const t = setup();
    t.bar.open('panes');
    t.bar.popupEl!.querySelector<HTMLButtonElement>('.wc-pop-x')!.click();
    expect(t.bar.openPopup).toBeNull();
    expect(t.focusInput).toHaveBeenCalled();
  });
});

describe('Panes popup', () => {
  const labels = (t: ReturnType<typeof setup>) =>
    [...t.bar.popupEl!.querySelectorAll('.wc-pop-list > *')].map((e) => e.textContent);
  const row = (t: ReturnType<typeof setup>, id: string) =>
    t.bar.popupEl!.querySelector<HTMLButtonElement>(`.wc-pop-row[data-pane="${id}"]`)!;

  it('lists the built-in panes, then the running script panes', () => {
    expect(paneRows([]).map((r) => r.id)).toEqual(PANE_IDS.filter((id) => id !== 'ui'));
    const t = setup();
    t.bar.open('panes');
    // Statistics last among the built-ins (ADR 0109).
    expect(labels(t)).toEqual(['Character', 'Spells', 'Group', 'Comm', 'Map', 'Statistics']);
    t.setPanes([{ id: 'keymanager/keys', script: 'keymanager', title: 'Keys' }]);
    expect(labels(t)).toEqual(['Character', 'Spells', 'Group', 'Comm', 'Map', 'Statistics', 'Script panes', 'Keys keymanager']);
  });

  it('shows and hides a pane, following the store while open', () => {
    const t = setup();
    t.bar.open('panes');
    const on = () => t.settings.get().panes.comm.on;
    const was = on();
    expect(row(t, 'comm').getAttribute('aria-pressed')).toBe(String(was));
    row(t, 'comm').click();
    expect(on()).toBe(!was);
    expect(row(t, 'comm').getAttribute('aria-pressed')).toBe(String(!was));
    expect(row(t, 'comm').querySelector('.wc-pop-tg')!.classList.contains('is-on')).toBe(!was);
    t.settings.update((d) => {
      d.panes.comm.on = was;
    });
    expect(row(t, 'comm').getAttribute('aria-pressed')).toBe(String(was));
    // A script pane's row works the same way.
    t.setPanes([{ id: 'keymanager/keys', script: 'keymanager', title: 'Keys' }]);
    row(t, 'keymanager/keys').click();
    expect((t.settings.get().panes as Record<string, { on: boolean }>)['keymanager/keys']!.on).toBe(false);
  });

  it('keeps the focused row focused when the rows change', () => {
    const t = setup();
    t.bar.open('panes');
    row(t, 'map').focus();
    t.setPanes([{ id: 'keymanager/keys', script: 'keymanager', title: 'Keys' }]);
    expect(document.activeElement).toBe(row(t, 'map'));
  });

  it('moves between rows with the arrows', () => {
    const t = setup();
    t.bar.open('panes');
    row(t, 'character').focus();
    t.key(row(t, 'character'), 'ArrowDown');
    expect(document.activeElement).toBe(row(t, 'timers'));
    t.key(row(t, 'timers'), 'ArrowUp');
    t.key(row(t, 'character'), 'ArrowUp');
    // The last row: Default (without the dialogs there is no Save row; Previous layout is hidden without an undo slot).
    expect((document.activeElement as HTMLElement).dataset.layout).toBe('default');
  });

  /** Two saved layouts: the panes red, and Comm off. */
  const saveTwo = (t: ReturnType<typeof setup>) => {
    t.settings.update((d) => void (d.panes.group.color = 'red'));
    saveLayout(t.settings, 'Fight');
    t.settings.update((d) => void (d.panes.comm.on = false));
    saveLayout(t.settings, 'Quiet');
    applyDefaultLayout(t.settings);
    t.settings.update((d) => void (d.layoutUndo = null));
  };
  const layoutRows = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.wc-pop-layouts .wc-pop-row')].filter((b) => !b.hidden).map((b) => b.textContent);
  const current = (el: HTMLElement) => [...el.querySelectorAll('.wc-pop-lay[aria-current="true"]')].map((b) => b.querySelector('.wc-pop-lb')!.textContent);
  const saved = (el: HTMLElement, name: string) => el.querySelector<HTMLElement>(`.wc-pop-lrow[data-saved="${name}"]`)!;

  it('Layouts: Default and the saved ones apply at once, are marked, and Previous layout swaps back (ADR 0175, stage 83 K)', () => {
    const t = setup();
    saveTwo(t);
    localStorage.setItem(TEMP_PLACES_KEY, '{"a/~b":[1,2,3,4]}');
    t.bar.open('panes');
    const el = t.bar.popupEl!;
    const prev = el.querySelector<HTMLButtonElement>('[data-act="previous"]')!;
    // No Standard, PvP or Airy; without the dialogs no Save row and no row buttons.
    expect(layoutRows(el)).toEqual(['Default', 'Fight', 'Quiet']);
    expect(el.querySelector('.wc-pop-mini')).toBeNull();
    expect(el.querySelector<HTMLElement>('[data-act="save"]')!.hidden).toBe(true);
    expect(current(el)).toEqual(['Default']);
    expect(prev.hidden).toBe(true);
    const before = t.settings.get().layout;
    saved(el, 'Fight').querySelector<HTMLElement>('.wc-pop-lay')!.click();
    expect(current(el)).toEqual(['Fight']);
    expect(el.querySelector('.wc-pop-dot.is-on')!.parentElement!.textContent).toBe('Fight');
    expect(t.settings.get().panes.group.color).toBe('red');
    expect(prev.hidden).toBe(false);
    // Not the reset: the temporary panes' places stay.
    expect(localStorage.getItem(TEMP_PLACES_KEY)).not.toBeNull();
    prev.click();
    expect(t.settings.get().layout).toEqual(before);
    expect(current(el)).toEqual(['Default']);
    // It toggles: Fight was kept as the previous one.
    prev.click();
    expect(current(el)).toEqual(['Fight']);
    // Default is the reset: the default layout, and the temporary places forgotten.
    el.querySelector<HTMLElement>('[data-layout="default"]')!.click();
    expect(current(el)).toEqual(['Default']);
    expect(t.settings.get().layout.docks).toEqual(defaultLayout().docks);
    expect(t.settings.get().panes.group.color).toBe('black');
    expect(localStorage.getItem(TEMP_PLACES_KEY)).toBeNull();
    saved(el, 'Quiet').querySelector<HTMLElement>('.wc-pop-lay')!.click();
    expect(current(el)).toEqual(['Quiet']);
    expect(t.settings.get().panes.comm.on).toBe(false);
    // A change by hand unmarks every row.
    t.settings.update((d) => void (d.panes.map.on = false));
    expect(current(el)).toEqual([]);
    t.key(el, 'Escape');
    expect(t.bar.openPopup).toBeNull();
    expect(t.focusInput).toHaveBeenCalled();
  });

  it('Layouts: with the dialogs, Save current as… and a saved row’s Rename, Save here and Delete ask first', () => {
    const asks: Array<{ ask: LayoutAsk; done: (name: string | null) => void }> = [];
    const t = setup({ askLayout: (ask, done) => void asks.push({ ask, done }) });
    saveTwo(t);
    t.bar.open('panes');
    const el = t.bar.popupEl!;
    expect(layoutRows(el)).toEqual(['Default', 'Fight', 'Quiet', '+Save current as…2/3']);
    const mini = (name: string, act: string) => saved(el, name).querySelector<HTMLButtonElement>(`.wc-pop-mini[data-act="${act}"]`)!;
    expect([...saved(el, 'Fight').querySelectorAll<HTMLElement>('.wc-pop-mini')].map((b) => [b.dataset.act, b.getAttribute('aria-label')])).toEqual([
      ['rename', 'Rename: Fight'],
      ['overwrite', 'Save the present layout here: Fight'],
      ['delete', 'Delete: Fight'],
    ]);
    const save = el.querySelector<HTMLButtonElement>('[data-act="save"]')!;
    save.click();
    mini('Fight', 'rename').click();
    mini('Quiet', 'overwrite').click();
    mini('Quiet', 'delete').click();
    expect(asks.map((a) => a.ask)).toEqual([{ kind: 'save' }, { kind: 'rename', name: 'Fight' }, { kind: 'overwrite', name: 'Quiet' }, { kind: 'delete', name: 'Quiet' }]);
    // Nothing changed by the press itself; the popup stays open under the dialog.
    expect(t.settings.get().savedLayouts.map((l) => l.name)).toEqual(['Fight', 'Quiet']);
    expect(t.bar.openPopup).toBe('panes');
    // The dialog saved a third: its row comes, the count follows, and the focus goes to it when the dialog closes.
    saveLayout(t.settings, 'Third');
    expect(layoutRows(el)).toEqual(['Default', 'Fight', 'Quiet', 'Third', '+Save current as…3/3']);
    asks[0]!.done('Third');
    expect(document.activeElement).toBe(saved(el, 'Third').querySelector('.wc-pop-lay'));
    // Three are saved: Save asks which one to replace.
    save.click();
    expect(asks.at(-1)!.ask).toEqual({ kind: 'replace' });
    // A dialog that closes without a layout gives the focus to the Save row.
    asks.at(-1)!.done(null);
    expect(document.activeElement).toBe(save);
    // A rename while a row's button has the focus keeps the focus in that row.
    mini('Fight', 'rename').focus();
    renameLayout(t.settings, 'Fight', 'Brawl');
    expect(document.activeElement).toBe(mini('Brawl', 'rename'));
    // A delete: the row goes, and the focus stays in the list.
    mini('Third', 'delete').focus();
    deleteLayout(t.settings, 'Third');
    expect(layoutRows(el)).toEqual(['Default', 'Brawl', 'Quiet', '+Save current as…2/3']);
    expect(document.activeElement).toBe(mini('Quiet', 'delete'));
    // The popup closed before the dialog did: the keys go to the game input.
    mini('Quiet', 'rename').click();
    t.bar.closePopup();
    t.focusInput.mockClear();
    asks.at(-1)!.done('Quiet');
    expect(t.focusInput).toHaveBeenCalledOnce();
  });

  it('Layouts: ↑↓ walk the rows, ←→ a saved row’s buttons', () => {
    const t = setup({ askLayout: () => {} });
    saveTwo(t);
    t.bar.open('panes');
    const el = t.bar.popupEl!;
    const dflt = el.querySelector<HTMLElement>('[data-layout="default"]')!;
    const fight = saved(el, 'Fight');
    dflt.focus();
    t.key(dflt, 'ArrowDown');
    expect(document.activeElement).toBe(fight.querySelector('.wc-pop-lay'));
    t.key(document.activeElement as HTMLElement, 'ArrowRight');
    t.key(document.activeElement as HTMLElement, 'ArrowRight');
    expect((document.activeElement as HTMLElement).dataset.act).toBe('overwrite');
    t.key(document.activeElement as HTMLElement, 'ArrowRight');
    t.key(document.activeElement as HTMLElement, 'ArrowRight');
    expect((document.activeElement as HTMLElement).dataset.act).toBe('delete');
    // ↓ from a row's button goes to the next row.
    t.key(document.activeElement as HTMLElement, 'ArrowDown');
    expect(document.activeElement).toBe(saved(el, 'Quiet').querySelector('.wc-pop-lay'));
    t.key(document.activeElement as HTMLElement, 'ArrowLeft');
    expect(document.activeElement).toBe(saved(el, 'Quiet').querySelector('.wc-pop-lay'));
    t.key(document.activeElement as HTMLElement, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.act).toBe('save');
    // Wraps to the first pane row.
    t.key(document.activeElement as HTMLElement, 'ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.pane).toBe('character');
  });

  it('is placed again when a layout row or Previous layout comes or goes (it never grows over the bar)', () => {
    const t = setup();
    t.bar.open('panes');
    const el = t.bar.popupEl!;
    const spy = vi.spyOn(el, 'offsetHeight', 'get');
    saveLayout(t.settings, 'Mine');
    // placePopup reads the height to put the popup above the bar.
    expect(spy).toHaveBeenCalled();
    spy.mockClear();
    t.settings.update((d) => void (d.panes.comm.on = false));
    el.querySelector<HTMLButtonElement>('[data-layout="default"]')!.click();
    expect(el.querySelector<HTMLElement>('[data-act="previous"]')!.hidden).toBe(false);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    t.key(el, 'Escape');
    expect(t.bar.openPopup).toBeNull();
  });
});

describe('Exit popup', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('asks without a rating row when there is no run', async () => {
    const t = setup();
    t.bar.open('exit');
    const el = t.bar.popupEl!;
    expect(el.querySelector('.wc-pop-ask')!.textContent).toBe('Exit to main menu?');
    expect(el.querySelector('.wc-pop-stars')).toBeNull();
    expect([...el.querySelectorAll('.wc-pop-btns button')].map((b) => b.textContent)).toEqual(['CancelEsc', 'ExitY']);
    t.key(el, 'n');
    expect(t.actions.exit).not.toHaveBeenCalled();
    t.key(el, 'y');
    await flush();
    expect(t.actions.exit).toHaveBeenCalledOnce();
  });

  it('prefills the saved rating, rates with keys and clicks, and saves before it exits', async () => {
    const { runs, saveChain } = fakeRuns({ saved: 2 });
    const t = setup({ runs });
    t.bar.open('exit');
    await flush();
    const el = t.bar.popupEl!;
    const lit = () => el.querySelectorAll('.wc-pop-star.is-on').length;
    expect(el.querySelector('.wc-pop-note')!.textContent).toBe('Rate & save this run (optional)');
    expect(lit()).toBe(2);
    t.key(el, 'ArrowRight');
    expect(lit()).toBe(3);
    t.key(el, '5');
    t.key(el, 'ArrowLeft');
    expect(lit()).toBe(4);
    t.key(el, '0');
    expect(lit()).toBe(0);
    expect(el.querySelector<HTMLButtonElement>('.wc-pop-clear')!.hidden).toBe(true);
    el.querySelectorAll<HTMLButtonElement>('.wc-pop-star')[2]!.click();
    expect(lit()).toBe(3);
    expect(el.querySelector<HTMLButtonElement>('.wc-pop-clear')!.hidden).toBe(false);
    el.querySelector<HTMLButtonElement>('[data-act="exit"]')!.click();
    await flush();
    expect(saveChain).toHaveBeenCalledWith(3);
    expect(t.actions.exit).toHaveBeenCalledOnce();
  });

  it('a click on clear rates 0; a failed save still exits; Cancel closes', async () => {
    const { runs, saveChain } = fakeRuns({ saved: 4, save: () => Promise.reject(new Error('quota')) });
    const t = setup({ runs });
    t.bar.open('exit');
    await flush();
    const el = t.bar.popupEl!;
    el.querySelector<HTMLButtonElement>('.wc-pop-clear')!.click();
    expect(el.querySelectorAll('.wc-pop-star.is-on')).toHaveLength(0);
    el.querySelector<HTMLButtonElement>('[data-act="cancel"]')!.click();
    expect(t.bar.openPopup).toBeNull();
    t.bar.open('exit');
    t.key(t.bar.popupEl!, 'Y');
    await flush();
    expect(saveChain).toHaveBeenCalledOnce();
    expect(t.actions.exit).toHaveBeenCalledOnce();
  });

  it('does not overwrite a rating chosen before the saved one arrived', async () => {
    let resolve!: (v: unknown) => void;
    const runs = {
      anchor: () => 'r',
      chain: () => new Promise((r) => (resolve = r)),
      saveChain: vi.fn(async () => {}),
    } as unknown as LiveRuns;
    const p = new ExitPopup({ doc: document, runs, exit: vi.fn(), close: vi.fn() });
    p.el.dispatchEvent(new KeyboardEvent('keydown', { key: '5', bubbles: true }));
    resolve({ saved: true, rating: 1 });
    await flush();
    expect(p.value).toBe(5);
  });

  it('marks the open windows on their toggles (ADR 0103)', () => {
    const t = setup();
    t.bar.markWindows(['scripts']);
    expect(t.btn('scripts')!.classList.contains('is-open')).toBe(true);
    expect(t.btn('profile')!.classList.contains('is-open')).toBe(false);
    t.bar.markWindows([]);
    expect(t.btn('scripts')!.classList.contains('is-open')).toBe(false);
  });

  it('asks for Esc in the cockpit’s fullscreen and gives it back on leaving (ADR 0103)', () => {
    const lock = vi.fn(() => Promise.resolve());
    const unlock = vi.fn();
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock, unlock } });
    let fs: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fs });
    try {
      const t = setup({ fullscreen: true });
      fs = document.documentElement;
      t.bar.setShown(true);
      expect(lock).toHaveBeenCalledTimes(1);
      expect(lock).toHaveBeenCalledWith(['Escape']);
      // The cockpit hidden (the start page): back to the browser; shown again: asked again.
      t.bar.setShown(false);
      expect(unlock).toHaveBeenCalledTimes(1);
      t.bar.setShown(true);
      expect(lock).toHaveBeenCalledTimes(2);
      // Leaving fullscreen gives it back (every bar of this file listens to the event).
      fs = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      expect(unlock.mock.calls.length).toBeGreaterThanOrEqual(2);
      const n = unlock.mock.calls.length;
      t.bar.dispose();
      expect(unlock).toHaveBeenCalledTimes(n);
    } finally {
      delete (document as { fullscreenElement?: unknown }).fullscreenElement;
      delete (navigator as { keyboard?: unknown }).keyboard;
    }
  });

  it('shows a warning line when asked to (unsaved changes in a window)', () => {
    const p = new ExitPopup({ doc: document, exit: vi.fn(), close: vi.fn(), warning: 'Unsaved!' });
    expect(p.el.querySelector('.wc-pop-warn')!.textContent).toBe('Unsaved!');
    const q = new ExitPopup({ doc: document, exit: vi.fn(), close: vi.fn(), warning: null });
    expect(q.el.querySelector('.wc-pop-warn')).toBeNull();
  });

  it('reads rating keys as the ESC menu does', () => {
    const k = (key: string, mod: Partial<KeyboardEvent> = {}) =>
      ratingFromKey({ key, ctrlKey: false, altKey: false, metaKey: false, ...mod }, 2);
    expect(k('4')).toBe(4);
    expect(k('6')).toBeNull();
    expect(k('ArrowLeft')).toBe(1);
    expect(k('ArrowRight')).toBe(3);
    expect(k('4', { ctrlKey: true })).toBeNull();
  });
});
