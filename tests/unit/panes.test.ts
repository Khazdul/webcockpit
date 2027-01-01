// @vitest-environment happy-dom
import { legacySettings } from './legacy-defaults';
import { describe, expect, it } from 'vitest';
import { Cockpit } from '../../src/layout/cockpit';
import { BRACKET, HOOD_MIN_COL, HOOD_PAD, HOOD_R, TITLE_TRACK, fitTitle, frameArm, frameGeometry, frameHolePath, frameInset, framePlate, frameRimPath, frameSeams, frameThickness, hoodRoom, titlePx } from '../../src/panes/frame';
import { estimateTitleWidth, titleWidth } from '../../src/panes/title-font';
import { Bus } from '../../src/core/bus';
import type { ConnState } from '../../src/core/types';
import { createPaneContext, lazyDb } from '../../src/panes/context';
import { PaneShell } from '../../src/panes/pane';
import { SettingsStore } from '../../src/settings';
import { setDeviceForTest } from '../../src/core/device';
import { barCells } from '../../src/menubar/menubar';
import { floatPane, movePane, moveToNewTrack, setTrackSize, splitPane } from '../../src/layout/model';
import { type LayoutModel, isSplit } from '../../src/layout/types';

describe('frame', () => {
  it('puts an equal-thickness band the same inset from every edge, the cell height over BAND_DIV thick', () => {
    expect(frameGeometry({ x: 0, y: 0, w: 90, h: 85 }, 9, 17)).toEqual({ t: 5, l: 2, r: 2, top: 2, b: 2 });
    expect(frameGeometry({ x: 0, y: 0, w: 140, h: 280 }, 14, 28)).toEqual({ t: 8, l: 3, r: 3, top: 3, b: 3 });
    expect(frameGeometry({ x: 0, y: 0, w: 70, h: 120 }, 7, 12, 2)).toEqual({ t: 3.5, l: 1.5, r: 1.5, top: 1.5, b: 1.5 });
    // The default cell (Hack 17: 10 × 19): a 5 px band (ADR 0123), 2 px in from the edges (4 px between two frames).
    expect(frameThickness(19)).toBe(5);
    expect(frameThickness(19, 2)).toBe(11);
    expect(frameInset(10, 19)).toBeCloseTo(2.22, 2);
    expect(frameGeometry({ x: 400, y: 209, w: 200, h: 209 }, 10, 19)).toEqual({ t: 5, l: 2, r: 2, top: 2, b: 2 });
    // At least 1 px between the band and the content cells.
    for (const [w, h] of [[9, 17], [10, 19], [7.2, 14], [6, 10], [12, 24]] as const) expect(frameInset(w, h) + frameThickness(h) / 1).toBeLessThanOrEqual(w - 1 + 1e-9);
    // The corner brackets' arms: BRACKET bands, whole device px.
    expect(frameArm({ t: 5, l: 2, r: 2, top: 2, b: 2 })).toBe(13);
    expect(frameArm({ t: 5.5, l: 2, r: 2, top: 2, b: 2 }, 2)).toBe(14.5);
    expect(frameArm({ t: 4.8, l: 2, r: 2, top: 2, b: 2 }, 1.25) * 1.25 % 1).toBe(0);
  });

  it('snaps every edge of the band to a whole device pixel of the page, at any position and ratio', () => {
    for (const dpr of [1, 1.25, 1.5, 1.75, 2, 3]) {
      for (const [cw, chh] of [
        [9.03125, 17],
        [8.8, 17.6],
        [7.2, 14],
      ] as const) {
        for (const [col, row, w, h] of [
          [0, 0, 33, 11],
          [67, 12, 33, 20],
          [101, 3, 7, 5],
        ] as const) {
          const box = { x: 3 + col * cw, y: 0.6 + row * chh, w: w * cw, h: h * chh };
          const g = frameGeometry(box, cw, chh, dpr);
          const whole = (v: number): void => expect(Math.abs(v * dpr - Math.round(v * dpr))).toBeLessThan(1e-3);
          whole(g.t);
          whole(box.x + g.l);
          whole(box.x + box.w - g.r);
          whole(box.y + g.top);
          whole(box.y + box.h - g.b);
          // Inside the outer cells, the same inset on every side (within the snapping).
          const i = frameInset(cw, chh, dpr);
          for (const [ins, cell] of [
            [g.l, cw],
            [g.r, cw],
            [g.top, chh],
            [g.b, chh],
          ] as const) {
            expect(ins).toBeGreaterThanOrEqual(0);
            expect(ins + g.t).toBeLessThanOrEqual(cell);
            expect(Math.abs(ins - i)).toBeLessThanOrEqual(0.5 / dpr + 1e-9);
          }
        }
      }
    }
  });
});

describe('frame hood', () => {
  it('centres the hood on the frame, the label plus HOOD_PAD cells either side, every edge on a device pixel', () => {
    for (const dpr of [1, 1.25, 1.5, 2]) {
      for (const [cw, chh] of [
        [10, 19],
        [9.03125, 17],
        [7.2, 14],
      ] as const) {
        for (const col of [40, 41, 7]) {
          for (const textW of [61.37, 40, 23.5]) {
            const box = { x: 3 + col * cw, y: 0.6 + 7 * chh, w: 33 * cw, h: 12 * chh };
            const g = frameGeometry(box, cw, chh, dpr);
            const p = framePlate(box, g, cw, chh, textW, dpr)!;
            expect(p).not.toBeNull();
            const whole = (v: number): void => expect(Math.abs(v * dpr - Math.round(v * dpr))).toBeLessThan(1e-3);
            const fx = box.x + g.l, fy = box.y + g.top, fw = box.w - g.l - g.r;
            whole(fx + p.x0);
            whole(fx + p.x1);
            whole(fy + p.y0);
            whole(fy + p.y1);
            whole(p.r);
            // Centred: the same space either side, to the device px.
            expect(Math.abs(p.x0 - (fw - p.x1))).toBeLessThan(1e-3);
            // As wide as the label and its padding, at most two device px more (rounding up, then even).
            const want = textW + 2 * HOOD_PAD * cw;
            expect(p.x1 - p.x0).toBeGreaterThanOrEqual(want - 1e-6);
            expect(p.x1 - p.x0).toBeLessThan(want + 2 / dpr + 1e-6);
            // From the frame's top edge, hanging below the band, clear of the first content row.
            expect(p.y0).toBe(0);
            expect(p.y1).toBeGreaterThan(g.t + p.r);
            expect(g.top + p.y1).toBeLessThan(chh);
            // Its lower corners rounded, the straight sides at least a device px below the band.
            expect(p.r).toBeGreaterThan(0);
            expect(p.r).toBeLessThanOrEqual(HOOD_R + 0.5 / dpr);
            // Clear of the corner brackets.
            expect(p.x0).toBeGreaterThan(BRACKET * g.t);
          }
        }
      }
    }
  });

  it('moves the hood left of the hover buttons when they would reach it, down to the fourth cell (ADR 0123 "Hood position")', () => {
    for (const dpr of [1, 1.25, 2]) {
      for (const [cw, chh] of [
        [10, 19],
        [9.03125, 17],
      ] as const) {
        for (const col of [40, 41, 7]) {
          const textW = 50.3;
          const whole = (v: number): void => expect(Math.abs(v * dpr - Math.round(v * dpr))).toBeLessThan(1e-3);
          const at = (cells: number, clear: number, wide = false) => {
            const box = { x: 3 + col * cw, y: 0.6 + 7 * chh, w: cells * cw, h: 12 * chh };
            const g = frameGeometry(box, cw, chh, dpr);
            const tw = wide ? hoodRoom(box, g, cw) : textW;
            const c = framePlate(box, g, cw, chh, tw, dpr)!;
            const p = framePlate(box, g, cw, chh, tw, dpr, clear)!;
            expect(c).not.toBeNull();
            expect(p).not.toBeNull();
            const fx = box.x + g.l, fw = box.w - g.l - g.r;
            for (const v of [p.x0, p.x1]) whole(fx + v);
            // The same hood, only moved: width, depth and corners.
            expect(p.x1 - p.x0).toBeCloseTo(c.x1 - c.x0, 3);
            expect([p.y0, p.y1, p.r]).toEqual([c.y0, c.y1, c.r]);
            // Never right of centre.
            expect(p.x0).toBeLessThanOrEqual(c.x0 + 1e-6);
            return { box, g, c, p, fw };
          };
          // Room enough: centred, as without buttons.
          {
            const { c, p, fw } = at(40, 40 * cw - 12 * cw);
            expect(p).toEqual(c);
            expect(Math.abs(p.x0 - (fw - p.x1))).toBeLessThan(1e-3);
          }
          // 25 cells, the four buttons and the cross in the last twelve: moved left just enough, its right
          // edge on the device px at or before where they begin.
          {
            const clear = 25 * cw - 12 * cw;
            const { g, c, p } = at(25, clear);
            expect(p.x0).toBeLessThan(c.x0);
            expect(g.l + p.x1).toBeLessThanOrEqual(clear + 1e-6);
            expect(g.l + p.x1).toBeGreaterThan(clear - 1 / dpr - 1e-6);
            expect(g.l + p.x0).toBeGreaterThan(HOOD_MIN_COL * cw);
          }
          // 18 cells: they would reach it even at its leftmost; it stops at the fourth cell, clear of the bracket.
          {
            const clear = 18 * cw - 12 * cw;
            const { g, p } = at(18, clear);
            expect(g.l + p.x1).toBeGreaterThan(clear);
            expect(Math.abs(g.l + p.x0 - HOOD_MIN_COL * cw)).toBeLessThanOrEqual(0.5 / dpr + 1e-6);
            expect(p.x0).toBeGreaterThan(BRACKET * g.t + cw - 1e-6);
          }
          // A hood so wide on its pane that, centred, it begins left of the fourth cell: it stays centred.
          {
            const { g, c, p } = at(14, 0, true);
            expect(g.l + c.x0).toBeLessThan(HOOD_MIN_COL * cw);
            expect(p).toEqual(c);
          }
        }
      }
    }
  });

  it('has no hood without a label or room for one; the label is shortened to fit', () => {
    const box = { x: 0, y: 0, w: 300, h: 85 };
    const g = frameGeometry(box, 10, 19);
    expect(framePlate(box, g, 10, 19, 0)).toBeNull();
    const room = hoodRoom(box, g, 10);
    // 296 px of frame less two brackets (13) and a cell each, and the hood's padding.
    expect(room).toBeCloseTo(296 - 2 * (13 + 10) - 2 * HOOD_PAD * 10, 6);
    expect(framePlate(box, g, 10, 19, room)).not.toBeNull();
    expect(framePlate(box, g, 10, 19, room + 0.5)).toBeNull();
    // A narrow pane has no room: no hood.
    const narrow = { x: 0, y: 0, w: 70, h: 85 };
    expect(hoodRoom(narrow, frameGeometry(narrow, 10, 19), 10)).toBe(0);
    // fitTitle: whole when it fits, else shortened with an ellipsis, never under two letters.
    const m = (s: string): number => [...s].length * 10;
    expect(fitTitle(' Character ', 100, m)).toBe('Character');
    expect(fitTitle('Character', 60, m)).toBe('Chara…');
    expect(fitTitle('Character', 30, m)).toBe('Ch…');
    expect(fitTitle('Character', 29, m)).toBe('');
    expect(fitTitle('', 100, m)).toBe('');
    expect(fitTitle('UI', 0, m)).toBe('');
  });

  it('cuts the hood out of the hole; the band is the outer edge and the hole', () => {
    const p = { x0: 24, x1: 63, y0: 0, y1: 15, r: 6 };
    expect(frameHolePath(86, 81, 5, null)).toBe('M5 5H81V76H5Z');
    expect(frameHolePath(86, 81, 5, p)).toBe('M5 5H24V9A6 6 0 0 0 30 15H57A6 6 0 0 0 63 9V5H81V76H5Z');
    expect(frameHolePath(86, 81, 5, null, -5, -5)).toBe('M0 0H76V71H0Z');
    expect(frameRimPath(86, 81, 5, null)).toBe('M3 0H83A3 3 0 0 1 86 3V78A3 3 0 0 1 83 81H3A3 3 0 0 1 0 78V3A3 3 0 0 1 3 0ZM5 5H81V76H5Z');
    // A hood shallower than its radius: the corners take what there is.
    expect(frameHolePath(86, 81, 5, { ...p, y1: 9 })).toBe('M5 5H24V5A4 4 0 0 0 28 9H59A4 4 0 0 0 63 5V5H81V76H5Z');
    // The seam: dark left, top and all round the hood; light right and bottom.
    const s = frameSeams(86, 81, 5, p);
    expect(s.dark).toBe('M5 76V5H24V9A6 6 0 0 0 30 15H57A6 6 0 0 0 63 9V5H81');
    expect(s.light).toBe('M81 5V76H5');
  });

  it('measures the title in its own font (an estimate until the face loads)', () => {
    expect(titlePx(19)).toBe(11.75);
    expect(titlePx(17)).toBe(10.5);
    expect(estimateTitleWidth('', 12)).toBe(0);
    expect(estimateTitleWidth('Comm', 10)).toBeCloseTo(10 * (4 * 0.66 + 3 * TITLE_TRACK), 6);
    // happy-dom loads no face: the estimate.
    expect(titleWidth(document, 'Comm', 10)).toBeCloseTo(estimateTitleWidth('Comm', 10), 6);
  });
});

describe('PaneShell', () => {
  it('places itself in cells, draws the frame and reports its inner size', () => {
    const p = new PaneShell(createPaneContext({ doc: document }), 'comm');
    const sizes: [number, number][] = [];
    p.onResize((c, r) => sizes.push([c, r]));
    const rect = { x: 2, y: 3, w: 20, h: 5 };
    p.place({ rect, content: { x: 3, y: 4, w: 18, h: 3 }, framed: true }, { w: 9, h: 17 });
    expect(p.el.hidden).toBe(false);
    expect(p.el.style.left).toBe('18px');
    expect(p.el.style.top).toBe('51px');
    expect(p.el.style.width).toBe('180px');
    expect(p.content.style.left).toBe('9px');
    expect(p.content.style.height).toBe('51px');
    expect(p.el.querySelector('.wc-pane-frame')!.textContent).toBe('Comm');
    expect(p.el.hasAttribute('data-framed')).toBe(true);
    expect(p.el.querySelector('.wc-pane-blur')).toBeNull();
    expect(p.el.style.getPropertyValue('--frame-t')).toBe('5px');
    expect(p.el.style.getPropertyValue('--frame-arm')).toBe('13px');
    expect(p.el.style.getPropertyValue('--title-px')).toBe('10.5px');
    expect(['l', 'r', 'top', 'b'].map((k) => p.el.style.getPropertyValue(`--frame-${k}`))).toEqual(['2px', '2px', '2px', '2px']);
    // The hood for 'Comm' (the estimate: 30.24 px) centred on the 176 px frame (frame-box px), the window's clip round it and the band's.
    expect(['x0', 'x1', 'y0', 'y1', 'r'].map((k) => p.el.style.getPropertyValue(`--plate-${k}`))).toEqual(['60px', '116px', '0px', '12px', '6px']);
    expect(p.titleEnd).toBe(118);
    const hole = 'M5 5H60V6A6 6 0 0 0 66 12H110A6 6 0 0 0 116 6V5H171V76H5Z';
    expect(p.el.style.getPropertyValue('--frame-hole')).toBe(`path("${hole}")`);
    expect(p.el.style.getPropertyValue('--frame-window')).toBe('path("M0 0H55V1A6 6 0 0 0 61 7H105A6 6 0 0 0 111 1V0H166V71H0Z")');
    const rim = p.el.querySelector<HTMLElement>('.wc-pane-rim')!;
    expect(rim.style.clipPath).toContain(hole);
    expect(rim.querySelector('.wc-seam-light')!.getAttribute('d')).toBe('M171 5V76H5');
    expect([p.cols, p.rows, p.visible]).toEqual([18, 3, true]);
    // Too narrow for a hood: no title.
    p.place({ rect: { ...rect, w: 8 }, content: { x: 3, y: 4, w: 6, h: 3 }, framed: true }, { w: 9, h: 17 });
    expect(p.el.querySelector('.wc-pane-frame')!.textContent).toBe('');
    expect(p.el.style.getPropertyValue('--plate-x0')).toBe('');
    expect(p.titleEnd).toBe(0);
    p.place({ rect, content: rect, framed: false }, { w: 9, h: 17 });
    expect(p.el.querySelector('.wc-pane-frame')!.textContent).toBe('');
    expect(p.el.hasAttribute('data-framed')).toBe(false);
    p.place(null, { w: 9, h: 17 });
    expect(p.el.hidden).toBe(true);
    expect(sizes).toEqual([
      [18, 3],
      [6, 3],
      [20, 5],
      [0, 0],
    ]);
  });
});

describe('PaneShell render and active state', () => {
  class TestPane extends PaneShell {
    renders = 0;
    blanks = 0;
    changes: boolean[] = [];
    protected override render(): void {
      this.renders++;
      this.content.textContent = `r${this.renders} ${this.cols}x${this.rows}`;
    }
    protected override blank(): void {
      this.blanks++;
      super.blank();
    }
    protected override onActiveChange(active: boolean): void {
      this.changes.push(active);
    }
  }

  function make(id: 'group' | 'ui', state: ConnState = 'idle') {
    const bus = new Bus();
    const frames: (() => void)[] = [];
    const ctx = createPaneContext({ doc: document, bus, requestFrame: (cb) => frames.push(cb), connState: () => state });
    const p = new TestPane(ctx, id);
    const flush = () => {
      while (frames.length) frames.shift()!();
    };
    const show = (w = 10, h = 4) =>
      p.place({ rect: { x: 0, y: 0, w, h }, content: { x: 0, y: 0, w, h }, framed: false }, { w: 8, h: 16 });
    const conn = (s: ConnState) => bus.emit('conn.state', { state: s, prev: 'login' });
    return { p, bus, frames, flush, show, conn };
  }

  it('starts active when the connection is already playing', () => {
    expect(make('group', 'playing').p.active).toBe(true);
    const t = make('group');
    expect(t.p.active).toBe(false);
    expect(t.p.el.hasAttribute('data-active')).toBe(false);
  });

  it('renders once per frame after markDirty, only while visible', () => {
    const t = make('group', 'playing');
    t.p.markDirty();
    expect(t.frames).toHaveLength(0); // hidden: nothing scheduled
    t.show();
    t.p.markDirty();
    t.p.markDirty();
    expect(t.frames).toHaveLength(1);
    t.flush();
    expect(t.p.renders).toBe(1);
    expect(t.p.content.textContent).toBe('r1 10x4');
    t.show(12, 4); // resize → render
    t.flush();
    expect(t.p.content.textContent).toBe('r2 12x4');
    t.flush();
    expect(t.p.renders).toBe(2);
  });

  it('blanks while inactive, renders when playing, and blanks again after disconnect', () => {
    const t = make('group');
    t.show();
    t.flush();
    expect([t.p.renders, t.p.blanks]).toEqual([0, 1]);
    t.p.markDirty();
    t.flush();
    expect(t.p.blanks).toBe(1); // already blank: not redone
    t.conn('playing');
    expect(t.p.active).toBe(true);
    expect(t.p.el.hasAttribute('data-active')).toBe(true);
    t.flush();
    expect(t.p.renders).toBe(1);
    expect(t.p.content.textContent).toBe('r1 10x4');
    t.conn('disconnected');
    t.flush();
    expect(t.p.content.textContent).toBe('');
    expect(t.p.changes).toEqual([true, false]);
    t.conn('connecting');
    t.conn('login');
    expect(t.p.changes).toEqual([true, false]);
  });

  it('the UI pane keeps rendering while inactive', () => {
    const t = make('ui');
    t.show();
    t.flush();
    expect([t.p.renders, t.p.blanks]).toEqual([1, 0]);
    expect(t.p.blankWhenInactive).toBe(false);
  });

  it('re-renders on a colour change but not on a layout-only settings change', () => {
    const t = make('group', 'playing');
    const s = t.p['ctx'].settings;
    t.p.applyTheme(s.get());
    t.show();
    t.flush();
    const n = t.p.renders;
    s.update({ layout: { docks: { right: { tracks: [{ size: 40, items: [{ id: 'group', desired: 6 }] }] } } } });
    t.p.applyTheme(s.get());
    t.flush();
    expect(t.p.renders).toBe(n);
    s.update({ panes: { group: { color: 'blue' } } });
    t.p.applyTheme(s.get());
    t.flush();
    expect(t.p.renders).toBe(n + 1);
  });

  it('dispose stops following the connection', () => {
    const t = make('group');
    t.p.dispose();
    t.conn('playing');
    expect(t.p.active).toBe(false);
    expect(t.bus.count('conn.state')).toBe(0);
  });

  it('lazyDb rejects without IndexedDB', async () => {
    await expect(lazyDb(null)()).rejects.toThrow('IndexedDB unavailable');
  });
});

describe('Cockpit', () => {
  function make(width: number, height: number, opts: { onGear?: (id: string) => void } = {}) {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    // The layout these tests were written for (before ADR 0078).
    settings.update((d) => {
      Object.assign(d, legacySettings());
    });
    const frames: (() => void)[] = [];
    const size = { width, height };
    const c = new Cockpit({
      root,
      settings,
      cells: { get: () => ({ w: 10, h: 20 }), subscribe: () => () => {} },
      requestFrame: (cb) => frames.push(cb),
      ...(opts.onGear ? { onGear: opts.onGear } : {}),
    });
    Object.defineProperty(c.el, 'clientWidth', { get: () => size.width, configurable: true });
    Object.defineProperty(c.el, 'clientHeight', { get: () => size.height, configurable: true });
    const flush = () => {
      while (frames.length) frames.shift()!();
    };
    // The desktop menu bar's width (ADR 0102 decides the input row's case with it); the first layout.
    c.setBarCells(barCells(true));
    flush();
    return { c, settings, size, flush };
  }

  it('emits view.size when the size in cells changes, and builds panes from its context', () => {
    const { c, size, flush } = make(1000, 600);
    const sizes: { cols: number; rows: number }[] = [];
    c.paneContext.bus.on('view.size', (v) => sizes.push(v));
    c.relayoutNow();
    expect(sizes).toEqual([]);
    size.width = 1200;
    c.relayoutNow();
    size.width = 1205; // same cell count
    c.relayoutNow();
    flush();
    expect(sizes).toEqual([{ cols: 120, rows: 30 }]);
    expect(c.pane('group').active).toBe(false);
    c.paneContext.bus.emit('conn.state', { state: 'playing', prev: 'login' });
    expect(c.pane('group').el.hasAttribute('data-active')).toBe(true);
    c.dispose();
    expect(c.paneContext.bus.count('conn.state')).toBe(0);
  });

  it('hover buttons (ADR 0095): Colour, Border, Background before the cross; each click changes the setting and its label', () => {
    const { c, settings, flush } = make(1200, 1000);
    // On a floating pane (a docked one shows the dock's, ADR 0178: below).
    settings.update((d) => {
      d.layout = floatPane(legacySettings().layout, 'timers', { x: 10, y: 5, w: 40, h: 14 });
    });
    flush();
    const el = c.pane('timers').el;
    const btns = [...el.querySelectorAll<HTMLElement>('.wc-pane-btn')];
    expect(btns.map((b) => b.dataset.look)).toEqual(['color', 'border', 'glass']);
    // In the DOM before the cross; slots 2, 1, 0 from it.
    expect(btns.at(-1)!.nextElementSibling).toBe(el.querySelector('.wc-pane-close'));
    expect(btns.map((b) => b.style.getPropertyValue('--slot'))).toEqual(['2', '1', '0']);
    expect(btns.map((b) => b.title)).toEqual(['Colour: Plain', 'Border: on', 'Background: glass']);
    expect(btns.map((b) => b.getAttribute('aria-label'))).toEqual(['Colour: Plain', 'Border: on', 'Background: glass']);
    expect(btns.map((b) => b.getAttribute('role'))).toEqual(['button', 'button', 'button']);
    btns[0]!.click();
    flush();
    expect(settings.get().panes.timers.color).toBe('red');
    expect(btns[0]!.title).toBe('Colour: Red');
    btns[1]!.click();
    flush();
    expect(settings.get().panes.timers.border).toBe(false);
    expect(btns[1]!.title).toBe('Border: off');
    expect(btns[1]!.hasAttribute('data-on')).toBe(false);
    expect(el.hasAttribute('data-framed')).toBe(false);
    btns[2]!.click();
    flush();
    expect(settings.get().panes.timers).toEqual({ on: true, color: 'red', border: false, glass: false });
    expect(btns[2]!.title).toBe('Background: clear');
    expect(el.hasAttribute('data-clear')).toBe(true);
    // Purple wraps to Plain.
    settings.update({ panes: { timers: { color: 'purple' } } });
    flush();
    btns[0]!.click();
    expect(settings.get().panes.timers.color).toBe('black');
  });

  it('a press on a hover button keeps the focus and starts no drag (ADR 0095)', () => {
    const { c } = make(1200, 1000);
    const b = c.pane('group').el.querySelector<HTMLElement>('.wc-pane-btn-border')!;
    const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    b.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: 1100, clientY: 5 }));
    expect(c.dragging).toBe(false);
  });

  it("a narrow framed float moves the hood left, then lays the buttons over it, and drops them, Colour first, only past its left end (ADR 0095, ADR 0123; docked panes have no hood, ADR 0178)", () => {
    const { c, settings, flush } = make(1200, 1000);
    const drops = () => [...c.pane('timers').el.querySelectorAll<HTMLElement>('.wc-pane-btn')].map((b) => b.hasAttribute('data-drop'));
    // Docked, the pane's own look buttons are not offered (ADR 0178).
    expect(drops()).toEqual([true, true, true]);
    // Timers floating, narrower and narrower (a docked pane has no hood, ADR 0178).
    const seen = new Set<number>();
    const covered = new Set<string | null>();
    for (let w = 30; w >= 8; w--) {
      settings.update((d) => {
        d.layout = floatPane(legacySettings().layout, 'timers', { x: 10, y: 5, w, h: 10 });
      });
      flush();
      const shell = c.pane('timers');
      const paneW = parseFloat(shell.el.style.width);
      const d = drops();
      const kept = d.filter((x) => !x).length;
      seen.add(kept);
      // From the left: dropped ones first, then the kept ones.
      expect(d).toEqual([...Array(3 - kept).fill(true), ...Array(kept).fill(false)]);
      // The leftmost kept button (two cells each, left of the cross's four) clears the hood's left end and
      // rivet (the label may be covered); one more would not have.
      const left = paneW - (4 + 2 * kept) * 10;
      if (kept) expect(left).toBeGreaterThanOrEqual(shell.titleKeep);
      if (kept < 3) expect(paneW - (4 + 2 * (kept + 1)) * 10).toBeLessThan(shell.titleKeep);
      // Over the hood: marked, the shelf from where the set begins (frame px).
      const cover = shell.el.getAttribute('data-hood-cover');
      covered.add(cover);
      if (shell.titleEnd > left) expect(parseFloat(shell.el.style.getPropertyValue('--cover-x'))).toBeCloseTo(left - parseFloat(shell.el.style.getPropertyValue('--frame-l')), 3);
      else expect(cover).toBeNull();
    }
    // (Under ten cells there is no hood, so nothing to keep clear: the cross and a button still fit.)
    expect([...seen].sort()).toEqual([1, 2, 3]);
    // Clear of the hood, over it with part of the label left, and over all of it.
    expect([...covered].sort()).toEqual(['', 'all', null].sort());
  });

  it('borderless (round 3): no name tag, nothing to keep clear: every button shows even on a narrow float', () => {
    const { c, settings, flush } = make(1200, 1000);
    settings.update({ panes: { timers: { border: false } } });
    flush();
    const el = c.pane('timers').el;
    expect(el.hasAttribute('data-framed')).toBe(false);
    expect(c.el.querySelectorAll('.wc-pane-name, .wc-pane[data-tooltip]')).toHaveLength(0);
    const drops = () => [...el.querySelectorAll<HTMLElement>('.wc-pane-btn')].map((b) => b.hasAttribute('data-drop'));
    // A narrow float: 12 cells, room for all three beside the cross (the pure rule: pane-buttons.test.ts).
    settings.update((d) => {
      d.layout = floatPane(legacySettings().layout, 'timers', { x: 10, y: 5, w: 12, h: 8 });
    });
    flush();
    expect(el.hasAttribute('data-framed')).toBe(false);
    expect(drops()).toEqual([false, false, false]);
  });

  it('a docked pane (ADR 0178): heading, insets, no frame; the Gear beside the cross, no look buttons; floating again restores them', () => {
    const { c, settings, flush } = make(1200, 1000, { onGear: () => {} });
    const shell = c.pane('timers');
    const el = shell.el;
    expect(el.hasAttribute('data-docked')).toBe(true);
    expect(el.hasAttribute('data-titled')).toBe(true);
    expect(el.hasAttribute('data-framed')).toBe(false);
    expect(shell.docked).toBe(true);
    // The heading: the label, left at the half-cell inset (cells 10 px: 5 px).
    expect(el.querySelector('.wc-pane-head-t')!.textContent).toBe('Spells');
    expect(shell.headTitle).toBe('Spells');
    expect(el.style.getPropertyValue('--dock-title-x')).toBe('5px');
    // The content under the heading, shifted by the inset, one column narrower than the pane.
    expect(shell.content.style.left).toBe('5px');
    expect(shell.content.style.top).toBe('20px');
    expect(parseFloat(shell.content.style.width)).toBe(parseFloat(el.style.width) - 10);
    const btns = [...el.querySelectorAll<HTMLElement>('.wc-pane-btn')];
    expect(btns.map((b) => b.dataset.look)).toEqual(['gear', 'color', 'border', 'glass']);
    expect(btns.map((b) => b.hasAttribute('data-drop'))).toEqual([false, true, true, true]);
    expect(btns[0]!.style.getPropertyValue('--slot')).toBe('0');
    // Floating: the lantern frame, the look buttons again, the Gear back at its slot.
    settings.update((d) => {
      d.layout = floatPane(legacySettings().layout, 'timers', { x: 10, y: 5, w: 40, h: 14 });
    });
    flush();
    expect(el.hasAttribute('data-docked')).toBe(false);
    expect(el.hasAttribute('data-framed')).toBe(true);
    expect(el.hasAttribute('data-titled')).toBe(true);
    expect(shell.docked).toBe(false);
    expect(shell.headTitle).toBe('');
    expect(shell.content.style.left).not.toBe('5px');
    expect(btns.map((b) => b.hasAttribute('data-drop'))).toEqual([false, false, false, false]);
    expect(btns[0]!.style.getPropertyValue('--slot')).toBe('3');
    // Borderless and floating: no title row outside the content.
    settings.update({ panes: { timers: { border: false } } });
    flush();
    expect(el.hasAttribute('data-titled')).toBe(false);
    // Docked again: the stored border has no effect there.
    settings.update((d) => {
      d.layout = legacySettings().layout;
    });
    flush();
    expect(el.hasAttribute('data-docked')).toBe(true);
    expect(el.hasAttribute('data-titled')).toBe(true);
  });

  it('lays out the default in whole cells', () => {
    const { c } = make(1205, 1010); // 120 × 50 cells, 5 px / 10 px spare
    expect(c.el.dataset.cells).toBe('120x50');
    expect(c.gameEl.style.width).toBe('860px');
    expect(c.inputEl.style.top).toBe('980px');
    expect(c.inputEl.style.left).toBe('0px');
    // Wide case (ADR 0102): 86 − 2 − 26 = 58 cells to type, the input row as wide as the game pane.
    expect(c.layout!.inputSpan).toBe('game');
    expect(c.inputEl.style.width).toBe('860px');
    expect(c.pane('character').el.style.left).toBe('870px');
    expect(c.pane('character').rows).toBe(9);
    expect(c.pane('ui').rows).toBe(9); // the right column runs the full 50 rows; one heading row per pane (ADR 0178)
    const ui = c.pane('ui').el;
    expect(parseFloat(ui.style.top) + parseFloat(ui.style.height)).toBe(1000);
    expect(c.el.querySelectorAll('.wc-handle:not([data-border])')).toHaveLength(5); // dock gap + 4 boundaries
    // Docked panes have no frame (ADR 0178): no border-cell handles.
    expect(c.el.querySelectorAll('.wc-handle[data-border]')).toHaveLength(0);

  });

  it('relayouts once per frame after settings changes', () => {
    const { c, settings, flush } = make(1200, 1000);
    settings.update({ panes: { ui: { on: false } } });
    settings.update({ panes: { group: { on: false } } });
    expect(c.pane('ui').visible).toBe(true);
    flush();
    expect(c.pane('ui').visible).toBe(false);
    expect(c.pane('group').visible).toBe(false);
    expect(c.pane('character').rows).toBe(9);
    expect(c.pane('timers').rows + c.pane('comm').rows).toBe(47 - 9); // the rest of 50 rows less three headings (ADR 0178), without UI and Group
  });

  it('shows the too-small state and makes the view inert', () => {
    const { c, size, flush } = make(1200, 1000);
    size.width = 500;
    c.scheduleRelayout();
    flush();
    expect(c.el.hasAttribute('data-too-small')).toBe(true);
    expect(c.inputEl.inert).toBe(true);
    expect(c.el.querySelector<HTMLElement>('.wc-too-small')!.hidden).toBe(false);
    size.width = 1200;
    c.scheduleRelayout();
    flush();
    expect(c.el.hasAttribute('data-too-small')).toBe(false);
    expect(c.inputEl.inert).toBe(false);
  });

  it('finds drop targets: dock positions, edges of hidden docks, floating over the game', () => {
    const { c } = make(1200, 1000); // 120 × 50, right dock x 87..119
    // Over the top half of Character → before it; no-op for Character itself.
    expect(c.dropTarget(1000, 30, 'comm')).toMatchObject({ dock: 'right', index: 0, open: false });
    expect(c.dropTarget(1000, 30, 'character')).toBeNull();
    // Below the last pane's middle → after UI.
    expect(c.dropTarget(1000, 970, 'character')).toMatchObject({ dock: 'right', index: 5 });
    expect(c.dropTarget(5, 400, 'comm')).toMatchObject({ dock: 'left', index: 0, open: true });
    expect(c.dropTarget(400, 970, 'comm')).toMatchObject({ dock: 'bottom', open: true });
    // Wide case (ADR 0102): the right dock runs to the bottom, so its last row is
    // the dock's; the bottom zone's bar runs along the whole bottom edge (ADR 0101);
    // the left zone runs down to the bottom.
    expect(c.dropTarget(1000, 990, 'comm')).toMatchObject({ kind: 'dock', dock: 'right', index: 5 });
    expect(c.dropTarget(400, 990, 'comm')).toMatchObject({ dock: 'bottom', open: true, bar: { x: 0, w: 1200 } });
    expect(c.dropTarget(5, 990, 'comm')).toMatchObject({ dock: 'left', open: true, bar: { y: 0, h: 1000 } });
    expect(c.dropTarget(400, 5, 'comm')).toMatchObject({ kind: 'dock', dock: 'top', open: true });
    // The lower half of the top row floats at row 0 instead of docking.
    expect(c.dropTarget(400, 15, 'comm')).toEqual({ kind: 'float', rect: { x: 40, y: 0, w: 36, h: 14 } });
    // Over the game: a docked pane floats at the pointer at the standard size, 36 × 14.
    expect(c.dropTarget(400, 400, 'comm')).toEqual({ kind: 'float', rect: { x: 40, y: 20, w: 36, h: 14 } });
    expect(c.dropTarget(400, 400, 'comm', { x: 5, y: 0 })).toEqual({ kind: 'float', rect: { x: 35, y: 20, w: 36, h: 14 } });
    // A grab offset past the standard width is cut to it.
    expect(c.dropTarget(400, 400, 'comm', { x: 50, y: 0 })).toEqual({ kind: 'float', rect: { x: 5, y: 20, w: 36, h: 14 } });
    // Clamped into the window (it may cover the input row).
    expect(c.dropTarget(840, 900, 'comm')).toEqual({ kind: 'float', rect: { x: 84, y: 36, w: 36, h: 14 } });
    // With Shift it floats wherever it is (ADR 0179): over the dock, on a screen edge.
    expect(c.dropTarget(1000, 30, 'comm', { x: 0, y: 0 }, true)).toMatchObject({ kind: 'float' });
    expect(c.dropTarget(5, 400, 'comm', { x: 0, y: 0 }, true)).toEqual({ kind: 'float', rect: { x: 0, y: 20, w: 36, h: 14 } });
  });

  it("follows the input row's case (ADR 0102): the input slot, the right dock, its gap handle, the edge zones", () => {
    const { c, settings, size, flush } = make(1200, 1000); // 120 × 50: a 86-cell game column, 58 to type
    const gap = () => c.el.querySelector<HTMLElement>('.wc-handle[data-dock="right"][data-axis="x"]:not([data-border])')!;
    const resize = (w: number) => {
      size.width = w;
      c.scheduleRelayout();
      flush();
    };
    // Wide: the input slot under the game pane, the right dock and its gap handle the full height.
    expect(c.layout!.inputSpan).toBe('game');
    expect(c.inputEl.style.width).toBe('860px');
    expect(c.layout!.docks.right!.rect.h).toBe(50);
    expect(gap().style.left).toBe('860px');
    expect(gap().style.height).toBe('1000px');
    // The right edge zone reaches the bottom row, which is the right dock's.
    expect(c.dropTarget(1195, 990, 'comm')).toMatchObject({ dock: 'right' });
    // 90 columns: a 56-cell game column, 28 to type: narrow (ADR 0101 geometry).
    resize(900);
    expect(c.layout!.inputSpan).toBe('screen');
    expect(c.inputEl.style.width).toBe('900px');
    // The right dock ends at its edge row, the row above the input row (ADR 0178).
    expect(gap().style.height).toBe('960px');
    expect(c.dropTarget(895, 950, 'comm')).toMatchObject({ dock: 'right' });
    expect(c.dropTarget(895, 990, 'comm')).toMatchObject({ kind: 'dock', dock: 'bottom', open: true, bar: { x: 0, w: 900 } });
    // Without a bar the same column leaves 54 to type: wide again.
    c.setBarCells(0);
    flush();
    expect(c.layout!.inputSpan).toBe('game');
    expect(c.inputEl.style.width).toBe('560px');
    c.setBarCells(barCells(true));
    flush();
    // A hidden right dock: its edge bar follows the case it would open in (at its default size, 33).
    settings.update({ panes: { character: { on: false }, timers: { on: false }, group: { on: false }, comm: { on: false }, ui: { on: false } } });
    flush();
    expect(c.layout!.docks.right).toBeUndefined();
    expect(c.dropTarget(895, 970, 'map')).toMatchObject({ dock: 'right', open: true, bar: { y: 0, h: 980 } });
    expect(c.dropTarget(895, 990, 'map')).toMatchObject({ dock: 'bottom', open: true });
    resize(1200);
    expect(c.dropTarget(1195, 990, 'map')).toMatchObject({ dock: 'right', open: true, bar: { y: 0, h: 1000 } });
  });

  it("finds the regions of a pane: its halves along the dock, its side toward the game splits it (ADR 0179)", () => {
    const { c, settings, flush } = make(1200, 1000); // 120 × 50, right dock x 87..119, 10 × 20 px cells
    const timers = c.layout!.panes.find((p) => p.id === 'timers')!;
    const mid = (timers.rect.y + timers.rect.h / 2) * 20;
    // The game side of Timers, at mid height: Timers is split, Comm gets the half toward the game.
    const cut = c.dropTarget(900, mid, 'comm');
    expect(cut).toMatchObject({ kind: 'split', dock: 'right', target: 'timers' });
    // The outline: the half the pane gets, over Timers as it lies now (Comm leaves the same stack,
    // so after the drop the two halves are taller than that).
    expect(cut).toMatchObject({ ghost: { x: 87, y: timers.rect.y, w: 16, h: timers.rect.h } });
    // The bar runs along that side of Timers only.
    expect(cut).toMatchObject({ bar: { y: timers.rect.y * 20, h: timers.rect.h * 20 } });
    // The band is a third of the pane (11 of 33 cells) …
    // … while that side is the nearest edge: Timers is 10 rows (200 px), so 9 cells in at mid height.
    expect(c.dropTarget(960, mid, 'comm')).toMatchObject({ kind: 'split' });
    expect(c.dropTarget(980, mid, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 } });
    // It gives way to the halves near the pane's ends: 3 cells in, half a row from its top.
    expect(c.dropTarget(900, timers.rect.y * 20 + 10, 'comm')).toMatchObject({ kind: 'dock', index: timers.index });
    // The side toward the screen edge is a place in the stack (the last two columns are the dock's band).
    expect(c.dropTarget(1170, mid, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 } });
    // A pane is not split by itself: its own halves, no move.
    expect(c.dropTarget(900, mid, 'timers')).toBeNull();
    // Every dock target has the box the pane would get.
    expect(c.dropTarget(1000, 30, 'comm')).toMatchObject({ kind: 'dock', index: 0, ghost: { x: 87, y: 0, w: 33 } });
    // A track too narrow for two parts (under 20 cells) is not split.
    settings.update((d) => {
      d.layout = setTrackSize(d.layout, 'right', 0, 18);
    });
    flush();
    expect(c.dropTarget(1030, 500, 'character')).toMatchObject({ kind: 'dock', stack: { track: 0 } });
  });

  it("finds new-track targets on the dock's band at the screen edge and its strip toward the game (ADR 0179)", () => {
    const { c, settings, flush } = make(1200, 1000); // 120 × 50, right dock x 87..119, its gap cell 86
    // The strip toward the game: the gap cell and the cell beyond it. A new track at the game edge.
    for (const x of [855, 865]) expect(c.dropTarget(x, 400, 'comm')).toMatchObject({ kind: 'track', dock: 'right', at: 1, size: 33 });
    expect(c.dropTarget(845, 400, 'comm')).toMatchObject({ kind: 'float' });
    // Inside the dock's border the pane under the pointer is split.
    expect(c.dropTarget(875, 100, 'comm')).toMatchObject({ kind: 'split', target: 'character' });
    // The band at the screen edge, two cells: a new track there.
    expect(c.dropTarget(1195, 400, 'comm')).toMatchObject({ kind: 'track', dock: 'right', at: 0, size: 33 });
    expect(c.dropTarget(1185, 400, 'comm')).toMatchObject({ kind: 'track', at: 0 });
    expect(c.dropTarget(1175, 400, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 } });
    // The bar runs along the whole dock (wide case: the full height), and so does the box.
    // The outline is as wide as the new track and lies along the dock as it is now.
    expect(c.dropTarget(865, 400, 'comm')).toMatchObject({ bar: { y: 0, h: 1000 }, ghost: { x: 54, y: 0, w: 33, h: 50 } });
    expect(c.dropTarget(1195, 400, 'comm')).toMatchObject({ bar: { y: 0, h: 1000 }, ghost: { x: 87, y: 0, w: 33, h: 50 } });
    settings.update((d) => {
      d.layout = moveToNewTrack(d.layout, 'group', 'right', 1, 20);
    });
    flush();
    // Track 1 is x 67..86: alone there, a new track at the game edge is no move, nor its own box.
    expect(c.dropTarget(675, 400, 'group')).toBeNull();
    expect(c.dropTarget(860, 400, 'group')).toBeNull();
    expect(c.dropTarget(760, 400, 'group')).toBeNull();
    // To the screen edge it takes its track along at its size.
    expect(c.dropTarget(1195, 400, 'group')).toMatchObject({ kind: 'track', at: 0, size: 20 });
    // A pane of track 0 joins track 1 from its middle.
    expect(c.dropTarget(760, 900, 'comm')).toMatchObject({ kind: 'dock', dock: 'right', stack: { track: 1 }, index: 1 });
    // Two plain tracks have no strips: the first row is the insert.
    expect(c.dropTarget(900, 10, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 }, index: 0 });
    // The game pane is 66 wide: a new track gets 33, then less when room runs out.
    expect(c.dropTarget(665, 400, 'comm')).toMatchObject({ kind: 'track', at: 2, size: 33 });
    settings.update((d) => {
      d.layout = setTrackSize(d.layout, 'right', 1, 50);
    });
    flush(); // game 36 wide: room for 6 < 10, so neither edge is a target: the pane under the pointer, or a float
    expect(c.dropTarget(365, 400, 'comm')).toMatchObject({ kind: 'float' });
    expect(c.dropTarget(380, 400, 'comm')).toMatchObject({ kind: 'split', target: 'group' });
    expect(c.dropTarget(1195, 30, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 }, index: 0 });
  });

  /** The right dock as one 53-cell track that is one split: part 0 (33) = character, timers, comm, ui; part 1 (20) = group. */
  const splitRight = (m: LayoutModel): LayoutModel => {
    let out = setTrackSize(m, 'right', 0, 53);
    out = splitPane(out, 'group', 'character', 'game', 20);
    (['timers', 'comm', 'ui'] as const).forEach((id, k) => (out = movePane(out, id, 'right', { track: 0, item: 0, part: 0 }, k + 1)));
    return out;
  };

  it('finds the strips of a split and the targets beside it (ADR 0179; the spans of ADR 0067)', () => {
    const { c, settings, flush } = make(1200, 1000); // 120 × 50, 10 × 20 px cells
    // A track without a split: no strips, the first row is the insert.
    expect(c.dropTarget(900, 10, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0 }, index: 0 });
    settings.update((d) => {
      d.layout = splitRight(d.layout);
    });
    flush(); // dock x 67..119: part 1 x 67..86, part 0 x 87..119
    expect(c.layout!.docks.right!.tracks[0]!.splits[0]!.parts.map((q) => [q.rect.x, q.rect.w])).toEqual([[87, 33], [67, 20]]);
    // The split's first row: into the track before it, a track-wide bar and the box comm would get.
    const head = c.dropTarget(900, 10, 'comm');
    expect(head).toMatchObject({ kind: 'span', dock: 'right', track: 0, index: 0 });
    expect(head).toMatchObject({ bar: { x: 670, w: 530 }, ghost: { x: 67, y: 0, w: 53 } });
    // A 66-cell game column leaves 38 to type: the narrow case (ADR 0102), the dock ends above the input row.
    expect(c.layout!.inputSpan).toBe('screen');
    // Its last row (above its edge row, ADR 0178): into the track after it.
    expect(c.dropTarget(760, 950, 'comm')).toMatchObject({ kind: 'span', track: 0, index: 1, ghost: { x: 67, w: 53 } });
    // The input row under it is not the dock's (ADR 0101): the bottom edge zone there.
    expect(c.dropTarget(760, 990, 'comm')).toMatchObject({ kind: 'dock', dock: 'bottom', open: true });
    // The second row: the insert into the part.
    expect(c.dropTarget(1000, 30, 'comm')).toMatchObject({ kind: 'dock', stack: { track: 0, item: 0, part: 0 }, index: 0 });
    // group is alone in part 1: out of it the split dissolves, a real move (the lanes model had no target here).
    expect(c.dropTarget(760, 10, 'group')).toMatchObject({ kind: 'span', track: 0, index: 0 });
    // The side of a pane in a part that faces the game: a new part beside its part there, the bar along the part.
    expect(c.dropTarget(880, 400, 'comm')).toMatchObject({ kind: 'part', dock: 'right', track: 0, item: 0, at: 1, bar: { y: 0, h: 960 } });
    expect(c.dropTarget(680, 400, 'comm')).toMatchObject({ kind: 'part', at: 2 });
    // Three parts share the 53 cells: the new one gets 18 of them.
    expect(c.dropTarget(680, 400, 'comm')).toMatchObject({ ghost: { x: 67, w: 18 } });
    // Its side toward the screen edge, in a part that is not at the dock's screen edge: a new part on that side.
    expect(c.dropTarget(860, 400, 'comm')).toMatchObject({ kind: 'part', at: 1 });
    // The part at the dock's screen edge has no such side: the dock's band (a new whole track), then the stack.
    expect(c.dropTarget(1195, 400, 'comm')).toMatchObject({ kind: 'track', at: 0 });
    expect(c.dropTarget(1170, 400, 'group')).toMatchObject({ kind: 'dock', stack: { track: 0, item: 0, part: 0 } });
    // Alone in its part: a new part beside it is no move.
    expect(c.dropTarget(680, 400, 'group')).toBeNull();
    expect(c.dropTarget(860, 400, 'group')).toBeNull();
    settings.update((d) => {
      d.layout = movePane(d.layout, 'comm', 'right', { track: 0 }, 0);
    });
    flush();
    const comm = c.layout!.panes.find((p) => p.id === 'comm')!;
    expect(comm).toMatchObject({ track: 0, item: 0, part: null });
    expect(c.pane('comm').el.style.width).toBe('530px');
    // Over a pane of the track beside the split: before it (upper half) or after it (lower half).
    expect(c.dropTarget(700, comm.rect.y * 20 + 10, 'ui')).toMatchObject({ kind: 'span', track: 0, index: 0 });
    expect(c.dropTarget(700, (comm.rect.y + comm.rect.h) * 20 - 10, 'ui')).toMatchObject({ kind: 'span', track: 0, index: 1 });
    expect(c.dropTarget(700, comm.rect.y * 20 + 10, 'comm')).toBeNull();
    // Its side toward the game: that pane alone is split, a second split in the track.
    expect(c.dropTarget(700, (comm.rect.y + comm.rect.h / 2) * 20, 'ui')).toMatchObject({ kind: 'split', target: 'comm', ghost: { x: 67, y: comm.rect.y, w: 26 } });
    // The handle between the pane and the split, across the track.
    const handle = c.el.querySelector<HTMLElement>('.wc-handle[data-span="0.0.1"]')!;
    expect(handle.dataset.dock).toBe('right');
    expect(handle.style.left).toBe('670px');
    expect(handle.style.width).toBe('530px');
    // The handle between the two parts, and those between the panes of a part.
    const parts = c.el.querySelector<HTMLElement>('.wc-handle[data-track="0"][data-item="1"][data-outer="0"][data-inner="1"]')!;
    expect(parts.dataset.kind).toBe('split');
    expect(c.el.querySelectorAll('.wc-handle[data-a]')).toHaveLength(2);
    expect(c.el.querySelector('.wc-handle[data-a="comm"]')).toBeNull();
  });

  it('finds the strips at the ends of a split of the bottom dock (ADR 0179; ADR 0067)', () => {
    const { c, settings, flush } = make(1200, 1000);
    settings.update((d) => {
      // One 20-row track: a split of Comm (at the screen edge) and UI, 10 rows each.
      d.layout = splitPane(moveToNewTrack(d.layout, 'comm', 'bottom', 0, 20), 'ui', 'comm', 'game');
    });
    flush(); // bottom dock x 0..119 (the full width, ADR 0101: strips 3 columns), rows 30..49
    const b = c.layout!.docks.bottom!;
    expect(b.rect).toMatchObject({ x: 0, w: 120, y: 30, h: 20 });
    expect(b.tracks[0]!.splits[0]!.parts.map((q) => [q.rect.y, q.rect.h])).toEqual([[40, 10], [30, 10]]);
    expect(c.dropTarget(15, 900, 'group')).toMatchObject({ kind: 'span', dock: 'bottom', track: 0, index: 0 });
    expect(c.dropTarget(15, 900, 'group')).toMatchObject({ ghost: { x: 0, y: 30, h: 20 } });
    expect(c.dropTarget(1175, 650, 'group')).toMatchObject({ kind: 'span', track: 0, index: 1 });
    // Under the right dock, short of the strip: the rows as before.
    expect(c.dropTarget(1000, 720, 'group')).toMatchObject({ kind: 'dock', dock: 'bottom', stack: { track: 0, item: 0, part: 1 } });
    // Inside the strips: the rows as before.
    expect(c.dropTarget(400, 900, 'group')).toMatchObject({ kind: 'dock', dock: 'bottom', stack: { track: 0, item: 0, part: 0 } });
    // Turned (ADR 0179): the upper side of a pane faces the game. A new part above UI's, or between the two.
    expect(c.dropTarget(400, 620, 'group')).toMatchObject({ kind: 'part', dock: 'bottom', at: 2, ghost: { x: 0, y: 30, w: 120 } });
    expect(c.dropTarget(400, 820, 'group')).toMatchObject({ kind: 'part', at: 1 });
    expect(c.dropTarget(400, 780, 'group')).toMatchObject({ kind: 'part', at: 1 });
    // The dock's last row: a new track of the dock's whole width at the screen edge; its gap row: one at the game edge.
    expect(c.dropTarget(400, 990, 'group')).toMatchObject({ kind: 'track', dock: 'bottom', at: 0, bar: { x: 0, w: 1200 } });
    expect(c.dropTarget(400, 590, 'group')).toMatchObject({ kind: 'track', dock: 'bottom', at: 1, bar: { x: 0, w: 1200 } });
  });

  it('places floating panes over the rest; a float docks from anywhere over a dock, and floats there with Shift (ADR 0179)', () => {
    const { c, settings, size, flush } = make(1200, 1000);
    settings.update((d) => {
      const track = d.layout.docks.right.tracks[0]!;
      track.items = track.items.filter((p) => isSplit(p) || (p.id !== 'comm' && p.id !== 'ui'));
      d.layout.floating = [
        { id: 'comm', x: 80, y: 10, w: 30, h: 12 },
        { id: 'ui', x: 5, y: 5, w: 20, h: 6 },
      ];
    });
    flush();
    const comm = c.pane('comm');
    expect(comm.el.hasAttribute('data-floating')).toBe(true);
    // The map (off) keeps the backmost floating slot (migrateLayout, ADR 0020).
    expect(comm.el.style.zIndex).toBe('11');
    expect(c.pane('ui').el.style.zIndex).toBe('12');
    expect(c.pane('character').el.hasAttribute('data-floating')).toBe(false);
    expect(c.pane('character').el.style.zIndex).toBe('');
    expect([comm.cols, comm.rows]).toEqual([28, 10]);
    expect(comm.el.style.left).toBe('800px');
    expect(comm.el.querySelectorAll('.wc-float-handle')).toHaveLength(8);
    // Over the right dock a float gets every place a docked pane gets: a stack, a split, a new track.
    expect(c.dropTarget(1000, 30, 'comm')).toMatchObject({ kind: 'dock', dock: 'right', stack: { track: 0 }, index: 0 });
    expect(c.dropTarget(900, 100, 'comm')).toMatchObject({ kind: 'split', target: 'character' });
    expect(c.dropTarget(865, 400, 'comm')).toMatchObject({ kind: 'track', at: 1 });
    // With Shift it stays a float there.
    expect(c.dropTarget(1000, 400, 'comm', { x: 0, y: 0 }, true)).toEqual({ kind: 'float', rect: { x: 90, y: 20, w: 30, h: 12 } });
    // A docked pane dropped there goes into the dock.
    expect(c.dropTarget(1000, 30, 'group')).toMatchObject({ kind: 'dock', dock: 'right' });
    // The right dock's band at the screen edge takes it into a new track; the left edge zone opens the left dock.
    expect(c.dropTarget(1195, 30, 'comm')).toMatchObject({ kind: 'track', dock: 'right', at: 0 });
    expect(c.dropTarget(5, 400, 'comm')).toMatchObject({ kind: 'dock', dock: 'left', open: true });
    // Its own place is no move.
    expect(c.dropTarget(800, 200, 'comm')).toBeNull();
    // A floating pane that is moved keeps its size.
    expect(c.dropTarget(400, 300, 'comm', { x: 2, y: 0 })).toEqual({ kind: 'float', rect: { x: 38, y: 15, w: 30, h: 12 } });
    // A smaller window clamps it; toggling it off and on keeps its rectangle.
    size.width = 800;
    c.scheduleRelayout();
    flush();
    expect(comm.el.style.left).toBe(`${(80 - 30) * 10}px`);
    settings.update({ panes: { comm: { on: false } } });
    flush();
    expect(comm.visible).toBe(false);
    settings.update({ panes: { comm: { on: true } } });
    flush();
    expect(settings.get().layout.floating.find((f) => f.id === 'comm')).toEqual({ id: 'comm', x: 80, y: 10, w: 30, h: 12 });
    expect(comm.visible).toBe(true);
  });
});

describe('the docks as one unit (ADR 0178, dock-layer.ts)', () => {
  function make(width = 1200, height = 1000) {
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    const settings = new SettingsStore({ factory: null, storage: null, win: null });
    settings.update((d) => {
      Object.assign(d, legacySettings());
    });
    const frames: (() => void)[] = [];
    const c = new Cockpit({
      root,
      settings,
      cells: { get: () => ({ w: 10, h: 20 }), subscribe: () => () => {} },
      requestFrame: (cb) => frames.push(cb),
    });
    Object.defineProperty(c.el, 'clientWidth', { get: () => width, configurable: true });
    Object.defineProperty(c.el, 'clientHeight', { get: () => height, configurable: true });
    const flush = () => {
      while (frames.length) frames.shift()!();
    };
    c.setBarCells(barCells(true));
    flush();
    c.relayoutNow();
    return { c, settings, flush };
  }
  const docks = (c: Cockpit) => [...c.el.querySelectorAll<HTMLElement>(':scope > .wc-dock')];

  it('draws each shown dock before the panes: surface, strips, separators; the look on the cockpit', () => {
    const { c } = make();
    const ds = docks(c);
    expect(ds.map((d) => d.dataset.dock)).toEqual(['right']);
    const d = ds[0]!;
    // Before every pane, after the input row.
    expect(c.inputEl.nextElementSibling).toBe(d);
    expect(d.compareDocumentPosition(c.pane('ui').el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(d.dataset.screen).toBe('t r b');
    expect([c.el.dataset.dockTheme, c.el.dataset.dockBg, c.el.dataset.dockBorder]).toEqual(['iron', 'glass', 'on']);
    // The dock's box runs from the game's right edge to the cockpit's (the gap column is its edge cell).
    expect([d.style.left, d.style.top, d.style.width, d.style.height]).toEqual(['860px', '0px', '340px', '1000px']);
    // Tint tokens on the dock (Plain: the page).
    expect(d.style.getPropertyValue('--pane-fill')).not.toBe('');
    expect(d.style.getPropertyValue('--edge')).toBe('10px');
    // The surface leaves Iron's free px and glow toward the game (3 px of the 10) and lies under the band.
    const surface = d.querySelector<HTMLElement>(':scope > .wc-dock-surface')!;
    expect(surface.style.clipPath).toContain('M0 0H3V');
    // One strip, beside the game then beside the input row: lying down, turned onto the dock's left side.
    const edges = [...d.querySelectorAll<HTMLElement>(':scope > .wc-dock-edge')];
    expect(edges.map((e) => [e.dataset.side, e.dataset.toward])).toEqual([['l', 'game'], ['l', 'input']]);
    expect(edges[0]!.style.transform).toBe('matrix(0, 1, -1, 0, 10, 0)');
    expect(edges[0]!.style.getPropertyValue('--g')).toBe('3px');
    // A separator on top of every pane with a pane above it.
    expect(d.querySelectorAll(':scope > .wc-dock-sep').length).toBe(c.layout!.panes.filter((p) => p.dock === 'right').length - 1);
    // No panes are framed or own a background in a dock.
    for (const p of c.layout!.panes.filter((b) => b.dock === 'right')) expect(c.pane(p.id).el.hasAttribute('data-docked')).toBe(true);
  });

  it('writes only on a change; follows border off and clear; follows the docks shown', () => {
    const { c, settings, flush } = make();
    const d = docks(c)[0]!;
    const edge = d.querySelector<HTMLElement>('.wc-dock-edge')!;
    c.relayoutNow();
    expect(docks(c)[0]).toBe(d);
    expect(d.querySelector('.wc-dock-edge')).toBe(edge);
    settings.update({ dockLook: { ...settings.get().dockLook, border: false, background: 'clear' } });
    flush();
    expect([c.el.dataset.dockBg, c.el.dataset.dockBorder]).toEqual(['clear', 'off']);
    // Border off: nothing cut toward the game; the game keeps its size.
    expect(d.querySelector<HTMLElement>('.wc-dock-surface')!.style.clipPath).toBe('');
    expect(c.gameEl.style.width).toBe('860px');
    // A pane in the left dock opens it.
    settings.update((s) => {
      s.layout = movePane(s.layout, 'group', 'left', { track: 0 }, 0);
      s.layout = setTrackSize(s.layout, 'left', 0, 24);
    });
    flush();
    expect(docks(c).map((x) => x.dataset.dock).sort()).toEqual(['left', 'right']);
  });

  it('the edge handle lights its strip; a drag keeps it and the dragged handle hot', () => {
    const { c } = make();
    const h = c.el.querySelector<HTMLElement>('.wc-handle[data-kind="edge"][data-dock="right"]')!;
    expect(h).not.toBeNull();
    h.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    const edge = () => c.el.querySelector<HTMLElement>('.wc-dock[data-dock="right"] > .wc-dock-edge')!;
    expect(edge().hasAttribute('data-hot')).toBe(true);
    c.el.dispatchEvent(new PointerEvent('pointerleave'));
    expect(edge().hasAttribute('data-hot')).toBe(false);
    // Separators and splits: `sep` handles centred on the separator line.
    const sep = c.el.querySelector<HTMLElement>('.wc-handle[data-kind="sep"]')!;
    const b = c.layout!.panes.find((p) => p.id === sep.dataset.b)!;
    expect(parseFloat(sep.style.top) + parseFloat(sep.style.height) / 2).toBe(b.rect.y * 20);
    sep.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: 900, clientY: b.rect.y * 20 }));
    c.relayoutNow();
    expect(c.el.querySelector<HTMLElement>('.wc-handle[data-kind="sep"][data-hot]')?.dataset.b).toBe(sep.dataset.b);
    c.el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
    c.relayoutNow();
    expect(c.el.querySelector('.wc-handle[data-hot]')).toBeNull();
  });

  it('weatherGeometry: one entry per shown dock, its rims toward the game and the input row', () => {
    const { c } = make();
    const w = c.docksForWeather();
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ id: 'dock:right', dock: 'right', floating: false, z: 0, clear: false, bg: null, label: '' });
    expect(w[0]!.rims).toEqual([{ side: 'l', a0: 0, a1: 1000 }]);
    // The surface box starts at the band (Iron: 2 px free).
    expect(w[0]!.x).toBe(862);
    expect(w[0]!.border).toBe(8);
  });

  it('a phone and a tablet never dock a pane nor draw a dock (ADR 0136, 0140)', () => {
    for (const flags of [{ touch: true, phone: true }, { touch: true, phone: true, tablet: true }]) {
      setDeviceForTest(flags);
      try {
        const { c } = make(800, 1200);
        expect(c.el.querySelectorAll('[data-docked]')).toHaveLength(0);
        expect(docks(c)).toHaveLength(0);
        for (const id of ['map', 'comm', 'character'] as const) expect(c.pane(id).docked).toBe(false);
        c.dispose();
      } finally {
        setDeviceForTest({ touch: false, phone: false });
      }
    }
  });
});
