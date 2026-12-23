// The menu bar at the right end of the input row (src/menubar/menubar.ts):
// clock, link dot, the seven buttons, their tooltips, and the Disconnected
// notice left of it. It is drawn again only when something it shows has
// changed: no line of text comes near it.

import type { ConnState } from '../../../src/core/types';
import type { Transition } from '../../../src/gmcp/clock';
import { CLOCK_APPROX_CELLS, CLOCK_CELLS, RING_R, barClockView, nextRingStepAt } from '../../../src/menubar/bar-clock';
import { ICON } from '../../../src/menubar/icons';
import { type LinkInput, NO_RTT_MS, captureNote, clockTip, linkDot, linkTip, showDisconnected } from '../../../src/menubar/status-text';
import { TIP_DELAY_MS } from '../../../src/menubar/tooltip';
import type { SettingsStore } from '../../../src/settings/store';
import { isLight, mix } from '../../../src/theme/color';
import { type SurfaceColors, surfaceColors } from '../../../src/theme/surface';
import { nominalCell } from '../../../src/theme/cells';
import type { Settings } from '../../../src/settings/types';
import { type Font, type Rect, type Shadow, Svg, baseline, mono, width } from './svg';
import type { Hot, Page, Sheet, Ui, View } from './ui';

export type BarButton = 'profile' | 'scripts' | 'settings' | 'panes' | 'fullscreen' | 'exit';

export interface BarHost {
  store: SettingsStore;
  /** False on the start page. */
  shown(): boolean;
  /** The row's end the bar has, in logical px: `y` and `h` are the text's, `foot` where the row ends. */
  place(): { right: number; y: number; h: number; top: number; foot: number; cw: number; notice: boolean } | null;
  clock(): Transition | null;
  profile(): string;
  capture(): string;
  /** Cells kept from the typed line: the bar's, and for a while the notice's. */
  keep(cells: number, notice: number): void;
  /** The popup that is open. */
  open(): string | null;
  press(b: BarButton): void;
  reconnect(): void;
  /** A new version of the app: what its mark's tooltip says, or none (core/update.ts). */
  update?(): string | null;
  /** It is on its way. */
  updateWaits?(): boolean;
  pressUpdate?(): void;
}

/** The web's cell (src/theme/cells.ts): its letters' size, which the popups are measured in, and its height. */
export const webCell = (s: Readonly<Settings>, dpr: number): { px: number; h: number } => nominalCell({ ...s.appearance, font: 'hack' }, dpr, 'css');
export const webFont = (s: Readonly<Settings>, dpr: number): number => webCell(s, dpr).px;

/** The code font as Chromium sets it: every letter a whole px wide (`track`: letter spacing, em). */
export function webMono(size: number, bold = false, track = 0): Font {
  const wide = 0.60205 * size; // Hack
  return { ...mono(size, bold), track: track + (Math.round(wide) - wide) / size };
}

/** A CSS `box-shadow`. */
export const shadows = (css: string): Shadow[] =>
  css.split(/,(?![^(]*\))/).map((part) => {
    const color = /rgba?\([^)]*\)|#\w+/.exec(part)![0];
    const [x = 0, y = 0, blur = 0, spread = 0] = part.replace(color, '').replace('inset', '').trim().split(/\s+/).map(parseFloat);
    return { x, y, blur, spread, color, inset: part.includes('inset') };
  });

const DOT = 1;
const SEP = 1;
const BUTTON = 2.5;
const NOTICE = 12 + 1 + 17 + 1; // `Disconnected`, a gap, the button, a gap
const UNSAVED = 11; // `Not saved`, and a gap on each side
const UPDATE = 8; // `Update`, and a gap on each side
const cellsOf = (approx: boolean): number => Math.ceil((approx ? CLOCK_APPROX_CELLS : CLOCK_CELLS) + DOT + 2 * SEP + 6 * BUTTON);
const BUTTONS: readonly (BarButton | 'sep')[] = ['sep', 'profile', 'scripts', 'settings', 'sep', 'panes', 'fullscreen', 'exit'];

export class Bar implements Page {
  /** The places of the last drawing: an open popup lets the bar be pressed. */
  hots: Hot[] = [];
  /** Fullscreen now, as the window says. */
  full = false;
  private readonly at = new Map<string, Rect>();
  private tip = '';
  private tipTimer: ReturnType<typeof setTimeout> | null = null;
  private over = '';
  /** Pressed: its tooltip waits until the mouse has been away. */
  private quiet = '';
  private clockTimer: ReturnType<typeof setTimeout> | null = null;
  private clockKey = '';
  private conn: ConnState = 'idle';
  private linkMs: number | null = null;
  private suspect = false;
  private overdue = false;
  /** Why something is not on the disk. */
  private notSaved: string | null = null;
  private rttTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly h: BarHost, private readonly ui: Ui) {}

  // ---------------------------------------------------------------- state

  state(conn: ConnState): void {
    const prev = this.conn;
    if (conn === prev) return;
    this.conn = conn;
    this.measure();
    if (conn === 'connecting') [this.linkMs, this.suspect, this.overdue] = [null, false, false];
    const on = (c: ConnState): boolean => c === 'login' || c === 'playing';
    if (on(conn) && on(prev)) return this.ui.changed();
    if (this.rttTimer) clearTimeout(this.rttTimer);
    this.rttTimer = on(conn)
      ? setTimeout(() => {
          this.overdue = true;
          this.ui.changed();
        }, NO_RTT_MS)
      : null;
    this.ui.changed();
  }
  unsaved(why: string | null): void {
    this.notSaved = why;
    this.measure();
    this.ui.changed();
  }
  private cells(approx: boolean): number {
    return cellsOf(approx) + (this.notSaved === null ? 0 : UNSAVED) + (this.h.update?.() ? UPDATE : 0);
  }
  link(ms: number | null, suspect: boolean): void {
    const [dot, tip] = [linkDot(this.input()), linkTip(this.input())];
    [this.linkMs, this.suspect] = [ms, suspect];
    if (linkDot(this.input()) !== dot || (this.tip === 'bar-dot' && linkTip(this.input()) !== tip)) this.ui.changed();
  }
  private input(): LinkInput {
    return { conn: this.conn, live: this.conn !== 'idle', linkMs: this.linkMs, linkSuspect: this.suspect, rttOverdue: this.overdue, capture: this.h.capture() };
  }
  /** The bar's size now, before the panes are laid out. */
  measure(): void {
    this.h.keep(this.cells(barClockView(this.h.clock(), Date.now()).sync === 'hour'), showDisconnected(this.conn, true) ? NOTICE : 0);
  }

  /** The clock was set, or time went: drawn when it shows something else, and woken for its next step. */
  clock(): void {
    if (this.clockTimer) clearTimeout(this.clockTimer);
    this.clockTimer = null;
    if (!this.h.shown()) return;
    const now = Date.now();
    const t = this.h.clock();
    const tip = this.tip === 'bar-clock';
    const key = JSON.stringify([barClockView(t, now), tip && clockTip(t, now)]);
    if (key !== this.clockKey) {
      this.measure();
      this.ui.changed();
    }
    this.clockKey = key;
    if (!t) return;
    const second = 1000 - (now % 1000) + 5;
    const step = !tip && t.precision === 'minute' ? nextRingStepAt(t, now) : null;
    this.clockTimer = setTimeout(() => this.clock(), step !== null && step > now ? step - now + 5 : second);
  }

  // -------------------------------------------------------------- tooltips

  hideTip(): void {
    if (this.tipTimer) clearTimeout(this.tipTimer);
    this.tipTimer = null;
    if (this.tip) this.ui.changed();
    this.tip = '';
  }
  private hover(id: string, on: boolean): void {
    if (!on && this.over !== id) return;
    this.over = on ? id : '';
    this.hideTip();
    if (!on) this.quiet = '';
    if (!on || this.quiet === id) return;
    this.tipTimer = setTimeout(() => {
      this.tip = id;
      this.ui.changed();
      if (id === 'bar-clock') this.clock();
    }, TIP_DELAY_MS);
  }
  private tipText(id: string): string {
    switch (id) {
      case 'bar-clock': {
        const { capture } = this.input();
        return clockTip(this.h.clock(), Date.now(), linkDot(this.input()) === 'off' ? captureNote(capture) : '');
      }
      case 'bar-unsaved':
        return `Not saved: ${this.notSaved}`;
      case 'bar-update':
        return this.h.update?.() ?? '';
      case 'bar-dot':
        return linkDot(this.input()) === 'off' ? '' : linkTip(this.input());
      case 'bar-profile':
        return `Profile: ${this.h.profile()}`;
      case 'bar-scripts':
        return 'Scripts';
      case 'bar-settings':
        return 'Settings';
      case 'bar-panes':
        return 'Panes';
      case 'bar-fullscreen':
        return this.full ? 'Exit fullscreen' : 'Fullscreen';
      case 'bar-exit':
        return 'Exit to main menu';
    }
    return '';
  }

  /** Where a popup goes: over this button, by the bar's end (popup.ts `placePopup`). */
  anchor(b: BarButton): { left: number; top: number; right: number } {
    const [i, bar] = [this.at.get(b), this.at.get('bar')];
    return { left: i?.x ?? 0, top: bar?.y ?? 0, right: bar ? bar.x + bar.w : 0 };
  }

  // --------------------------------------------------------------- drawing

  draw(v: View): { sheets: Sheet[]; hots: Hot[] } {
    this.hots = [];
    const t = this.h.clock();
    const now = Date.now();
    const clock = barClockView(t, now);
    const cells = this.cells(clock.sync === 'hour');
    const p = this.h.shown() ? this.h.place() : null;
    if (!p) return { sheets: [], hots: [] };

    const settings = this.h.store.get();
    const light = isLight(settings.appearance.bg);
    const sf = surfaceColors(settings.appearance.bg);
    const icon = light ? sf.dim : sf.icon;
    const wash = light ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.07)';
    const { cw } = p;
    // As high as the web's row, in the middle of the app's.
    const { h } = webCell(settings, v.dpr);
    const y = Math.round((p.y + (p.h - h) / 2) * v.dpr) / v.dpr;
    const left = p.right - (cells + (p.notice ? NOTICE : 0)) * cw;
    const area = { x: left, y: p.top, w: p.right - left, h: p.foot - p.top };
    const s = new Svg(area, v.dpr);
    const hot = (id: string, r: Rect, press?: () => void): void => {
      this.hots.push({ id, rect: r, ...(press ? { press } : {}), over: (on) => this.hover(id, on) });
    };
    if (p.notice) this.notice(s, left, y, h, cw, sf, light, webFont(settings, v.dpr));

    let x = p.right - cells * cw;
    this.at.set('bar', { x, y, w: cells * cw, h });
    if (this.notSaved !== null) {
      const f = webMono(webFont(settings, v.dpr), true);
      s.text(x + cw, baseline(f, y, h), 'Not saved', f, { color: sf.danger });
      hot('bar-unsaved', { x, y, w: UNSAVED * cw, h });
    }
    if (this.h.update?.()) {
      const f = webMono(webFont(settings, v.dpr));
      const from = x + (this.notSaved === null ? 0 : UNSAVED * cw);
      s.text(from + cw, baseline(f, y, h), 'Update', f, { color: this.ui.hot === 'bar-update' ? sf.hot : this.h.updateWaits?.() ? icon : light ? '#94600a' : '#ffd75f' });
      hot('bar-update', { x: from, y, w: UPDATE * cw, h }, () => (this.hideTip(), this.h.pressUpdate?.()));
    }
    // Right to left in the bar's cells: what is over is before the clock.
    x = p.right - (DOT + 2 * SEP + 6 * BUTTON + (clock.sync === 'hour' ? 1 : 0) + 2) * cw;
    hot('bar-clock', { x: x - cw, y, w: (clock.sync === 'hour' ? 4 : 3) * cw, h });
    const side = Math.min(2 * cw, h);
    const ring = (body: string): void => void s.raw(`<g transform="translate(${x + cw - side / 2} ${y + (h - side) / 2}) scale(${side / 24})" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>`);
    if (clock.sync !== 'none') {
      const day = clock.period === 'day';
      const [arc, glyph] = day ? (light ? ['#8f5f0c', '#94600a'] : ['#d9a54a', '#e0a336']) : light ? ['#2a64a8', '#2a64a8'] : ['#5b93d6', '#5b93d6'];
      ring(`<path d="${clock.ring}" stroke="${arc}" stroke-width="1.35"/><path d="${clock.glyph}" ${day ? `stroke="${glyph}" stroke-width="1.5"` : `fill="${glyph}"`}/>`);
    } else if (this.ui.hot === 'bar-clock') {
      ring(`<circle cx="12" cy="12" r="${RING_R}" stroke="${light ? 'rgba(0,0,0,.22)' : sf.border}" stroke-width="1.35" stroke-dasharray="2 2.2"/>`);
    }
    x += 2 * cw;
    if (clock.sync === 'hour') {
      const f = webMono(webFont(settings, v.dpr) * 0.87);
      s.text(x + cw / 2 - cw * 0.1, baseline(f, y - h * 0.04, h), '~', f, { color: icon, anchor: 'middle' });
      x += cw;
    }
    const dot = linkDot(this.input());
    if (dot !== 'off') {
      const d = h * 0.3;
      s.box({ x: x + (cw - d) / 2, y: y + (h - d) / 2, w: d, h: d }, { r: d / 2, fill: [dot === 'lagging' ? '#ffd75f' : '#ff5f5f'] });
      hot('bar-dot', { x, y, w: cw, h });
    }
    x += DOT * cw;
    const size = h * 0.76;
    for (const b of BUTTONS) {
      if (b === 'sep') {
        const line = h * 0.65;
        s.box({ x: Math.round((x + cw / 2 - 0.5) * v.dpr) / v.dpr, y: y + (h - line) / 2, w: 1, h: line }, { fill: [light ? 'rgba(0,0,0,.2)' : sf.border] });
        x += SEP * cw;
        continue;
      }
      const r = { x, y, w: BUTTON * cw, h };
      const lit = this.ui.hot === `bar-${b}` || this.h.open() === b;
      if (lit) s.box(r, { r: 3, fill: [wash] });
      s.drawing(Math.ceil((x + (r.w - size) / 2) * v.dpr) / v.dpr, Math.round((y + (h - size) / 2) * v.dpr) / v.dpr, size, 24, `<path d="${ICON[b === 'fullscreen' && this.full ? 'fullscreenExit' : b]}"/>`, lit ? (b === 'exit' ? sf.danger : sf.hot) : icon, 1.7);
      this.at.set(b, r);
      hot(`bar-${b}`, r, () => {
        this.hideTip();
        this.quiet = `bar-${b}`;
        this.h.press(b);
      });
      x += r.w;
    }
    const sheets: Sheet[] = [{ id: 'bar', z: 20, rect: area, svg: s.toString(), hit: true }];
    const tip = this.tooltip(v, sf);
    if (tip) sheets.push(tip);
    return { sheets, hots: this.hots };
  }

  private notice(s: Svg, x: number, y: number, h: number, cw: number, sf: SurfaceColors, light: boolean, px: number): void {
    const f = webMono(px);
    const base = baseline(f, y, h);
    s.text(x, base, 'Disconnected', f, { color: sf.danger });
    const lit = this.ui.hot === 'bar-reconnect';
    const r = { x: x + 13 * cw, y: y + 1, w: 17 * cw, h: h - 2 };
    s.box(r, {
      r: 3,
      border: light ? `rgba(0,0,0,${lit ? 0.5 : 0.28})` : lit ? sf.borderHot : mix(sf.border, sf.borderHot, 0.3),
      fill: [light ? `rgba(0,0,0,${lit ? 0.08 : 0.04})` : `rgba(255,255,255,${lit ? 0.1 : 0.05})`],
    });
    const w = width(f, 'Reconnect ');
    const from = r.x + (r.w - w - width(f, 'Enter')) / 2;
    s.text(from, base, 'Reconnect', f, { color: sf.hot });
    s.text(from + w, base, 'Enter', f, { color: sf.dim });
    this.hots.push({ id: 'bar-reconnect', rect: r, press: () => this.h.reconnect() });
  }

  private tooltip(v: View, sf: SurfaceColors): Sheet | null {
    const target = this.hots.find((q) => q.id === this.tip);
    const text = target && this.h.open() !== this.tip.slice(4) ? this.tipText(this.tip) : '';
    if (!target || !text) return null;
    const f = webMono(webFont(this.h.store.get(), v.dpr) * 0.72);
    const [w, h] = [width(f, text) + 12, f.size * 1.4 + 2];
    const r = { x: 0, y: Math.round(Math.max(4, target.rect.y - h - 4)), w, h };
    r.x = Math.round(Math.max(4, Math.min(target.rect.x + target.rect.w / 2 - w / 2, v.w - w - 4)));
    const s = new Svg({ x: r.x - 30, y: r.y - 20, w: w + 60, h: h + 60 }, v.dpr);
    s.box(r, { r: 3, border: sf.border, fill: [sf.raised], shadow: shadows(sf.shadow) });
    s.text(r.x + 6, baseline(f, r.y + 1, h - 2), text, f, { color: sf.hot });
    return { id: 'bar-tip', z: 40, rect: s.area, svg: s.toString() };
  }
}
