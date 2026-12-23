import { describe, expect, it, vi } from 'vitest';
import { paneTheme } from '../../src/panes/pane-theme';
import type { SettingsStore } from '../../src/settings/store';
import { defaultSettings } from '../../src/settings/types';
import { TIMER_GROUPS, type TimerCell, type TimerGroup } from '../../src/timers/entry';
import { Scene } from '../core/scene';
import type { PaneEnv } from '../core/views/builtin';
import { TimersView } from '../core/views/timers';

// Whole letters, as the browser's and the app's.
vi.stubGlobal('host', { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, text: string) => [...text].length * (Math.round(size * 0.60205) + track) });

const cell = (group: TimerGroup, id: string, name: string, more: Partial<TimerCell> = {}): TimerCell => ({ id, name, group, startedAt: 0, expiresAt: 100_000, expected: 100_000, tracked: true, ...more });
function pane(cells: TimerCell[], cols = 58, rows = 24, change: (s: ReturnType<typeof defaultSettings>) => void = () => {}) {
  const st = structuredClone(defaultSettings());
  for (const g of TIMER_GROUPS) st.timers.groups[g].enabled = true;
  change(st);
  const calls: string[] = [];
  const herbs = Array.from({ length: 12 }, (_, i) => ({ key: `h${i}`, name: `Herb ${i}`, active: i === 1 }));
  const env = {
    game: { timers: {
      view: () => ({ cells: Object.fromEntries(TIMER_GROUPS.map((g) => [g, cells.filter((c) => c.group === g)])), herbs }),
      dropCharm: (id: string) => calls.push(`drop ${id}`), removeHerb: (k: string) => calls.push(`stop ${k}`), addHerb: (k: string) => calls.push(`add ${k}`),
    } },
    settings: { get: () => st } as unknown as SettingsStore,
    now: Date.now, send: () => {}, playing: () => true, wake: () => calls.push('wake'), changed: () => {},
  } as unknown as PaneEnv;
  const v = new TimersView(env);
  const draw = (over: string | null = null): Scene => {
    const s = new Scene({ w: 10, h: 18, dpr: 2 }, 'float', over);
    v.render(s, cols, rows, paneTheme(st, 'timers'));
    return s;
  };
  const press = (s: Scene, name: string): void => s.hots.filter((h) => h.name === name).at(-1)!.go!();
  return { v, draw, press, calls };
}
const at = (s: Scene, key: string) => {
  const q = s.sheets.find((x) => x.key === key)!;
  return q && { x: q.at!.x, y: q.at!.y };
};

describe('Timers', () => {
  // The numbers are the web's own, read from its page.
  it('stands where the web puts it', () => {
    const { draw } = pane([cell('herb', 'herb:a', 'Walking', { herbKey: 'a' }), cell('sanct', 'sanct:me', 'sanctuary'), cell('charm', 'charm:1', 'enslaved shadow', { expiresAt: null })]);
    const s = draw();
    expect(at(s, 'h:herb')).toEqual({ x: 4, y: 2 });
    expect(at(s, 'i:herb:a')).toEqual({ x: 4, y: 20 });
    expect(at(s, 'h:sanct')).toEqual({ x: 4, y: 50 });
    const row = s.hots.find((h) => h.name === 'i:charm:1')!;
    expect(row.w * 10).toBeCloseTo(190.61, 1);
    const add = s.hots.find((h) => h.name === 'add')!;
    expect([add.x * 10, add.w * 10]).toEqual([expect.closeTo(113.61, 1), expect.closeTo(22.45, 1)]);
  });
  it('a second paints only what looks otherwise', () => {
    vi.useFakeTimers({ now: 30_000 });
    const { draw } = pane([cell('blind', 'b', 'a warg'), cell('spell', 's', 'shield', { expiresAt: 1_000_000, expected: 2_000_000 })]);
    const a = draw();
    vi.setSystemTime(31_000);
    const b = draw();
    const same = (key: string): boolean => a.sheets.find((x) => x.key === key)!.svg === b.sheets.find((x) => x.key === key)!.svg;
    expect([same('i:b'), same('i:s'), same('h:blind')]).toEqual([false, true, true]);
    vi.useRealTimers();
  });
  it('the crosses remove, a row of itself does not', () => {
    const { draw, press, calls } = pane([cell('herb', 'herb:a', 'Walking', { herbKey: 'a' }), cell('charm', 'charm:1', 'troll')]);
    const s = draw();
    expect(s.hots.find((h) => h.name === 'i:charm:1')!.go).toBeUndefined();
    press(s, 'i:charm:1:x');
    press(s, 'i:herb:a:x');
    expect(calls.filter((c) => c !== 'wake')).toEqual(['drop charm:1', 'stop a']);
  });
  it('the + opens the herblores, a running one cannot be picked', () => {
    const { v, draw, press, calls } = pane([], 58, 8);
    press(draw(), 'add');
    const s = draw();
    expect(s.hots.filter((h) => h.name === 'm:h1').at(-1)!.go).toBeUndefined();
    // More than the pane has room for: the wheel moves the list.
    expect(s.hots.some((h) => h.name === 'm:h11')).toBe(false);
    v.onWheel(0, 40);
    press(draw(), 'm:h11');
    expect(calls).toContain('add h11');
    expect(draw().hots.some((h) => h.name === 'm:h1')).toBe(false);
  });
  it('the open list says so, and closes without a pick', () => {
    const { v, draw, press, calls } = pane([]);
    press(draw(), 'add');
    expect([v.listOpen, draw().hots.some((h) => h.name === 'm:h1')]).toEqual([true, true]);
    v.closeList();
    expect([v.listOpen, draw().hots.some((h) => h.name === 'm:h1')]).toEqual([false, false]);
    expect(calls.filter((c) => c !== 'wake')).toEqual([]);
  });
  it('a list that does not fit is counted, and scrolls by px', () => {
    const { v, draw, press } = pane(Array.from({ length: 9 }, (_, i) => cell('spell', `s${i}`, `a spell of some length ${i}`)), 30, 8);
    let s = draw();
    expect(at(s, 'more')).toEqual({ x: 0, y: 126 });
    expect(s.hots.every((h) => h.y >= 0 && h.y + h.h <= 8.001)).toBe(true);
    expect(v.onWheel(0, -1)).toBe(false);
    expect(v.onWheel(0, 100)).toBe(true);
    s = draw();
    expect(v.onWheel(0, 1)).toBe(false);
    press(s, 'more');
    expect(at(draw(), 'h:herb').y).toBe(2);
  });
  it('without headers only the herblores keep theirs', () => {
    const { draw } = pane([cell('spell', 's', 'shield')], 58, 24, (st) => void (st.timers.headers = false));
    expect(draw().sheets.map((x) => x.key)).toEqual(['h:herb', 'i:s']);
  });
});
