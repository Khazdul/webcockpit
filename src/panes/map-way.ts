// The way to a room the player chose (stage 109 session 5b, ADR 0219): the
// small card on the map with the next step, how many are left, copy and end.
// The map's worker works the way out, draws it and keeps it up to date as
// they walk (src/map/guide.ts); this says it. NOTHING here sends anything to
// the game: copy puts text on the clipboard, and no more.
//
// - It lies along the map's foot, off the glass, the pane's edges and its
//   buttons; the way home goes up over it. Under a room's box, and while the
//   search is open, it is away: the box says the way too. In a map so low
//   that it would hide the player's own figure there is only the line.
// - It never takes the focus or a key, and Esc does not end a way: its cross,
//   the button in the room's box and `#map stop` do, and coming there.
// - Its place is worked out from what was measured when the panes were laid
//   out. A step of the player's writes its words and measures nothing.

import './map-way.css';
import type { WayNow } from '../map/find';
import type { ToGuide } from '../map/guide';
import { ELSEWHERE } from '../map/room-info';
import { signSvg } from '../map/pins';
import type { WorkerToMain } from '../map/protocol';
import type { Rect } from '../map/view';
import { el, setAttr, setHidden, setText } from './dom';
import { SVG_NS, iconSvg } from './icons';
import { type PaneTooltip, installPaneTooltip, setTip } from './pane-tooltip';
import { COPIED_MS } from './room-box';

/** "You are there" and "No way that is known" stand so long. */
export const TOLD_MS = 6000;
/** From the edges of the map, and from what else lies on it, px. */
const GAP = 6;
/** Its size, of its own letters'. */
const WIDE = 27;
const HIGH = 2.95;
/** One line only, where there is no room for two. */
const LOW = 2.05;
/** Narrower than this it has no arrow: the words say it. */
const NARROW = 18;
/** Narrower than this it says nothing. */
const LEAST = 8;
/** A finger's, px. */
const TOUCH = 46;
/** Half the player's own figure, in the middle of the map, with a little air, px. */
const FIGURE = 18;
/** Of a long way the tooltip says so many letters. */
const TIP = 240;

const stepsText = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);
const meet = (a: Rect, b: Rect, m = 0): boolean => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

/**
 * Where the card lies in `area`: along its foot, else as one line, else
 * beside the glass (`glass`: what is at the upper left); null: nowhere.
 * The first that is clear of the player's own figure, at `me`; `over`: none
 * is, and only a word that soon goes may lie there.
 */
export function wayPlace(area: Rect, em: number, touch: boolean, glass: Rect | null, me: { x: number; y: number }): (Rect & { low: boolean; over: boolean }) | null {
  const [left, foot] = [area.x + GAP, area.y + area.h - GAP];
  const wide = Math.min(area.w - 2 * GAP, WIDE * em);
  const high = (n: number): number => Math.ceil(Math.max(touch ? TOUCH : 0, n * em));
  const at = (x: number, w: number, low: boolean): Rect & { low: boolean } => {
    const h = high(low ? LOW : HIGH);
    return { x, y: foot - h, w: Math.floor(w), h, low };
  };
  const past = glass ? glass.x + glass.w + GAP : left;
  const beside = Math.min(area.x + area.w - GAP - past, WIDE * em);
  const fits = (r: Rect): boolean => r.w >= LEAST * em && r.y >= area.y && !(glass && meet(r, glass, GAP - 1));
  const figure = { x: me.x - FIGURE, y: me.y - FIGURE, w: 2 * FIGURE, h: 2 * FIGURE };
  const all = [at(left, wide, false), at(left, wide, true), at(past, beside, false), at(past, beside, true)].filter(fits);
  const clear = all.find((c) => !meet(c, figure));
  return clear ? { ...clear, over: false } : all[0] ? { ...all[0], over: true } : null;
}

export interface MapWayOptions {
  doc: Document;
  /** It is put before this, over the map. */
  before: HTMLElement;
  /** Where on the map something may lie, px of the pane's content; null: the map is not seen. */
  area: () => Rect | null;
  /** The middle of the map, where the player's own figure stands. */
  me: () => { x: number; y: number };
  /** What has the map's upper left: the glass, or the plate of what is marked. */
  glass: () => Rect | null;
  /** The room's box, as it lies over the map. */
  box: () => Rect | null;
  /** The search is open: the card waits. */
  searching: () => boolean;
  say: (m: ToGuide) => void;
  copy: (text: string) => Promise<boolean>;
  /** The wheel over it is the map's. */
  wheel: (e: WheelEvent) => void;
  touch: boolean;
  /** It has come, gone or changed its place. */
  changed: () => void;
}

export class MapWay {
  private readonly card: HTMLDivElement;
  private readonly coin: HTMLSpanElement;
  private readonly arrow: SVGPathElement;
  private readonly goal: HTMLImageElement;
  private readonly words: HTMLDivElement;
  private readonly main: HTMLSpanElement;
  private readonly on: HTMLSpanElement;
  private readonly then: HTMLSpanElement;
  private readonly name: HTMLSpanElement;
  private readonly count: HTMLSpanElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly endBtn: HTMLButtonElement;
  private readonly tip: PaneTooltip;
  private readonly untip: () => void;

  private way: WayNow | null = null;
  /** The room that was asked for, by its name: there may be no way to it. */
  private wanted = '';
  private told: { word: string; name: string; fine: boolean } | null = null;
  private toldEnds: ReturnType<typeof setTimeout> | null = null;
  private ticks: ReturnType<typeof setTimeout> | null = null;
  /** Its place as the panes were laid out; undefined: to be measured. */
  private place: ReturnType<typeof wayPlace> | undefined = undefined;
  private shown = false;
  /** Its place as it was written last. */
  private placed = '';
  private em = 13;

  constructor(private readonly o: MapWayOptions) {
    const { doc } = o;
    const button = (cls: string, says: string, go: () => void): HTMLButtonElement => {
      const b = el(doc, 'button', `wc-mw-btn ${cls}`);
      b.type = 'button';
      b.tabIndex = -1;
      b.setAttribute('aria-label', says);
      setTip(b, says);
      b.addEventListener('click', go);
      return b;
    };
    this.card = el(doc, 'div', 'wc-mw');
    this.card.hidden = true;
    this.card.setAttribute('role', 'region');
    this.coin = el(doc, 'span', 'wc-mw-coin');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '-16 -16 32 32');
    svg.setAttribute('aria-hidden', 'true');
    this.arrow = doc.createElementNS(SVG_NS, 'path');
    svg.append(this.arrow);
    this.coin.append(svg);
    this.goal = el(doc, 'img', 'wc-mw-goal');
    this.goal.alt = '';
    this.words = el(doc, 'div', 'wc-mw-words');
    [this.main, this.on, this.then, this.name, this.count] = (['main', 'on', 'then', 'name', 'count'] as const).map((c) => el(doc, 'span', `wc-mw-${c}`)) as [HTMLSpanElement, HTMLSpanElement, HTMLSpanElement, HTMLSpanElement, HTMLSpanElement];
    const [a, b] = [el(doc, 'div', 'wc-mw-line'), el(doc, 'div', 'wc-mw-line wc-mw-second')];
    const first = el(doc, 'span', 'wc-mw-first');
    first.append(this.main, this.on);
    a.append(first, this.then);
    b.append(this.name, this.count);
    this.words.append(a, b);
    this.copyBtn = button('wc-mw-copy', 'Copy the whole way', () => this.copy());
    this.endBtn = button('wc-mw-end', '', () => (this.way ? this.stop() : this.hush()));
    this.endBtn.append(iconSvg(doc, 'close', ''));
    this.tick(false);
    this.card.append(this.coin, this.goal, this.words, this.copyBtn, this.endBtn);
    // The keys stay the game's.
    this.card.addEventListener('mousedown', (e) => e.preventDefault());
    this.card.addEventListener('contextmenu', (e) => e.preventDefault());
    this.card.addEventListener('wheel', o.wheel, { passive: false });
    o.before.before(this.card);
    this.tip = installPaneTooltip(doc);
    this.untip = this.tip.attach(this.card);
  }

  dispose(): void {
    if (this.toldEnds !== null) clearTimeout(this.toldEnds);
    if (this.ticks !== null) clearTimeout(this.ticks);
    this.untip();
    this.card.remove();
  }

  // ------------------------------------------------------------- the way

  /** To which room the way is shown; null: none is. */
  get to(): number | null {
    return this.way?.to ?? null;
  }
  /** Where it lies on the map, px of the pane's content; null: it is not there. */
  get where(): Rect | null {
    return this.shown ? this.place! : null;
  }

  /** The way to `room` from here on; the whole of it is shown for a moment. */
  lead(room: number, name: string): void {
    this.wanted = name || 'A room without a name';
    const area = this.o.area();
    const card = this.measured();
    const free = area && card && !card.over ? { ...area, h: Math.max(0, card.y - area.y) } : area;
    this.o.say({ t: 'way', to: room, look: true, ...(free ? { free } : {}) });
  }
  /** No way is shown any more; false: none was. */
  stop(): boolean {
    const had = this.way !== null;
    if (had) this.o.say({ t: 'way', to: null });
    this.hush();
    return had;
  }
  take(m: Extract<WorkerToMain, { t: 'wayNow' }>): void {
    const was = this.way;
    this.way = m.done ? null : m.way;
    if (m.done) this.tell('You are there', m.way!.name, true);
    else if (m.none) this.tell('No way that is known', was?.name ?? this.wanted, false);
    else if (m.way) this.hush(false);
    if (was?.to !== this.way?.to) this.tick(false);
    this.write();
    this.settle();
  }
  private tell(word: string, name: string, fine: boolean): void {
    this.hush(false);
    this.told = { word, name: name || 'A room without a name', fine };
    this.toldEnds = setTimeout(() => this.hush(), TOLD_MS);
  }
  private hush(settle = true): void {
    if (this.toldEnds !== null) clearTimeout(this.toldEnds);
    this.toldEnds = this.told = null;
    if (settle) this.settle();
  }
  private copy(): void {
    const { way } = this;
    if (!way) return;
    void this.o.copy(way.dirs).then((ok) => ok && this.way && this.tick(true));
  }
  /** The tick at what was copied, for a while. */
  private tick(on: boolean): void {
    if (this.ticks !== null) clearTimeout(this.ticks);
    this.ticks = on ? setTimeout(() => this.tick(false), COPIED_MS) : null;
    if (this.copyBtn.firstChild && on === this.copyBtn.hasAttribute('data-done')) return;
    this.copyBtn.toggleAttribute('data-done', on);
    const svg = iconSvg(this.o.doc, 'close', '');
    svg.querySelector('path')!.setAttribute('d', on ? 'M4 12.500l5.500 5.500L20 6.500' : 'M8.5 8.500h12v12.500h-12zM5.500 15.500H3v-13h12.500V5.500');
    this.copyBtn.replaceChildren(svg);
  }

  // ------------------------------------------------------------ the card

  /** The panes lie otherwise, or its letters have another size. */
  laid(): void {
    this.place = undefined;
    this.settle();
  }
  /** Something it gives way to has come, gone or moved. */
  settle(): void {
    const r = (this.way || this.told) && !this.o.searching() ? this.measured() : null;
    const box = r && this.o.box();
    // (Where it would hide the player's own figure there is the line alone; "You are there" goes by itself.)
    const on = r !== null && !(r.over && !this.told) && !(box && meet(r, box, 2));
    const was = this.shown ? this.placed : '';
    this.shown = on;
    if (on) {
      const { style } = this.card;
      const key = `${r.x},${r.y},${r.w},${r.h},${r.low}`;
      if (key !== this.placed) {
        this.placed = key;
        Object.assign(style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
        this.card.toggleAttribute('data-low', r.low);
        this.card.toggleAttribute('data-narrow', r.w < NARROW * this.em);
      }
    }
    setHidden(this.card, !on);
    if (was !== (on ? this.placed : '')) this.o.changed();
  }
  private measured(): ReturnType<typeof wayPlace> {
    if (this.place !== undefined) return this.place;
    const area = this.o.area();
    // (Hidden it has its letters' size all the same.)
    this.em = parseFloat(this.o.doc.defaultView!.getComputedStyle(this.card).fontSize) || 13;
    const place = area && wayPlace(area, this.em, this.o.touch, this.o.glass(), this.o.me());
    if (area) this.place = place;
    return place;
  }

  private write(): void {
    const { way, told, card } = this;
    if (!way && !told) return;
    card.toggleAttribute('data-told', told !== null);
    setAttr(card, 'data-fine', told ? String(told.fine) : null);
    setHidden(this.copyBtn, told !== null);
    setHidden(this.coin, told !== null);
    setHidden(this.goal, told === null);
    if (told && !this.goal.src) this.goal.src = `data:image/svg+xml,${encodeURIComponent(signSvg('goal'))}`;
    const name = way ? way.name || 'A room without a name' : told!.name;
    setText(this.main, told ? told.word : way!.next.main);
    setText(this.on, told || !way!.next.on ? '' : `, ${way!.next.on}`);
    setText(this.then, told ? '' : `, ${way!.next.then}`);
    setText(this.name, name);
    setText(this.count, told ? '' : stepsText(way!.steps));
    this.count.toggleAttribute('data-deadly', !told && way!.deadly);
    setAttr(card, 'aria-label', told ? 'The way' : `The way to ${name}`);
    const end = told ? 'Close' : 'Do not show the way any more';
    setAttr(this.endBtn, 'aria-label', end);
    setTip(this.endBtn, end, null, 'mw-end');
    if (told) setTip(this.words, null);
    else {
      const { dirs, deadly, steps, unsure } = way!;
      const cut = dirs.length > TIP ? `${dirs.slice(0, dirs.lastIndexOf(' ', TIP))} …` : dirs;
      setTip(this.words, `${stepsText(steps)}${deadly ? ', through a death trap' : ''}${unsure ? `, ${ELSEWHERE}` : ''}\n${cut}`, name, 'mw-way');
      this.point(way!.dir);
    }
    if (!card.hidden) this.tip.refresh();
  }
  /** The compass point; up and down are a stair's arrows; a dot where nobody knows. */
  private point(dir: number): void {
    const turn = [0, 180, 90, 270, 0, 180][dir];
    this.coin.toggleAttribute('data-stairs', dir === 4 || dir === 5);
    setAttr(this.arrow, 'd', dir > 5 ? 'M-3.500 0a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0' : dir > 3 ? 'M-6.500-1.500L0-8l6.500 6.500M-6.500 6.500L0 0l6.500 6.500' : 'M0-10.500L8.200 7.500 0 3.600-8.200 7.500z');
    setAttr(this.arrow, 'transform', turn ? `rotate(${turn})` : null);
  }
}
