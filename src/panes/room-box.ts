// The box of a room on the map (ADR 0218): opened by a press on the room,
// beside it and never over it (src/map/beside.ts, shared with the desktop
// app). The map's worker says what is in the room and where its square is
// (src/map/guide.ts); this shows it.
//
// - `position: fixed` in the cockpit (`host`), so it reaches past the Map
//   pane where it must and stays inside the window. It goes along with its
//   room while the map moves: one `transform` a message, nothing measured.
// - It takes no keys and never the focus: the game's line has them all the
//   while. Esc closes it before the line hears of it; so do its x, a press
//   beside it (the press does its own work too) and its room leaving the
//   picture. A press on the map is the map's: another room, or none.
//   The log player hears keys first and leaves that Esc to it (view.ts).
// - Without a place beside the room (a very small window) it lies along the
//   lower edge, and the map is asked to give way (`boxFree`).
// - All of it runs on presses and on the worker's messages; nothing of it is
//   there while no box is open but the pane's own listeners.
//
// Parts, from above: name and area; what the signs stand for, with the map's
// words; the text, which rolls when there is much of it (it fades out where there is
// more: `data-above`, `data-below`); the exits; the foot
// (how far, the way in words, Copy). The player's own note and its pin have
// their place between the exits and the foot, and their buttons beside Copy
// (stage 109, session 6b); the button that draws the way too (5b).

import './room-box.css';
import { type Side, SLIVER, beside, costOf, covers, hidden, within } from '../map/beside';
import { type BoxFor, type Fact, type FromBox, type RoomInfo, type ToBox, exitWords, farWords } from '../map/room-info';
import type { Flag } from '../map/signs';
import type { Rect } from '../map/view';
import { OWN_KEYS_ATTR } from '../ui/input-pane';
import { cropSign } from './sign-pictures';

/** From its room, and from the window's edge, px. */
const GAP = 14;
const EDGE = 6;
/** Its height at the most, of the window's; over or under its room it may be so low, px. */
const MOST = 0.7;
const LOWEST = 200;
/** Along the lower edge it takes so much of the height. */
const LOW = 0.55;
/** It goes in this time (room-box.css). */
export const FADE_MS = 120;
/** The tick at what was copied stands so long. */
export const COPIED_MS = 1400;

/** The window as it is for the box, client px. */
export interface Ground {
  /** The map's picture; `k`: px of it for one of the worker's. */
  map: Rect;
  k: number;
  /** Where the box may lie. */
  free: Rect;
  /** What else there is to be seen, and how much it matters: the map is 1. */
  mind: () => readonly (readonly [Rect, number])[];
}

export interface RoomBoxOptions {
  doc: Document;
  /** Where the element lives (the cockpit); null: not placed. */
  host: () => HTMLElement | null;
  /** Null: the map is not seen. */
  ground: () => Ground | null;
  say: (m: ToBox) => void;
  /** Whether it tells how far it is and the way there: not in a saved run. */
  ways: () => boolean;
  /** A sign's picture, or null. */
  picture: (flag: Flag) => string | null;
  copy: (text: string) => Promise<boolean>;
  /** The map takes this press itself. */
  mapPress: (e: PointerEvent) => boolean;
  /** It has come, gone or moved. */
  changed?: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const DRAWN = {
  close: 'M6 6l12 12M18 6L6 18',
  copy: 'M8.5 8.500h12v12.500h-12zM5.500 15.500H3v-13h12.500V5.500',
  done: 'M4 12.500l5.500 5.500L20 6.500',
  map: 'M3 6.200l6-2.700v14.300l-6 2.700zM9 3.500l6 2.700v14.300l-6-2.700M15 6.200l6-2.700v14.300l-6 2.700',
  who: 'M12 3.800a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4.500 20.500c0-4.300 3-6.800 7.500-6.800s7.500 2.500 7.500 6.800',
} as const;

function drawing(doc: Document, name: keyof typeof DRAWN): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = doc.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', DRAWN[name]);
  svg.append(p);
  return svg;
}

export class RoomBox {
  private el: HTMLDivElement | null = null;
  private info: RoomInfo | null = null;
  /** Its room in the map's picture, and the player's token when it is there and not in this room; the worker's px. */
  private rect: Rect | null = null;
  private you: Rect | null = null;
  private n = 0;
  private asked = false;
  /** Its natural size; null: to be measured. */
  private size: { w: number; h: number } | null = null;
  private at: { x: number; y: number; h: number; side: Side | null; up: number } | null = null;
  private now: Ground | null = null;
  /** Where the corner of the window is to a fixed box here (0, 0 but in a frame that is transformed). */
  private origin = { x: 0, y: 0 };
  /** The map gives way: it has been told. */
  private gave = false;
  private going: ReturnType<typeof setTimeout> | null = null;
  private ticks: ReturnType<typeof setTimeout> | null = null;
  private listening = false;
  /** The height that the rolling text's ends were looked at for. */
  private endsAt = -1;

  constructor(private readonly o: RoomBoxOptions) {}

  get open(): boolean {
    return this.info !== null;
  }
  /** Where it lies, client px; null: it is not there. */
  get where(): Rect | null {
    return this.info && this.at && this.size ? { x: this.at.x, y: this.at.y, w: this.size.w, h: this.at.h } : null;
  }

  /** Opens it, or changes it to another room; where there is none it closes. */
  ask(at: BoxFor): void {
    this.asked = true;
    this.o.say({ t: 'box', n: ++this.n, at });
  }

  take(m: FromBox): void {
    if (m.t === 'boxAt') {
      if (!this.info) return;
      if (!m.rect) return this.close(false);
      this.rect = m.rect;
      this.you = m.you ?? null;
      if (m.way) {
        const { steps, dirs } = this.info;
        this.info = { ...this.info, ...m.way };
        if (m.way.steps !== steps || m.way.dirs !== dirs) this.foot();
      }
      return this.place();
    }
    if (m.n !== this.n || !this.asked) return;
    this.asked = false;
    if (!m.info || !this.o.ground()) return this.close();
    const same = this.info?.room === m.info.room;
    this.info = m.info;
    this.rect = m.rect;
    this.you = m.you ?? null;
    if (!same) {
      this.at = null;
      this.gave = false;
    }
    if (!this.show()) return this.close();
    if (m.moving) this.approach(m.rect);
    else this.place();
  }

  /** `tell`: the worker does not know yet. */
  close(tell = true): void {
    if (this.asked) this.n++;
    const { el } = this;
    const was = this.asked || this.info !== null;
    this.asked = false;
    if (tell && was) this.o.say({ t: 'unbox' });
    if (!this.info) return;
    this.info = this.rect = this.you = this.at = this.size = this.now = null;
    this.listen(false);
    this.untick();
    if (el) {
      el.dataset.going = '';
      this.going = setTimeout(() => {
        this.going = null;
        el.remove();
      }, FADE_MS);
    }
    this.o.changed?.();
  }

  /** The panes lie otherwise, or the window or its text has another size: measured and placed anew. */
  laid(): void {
    if (!this.info) return;
    this.now = this.size = null;
    this.endsAt = -1;
    if (!this.o.ground()) return this.close();
    this.gave = false;
    if (this.el) this.whence(this.el);
    this.place();
  }

  dispose(): void {
    this.close(false);
    if (this.going !== null) clearTimeout(this.going);
    this.going = null;
    this.el?.remove();
    this.el = null;
  }

  // ----------------------------------------------------------- where it is

  private whence(el: HTMLElement): void {
    el.style.transform = '';
    const r = el.getBoundingClientRect();
    this.origin = { x: r.left, y: r.top };
  }

  /** Its room comes to the middle of the map: it stands as if that were there already. */
  private approach(r: Rect): void {
    const g = (this.now ??= this.o.ground())!;
    const [w, h] = [g.map.w / g.k, g.map.h / g.k];
    const side = within(Math.max(r.w, r.h), 12, 0.3 * Math.min(w, h));
    this.rect = { x: (w - side) / 2, y: (h - side) / 2, w: side, h: side };
    this.you = null;
    this.at = null;
    this.place();
    if (!this.gave) this.o.say({ t: 'boxFree', free: { x: 0, y: 0, w, h } });
  }

  private place(): void {
    const { el, rect } = this;
    const g = (this.now ??= this.o.ground());
    if (!g || !el || !rect) return;
    const out = (r: Rect): Rect => ({ x: g.map.x + r.x * g.k, y: g.map.y + r.y * g.k, w: r.w * g.k, h: r.h * g.k });
    const free = { x: g.free.x + EDGE, y: g.free.y + EDGE, w: g.free.w - 2 * EDGE, h: g.free.h - 2 * EDGE };
    if (!this.size) {
      el.style.maxWidth = `${free.w}px`;
      el.style.maxHeight = `${Math.round(MOST * free.h)}px`;
      this.size = { w: el.offsetWidth, h: el.offsetHeight };
    }
    const { w, h } = this.size;
    const room = out(rect);
    const you = this.you && out(this.you);
    let to: ReturnType<typeof beside> = null;
    if (!this.gave) {
      // (The player has walked in under it: then it may change sides.)
      const under = you && this.at?.side && hidden({ ...this.at, w }, you) > SLIVER;
      let mind: ReturnType<Ground['mind']> | null = null;
      to = beside(room, w, h, free, GAP, under ? null : this.at, (at) => costOf(you, g.map, (mind ??= g.mind()))(at), LOWEST);
    }
    if (to) this.at = to;
    else {
      const high = Math.min(h, LOW * free.h);
      const y = free.y + free.h - high;
      this.at = { x: within(room.x + room.w / 2 - w / 2, free.x, Math.max(free.x, free.x + free.w - w)), y, h: high, side: null, up: 0 };
      const seen = (y - 4 - g.map.y) / g.k;
      if (!this.gave && seen > 24 && covers({ ...this.at, w }, room) > 0) this.o.say({ t: 'boxFree', free: { x: 0, y: 0, w: g.map.w / g.k, h: Math.min(seen, g.map.h / g.k) } });
      this.gave = true;
    }
    el.style.maxHeight = `${Math.ceil(this.at.h)}px`;
    el.style.transform = `translate(${Math.round(this.at.x - this.origin.x)}px, ${Math.round(this.at.y - this.origin.y)}px)`;
    if (this.endsAt !== this.at.h) this.ends(this.at.h);
    this.o.changed?.();
  }

  /** Whether the text goes on over and under what is seen of it: looked at when the box has another height, and as it rolls. */
  private ends(h = this.endsAt): void {
    this.endsAt = h;
    const t = this.el?.querySelector<HTMLElement>('.wc-rbox-text');
    if (!t) return;
    t.toggleAttribute('data-above', t.scrollTop > 1);
    t.toggleAttribute('data-below', t.scrollHeight - t.clientHeight - t.scrollTop > 1);
  }

  // -------------------------------------------------------------- what it says

  private show(): boolean {
    const { doc } = this.o;
    const host = this.o.host();
    const i = this.info!;
    if (!host) return false;
    if (this.going !== null) clearTimeout(this.going);
    this.going = null;
    const el = (this.el ??= this.make());
    delete el.dataset.going;
    if (el.parentElement !== host) {
      host.append(el);
      this.whence(el);
    }
    const div = (cls: string, ...kids: (Node | string)[]): HTMLDivElement => {
      const d = doc.createElement('div');
      d.className = cls;
      d.append(...kids);
      return d;
    };
    const span = (cls: string, text: string): HTMLSpanElement => {
      const s = doc.createElement('span');
      if (cls) s.className = cls;
      s.textContent = text;
      return s;
    };
    const name = i.name || 'A room without a name';
    el.setAttribute('aria-label', name);
    const parts: Node[] = [div('wc-rbox-head', div('wc-rbox-name', name), this.button('close', 'Close (Esc)', () => this.close()))];
    if (i.area) parts.push(div('wc-rbox-area', i.area));

    // What its signs stand for, at the top so that one sees it at once: those with words a line each, then the rest side by side.
    const icon = (f: Fact): HTMLSpanElement => {
      const s = span('wc-rbox-sign', '');
      const url = f.icon === 'map' || f.icon === 'who' ? null : this.o.picture(f.icon);
      if (f.icon === 'map' || f.icon === 'who') s.append(drawing(doc, f.icon));
      else if (url) cropSign(s, f.icon, url);
      return s;
    };
    const [wordy, bare] = [i.facts.filter((f) => f.text), i.facts.filter((f) => !f.text)];
    if (i.facts.length) {
      const facts = div('wc-rbox-facts');
      for (const f of wordy) facts.append(div('wc-rbox-fact', icon(f), div('wc-rbox-words', span('wc-rbox-says', `${f.says}: `), span('', f.text))));
      if (bare.length) facts.append(div('wc-rbox-bare', ...bare.map((f) => div('wc-rbox-fact', icon(f), span('wc-rbox-says', f.says)))));
      parts.push(facts);
    }
    if (i.desc || i.lay.length) {
      const text = div('wc-rbox-text');
      text.addEventListener('scroll', () => this.ends(), { passive: true });
      if (i.desc) text.append(div('', i.desc));
      if (i.lay.length) text.append(div('wc-rbox-lay', ...i.lay.map((l) => div('', l))));
      parts.push(text);
    }
    const exits = div('wc-rbox-exits', span('wc-rbox-label', 'Exits'));
    exitWords(i.exits).forEach((e, k) => {
      if (k > 0) exits.append(span('wc-rbox-dim', ' · '));
      const way = span('wc-rbox-way', '');
      way.append(e.name);
      if (e.more) way.append(span('wc-rbox-dim', ` (${e.more})`));
      exits.append(way);
    });
    parts.push(exits);
    if (this.o.ways()) parts.push(div('wc-rbox-foot'));
    el.replaceChildren(...parts);
    this.foot();
    this.size = null;
    this.endsAt = -1;
    this.listen(true);
    return true;
  }

  /** How far it is and the way there; written again as the player walks. */
  private foot(): void {
    const { doc } = this.o;
    const foot = this.el?.querySelector('.wc-rbox-foot');
    const i = this.info;
    if (!foot || !i) return;
    this.untick();
    const far = doc.createElement('div');
    far.className = 'wc-rbox-far';
    const words = farWords(i);
    const strong = doc.createElement('span');
    strong.className = 'wc-rbox-steps';
    strong.textContent = words.charAt(0).toUpperCase() + words.slice(1);
    far.append(strong);
    if (i.dirs) {
      const dirs = doc.createElement('span');
      dirs.className = 'wc-rbox-dirs';
      dirs.textContent = i.dirs;
      far.append(dirs);
    }
    if (i.deadly) {
      const trap = doc.createElement('span');
      trap.className = 'wc-rbox-deadly';
      trap.textContent = 'A death trap on the way';
      far.append(trap);
    }
    const acts = doc.createElement('div');
    acts.className = 'wc-rbox-acts';
    if (i.dirs) {
      const { dirs } = i;
      const b = this.button('copy', 'Copy the way', () => {
        void this.o.copy(dirs).then((ok) => {
          if (!ok || !b.isConnected) return;
          this.untick();
          b.replaceChildren(drawing(doc, 'done'));
          b.dataset.done = '';
          this.ticks = setTimeout(() => {
            this.ticks = null;
            b.replaceChildren(drawing(doc, 'copy'));
            delete b.dataset.done;
          }, COPIED_MS);
        });
      });
      acts.append(b);
    }
    foot.replaceChildren(far, acts);
    // (Another number of lines: measured again.)
    this.size = null;
    this.endsAt = -1;
    if (this.el) this.el.style.maxHeight = '';
  }
  private untick(): void {
    if (this.ticks !== null) clearTimeout(this.ticks);
    this.ticks = null;
  }

  private button(name: 'close' | 'copy', title: string, go: () => void): HTMLButtonElement {
    const b = this.o.doc.createElement('button');
    b.type = 'button';
    b.tabIndex = -1;
    b.className = `wc-rbox-btn wc-rbox-${name}`;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.append(drawing(this.o.doc, name));
    b.addEventListener('click', go);
    return b;
  }

  private make(): HTMLDivElement {
    const el = this.o.doc.createElement('div');
    el.className = 'wc-rbox';
    el.setAttribute('role', 'region');
    // Never the focus: the keys are the game's.
    el.addEventListener('mousedown', (e) => e.preventDefault());
    return el;
  }

  // ---------------------------------------------------------------- closing

  private listen(on: boolean): void {
    const win = this.o.doc.defaultView;
    if (!win || on === this.listening) return;
    this.listening = on;
    const how = on ? 'addEventListener' : 'removeEventListener';
    // On the window, before anything else hears of it.
    win[how]('keydown', this.onKey as EventListener, true);
    win[how]('pointerdown', this.onPress as EventListener, true);
  }
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    // What has keys of its own (a popup, a window, a pane's field) closes itself first.
    const t = e.target as Element | null;
    if (typeof t?.closest === 'function' && t.closest(`[${OWN_KEYS_ATTR}], .wc-windows-host, .wc-spane-field`)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.close();
  };
  private readonly onPress = (e: PointerEvent): void => {
    if (this.el?.contains(e.target as Node | null) || this.o.mapPress(e)) return;
    this.close();
  };
}
