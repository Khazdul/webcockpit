// @vitest-environment happy-dom
// Holes under floating panes (src/layout/float-holes.ts; ADR 0091 item 57,
// ADR 0095 round 1): glass floats with weather on, clear floats always but
// only in the game text and the input line.
import { describe, expect, it } from 'vitest';
import { floatHoles, geckoEngine } from '../../src/layout/float-holes';

type Box = { x: number; y: number; w: number; h: number };

/** A cockpit with the game pane, the input line, a docked pane and floats, each at `box` (stubbed rects). */
function rig(floats: { box: Box; clear?: boolean; z?: number }[], veils = false) {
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
  return { root, game, input, docked, fl, holes: floatHoles(root, { veils }) };
}

const clip = (el: HTMLElement) => el.style.getPropertyValue('clip-path');

describe('floatHoles', () => {
  it('weather off: a glass float cuts nothing; a clear one cuts the game text and the input line only', () => {
    const glass = rig([{ box: { x: 500, y: 700, w: 200, h: 100 } }]);
    glass.holes.sync();
    expect([clip(glass.game), clip(glass.input), clip(glass.docked)]).toEqual(['', '', '']);
    expect(glass.fl[0]!.hasAttribute('data-weather-see')).toBe(false);

    const clear = rig([{ box: { x: 500, y: 700, w: 200, h: 100 }, clear: true }]);
    clear.holes.sync();
    expect(clip(clear.game)).toBe('path(evenodd, "M-64 -64H664V844H-64ZM500 700H664V800H500Z")');
    expect(clip(clear.input)).toBe('path(evenodd, "M-64 -64H664V84H-64ZM500 -64H664V20H500Z")');
    // The docked pane under it shows through: no hole, no glass change.
    expect(clip(clear.docked)).toBe('');
    expect(clear.docked.hasAttribute('data-weather-under')).toBe(false);
  });

  it('weather on: a glass float cuts the game, the input and the panes below it, and is see-through; a clear one only the text', () => {
    const t = rig([
      { box: { x: 550, y: 100, w: 100, h: 100 } },
      { box: { x: 550, y: 300, w: 100, h: 100 }, clear: true },
    ]);
    t.root.setAttribute('data-weather', '');
    t.holes.sync();
    expect(clip(t.game)).toContain('M550 100H');
    expect(clip(t.game)).toContain('M550 300H');
    expect(clip(t.docked)).toContain('M-50 100H');
    expect(clip(t.docked)).not.toContain('300H');
    expect(t.docked.hasAttribute('data-weather-under')).toBe(true);
    expect(t.fl.map((f) => f.hasAttribute('data-weather-see'))).toEqual([true, true]);

    // Weather off again: only the clear float's holes stay, nothing is see-through.
    t.root.removeAttribute('data-weather');
    t.holes.sync();
    expect(clip(t.game)).not.toContain('M550 100H');
    expect(clip(t.game)).toContain('M550 300H');
    expect(clip(t.docked)).toBe('');
    expect(t.docked.hasAttribute('data-weather-under')).toBe(false);
    expect(t.fl.map((f) => f.hasAttribute('data-weather-see'))).toEqual([false, false]);
  });

  it('a dock (ADR 0178) is cut as a pane: by a glass float with weather on, marked `data-weather-under`, not by a clear one; no text hole counted', () => {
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
    // Only the game text has a hole from the clear one (it lies over the dock alone here).
    expect(t.holes.textHoles).toBe(false);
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

  it('veils (Firefox, slow compositor): no hole in the game text or the input line; a veil per float right after them, below the panes', () => {
    const t = rig(
      [
        { box: { x: 550, y: 100, w: 100, h: 100 } },
        { box: { x: 100, y: 300, w: 200, h: 100 }, clear: true },
      ],
      true,
    );
    t.root.setAttribute('data-weather', '');
    t.holes.sync();
    expect([clip(t.game), clip(t.input)]).toEqual(['', '']);
    expect(t.holes.textHoles).toBe(false);
    // The panes still get theirs.
    expect(clip(t.docked)).toContain('M-50 100H');
    const veils = [...t.root.querySelectorAll<HTMLElement>(':scope > .wc-float-veil')];
    expect(veils).toHaveLength(2);
    expect(t.input.nextElementSibling).toBe(veils[0]);
    expect(veils[0]!.nextElementSibling).toBe(veils[1]);
    expect(veils.map((v) => [v.style.left, v.style.top, v.style.width, v.style.height])).toEqual([
      ['550px', '100px', '100px', '100px'],
      ['100px', '300px', '200px', '100px'],
    ]);
    expect(veils[0]!.getAttribute('aria-hidden')).toBe('true');

    // Weather off: the glass float needs none; the clear one keeps its veil.
    t.root.removeAttribute('data-weather');
    t.holes.sync();
    const left = [...t.root.querySelectorAll<HTMLElement>(':scope > .wc-float-veil')];
    expect(left).toHaveLength(1);
    expect(left[0]!.style.left).toBe('100px');
    expect(clip(t.game)).toBe('');

    t.holes.clear();
    expect(t.root.querySelectorAll('.wc-float-veil')).toHaveLength(0);
  });

  it('switches from holes to veils at the next sync; textHoles says which', () => {
    const t = rig([{ box: { x: 500, y: 700, w: 200, h: 100 }, clear: true }]);
    t.holes.sync();
    expect(t.holes.textHoles).toBe(true);
    expect(clip(t.game)).not.toBe('');
    t.holes.setVeils(true);
    t.holes.sync();
    expect(t.holes.textHoles).toBe(false);
    expect([clip(t.game), clip(t.input)]).toEqual(['', '']);
    expect(t.root.querySelectorAll('.wc-float-veil')).toHaveLength(1);
  });

  it('knows Firefox by its engine', () => {
    expect(geckoEngine('Mozilla/5.0 (X11; Linux x86_64; rv:155.0) Gecko/20100101 Firefox/155.0')).toBe(true);
    expect(geckoEngine('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36')).toBe(false);
  });
});
