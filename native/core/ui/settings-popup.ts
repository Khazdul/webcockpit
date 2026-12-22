// The Settings popup (src/chrome/popups/settings-popup.tsx): the settings
// that this app has. Left out until it does them: the font, padding,
// autosuggest, the cursor's blinking, the map's tokens and its own files,
// the size of its hover text, the docks' theme, border and background, and
// the weather.

import { PREVIEW, PREVIEW_AFTER, PREVIEW_ECHO, PREVIEW_PROMPT, type PreviewLine, colorChoices, groupDigits, parseHex } from '../../../src/chrome/appearance-model';
import { mapBgChoice, seasonNow, tilesetCreditNow } from '../../../src/chrome/mapper-model';
import { NPC_MODE_CHOICES } from '../../../src/chrome/pane-options-model';
import { PANE_COLORS } from '../../../src/layout/types';
import { MAP_BACKGROUNDS } from '../../../src/map/backgrounds';
import { TILESET_CARDS, chooseTileset, tilesetChoice, tilesetPreviewPath } from '../../../src/map/tilesets';
import type { SettingsStore } from '../../../src/settings/store';
import { type AppearanceSettings, CURSOR_STYLES, FONT_SIZE_MAX, FONT_SIZE_MIN, type MapHoverMode, SCROLLBACK_CHOICES } from '../../../src/settings/types';
import { mix, paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import { ANSI_NAMES, DOS_PALETTE, INPUT_COLORS, INPUT_COLOR_IDS, type NamedColor, TERMINAL_BG_PRESETS, TERMINAL_FG_PRESETS, backgroundPatch, backgroundTheme, presetName } from '../../../src/theme/presets';
import { inputHex, tintDot } from '../look';
import type { Cockpit } from '../cockpit';
import type { Bar } from './bar';
import { Field } from './lantern';
import { type Option, Pen, Popup, alpha } from './popup';
import { type Rect, Svg, width, wrap } from './svg';
import type { Ui } from './ui';

const TABS = [
  { value: 'appearance', label: 'Appearance' },
  { value: 'input', label: 'Text input' },
  { value: 'mapper', label: 'Mapper' },
  { value: 'docks', label: 'Docks' },
] as const;
type Tab = (typeof TABS)[number]['value'];
/** The tab chosen last. */
let tab: Tab = 'appearance';

const HOVER: readonly Option<MapHoverMode>[] = [
  { value: 'off', label: 'Off' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'full', label: 'Full' },
];
const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const colors = (presets: readonly NamedColor[], cur: string): Option<string>[] =>
  colorChoices(presets, cur).map((hex) => ({ value: hex, label: capital(presetName(presets, hex) ?? hex), swatch: hex }));

export class SettingsPopup extends Popup {
  readonly id = 'settings';
  protected readonly wide = 36.92;
  protected override readonly title = 'Settings';
  protected override readonly headRule = false;
  /** The palette colour chosen, and its hex field. */
  private sel: number | null = null;
  private readonly hex = new Field('hex', false, 7);
  private bad = false;
  private note = '';
  private noteTimer: ReturnType<typeof setTimeout> | null = null;
  private heights = { of: '', most: 0 };

  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly cockpit: Cockpit) {
    super(ui, bar, store);
  }

  private go(t: Tab): void {
    tab = t;
    this.toTop();
    this.ui.changed();
  }

  protected override fixed(p: Pen): void {
    const { e, sf } = p;
    const f = p.font();
    const h = e(0.46 + 1.23 + 0.54) + 1;
    let x = p.at.x + e(0.615);
    p.rule(p.y + h - 1);
    const from = x;
    for (const t of TABS) {
      const r = { x, y: p.y, w: width(f, t.label) + 2 * e(0.615), h };
      const on = t.value === tab;
      p.text(x + e(0.615), p.y + e(0.46), e(1.23), t.label, on ? sf.hot : p.hot(`tab-${t.value}`) ? sf.fg : mix(sf.faint, sf.dim, 0.5));
      if (on) p.s.box({ x, y: p.y + h - 1, w: r.w, h: 1 }, { fill: [sf.fg] });
      p.hots.push({ id: `tab-${t.value}`, rect: r, press: () => (this.pressed('tabs'), this.go(t.value)) });
      if (on) p.ring('tabs', { ...r, x: r.x + 1, w: r.w - 2, y: r.y + 1, h: r.h - 2 });
      x += r.w + 2;
    }
    const step = (d: number): true => (this.go(TABS[(TABS.findIndex((t) => t.value === tab) + d + TABS.length) % TABS.length]!.value), true);
    p.controls.push({ id: 'tabs', rect: { x: from, y: p.y, w: x - from, h }, press: () => {}, key: (n) => (n === 'ArrowLeft' ? step(-1) : n === 'ArrowRight' ? step(1) : false) });
    p.y += h;
  }

  private page(t: Tab, p: Pen): void {
    p.y += p.e(0.615);
    if (t === 'appearance') this.appearance(p);
    else if (t === 'input') this.input(p);
    else if (t === 'mapper') this.mapper(p);
    else this.docks(p);
    p.y += p.e(0.46);
  }

  protected body(p: Pen): void {
    // As high as its highest page, so that a tab never moves it.
    const of = `${p.em}|${p.at.w}`;
    if (this.heights.of !== of) {
      const most = TABS.map((t) => {
        const q = new Pen(new Svg(p.at), this, { ...p.at, y: 0 }, p.em, p.sf, p.light);
        this.page(t.value, q);
        return q.y;
      });
      this.heights = { of, most: Math.max(...most) };
    }
    const top = p.y;
    this.page(tab, p);
    p.y = top + this.heights.most;
  }

  // ---------------------------------------------------------- appearance

  private setLook(patch: Partial<AppearanceSettings>): void {
    this.store.update({ appearance: patch });
  }
  private flash(text: string): void {
    this.note = text;
    if (this.noteTimer) clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => {
      this.note = '';
      this.ui.changed();
    }, 3000);
  }
  private choose(i: number | null): void {
    this.sel = i;
    this.bad = false;
    if (i === null) return;
    this.hex.set(this.store.get().appearance.ansi[i]!);
    this.hex.mark = 0;
  }
  private setAnsi(v: string): void {
    const i = this.sel;
    if (i === null || v === this.store.get().appearance.ansi[i]!.toLowerCase()) return;
    this.store.update((d) => {
      d.appearance.ansi[i] = v;
    });
  }

  private appearance(p: Pen): void {
    const { e, sf, at } = p;
    const all = this.store.get();
    const a = all.appearance;
    p.setting('Size', (x, m) => p.slider('size', x, m, a.size, FONT_SIZE_MIN, FONT_SIZE_MAX, 'px', (size) => this.setLook({ size })));
    p.setting('Font colour', (x, m) => p.dropdown('fg', x, m, colors(TERMINAL_FG_PRESETS, a.fg), a.fg.toLowerCase(), (fg) => this.setLook({ fg })));
    p.setting('Background', (x, m) => p.dropdown('bg', x, m, colors(TERMINAL_BG_PRESETS, a.bg), a.bg.toLowerCase(), (bg) => this.setLook(backgroundPatch(this.store.get().appearance.bg, bg))));
    p.setting('Input colour', (x, m) =>
      p.dropdown('ink', x, m, INPUT_COLOR_IDS.map((id) => ({ value: id, label: INPUT_COLORS[id].label, swatch: inputHex(id, a.fg, a.bg) })), a.inputColor, (inputColor) => this.setLook({ inputColor })),
    );
    p.setting('Bold brightens colours', (x, m) => p.toggle('bright', x, m, a.boldBright, (boldBright) => this.setLook({ boldBright })));
    const cur = all.output.scrollback;
    const lines = SCROLLBACK_CHOICES.includes(cur) ? SCROLLBACK_CHOICES : [...SCROLLBACK_CHOICES, cur].sort((q, r) => q - r);
    p.setting('Scrollback', (x, m) => p.dropdown('scrollback', x, m, lines.map((n) => ({ value: n, label: `${groupDigits(n)} lines` })), cur, (scrollback) => this.store.update({ output: { scrollback } })));
    const help = this.sel === null ? 'Click a colour to change it' : `${this.sel} ${capital(ANSI_NAMES[this.sel]!)}`;
    p.setting('ANSI palette', (x, m) => this.palette(p, x, m - e(0.923), a), { help, high: 2 * 1.23 + 0.31 + 0.46 + 1.69 });
    this.preview(p, a);

    p.y += e(0.46);
    p.rule(p.y);
    p.y += 1 + e(0.77);
    const right = at.x + at.w - e(1.077);
    const wide = (t: string): number => width(p.font(), t) + 2 * e(0.69) + 2;
    const left = right - wide('Reset appearance') - e(0.62);
    p.button('reset-palette', left, p.y, 'Reset palette', () => {
      this.setLook({ ansi: (backgroundTheme(this.store.get().appearance.bg)?.ansi ?? DOS_PALETTE).slice() });
      this.choose(this.sel);
      this.flash('Palette reset.');
    });
    p.button('reset', right, p.y, 'Reset appearance', () => {
      this.store.update({ appearance: this.store.defaults().appearance });
      this.choose(null);
      this.flash('Appearance reset.');
    });
    if (this.note) p.text(left - wide('Reset palette') - e(0.62), p.y, e(1.69), this.note, sf.faint, { k: 0.846, anchor: 'end' });
    p.y += e(1.69) + e(0.31);
  }

  private palette(p: Pen, right: number, y: number, a: AppearanceSettings): void {
    const { e, sf, s } = p;
    const all = e(14.6);
    const [gap, h] = [e(0.31), e(1.23)];
    const w = (all - 7 * gap) / 8;
    const left = right - all;
    const place = (i: number): Rect => ({ x: left + (i % 8) * (w + gap), y: y + Math.floor(i / 8) * (h + gap), w, h });
    a.ansi.forEach((c, i) => {
      const r = place(i);
      const on = i === this.sel;
      if (on) s.box(r, { r: 2, shadow: [{ spread: 1, color: sf.bg }, { spread: 2, color: sf.dim }] });
      s.box(r, { r: 2, fill: [c], border: on || p.hot(`ansi-${i}`) ? sf.hot : alpha(sf.hot, 0.14) });
      p.hots.push({ id: `ansi-${i}`, rect: r, press: () => (this.choose(i), this.pressed('hex'), this.ui.changed()) });
    });
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 };
    p.controls.push({
      id: 'palette', rect: { x: left, y, w: all, h: 2 * h + gap }, press: () => this.choose(this.sel ?? 0),
      key: (n) => {
        const to = (this.sel ?? 0) + (step[n] ?? 99);
        // (Up from the first row and down from the last go on to the next control.)
        if (this.sel === null || to < 0 || to > 15) return false;
        return this.choose(to), true;
      },
    });
    p.ring('palette', { x: left, y, w: all, h: 2 * h + gap }, 2);
    if (this.sel === null) return;

    const fy = y + 2 * h + gap + e(0.46);
    const k = 0.846;
    const hint = this.bad ? 'Use #rrggbb' : '#rrggbb';
    const hw = width(p.font(k), hint);
    p.text(right - hw, fy, e(1.69), hint, sf.faint, { k });
    const r = { x: right - hw - e(0.615) - e(6.2), y: fy, w: e(6.2), h: e(1.69) };
    const focus = this.at === 'hex';
    s.box(r, { r: 3, fill: [sf.field], border: this.bad ? sf.danger : focus ? sf.focus : sf.border });
    const f = p.font();
    const tx = r.x + 1 + e(0.46);
    const at = (i: number): number => tx + width(f, 'x') * i;
    const { caret, mark, text } = this.hex;
    if (focus && caret !== mark) s.box({ x: at(Math.min(caret, mark)), y: r.y + e(0.23), w: at(Math.abs(caret - mark)) - tx, h: r.h - e(0.46) }, { fill: [alpha(sf.focus, 0.45)] });
    p.text(tx, r.y, r.h, text, sf.fg);
    if (focus) s.box({ x: at(caret), y: r.y + e(0.23), w: 1, h: r.h - e(0.46) }, { fill: [sf.fg] });
    p.control({
      id: 'hex', rect: r, plain: true, press: () => {},
      key: (n, t) => {
        if (n === 'Enter' || n === 'NumpadEnter') {
          const v = parseHex(text);
          this.bad = !v;
          if (v) this.setAnsi(v), this.hex.set(v);
          return true;
        }
        if (n.endsWith('Tab') || n === 'ArrowUp' || n === 'ArrowDown') return false;
        this.hex.key(n, t.replace(/[^#0-9a-f]/gi, ''));
        this.bad = false;
        if (/^#?[0-9a-f]{6}$/i.test(this.hex.text)) this.setAnsi(parseHex(this.hex.text)!);
        return true;
      },
    }, { cursor: 'text' });
  }

  private preview(p: Pen, a: AppearanceSettings): void {
    const { e, sf, s, at } = p;
    const k = 0.82;
    const line = e(k * 1.25);
    const n = PREVIEW.length + 1 + PREVIEW_AFTER.length;
    const r = { x: at.x + e(1.077 * k), y: p.y + e(0.46 * k), w: at.w - 2 * e(1.077 * k), h: n * line + 2 * e(0.4 * k) + 2 };
    s.box(r, { r: 3, border: sf.border, fill: [a.bg] });
    const x = r.x + 1 + e(0.7 * k);
    let y = r.y + 1 + e(0.4 * k);
    s.clip({ x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, () => {
      const put = ([text, ansi, bold = 0]: PreviewLine): void => {
        // (The bold part is the palette's red, and brighter with "Bold brightens".)
        const head = p.font(k, 0, true);
        const w = bold ? width(head, text.slice(0, bold)) : 0;
        if (bold) s.text(x, y + line * 0.76, text.slice(0, bold), head, { color: a.ansi[a.boldBright ? 9 : 1]! });
        p.text(x + w, y, line, text.slice(bold), ansi === null ? a.fg : a.ansi[ansi]!, { k });
        y += line;
      };
      PREVIEW.forEach(put);
      const w = p.text(x, y, line, PREVIEW_PROMPT, a.fg, { k });
      p.text(x + w, y, line, PREVIEW_ECHO, inputHex(a.inputColor, a.fg, a.bg), { k });
      y += line;
      PREVIEW_AFTER.forEach(put);
    });
    p.y = r.y + r.h + e(0.15 * k);
  }

  // --------------------------------------------------------------- input

  private input(p: Pen): void {
    const { input, appearance: a } = this.store.get();
    p.setting('Auto-clear input', (x, m) => p.toggle('autoclear', x, m, input.autoClear, (autoClear) => this.store.update({ input: { autoClear } })));
    p.setting('Cursor style', (x, m) =>
      p.segmented('cursor', x, m, CURSOR_STYLES.map((c) => ({ value: c, label: c === 'beam' ? 'Bar' : capital(c) })), a.cursorStyle, (cursorStyle) => this.setLook({ cursorStyle })),
    );
  }

  // -------------------------------------------------------------- mapper

  private mapper(p: Pen): void {
    const { e, sf, s, at } = p;
    const m = this.store.get().mapper;
    const row = p.y;
    p.setting('Show map pane', (x, y) => p.toggle('map', x, y, this.cockpit.isOn('map'), (on) => this.cockpit.setOn('map', on)), { wide: at.w / 2 });
    p.y = row;
    p.setting('Room notes', (x, y) => p.toggle('notes', x, y, m.notes, (notes) => this.store.update({ mapper: { notes } })), { from: at.x + at.w / 2, wide: at.w / 2 });
    p.setting('NPC visibility', (x, y) => p.segmented('npcs', x, y, NPC_MODE_CHOICES, m.npcMode, (npcMode) => this.store.update({ mapper: { npcMode } })));
    p.setting('Room info on hover', (x, y) => p.segmented('hover', x, y, HOVER, m.hover, (hover) => this.store.update({ mapper: { hover } })));
    p.setting('Background colour', (x, y) =>
      p.dropdown('mapbg', x, y, MAP_BACKGROUNDS.map((c) => ({ value: c.hex, label: c.name, swatch: c.hex })), mapBgChoice(m.background), (background) => this.store.update({ mapper: { background } })),
    );
    // The tilesets: the label with the credit right of it, then the cards.
    const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
    p.y += e(0.54);
    const lw = p.text(left, p.y, e(1.23), 'Tileset', mix(sf.dim, sf.fg, 0.3));
    p.text(right, p.y, e(1.23), tilesetCreditNow(m.tileset), sf.faint, { k: 0.846, anchor: 'end', max: right - left - lw - e(0.92) });
    p.y += e(1.23 + 0.46);
    const cols = 5;
    const gap = e(0.46);
    const w = (right - left - (cols - 1) * gap) / cols;
    const pad = e(0.23);
    const side = w - 2 * pad - 2;
    const lk = Math.min(0.846, (0.15 * (w - 2)) / p.em);
    const h = 2 + pad + side + e(0.31) + e(lk * 1.27) + e(0.31);
    const chosen = tilesetChoice(m.tileset).id;
    const rows = Math.ceil(TILESET_CARDS.length / cols);
    const pics = new Svg({ x: left, y: p.y, w: right - left, h: rows * (h + gap) });
    TILESET_CARDS.forEach((c, i) => {
      const r = { x: left + (i % cols) * (w + gap), y: p.y + Math.floor(i / cols) * (h + gap), w, h };
      const [on, hot] = [c.id === chosen, p.hot(`tile-${c.id}`)];
      s.box(r, { r: 4, border: on ? sf.hot : hot ? sf.borderHot : sf.line, fill: [on ? sf.hover : sf.field] });
      p.text(r.x + 1 + pad, r.y + 1 + pad + side + e(0.31), e(lk * 1.27), c.label, on || hot ? sf.hot : sf.fg, { k: lk, max: side });
      this.tile(pics, c.id, { x: r.x + 1 + pad, y: r.y + 1 + pad, w: side, h: side }, on, hot, p);
      p.control({ id: `tile-${c.id}`, rect: r, press: () => this.store.update({ mapper: chooseTileset(this.store.get().mapper, c.id) }) });
      p.ring(`tile-${c.id}`, r, 1);
    });
    p.over.push({ id: 'popup-tiles', z: 31, rect: pics.area, svg: pics.toString() });
    p.y += rows * h + (rows - 1) * gap + e(0.31);
  }

  /** A tileset's picture; a family's is its seasons, the one drawn now at full strength. */
  private tile(s: Svg, id: string, r: Rect, on: boolean, hot: boolean, p: Pen): void {
    const { e, sf } = p;
    const image = (of: string): void => void s.raw(`<image href="map/${tilesetPreviewPath(of)}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`);
    s.clip(r, () => {
      s.box(r, { fill: [sf.bg] });
      const family = tilesetChoice(id).family;
      if (!family) image(id);
      else {
        const now = seasonNow();
        const half = r.w / 2;
        // Clockwise from spring in the north-west.
        for (const [season, x, y] of [['spring', 0, 0], ['summer', 1, 0], ['autumn', 0, 1], ['winter', 1, 1]] as const) {
          const q = { x: r.x + x * half, y: r.y + y * half, w: half, h: half };
          s.clip(q, () => {
            if (season === now) return image(family.seasons[season]);
            const grey = s.def((d) => `<filter id="${d}" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0.6"/></filter>`);
            s.group(`filter="${grey}"`, () => image(family.seasons[season]));
            s.box(q, { fill: ['rgba(0,0,0,.28)'] });
          });
        }
        s.box({ x: r.x + half - 0.5, y: r.y, w: 1, h: r.h }, { fill: [sf.bg] });
        s.box({ x: r.x, y: r.y + half - 0.5, w: r.w, h: 1 }, { fill: [sf.bg] });
      }
      if (!on && !hot) s.box(r, { fill: ['rgba(0,0,0,.08)'] });
    }, 2);
    const d = e(0.846);
    const b = { x: r.x + r.w - e(0.23) - d, y: r.y + e(0.23), w: d, h: d };
    s.box(b, { r: 2, border: on ? sf.hot : sf.borderHot, fill: [on ? sf.hot : alpha(sf.bg, 0.78)], shadow: [{ spread: 1, color: alpha(sf.bg, 0.5) }] });
    if (on) s.drawing(b.x + 1, b.y + 1, d - 2, 12, '<path d="M2.5 6.2l2.4 2.4 4.6-5"/>', sf.bg, 1.8);
  }

  // --------------------------------------------------------------- docks

  private docks(p: Pen): void {
    const { e, sf, s, at } = p;
    const all = this.store.get();
    const k = 0.846;
    p.y += e(0.15 * k);
    for (const l of wrap(p.font(k), 'The look of every dock. A floating pane keeps its own colour.', at.w - 2 * e(1.077 * k))) {
      p.text(at.x + e(1.077 * k), p.y, e(1.27 * k), l, sf.faint, { k });
      p.y += e(1.27 * k);
    }
    p.y += e(0.46 * k);
    p.setting('Colour', (x, m) => {
      const [d, gap] = [e(1.38), e(0.31)];
      const wide = PANE_COLORS.length * d + (PANE_COLORS.length - 1) * gap;
      const left = x - 2 - wide;
      const cur = PANE_COLORS.indexOf(all.dockLook.color);
      const set = (i: number): void => this.store.update((q) => {
        q.dockLook = { ...q.dockLook, color: PANE_COLORS[(i + PANE_COLORS.length) % PANE_COLORS.length]! };
      });
      PANE_COLORS.forEach((c, i) => {
        const r = { x: left + i * (d + gap), y: m - d / 2, w: d, h: d };
        const id = `dock-${c}`;
        const bg = all.appearance.bg;
        s.box(r, { r: 3, fill: [paneEffectiveBg(c, bg)], ...(i === cur ? { shadow: [{ spread: 1, color: sf.bg }, { spread: 2, color: sf.hot }] } : { border: p.hot(id) ? sf.borderHot : alpha(sf.hot, 0.18) }) });
        const o = e(0.46);
        s.box({ x: r.x + (d - o) / 2, y: m - o / 2, w: o, h: o }, { r: o / 2, fill: [tintDot(paneBorder(c, bg), p.light)] });
        p.hots.push({ id, rect: r, press: () => (this.pressed('dock'), set(i), this.ui.changed()) });
        if (i === Math.max(0, cur)) p.ring('dock', r, 2);
      });
      p.controls.push({ id: 'dock', rect: { x: left, y: m - d / 2, w: wide, h: d }, press: () => set(cur + 1), key: (n) => (n === 'ArrowLeft' ? (set(cur - 1), true) : n === 'ArrowRight' ? (set(cur + 1), true) : false) });
    });
  }
}
