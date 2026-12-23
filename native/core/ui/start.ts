// The start page (src/chrome/start-surface.tsx, frames/start-main.tsx, as
// a still): the sky, the wordmark, the almanac, the menu and the quote, and
// the pages it opens lie on the same scenery.

import { gameTimeAt } from '../../../src/gmcp/gametime';
import { almanacLines } from '../../../src/chrome/start-layout';
import { randomQuote } from '../../../src/chrome/quotes';
import { CLIENT_VERSION } from '../../../src/core/build-info';
import { startGameMinutes } from '../../../src/start/clock';
import { startSkyLook } from '../../../src/start/start-look';
import type { SkyLook } from '../../../src/start/sky/look';
import { type WordmarkLight, wordmarkLight, wordmarkMarkup } from '../../../src/start/wordmark-svg';
import type { OwnerView } from '../../../src/chrome/frames/start-menu-model';
import type { IconName } from '../../../src/chrome/kit/look-icons';
import { LK, ironBox, label } from './lantern';
import { Sky } from './sky';
import { type Font, type Rect, type Shadow, Svg, baseline, caps, display, fit, mono, serif, width, wrap } from './svg';
import { Update, type UpdateLine } from '../update';
import type { Hot, Page, Sheet, Ui, View } from './ui';

/** src/chrome/start-surface.tsx `inkFor`: dark text on a bright sky, with some play. */
const inkFor = (luma: number, now: boolean): boolean => (now ? luma >= 0.46 : luma > 0.54);
const clamp = (a: number, v: number, b: number): number => Math.max(a, Math.min(b, v));

/** src/start/geometry.css. */
export function geometry(v: View): { top: number; pad: number; gap: number; mark: number; brandH: number; panelTop: number; subTop: number } {
  const mark = clamp(250, v.w * 0.32, 520);
  const top = clamp(18, v.h * 0.052, 70);
  const pad = clamp(0, (v.h - 680) * 0.4, mark * 0.148);
  const gap = clamp(14, v.h * 0.026, 30);
  const brandH = v.h > 560 ? pad + mark / MARK.ratio + mark * 0.01 + cockpitH(mark) : 0;
  return { top, pad, gap, mark, brandH, panelTop: v.h > 560 ? top + brandH + gap : 18, subTop: top + brandH * 0.62 + clamp(22, v.h * 0.06, 64) };
}

// ------------------------------------------------------------ the wordmark

interface Part {
  view: [number, number, number, number];
  inside: string;
}
/** The three drawings in the web's markup: the iron, the inlay and COCKPIT. */
const MARK = (() => {
  const html = wordmarkMarkup('full', 'w');
  const parts = [...html.matchAll(/<svg [^>]*viewBox="([^"]*)"[^>]*>(.*?)<\/svg>/gs)].filter((m) => !m[0].includes('%3')).map((m): Part => ({ view: m[1]!.split(' ').map(Number) as Part['view'], inside: m[2]! }));
  const [iron, inlay, cockpit] = parts as [Part, Part, Part];
  return { iron, inlay, cockpit, ratio: iron.view[2] / iron.view[3] };
})();
const cockpitW = (mark: number): number => Math.max(mark * 0.47, 150);
const cockpitH = (mark: number): number => (cockpitW(mark) * MARK.cockpit.view[3]) / MARK.cockpit.view[2];

/** `applyWordmarkLight` on the markup itself. */
function lit(inside: string, w: WordmarkLight): string {
  const set = (what: string, attrs: string, drop: RegExp): ((m: string) => string) => (m) => m.replace(drop, '').replace(`data-wcw="${what}"`, attrs);
  const alpha = [0, 0.25, 1, 0.25, 0];
  let i = 0;
  return inside
    .replace(/<rect data-wcw="night"[^>]*>/, set('night', `opacity="${w.night}"`, / opacity="0"/))
    .replace(/<rect data-wcw="dim"[^>]*>/, set('dim', `opacity="${w.dim}"`, / opacity="0"/))
    .replace(/(<linearGradient data-wcw="glint"[^>]*>)(.*?)(<\/linearGradient>)/, (_m, open: string, stops: string, end: string) =>
      open.replace(/ x1="[^"]*"/, ` x1="${w.glintX - 900}"`).replace(/ x2="[^"]*"/, ` x2="${w.glintX + 900}"`) +
      stops.replace(/<stop offset="([^"]*)"[^>]*>/g, (_s, at: string) => `<stop offset="${at}" stop-color="${i === 2 ? w.glintCore : w.glintColor}" stop-opacity="${alpha[i++]! * w.glintAlpha}"/>`) + end)
    .replace('<g data-wcw="lit" color="#fff">', `<g opacity="${w.edgeAlpha}">`)
    .replace(/<g data-wcw="shade" color="#000"/, '<g')
    .replace(/<use data-wcw="(lit|shade)-e" data-d="(\d+)"([^>]*?)\/>/g, (_m, side: string, d: string, rest: string) => {
      const k = side === 'lit' ? -Number(d) : Number(d);
      return `<use transform="translate(${(w.dx * k).toFixed(2)} ${(w.dy * k).toFixed(2)})"${rest.replace('currentColor', side === 'lit' ? w.edgeColor : '#000')}/>`;
    });
}

function wordmark(v: View, look: SkyLook, sub: boolean): Sheet {
  const g = geometry(v);
  const full = { x: (v.w - g.mark) / 2, y: g.top + g.pad, w: g.mark, h: g.mark / MARK.ratio };
  const k = sub ? 0.62 : 1;
  // `transform: scale(.62) translateY(-14px)` about the brand's top middle.
  const to = (x: number, y: number): [number, number] => [v.w / 2 + (x - v.w / 2) * k, g.top + (y - g.top - (sub ? 14 : 0)) * k];
  const [x0, y0] = to(full.x - 60, full.y - 40);
  const [x1, y1] = to(full.x + full.w + 60, full.y + full.h + cockpitH(g.mark) + 90);
  const s = new Svg({ x: Math.floor(x0), y: Math.max(0, Math.floor(y0)), w: Math.ceil(x1 - x0), h: Math.ceil(y1 - Math.max(0, y0)) });
  const [mx, my] = to(full.x + full.w / 2, full.y + full.h * 0.6);
  const light = wordmarkLight(look, { cx: mx, cy: my, vw: v.w, vh: v.h });
  const put = (p: Part, inside: string, x: number, y: number, w: number): void => void s.raw(`<g transform="translate(${x} ${y}) scale(${w / p.view[2]}) translate(${-p.view[0]} ${-p.view[1]})">${inside}</g>`);
  const [ox, oy] = to(0, 0);
  s.group(`transform="translate(${ox} ${oy}) scale(${k})"`, () => {
    put(MARK.iron, MARK.iron.inside, full.x, full.y, full.w);
    put(MARK.inlay, lit(MARK.inlay.inside, light), full.x, full.y, full.w);
    const q = g.mark / 100;
    const [cw, ch] = [cockpitW(g.mark), cockpitH(g.mark)];
    const cy = full.y + full.h + q;
    put(MARK.cockpit, MARK.cockpit.inside, v.w / 2 - cw / 2, cy, cw);
    const row = Math.max(88 * q, 250);
    const long = Math.min(30 * q, (row - cw) / 2);
    const thick = Math.max(2, 0.62 * q);
    const rivet = Math.max(5, 1.5 * q);
    for (const side of [-1, 1]) {
      const from = side < 0 ? v.w / 2 - cw / 2 - long : v.w / 2 + cw / 2;
      const r = { x: from, y: cy + (ch - thick) / 2, w: long, h: thick };
      s.box(r, { r: 2, fill: [{ deg: side < 0 ? 90 : 270, stops: [[0, 'rgba(77,67,58,0)'], [0.3, '#4d433a'], [1, '#6b5d50']] }], shadow: [{ y: 1, color: '#000' }] });
      const out = Math.max(-3, -0.7 * q);
      const x = side < 0 ? r.x + r.w - out - rivet : r.x + out;
      const [hi, mid, lo] = light.rivet;
      s.box({ x, y: r.y + thick / 2 - rivet / 2, w: rivet, h: rivet }, { r: rivet / 2, fill: [{ rx: rivet * 0.88, ry: rivet * 0.88, cx: rivet * 0.4, cy: rivet * 0.35, stops: [[0, hi], [0.4, mid], [0.8, lo]] }], shadow: [{ y: 1, blur: 1, color: '#000' }] });
    }
  });
  return { id: 'start-brand', z: 5, rect: s.area, svg: s.toString() };
}

// ------------------------------------------------------------- the scenery

/** What lies under every page of the start: sky, wordmark, almanac. */
export class Scenery {
  /** The moving sky (core/sky-start.ts), which lies over the still one as soon as it is there. */
  live: { show(v: View): void; hide(): void } | null = null;
  private readonly sky = new Sky();
  look: SkyLook | null = null;
  private key = '';
  private ink = { quote: false, almanac: false, bright: false };

  /** The still sky is drawn when the page comes and when the window has changed; `renew`: the light on the rest is looked up again. */
  sheets(v: View, brand: 'main' | 'sub' | 'none', renew = false): Sheet[] {
    const key = `${v.w} ${v.h} ${v.dpr}`;
    const anew = !this.look || key !== this.key;
    if (!this.look || anew || renew) {
      this.key = key;
      this.look = anew ? this.sky.paint(v.w, v.h, v.dpr) : startSkyLook({ w: v.w, h: v.h });
      if (anew) this.live?.show(v);
      const { quote, almanac } = this.look.textBack;
      this.ink = { quote: inkFor(quote, this.ink.quote), almanac: inkFor(almanac, this.ink.almanac), bright: this.ink.bright ? quote >= 0.38 : quote > 0.42 };
    }
    return brand === 'none' ? [] : [...(v.h > 560 ? [wordmark(v, this.look, brand === 'sub')] : []), this.almanac(v)];
  }
  hide(): void {
    if (!this.look) return;
    this.sky.hide();
    this.live?.hide();
    this.look = null;
  }
  get inks(): Readonly<typeof this.ink> {
    return this.ink;
  }

  private almanac(v: View): Sheet {
    const a = almanacLines(gameTimeAt(Math.floor(startGameMinutes())));
    const ink = this.ink.almanac;
    const [fd, fm] = [display(12, 0.15), mono(11)];
    const version = `MUME Cockpit ${Update.version() ?? CLIENT_VERSION}`;
    const w = Math.max(width(fd, a.date), width(fm, a.time), width(fm, version)) + 110;
    const h = 36 + 18.6 + 2 * 18.15 + 16;
    const r = { x: v.w - Math.ceil(w), y: v.h - Math.ceil(h), w: Math.ceil(w), h: Math.ceil(h) };
    const s = new Svg(r);
    if (!ink) s.box(r, { fill: [{ rx: r.w, ry: r.h, cx: r.w, cy: r.h, stops: [[0, 'rgba(4,3,2,.34)'], [0.55, 'rgba(4,3,2,.14)'], [1, 'rgba(4,3,2,0)']] }] });
    const shadow: Shadow[] = ink ? [{ y: 1, color: 'rgba(255,248,232,.45)' }] : [{ y: 1, blur: 2, color: '#000' }, { blur: 6, color: 'rgba(0,0,0,.85)' }];
    let y = v.h - 16 - 18.6 - 2 * 18.15;
    for (const [text, f, line, color] of [[a.date, fd, 18.6, ink ? '#3a2614' : '#c9b08a'], [a.time, fm, 18.15, ink ? '#4a3a2a' : LK.dim], [version, fm, 18.15, ink ? '#5a4a38' : LK.faint]] as const) {
      s.text(v.w - 20, baseline(f, y, line), text, f, { color, anchor: 'end', shadow });
      y += line;
    }
    return { id: 'start-almanac', z: 5, rect: r, svg: s.toString() };
  }
}

// ---------------------------------------------------------------- the menu

export interface MenuHost {
  scenery: Scenery;
  /** The account's row; none without an account service. */
  owner(): OwnerView | null;
  profile(): string;
  /** What stands under the rows while nothing else is said. */
  notice(): string | null;
  /** How many characters the account has; null: no account is logged in. */
  characters(): number | null;
  /** There is a web client whose Community the row opens. */
  community(): boolean;
  /** A new version of the app (core/update.ts). */
  update(): UpdateLine | null;
  /** The menu is what the player sees, again or for the first time. */
  shown(): void;
  open(what: 'enter' | 'owner' | 'characters' | 'profile' | 'scripts' | 'history' | 'community' | 'update' | 'about' | 'quit'): void;
}
type Row = { key: Parameters<MenuHost['open']>[0]; label: string; letter: string; icon?: IconName; note?: string };

const ROW = display(15.5, 0.17);
const PRIME = display(20, 0.1);
const NOTE: Font = serif(14, true, 0.02);
const FOOT = display(11, 0.28);
const LIT: Shadow[] = [{ blur: 10, color: 'rgba(255,196,128,.28)' }, { y: 1, blur: 1, color: 'rgba(0,0,0,.6)' }];

export class StartMenu implements Page {
  private at = 'enter';
  private quote = randomQuote();
  private message: { text: string; bad: boolean } | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private every: ReturnType<typeof setInterval> | undefined;
  private renew = false;
  constructor(private readonly h: MenuHost, private readonly ui: Ui) {}

  shown(): void {
    this.renew = true;
    // The clock goes on; the light on the page follows it now and then.
    let n = 0;
    clearInterval(this.every);
    this.every = setInterval(() => {
      this.renew ||= ++n % 60 === 0;
      this.ui.changed();
    }, 1000);
    // (When it is in its place.)
    queueMicrotask(() => this.h.shown());
  }
  hidden(): void {
    clearInterval(this.every);
  }
  flash(text: string, bad = false, ms = 8000): void {
    this.message = { text, bad };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.message = null;
      this.ui.changed();
    }, ms);
    this.ui.changed();
  }

  private rows(): Row[] {
    const count = this.h.characters();
    return [
      { key: 'enter', label: 'Enter MUME', letter: 'e', icon: 'door' },
      ...(this.h.owner() ? [{ key: 'owner', label: '', letter: 'u' } as const] : []),
      ...(count === null ? [] : [{ key: 'characters', label: 'Characters', letter: 'r', icon: 'cameo', ...(count ? { note: `(${count})` } : {}) } as const]),
      { key: 'profile', label: 'Profile', letter: 'p', icon: 'person', note: `(${this.h.profile()})` },
      { key: 'scripts', label: 'Scripts', letter: 's', icon: 'scroll' },
      { key: 'history', label: 'History', letter: 'h', icon: 'hourglass' },
      ...(this.h.community() ? [{ key: 'community', label: 'Community', letter: 'c', icon: 'star', note: '(web)' } as const] : []),
      ...(this.h.update()?.action ? [{ key: 'update', label: this.h.update()!.action!, letter: 'd' } as const] : []),
      { key: 'about', label: 'About', letter: 'a' },
      { key: 'quit', label: 'Quit', letter: 'q' },
    ];
  }

  key(name: string, text: string): void {
    const rows = this.rows();
    const i = rows.findIndex((r) => r.key === this.at);
    const step = (d: number): void => {
      this.at = rows[(i + d + rows.length) % rows.length]!.key;
      this.ui.changed();
    };
    if (name === 'ArrowDown' || name === 'Tab') return step(1);
    if (name === 'ArrowUp' || name === 'Shift+Tab') return step(-1);
    if (name === 'Enter' || name === 'NumpadEnter' || name === 'Space') return this.h.open(rows[i]!.key);
    const r = rows.find((q) => q.letter === text.toLowerCase());
    if (!r) return;
    this.at = r.key;
    this.ui.changed();
    this.h.open(r.key);
  }

  draw(v: View): { sheets: Sheet[]; hots: Hot[] } {
    const { scenery } = this.h;
    const sheets = scenery.sheets(v, 'main', this.renew);
    this.renew = false;
    const hots: Hot[] = [];
    const rows = this.rows();
    const owner = this.h.owner();
    const main = rows.filter((r) => r.icon);
    const w = Math.min(360, v.w - 32);
    const said = this.message?.text ?? this.h.notice();
    const lines = said ? wrap(serif(16), said, w - 52, true) : [];
    const flashH = Math.max(18, lines.length * 19);
    const news = this.h.update();
    const newsLines = news ? wrap(serif(16), news.text, w - 52, true) : [];
    const newsH = news ? 10 + newsLines.length * 19 + (news.action ? 26 : 0) : 0;
    const h = 8 + 1 + 32 - 1 + 56 + 19 + (owner ? 38 : 0) + (main.length - 1) * 42 + newsH + flashH + 32 + 12 + 8;
    const b = { x: Math.round((v.w - w) / 2), y: geometry(v).panelTop, w, h };
    sheets.push(ironBox('start-box', 6, b, null, v));

    const s = new Svg(b);
    const left = b.x + 21;
    const inner = w - 42;
    const size = (r: Row): number => (r.key === 'enter' ? 36 + 22 + 16 + width(PRIME, r.label) : 36 + 18 + 14 + width(ROW, r.label) + (r.note ? 10 + width(NOTE, r.note) : 0));
    const col = Math.min(inner, Math.max(...main.map(size)));
    const x = left + (inner - col) / 2;
    let y = b.y + 40;
    const hot = (r: Row, rect: Rect): void => {
      hots.push({ id: r.key, rect, press: () => this.h.open(r.key), over: (on) => on && (this.at = r.key) });
    };
    for (const r of rows) {
      const on = r.key === this.at;
      if (r.key === 'owner') {
        this.owner(s, owner!, x, y, left + inner - x, on);
        hot(r, { x, y, w: left + inner - x, h: 38 });
        y += 38;
      } else if (r.icon) {
        const prime = r.key === 'enter';
        const [f, line, ic, gap] = prime ? [PRIME, 56, 22, 16] : [ROW, 42, 18, 14];
        s.icon(x + 18, y + (line - ic) / 2, ic, r.icon, on ? LK.icOn : prime ? '#c9b28a' : LK.item, prime ? 1.5 : 1.4, on ? 1 : 0.65);
        const tx = x + 18 + ic + gap;
        const by = baseline(f, y + (line - f.size) / 2, f.size);
        label(s, tx, by, r.label, r.letter, f, { color: on ? LK.on : prime ? '#c9b28a' : LK.item, shadow: on ? LIT : [] }, on);
        if (r.note) {
          const nx = tx + width(f, r.label) + gap - 4;
          s.text(nx, baseline(NOTE, y + (line - 14) / 2, 14), fit(NOTE, r.note, x + col - 18 - nx + 1), NOTE, { color: on ? LK.dim : LK.faint, opacity: on ? 0.9 : 0.75 });
        }
        hot(r, { x, y, w: col, h: line });
        y += line;
        if (prime) {
          rule(s, left + 8, y + 2, inner - 16);
          y += 19;
        }
      } else if (r.key === 'update') {
        const f = display(13.5, 0.13);
        const tw = width(f, r.label);
        const [tx, ty] = [b.x + (w - tw) / 2, y + newsH - 26];
        const by = baseline(f, ty, 24);
        s.text(tx, by, r.label, f, { color: on ? LK.on : LK.glassText, shadow: on ? LIT : [] });
        s.box({ x: tx, y: by + 4, w: tw, h: 1 }, { fill: [on ? LK.skOn : LK.sk] });
        hot(r, { x: tx - 16, y: ty, w: tw + 32, h: 26 });
      } else {
        if (r.key === 'about') {
          newsLines.forEach((l, i) => s.text(b.x + w / 2, baseline(serif(16), y + 8 + i * 19, 19), l, serif(16), { color: LK.head, anchor: 'middle' }));
          y += newsH + flashH;
        }
        const each = r.key === 'about' ? -1 : 1;
        const cx = b.x + w / 2 + each * 52;
        const tw = width(FOOT, r.label);
        label(s, cx - tw / 2, baseline(FOOT, y + (32 - 11) / 2, 11), r.label, r.letter, FOOT, { color: on ? LK.on : LK.faint, shadow: on ? LIT : [] }, on);
        hot(r, { x: cx - 52, y, w: 104, h: 32 });
      }
    }
    lines.forEach((l, i) => s.text(b.x + w / 2, baseline(serif(16), y - flashH + i * 19, 19), l, serif(16), { color: this.message?.bad ? LK.flashFail : LK.flash, anchor: 'middle', shadow: [{ blur: 8, color: 'rgba(255,140,50,.6)' }] }));
    sheets.push({ id: 'start-menu', z: 7, rect: b, svg: s.toString() });
    sheets.push(this.saying(v, b.y + b.h));
    return { sheets, hots };
  }

  /** The owner row (`.wc-sm-owner`). */
  private owner(s: Svg, o: OwnerView, x: number, y: number, w: number, on: boolean): void {
    const cy = y + 19;
    const mark = { x: x + 8, y: cy };
    if (o.mark === 'key' || o.mark === 'lock') s.icon(mark.x - 7, cy - 7, 14, o.mark, on ? LK.icOn : LK.dim, 1.4, on ? 1 : 0.75);
    else if (o.mark === 'ring') s.raw(`<circle cx="${mark.x}" cy="${cy}" r="2.75" fill="none" stroke="${LK.dim}" stroke-width="1.5"/>`);
    else if (o.mark === 'diamond') s.raw(`<path d="M${mark.x} ${cy - 5.6}l5.6 5.6l-5.6 5.6l-5.6 -5.6z" fill="${LK.soon}"/>`);
    else if (o.mark) s.raw(`<circle cx="${mark.x}" cy="${cy}" r="3.5" fill="${o.mark === 'dot' ? LK.ok : LK.gold}" opacity="${o.mark === 'dot' ? 0.85 : 1}"/>`);
    const [f, g] = [display(13.5, 0.13), serif(16.5, true, 0.01)];
    const by = baseline(f, cy - 10.125, 20.25);
    const end = x + w - 22 - 24;
    const state = o.state ?? '';
    const sep = 6 + width(g, '· ');
    const room = end - (x + 18) - (state ? sep + width(g, state) : 0);
    const name = fit(f, o.name, room);
    s.text(x + 18, by, name, f, { color: on ? LK.on : LK.head, shadow: on ? LIT : [] });
    if (state) {
      let at = x + 18 + width(f, name) + 6;
      s.text(at, by, '·', { ...g, italic: false }, { color: LK.faint });
      at += width(g, '· ');
      s.text(at, by, state, g, { color: o.stateIsAction ? (on ? LK.on : LK.glassText) : on ? LK.text : LK.dim });
      if (o.stateIsAction) s.raw(`<rect x="${at}" y="${by + 3}" width="${width(g, state)}" height="1" fill="${on ? LK.skOn : LK.sk}"/>`);
    }
    s.icon(x + w - 22 - 14 + (on ? 3 : 0), cy - 7, 14, 'next', on ? LK.icOn : LK.dim, 1.4, on ? 1 : 0.7);
    if (on) s.box({ x: x + 18, y: y + 32, w: w - 40, h: 1 }, { fill: [{ deg: 90, stops: [[0, LK.skOn], [0.6, LK.skOn], [1, 'rgba(255,214,160,0)']] }], opacity: 0.75 });
  }

  /** The quote under the panel (`.wc-sm-quote`). */
  private saying(v: View, top: number): Sheet {
    const { quote: ink, bright } = this.h.scenery.inks;
    const f = serif(clamp(19, v.w * 0.016, 25), true, 0.005);
    const c = caps(clamp(15, v.w * 0.011, 17), 0.14);
    const lines = wrap(f, this.quote.text, Math.min(660, v.w - 32) - 36, true);
    const line = f.size * 1.3;
    const y0 = top + clamp(16, v.h * 0.032, 36);
    const h = lines.length * line + 11 + 9 + 9 + c.size;
    const wide = Math.min(v.w, 700);
    const area = { x: Math.floor((v.w - wide) / 2), y: Math.floor(y0 - 10), w: wide, h: Math.ceil(h + 24) };
    const s = new Svg(area);
    const color = ink ? '#24180e' : '#f6ead3';
    const dark = 'rgba(10,6,3,';
    const pale = 'rgba(255,248,232,';
    const shadow: Shadow[] = ink ? [{ y: 1, color: `${pale}.5)` }, { blur: 1, color: `${pale}.35)` }]
      : bright ? [{ blur: 1, color: `${dark}1)` }, { y: 1, blur: 1, color: `${dark}.9)` }, { blur: 4, color: `${dark}.55)` }, { blur: 10, color: `${dark}.25)` }]
      : [{ blur: 1, color: `${dark}.95)` }, { y: 1, blur: 1, color: `${dark}.85)` }, { blur: 3, color: `${dark}.4)` }];
    lines.forEach((l, i) => s.text(v.w / 2, baseline(f, y0 + i * line, line), l, f, { color, anchor: 'middle', shadow }));
    const oy = y0 + lines.length * line + 11;
    const low = ink ? `${pale}.45)` : `${dark}.55)`;
    const [r, clear] = [{ x: v.w / 2 - 75, y: oy + 4, w: 150, h: 1 }, (q: string): string => (ink ? 'rgba(36,24,14,' : 'rgba(246,234,211,') + q];
    s.group('opacity=".75"', () => {
      for (const [dy, on, off] of [[1, low, low.replace(/[\d.]+\)$/, '0)')], [0, clear('1)'), clear('0)')]] as const) {
        s.box({ ...r, y: r.y + dy }, { fill: [{ deg: 90, stops: [[0, off], [0.22, on], [0.4, on], [0.45, off], [0.55, off], [0.6, on], [0.78, on], [1, off]] }] });
      }
      s.group(`transform="translate(${v.w / 2} ${oy + 4}) rotate(45)"`, () => {
        s.box({ x: -3, y: -3, w: 6, h: 6 }, { border: color, shadow: [{ y: 1, color: `${ink ? pale : dark}.5)` }] });
      });
    });
    s.text(v.w / 2, baseline(c, oy + 18, c.size), this.quote.by, c, { color: ink ? '#4a3119' : '#ead2a6', anchor: 'middle', shadow: ink ? [{ y: 1, color: `${pale}.45)` }] : [{ blur: 1, color: `${dark}.95)` }, { y: 1, blur: 1, color: `${dark}.8)` }] });
    return { id: 'start-quote', z: 6, rect: area, svg: s.toString() };
  }
}

/** The rule under Enter MUME with its iron diamond (`.wc-sm-sep`). */
function rule(s: Svg, x: number, y: number, w: number): void {
  s.box({ x, y: y + 6, w, h: 1 }, { fill: [{ deg: 90, stops: [[0, 'rgba(255,200,130,0)'], [0.3, 'rgba(255,200,130,.24)'], [0.7, 'rgba(255,200,130,.24)'], [1, 'rgba(255,200,130,0)']] }] });
  s.group(`transform="translate(${x + w / 2} ${y + 6.5}) rotate(45)"`, () => {
    s.box({ x: -3.5, y: -3.5, w: 7, h: 7 }, { fill: [{ deg: 135, stops: [[0, '#7a6a58'], [1, '#2a2420']] }], shadow: [{ spread: 1, color: '#000' }, { blur: 6, color: 'rgba(255,160,70,.3)' }] });
  });
}
