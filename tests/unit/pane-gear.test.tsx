// @vitest-environment happy-dom
// Stage 30c part 2 (ADR 0095 addendum, ADR 0107): the Gear on the Map,
// Comm, Timers, Group and Character (stage 77) panes (where it is, its drop order, its click and
// mark), the gear popup's place beside its pane, its close when the pane
// is hidden, and the Comm, Timers and Group popups writing the settings.
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { legacySettings } from './legacy-defaults';
import { type ChromeServices, mountSettingsPopups } from '../../src/chrome';
import { CharacterSettings, CommSettings, GroupSettings, TimersSettings } from '../../src/chrome/popups/pane-settings';
import { ServicesCtx } from '../../src/chrome/kit/hooks';
import { TIMER_COLS_CHOICES, TIMER_WARN_OPTIONS, commChannelRows, setCommChannel, warnAtOf } from '../../src/chrome/pane-options-model';
import { COMM_CHANNEL_ORDER } from '../../src/gmcp/comm';
import { Cockpit } from '../../src/layout/cockpit';
import { floatPane } from '../../src/layout/model';
import type { PaneId } from '../../src/layout/types';
import { GEAR_ICON, GEAR_PANES, gearLabel, hasGear, lookButtonsFit, lookSlot, paneButtons } from '../../src/layout/pane-buttons';
import { setDeviceForTest } from '../../src/core/device';
import { barCells } from '../../src/menubar/menubar';
import { besidePlace, followPane, gearPaneOf } from '../../src/menubar/popup';
import { ProfileStore } from '../../src/profiles';
import { SettingsStore } from '../../src/settings';
import { CellMetrics } from '../../src/theme/cells';

const cleanup: Array<() => void> = [];
afterEach(() => {
  for (const c of cleanup.splice(0)) c();
  setDeviceForTest({ touch: false, phone: false });
  document.body.innerHTML = '';
});

// ------------------------------------------------------------ helpers

describe('gear helpers', () => {
  it('the Gear is the leftmost button on Map, Comm, Timers, Group and Character, slot 3', () => {
    expect([...GEAR_PANES]).toEqual(['map', 'comm', 'timers', 'group', 'character']);
    expect(hasGear('comm')).toBe(true);
    expect(hasGear('character')).toBe(true);
    expect(hasGear('ui')).toBe(false);
    expect(hasGear('s/bar')).toBe(false);
    expect(paneButtons(true)).toEqual(['gear', 'color', 'border', 'glass']);
    expect(paneButtons(false)).toEqual(['color', 'border', 'glass']);
    expect(paneButtons(true).map(lookSlot)).toEqual([3, 2, 1, 0]);
    expect(gearLabel('Comm')).toBe('Comm settings');
    expect(GEAR_ICON).toMatch(/^<svg /);
    expect(GEAR_ICON).toContain('currentColor');
    expect(GEAR_ICON).not.toMatch(/\bid=/);
  });

  it('four buttons fit where there is room for four; fewer drop from the left', () => {
    // 30 cells of 10 px: the cross the last four, each button two.
    expect(lookButtonsFit(300, 10, 0, 4, 4)).toBe(4);
    expect(lookButtonsFit(300, 10, 175, 4, 4)).toBe(4); // the Gear's left edge at 180
    expect(lookButtonsFit(300, 10, 176, 4, 4)).toBe(3);
    expect(lookButtonsFit(300, 10, 196, 4, 4)).toBe(2);
  });

  it('places the popup beside the pane, the game side first, top-aligned, inside the viewport', () => {
    const vw = 1400;
    const vh = 900;
    const game = { left: 0, top: 0, right: 900, bottom: 860 };
    // A right-docked pane: to its left (toward the game).
    const right = { left: 920, top: 300, right: 1400, bottom: 500 };
    expect(besidePlace(right, game, 250, 300, vw, vh)).toEqual({ left: 664, top: 300, maxHeight: null, side: 'left' });
    // Low on the screen: moved up to stay inside it.
    expect(besidePlace({ ...right, top: 800, bottom: 880 }, game, 250, 300, vw, vh).top).toBe(596);
    // A left-docked pane: to its right.
    const g2 = { left: 400, top: 0, right: 1400, bottom: 860 };
    const left = { left: 0, top: 100, right: 380, bottom: 400 };
    expect(besidePlace(left, g2, 250, 300, vw, vh)).toEqual({ left: 386, top: 100, maxHeight: null, side: 'right' });
    // No room toward the game: the other side.
    const nearGame = { left: 100, top: 100, right: 400, bottom: 400 };
    expect(besidePlace(nearGame, { left: 0, top: 0, right: 200, bottom: 860 }, 250, 300, vw, vh).side).toBe('right');
    // Room on neither side (a wide pane): over it, below its title row, on the game side.
    const wide = { left: 0, top: 600, right: 1400, bottom: 900 };
    expect(besidePlace(wide, { left: 0, top: 0, right: 700, bottom: 580 }, 250, 200, vw, vh, 20)).toEqual({
      left: 6,
      top: 620,
      maxHeight: null,
      side: 'over',
    });
    // Taller than the viewport: capped, at the top margin.
    expect(besidePlace(right, game, 250, 1000, vw, vh)).toEqual({ left: 664, top: 4, maxHeight: 892, side: 'left' });
  });

  it('follows the pane: placed again while shown, closed when not; other popups untouched', () => {
    const p = { openKey: 'pane:comm' as string | null, place: vi.fn(), close: vi.fn(() => true) };
    followPane(p, () => true);
    expect(p.place).toHaveBeenCalledOnce();
    followPane(p, (id) => id !== 'comm');
    expect(p.close).toHaveBeenCalledOnce();
    p.openKey = 'settings';
    followPane(p, () => false);
    expect(p.close).toHaveBeenCalledOnce();
    expect(gearPaneOf('pane:map')).toBe('map');
    expect(gearPaneOf('settings')).toBeNull();
    expect(gearPaneOf(null)).toBeNull();
  });
});

// ------------------------------------------------------------ cockpit

function cockpit(o: { gear?: boolean; width?: number } = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  const settings = new SettingsStore({ factory: null, storage: null, win: null });
  settings.update((d) => {
    Object.assign(d, legacySettings());
  });
  const frames: (() => void)[] = [];
  const onGear = vi.fn();
  const c = new Cockpit({
    root,
    settings,
    cells: { get: () => ({ w: 10, h: 20 }), subscribe: () => () => {} },
    requestFrame: (cb) => frames.push(cb),
    ...(o.gear === false ? {} : { onGear }),
  });
  Object.defineProperty(c.el, 'clientWidth', { get: () => o.width ?? 1200, configurable: true });
  Object.defineProperty(c.el, 'clientHeight', { get: () => 1000, configurable: true });
  const flush = () => {
    while (frames.length) frames.shift()!();
  };
  c.setBarCells(barCells(true));
  flush();
  cleanup.push(() => c.dispose());
  const btns = (id: string) => [...c.el.querySelectorAll<HTMLElement>(`.wc-pane[data-pane="${id}"] > .wc-pane-btn`)];
  const gear = (id: string) => c.el.querySelector<HTMLElement>(`.wc-pane[data-pane="${id}"] > .wc-pane-btn-gear`);
  return { c, settings, flush, onGear, btns, gear };
}

describe('the Gear on the panes', () => {
  it('Map, Comm, Timers, Group and Character have it leftmost, labelled by the pane; UI does not', () => {
    const t = cockpit();
    for (const id of ['map', 'comm', 'timers', 'group', 'character']) {
      const b = t.btns(id);
      expect(b.map((x) => x.dataset.look)).toEqual(['gear', 'color', 'border', 'glass']);
      // Docked (ADR 0178): the Gear beside the cross, the pane's own look buttons not offered.
      if (t.c.pane(id as PaneId).docked) {
        expect(b[0]!.style.getPropertyValue('--slot')).toBe('0');
        expect(b.map((x) => x.hasAttribute('data-drop'))).toEqual([false, true, true, true]);
      } else expect(b[0]!.style.getPropertyValue('--slot')).toBe('3');
      expect(b[0]!.getAttribute('role')).toBe('button');
      expect(b[0]!.querySelector('svg')).not.toBeNull();
      expect(b[0]!.dataset.mb).toBe(`pane:${id}`);
    }
    expect(t.gear('comm')!.title).toBe('Comm settings');
    expect(t.gear('comm')!.getAttribute('aria-label')).toBe('Comm settings');
    expect(t.gear('map')!.title).toBe('Map settings');
    expect(t.gear('timers')!.title).toBe('Spells settings');
    expect(t.gear('group')!.title).toBe('Group settings');
    expect(t.gear('character')!.title).toBe('Character settings');
    expect(t.gear('ui')).toBeNull();
    expect(t.btns('ui')).toHaveLength(3);
  });

  it('none without a gear handler, and none on a phone', () => {
    expect(cockpit({ gear: false }).gear('comm')).toBeNull();
    document.body.innerHTML = '';
    setDeviceForTest({ touch: true, phone: true });
    const t = cockpit();
    expect(t.gear('comm')).toBeNull();
    expect(c(t).querySelectorAll('.wc-pane-btn')).toHaveLength(0);
  });

  it('its click calls the handler with the pane, keeps the focus and starts no drag; markGear marks it', () => {
    const t = cockpit();
    const g = t.gear('comm')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    g.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: 1100, clientY: 5 }));
    expect(t.c.dragging).toBe(false);
    g.click();
    expect(t.onGear).toHaveBeenCalledWith('comm');
    // Its look did not change.
    expect(t.settings.get().panes.comm.color).toBe(legacySettings().panes.comm.color);
    t.c.markGear('comm');
    expect(g.hasAttribute('data-open')).toBe(true);
    t.c.markGear('timers');
    expect(g.hasAttribute('data-open')).toBe(false);
    expect(t.gear('timers')!.hasAttribute('data-open')).toBe(true);
    t.c.markGear(null);
    expect(t.gear('timers')!.hasAttribute('data-open')).toBe(false);
  });

  it('a narrow framed float drops the Gear first, then Colour …; the cross stays', () => {
    const t = cockpit();
    const drops = () => t.btns('timers').map((b) => b.hasAttribute('data-drop'));
    // Docked: only the Gear (ADR 0178).
    expect(drops()).toEqual([false, true, true, true]);
    const seen = new Set<number>();
    // Floating (a docked pane has no hood, ADR 0178), from 33 cells: the hood moves left for them, then they lie over its right part and drop
    // only where they would cover its left end (ADR 0123 "Hood position and hover buttons"); under ten
    // cells there is no hood, so the cross and a button still fit.
    for (let w = 33; w >= 8; w--) {
      t.settings.update((d) => {
        d.layout = floatPane(legacySettings().layout, 'timers', { x: 10, y: 5, w, h: 10 });
      });
      t.flush();
      const d = drops();
      const kept = d.filter((x) => !x).length;
      seen.add(kept);
      expect(d).toEqual([...Array(4 - kept).fill(true), ...Array(kept).fill(false)]);
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4]);
  });

  it('isShown follows the settings', () => {
    const t = cockpit();
    expect(t.c.isShown('comm')).toBe(true);
    t.settings.update({ panes: { comm: { on: false } } });
    t.flush();
    expect(t.c.isShown('comm')).toBe(false);
  });
});

const c = (t: { c: Cockpit }): HTMLElement => t.c.el;

// ------------------------------------------------------------ popups

function services(settings = new SettingsStore({ factory: null, storage: null, win: null })): ChromeServices {
  const cells = new CellMetrics({ measure: () => ({ w: 10, h: 20, px: 15, ls: 0 }), loadFont: async () => {} });
  void cells.update(settings.get().appearance);
  return { settings, cells, profiles: new ProfileStore({ factory: null }), version: '9.9.9', runs: () => Promise.reject(new Error('no runs')) };
}

describe('gear popups with the cockpit', () => {
  it('the open gear popup closes when its pane is hidden, and is placed again on every layout while it is shown', () => {
    const t = cockpit();
    const host = document.createElement('div');
    document.body.append(host);
    const onClose = vi.fn();
    const onChange = vi.fn();
    const pops = mountSettingsPopups(host, services(t.settings), { focusInput: vi.fn(), onClose, onChange });
    cleanup.push(() => pops.dispose());
    t.c.onLayout(() => followPane(pops, (id) => t.c.isShown(id as never)));
    const place = vi.fn();
    act(() => pops.open({ pane: 'comm' }, place));
    expect(onChange).toHaveBeenLastCalledWith('pane:comm');
    expect(host.querySelector('.wc-sp-gear-comm')).not.toBeNull();
    expect(host.querySelector('.wc-pop')!.getAttribute('aria-label')).toBe('Comm settings');
    place.mockClear();
    // Another layout: placed again.
    act(() => {
      t.settings.update({ panes: { comm: { color: 'red' } } });
      t.flush();
    });
    expect(place).toHaveBeenCalled();
    expect(pops.openKey).toBe('pane:comm');
    // Hidden (its cross, Panes, a setting, Reset layout all write `on`): closed, reported to the bar.
    act(() => {
      t.settings.update({ panes: { comm: { on: false } } });
      t.flush();
    });
    expect(pops.isOpen).toBe(false);
    expect(onClose).toHaveBeenCalledWith('pane:comm');
    expect(onChange).toHaveBeenLastCalledWith(null);
    // Another pane hidden leaves an open popup alone.
    t.settings.update({ panes: { comm: { on: true } } });
    t.flush();
    act(() => pops.open({ pane: 'group' }, place));
    act(() => {
      t.settings.update({ panes: { timers: { on: false } } });
      t.flush();
    });
    expect(pops.openKey).toBe('pane:group');
  });
});

function mountWith(node: preact.VNode) {
  const svc = services();
  const host = document.createElement('div');
  host.className = 'wc-pop';
  document.body.append(host);
  act(() => render(<ServicesCtx.Provider value={svc}>{node}</ServicesCtx.Provider>, host));
  cleanup.push(() => render(null, host));
  return { host, s: () => svc.settings.get(), settings: svc.settings };
}

const click = (el: Element | null | undefined) =>
  act(() => {
    (el as HTMLElement).click();
  });
const key = (el: Element, k: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });

describe('gear popup contents', () => {
  it('Comm (ADR 0134): ten Public channels (swatch, label, toggle) and the chat window, written live and sparse', () => {
    const t = mountWith(<CommSettings />);
    expect(t.host.querySelector('.wc-ck-sub')!.textContent).toBe('Public shows');
    const rows = [...t.host.querySelectorAll<HTMLElement>('.wc-sp-chan[data-channel]')];
    expect(rows.map((r) => r.dataset.channel)).toEqual([...COMM_CHANNEL_ORDER]);
    expect(rows[0]!.textContent).toBe('Narrates');
    // Tells start off in Public (they live in the chats); questions and socials are on.
    const base = { tells: false };
    expect(t.s().comm.filters).toEqual(base);
    const tg = rows[3]!.querySelector('[role=switch]')!;
    expect(tg.getAttribute('aria-checked')).toBe('true');
    click(tg);
    expect(t.s().comm.filters).toEqual({ ...base, [COMM_CHANNEL_ORDER[3]!]: false });
    expect(rows[3]!.classList.contains('is-off')).toBe(true);
    expect(tg.getAttribute('aria-checked')).toBe('false');
    // A click anywhere in the row toggles it back; the filters stay sparse.
    click(rows[3]!.querySelector('.wc-ck-l'));
    expect(t.s().comm.filters).toEqual(base);
    expect(t.host.querySelector('[data-key="show-header"]')).toBeNull();
    expect(t.s().comm.chatWindow).toBe(30);
    click(t.host.querySelector('[aria-label="Show chats active in the last"] [data-value="all"]'));
    expect(t.s().comm.chatWindow).toBe('all');
    click(t.host.querySelector('[aria-label="Show chats active in the last"] [data-value="10"]'));
    expect(t.s().comm.chatWindow).toBe(10);
  });

  it('Timers: look, ending soon and a row per group (shown, colour, layout)', () => {
    const t = mountWith(<TimersSettings />);
    const seg = (label: string, value: string) => click(t.host.querySelector(`[aria-label="${label}"] [data-value="${value}"]`));
    seg('Style', 'circles');
    expect(t.s().timers.style).toBe('circles');
    seg('Layout', 'grid');
    expect(t.s().timers.layout).toBe('grid');
    click(t.host.querySelector('[aria-label="Grid columns"]'));
    click(t.host.querySelector('.wc-ck-opt[data-value="2"]'));
    expect(t.s().timers.cols).toBe(2);
    seg('Signal', 'pulse');
    expect(t.s().timers.signal).toBe('pulse');
    seg('Warn at', '60');
    expect(t.s().timers.warnAt).toBe(60);
    for (const [label, key] of [
      ['Group headers', 'headers'],
      ['Time text', 'timeText'],
      ['Soonest first', 'soonestFirst'],
    ] as const) {
      const was = t.s().timers[key];
      click(t.host.querySelector(`[aria-label="${label}"]`));
      expect(t.s().timers[key]).toBe(!was);
    }
    // A group row: shown, colour (picker), layout.
    expect([...t.host.querySelectorAll('.wc-sp-tg-l')].map((e) => e.textContent)).toEqual([
      'Herblores', 'Sanctuary', 'Spells', 'Buffs', 'Debuffs', 'Stored', 'Blinds', 'Charmies',
    ]);
    // Herblore turns on and off like any group (its `+` lives in its header); off by default (Spells, ADR 0166 point 172).
    expect(t.s().timers.groups.herb.enabled).toBe(false);
    click(t.host.querySelector('[aria-label="Show Herblores"]'));
    expect(t.s().timers.groups.herb.enabled).toBe(true);
    click(t.host.querySelector('[aria-label="Show Herblores"]'));
    expect(t.s().timers.groups.herb.enabled).toBe(false);
    click(t.host.querySelector('[aria-label="Show Spells"]'));
    expect(t.s().timers.groups.spell.enabled).toBe(false);
    expect(t.host.querySelector('[data-group="spell"]')!.classList.contains('is-dim')).toBe(true);
    click(t.host.querySelector('.wc-cp-btn[aria-label^="Blinds colour"]'));
    click(t.host.querySelectorAll('.wc-cp-sw')[1]!);
    expect(t.s().timers.groups.blind.color).toMatch(/^#[0-9a-f]{6}$/);
    click(t.host.querySelector('.wc-cp-btn[aria-label^="Blinds colour"]'));
    click(t.host.querySelector('.wc-cp-auto'));
    expect(t.s().timers.groups.blind.color).toBe('auto');
    seg('Blinds layout', 'grid');
    expect(t.s().timers.groups.blind.layout).toBe('grid');
  });

  it('Group: the Fight card toggle', () => {
    const t = mountWith(<GroupSettings />);
    expect(t.s().group.fight).toBe(false);
    click(t.host.querySelector('[aria-label="Fight card"]'));
    expect(t.s().group.fight).toBe(true);
  });

  it('Character: the height lock', () => {
    const t = mountWith(<CharacterSettings />);
    expect(t.s().character.height).toBe('auto');
    click(t.host.querySelector('[aria-label="Height"] [data-value="medium"]'));
    expect(t.s().character.height).toBe('medium');
    expect(t.s().character.fetchInfo).toBe(true);
  });

  it('Character: the repeat and the five event switches (stage 77 F1)', () => {
    const t = mountWith(<CharacterSettings />);
    expect(t.s().character.pollEvery).toBe(10);
    click(t.host.querySelector('[aria-label="Fetch every"] [data-value="60"]'));
    expect(t.s().character.pollEvery).toBe(60);
    for (const label of ['Mood changes', 'Position changes', 'Wear or remove', 'Affects start or end', 'Herblore started']) {
      expect(t.host.querySelector(`[aria-label="${label}"]`), label).not.toBeNull();
    }
    click(t.host.querySelector('[aria-label="Affects start or end"]'));
    expect(t.s().character.pollOn).toEqual({ mood: true, position: true, equipment: true, affects: false, herblore: true });
    click(t.host.querySelector('[aria-label="Affects start or end"]'));
    expect(t.s().character.pollOn.affects).toBe(true);
  });

  it('Character: the five stone switches (stage 77 F2a)', () => {
    const t = mountWith(<CharacterSettings />);
    expect(t.host.textContent).toContain('Stones');
    for (const label of ['Buffs', 'Debuffs', 'Herblores', 'Flags', 'Your sanctuary']) {
      expect(t.host.querySelector(`[aria-label="${label}"]`), label).not.toBeNull();
    }
    expect(t.host.textContent).toContain('Poisoned, blind, snared');
    click(t.host.querySelector('[aria-label="Herblores"]'));
    expect(t.s().character.stones).toEqual({ buffs: true, debuffs: true, herblores: false, flags: true, sanctuary: true, spells: 'auto' });
    click(t.host.querySelector('[aria-label="Herblores"]'));
    expect(t.s().character.stones.herblores).toBe(true);
  });

  it('Character: the Spells stones, Auto / Always / Off (stage 86)', () => {
    const t = mountWith(<CharacterSettings />);
    const seg = t.host.querySelector('[role="radiogroup"][aria-label="Spells"]')!;
    expect([...seg.querySelectorAll('[role=radio]')].map((b) => b.textContent)).toEqual(['Auto', 'Always', 'Off']);
    expect(t.host.textContent).toContain('Auto: while the Spells pane is closed');
    click(seg.querySelector('[data-value="always"]'));
    expect(t.s().character.stones.spells).toBe('always');
    click(t.host.querySelector('[aria-label="Spells"] [data-value="off"]'));
    expect(t.s().character.stones).toMatchObject({ spells: 'off', buffs: true });
  });

  it('Character: Fetch Stats and Lore from the game', () => {
    const t = mountWith(<CharacterSettings />);
    expect(t.s().character.fetchInfo).toBe(true);
    expect(t.host.textContent).toContain('wimpy at login');
    click(t.host.querySelector('[aria-label="Fetch Stats and Lore from the game"]'));
    expect(t.s().character.fetchInfo).toBe(false);
  });

  it('Group: Show players and NPC visibility', () => {
    const t = mountWith(<GroupSettings />);
    const p0 = t.s().group.showPlayers;
    click(t.host.querySelector('[aria-label="Show players"]'));
    expect(t.s().group.showPlayers).toBe(!p0);
    const seg = t.host.querySelector('[aria-label="NPC visibility"]')!;
    expect([...seg.querySelectorAll('[role=radio]')].map((b) => b.textContent)).toEqual(['Off', 'Labeled', 'All']);
    click(seg.querySelector('[data-value="all"]'));
    expect(t.s().group.npcMode).toBe('all');
    click(seg.querySelector('[data-value="off"]'));
    expect(t.s().group.npcMode).toBe('off');
  });

  it('a change made elsewhere shows', () => {
    const t = mountWith(<CommSettings />);
    act(() => setCommChannel(t.settings, 'yells', false));
    expect(t.host.querySelector('[data-channel="yells"]')!.classList.contains('is-off')).toBe(true);
  });
});

describe('pane options model', () => {
  it('channel rows and the timers choices', () => {
    const rows = commChannelRows({ tells: false });
    expect(rows).toHaveLength(10);
    expect(rows.find((r) => r.name === 'tells')!.on).toBe(false);
    expect(rows.every((r) => r.color.startsWith('#'))).toBe(true);
    expect(TIMER_COLS_CHOICES).toEqual(['auto', 1, 2, 3, 4, 5, 6]);
    expect(TIMER_WARN_OPTIONS.map((o) => o.label)).toEqual(['10s', '20s', '30s', '60s']);
    expect(warnAtOf('30')).toBe(30);
    expect(warnAtOf('x')).toBe(20);
  });
});
