// The rows of the docks' look (src/menubar/dock-look.ts), in the Dock popup
// a docked pane's button opens and in the Settings popup's Docks tab. Only
// what the app draws is offered: the web's Glass is its Themed as long as
// there is no weather for it to let through.

import { BUILT_DOCK_THEMES, DOCK_THEME_LABELS } from '../../../src/layout/dock-themes/built';
import { PANE_COLORS } from '../../../src/layout/types';
import { DOCK_BG_LABELS, setDockLook } from '../../../src/menubar/dock-look';
import type { SettingsStore } from '../../../src/settings/store';
import type { DockBackground } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import { tintDot } from '../look';
import type { Bar } from './bar';
import { type Pen, Popup, alpha } from './popup';
import type { Rect } from './svg';
import type { Ui } from './ui';

type Row = (label: string, ctl: (x: number, mid: number) => void) => void;

export function dockRows(p: Pen, store: SettingsStore, row: Row): void {
  const { e, sf, s } = p;
  const all = store.get();
  const { bg } = all.appearance;
  row('Theme', (x, m) => p.segmented('dock-theme', x, m, BUILT_DOCK_THEMES.map((value) => ({ value, label: DOCK_THEME_LABELS[value] })), all.dockLook.theme, (theme) => setDockLook(store, { theme })));
  row('Colour', (x, m) => {
    const [d, gap] = [e(1.38), e(0.31)];
    const left = x - 2 - (PANE_COLORS.length * d + (PANE_COLORS.length - 1) * gap);
    const cur = PANE_COLORS.indexOf(all.dockLook.color);
    const set = (i: number): void => setDockLook(store, { color: PANE_COLORS[(i + PANE_COLORS.length) % PANE_COLORS.length]! });
    PANE_COLORS.forEach((c, i) => {
      const r = { x: left + i * (d + gap), y: m - d / 2, w: d, h: d };
      const id = `dock-${c}`;
      s.box(r, { r: 3, fill: [paneEffectiveBg(c, bg)], ...(i === cur ? { shadow: [{ spread: 1, color: sf.bg }, { spread: 2, color: sf.hot }] } : { border: p.hot(id) ? sf.borderHot : alpha(sf.hot, 0.18) }) });
      const o = e(0.46);
      s.box({ x: r.x + (d - o) / 2, y: m - o / 2, w: o, h: o }, { r: o / 2, fill: [tintDot(paneBorder(c, bg), p.light)] });
      p.hots.push({ id, rect: r, press: () => (p.p.pressed('dock'), set(i), p.p.ui.changed()) });
      if (i === Math.max(0, cur)) p.ring('dock', r, 2);
    });
    p.controls.push({ id: 'dock', rect: { x: left, y: m - d / 2, w: x - 2 - left, h: d }, press: () => set(cur + 1), key: (n) => (n === 'ArrowLeft' ? (set(cur - 1), true) : n === 'ArrowRight' ? (set(cur + 1), true) : false) });
  });
  row('Border', (x, m) => p.toggle('dock-border', x, m, all.dockLook.border, (border) => setDockLook(store, { border })));
  const shown = all.dockLook.background === 'clear' ? 'clear' : 'themed';
  const kinds: DockBackground[] = ['themed', 'clear'];
  row('Background', (x, m) => p.segmented('dock-bg', x, m, kinds.map((value) => ({ value, label: DOCK_BG_LABELS[value] })), shown, (background) => background !== shown && setDockLook(store, { background })));
}

export class DockPopup extends Popup {
  readonly id = 'dock';
  protected readonly wide = 20.5;
  protected override readonly title = 'Dock look';
  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly button: Rect) {
    super(ui, bar, store);
  }
  protected override get by(): Rect {
    return this.button;
  }
  protected body(p: Pen): void {
    const { e, sf, at } = p;
    p.y += e(0.3);
    dockRows(p, this.store, (label, ctl) => {
      const h = e(2.15);
      p.text(at.x + e(0.92), p.y, h, label, sf.fg);
      ctl(at.x + at.w - e(0.92), p.y + h / 2);
      p.y += h;
    });
    p.y += e(0.46);
  }
}
