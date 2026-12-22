// The docks' sheets in every theme, without a window.

import { expect, it } from 'vitest';
import { allocate } from '../../src/layout/allocate';
import { SettingsStore } from '../../src/settings/store';
import type { DockLook } from '../../src/settings/types';
import { drawDocks, headSheet, hotSheets } from '../core/ui/dock';

Object.assign(globalThis, { host: { measure: (_f: string, _b: boolean, _i: boolean, size: number, track: number, t: string) => t.length * (size * 0.6 + track) } });

const cell = { w: 10, h: 18, dpr: 2 };
const drawn = (look: Partial<DockLook>, right = 50) => {
  const store = new SettingsStore({ win: null });
  store.update((d) => {
    d.dockLook = { ...d.dockLook, background: 'themed', border: true, ...look };
    d.layout.docks.right.tracks = [{ size: right, items: [{ id: 'group', desired: 80 }, { id: 'comm', desired: 80 }] }];
  });
  const s = store.get();
  const r = allocate({ layout: s.layout, panes: s.panes, present: new Set(['group', 'comm']), cols: 170, rows: 58, barCells: 12 });
  return { s, r, ...drawDocks(r, s, cell, 1700, 1044) };
};
const texts = (d: ReturnType<typeof drawn>, key: RegExp): string[] => d.sheets.filter((q) => key.test(q.key)).map((q) => q.svg.toString());

it('draws a theme with its edge, and without', () => {
  for (const theme of ['iron', 'braid', 'light'] as const) {
    const [on, off, clear] = [drawn({ theme }), drawn({ theme, border: false }), drawn({ theme, background: 'clear' })];
    expect(texts(on, /^right$/)).toHaveLength(1);
    expect(on.patches.length + texts(on, /^pin/).length).toBeGreaterThan(3);
    expect(off.patches).toEqual([]);
    expect(texts(off, /^pin/)).toEqual([]);
    expect(texts(off, /^right$/)).toHaveLength(1);
    expect(texts(clear, /^right/)).toEqual([]);
    for (const q of [...on.sheets, ...clear.sheets]) expect(q.svg.toString()).not.toMatch(/NaN|undefined/);
    const head = (hot: boolean) => headSheet({ title: 'Comm', w: 500, hot, until: hot ? 400 : null }, on.s, cell).svg.toString();
    expect(head(true)).not.toBe(head(false));
    expect(head(true)).not.toMatch(/NaN|undefined/);
  }
});

it('takes the braid and the leather from the web client’s style sheets', () => {
  const d = drawn({ theme: 'braid' });
  expect(texts(d, /^pin-strip/)[0]).toContain('feDisplacementMap');
  expect(texts(d, /grain$/)[0]).toContain('feTurbulence');
});

it('does not draw an edge again that only moves', () => {
  for (const theme of ['iron', 'braid', 'light'] as const) expect(texts(drawn({ theme }, 50), /^pin/)).toEqual(texts(drawn({ theme }, 60), /^pin/));
});

it('lights the edge a drag would take', () => {
  const d = drawn({ theme: 'iron' });
  const line = hotSheets({ dock: 'right' }, d.r, d.s, cell, 1700, 1044);
  expect(line.length).toBeGreaterThan(0);
  expect(line.every((q) => q.key.startsWith('pin-'))).toBe(true);
  expect(hotSheets({ dock: 'left' }, d.r, d.s, cell, 1700, 1044)).toEqual([]);
});
