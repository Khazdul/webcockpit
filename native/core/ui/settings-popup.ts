// The Settings popup (src/chrome/popups/settings-popup.tsx): the settings
// that this app has.

import { PREVIEW, PREVIEW_AFTER, PREVIEW_ECHO, PREVIEW_PROMPT, type PreviewLine, colorChoices, groupDigits, parseHex } from '../../../src/chrome/appearance-model';
import { BALLOONS_ROW } from '../../../src/chrome/weather-model';
import type { SettingsStore } from '../../../src/settings/store';
import { type AppearanceSettings, CURSOR_STYLES, FONT_SIZE_MAX, FONT_SIZE_MIN, PADDING_MAX, PADDING_MIN, PADDING_STEP, SCROLLBACK_CHOICES } from '../../../src/settings/types';
import { mix } from '../../../src/theme/color';
import { FONTS, effectiveFont, fontChoices } from '../../../src/theme/fonts';
import { ANSI_NAMES, DOS_PALETTE, INPUT_COLORS, INPUT_COLOR_IDS, type NamedColor, TERMINAL_BG_PRESETS, TERMINAL_FG_PRESETS, backgroundPatch, backgroundTheme, presetName } from '../../../src/theme/presets';
import { inputHex } from '../look';
import type { MapFiles } from '../map-files';
import type { Bar } from './bar';
import { dockRows } from './dock-look';
import type { NoticeKind } from '../lab';
import { lab } from '../lab-now';
import { type Own, weatherOwn } from '../weather-own';
import { MAP_PAGES, type MapPage, mapperRows } from './mapper-rows';
import { HexField, Mixer } from './pickers';
import { type Option, Pen, Popup, alpha } from './popup';
import { type Rect, Svg, width, wrap } from './svg';
import type { Ui } from './ui';

const TABS = [
  { value: 'appearance', label: 'Appearance' },
  { value: 'text', label: 'Text' },
  { value: 'mapper', label: 'Mapper' },
  { value: 'docks', label: 'Docks' },
  { value: 'weather', label: 'Weather' },
  { value: 'notices', label: 'Notices' },
] as const;
type Tab = (typeof TABS)[number]['value'];
/** The tab chosen last. */
let tab: Tab = 'appearance';

const capital = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const colors = (presets: readonly NamedColor[], cur: string): Option<string>[] =>
  colorChoices(presets, cur).map((hex) => ({ value: hex, label: capital(presetName(presets, hex) ?? hex), swatch: hex }));

/** Whether what the web's UI pane shows is in the game text: this app's own setting. */
export interface EventLines {
  get(): boolean;
  set(on: boolean): void;
}

export class SettingsPopup extends Popup {
  readonly id = 'settings';
  protected readonly wide = 36.92;
  protected override readonly title = 'Settings';
  protected override readonly headRule = false;
  /** The palette colour chosen, and its hex field. */
  private sel: number | null = null;
  private readonly hex = new HexField((v) => this.setAnsi(v));
  private note = '';
  private noteTimer: ReturnType<typeof setTimeout> | null = null;
  private heights = { of: '', most: 0 };

  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly files: MapFiles, private readonly events: EventLines, private readonly updates: EventLines | null = null) {
    super(ui, bar, store);
  }

  private go(t: Tab): void {
    tab = t;
    this.toTop();
    this.ui.changed();
  }

  protected override fixed(p: Pen): void {
    const { e, sf } = p;
    const h = e(0.46 + 1.23 + 0.54) + 1;
    // In a narrow popup they stand closer, then in smaller letters.
    const names = TABS.reduce((w, t) => w + width(p.font(), t.label), 0);
    const room = p.at.w - 2 * e(0.615) - 2 * (TABS.length - 1);
    const pad = Math.max(e(0.25), Math.min(e(0.615), (room - names) / (2 * TABS.length)));
    const k = Math.min(1, (room - 2 * TABS.length * pad) / names);
    const f = p.font(k);
    let x = p.at.x + e(0.615);
    p.rule(p.y + h - 1);
    const from = x;
    for (const t of TABS) {
      const r = { x, y: p.y, w: width(f, t.label) + 2 * pad, h };
      const on = t.value === tab;
      p.text(x + pad, p.y + e(0.46), e(1.23), t.label, on ? sf.hot : p.hot(`tab-${t.value}`) ? sf.fg : mix(sf.faint, sf.dim, 0.5), { k });
      if (on) p.s.box({ x, y: p.y + h - 1, w: r.w, h: 1 }, { fill: [sf.fg] });
      p.hots.push({ id: `tab-${t.value}`, rect: r, press: () => (this.pressed('tabs'), this.go(t.value)) });
      if (on) p.ring('tabs', { ...r, x: r.x + 1, w: r.w - 2, y: r.y + 1, h: r.h - 2 });
      x += r.w + 2;
    }
    const step = (d: number): true => (this.go(TABS[(TABS.findIndex((t) => t.value === tab) + d + TABS.length) % TABS.length]!.value), true);
    p.controls.push({ id: 'tabs', rect: { x: from, y: p.y, w: x - from, h }, press: () => {}, key: (n) => (n === 'ArrowLeft' ? step(-1) : n === 'ArrowRight' ? step(1) : false) });
    p.y += h;
  }

  private page(t: Tab, p: Pen, only?: MapPage): void {
    p.y += p.e(0.615);
    if (t === 'appearance') this.appearance(p);
    else if (t === 'text') this.text(p);
    else if (t === 'mapper') mapperRows(p, this.store, this.files, only);
    else if (t === 'docks') this.docks(p);
    else if (t === 'weather') this.weather(p);
    else this.notices(p);
    p.y += p.e(0.46);
  }

  protected body(p: Pen): void {
    // As high as its highest page, so that a tab never moves it.
    const of = `${p.em}|${p.at.w}`;
    if (this.heights.of !== of) {
      const pages = TABS.flatMap((t): { value: Tab; only?: MapPage }[] => (t.value === 'mapper' ? MAP_PAGES.map((only) => ({ value: t.value, only })) : [t]));
      const most = pages.map((t) => {
        const q = new Pen(new Svg(p.at), this, { ...p.at, y: 0 }, p.em, p.sf, p.light);
        this.page(t.value, q, t.only);
        return q.y;
      });
      this.heights = { of, most: Math.max(...most) };
    }
    this.least = this.heights.most;
    this.page(tab, p);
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
    if (i !== null) this.hex.show(this.store.get().appearance.ansi[i]!);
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
    p.setting('Font', (x, m) => p.dropdown('font', x, m, fontChoices().map((id) => ({ value: id, label: FONTS[id].label, family: FONTS[id].family })), effectiveFont(a.font), (font) => this.setLook({ font })));
    p.setting('Size', (x, m) => p.slider('size', x, m, a.size, FONT_SIZE_MIN, FONT_SIZE_MAX, 'px', (size) => this.setLook({ size })));
    p.setting('Padding', (x, m) => p.slider('padding', x, m, a.padding, PADDING_MIN, PADDING_MAX, 'px', (padding) => this.setLook({ padding }), PADDING_STEP));
    p.setting('Font colour', (x, m) => p.dropdown('fg', x, m, colors(TERMINAL_FG_PRESETS, a.fg), a.fg.toLowerCase(), (fg) => this.setLook({ fg })));
    p.setting('Background', (x, m) => p.dropdown('bg', x, m, colors(TERMINAL_BG_PRESETS, a.bg), a.bg.toLowerCase(), (bg) => this.setLook(backgroundPatch(this.store.get().appearance.bg, bg))));
    p.setting('Input colour', (x, m) =>
      p.dropdown('ink', x, m, INPUT_COLOR_IDS.map((id) => ({ value: id, label: INPUT_COLORS[id].label, swatch: inputHex(id, a.fg, a.bg) })), a.inputColor, (inputColor) => this.setLook({ inputColor })),
    );
    p.setting('Bold brightens colours', (x, m) => p.toggle('bright', x, m, a.boldBright, (boldBright) => this.setLook({ boldBright })));
    const cur = all.output.scrollback;
    const lines = SCROLLBACK_CHOICES.includes(cur) ? SCROLLBACK_CHOICES : [...SCROLLBACK_CHOICES, cur].sort((q, r) => q - r);
    p.setting('Scrollback', (x, m) => p.dropdown('scrollback', x, m, lines.map((n) => ({ value: n, label: `${groupDigits(n)} lines` })), cur, (scrollback) => this.store.update({ output: { scrollback } })));
    const { updates } = this;
    if (updates) p.setting('Look for updates', (x, m) => p.toggle('updates', x, m, updates.get(), (on) => (updates.set(on), this.ui.changed())), { help: 'Asks GitHub now and then for a new version of the app' });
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
    // Another background or a reset changes the colours: the field follows, but not under who types in it.
    if (this.at !== 'hex') this.hex.show(a.ansi[this.sel]!);
    const free = this.hex.draw(p, 'hex', right, fy, this.at === 'hex' && !this.float);
    const i = this.sel;
    if (this.float) p.listAt = { x: right - all, y: fy, w: all, h: e(1.69) };
    p.button('mix', free - e(0.46), fy, 'Picker…', () => {
      this.float = this.float ? null : new Mixer('mix', a.ansi[i]!, (v) => (this.setAnsi(v), this.hex.show(v)));
    });
  }

  private preview(p: Pen, a: AppearanceSettings): void {
    const { e, sf, s, at } = p;
    // In the family chosen. (Hack is the menus' own.)
    const font = effectiveFont(a.font);
    const family = font === 'hack' ? undefined : FONTS[font].family;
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
        const head = family ? { family, size: e(k) } : p.font(k, 0, true);
        const w = bold ? width(head, text.slice(0, bold)) : 0;
        if (bold) s.text(x, y + line * 0.76, text.slice(0, bold), head, { color: a.ansi[a.boldBright ? 9 : 1]! });
        p.text(x + w, y, line, text.slice(bold), ansi === null ? a.fg : a.ansi[ansi]!, { k, family });
        y += line;
      };
      PREVIEW.forEach(put);
      const w = p.text(x, y, line, PREVIEW_PROMPT, a.fg, { k, family });
      p.text(x + w, y, line, PREVIEW_ECHO, inputHex(a.inputColor, a.fg, a.bg), { k, family });
      y += line;
      PREVIEW_AFTER.forEach(put);
    });
    p.y = r.y + r.h + e(0.15 * k);
  }

  // ---------------------------------------------------------------- text

  /** What the app adds to the game text, and the line one types on. */
  private text(p: Pen): void {
    const { input, appearance: a, mapper } = this.store.get();
    const { hiddenExits, exitWarnings } = lab.get().text;
    const say = (text: { hiddenExits?: boolean; exitWarnings?: boolean }): void => (lab.update({ text }), this.ui.changed());
    p.sub('In the game text', 0);
    p.setting('Event lines', (x, m) => p.toggle('events', x, m, this.events.get(), (on) => (this.events.set(on), this.ui.changed())), { help: 'Spells, kills and script reports' });
    p.setting('Hidden exits', (x, m) => p.toggle('hidden-exits', x, m, hiddenExits, (on) => say({ hiddenExits: on })), { help: 'The exits line names those the map knows' });
    p.setting('Exit warnings', (x, m) => p.toggle('exit-warnings', x, m, exitWarnings, (on) => say({ exitWarnings: on })), { help: 'Deadly, no way back and the like, after the exit' });
    p.setting('Room notes', (x, m) => p.toggle('notes', x, m, mapper.notes, (notes) => this.store.update({ mapper: { notes } })), { help: "The map's note on a room, while the Map pane is open" });
    p.sub('Where you type');
    p.setting('Auto-clear input', (x, m) => p.toggle('autoclear', x, m, input.autoClear, (autoClear) => this.store.update({ input: { autoClear } })));
    p.setting('Autosuggest', (x, m) => p.toggle('autosuggest', x, m, input.autosuggest, (autosuggest) => this.store.update({ input: { autosuggest } })));
    p.setting('Cursor style', (x, m) =>
      p.segmented('cursor', x, m, CURSOR_STYLES.map((c) => ({ value: c, label: c === 'beam' ? 'Bar' : capital(c) })), a.cursorStyle, (cursorStyle) => this.setLook({ cursorStyle })),
    );
    p.setting('Cursor blink', (x, m) => p.toggle('blink', x, m, a.cursorBlink, (cursorBlink) => this.setLook({ cursorBlink })));
  }

  // --------------------------------------------------------------- docks

  private docks(p: Pen): void {
    const { e, sf, at } = p;
    const k = 0.846;
    p.y += e(0.15 * k);
    for (const l of wrap(p.font(k), 'The look of every dock. A floating pane keeps its own look.', at.w - 2 * e(1.077 * k))) {
      p.text(at.x + e(1.077 * k), p.y, e(1.27 * k), l, sf.faint, { k });
      p.y += e(1.27 * k);
    }
    p.y += e(0.46 * k);
    dockRows(p, this.store, (label, ctl) => p.setting(label, ctl));
  }

  // ----------------------------------------------------------- weather

  /** Three switches, none under another (weather-own.ts). */
  private weather(p: Pen): void {
    const w = this.store.get().weather;
    const own = weatherOwn.get(w);
    const row = (key: 'enabled' | keyof Own, label: string, help: string, on: boolean, set: (on: boolean) => void): void =>
      p.setting(label, (x, m) => p.toggle(`weather-${key}`, x, m, on, set), { help });
    // (The two others stay as they are whatever is done with this one.)
    row('enabled', 'Weather behind the text', 'Behind the panes too. The map always has its weather.', w.enabled, (on) => (weatherOwn.fix(w), this.store.update((d) => void (d.weather.enabled = on))));
    const rowOwn = (key: keyof Own, label: string, help: string): void => row(key, label, help, own[key], (on) => (weatherOwn.set(w, key, on), this.ui.changed()));
    rowOwn('body', 'Character effects', 'What befalls your character: asleep, stunned, dying');
    rowOwn('balloons', BALLOONS_ROW.label, 'A companion in a hot-air balloon reacts to what happens in the game');
  }

  // ----------------------------------------------------------- notices

  private notices(p: Pen): void {
    const { on, kinds } = lab.get().notices;
    p.setting('Notices', (x, m) => p.toggle('notices', x, m, on, (v) => (lab.update({ notices: { on: v } }), this.ui.changed())), { help: BY_DESKTOP() ? 'From your desktop, while the app has not the keys' : "The number in the window's title, while the app has not the keys. Notices from the system itself come on Linux only so far" });
    const rows = (): void => {
      for (const [k, label, help] of NOTICES)
        p.setting(label, (x, m) => p.toggle(`notice-${k}`, x, m, kinds[k], (v) => (lab.update({ notices: { kinds: { [k]: v } } }), this.ui.changed())), { help });
    };
    if (on) rows();
    else p.s.group('opacity="0.45"', rows);
  }
}
/** Whether the system shows them itself: not made on Windows and macOS (platforms/<system>/src/notices.rs). */
const BY_DESKTOP = (): boolean => typeof host === 'undefined' || typeof host.system !== 'function' || host.system() === 'Linux';
const NOTICES: readonly [NoticeKind, string, string][] = [
  ['comm', 'Words to you', 'Tells, whispers, questions and emotes to you, and your name in a channel'],
  ['character', 'Your character', 'Attacked, under a third of your HP, stunned, poisoned, dead; a level, an achievement'],
  ['group', 'Your group', 'Somebody is badly hurt, joins, leaves or dies'],
  ['timers', 'Timers', 'What the Timers pane shows as ending soon, and what has ended'],
  ['client', 'The client', 'The connection is lost, a text from the game, words from scripts, a new version'],
];
