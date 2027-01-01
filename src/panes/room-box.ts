// The box of a room on the map (ADR 0218): opened by a press on the room,
// beside it and never over it (src/map/beside.ts, shared with the desktop
// app). The map's worker says what is in the room and where its square is
// (src/map/guide.ts); this shows it.
//
// - `position: fixed` in the cockpit (`host`), so it reaches past the Map
//   pane where it must and stays inside the window. It goes along with its
//   room while the map moves: one `transform` a message, nothing measured.
// - It takes no keys and never the focus: the game's line has them all the
//   while, but while the player writes a note of their own (`own`,
//   room-own.ts, ADR 0220): then its field has them. Esc closes it before the line hears of it; so do its x, a press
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
// (how far, the way in words, Copy). The first button there draws the way on the
// map and closes the box, or ends the way that is shown (map-way.ts).
//
// The player's own notes are between the exits and the foot, and their buttons
// beside Copy: a part of its own (`BoxOwn`), which comes with the search's
// chunk. Whatever closes the box but Esc keeps what stands in the field. What
// closes it by itself (its room leaves the picture, the map is hidden or
// another) leaves it standing while the player writes, or the rest of their
// words would go to the game (`loose`).

import './room-box.css';
import { type Side, SLIVER, beside, costOf, covers, hidden, within } from '../map/beside';
import { ELSEWHERE, type BoxFor, type Fact, type FromBox, type RoomInfo, type ToBox, exitWords, farWords } from '../map/room-info';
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
/** The sheet is at most so wide, at the foot and at the side; at the side it leaves the search glass so much, px. */
const SHEET_W = 560;
const SIDE_W = 420;
const UNDER_GLASS = 60;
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
  /** The phone's large map: it is a sheet from below, over the foot of the map or at its left side. */
  sheet?: 'foot' | 'side';
  /** What else there is to be seen, and how much it matters: the map is 1. */
  mind: () => readonly (readonly [Rect, number])[];
}

/** The player's own notes in the box (room-own.ts). */
export interface BoxOwn {
  /** Between the exits and the foot. */
  readonly el: HTMLElement;
  /** Its buttons in the foot. */
  readonly acts: readonly HTMLElement[];
  readonly writing: boolean;
  /** The box is of this room now; null: of none. `write`: its field has the keys at once. */
  show(info: RoomInfo | null, write?: boolean): void;
  /** Runs what builds the box anew around it: the field has its keys and its caret as before. */
  over(build: () => void): void;
  /** What stands in the field is the note, and the field closes. */
  keep(): void;
  /** Esc: what was opened last in it closes; false: nothing was. */
  back(): boolean;
  /** The field has the keys before the room is known (`#map note`). */
  hurry(host: HTMLElement): void;
  /** That room is not known; gives what has been written meanwhile. */
  giveUp(): string;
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
  /** The way on the map: to which room it is, and how it is set and ended. Absent: there is none. */
  way?: { to: () => number | null; lead: (room: number, name: string) => void; stop: () => void };
  /** The map takes this press itself. */
  mapPress: (e: PointerEvent) => boolean;
  /** It has come, gone or moved. */
  changed?: () => void;
  /** The room to write on did not come; `words`: what they had written already. */
  nowhere?: (words: string) => void;
}


const SVG_NS = 'http://www.w3.org/2000/svg';
const DRAWN = {
  close: 'M6 6l12 12M18 6L6 18',
  copy: 'M8.5 8.500h12v12.500h-12zM5.500 15.500H3v-13h12.500V5.500',
  done: 'M4 12.500l5.500 5.500L20 6.500',
  lead: 'M5 16.900a2.100 2.100 0 1 0 0 4.200a2.100 2.100 0 1 0 0-4.200M7.500 19h7.700a3.500 3.500 0 0 0 0-7H9.300a3.500 3.500 0 0 1 0-7h6.200M14 2l3.400 3L14 8',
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
  /** The room that is awaited is asked for to write on it (`#map note`). */
  private hurried = false;
  /** Who only wants to know the room (`where the player is`), by their numbers: below 0. */
  private readonly askers = new Map<number, (info: RoomInfo | null) => void>();
  /** Its natural size, and how low it may be with all but its text whole; null: to be measured. */
  private size: { w: number; h: number; least: number } | null = null;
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
  /** A note is being written, and its room is gone from the picture: it stays where it is till that is done. */
  private loose = false;
  /** The player's own notes; null: not loaded, or none here (a saved run). */
  own: BoxOwn | null = null;

  constructor(private readonly o: RoomBoxOptions) {}

  get open(): boolean {
    return this.info !== null;
  }
  /** The name of its room. */
  get name(): string {
    return this.info?.name || 'A room without a name';
  }
  /** Where it lies, client px; null: it is not there. */
  get where(): Rect | null {
    return this.info && this.at && this.size ? { x: this.at.x, y: this.at.y, w: this.size.w, h: this.at.h } : null;
  }

  /** Opens it, or changes it to another room; where there is none it closes. `write`: its note has the keys from now on. */
  ask(at: BoxFor, write = false): void {
    if (this.hurried) this.unhurry();
    this.asked = true;
    this.hurried = write;
    const host = this.o.host();
    if (write && host) this.own?.hurry(host);
    this.o.say({ t: 'box', n: ++this.n, at });
  }
  /** The room where the player is, told and not shown; null: nobody knows. */
  whereNow(then: (info: RoomInfo | null) => void): void {
    const n = -1 - ++this.wondered;
    this.askers.set(n, then);
    this.o.say({ t: 'box', n, at: 'here' });
  }
  private wondered = 0;
  /** What was awaited does not come: what was written for it meanwhile is said. */
  private unhurry(): void {
    this.hurried = false;
    this.o.nowhere?.(this.own?.giveUp() ?? '');
  }

  take(m: FromBox): void {
    if (m.t === 'boxAt') {
      if (!this.info || this.loose) return;
      if (!m.rect) return this.leave(false);
      this.rect = m.rect;
      this.you = m.you ?? null;
      if (m.way) {
        const { steps, dirs } = this.info;
        this.info = { ...this.info, ...m.way };
        if (m.way.steps !== steps || m.way.dirs !== dirs) this.foot();
      }
      return this.place();
    }
    const asker = this.askers.get(m.n);
    if (asker) {
      this.askers.delete(m.n);
      // (The box that is open keeps its room; one that is awaited has its own answer.)
      if (this.info && !this.loose) this.o.say({ t: 'box', n: this.n, at: { room: this.info.room } });
      else if (!this.asked) this.o.say({ t: 'unbox' });
      return asker(m.info);
    }
    if (m.n !== this.n || !this.asked) return;
    this.asked = false;
    if (!m.info || !this.o.ground()) return this.close();
    const write = this.hurried;
    this.hurried = false;
    const same = this.info?.room === m.info.room;
    this.loose = false;
    this.info = m.info;
    this.rect = m.rect;
    this.you = m.you ?? null;
    if (!same) {
      this.at = null;
      this.gave = false;
    }
    if (!this.show(write)) return this.close();
    if (m.moving) this.approach(m.rect);
    else this.place();
  }

  /** `tell`: the worker does not know yet. */
  close(tell = true): void {
    if (this.asked) this.n++;
    const { el } = this;
    const was = this.asked || this.info !== null;
    this.asked = false;
    if (this.hurried) this.unhurry();
    if (tell && was) this.o.say({ t: 'unbox' });
    if (!this.info) return;
    this.loose = false;
    this.own?.show(null);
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

  /** It goes by itself: not while the player writes in it. */
  leave(tell = true): void {
    if (!this.info || !this.own?.writing) return this.close(tell);
    if (tell && !this.loose) this.o.say({ t: 'unbox' });
    this.loose = true;
  }
  /** Esc: what was opened last closes; false: nothing was open. */
  back(): boolean {
    if (!this.info) return false;
    if (!this.own?.back()) this.close();
    return true;
  }
  /** The player has written, or has stopped: its room may be gone meanwhile. */
  wrote(): void {
    if (this.loose && !this.own?.writing) this.close();
  }
  /** Something in it has come, gone or grown: measured and placed anew. */
  resized(): void {
    if (!this.info || !this.el) return;
    this.size = null;
    this.endsAt = -1;
    this.grew = true;
    this.place();
  }
  private grew = false;
  /** The picture has another size: where its room is in it is not known yet. */
  private anew = false;

  /** The way on the map goes to another room, or to none. */
  led(): void {
    if (!this.info) return;
    this.foot();
    this.place();
  }

  /** The panes lie otherwise, or the window or its text has another size: measured and placed anew. */
  laid(): void {
    if (!this.info) return;
    this.size = null;
    this.endsAt = -1;
    const now = this.o.ground();
    if (!now) this.leave();
    if (!this.info) return;
    // (Without the map it stands where it was.)
    this.now = now ?? this.now;
    this.gave = false;
    this.anew = true;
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
    const { sheet } = g;
    const edge = sheet ? 0 : EDGE;
    const free = { x: g.free.x + edge, y: g.free.y + edge, w: g.free.w - 2 * edge, h: g.free.h - 2 * edge };
    if (sheet) {
      el.dataset.sheet = sheet;
      el.style.width = `${Math.round(sheet === 'foot' ? Math.min(free.w, SHEET_W) : Math.min(0.5 * free.w, SIDE_W))}px`;
    } else if (el.dataset.sheet) {
      delete el.dataset.sheet;
      el.style.width = '';
    }
    if (!this.size) {
      el.style.maxWidth = `${free.w}px`;
      el.style.maxHeight = `${free.h}px`;
      const [w, all] = [el.offsetWidth, el.offsetHeight];
      const text = el.querySelector<HTMLElement>('.wc-rbox-text')?.offsetHeight ?? 0;
      // (Two lines of the text: room-box.css.)
      const least = all - text + Math.min(text, 2.8 * (parseFloat(getComputedStyle(el).fontSize) || 13));
      this.size = { w, h: Math.min(all, Math.max(Math.round(MOST * free.h), Math.ceil(least))), least };
    }
    const { w, h, least } = this.size;
    if (sheet) return this.lie(g, free, out(rect));
    if (this.loose) {
      const at = this.at ?? { x: free.x, y: free.y, side: null, up: 0 };
      return this.stand({ ...at, x: within(at.x, free.x, Math.max(free.x, free.x + free.w - w)), y: within(at.y, free.y, Math.max(free.y, free.y + free.h - h)), h });
    }
    const room = out(rect);
    const you = this.you && out(this.you);
    let to: ReturnType<typeof beside> = null;
    if (!this.gave) {
      // (The player has walked in under it: then it may change sides.)
      const under = you && this.at?.side && hidden({ ...this.at, w }, you) > SLIVER;
      let mind: ReturnType<Ground['mind']> | null = null;
      to = beside(room, w, h, free, GAP, under ? null : this.at, (at) => costOf(you, g.map, (mind ??= g.mind()))(at), Math.max(LOWEST, Math.min(h, least)));
    }
    if (to) this.at = to;
    else {
      const high = Math.min(h, Math.max(LOW * free.h, least));
      const y = free.y + free.h - high;
      this.at = { x: within(room.x + room.w / 2 - w / 2, free.x, Math.max(free.x, free.x + free.w - w)), y, h: high, side: null, up: 0 };
      const seen = (y - 4 - g.map.y) / g.k;
      if ((!this.gave || this.grew) && seen > 24 && covers({ ...this.at, w }, room) > 0) this.o.say({ t: 'boxFree', free: { x: 0, y: 0, w: g.map.w / g.k, h: Math.min(seen, g.map.h / g.k) } });
      this.gave = true;
    }
    this.grew = false;
    this.stand(this.at!);
  }
  /** The sheet: along the map's foot, or at its left side under the glass. The map is asked once to show the room beside it. */
  private lie(g: Ground, free: Rect, room: Rect): void {
    const { w, h, least } = this.size!;
    const side = g.sheet === 'side';
    const most = side ? Math.max(least, free.h - UNDER_GLASS) : Math.max(LOW * free.h, least);
    const high = Math.min(h, most, free.h);
    const y = free.y + free.h - high;
    this.at = { x: side ? free.x : free.x + Math.round((free.w - w) / 2), y, h: high, side: null, up: 0 };
    const seen = side ? { x: w + 4, y: 0, w: free.w - w - 4, h: free.h } : { x: 0, y: 0, w: free.w, h: y - 4 - free.y };
    if (!this.loose && (!this.gave || this.grew) && seen.w > 24 && seen.h > 24 && (this.anew || covers({ ...this.at, w }, room) > 0)) {
      this.o.say({ t: 'boxFree', free: { x: seen.x / g.k, y: seen.y / g.k, w: seen.w / g.k, h: seen.h / g.k } });
    }
    this.gave = true;
    this.grew = this.anew = false;
    this.stand(this.at);
  }
  private stand(at: NonNullable<RoomBox['at']>): void {
    const el = this.el!;
    this.at = at;
    // (While its field has the keys a press on the box's own buttons leaves them there.)
    el.toggleAttribute(OWN_KEYS_ATTR, this.own?.writing === true);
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

  private show(write = false): boolean {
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
    const { own } = this;
    if (own) parts.push(own.el);
    if (own || this.o.ways()) parts.push(div('wc-rbox-foot'));
    const build = (): void => {
      el.replaceChildren(...parts);
      this.foot();
    };
    if (own) {
      own.show(i, write);
      own.over(build);
    } else build();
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
    const ways = this.o.ways();
    const words = ways ? farWords(i) : '';
    const strong = doc.createElement('span');
    strong.className = 'wc-rbox-steps';
    strong.textContent = words.charAt(0).toUpperCase() + words.slice(1);
    far.append(strong);
    if (ways && i.dirs) {
      const dirs = doc.createElement('span');
      dirs.className = 'wc-rbox-dirs';
      dirs.textContent = i.dirs;
      far.append(dirs);
    }
    if (ways && i.unsure) {
      const maybe = doc.createElement('span');
      maybe.className = 'wc-rbox-dirs';
      maybe.textContent = `(${ELSEWHERE})`;
      far.append(maybe);
    }
    if (ways && i.deadly) {
      const trap = doc.createElement('span');
      trap.className = 'wc-rbox-deadly';
      trap.textContent = 'A death trap on the way';
      far.append(trap);
    }
    const acts = doc.createElement('div');
    acts.className = 'wc-rbox-acts';
    const way = ways ? this.o.way : undefined;
    const led = way?.to() === i.room;
    if (way && (led || i.dirs)) {
      const b = this.button('lead', led ? 'Do not show the way any more' : 'Show the way on the map', () => {
        if (led) return way.stop();
        // (First where the map goes, then that it need not come back.)
        way.lead(i.room, i.name);
        this.close();
      });
      b.toggleAttribute('data-on', led);
      acts.append(b);
    }
    if (this.own) acts.append(...this.own.acts);
    if (ways && i.dirs) {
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
  }
  private untick(): void {
    if (this.ticks !== null) clearTimeout(this.ticks);
    this.ticks = null;
  }

  private button(name: 'close' | 'copy' | 'lead', title: string, go: () => void): HTMLButtonElement {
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
    // Never the focus: the keys are the game's, or its field's.
    el.addEventListener('mousedown', (e) => (e.target as Element).tagName !== 'TEXTAREA' && e.preventDefault());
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
    this.back();
  };
  private readonly onPress = (e: PointerEvent): void => {
    if (this.el?.contains(e.target as Node | null) || this.o.mapPress(e)) return;
    this.close();
  };
}
