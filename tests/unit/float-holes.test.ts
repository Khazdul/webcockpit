// @vitest-environment happy-dom
// Holes under floating panes (src/layout/float-holes.ts; ADR 0091 item 57,
// ADR 0095 round 1, ADR 0185): glass floats with weather on cut the panes
// and docks under them; nothing cuts the game text or the input line.
import { describe, expect, it } from 'vitest';
import { floatHoles } from '../../src/layout/float-holes';

type Box = { x: number; y: number; w: number; h: number };

/** A cockpit with the game pane, the input line, a docked pane and floats, each at `box` (stubbed rects). */
function rig(floats: { box: Box; clear?: boolean; z?: number }[]) {
  const root = document.createElement('div');
  const place = (el: HTMLElement, b: Box) => {
    el.getBoundingClientRect = () => ({ left: b.x, top: b.y, width: b.w, height: b.h, right: b.x + b.w, bottom: b.y + b.h, x: b.x, y: b.y, toJSON() {} }) as DOMRect;
  };
  place(root, { x: 0, y: 0, w: 1000, h: 800 });
  const add = (cls: string, b: Box): HTMLElement => {
    const el = document.createElement('div');
    el.className = cls;
    place(el, b);
    root.append(el);
    return el;
  };
  const game = add('wc-game', { x: 0, y: 0, w: 600, h: 780 });
  const input = add('wc-input-slot', { x: 0, y: 780, w: 600, h: 20 });
  const docked = add('wc-pane wc-pane-comm', { x: 600, y: 0, w: 400, h: 800 });
  const fl = floats.map((f, i) => {
    const el = add('wc-pane wc-pane-f' + i, f.box);
    el.setAttribute('data-floating', '');
    el.style.zIndex = String(10 + (f.z ?? i));
    if (f.clear) el.setAttribute('data-clear', '');
    return el;
  });
  return { root, game, input, docked, fl, holes: floatHoles(root) };
}

const clip = (el: HTMLElement) => el.style.getPropertyValue('clip-path');

describe('floatHoles', () => {
  it('weather off: no float cuts anything, nothing is see-through', () => {
    for (const clear of [false, true]) {
      const t = rig([{ box: { x: 500, y: 700, w: 200, h: 100 }, clear }]);
      t.holes.sync();
      expect([clip(t.game), clip(t.input), clip(t.docked)]).toEqual(['', '', '']);
      expect(t.docked.hasAttribute('data-weather-under')).toBe(false);
      expect(t.fl[0]!.hasAttribute('data-weather-see')).toBe(false);
    }
  });

  it('weather on: a glass float cuts the panes below it, never the game text or the input line; every float is see-through', () => {
    const t = rig([
      { box: { x: 550, y: 100, w: 100, h: 100 } },
      { box: { x: 550, y: 300, w: 100, h: 100 }, clear: true },
      { box: { x: 500, y: 700, w: 200, h: 100 } },
    ]);
    t.root.setAttribute('data-weather', '');
    t.holes.sync();
    expect([clip(t.game), clip(t.input)]).toEqual(['', '']);
    expect(clip(t.docked)).toContain('M-50 100H');
    expect(clip(t.docked)).not.toContain('300H');
    expect(t.docked.hasAttribute('data-weather-under')).toBe(true);
    expect(t.fl.map((f) => f.hasAttribute('data-weather-see'))).toEqual([true, true, true]);

    // Weather off again: no holes, nothing is see-through.
    t.root.removeAttribute('data-weather');
    t.holes.sync();
    expect(clip(t.docked)).toBe('');
    expect(t.docked.hasAttribute('data-weather-under')).toBe(false);
    expect(t.fl.map((f) => f.hasAttribute('data-weather-see'))).toEqual([false, false, false]);
  });

  it('a dock (ADR 0178) is cut as a pane: by a glass float with weather on, marked `data-weather-under`, not by a clear one', () => {
    const t = rig([
      { box: { x: 650, y: 100, w: 100, h: 100 } },
      { box: { x: 650, y: 300, w: 100, h: 100 }, clear: true },
    ]);
    const dock = document.createElement('div');
    dock.className = 'wc-dock';
    dock.getBoundingClientRect = () => ({ left: 600, top: 0, width: 400, height: 800, right: 1000, bottom: 800, x: 600, y: 0, toJSON() {} }) as DOMRect;
    t.input.after(dock);
    t.root.setAttribute('data-weather', '');
    t.holes.sync();
    expect(clip(dock)).toContain('M50 100H');
    expect(clip(dock)).not.toContain('300H');
    expect(dock.hasAttribute('data-weather-under')).toBe(true);
    // Weather off: no glass float cuts, the clear one cuts no dock.
    t.root.removeAttribute('data-weather');
    t.holes.sync();
    expect(clip(dock)).toBe('');
    expect(dock.hasAttribute('data-weather-under')).toBe(false);
  });

  it('a clear float cuts no hole in a float below it; a glass float above a clear one does', () => {
    const t = rig([
      { box: { x: 100, y: 100, w: 200, h: 200 }, clear: true, z: 0 },
      { box: { x: 150, y: 150, w: 200, h: 200 }, z: 1 },
      { box: { x: 120, y: 120, w: 50, h: 50 }, clear: true, z: 2 },
    ]);
    t.root.setAttribute('data-weather', '');
    t.holes.sync();
    // The lowest (clear) gets the glass float's hole, not the top clear one's.
    expect(clip(t.fl[0]!)).toContain('M50 50H');
    expect(clip(t.fl[0]!)).not.toContain('M20 20H');
    expect(clip(t.fl[1]!)).toBe('');
  });
});
