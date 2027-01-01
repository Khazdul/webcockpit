// The Characters pages (src/chrome/frames/characters.tsx, characters.css): the
// account's characters as slips, and one character's page. What they say is
// the web's own (src/characters/view.ts); the numbers here are its style
// sheet's, measured at 1716 × 1056 and 760 × 900.
//
// Otherwise than the web's: a slip under the mouse is not scrolled into view,
// the Timeline's fade goes at its end, Page Up and Page Down scroll, and Enter
// in Remove's question keeps the character, as where a profile is deleted.

import type { CharacterStore } from '../../../src/characters/store';
import {
  EMPTY_WORDS, type Lead, NONE, ageSection, asOfWords, countWords, dayWords, footWords, lifeLeads, orderCharacters, removeWords, ringOf, slipView, statRows, whereLeads, whoLine,
} from '../../../src/characters/view';
import { onStored, onSynced } from '../../../src/core/store-events';
import { AGE_NAMES } from '../../../src/gmcp/age';
import { type CharacterItem, NOTES_MAX, type Purse, characterKey } from '../../../src/gmcp/character-record';
import { autoSelf, resolveSelf } from '../../../src/looks/resolve';
import { TIP_DELAY_MS } from '../../../src/menubar/tooltip';
import { type Face, type Looks, faceSig } from '../looks';
import { Buffer } from './buffer';
import { CodeView, clipboard } from './code-view';
import { Dialog, type Drawn, Flash, PageParts, nothing } from './kit';
import { type Button, LK, WELL_IN, backButton, button, buttonWidth } from './lantern';
import { type Font, type Rect, type Shadow, Svg, baseline, display, fit, mono, serif, width, wrap } from './svg';
import type { Hot, Page, Ui, View } from './ui';

/** Notes are saved this long after the last key. */
export const NOTES_SAVE_MS = 1000;

export interface CharactersHost {
  store: CharacterStore;
  looks: Pick<Looks, 'store' | 'library' | 'face' | 'subscribe'>;
  /** The account's name. */
  account(): string;
  /** The records are shown somewhere: a write is read at once. */
  seen(): boolean;
  /** History: how many runs each character has (names in lower case), and opening it at one's. Left out: there is none. */
  history?: { counts(): Promise<ReadonlyMap<string, number>>; open(name: string): void };
  /** Chooses a character's look. Left out: nothing here does. */
  look?(it: CharacterItem): void;
}

/** The records as the pages and the start menu's row show them. */
export class Characters {
  /** Highest level first; null until read. */
  items: CharacterItem[] | null = null;
  runs: ReadonlyMap<string, number> | null = null;
  private reading = 0;
  constructor(readonly h: CharactersHost, private readonly changed: () => void) {
    const heard = (kind: string): void => void (kind === 'character' && h.seen() && void this.read());
    onStored(heard);
    onSynced(heard);
    h.looks.subscribe(() => h.seen() && changed());
  }
  async read(): Promise<void> {
    const n = ++this.reading;
    const list = await this.h.store.list();
    if (n !== this.reading) return;
    this.items = orderCharacters(list);
    this.changed();
  }
  async count(): Promise<void> {
    this.runs = (await this.h.history?.counts().catch(() => new Map<string, number>())) ?? null;
    this.changed();
  }
  /** The page whose notes are open. */
  writing: Notes | null = null;
  /** The app ends: what waits is saved. */
  async leaving(): Promise<void> {
    await this.writing?.save();
  }
  get(key: string): CharacterItem | undefined {
    return this.items?.find((it) => characterKey(it.name) === key);
  }
  /** As the Character pane resolves it for yourself. */
  face(it: CharacterItem): Face {
    const { store, library } = this.h.looks;
    const { race, subrace, sex } = it.snap;
    const input = { race, subrace, sex, choice: store.lookFor(it.name), library, ownImages: store.ownIds() };
    return this.h.looks.face(resolveSelf(input), autoSelf(input), 'p', 'large');
  }
}

/** A character's notes in the making: saved a second after the last key, never written over by a pull while they wait. */
export class Notes {
  readonly buf: Buffer = new Buffer('', { onChange: (own) => own && this.typed() });
  private saved = { text: '', at: -1 };
  private timer: ReturnType<typeof setTimeout> | undefined;
  private work: Promise<void> = Promise.resolve();
  constructor(private readonly store: CharacterStore, private readonly key: string) {}

  /** What the record says. */
  take(n: CharacterItem['notes']): void {
    if (n.at < this.saved.at || this.waits) return;
    const first = this.saved.at < 0;
    this.saved = { ...n };
    if (first) this.buf.reset(n.text);
    else this.buf.replace(n.text);
  }
  get waits(): boolean {
    return this.saved.at >= 0 && this.buf.text !== this.saved.text;
  }
  private typed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.save(), NOTES_SAVE_MS);
  }
  /** A key, held to the most the notes may be. */
  press(name: string, text: string): boolean {
    const was = this.buf.state;
    const mine = this.buf.key(name, text);
    const { length } = this.buf.state.doc;
    if (length > NOTES_MAX && length > was.doc.length) {
      this.buf.state = was;
      const { from, to } = was.selection.main;
      this.buf.insert(text.slice(0, NOTES_MAX - was.doc.length + to - from), 'input.paste');
    }
    return mine;
  }
  /** Saves what waits now. */
  save(): Promise<void> {
    clearTimeout(this.timer);
    return (this.work = this.work.then(async () => {
      if (!this.waits) return;
      const { text } = this.buf;
      let at = 0;
      await this.store.edit(this.key, (cur) => ({ ...cur, notes: { text, at: (at = Math.max(Date.now(), cur.notes.at + 1)) } }));
      // (at 0: the record is gone, and the notes with it.)
      this.saved = { text, at: Math.max(at, this.saved.at) };
    }));
  }
}

// -------------------------------------------------------------- the drawing

const GOLD_LINE = 'rgba(255,200,130,.1)';
const EDGE = 'rgba(233,196,124,.55)';
const SEC = display(11, 0.24);
const put = (s: Svg, x: number, top: number, line: number, text: string, f: Font, color: string, anchor: 'start' | 'middle' | 'end' = 'start', shadow: Shadow[] = []): void => void s.text(x, baseline(f, top, line), text, f, { color, anchor, shadow });
const hline = (s: Svg, x: number, y: number, w: number, color: string = LK.rule): void => void s.raw(`<rect x="${x}" y="${y}" width="${w}" height="1" ${paint(color)}/>`);
const vline = (s: Svg, x: number, y: number, h: number, color: string): void => void s.raw(`<rect x="${x}" y="${y}" width="1" height="${h}" ${paint(color)}/>`);
const dots = (s: Svg, x: number, y: number, w: number, color: string): void => void (w > 0 && s.raw(`<path d="M${x} ${y + 0.5}h${w}" fill="none" stroke-dasharray="1 1.5" ${paint(color).replace('fill', 'stroke')}/>`));
const paint = (color: string): string => `fill="${color}"`;
/** A part's title with its fading line (`.wc-lk-rule`). */
const section = (s: Svg, y: number, w: number, title: string): void => {
  const t = title.toUpperCase();
  put(s, 0, y, 14.8, t, SEC, LK.dim);
  const x = width(SEC, t) + 12;
  s.box({ x, y: y + 7, w: w - x, h: 1 }, { fill: [{ deg: 90, stops: [[0, LK.rule], [1, 'rgba(255,200,130,0)']] }] });
};
const cross = (a: Rect, b: Rect): Rect => {
  const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
};

/** The square portrait: a dark mat, a gold hairline, an inner shade. */
function portrait(s: Svg, size: number, { look, art }: Face): void {
  const b = { x: 0, y: 0, w: size, h: size };
  const far = Math.hypot(size * 0.5, size * 0.62);
  s.box(b, {
    r: 2,
    fill: [look.kind === 'lib' ? { rx: far, ry: far, cx: size / 2, cy: size * 0.38, stops: [[0, '#6f685b'], [0.78, '#2a2620']] } : '#0a0908'],
    shadow: [{ spread: 1, color: 'rgba(233,196,124,.32)' }, { spread: 1, color: '#000', inset: true }],
  });
  const d = { x: 3, y: 3, w: size - 6, h: size - 6 };
  s.clip(d, () => {
    if (art && 'svg' in art) s.raw(`<g transform="translate(${d.x} ${d.y}) scale(${d.w / 200})">${art.svg}</g>`);
    else if (art) s.raw(`<image x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" preserveAspectRatio="xMidYMid slice" href="${art.image}"/>`);
  });
  s.box(d, { shadow: [{ blur: 12, color: 'rgba(0,0,0,.7)', inset: true }] });
}

/** The level ring: gold xp through the level, teal tp toward the next. */
function ring(s: Svg, size: number, r: NonNullable<ReturnType<typeof ringOf>>): void {
  const half = size / 2;
  s.box({ x: 0, y: 0, w: size, h: size }, { r: half, fill: [{ rx: half, ry: half, cx: half, cy: half, stops: [[0, '#16120d'], [0.9, '#16120d'], [1, 'rgba(22,18,13,0)']] }], shadow: [{ y: 2, blur: 8, color: 'rgba(0,0,0,.7)' }] });
  s.group(`transform="scale(${size / 36}) rotate(-90 18 18)" fill="none"`, () => {
    const arc = (q: number, w: number, color: string, part = 1): void => {
      const all = 2 * Math.PI * q;
      if (part > 0) s.raw(`<circle cx="18" cy="18" r="${q}" stroke="${color}" stroke-width="${w}"${part < 1 ? ` stroke-dasharray="${(all * part).toFixed(2)} ${all.toFixed(2)}"` : ''}/>`);
    };
    arc(16.2, 2.4, 'rgba(0,0,0,.75)');
    arc(16.2, 2.4, LK.gold, r.xp);
    arc(13.4, 1.2, 'rgba(126,174,178,.12)');
    arc(13.4, 1.2, '#7eaeb2', r.tp);
  });
  const f = display(size * (r.level > 99 ? 0.28 : 0.36));
  put(s, half, (size - f.size) / 2, f.size, String(r.level), f, LK.on, 'middle');
}

const COINS = [['gold', ['#fff2b8', '#e2b347', '#8a6418']], ['silver', ['#fff', '#c3c7cc', '#6c7178']], ['copper', ['#ffd2a6', '#c57a3d', '#6e3a14']]] as const;
const VALUE = mono(13);
const purseParts = (p: Purse): { text: string; w: number; tint: readonly [string, string, string] }[] =>
  COINS.flatMap(([k, tint], i) => {
    const text = p[k].toLocaleString('en-US');
    return p[k] || i === 0 ? [{ text, w: width(VALUE, text) + 17, tint }] : [];
  });

/** Dotted leaders (`.wc-ch-leads`); gives their height. `tip`: a place that says more. */
function leads(s: Svg, y0: number, w: number, list: readonly Lead[], tip: (r: Rect, text: string) => void): number {
  const key = serif(15);
  let y = y0;
  for (const l of list) {
    const from = width(key, l.label) + 6;
    const most = w - from - 16;
    const by = y + 5 + (l.tone ? 13 : 12.5);
    s.text(0, by, l.label, key, { color: LK.item });
    let [wide, high] = [0, 27.3];
    if (l.value.kind === 'purse') {
      const parts = purseParts(l.value.purse);
      wide = parts.reduce((a, p) => a + p.w, 0);
      let x = w - wide;
      for (const p of parts) {
        s.text(x, by, p.text, VALUE, { color: LK.text });
        const c = { x: x + p.w - 15, y: by - 9.4, w: 10.4, h: 10.4 };
        s.box(c, { r: 5.2, fill: [{ rx: 9.9, ry: 9.9, cx: 3.6, cy: 3.1, stops: [[0, p.tint[0]], [0.45, p.tint[1]], [1, p.tint[2]]] }], shadow: [{ y: -1, blur: 1, color: 'rgba(0,0,0,.45)', inset: true }, { spread: 1, color: 'rgba(0,0,0,.5)' }] });
        x += p.w;
      }
    } else {
      const text = l.value.kind === 'text' ? l.value.text : NONE;
      const color = l.value.kind === 'none' ? LK.faint : l.tone === 'evil' ? '#d99682' : l.warn ? LK.soon : LK.text;
      const [f, line] = l.tone ? [serif(15), 18] : [VALUE, 16.25];
      const lines = wrap(f, text, most);
      lines.forEach((t, i) => s.text(w, by + i * line, t, f, { color, anchor: 'end' }));
      wide = Math.max(...lines.map((t) => width(f, t)));
      high = (l.tone ? 28 : 27.3) + (lines.length - 1) * line;
      if (l.title) tip({ x: w - wide, y: y + 3, w: wide, h: high - 6 }, l.title);
    }
    dots(s, from, by - 4, w - wide - 6 - from, 'rgba(255,200,130,.22)');
    y += high;
  }
  return y - y0;
}

type Part = (s: Svg, hots: Hot[]) => void;

/** The large box over the sky, with what scrolls in it. */
export abstract class LargePage<C = Characters> implements Page {
  protected readonly title: string = 'Characters';
  protected scroll = 0;
  protected most = 0;
  private readonly boxes = new PageParts();
  private readonly made = new Map<string, { key: string; svg: string; hots: Hot[] }>();
  private tip: { id: string; text: string } | null = null;
  private wait: ReturnType<typeof setTimeout> | undefined;
  private grip = 0;
  constructor(protected readonly ui: Ui, protected readonly c: C) {}

  /** Draws in `body`, px from its top as if nothing were scrolled; gives the height. */
  protected abstract content(d: Drawn, body: Rect, v: View): number;
  protected foot(_d: Drawn, _box: Rect): number {
    return 0;
  }
  protected abstract back(): void;

  draw(v: View): Drawn {
    const d = nothing();
    const m = v.w <= 700 ? 6 : Math.max(12, Math.min(28, 0.019 * v.w));
    const w = Math.min(1180, v.w - 2 * m);
    const b = { x: Math.round((v.w - w) / 2), y: Math.round(m), w: Math.round(w), h: Math.round(v.h - 2 * m) };
    this.boxes.box(d, 'ch-box', 6, b, this.title, v, true);
    this.boxes.put(d, this.ui, 'ch-back', 7, { x: b.x + 10, y: b.y + 10, w: 110, h: 44 }, 0, (s, hots) => backButton(s, hots, b, this.ui.hot, () => this.back()));
    const low = this.foot(d, b);
    // (24 px to the right are the scroll bar's.)
    const body = { x: b.x + 35, y: b.y + 47, w: b.w - 78, h: b.h - 47 - 21 - low };
    const wheel = (n: number): void => this.move(n * 24);
    d.hots.push({ id: 'ch-body', rect: { ...body, w: body.w + 24 }, cursor: 'default', press: () => this.away(), wheel });
    const h = this.content(d, body, v);
    this.most = Math.max(0, Math.ceil(h - body.h));
    if (this.scroll > this.most) {
      this.scroll = this.most;
      return this.draw(v);
    }
    if (this.most) {
      const thumb = Math.max(28, (body.h * body.h) / h);
      const at = { x: body.x + body.w + 15, y: body.y + ((body.h - thumb) * this.scroll) / this.most, w: 5, h: thumb };
      d.sheets.push({ id: 'ch-bar', z: 9, rect: at, svg: new Svg({ x: 0, y: 0, w: at.w, h: at.h }).box({ x: 0, y: 0, w: at.w, h: at.h }, { r: 2.5, fill: ['rgba(255,214,160,.22)'] }).toString() });
      const to = (y: number): void => this.move(((y - this.grip - body.y) / (body.h - thumb)) * this.most - this.scroll);
      d.hots.push({ id: 'ch-bar', rect: { x: at.x - 4, y: body.y, w: 13, h: body.h }, cursor: 'default', press: (_x, y) => ((this.grip = y >= at.y && y < at.y + thumb ? y - at.y : thumb / 2), to(y)), drag: (_x, y) => to(y), wheel });
    }
    this.told(d, v);
    return d;
  }
  /** Pressed beside everything. */
  protected away(): void {}
  protected move(by: number): void {
    this.scroll = Math.round(Math.max(0, Math.min(this.most, this.scroll + by)));
    this.ui.changed();
  }
  /** The stretch from `y` on, `h` px high, is brought in sight. */
  protected reveal(y: number, h: number, room: number): void {
    this.scroll = Math.max(0, Math.min(this.scroll, y), y + h - room);
  }

  /**
   * A part of what scrolls, drawn from its own corner: it is painted again
   * when it has changed or is cut otherwise, not when it only moves.
   * `m`: its shadows reach so far.
   */
  protected part(d: Drawn, id: string, z: number, r: Rect, view: Rect, m: number, state: unknown, make: Part): void {
    const area = cross({ x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m }, { x: view.x - m, y: view.y - 2, w: view.w + 2 * m, h: view.h + 4 });
    if (area.w <= 0 || area.h <= 0) return void this.made.delete(id);
    const [x, y] = [Math.floor(area.x - r.x), Math.floor(area.y - r.y)];
    const own = { x, y, w: Math.ceil(area.x + area.w - r.x) - x, h: Math.ceil(area.y + area.h - r.y) - y };
    const { hot } = this.ui;
    const key = (hots: Hot[]): string => JSON.stringify([r.w, r.h, own, state, hots.some((h) => h.id === hot) ? hot : '']);
    let was = this.made.get(id);
    if (!was || key(was.hots) !== was.key) {
      const s = new Svg(own);
      const hots: Hot[] = [];
      make(s, hots);
      this.made.set(id, (was = { key: key(hots), svg: s.toString(), hots }));
    }
    d.sheets.push({ id, z, rect: { x: r.x + own.x, y: r.y + own.y, w: own.w, h: own.h }, svg: was.svg });
    for (const h of was.hots) {
      const rect = cross({ ...h.rect, x: r.x + h.rect.x, y: r.y + h.rect.y }, view);
      if (rect.w > 0 && rect.h > 0) d.hots.push({ ...h, rect });
    }
  }
  /** A place that says more after a while. */
  protected tell(hots: Hot[], id: string, rect: Rect, text: string): void {
    hots.push({ id, rect, over: (on) => {
      clearTimeout(this.wait);
      if (this.tip) this.ui.changed();
      this.tip = null;
      if (on) this.wait = setTimeout(() => ((this.tip = { id, text }), this.ui.changed()), TIP_DELAY_MS);
    } });
  }
  private told(d: Drawn, v: View): void {
    const by = this.tip && d.hots.find((h) => h.id === this.tip!.id)?.rect;
    if (!by) return;
    const f = mono(12);
    const w = width(f, this.tip!.text) + 20;
    const r = { x: Math.round(Math.max(4, Math.min(v.w - w - 4, by.x + by.w / 2 - w / 2))), y: Math.round(by.y + by.h + 6), w: Math.ceil(w), h: 27 };
    const s = new Svg(r).box(r, { r: 4, fill: ['rgba(16,12,10,.97)'], border: 'rgba(255,214,160,.26)' });
    put(s, r.x + r.w / 2, r.y + 6, 15, this.tip!.text, f, LK.text, 'middle');
    d.sheets.push({ id: 'ch-tip', z: 12, rect: r, svg: s.toString() });
  }
  hidden(): void {
    clearTimeout(this.wait);
    this.tip = null;
  }
}

// ------------------------------------------------------------- the overview

const SLIP = 135;
const NAME = display(17, 0.1);

export class CharactersPage extends LargePage {
  private cur: string | null = null;
  private grid = { cols: 3, top: 81, room: 0 };
  readonly flash: Flash;
  constructor(ui: Ui, c: Characters) {
    super(ui, c);
    this.flash = new Flash(ui);
  }
  shown(): void {
    void this.c.read();
    void this.c.count();
  }
  protected back(): void {
    this.ui.pop(this);
  }
  private get at(): number {
    return Math.max(0, (this.c.items ?? []).findIndex((it) => characterKey(it.name) === this.cur));
  }
  private open(it: CharacterItem | undefined): void {
    if (it) this.ui.push(new CharacterPage(this.ui, this.c, it.name, (text) => this.flash.show(text, false, 6000)));
  }

  key(name: string): void {
    if (name === 'Escape') return this.back();
    const items = this.c.items ?? [];
    const n = items.length;
    if (!n) return;
    const { at } = this;
    const { cols, top, room } = this.grid;
    if (name === 'Enter' || name === 'NumpadEnter' || name === 'Space') return this.open(items[at]);
    const to = {
      ArrowLeft: Math.max(0, at - 1), ArrowRight: Math.min(n - 1, at + 1), ArrowUp: at >= cols ? at - cols : at, ArrowDown: at + cols < n ? at + cols : at,
      Home: 0, End: n - 1, Tab: (at + 1) % n, 'Shift+Tab': (at + n - 1) % n,
    }[name];
    if (to === undefined) return;
    this.cur = characterKey(items[to]!.name);
    const row = Math.floor(to / cols);
    this.reveal(row ? top + row * (SLIP + 12) : 0, row ? SLIP + 3 : top + SLIP + 3, room);
    this.ui.changed();
  }

  protected override foot(d: Drawn, b: Rect): number {
    const { items, runs } = this.c;
    const all = runs && items ? items.reduce((n, it) => n + (runs.get(characterKey(it.name)) ?? 0), 0) : null;
    const r = { x: b.x + 37, y: b.y + b.h - 50, w: b.w - 70, h: 30 };
    this.part(d, 'ch-foot', 7, r, r, 0, [all, this.flash.text, this.flash.bad], (s) => {
      hline(s, 0, 0, r.w);
      const f = serif(14);
      const words = footWords(all);
      put(s, r.w, 12, 16.8, words, f, LK.faint, 'end');
      if (this.flash.text) put(s, 0, 11, 18, fit(serif(16), this.flash.text, r.w - width(f, words) - 16), serif(16), this.flash.bad ? LK.flashFail : LK.flash);
    });
    return 39;
  }

  protected content(d: Drawn, body: Rect): number {
    const { items } = this.c;
    const y0 = body.y - this.scroll;
    this.part(d, 'ch-head', 7, { x: body.x, y: y0, w: body.w, h: 66 }, body, 0, [this.c.h.account(), items?.length], (s) => {
      const f = display(22, 0.1);
      put(s, 2, 4, 26.4, fit(f, this.c.h.account(), body.w - 4), f, LK.on);
      put(s, 2, 30.4, 19.5, items ? countWords(items.length) : 'Reading…', serif(15), LK.dim);
      hline(s, 0, 64, body.w);
    });
    if (items?.length === 0) {
      this.part(d, 'ch-empty', 7, { x: body.x, y: y0 + 121, w: body.w, h: 110 }, body, 0, 0, (s) => wrap(serif(19), EMPTY_WORDS, body.w - 32, true).forEach((l, i) => put(s, body.w / 2, 40 + i * 26.6, 26.6, l, serif(19), LK.dim, 'middle')));
      return 231;
    }
    const cols = body.w > 1000 ? 3 : body.w > 640 ? 2 : 1;
    this.grid = { cols, top: 81, room: body.h };
    const now = Date.now();
    const w = (body.w - 14 * (cols - 1)) / cols;
    const { at } = this;
    (items ?? []).forEach((it, i) => {
      const r = { x: Math.round(body.x + (i % cols) * (w + 14)), y: y0 + 81 + Math.floor(i / cols) * (SLIP + 12), w: Math.round(w), h: SLIP };
      const v = slipView(it, now);
      const face = this.c.face(it);
      this.part(d, `ch-slip-${v.key}`, 7, r, body, 14, [v, i === at], (s, hots) => {
        const on = i === at;
        const lit = this.ui.hot === `slip-${v.key}`;
        slip(s, r.w, v, on, lit);
        hots.push({
          id: `slip-${v.key}`, rect: { x: 0, y: 0, w: r.w, h: SLIP },
          over: (o) => void (o && ((this.cur = v.key), this.ui.changed())),
          press: () => ((this.cur = v.key), this.open(this.c.get(v.key))),
        });
      });
      this.part(d, `ch-face-${v.key}`, 8, { x: r.x + 12, y: r.y + 12, w: 112, h: 112 }, body, 2, faceSig(face), (s) => portrait(s, 112, face));
    });
    return 81 + Math.ceil((items?.length ?? 0) / cols) * (SLIP + 12) - 12 + 4;
  }
}

function slip(s: Svg, w: number, v: ReturnType<typeof slipView>, on: boolean, lit: boolean): void {
  s.box({ x: 0, y: 0, w, h: SLIP }, {
    r: 3,
    fill: [{ deg: 180, stops: lit ? [[0, 'rgba(255,207,143,.1)'], [1, 'rgba(255,207,143,.035)']] : [[0, 'rgba(255,207,143,.06)'], [1, 'rgba(255,207,143,.02)']] }],
    shadow: on
      ? [{ y: 1, color: 'rgba(255,207,143,.14)', inset: true }, { spread: 1, color: 'rgba(255,214,160,.5)', inset: true }, { blur: 16, spread: -6, color: 'rgba(255,190,110,.75)' }]
      : [{ y: 1, color: 'rgba(255,207,143,.12)', inset: true }, { spread: 1, color: 'rgba(255,207,143,.04)', inset: true }, { y: 1, blur: 3, color: 'rgba(0,0,0,.5)' }],
  });
  const [r, b] = [w - 3, SLIP - 3];
  s.raw(`<path d="M3.5 11V3.5H11M${r - 8} 3.5H${r - 0.5}V11M3.5 ${b - 8}V${b - 0.5}H11M${r - 8} ${b - 0.5}H${r - 0.5}V${b - 8}" fill="none" stroke="${EDGE}"/>`);
  const [x, end] = [138, w - 14];
  const level = width(mono(15), v.level);
  put(s, end, 14, 15, v.level, mono(15), LK.gold, 'end');
  const l = display(9, 0.1);
  put(s, end - level - 2, 17, 12, 'L', l, LK.dim, 'end');
  put(s, x, 12, 18.7, fit(NAME, v.name.toUpperCase(), end - level - width(l, 'L') - 10 - x), NAME, LK.on);
  put(s, x, 35.7, 17.3, fit(serif(15), v.line, end - x), serif(15), LK.item);
  hline(s, x, 61, end - x);
  hline(s, x, 93.5, end - x);
  const each = (end - x) / 7;
  v.strip.forEach((c, i) => {
    const mid = x + (i + 0.5) * each;
    put(s, mid, 66, 7.5, c.label.toUpperCase(), display(7.5, 0.1), LK.faint, 'middle');
    put(s, mid, 76.5, 13, c.value, mono(13), LK.text, 'middle');
    if (i) vline(s, x + i * each, 62, 31.5, GOLD_LINE);
  });
  put(s, x, 111, 11, v.played, mono(11), LK.dim);
  const place = serif(13.5);
  put(s, end, 110, 13.5, fit(place, v.place, end - x - width(mono(11), v.played) - 8), place, LK.faint, 'end');
}

// ------------------------------------------------------ one character's page

type Act = 'portrait' | 'runs' | 'remove';
/** Where the columns' right ends are, of the table's width. */
const MODS = [0.495, 0.736, 1];
const STATS = [0.22, 0.44, 0.635, 0.79, 1];

export class CharacterPage extends LargePage {
  private readonly id: string;
  readonly notes: Notes;
  private readonly view: CodeView;
  private at: Act | null = null;
  private typing = false;
  private past = 0;
  private pastMost = 0;
  private leaving = false;
  constructor(ui: Ui, c: Characters, private readonly name: string, private readonly say: (text: string) => void) {
    super(ui, c);
    this.id = characterKey(name);
    this.notes = c.writing = new Notes(c.h.store, this.id);
    this.view = new CodeView('ch-notes', this.notes.buf);
  }
  private get item(): CharacterItem | undefined {
    return this.c.get(this.id);
  }
  shown(): void {
    void this.c.read();
    void this.c.count();
  }
  override hidden(): void {
    super.hidden();
    this.blur();
  }
  /** The keys leave the notes. */
  blur(): void {
    this.typing = false;
    if (!this.leaving) void this.notes.save();
    this.ui.changed();
  }
  protected override away(): void {
    if (this.typing) this.blur();
  }
  protected back(): void {
    this.ui.pop(this);
  }

  private acts(): Act[] {
    const { look, history } = this.c.h;
    return [...(look ? (['portrait'] as const) : []), ...(history && this.runs ? (['runs'] as const) : []), 'remove'];
  }
  private get runs(): number {
    return this.c.runs?.get(this.id) ?? 0;
  }
  private act(a: Act): void {
    const it = this.item;
    if (!it || !this.acts().includes(a)) return;
    if (a === 'portrait') return this.c.h.look!(it);
    if (a === 'runs') return this.c.h.history!.open(it.name);
    const box = new Dialog(this.ui, {
      title: 'Remove', question: this.c.h.history ? removeWords(it.name) : removeWords(it.name).replace(' Your runs stay in History.', ''), wide: 520,
      buttons: [{ id: 'remove', label: 'Remove', letter: 'r', danger: true, press: () => void go() }, { id: 'cancel', label: 'Cancel', letter: 'c', enter: true, press: () => box.done() }],
      cancel: () => box.done(),
    });
    const go = async (): Promise<void> => {
      if (this.leaving) return;
      this.leaving = true;
      await this.notes.save();
      await this.c.h.store.remove(this.id);
      this.ui.pop(this);
      this.say(`${it.name} was removed from your characters.`);
    };
    this.ui.push(box);
  }

  key(name: string, text: string): void {
    this.ui.changed();
    if (this.typing) {
      if (name === 'Escape' || name === 'Tab' || name === 'Shift+Tab') return this.blur();
      if (!clipboard(this.notes.buf, this.ui, name)) this.notes.press(name, text);
      return;
    }
    if (name === 'Escape') return this.back();
    if (!this.item) return;
    const page = { PageUp: -400, PageDown: 400, Home: -1e6, End: 1e6 }[name];
    if (page) return this.move(page);
    const by = { Tab: 1, ArrowRight: 1, ArrowDown: 1, 'Shift+Tab': -1, ArrowLeft: -1, ArrowUp: -1 }[name];
    if (by) {
      const list = this.acts();
      const i = this.at ? list.indexOf(this.at) : -1;
      this.at = list[i < 0 ? (by > 0 ? 0 : list.length - 1) : (i + by + list.length) % list.length]!;
      return;
    }
    if (name === 'Enter' || name === 'NumpadEnter' || name === 'Space') return this.at ? this.act(this.at) : undefined;
    const l = text.toLowerCase();
    if (l === 'p') this.act('portrait');
    if (l === 'r') this.act('runs');
    if (l === 'n') this.write();
  }
  private write(): void {
    this.typing = true;
    this.at = null;
    const { y, h, room } = this.notesAt;
    this.reveal(y, h, room);
    this.ui.changed();
  }
  private notesAt = { y: 0, h: 0, room: 0 };

  protected content(d: Drawn, body: Rect, v: View): number {
    const it = this.item;
    if (!it) {
      const words = this.c.items ? `${this.name} is not among your characters.` : 'Reading…';
      this.part(d, 'ch-empty', 7, { x: body.x, y: body.y, w: body.w, h: 107 }, body, 0, words, (s) => put(s, body.w / 2, 40, 26.6, words, serif(19), LK.dim, 'middle'));
      return 107;
    }
    this.notes.take(it.notes);
    const top = body.y - this.scroll;
    const thin = body.w <= 760;
    // The three columns, or one under another.
    const share = (body.w - 60) / 3.12;
    const cols = thin ? [0, 0, 0].map((x) => ({ x, w: body.w })) : [{ x: 0, w: 1.12 * share }, { x: 1.12 * share + 30, w: share }, { x: 2.12 * share + 60, w: share }];
    const tl = thin ? { x: 0, y: 189, w: body.w, h: 234 } : { x: (2.1 * (body.w - 32)) / 3.1 + 32, y: 0, w: (body.w - 32) / 3.1, h: 200 };
    const place = (r: Rect): Rect => ({ ...r, x: Math.round(body.x + r.x), y: Math.round(top + r.y) });
    this.head(d, place({ x: 0, y: 0, w: thin ? body.w : tl.x - 32, h: thin ? 177 : 212 }), body, it, thin);
    this.timeline(d, place(tl), body, it, thin);
    const y1 = thin ? 423 : 212;
    const one = this.numbers(d, place({ ...cols[0]!, y: y1, h: 460 }), body, it, thin);
    const y2 = thin ? y1 + one : y1;
    const two = this.life(d, place({ ...cols[1]!, y: y2, h: 520 }), body, it);
    const y3 = thin ? y2 + two : y1;
    const n = { x: cols[2]!.x, y: y3 + 38.8, w: cols[2]!.w, h: thin ? 150 : Math.max(220, Math.max(one, two) - 38.8) };
    this.notesAt = { y: n.y - 28, h: n.h + 32, room: body.h };
    this.writing(d, place({ x: n.x, y: y3, w: n.w, h: 28 }), place(n), body, v);
    return n.y + n.h + 4;
  }

  private head(d: Drawn, r: Rect, body: Rect, it: CharacterItem, thin: boolean): void {
    const face = this.c.face(it);
    const [size, small] = thin ? [116, 50] : [178, 60];
    const por = { x: r.x + 2, y: r.y + 6, w: size, h: size };
    this.part(d, 'ch-face', 8, por, body, 2, faceSig(face), (s) => portrait(s, size, face));
    const lv = ringOf(it.snap);
    const off = thin ? 10 : 14;
    if (lv) {
      this.part(d, 'ch-ring', 9, { x: por.x + size + off - small, y: por.y + size + off - small, w: small, h: small }, body, 12, lv, (s, hots) => {
        ring(s, small, lv);
        this.tell(hots, 'ch-ring', { x: 0, y: 0, w: small, h: small }, lv.tip);
      });
    }
    const words = [it.snap.fullname ?? null, whoLine(it.snap), asOfWords(it.snap.at)] as const;
    const acts = this.acts();
    this.part(d, 'ch-id', 7, r, body, 2, [it.name, words, acts, this.runs, this.at], (s, hots) => {
      const x = thin ? 136 : 204;
      const w = r.w - x;
      const [full, who, asof] = words;
      const [gap, f1, f2, f3] = thin ? [3, display(22, 0.1), serif(17), mono(12)] : [5, display(30, 0.1), serif(22), mono(13)];
      let y = thin ? 10 : 14;
      put(s, x, y, f1.size * 1.2, fit(f1, it.name, w), f1, LK.on);
      y += f1.size * 1.2 + gap;
      if (full) {
        const lines = wrap(f2, full, w).slice(0, 2);
        for (const l of lines) put(s, x, y, f2.size * 1.1, l, f2, LK.head), (y += f2.size * 1.1);
        y += gap;
      }
      if (who) put(s, x, y, f3.size * 1.3, fit(f3, who, w), f3, LK.item), (y += f3.size * 1.3 + gap);
      y += 2;
      put(s, x, y, 16.8, asof, serif(14), LK.faint);
      const made: Record<Act, Button> = {
        portrait: { id: 'ch-portrait', label: 'Portrait', letter: 'p', icon: 'cameo' },
        runs: { id: 'ch-runs', label: `Runs ${this.runs}`, letter: 'r', icon: 'hourglass' },
        remove: { id: 'ch-remove', label: 'Remove', icon: 'trash', danger: true },
      };
      const shown: Act[] = this.c.h.history ? [...new Set<Act>([...acts.filter((a) => a === 'portrait'), 'runs', 'remove'])] : acts;
      const each = thin ? (r.w - 4 - 6 * (shown.length - 1)) / shown.length : 0;
      let bx = thin ? 2 : x;
      const by = thin ? 143 : y + 16.8 + 17;
      for (const a of shown) {
        if (!thin && a === 'remove' && shown.length > 1) bx += 4;
        const b: Button = { ...made[a], small: true, min: each, selected: this.at === a, disabled: !acts.includes(a), press: () => ((this.at = null), this.act(a)) };
        button(s, hots, bx, by, b, this.ui.hot);
        bx += buttonWidth(b) + (thin ? 6 : 10);
      }
    });
  }

  private timeline(d: Drawn, r: Rect, body: Rect, it: CharacterItem, thin: boolean): void {
    const y0 = thin ? 16 : 6;
    const list = { x: 0, y: y0 + 24.8, w: r.w, h: r.h - y0 - 24.8 };
    const f = serif(15);
    const rows = it.timeline.map((e) => ({ day: dayWords(e.at), lines: wrap(f, e.text, r.w - 82) }));
    const high = rows.reduce((h, e) => h + 11 + e.lines.length * 18, 4);
    this.pastMost = Math.max(0, high - list.h);
    this.past = Math.min(this.past, this.pastMost);
    this.part(d, 'ch-time', 7, r, body, 0, [rows, this.past], (s, hots) => {
      section(s, y0, r.w, 'Timeline');
      s.box(list, { r: 3, fill: ['rgba(6,5,4,.42)'], shadow: [...WELL_IN.slice(0, 2), { spread: 1, color: 'rgba(255,214,160,.12)', inset: true }] });
      s.clip({ ...list, y: list.y + 1, h: list.h - 2 }, () => {
        let y = list.y + 2 - this.past;
        rows.forEach((e, i) => {
          const h = 11 + e.lines.length * 18;
          if (y + h > list.y && y < list.y + list.h) {
            put(s, 10, y + 5, 17.4, e.day, mono(12), LK.dim);
            e.lines.forEach((l, k) => put(s, 74, y + 5 + k * 18, 18, l, f, LK.text));
            if (i < rows.length - 1) dots(s, 10, y + h - 1, r.w - 18, GOLD_LINE);
          }
          y += h;
        });
      }, 3);
      if (this.pastMost) {
        if (this.past < this.pastMost) s.box({ x: 1, y: list.y + list.h - 23, w: r.w - 2, h: 22 }, { r: [0, 0, 3, 3], fill: [{ deg: 180, stops: [[0, 'rgba(12,10,8,0)'], [1, 'rgba(12,10,8,.85)']] }] });
        const h = Math.max(20, (list.h * list.h) / high);
        s.box({ x: r.w - 6, y: list.y + 2 + ((list.h - 4 - h) * this.past) / this.pastMost, w: 4, h }, { r: 2, fill: ['rgba(255,214,160,.22)'] });
        hots.push({ id: 'ch-time', rect: list, cursor: 'default', press: () => this.away(), wheel: (n) => ((this.past = Math.max(0, Math.min(this.pastMost, this.past + n * 24))), this.ui.changed()) });
      }
    });
  }

  /** AGE and STATS. */
  private numbers(d: Drawn, r: Rect, body: Rect, it: CharacterItem, thin: boolean): number {
    const age = ageSection(it.snap);
    const rows = statRows(it.snap);
    const line = thin ? 24 : 28;
    const has = { cells: !!age && age.index >= 0, mods: !!age?.mods };
    const end = 36.8 + (age ? 34 : 20) + (has.cells ? 32 : 0) + (has.mods ? 70.5 : 0);
    const high = end + 12 + 24.8 + 21 + rows.length * line;
    this.part(d, 'ch-numbers', 7, { ...r, h: high }, body, 0, [age, rows, line], (s) => {
      const { w } = r;
      const th = display(8.5, 0.12);
      section(s, 12, w, 'Age');
      let y = 36.8;
      if (!age) put(s, 0, y, 16, NONE, mono(13), LK.faint);
      else {
        const [big, unit] = [mono(26), mono(12)];
        const by = baseline(big, y, 26);
        let x = 0;
        for (const [n, u] of [[age.years, 'y'], [age.months, 'm'], [age.days, 'd']] as const) {
          s.text(x, by, String(n), big, { color: LK.on });
          x += width(big, String(n)) + 3;
          s.text(x, by, u, unit, { color: LK.dim });
          x += width(unit, u) + 11;
        }
        if (age.phase) s.text(w, by, age.phase + (age.next ? ` · ${age.next}` : ''), serif(16), { color: LK.head, anchor: 'end' });
      }
      y += age ? 34 : 20;
      if (has.cells) {
        const each = (w - 2) / 7;
        s.raw(`<rect x=".5" y="${y + 0.5}" width="${w - 1}" height="21" fill="none" stroke="${LK.rule}"/>`);
        AGE_NAMES.forEach((n, i) => {
          const c = { x: 1 + i * each, y: y + 1, w: each, h: 20 };
          const [past, now] = [i < age!.index, i === age!.index];
          if (past || now) s.box(c, { fill: [now ? LK.gold : 'rgba(255,207,143,.04)'] });
          if (i) vline(s, c.x, c.y, 20, LK.rule);
          put(s, c.x + each / 2, c.y + 5, 11, n, mono(11), now ? '#1a1206' : past ? LK.dim : LK.faint, 'middle');
          if (now) s.raw(`<path d="M${c.x + age!.into * each - 4} ${y + 21}h8l-4 4z" fill="${LK.gold}"/>`);
        });
        y += 32;
      }
      const head = (names: readonly string[], ends: readonly number[]): void => {
        names.forEach((n, i) => put(s, w * ends[i]! - (ends.length > 3 ? 4 : 6) + 1, y + 6, 8.5, n.toUpperCase(), th, LK.dim, 'end'));
        hline(s, 0, y + 20, w);
        y += 21;
      };
      if (has.mods) {
        head(['HP', 'Mana', 'Moves'], MODS);
        for (const [i, [name, cells]] of ([['Points', age!.mods!.points], ['Regen', age!.mods!.regen]] as const).entries()) {
          if (i) dots(s, 0, y, w, GOLD_LINE);
          put(s, 0, y + 7.75, 8.5, name.toUpperCase(), th, LK.dim);
          cells.forEach((c, k) => put(s, w * MODS[k]! - 6, y + 5.5, 13, c.text, VALUE, c.dir === 'up' ? '#8fc79c' : c.dir === 'down' ? '#e3907f' : LK.text, 'end'));
          y += 24;
        }
      }
      y = end + 12;
      section(s, y, w, 'Stats');
      y += 24.8;
      const x4 = w * STATS[3]!;
      s.box({ x: x4, y: y + 21, w: w - x4, h: rows.length * line }, { fill: ['rgba(233,196,124,.06)'] });
      head(['Base', 'Rerolled', 'Trained', 'Age', 'Current'], STATS);
      rows.forEach((q, i) => {
        if (i) dots(s, 0, y, w, GOLD_LINE);
        put(s, 0, y + (line - 8.5) / 2 - 1, 8.5, q.label.toUpperCase(), th, LK.dim);
        const cells = [[q.base, LK.text], [q.rerolled, q.rerolledMoved ? LK.on : LK.text], [q.trained, q.trainedMoved ? LK.on : LK.text], [q.age, LK.item], [q.current, LK.gold]] as const;
        cells.forEach(([t, color], k) => put(s, w * STATS[k]! - 8, y + (line - 13) / 2, 13, t, VALUE, color, 'end'));
        y += line;
      });
    });
    return high;
  }

  /** LIFE AND BELONGINGS, and WHEREABOUTS. */
  private life(d: Drawn, r: Rect, body: Rect, it: CharacterItem): number {
    const [a, b] = [lifeLeads(it.snap), whereLeads(it.snap)];
    const draw: Part = (s, hots) => {
      const tip = (at: Rect, text: string): void => this.tell(hots, 'ch-played', at, text);
      section(s, 12, r.w, 'Life and belongings');
      const y = 36.8 + leads(s, 36.8, r.w, a, tip) + 12;
      section(s, y, r.w, 'Whereabouts');
      high = y + 24.8 + leads(s, y + 24.8, r.w, b, tip);
    };
    let high = 0;
    draw(new Svg({ x: 0, y: 0, w: 1, h: 1 }), []);
    this.part(d, 'ch-life', 7, { ...r, h: high }, body, 0, [a, b], draw);
    return high;
  }

  private writing(d: Drawn, head: Rect, r: Rect, body: Rect, v: View): void {
    this.part(d, 'ch-notes-head', 7, head, body, 0, 0, (s) => section(s, 12, head.w, 'Notes'));
    const { typing } = this;
    this.part(d, 'ch-notes-well', 7, r, body, 4, typing, (s) =>
      s.box({ x: 0, y: 0, w: r.w, h: r.h }, { r: 5, fill: ['rgba(6,5,4,.42)'], border: typing ? 'rgba(233,196,124,.55)' : 'rgba(255,214,160,.12)', shadow: [...WELL_IN, ...(typing ? [{ spread: 3, color: 'rgba(233,196,124,.14)' }] : [])] }));
    const took = (): void => {
      this.typing = true;
      this.at = null;
    };
    const { cells, hots } = this.view.draw(v, this.ui, { x: r.x + 1, y: r.y + 1, w: r.w - 2, h: r.h - 2 }, { focus: typing, hint: `Anything about ${this.name}…`, z: 8 }, took, () => this.ui.changed());
    cells.clip = cross(cells.clip, body);
    if (cells.clip.h > 0) d.cells.push(cells);
    // A wheel over notes that are all seen is the page's.
    const whole = this.notes.buf.bar.part >= 1;
    for (const h of hots) d.hots.push({ ...h, rect: cross(h.rect, body), ...(whole && !typing ? { wheel: undefined } : {}) });
  }
}
