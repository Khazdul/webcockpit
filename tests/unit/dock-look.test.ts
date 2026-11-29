// @vitest-environment happy-dom
// The dock look (stage 82 part A2, ADR 0178): the settings value and its
// migration to version 10, the `paneLook` resolver (docked: the dock's
// look; floating: the pane's own, untouched) and the shell's docked flag.
import { describe, expect, it } from 'vitest';
import { PANE_COLORS } from '../../src/layout/types';
import { createPaneContext } from '../../src/panes/context';
import { PaneShell } from '../../src/panes/pane';
import { REPLAY_SETTINGS_KEYS } from '../../src/share/replay-settings';
import { VIEW_KEYS } from '../../src/player/fit';
import { SettingsStore, migrateDockLook, migrateSettings } from '../../src/settings';
import { DEFAULT_DOCK_LOOK, DOCK_BACKGROUNDS, DOCK_THEMES, SETTINGS_VERSION, defaultSettings, paneLook, phoneDefaultSettings } from '../../src/settings/types';

describe('the dock look setting', () => {
  it('defaults to Iron, Plain, border on, glass for every user, the phone too', () => {
    expect(DEFAULT_DOCK_LOOK).toEqual({ theme: 'iron', color: 'black', border: true, background: 'glass' });
    expect(defaultSettings().dockLook).toEqual(DEFAULT_DOCK_LOOK);
    expect(phoneDefaultSettings().dockLook).toEqual(DEFAULT_DOCK_LOOK);
    expect(PANE_COLORS[0]).toBe('black');
    expect(DOCK_THEMES).toEqual(['iron', 'braid', 'light']);
    expect(DOCK_BACKGROUNDS).toEqual(['themed', 'glass', 'clear']);
  });

  it('is settings version 10', () => {
    expect(SETTINGS_VERSION).toBeGreaterThanOrEqual(10);
    expect(migrateSettings({ version: 9 }).version).toBe(SETTINGS_VERSION);
  });

  it('absent or garbage gives the defaults', () => {
    for (const raw of [undefined, null, 3, 'iron', [], [1, 2], {}]) expect(migrateDockLook(raw)).toEqual(DEFAULT_DOCK_LOOK);
    expect(migrateSettings(undefined).dockLook).toEqual(DEFAULT_DOCK_LOOK);
    expect(migrateSettings({ dockLook: 'x' }).dockLook).toEqual(DEFAULT_DOCK_LOOK);
  });

  it('checks each field by itself and keeps the valid ones', () => {
    expect(migrateDockLook({ theme: 'braid', color: 'nope', border: 0, background: 'clear' })).toEqual({ theme: 'braid', color: 'black', border: true, background: 'clear' });
    expect(migrateDockLook({ color: 'orange' })).toEqual({ ...DEFAULT_DOCK_LOOK, color: 'orange' });
    expect(migrateDockLook({ border: false, extra: 1 })).toEqual({ ...DEFAULT_DOCK_LOOK, border: false });
    const all = { theme: 'light', color: 'purple', border: false, background: 'themed' };
    expect(migrateDockLook(all)).toEqual(all);
    // Stable.
    expect(migrateDockLook(migrateDockLook(all))).toEqual(all);
  });

  it('a version-9 record with coloured, clear or borderless panes still gets the defaults (nothing seeded from them)', () => {
    const v9 = {
      version: 9,
      panes: {
        group: { on: true, color: 'red', border: false, glass: false },
        comm: { on: true, color: 'blue', border: true, glass: true },
        timers: { on: true, color: 'red', border: true, glass: false },
      },
    };
    const s = migrateSettings(v9);
    expect(s.dockLook).toEqual(DEFAULT_DOCK_LOOK);
    // The panes keep their own look (they apply again when floating).
    expect(s.panes.group).toEqual({ on: true, color: 'red', border: false, glass: false });
    expect(s.panes.comm.color).toBe('blue');
  });

  it('survives the store', async () => {
    const st = new SettingsStore({ factory: null, storage: null, win: null });
    await st.load();
    st.update({ dockLook: { color: 'green', background: 'themed' } });
    expect(st.get().dockLook).toEqual({ theme: 'iron', color: 'green', border: true, background: 'themed' });
    expect(migrateSettings(JSON.parse(JSON.stringify(st.get()))).dockLook).toEqual(st.get().dockLook);
  });

  it('is in a VIEW record and in a replay payload', () => {
    expect(VIEW_KEYS).toContain('dockLook');
    expect(REPLAY_SETTINGS_KEYS).toContain('dockLook');
  });
});

describe('paneLook', () => {
  const settings = () => {
    const s = defaultSettings();
    s.panes.group = { on: true, color: 'red', border: false, glass: false };
    s.dockLook = { theme: 'iron', color: 'blue', border: true, background: 'glass' };
    return s;
  };

  it('floating: the pane’s own stored colour, glass and border', () => {
    expect(paneLook(settings(), 'group', false)).toEqual({ color: 'red', glass: false, border: false });
    // A script pane without an entry: the script pane defaults.
    expect(paneLook(settings(), 'a/b', false)).toEqual({ color: 'black', glass: true, border: true });
  });

  it('docked: the dock’s colour and border, glass unless the dock is clear', () => {
    const s = settings();
    expect(paneLook(s, 'group', true)).toEqual({ color: 'blue', glass: true, border: true });
    expect(paneLook(s, 'a/b', true)).toEqual({ color: 'blue', glass: true, border: true });
    s.dockLook = { ...s.dockLook, background: 'themed', border: false };
    expect(paneLook(s, 'group', true)).toEqual({ color: 'blue', glass: true, border: false });
    s.dockLook = { ...s.dockLook, background: 'clear' };
    expect(paneLook(s, 'group', true).glass).toBe(false);
  });

  it('changes nothing stored', () => {
    const s = settings();
    const before = JSON.stringify(s);
    paneLook(s, 'group', true);
    paneLook(s, 'group', false);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('PaneShell.docked', () => {
  function rig() {
    const frames: (() => void)[] = [];
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    settings.update((d) => {
      d.panes.ui = { ...d.panes.ui, color: 'red', glass: false };
      d.dockLook = { theme: 'iron', color: 'blue', border: true, background: 'glass' };
    });
    const ctx = createPaneContext({ doc: document, settings, requestFrame: (cb) => frames.push(cb) });
    let renders = 0;
    class Probe extends PaneShell {
      protected override render(): void {
        renders++;
      }
    }
    // UI renders while not playing (it does not blank).
    const p = new Probe(ctx, 'ui');
    p.place({ rect: { x: 0, y: 0, w: 20, h: 10 }, content: { x: 1, y: 1, w: 18, h: 8 }, framed: true }, { w: 8, h: 16 });
    const flush = (): void => {
      while (frames.length) frames.shift()!();
    };
    flush();
    renders = 0;
    return { p, settings, flush, renders: () => renders };
  }

  it('is false until set; setting it draws the pane in the dock look and back, and tells the listeners', () => {
    const { p, settings, flush, renders } = rig();
    p.applyTheme(settings.get());
    flush();
    const r0 = renders();
    expect(p.docked).toBe(false);
    expect(p.el.hasAttribute('data-clear')).toBe(true);
    const seen: boolean[] = [];
    const off = p.onDocked((d) => seen.push(d));
    p.setDocked(true);
    expect(p.docked).toBe(true);
    // The dock's blue glass, not the pane's clear red.
    expect(p.el.hasAttribute('data-clear')).toBe(false);
    const docked = p.el.style.getPropertyValue('--pane-bg');
    flush();
    expect(renders()).toBe(r0 + 1);
    // The same value again: nothing.
    p.setDocked(true);
    flush();
    expect(renders()).toBe(r0 + 1);
    expect(seen).toEqual([true]);
    p.setDocked(false);
    expect(p.el.hasAttribute('data-clear')).toBe(true);
    expect(p.el.style.getPropertyValue('--pane-bg')).not.toBe(docked);
    flush();
    expect(renders()).toBe(r0 + 2);
    expect(seen).toEqual([true, false]);
    off();
    p.setDocked(true);
    expect(seen).toEqual([true, false]);
    // The stored look is untouched.
    expect(settings.get().panes.ui).toMatchObject({ color: 'red', glass: false });
  });

  it('a dock look change re-renders a docked pane only', () => {
    const { p, settings, flush, renders } = rig();
    p.applyTheme(settings.get());
    flush();
    const r0 = renders();
    settings.update((d) => void (d.dockLook.theme = 'light'));
    p.applyTheme(settings.get());
    flush();
    expect(renders()).toBe(r0);
    p.setDocked(true);
    flush();
    const r1 = renders();
    // Even a change that leaves the colours alone (the theme, the border).
    settings.update((d) => void (d.dockLook.border = false));
    p.applyTheme(settings.get());
    flush();
    expect(renders()).toBe(r1 + 1);
  });
});
