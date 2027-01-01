// History's Spotlights (src/chrome/frames/spotlights-wall.tsx, spotlights.css):
// kills, deaths, level-ups and achievements as a wall of cards, each with the
// game text of its moment. The filter is the settings' own; the Diary has it
// too. A card played, or all of them, is spotlight-viewer.ts.
//
// A card is a sheet drawn from its own corner: the wall turns without
// painting them again. Not as the web's: it turns a row of cards at a time.

import { type ReelEmpty, type Reel, ReelSource, type StillLine, reelLengthMs, spotStill } from '../../../src/player/spotlight-reel';
import { KIND_COLOR, KIND_PATH, type KindIcon } from '../../../src/player/icons';
import { fmtClock } from '../../../src/player/strip';
import { type ViewerTheme, themeColors } from '../../../src/player/viewer';
import type { RunLibrary } from '../../../src/runs/library';
import { SPOTLIGHT_PERIODS, type SpotlightSettings } from '../../../src/settings/types';
import { KIND_LABEL, PERIOD_LABELS, SPOTLIGHT_KINDS, SPOTLIGHT_PALETTE_TWEAK, type Spotlight } from '../../../src/share/spotlights';
import { type Color, isTrueColor } from '../../../src/core/types';
import { mix } from '../../../src/theme/color';
import { DOS_PALETTE } from '../../../src/theme/presets';
import { colorToCss } from '../../../src/ui/palette';
import { mixOklab } from '../look';
import { webMono } from './bar';
import type { Chosen } from './chosen';
import { CloudCount, type HistoryTab, TABS_H, drawTabs, tabOfKey } from './history-tabs';
import { Dialog, type Drawn, Flash, PageParts, nothing } from './kit';
import { type Button, GLASS_HOT, LK, WELL_IN, backButton, button, buttonWidth, label } from './lantern';
import type { Scenery } from './start';
import { type Rect, Svg, baseline, display, fit, serif, width, wrap } from './svg';
import type { Hot, Page, Ui, View } from './ui';

export interface SpotlightsHost {
  library(): Promise<RunLibrary | null>;
  filters(): SpotlightSettings;
  setFilters(f: Partial<SpotlightSettings>): void;
  characters: Chosen;
  tab(t: HistoryTab): void;
  /** Plays the reel from card `start`; `left` hears which one it was left at, and in which colours. */
  play(reel: Reel, start: number, theme: ViewerTheme, left: (at: number, theme: ViewerTheme) => void): void;
}
const EMPTY: Record<ReelEmpty | 'loading' | 'failed', string> = {
  no_data: 'No spotlights yet. Play a session, and your highlights (kills, deaths, level-ups and achievements) will be kept here, ready to replay.',
  filtered: 'No spotlights match your settings.',
  loading: 'Loading spotlights…',
  failed: 'Spotlights could not be loaded.',
};
const HINT = 'Turn on a kind or a character above, or choose a longer period.';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const cardDate = (us: number): string => {
  const d = new Date(us / 1000);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

/** A kind's drawing, `size` px. */
export const kindIcon = (s: Svg, x: number, y: number, size: number, kind: KindIcon, color: string, stroke = 1.8, opacity = 1): void =>
  void s.drawing(x, y, size, 24, `<path d="${KIND_PATH[kind]}"/>`, color, stroke, opacity);

type Stop = { group: 'kind'; at: number } | { group: 'char'; name: string | null } | { group: 'period' };
export interface Chip { id: string; label: string; on: boolean; sel: boolean; kind?: KindIcon; press(): void }

const [MIN, GAP, CARD] = [248, 14, 201];
const OPT = display(11.5, 0.14);
const chipWidth = (c: Pick<Chip, 'label' | 'kind'>): number => width(OPT, c.label) + 24 + (c.kind ? 21 : 0);
export const pillsWidth = (l: readonly Pick<Chip, 'label' | 'kind'>[]): number => l.reduce((w, c) => w + chipWidth(c), 0) + 2 * (l.length - 1) + 8;

/** Choices of which more than one may be on (`.wc-lk-seg`, pills). */
export function pills(s: Svg, hots: Hot[], x: number, y: number, list: Chip[], hot: string): void {
  s.box({ x, y, w: pillsWidth(list), h: 36 }, { r: 7, fill: ['rgba(6,5,4,.42)'], border: 'rgba(255,214,160,.12)', shadow: WELL_IN });
  x += 4;
  for (const c of list) {
    const b = { x, y: y + 4, w: chipWidth(c), h: 28 };
    if (c.on || c.sel) s.box(b, { r: 5, ...(c.on ? { fill: GLASS_HOT!, shadow: [{ y: 1, color: 'rgba(255,236,206,.42)', inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,.35)' }] } : {}), ...(c.sel ? { border: LK.skOn } : {}) });
    if (c.kind) kindIcon(s, x + 12, y + 11, 14, c.kind, KIND_COLOR[c.kind], 1.8, c.on ? 1 : 0.4);
    s.text(x + 12 + (c.kind ? 21 : 0), baseline(OPT, b.y + 8, 11.5), c.label, OPT, { color: c.on ? LK.on : hot === c.id ? LK.text : LK.item, shadow: c.on ? [{ blur: 8, color: 'rgba(255,196,128,.28)' }] : [] });
    hots.push({ id: c.id, rect: b, press: () => c.press() });
    x += b.w + 2;
  }
}

export class SpotlightsPage implements Page {
  private source: ReelSource | null = null;
  private names: readonly string[] = [];
  private reel: Reel | null = null;
  private lengthMs = 0;
  private empty: ReelEmpty | 'loading' | 'failed' = 'loading';
  private readonly stills = new Map<string, StillLine[]>();
  private at = 0;
  private from = 0;
  /** The chosen card is brought into view. */
  private seek = true;
  private cols = 1;
  private rows = 1;
  private zone: 'wall' | 'filter' = 'wall';
  private stop = 0;
  private theme: ViewerTheme = 'default';
  /** Which load is the latest; `busy`: it is on its way, and a card asked for meanwhile (null: all). */
  private seq = 0;
  private busy = false;
  private want: string | null | undefined;
  private gone = false;
  private readonly cards = new Map<string, { key: string; svg: string }>();
  private readonly parts = new PageParts();
  private readonly flash: Flash;
  private readonly count: CloudCount;

  constructor(private readonly ui: Ui, private readonly scenery: Scenery, private readonly h: SpotlightsHost) {
    this.flash = new Flash(ui);
    this.count = new CloudCount(ui, () => h.library(), () => ((this.source = null), void this.load()));
    void this.load();
  }

  /** The wall for the filter: the chosen card stays when it still passes. */
  private async load(): Promise<void> {
    const my = ++this.seq;
    this.busy = true;
    try {
      if (!this.source) {
        const lib = await this.h.library();
        if (!lib) throw new Error('the storage could not be opened');
        this.names = await lib.characters();
        this.source = new ReelSource(lib);
      }
      const r = await this.source.load(this.h.characters.over(this.h.filters(), this.names), Date.now() * 1000);
      if (my !== this.seq || this.gone) return;
      const id = this.want === undefined ? this.reel?.spots[this.at]?.id : this.want;
      [this.reel, this.empty] = 'empty' in r ? [null, r.empty] : [r, 'filtered'];
      this.lengthMs = this.reel ? reelLengthMs(this.reel) : 0;
      const at = this.reel?.spots.findIndex((s) => s.id === id) ?? -1;
      this.at = Math.max(0, at);
      this.seek = true;
      if (at < 0) this.from = 0;
      const play = this.want === null || (this.want !== undefined && at >= 0);
      this.want = undefined;
      this.busy = false;
      if (play && this.ui.top === this) this.play(this.at);
    } catch {
      if (my !== this.seq || this.gone) return;
      this.busy = false;
      this.want = undefined;
      if (this.reel) this.flash.show(EMPTY.failed, true);
      else this.empty = 'failed';
    }
    this.ui.changed();
  }
  private leave(): void {
    if (this.gone) return;
    this.gone = true;
    this.count.close();
    this.flash.clear();
    this.ui.pop(this);
  }
  private go(t: HistoryTab): void {
    if (t === 'spotlights') return;
    this.leave();
    this.h.tab(t);
  }
  private get many(): number {
    return this.reel?.spots.length ?? 0;
  }
  private play(i: number, all = false): void {
    const { reel } = this;
    if (!reel?.spots[i]) return;
    this.zone = 'wall';
    // (What is shown is the old filter's until the new wall is there.)
    if (this.busy) return void (this.want = all ? null : reel.spots[i]!.id);
    this.choose(i);
    this.h.play(reel, i, this.theme, (at, theme) => {
      this.theme = theme;
      this.choose(at);
    });
  }
  private choose(i: number): void {
    this.at = Math.max(0, Math.min(this.many - 1, i));
    this.seek = true;
    this.ui.changed();
  }

  // ------------------------------------------------------------- the filter

  private get stops(): Stop[] {
    return [...SPOTLIGHT_KINDS.map((_, at): Stop => ({ group: 'kind', at })), { group: 'char', name: null }, ...this.names.map((name): Stop => ({ group: 'char', name })), { group: 'period' }];
  }
  private patch(f: Partial<SpotlightSettings> | null): void {
    if (f) this.h.setFilters(f);
    void this.load();
    this.ui.changed();
  }
  private press(i: number): void {
    const s = this.stops[i]!;
    this.stop = i;
    const f = this.h.filters();
    if (s.group === 'char') return this.h.characters.press(s.name, this.names), this.patch(null);
    if (s.group === 'period') return this.period();
    const { key } = SPOTLIGHT_KINDS[s.at]!;
    this.patch({ [key]: !f[key] });
  }
  private period(): void {
    const now = this.h.filters().period;
    const dialog: Dialog = new Dialog(this.ui, {
      title: 'Period', wide: 340, buttons: [],
      rows: SPOTLIGHT_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], ...(p === now ? { note: 'chosen' } : {}), run: () => (dialog.done(), p !== now && this.patch({ period: p })) })),
      cancel: () => dialog.done(),
      outside: () => dialog.done(),
    });
    this.ui.push(dialog);
  }
  private toFilter(): void {
    if (!this.reel && this.empty !== 'filtered') return;
    this.zone = 'filter';
    this.ui.changed();
  }

  key(name: string, text: string): void {
    const tab = tabOfKey(text);
    if (tab) return this.go(tab);
    this.ui.changed();
    const k = text.toLowerCase();
    if (k === 'p') return this.play(0, true);
    if (k === 'f') return this.toFilter();
    if (this.zone === 'filter') return this.filterKey(name, text);
    if (name === 'Escape') return this.leave();
    if (name === 'Tab' || name === 'Shift+Tab' || (name === 'ArrowUp' && this.at < this.cols)) return this.toFilter();
    if (name === 'Enter' || name === 'NumpadEnter' || text === ' ') return this.play(this.at);
    const page = this.cols * Math.max(1, this.rows);
    const to = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -this.cols, ArrowDown: this.cols, PageUp: -page, PageDown: page, Home: -Infinity, End: Infinity }[name];
    if (to !== undefined) this.choose(this.at + to);
  }
  private filterKey(name: string, text: string): void {
    const { stops } = this;
    if (name === 'Escape' || name === 'ArrowDown') return void (this.zone = 'wall');
    if (name === 'Enter' || name === 'NumpadEnter' || text === ' ') return this.press(this.stop);
    if (name === 'ArrowLeft' || name === 'ArrowRight') return void (this.stop = Math.max(0, Math.min(stops.length - 1, this.stop + (name === 'ArrowLeft' ? -1 : 1))));
    if (name !== 'Tab' && name !== 'Shift+Tab') return;
    const groups = ['kind', 'char', 'period'];
    const g = groups.indexOf(stops[this.stop]!.group) + (name === 'Tab' ? 1 : 2);
    this.stop = stops.findIndex((s) => s.group === groups[g % 3]);
  }

  // ---------------------------------------------------------------- drawing

  draw(v: View): Drawn {
    const { parts, ui } = this;
    const d = nothing();
    d.sheets.push(...this.scenery.sheets(v, 'none'));
    const m = Math.round(Math.max(12, Math.min(28, v.w * 0.019)));
    const b = { x: m, y: m, w: Math.round(v.w - 2 * m), h: Math.round(v.h - 2 * m) };
    parts.box(d, 'hist-box', 6, b, 'History', v, 'rgba(19,17,13,.84)');
    const at = { x: b.x + 31, y: b.y + 53 + TABS_H, w: b.w - 62 };
    parts.put(d, ui, 'spw-back', 7, { x: b.x + 8, y: b.y + 10, w: 110, h: 40 }, 0, (s, hots) => backButton(s, hots, b, ui.hot, () => this.leave()));
    drawTabs(d, parts, ui, b, 'spotlights', (t) => this.go(t));
    const top = this.reel || this.empty === 'filtered' ? this.filter(d, at) + 16 : at.y;
    const foot = b.y + b.h - 68;
    this.wall(d, { x: at.x, y: top, w: at.w, h: foot - 10 - top });
    parts.put(d, ui, 'spw-foot', 7, { x: at.x, y: foot, w: at.w, h: 56 }, [this.many, this.lengthMs, this.count.state, this.flash.text, this.flash.bad], (s, hots) => {
      const f = serif(16);
      s.raw(`<rect x="${at.x}" y="${foot}" width="${at.w}" height="1" fill="${LK.rule}"/>`);
      const all: Button = { id: 'play-all', label: 'Play all', letter: 'p', icon: 'play', primary: true, disabled: !this.many, press: () => this.play(0, true) };
      button(s, hots, at.x, foot + 13, all, ui.hot);
      let x = at.x + buttonWidth(all) + 14;
      const sum = this.many ? `${this.many} spotlight${this.many === 1 ? '' : 's'} · ${fmtClock(this.lengthMs, true)}` : '';
      s.text(x, baseline(f, foot + 13, 34), sum, f, { color: LK.dim });
      if (sum) x += width(f, sum) + 14;
      this.count.draw(s, x, foot + 13);
      if (this.flash.text) s.text(at.x + at.w, baseline(serif(15), foot + 13, 34), this.flash.text, serif(15), { color: this.flash.bad ? LK.flashFail : LK.flash, anchor: 'end' });
    });
    return d;
  }

  /** The filter row, in as many lines as it needs; gives where it ends. */
  private filter(d: Drawn, at: { x: number; y: number; w: number }): number {
    const { ui, names } = this;
    const f = this.h.filters();
    const cur = this.zone === 'filter' ? this.stop : -1;
    const kinds: Chip[] = SPOTLIGHT_KINDS.map((k, i) => ({ id: `spw-${k.kind}`, label: k.label, kind: k.kind, on: f[k.key], sel: cur === i, press: () => this.press(i) }));
    const on = this.h.characters.on(names);
    const first = kinds.length;
    const chars: Chip[] = [null, ...names].map((name, i) => ({ id: `spw-char-${i}`, label: name ?? 'All', on: name === null ? !on.length : on.includes(name), sel: cur === first + i, press: () => this.press(first + i) }));
    type Part = { w: number; draw(s: Svg, hots: Hot[], x: number, y: number): void };
    const cap = display(10.5, 0.22);
    const list: Part[] = [{ w: 21 + width(cap, 'FILTER'), draw: (s, _h, x, y) => {
      const color = cur >= 0 ? LK.dim : LK.faint;
      s.icon(x, y + 11, 14, 'filter', color);
      label(s, x + 21, baseline(cap, y + 12.75, 10.5), 'FILTER', 'f', cap, { color });
    } }];
    const pill = (l: Chip[]): Part => ({ w: pillsWidth(l), draw: (s, hots, x, y) => pills(s, hots, x, y, l, ui.hot) });
    list.push(pill(kinds));
    let some: Chip[] = [];
    for (const c of chars) {
      if (some.length && pillsWidth([...some, c]) > at.w) list.push(pill(some)), (some = []);
      some.push(c);
    }
    list.push(pill(some));
    const none = serif(15);
    if (!names.length) list.push({ w: width(none, 'No characters recorded yet.'), draw: (s, _h, x, y) => void s.text(x, baseline(none, y, 36), 'No characters recorded yet.', none, { color: LK.faint }) });
    const last = this.stops.length - 1;
    const pf = serif(16, false);
    list.push({ w: 150, draw: (s, hots, x, y) => {
      const r = { x, y, w: 150, h: 36 };
      const lit = cur === last || ui.hot === 'spw-period';
      s.box(r, { r: 5, fill: ['rgba(5,4,3,.62)'], border: cur === last ? LK.skOn : 'rgba(255,214,160,.12)', shadow: WELL_IN });
      s.text(x + 12, baseline(pf, y, 36), PERIOD_LABELS[f.period], pf, { color: lit ? LK.on : LK.text });
      s.icon(x + 126, y + 11, 14, 'down', LK.dim, 1.6);
      hots.push({ id: 'spw-period', rect: r, press: () => this.press(last) });
    } });
    const lines: Part[][] = [[]];
    const wide = (l: Part[]): number => l.reduce((w, p) => w + p.w, 0) + 14 * (l.length - 1);
    for (const p of list) (lines.at(-1)!.length && wide([...lines.at(-1)!, p]) > at.w ? lines[lines.push([]) - 1]! : lines.at(-1)!).push(p);
    const h = lines.length * 46 - 10;
    this.parts.put(d, ui, 'spw-filter', 7, { x: at.x, y: at.y - 2, w: at.w, h: h + 6 }, [f, on, names, cur], (s, hots) => lines.forEach((l, i) => {
      let x = at.x + Math.max(0, (at.w - wide(l)) / 2);
      for (const p of l) p.draw(s, hots, x, at.y + i * 46), (x += p.w + 14);
    }));
    return at.y + h;
  }

  private wall(d: Drawn, r: Rect): void {
    const { ui, reel } = this;
    if (!reel) {
      this.cards.clear();
      const [f, small] = [serif(19), serif(16.5)];
      const lines = wrap(f, EMPTY[this.empty], Math.min(588, r.w), true);
      this.parts.put(d, ui, 'spw-empty', 7, { x: r.x, y: r.y + 80, w: r.w, h: lines.length * 27 + 50 }, this.empty, (s) => {
        lines.forEach((l, i) => s.text(r.x + r.w / 2, baseline(f, r.y + 90 + i * 27, 27), l, f, { color: this.empty === 'failed' ? LK.danger : LK.dim, anchor: 'middle' }));
        if (this.empty === 'filtered') s.text(r.x + r.w / 2, baseline(small, r.y + 98 + lines.length * 27, 23), HINT, small, { color: LK.faint, anchor: 'middle' });
      });
      return;
    }
    const room = r.w - 14;
    const cols = (this.cols = Math.max(1, Math.floor((room + GAP) / (MIN + GAP))));
    const w = Math.floor((room - GAP * (cols - 1)) / cols);
    const all = Math.ceil(this.many / cols);
    const step = CARD + GAP;
    const rows = (this.rows = Math.max(1, Math.floor((r.h + GAP) / step)));
    if (this.seek) {
      this.seek = false;
      const row = Math.floor(this.at / cols);
      this.from = Math.max(row - rows + 1, Math.min(this.from, row));
    }
    this.from = Math.max(0, Math.min(this.from, all - rows));
    const wheel = (k: number): void => ((this.from = Math.max(0, Math.min(all - rows, this.from + Math.sign(k)))), ui.changed());
    d.hots.push({ id: 'spw-wall', cursor: 'default', rect: r, wheel });
    const seen = new Set<string>();
    // (At the end the last row stands at the foot, and the one at the top is cut.)
    const down = this.from > 0 && this.from === all - rows ? r.h + GAP - rows * step : 0;
    for (let i = Math.max(0, this.from - (down > GAP ? 1 : 0)) * cols; i < this.many; i++) {
      const top = r.y + (Math.floor(i / cols) - this.from) * step + down;
      const y = Math.max(r.y, top);
      const from = y - top;
      const h = Math.min(CARD, r.y + r.h - top) - from;
      if (h <= 0) break;
      const at = { x: r.x + (i % cols) * (w + GAP), y, w, h };
      const id = `spw-card-${i}`;
      seen.add(id);
      const spot = reel.spots[i]!;
      const lit = i !== this.at ? '' : this.zone === 'wall' ? 'on' : 'idle';
      const key = JSON.stringify([spot.id, i, w, from, h, lit, ui.hot === id, this.theme]);
      let c = this.cards.get(id);
      if (c?.key !== key) this.cards.set(id, (c = { key, svg: this.card(reel, i, w, from, h, lit, ui.hot === id) }));
      d.sheets.push({ id, z: 7, rect: at, svg: c.svg });
      d.hots.push({ id, rect: at, press: (_x, _y, clicks) => (clicks > 1 ? this.play(i) : ((this.zone = 'wall'), this.choose(i))), wheel });
    }
    for (const id of [...this.cards.keys()]) if (!seen.has(id)) this.cards.delete(id);
    if (all <= rows) return;
    const h = Math.max(28, (r.h * rows) / all);
    const bar = { x: r.x + r.w - 6, y: r.y + ((r.h - h) * this.from) / (all - rows), w: 5, h };
    this.parts.put(d, ui, 'spw-bar', 7, bar, 0, (s) => s.box(bar, { r: 2.5, fill: ['rgba(255,214,160,.22)'] }));
  }

  /** `from`, `h`: the part of it that is seen. */
  private card(reel: Reel, i: number, w: number, from: number, h: number, lit: '' | 'on' | 'idle', hot: boolean): string {
    const spot: Spotlight = reel.spots[i]!;
    const s = new Svg({ x: 0, y: from, w, h });
    s.box({ x: 0, y: 0, w, h: CARD }, { r: 5, fill: [{ deg: 180, stops: [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }], shadow: [{ y: 1, color: 'rgba(255,207,143,.12)', inset: true }, { spread: 1, color: 'rgba(255,207,143,.04)', inset: true }] });
    const [kf, nf] = [display(10.5, 0.2), display(11, 0.1)];
    kindIcon(s, 14, 12, 15, spot.kind, KIND_COLOR[spot.kind], 1.8, lit ? 1 : 0.8);
    s.text(36, baseline(kf, 14.25, 10.5), KIND_LABEL[spot.kind].toUpperCase(), kf, { color: KIND_COLOR[spot.kind], opacity: lit ? 1 : 0.8 });
    s.text(w - 14, baseline(nf, 14, 11), String(i + 1), nf, { color: lit === 'on' ? LK.dim : LK.faint, anchor: 'end' });
    this.still(s, { x: 14, y: 37, w: w - 28, h: 76.5 }, reel, i, lit || hot ? 1 : 0.72);
    const lf = display(16, 0.04);
    let lines = wrap(lf, spot.label, w - 28);
    if (lines.length > 2) lines = [lines[0]!, fit(lf, lines.slice(1).join(' '), w - 28)];
    lines.forEach((l, k) => s.text(14, baseline(lf, 124.5 + k * 20, 20), fit(lf, l, w - 28), lf, { color: lit === 'on' ? LK.on : lit ? mix(LK.item, LK.on, 0.55) : LK.item, shadow: lit === 'on' ? [{ blur: 10, color: 'rgba(255,196,128,.28)' }] : [] }));
    const [bf, mf] = [display(11.5, 0.12), serif(15.5)];
    const y = baseline(mf, 169.5, 18.6);
    s.text(14, y, spot.character, bf, { color: lit === 'on' ? LK.on : LK.text });
    const x = 14 + width(bf, spot.character);
    s.text(x, y, fit(mf, `${spot.level !== undefined ? ` · level ${spot.level}` : ''} · ${cardDate(spot.atUs)}`, w - 14 - x), mf, { color: LK.dim });
    return s.toString();
  }

  /** The game text at the moment, its last lines, in the viewer's colours. */
  private still(s: Svg, r: Rect, reel: Reel, i: number, opacity: number): void {
    const { id } = reel.spots[i]!;
    let lines = this.stills.get(id);
    if (!lines) this.stills.set(id, (lines = spotStill(reel, i)));
    const theme = themeColors(this.theme);
    const fg = theme?.fg ?? '#c0c0c0';
    const color = (c: Color, bold: boolean): string => {
      if (isTrueColor(c) || c < 0 || c >= 16) return colorToCss(c);
      const n = bold && c < 8 ? c + 8 : c;
      return (theme ? undefined : SPOTLIGHT_PALETTE_TWEAK[n]) ?? DOS_PALETTE[n]!;
    };
    const f = webMono(11);
    const cw = width(f, '0');
    const most = Math.floor((r.w - 20) / cw);
    const fade = s.def((q) => `<linearGradient id="${q}" gradientUnits="userSpaceOnUse" x1="0" y1="${r.y}" x2="0" y2="${r.y + 18}"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff"/></linearGradient>`);
    const mask = s.def((q) => `<mask id="${q}" maskUnits="userSpaceOnUse" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${fade}"/></mask>`);
    s.group(`mask="${mask}" opacity="${opacity}"`, () => {
      s.box(r, { r: 4, border: 'rgba(255,214,160,.07)', fill: [theme?.bg ?? 'rgba(4,3,2,.9)'], shadow: [{ y: 1, blur: 3, color: 'rgba(0,0,0,.7)', inset: true }] });
      lines!.forEach((l, k) => {
        const y = baseline(f, r.y + r.h - 7 - (lines!.length - k) * 15.62, 15.62);
        const cut = [...l.text].length > most ? most - 1 : Infinity;
        const put = (from: number, to: number, c: string, more: { bold?: boolean; italic?: boolean } = {}): void => {
          const t = l.text.slice(from, Math.min(to, cut));
          if (t.trim()) s.text(r.x + 10 + from * cw, y, t, { ...f, ...more }, { color: c });
        };
        if (l.cmd) put(0, l.text.length, mixOklab(fg, '#7fb2e6', 55));
        else {
          let at = 0;
          for (const q of l.runs) {
            put(at, q.start, fg);
            const c = q.inverse ? q.bg : q.fg;
            put(q.start, q.end, c !== undefined ? color(c, !!q.bold) : q.bold ? (this.theme === 'paper' ? fg : '#ffffff') : fg, { ...(q.bold ? { bold: true } : {}), ...(q.italic ? { italic: true } : {}) });
            at = q.end;
          }
          put(at, l.text.length, fg);
        }
        if (cut !== Infinity) s.text(r.x + 10 + cut * cw, y, '…', f, { color: fg });
      });
    });
  }
}
