// The group on the Map pane (stage 109 session 4, ADR 0218 addendum): a plate
// at the map's edge for each one who is outside the picture, with an arrow in
// their colour and their name, and the sign that says whom the map follows
// instead of the player. The map's worker says who is where (`beacons`,
// `company`: src/map/company.ts); where the plates stand is worked out by
// src/map/beacons.ts, as in the desktop app.
//
// - Buttons over the canvas, moved by `transform` alone. The worker speaks at
//   most every 30 ms and only on a change; nothing here is measured while the
//   map moves (`ground` gives what the pane knows from its last layout).
// - They never take the focus: the keys are the game's.
// - A plate that something pushes aside (the room's box, another plate) slides
//   there; one that follows the picture is there at once.
// - A press is a `pointerdown` and `pointerup` on the same plate, wherever it
//   has gone in between: they move with those they point to.
// - Without anybody outside the picture there is no element at all.

import './map-company.css';
import { NAME_MAX, layPlates, roomy, shortNames } from '../map/beacons';
import { type Beacon, type FromCompany, type Led, type LedState, YOU } from '../map/company';
import type { Rect } from '../map/view';
import { ringCss } from '../looks/ring';
import { el, setAttr, setProp, setText } from './dom';
import { SVG_NS } from './icons';
import { type PaneTooltip, installPaneTooltip, setTip } from './pane-tooltip';

/** The arrow turns in such steps, degrees. */
const TURN = 5;
/** A plate goes no further than this at once, px. */
const LEAP = 8;
/** A press that has moved no further than this is one, CSS px. */
const PRESS_PX = 8;
/** Between the sign and what lies beside it, px. */
const GAP = 5;
/** A finger's, px. */
const TOUCH = 44;

/** The map as it is for the plates, px of its canvas. */
export interface MateGround {
  /** Where they may stand: the picture less the pane's own (its buttons, title and edges). */
  box: Rect;
  /** What lies on it. */
  taken: readonly Rect[];
  /** The plates' font size, px. */
  font: number;
  family: string;
  touch: boolean;
}

export interface MapCompanyOptions {
  doc: Document;
  /** They lie over this one, under what follows it. */
  after: Element;
  /** Null: there are none (hidden, a lens). */
  ground: () => MateGround | null;
  follow: (id: number | null) => void;
  /** Everyone's names, for the shortest that tell them apart. */
  names: () => readonly string[];
  requestFrame: (cb: () => void) => void;
  /** The player wants nothing to move. */
  calm: () => boolean;
  /** The wheel over a plate is the map's. */
  wheel: (e: WheelEvent) => void;
}

/** What the sign says, whole and in a narrow pane. */
export const signText = (name: string, state: LedState): readonly [string, string] =>
  state === 'left' ? [`${name} has left your group`, `${name} has left`] : state === 'lost' ? [`${name} is somewhere the map does not know`, `${name} is off the map`] : [`Following ${name}`, name];

const meet = (a: Rect, b: Rect, m: number): boolean => a.x < b.x + b.w + m && a.x + a.w + m > b.x && a.y < b.y + b.h + m && a.y + a.h + m > b.y;

/** Where the sign stands: at the top in the middle, under what is there, or beside it; null: nowhere. */
export function signPlace(w: number, h: number, box: Rect, taken: readonly Rect[]): Rect | null {
  const [right, foot] = [box.x + box.w - w - GAP, box.y + box.h - h - GAP];
  const [x, y] = [Math.round(box.x + (box.w - w) / 2), box.y + GAP];
  const free = (r: Rect): boolean => r.x >= box.x && r.x <= right + GAP && r.y >= box.y && r.y <= foot + GAP && !taken.some((q) => meet(r, q, GAP));
  const at = [
    [x, y],
    // (Beside it before under it: it stays at the top while it can.)
    ...taken.flatMap((q) => [[q.x + q.w + GAP, y], [q.x - w - GAP, y]]),
    ...taken.map((q) => [x, q.y + q.h + GAP]).sort((a, b) => a[1]! - b[1]!),
    [x, foot],
  ];
  return at.map(([x, y]) => ({ x: Math.round(x!), y: Math.round(y!), w, h })).find(free) ?? null;
}

interface Plate {
  el: HTMLButtonElement;
  name: HTMLElement;
  arrow: SVGElement;
  /** Where it was drawn last. */
  at: { x: number; y: number };
}

export class MapCompany {
  private list: readonly Beacon[] = [];
  private led: Led | null = null;
  private state: LedState = 'with';
  private host: HTMLElement | null = null;
  private readonly plates = new Map<number, Plate>();
  private sign: { el: HTMLElement; text: HTMLElement; tip: HTMLElement } | null = null;
  private press: { pointer: number; id: number; x: number; y: number } | null = null;
  private scheduled = false;
  /** The picture is another now: nothing slides there from where it stood. */
  private cut = false;
  private boxed = '';
  private readonly tip: PaneTooltip;
  private untip: (() => void) | null = null;
  private readonly widths = new Map<string, number>();
  private pen: CanvasRenderingContext2D | null | undefined;
  private gone = false;

  constructor(private readonly o: MapCompanyOptions) {
    this.tip = installPaneTooltip(o.doc);
  }

  take(m: FromCompany): void {
    if (m.t === 'beacons') {
      this.list = m.list;
      if (m.cut) this.cut = true;
      // (Its own picture has just been drawn: they go with it.)
      this.lay();
    } else {
      [this.led, this.state] = [m.led, m.state];
      this.lay();
    }
  }

  /** Something on the map has come, gone or moved: once a frame. */
  laid(): void {
    if (this.scheduled || this.gone || (!this.list.length && !this.led)) return;
    this.scheduled = true;
    this.o.requestFrame(() => {
      this.scheduled = false;
      if (!this.gone) this.lay();
    });
  }

  /** The worker is gone, and all it knew. */
  clear(): void {
    this.list = [];
    this.led = null;
    this.state = 'with';
    this.lay();
  }

  dispose(): void {
    this.gone = true;
    this.clear();
  }

  // ---------------------------------------------------------- where they stand

  private lay(): void {
    const g = this.list.length || this.led ? this.o.ground() : null;
    if (!g) return this.drop();
    const host = (this.host ??= this.makeHost());
    if (!host.isConnected) this.o.after.after(host);
    setProp(host, 'font-size', `${g.font}px`);
    // (The pane has another size or place: nothing slides there from outside it.)
    const box = `${g.box.x},${g.box.y},${g.box.w},${g.box.h}`;
    if (box !== this.boxed) this.cut = true;
    this.boxed = box;
    const h = g.touch ? TOUCH : Math.round(1.75 * g.font);
    setProp(host, '--h', `${h}px`);
    const taken = [...g.taken];
    const sign = this.laySign(g, h);
    if (sign) taken.push(sign);
    this.layPlates(g, h, taken);
    this.cut = false;
    this.tip.refresh();
  }

  private drop(): void {
    if (!this.host) return;
    this.host.remove();
    this.host.replaceChildren();
    this.untip?.();
    this.untip = null;
    this.host = null;
    this.sign = null;
    this.press = null;
    this.plates.clear();
  }

  private laySign(g: MateGround, h: number): Rect | null {
    const { led } = this;
    if (!led) {
      this.sign?.el.remove();
      this.sign = null;
      return null;
    }
    const s = (this.sign ??= this.makeSign());
    const [long, short] = signText(led.name, this.state);
    const wide = (t: string): number => Math.ceil(0.6 * g.font + 0.6 * g.font + 0.5 * g.font + this.width(t, g) + 0.3 * g.font + h + 2);
    const most = g.box.w - 2 * GAP;
    const text = wide(long) <= most ? long : short;
    const w = Math.min(most, wide(text));
    const r = signPlace(w, h, g.box, g.taken);
    setText(s.text, text);
    setAttr(s.el, 'data-state', this.state);
    setProp(s.el, '--c', ringCss(led.color, 0));
    setTip(s.tip, this.state === 'with' ? `The map goes where ${led.name} goes, also while you walk.` : `${long}. The map goes back to you in a moment.`, null, 'mate-sign');
    setProp(s.el, 'width', `${w}px`);
    setAttr(s.el, 'data-none', r ? null : '');
    if (r) setProp(s.el, 'transform', `translate(${r.x}px, ${r.y}px)`);
    return r;
  }

  private layPlates(g: MateGround, h: number, taken: readonly Rect[]): void {
    const cut = (n: string): string => (n.length > NAME_MAX ? `${n.slice(0, NAME_MAX - 1)}…` : n);
    // Border and room at the ends, the arrow, the name, the mark for another layer.
    const wide = (t: string, up: number): number => Math.ceil(2 + 1.75 * g.font + this.width(t, g) + 0.55 * g.font + (up ? 0.9 * g.font : 0));
    const as = (text: (b: Beacon) => string) => this.list.map((b) => ({ b, text: text(b), w: wide(text(b), b.up) }));
    const whole = as((b) => cut(b.name));
    const brief = (): typeof whole => {
      const short = shortNames([...this.o.names(), ...this.list.map((b) => b.name)]).set('You', 'You');
      return as((b) => cut(short.get(b.name)!));
    };
    const full = whole.length > 0 && roomy(whole.map((q) => q.w), h, g.box);
    let laid = layPlates(full ? whole : brief(), h, g.box, taken);
    if (full && laid.length < whole.length) laid = layPlates(brief(), h, g.box, taken);
    for (const [id, p] of this.plates) {
      if (laid.some((q) => q.id === id)) continue;
      p.el.remove();
      this.plates.delete(id);
    }
    let on = false;
    for (const q of laid) {
      const b = this.list.find((x) => x.id === q.id)!;
      let p = this.plates.get(q.id);
      const fresh = !p;
      if (!p) this.plates.set(q.id, (p = this.makePlate(q.id)));
      let { x, y } = q;
      const far = fresh || this.cut || this.o.calm() ? 0 : Math.hypot(x - p.at.x, y - p.at.y);
      if (far > LEAP) {
        const by = Math.max(LEAP, far * 0.3) / far;
        [x, y] = [Math.round(p.at.x + (x - p.at.x) * by), Math.round(p.at.y + (y - p.at.y) * by)];
        on = true;
      }
      p.at = { x, y };
      setProp(p.el, 'transform', `translate(${x}px, ${y}px)`);
      setProp(p.el, 'width', `${q.w}px`);
      setAttr(p.el, 'data-right', q.right ? '' : null);
      setAttr(p.el, 'data-up', b.up ? String(b.up) : null);
      setProp(p.el, '--c', ringCss(b.color, 0));
      setText(p.name, q.text);
      setAttr(p.arrow, 'transform', `rotate(${(Math.round((Math.atan2(b.v, b.u) * 180) / Math.PI / TURN) * TURN) % 360})`);
      const where = `${b.place ? `At ${b.place}` : 'In a room without a name'}${b.up ? `, ${b.up > 0 ? 'above' : 'below'} this layer` : ''}.`;
      const what = b.id === YOU ? 'Press to go back to your character.' : 'Press to go there and follow.';
      setTip(p.el, `${where} ${what}`, b.name, `mate-${b.id}`);
      setAttr(p.el, 'aria-label', `${b.name}. ${where} ${what}`);
      if (fresh) this.host!.append(p.el);
    }
    if (on) this.laid();
  }

  /** How wide `text` is in the plates' font, px: asked of a canvas, not of the page, and once for each. */
  private width(text: string, g: MateGround): number {
    const key = `${g.font}|${g.family}|${text}`;
    let w = this.widths.get(key);
    if (w !== undefined) return w;
    if (this.pen === undefined) this.pen = this.o.doc.createElement('canvas').getContext('2d');
    if (this.pen && typeof this.pen.measureText === 'function') {
      this.pen.font = `bold ${g.font}px ${g.family}`;
      w = this.pen.measureText(text).width;
    } else w = 0.61 * g.font * text.length;
    if (this.widths.size > 400) this.widths.clear();
    this.widths.set(key, w);
    return w;
  }

  // -------------------------------------------------------------- the elements

  private makeHost(): HTMLElement {
    const host = el(this.o.doc, 'div', 'wc-mates');
    // The keys stay the game's.
    host.addEventListener('mousedown', (e) => e.preventDefault());
    host.addEventListener('wheel', this.o.wheel, { passive: false });
    this.untip = this.tip.attach(host);
    return host;
  }

  private drawing(cls: string, box: string, d: string): { svg: SVGSVGElement; path: SVGPathElement } {
    const { doc } = this.o;
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', box);
    svg.setAttribute('aria-hidden', 'true');
    const path = doc.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
    return { svg, path };
  }

  private makePlate(id: number): Plate {
    const { doc } = this.o;
    const b = el(doc, 'button', 'wc-mate');
    b.type = 'button';
    b.tabIndex = -1;
    b.dataset.mate = String(id);
    const { svg, path } = this.drawing('wc-mate-to', '-12 -12 24 24', 'M8.5 0L-5 6.500L-2.500 0L-5 -6.500z');
    const name = el(doc, 'span', 'wc-mate-name');
    b.append(svg, name, this.drawing('wc-mate-up', '0 0 24 24', 'M4 16l8-8 8 8').svg);
    const go = (): void => this.o.follow(id === YOU ? null : id);
    b.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.press = { pointer: e.pointerId, id, x: e.clientX, y: e.clientY };
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic events have no active pointer */
      }
    });
    b.addEventListener('pointerup', (e) => {
      const p = this.press;
      this.press = null;
      if (p?.id === id && p.pointer === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= PRESS_PX) go();
    });
    b.addEventListener('pointercancel', () => (this.press = null));
    // (Without a pointer: a screen reader's press.)
    b.addEventListener('click', (e) => e.detail === 0 && go());
    return { el: b, name, arrow: path, at: { x: 0, y: 0 } };
  }

  private makeSign(): NonNullable<MapCompany['sign']> {
    const { doc } = this.o;
    const s = el(doc, 'div', 'wc-mate-sign');
    const tip = el(doc, 'div', 'wc-mate-says');
    tip.setAttribute('role', 'status');
    const text = el(doc, 'span', 'wc-mate-name');
    tip.append(el(doc, 'i', 'wc-mate-dot'), text);
    const x = el(doc, 'button', 'wc-mate-end');
    x.type = 'button';
    x.tabIndex = -1;
    x.setAttribute('aria-label', 'Back to your character');
    x.append(this.drawing('', '0 0 24 24', 'M6 6l12 12M18 6L6 18').svg);
    setTip(x, 'Back to your character', null, 'mate-end');
    x.addEventListener('click', () => this.o.follow(null));
    s.append(tip, x);
    this.host!.append(s);
    return { el: s, text, tip };
  }
}
