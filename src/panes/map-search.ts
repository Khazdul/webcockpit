// The search on the map (stage 109 session 5a, ADR 0219): the magnifying
// glass at the map's upper left, the field over the map, what was found, and
// what the player has marked. The map's worker finds and lights
// (src/map/guide.ts); this asks, shows, and has the keys while the field has
// the focus. Nothing here sends anything to the game.
//
// In a small pane only the field is over the map: the results lie beside
// the pane, in the cockpit, so that the map is still seen.
//
// The way to a room (map-way.ts, in the same chunk): the pin in its row, or
// Enter once more on the room that Enter has shown. The search closes and the
// game has the keys again.
//
// The player's own notes (ADR 0220): Notes without a word lists them, and a
// room with one has its pin in its row. The room's box has them in room-own.ts,
// in this chunk too.

import './map-search.css';
export { MapWay } from './map-way';
export { RoomOwn } from './room-own';
import { beside } from '../map/beside';
import { type Found, type Hit, PICKS, type Pick, RARE, SCOPES, type Scope, farWord, oneLetter, placeOf } from '../map/find';
import { ELSEWHERE } from '../map/room-info';
import type { FromGuide, ToGuide } from '../map/guide';
import type { MapNotes } from '../map/map-notes-store';
import { TICK } from '../map/pins';
import type { Flag } from '../map/signs';
import type { Rect } from '../map/view';
import { ownFieldAttrs } from '../core/own-keyboard';
import { OWN_KEYS_ATTR } from '../ui/input-pane';
import { el, setAttr, setHidden, setText } from './dom';
import { SVG_NS, iconSvg } from './icons';
import { installPaneTooltip, setTip } from './pane-tooltip';
import { pinPicture } from './room-own';
import { cropSign } from './sign-pictures';

/** So long after the last letter the map is drawn out to what was found. */
export const WIDE_MS = 380;
/** So many rows are made at a time: the rest as the list rolls. */
const ROWS = 40;
/** The search's width at the most, and how much of the map is to be seen beside it, of its own letters' size. */
const WIDE = 28;
const LEAST_BESIDE = 11;
const TALL = 34;
/** From the edges of the map, px. */
const GAP = 6;
/** A map narrower than so many of the cockpit's columns, or lower than this, has only the field over it. */
const SMALL_COLS = 24;
const SMALL_H = 200;

const PICK_IDS = Object.keys(PICKS) as Pick[];
const SCOPE_IDS = Object.keys(SCOPES) as Scope[];
/** The map's own sign for each quick choice. */
const SIGNS: Readonly<Record<Pick, Flag>> = { inn: 'rent', shop: 'shop', food: 'food_shop', weapons: 'weapon_shop', armour: 'armour_shop', guild: 'guild', water: 'water', stable: 'stable', mail: 'mail', ferry: 'ferry', quest: 'quest_mob' };
/** What the field says in each place, and what is under it before a word is there. */
const ASK: Readonly<Record<Scope, readonly [string, string]>> = {
  all: ['Search the map', ''],
  name: ['A room or an area', 'Looks in the names of rooms and areas.'],
  note: ['A word in a note', 'You have no notes of your own yet: press a room and then the pencil to write one. A word here looks in the map’s notes too.'],
  herb: ['A herb', ''],
  text: ['Who or what is there', 'Looks at who and what is there, and in the descriptions of a map that has them.'],
};
const NONE: Readonly<Record<Scope, string>> = { all: 'No room on the map has that.', name: 'No name has that.', note: 'No note has that.', herb: 'No herb has that.', text: 'No room has that.' };

type Act = 'enter' | 'mark' | 'all' | 'centre';
const stepsText = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);

/** The map as it is for the search. */
export interface SearchGround {
  /** Where on the map something may lie: clear of the title, the buttons and the edges. Px of the pane's content. */
  area: Rect;
  /** The whole map in it. */
  map: Rect;
  /** Where the pane is, and where beside it a box may lie, client px. */
  pane: Rect;
  free: Rect;
  /** The cockpit's column, px. */
  cell: number;
  /** The map is all there is (the phone's large one): the results stay on it, however low it is. */
  whole?: boolean;
}

export interface MapSearchOptions {
  doc: Document;
  /** It is put before this, over the map. */
  before: HTMLElement;
  /** Where the results live when they are beside the pane (the cockpit). */
  host: () => HTMLElement | null;
  /** Null: the map is not seen. */
  ground: () => SearchGround | null;
  say: (m: ToGuide) => void;
  /** A sign's picture, or null. */
  picture: (flag: Flag) => string | null;
  /** The game's line has the keys again. */
  focusGame: () => void;
  /** The box of a room. */
  openBox: (room: number) => void;
  /** It goes. */
  closeBox: () => void;
  /** Esc is the box's while it is open; false: it was not. */
  boxBack: () => boolean;
  /** The way to a room is shown; to which one it is. */
  lead: (room: number, name: string) => void;
  led: () => number | null;
  /** The player's own; null: there are none here. */
  notes: () => MapNotes | null;
  /** Always there: a finger has no pointer to come with. */
  touch: boolean;
  /** Something of it has come, gone or changed its size. */
  changed: () => void;
}

type Sought = Extract<FromGuide, { t: 'sought' }>;

export class MapSearch {
  private readonly glass: HTMLButtonElement;
  private readonly kept: HTMLDivElement;
  private readonly keptGo: HTMLButtonElement;
  private readonly keptText: HTMLSpanElement;
  private readonly keptCount: HTMLSpanElement;
  private readonly card: HTMLDivElement;
  private readonly token: HTMLButtonElement;
  private readonly input: HTMLInputElement;
  private readonly allBtn: HTMLButtonElement;
  /** Under the field: where to look, and what was found. Beside a small pane it is on its own. */
  private readonly rest: HTMLDivElement;
  private readonly places = new Map<Scope, { b: HTMLButtonElement; n: HTMLSpanElement }>();
  private readonly body: HTMLDivElement;
  private readonly foot: HTMLDivElement;
  /** What Enter does now. */
  private readonly enterDoes: Text;
  private readonly untip: (() => void)[] = [];

  private isOpen = false;
  /** The pointer is over the map. */
  private over = false;
  private text = '';
  private pick: Pick | null = null;
  private scope: Scope = 'all';
  private hits: readonly Hit[] = [];
  private total = 0;
  /** Every room that was found, of which `hits` are the best. */
  private rooms: readonly number[] = [];
  private here: number | null = null;
  private by: Found['by'] = null;
  /** The answer that is awaited, and whether one has come for what is asked now. */
  private asked = 0;
  private known = true;
  /** Pressed before the answer was there. */
  private hasty: Act[] = [];
  private sel = -1;
  /** The room that is chosen in the list: the pointer does not take the light from it. */
  private chosen: number | null = null;
  /** The room that is lit on the map; `lying`: only lit, the map did not go there. */
  private pointed: number | null = null;
  private lying = false;
  /** Rows that are made; what they show of `hits`. */
  private readonly rows: HTMLElement[] = [];
  /** Where the pointer lay when the list came under it: it points at nothing till it moves. */
  private rested: { x: number; y: number } | null = null;
  private wide: ReturnType<typeof setTimeout> | null = null;
  /** The time was up before the answer was there: the map is drawn out when it comes. */
  private due = false;
  /** The rooms the player has marked, with their names; `words`: they are all that this search found. */
  private readonly marks = new Map<number, string>();
  private words: string | null = null;
  private from: { text: string; pick: Pick | null; scope: Scope } = { text: '', pick: null, scope: 'all' };
  /** Its place on the map (the pane's px), till something changes. */
  private rect: Rect | null | undefined = undefined;
  private side: Parameters<typeof beside>[5] = null;

  constructor(private readonly o: MapSearchOptions) {
    const { doc } = o;
    const button = (cls: string, says: string, go: () => void): HTMLButtonElement => {
      const b = el(doc, 'button', cls);
      b.type = 'button';
      b.tabIndex = -1;
      if (says) b.setAttribute('aria-label', says);
      b.addEventListener('click', go);
      return b;
    };

    this.glass = button('wc-ms-glass', 'Search the map', () => this.start());
    this.glass.append(iconSvg(doc, 'search', ''));
    setTip(this.glass, o.touch ? 'Search the map' : 'Search the map (Ctrl+F)');

    this.kept = el(doc, 'div', 'wc-ms-kept');
    this.kept.hidden = true;
    this.keptGo = button('wc-ms-kept-go', '', () => this.start(this.from.text, this.from.pick, this.from.scope));
    this.keptText = el(doc, 'span', 'wc-ms-kept-text');
    this.keptCount = el(doc, 'span', 'wc-ms-kept-count');
    this.keptGo.append(this.ring(true), this.keptText, this.keptCount);
    setTip(this.keptGo, 'Back to the search');
    const unmark = button('wc-ms-kept-x', 'Take the marks away', () => this.unmark());
    unmark.append(iconSvg(doc, 'close', ''));
    setTip(unmark, 'Take the marks away');
    this.kept.append(this.keptGo, unmark);

    this.card = el(doc, 'div', 'wc-ms');
    this.card.hidden = true;
    this.card.setAttribute('role', 'search');
    const head = el(doc, 'div', 'wc-ms-head');
    this.token = button('wc-ms-token', '', () => this.choosePick(null));
    this.input = el(doc, 'input', 'wc-ms-input');
    this.input.type = 'text';
    this.input.maxLength = 80;
    this.input.autocomplete = 'off';
    this.input.spellcheck = false;
    for (const [k, v] of [['autocapitalize', 'off'], ['autocorrect', 'off'], ['enterkeyhint', 'search'], ['role', 'combobox'], ['aria-autocomplete', 'list'], ['aria-expanded', 'true'], ['aria-label', 'Search the map']] as const) this.input.setAttribute(k, v);
    for (const [k, v] of Object.entries(ownFieldAttrs())) this.input.setAttribute(k, v);
    this.allBtn = button('wc-ms-all', '', () => this.markAll());
    const shut = button('wc-ms-close', 'Close', () => this.leave());
    shut.append(iconSvg(doc, 'close', ''));
    setTip(shut, 'Close (Esc)');
    head.append(iconSvg(doc, 'search', 'wc-ms-sign'), this.token, this.input, this.allBtn, shut);

    this.rest = el(doc, 'div', 'wc-ms-rest');
    const places = el(doc, 'div', 'wc-ms-places');
    for (const id of SCOPE_IDS) {
      const b = button('wc-ms-place', '', () => this.choosePlace(id));
      const n = el(doc, 'span', 'wc-ms-n');
      b.append(el(doc, 'span', '', SCOPES[id]), n);
      this.places.set(id, { b, n });
      places.append(b);
    }
    this.body = el(doc, 'div', 'wc-ms-body');
    this.foot = el(doc, 'div', 'wc-ms-foot');
    this.enterDoes = doc.createTextNode('');
    for (const [key, does] of [['Enter', this.enterDoes], ['Shift+Enter', ' marks']] as const) {
      const s = el(doc, 'span', '');
      s.append(el(doc, 'b', '', key), does);
      this.foot.append(s);
    }
    this.rest.append(places, this.body, this.foot);
    this.card.append(head, this.rest);

    for (const part of [this.card, this.rest]) part.setAttribute(OWN_KEYS_ATTR, '');
    for (const part of [this.glass, this.kept, this.card, this.rest]) {
      // The keys stay where they are: in the field, or the game's.
      part.addEventListener('mousedown', (e) => {
        if (e.target !== this.input) e.preventDefault();
      });
      part.addEventListener('contextmenu', (e) => this.onMenu(e));
    }
    this.input.addEventListener('input', () => this.typed());
    this.input.addEventListener('keydown', (e) => this.onKey(e));
    this.body.addEventListener('click', (e) => this.onClick(e));
    this.body.addEventListener('pointermove', (e) => this.onMove(e));
    this.body.addEventListener('pointerleave', () => this.point(-1));
    this.body.addEventListener('scroll', () => this.more(), { passive: true });
    doc.defaultView?.addEventListener('keydown', this.onEsc, true);
    o.before.before(this.glass, this.kept, this.card);
    const tip = installPaneTooltip(doc);
    for (const part of [this.glass, this.kept, this.card]) this.untip.push(tip.attach(part));
    this.sync();
  }

  dispose(): void {
    this.shut(false);
    this.o.doc.defaultView?.removeEventListener('keydown', this.onEsc, true);
    this.untipRest();
    for (const f of this.untip) f();
    for (const part of [this.glass, this.kept, this.card, this.rest]) part.remove();
  }

  // ------------------------------------------------------------ the thread

  take(m: Sought | Extract<FromGuide, { t: 'unmarked' }>): void {
    if (m.t === 'unmarked') {
      // (Another map: its rooms are others.)
      this.marks.clear();
      this.words = null;
      if (this.isOpen) this.seek(true);
      return this.sync();
    }
    if (m.n !== this.asked || !this.isOpen) return;
    this.known = true;
    [this.hits, this.total, this.rooms, this.here, this.by] = [m.hits, m.total, m.rooms, m.here, m.by];
    // (They walk: the chosen one may stand in another place.)
    const at = this.chosen === null ? -1 : m.hits.findIndex((h) => h.room === this.chosen);
    if (at < 0) this.chosen = null;
    else this.sel = at;
    this.sel = m.hits.length ? Math.max(0, Math.min(this.sel, m.hits.length - 1)) : -1;
    this.render();
    for (const act of this.hasty.splice(0)) if (this.isOpen) this.does(act);
    this.widen();
  }
  /** The player's own notes are others. */
  noted(): void {
    if (this.isOpen && !this.picking) this.seek(false);
  }
  /** The player is in another room: what is nearest may be another. */
  walked(): void {
    if (this.isOpen && !this.idle) this.seek(false);
  }

  // ------------------------------------------------------- open and closed

  get open(): boolean {
    return this.isOpen;
  }
  /** The field has the keys. */
  get typing(): boolean {
    return this.isOpen && this.o.doc.activeElement === this.input;
  }
  /** The pointer has come over the map, or has left it. */
  hover(on: boolean): void {
    if (this.over === on) return;
    this.over = on;
    this.sync();
  }
  /** Ctrl+F, over the map. */
  key(): void {
    if (!this.isOpen) return this.start();
    this.input.focus();
    this.input.select();
  }
  /** `#map words`: `sage`, `note:sage`, or one of the places by its name. */
  look(text: string): void {
    const place = placeOf(text) ?? (/^(herbs?|notes)$/i.test(text) ? placeOf(`${text}:`) : null);
    this.start(place ? place.text : text, null, place?.scope ?? 'all');
  }
  start(text = '', pick: Pick | null = null, scope: Scope = 'all'): void {
    if (!this.o.ground()) return;
    this.o.closeBox();
    if (!this.isOpen) this.o.say({ t: 'ready' });
    this.isOpen = true;
    [this.text, this.pick, this.scope] = [text, pick, scope];
    this.input.value = text;
    this.side = null;
    this.sync();
    this.input.focus({ preventScroll: true });
    this.seek(true);
  }
  /** Closed by hand: the game has the keys again. */
  private leave(): void {
    this.shut();
    this.o.focusGame();
  }
  /** The search goes, and with it the light on what was only found; what is marked stays. `back`: the view goes where it was. */
  shut(back = true): void {
    if (!this.isOpen) return;
    const { activeElement } = this.o.doc;
    const had = activeElement === this.input;
    this.isOpen = false;
    this.chosen = this.pointed = null;
    this.hasty = [];
    this.asked++;
    this.later(false);
    this.o.say({ t: 'unseek' });
    this.o.say(back ? { t: 'spot', room: null, home: true } : { t: 'spot', room: null, still: true });
    this.sync();
    if (had) {
      this.input.blur();
      this.o.focusGame();
    }
  }
  /** The pane has another size or place, is hidden or shown, or the map is another. */
  laid(): void {
    this.side = null;
    this.sync();
  }

  /** What of it lies on the map, the pane's px: nothing else is put there. The glass's place is kept while it is away. */
  get where(): Rect | null {
    if (this.rect !== undefined) return this.rect;
    const e = this.isOpen ? this.card : this.kept.hidden ? this.glass : this.kept;
    return (this.rect = this.o.ground() ? { x: e.offsetLeft, y: e.offsetTop, w: e.offsetWidth, h: e.offsetHeight } : null);
  }
  /** The results beside the pane, client px; null: they are on the map. */
  get out(): Rect | null {
    if (!this.isOpen || this.rest.parentElement === this.card) return null;
    const r = this.rest.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }

  private sync(): void {
    const g = this.o.ground();
    if (!g && this.isOpen) return this.shut(false);
    const has = !this.isOpen && this.marks.size > 0;
    this.glass.toggleAttribute('data-on', g !== null && !this.isOpen && !has && (this.over || this.o.touch));
    setHidden(this.card, !this.isOpen);
    setHidden(this.kept, !g || !has);
    if (has) {
      setText(this.keptText, this.words ?? (this.marks.size === 1 ? [...this.marks.values()][0]! : `${this.marks.size} marked`));
      setText(this.keptCount, this.words === null ? '' : String(this.marks.size));
    }
    this.place(g);
  }

  /** Where it all lies: on the map, and in a small pane the results beside it. */
  private place(g = this.o.ground()): void {
    this.rect = undefined;
    if (g) {
      const { area } = g;
      const [x, y] = [area.x + GAP, area.y + GAP];
      for (const e of [this.glass, this.kept, this.card]) {
        e.style.left = `${x}px`;
        e.style.top = `${y}px`;
      }
      this.kept.style.maxWidth = `${Math.max(0, area.w - 2 * GAP)}px`;
      if (this.isOpen) this.placeCard(g);
    }
    if (!this.isOpen || !g) {
      this.rest.remove();
      this.untipRest();
    }
    this.o.changed();
  }
  private placeCard(g: SearchGround): void {
    const { area, cell } = g;
    const { card, rest } = this;
    const small = !g.whole && (area.w < SMALL_COLS * cell || area.h < SMALL_H);
    const host = small ? this.o.host() : null;
    const em = parseFloat(this.o.doc.defaultView!.getComputedStyle(card).fontSize) || 13;
    const w = Math.min(area.w - 2 * GAP, WIDE * em);
    card.style.width = `${w}px`;
    card.toggleAttribute('data-small', host !== null);
    if (!host) {
      if (rest.parentElement !== card) {
        card.append(rest);
        rest.removeAttribute('style');
        rest.removeAttribute('data-out');
        this.untipRest();
      }
      const free = area.w - 2 * GAP - w >= LEAST_BESIDE * em;
      card.style.maxHeight = `${Math.max(0, Math.min(area.h - 2 * GAP, this.picking ? Infinity : free ? TALL * em : 0.6 * area.h))}px`;
      return;
    }
    card.style.maxHeight = '';
    if (rest.parentElement !== host) {
      rest.setAttribute('data-out', '');
      host.append(rest);
      this.tipRest = installPaneTooltip(this.o.doc).attach(rest);
    }
    const free = { x: g.free.x + GAP, y: g.free.y + GAP, w: g.free.w - 2 * GAP, h: g.free.h - 2 * GAP };
    Object.assign(rest.style, { width: `${Math.min(free.w, WIDE * em)}px`, maxHeight: `${Math.min(free.h, TALL * em)}px`, left: '0', top: '0' });
    const at = rest.getBoundingClientRect();
    const size = { w: at.width, h: at.height };
    const to = beside(g.pane, size.w, size.h, free, GAP, this.side, undefined, 9 * em);
    // (No room on any side: along the foot of the window.)
    const [x, y, h] = to ? [to.x, to.y, to.h] : [Math.max(free.x, Math.min(g.pane.x, free.x + free.w - size.w)), free.y + free.h - Math.min(size.h, 0.5 * free.h), Math.min(size.h, 0.5 * free.h)];
    if (to) this.side = to;
    Object.assign(rest.style, { left: `${Math.round(x - at.left)}px`, top: `${Math.round(y - at.top)}px`, maxHeight: `${Math.ceil(h)}px` });
  }
  private tipRest: (() => void) | null = null;
  private untipRest(): void {
    this.tipRest?.();
    this.tipRest = null;
  }

  /** Of the map, what the search leaves to be seen. */
  private get beside(): Rect | undefined {
    const g = this.o.ground();
    const c = this.where;
    if (!g || !c || !this.isOpen) return undefined;
    const { map } = g;
    const [right, foot] = [c.x + c.w, c.y + c.h];
    const em = c.w / WIDE;
    return map.x + map.w - right >= Math.max(100, LEAST_BESIDE * em) ? { ...map, x: right, w: map.x + map.w - right } : { ...map, y: foot, h: map.y + map.h - foot };
  }

  // ------------------------------------------------------------ the search

  /** Nothing is asked yet: the quick choices are shown. */
  private get picking(): boolean {
    return !this.pick && !this.text.trim() && this.scope === 'all';
  }
  /** There is nothing to look for (Herbs alone has them all, and Notes the player's own). */
  private get idle(): boolean {
    return !this.pick && !this.text.trim() && this.scope !== 'herb' && !(this.scope === 'note' && this.o.notes()?.all().length);
  }
  private seek(anew: boolean): void {
    if (anew) {
      this.sel = -1;
      this.chosen = null;
      this.hasty = [];
      this.rested = null;
      this.body.scrollTop = 0;
      if (this.pointed !== null) this.o.say({ t: 'spot', room: null, ...this.freeOf() });
      this.pointed = null;
      this.later();
    }
    this.asked++;
    if (this.idle) {
      [this.hits, this.rooms, this.total, this.by, this.known] = [[], [], 0, null, true];
      this.o.say({ t: 'unseek' });
      return this.render();
    }
    this.known = false;
    this.o.say({ t: 'seek', n: this.asked, query: { text: this.text, pick: this.pick, scope: this.scope } });
    if (anew) this.head();
  }
  private freeOf(): { free?: Rect } {
    const free = this.beside;
    return free ? { free } : {};
  }
  /** When the player has written it all, the map is drawn out to the nearest of what was found. */
  private later(on = true): void {
    if (this.wide !== null) clearTimeout(this.wide);
    this.due = false;
    this.wide = !on
      ? null
      : setTimeout(() => {
          this.wide = null;
          this.due = true;
          this.widen();
        }, WIDE_MS);
  }
  private widen(): void {
    if (!this.due || !this.known) return;
    this.due = false;
    if (this.isOpen && this.total > 0 && this.pointed === null) this.o.say({ t: 'wide', ...this.freeOf() });
  }
  private typed(): void {
    const place = placeOf(this.input.value);
    if (place) {
      this.scope = place.scope;
      this.pick = null;
      this.input.value = place.text;
    } else if (RARE.test(this.input.value)) this.scope = 'all';
    this.text = this.input.value;
    this.seek(true);
  }
  private choosePick(id: Pick | null): void {
    this.pick = id;
    this.scope = 'all';
    this.again();
  }
  private choosePlace(to: Scope): void {
    this.scope = to;
    this.pick = null;
    this.again();
  }
  private again(): void {
    this.input.focus({ preventScroll: true });
    this.seek(true);
  }

  // ---------------------------------------------------- what is done to one

  /** It is lit on the map, if it is in the picture: the map stays. */
  private light(room: number | null): void {
    if (room === this.pointed) return;
    this.pointed = room;
    this.lying = true;
    this.o.say({ t: 'spot', room, still: true });
  }
  /** The map goes there; `near`: as near as it is looked at now. */
  private go(room: number, near = false): void {
    if (room === this.pointed && !near && !this.lying) return;
    this.pointed = room;
    this.lying = false;
    this.later(false);
    this.o.say({ t: 'spot', room, ...(near ? { near } : {}), ...this.freeOf() });
  }
  private press(act: Act): void {
    if (this.known) this.does(act);
    else this.hasty.push(act);
  }
  private does(act: Act): void {
    if (act === 'all') return this.markAll();
    const h = this.hits[this.sel];
    if (!h) return;
    if (act === 'mark') return this.mark(h);
    if (act === 'enter' && this.stands(h)) return h.room === this.here ? this.leave() : this.lead(h);
    this.choose(this.sel);
    this.go(h.room, act === 'centre');
    this.hint();
  }
  /** It is chosen and the map has gone there: the next Enter is the way. */
  private stands(h: Hit | undefined): boolean {
    return h !== undefined && this.chosen === h.room && this.pointed === h.room && !this.lying;
  }
  /** The way there is shown, and the game has the keys again. */
  private lead(h: Hit): void {
    this.shut(false);
    this.o.lead(h.room, h.name);
    this.o.focusGame();
  }
  /** The way goes to another room, or to none: its pin is lit. */
  led(): void {
    this.rows.forEach((r, i) => this.dress(r, i));
  }
  /** A result is chosen: it stays lit whatever the pointer passes over. */
  private choose(i: number): void {
    const h = this.hits[i];
    if (!h) return;
    this.chosen = h.room;
    this.later(false);
    this.light(h.room);
    this.select(i);
  }
  /** That room is marked, or no longer. */
  private mark(h: Hit): void {
    if (!this.marks.delete(h.room)) this.marks.set(h.room, h.name || 'A room');
    this.words = null;
    this.remark();
  }
  private get canAll(): boolean {
    return this.known && !this.picking && this.hits.length > 1 && !oneLetter(this.text);
  }
  private get allOn(): boolean {
    return this.marks.size >= this.rooms.length && this.rooms.every((r) => this.marks.has(r));
  }
  /** All that was found is marked, or none of it when all of it was. */
  private markAll(): void {
    if (!this.canAll) return;
    const { allOn } = this;
    const names = new Map(this.hits.map((h) => [h.room, h.name]));
    for (const r of this.rooms) {
      if (allOn) this.marks.delete(r);
      else if (!this.marks.has(r)) this.marks.set(r, names.get(r) || 'A room');
    }
    // (With others beside them the words would not be true.)
    this.words = allOn || this.marks.size > this.rooms.length ? null : (this.pick ? `${PICKS[this.pick].label} ${this.text}` : this.scope === 'all' ? this.text : `${SCOPES[this.scope]}: ${this.text || 'all'}`).trim();
    this.remark();
  }
  private remark(): void {
    this.from = { text: this.text, pick: this.pick, scope: this.scope };
    this.o.say({ t: 'marks', rooms: [...this.marks.keys()] });
    this.rows.forEach((r, i) => this.dress(r, i));
    this.head();
  }
  /** The marks go from the map; false: there are none. */
  unmark(): boolean {
    if (!this.marks.size) return false;
    this.marks.clear();
    this.words = null;
    this.o.say({ t: 'marks', rooms: [] });
    this.rows.forEach((r, i) => this.dress(r, i));
    if (this.isOpen) this.head();
    else this.sync();
    return true;
  }

  // ------------------------------------------------------- keys and pointer

  /** Esc closes it also while the game's line has the keys, as it does the room's box. */
  private readonly onEsc = (e: KeyboardEvent): void => {
    if (!this.isOpen || e.key !== 'Escape' || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    const t = e.target as Element | null;
    if (typeof t?.closest === 'function' && t.closest(`[${OWN_KEYS_ATTR}], .wc-windows-host, .wc-spane-field`)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!this.o.boxBack()) this.shut();
  };
  private onKey(e: KeyboardEvent): void {
    if (e.isComposing) return;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    const n = this.picking ? PICK_IDS.length : this.hits.length;
    const cols = this.picking ? this.cols() : 1;
    const page = Math.max(1, Math.floor(this.body.clientHeight / Math.max(1, this.rows[0]?.offsetHeight ?? 1)) - 1);
    const by = !plain ? undefined : { ArrowDown: cols, ArrowUp: -cols, PageDown: page * cols, PageUp: -page * cols, Tab: e.shiftKey ? -1 : 1, ...(this.picking ? { ArrowRight: 1, ArrowLeft: -1 } : {}) }[e.key];
    // (A room's box that is there has been opened after the search, which closes it when it opens: it goes first.)
    if (e.key === 'Escape') this.o.boxBack() || this.leave();
    else if (e.key === 'Enter') {
      if (e.repeat) return e.preventDefault();
      const act: Act = e.shiftKey ? 'mark' : e.ctrlKey || e.metaKey ? 'all' : e.altKey ? 'centre' : 'enter';
      if (!this.picking) this.press(act);
      else if (act === 'enter' && this.sel >= 0) this.choosePick(PICK_IDS[this.sel]!);
    } else if (e.key === 'Backspace' && !this.input.value && (this.pick || this.scope !== 'all')) this.choosePick(null);
    else if (by !== undefined && !(e.shiftKey && e.key !== 'Tab')) this.move(by, n);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  private move(by: number, n: number): void {
    if (!n) return;
    // (The first result is chosen already, but not looked at.)
    const first = this.sel < 0 || (!this.picking && this.sel === 0 && this.pointed === null && by > 0);
    const to = first ? 0 : this.sel + by;
    if (this.picking && (to < 0 || to >= n)) return;
    this.chosen = null;
    this.select(Math.max(0, Math.min(n - 1, to)));
    if (!this.picking) this.light(this.hits[this.sel]!.room);
  }
  private cols(): number {
    const y = this.rows[0]?.offsetTop;
    const n = this.rows.findIndex((r) => r.offsetTop !== y);
    return n < 1 ? this.rows.length : n;
  }
  /** That one has the light in the list; `roll`: and is brought into view. */
  private select(i: number, roll = true): void {
    const was = this.rows[this.sel];
    const old = this.sel;
    this.sel = i;
    while (i >= this.rows.length && this.rows.length < this.hits.length) this.grow();
    if (was) this.dress(was, old);
    this.rows.forEach((r, k) => (k === i || r.hasAttribute('data-chosen')) && this.dress(r, k));
    this.hint();
    const row = this.rows[i];
    if (!row || !roll) return;
    const { body } = this;
    const [top, foot] = [row.offsetTop - body.offsetTop, row.offsetTop - body.offsetTop + row.offsetHeight];
    if (top < body.scrollTop) body.scrollTop = i === 0 ? 0 : top;
    else if (foot > body.scrollTop + body.clientHeight) body.scrollTop = foot - body.clientHeight;
  }
  private indexOf(e: Event): number {
    const row = (e.target as Element).closest?.<HTMLElement>('[data-i]');
    return row && this.body.contains(row) ? Number(row.dataset.i) : -1;
  }
  private onMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    // (The list has come under a pointer that lies still, or rolls under it.)
    const { rested } = this;
    this.rested = { x: e.clientX, y: e.clientY };
    if (!rested || (rested.x === e.clientX && rested.y === e.clientY)) return;
    this.point(this.indexOf(e));
  }
  /** The pointer is on that one; -1: on none. */
  private point(i: number): void {
    if (i < 0) this.rested = null;
    if (!this.isOpen || this.chosen !== null || !this.known) return;
    if (i >= 0 && i !== this.sel) this.select(i, false);
    if (!this.picking && (i >= 0 || this.lying)) this.light(this.hits[i]?.room ?? null);
  }
  private onClick(e: MouseEvent): void {
    const i = this.indexOf(e);
    if (i < 0) return;
    this.input.focus({ preventScroll: true });
    if (this.picking) return this.choosePick(PICK_IDS[i]!);
    const h = this.hits[i];
    if (!h || !this.known) return;
    const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'mark') return this.mark(h);
    if (act === 'way') return this.lead(h);
    this.choose(i);
    if (act === 'centre') this.go(h.room, true);
    this.hint();
  }
  /** The right button on a result: the box of its room. */
  private onMenu(e: Event): void {
    if (e.target === this.input || e.defaultPrevented) return;
    e.preventDefault();
    const h = this.picking ? undefined : this.hits[this.indexOf(e)];
    if (!h) return;
    const { room } = h;
    this.shut(false);
    this.o.openBox(room);
  }

  // --------------------------------------------------------------- drawing

  private render(): void {
    const { doc } = this.o;
    const { body } = this;
    const top = body.scrollTop;
    const was = this.rows.length;
    this.rows.length = 0;
    body.toggleAttribute('data-picks', this.picking);
    if (this.picking) {
      const grid = PICK_IDS.map((id, i) => {
        const b = el(doc, 'div', 'wc-ms-pick');
        b.dataset.i = String(i);
        b.append(this.signOf(id), el(doc, 'span', '', PICKS[id].label));
        this.rows.push(b);
        this.dress(b, i);
        return b;
      });
      body.replaceChildren(el(doc, 'div', 'wc-ms-near', 'The nearest'), ...grid);
    } else if (!this.hits.length) {
      body.replaceChildren(el(doc, 'div', 'wc-ms-none', this.text.trim() || this.pick ? NONE[this.scope] : this.lost || ASK[this.scope][1] || NONE[this.scope]));
    } else {
      this.subOf = this.subs();
      body.replaceChildren();
      do this.grow();
      while (this.rows.length < Math.min(was, this.hits.length));
      const { lost } = this;
      if (lost) body.prepend(el(doc, 'div', 'wc-ms-near', lost));
    }
    body.scrollTop = top;
    this.head();
  }
  /** Of the player's own that are listed: how many this map has no room for. */
  private get lost(): string {
    const n = this.scope === 'note' && !this.text.trim() ? (this.o.notes()?.lost ?? 0) : 0;
    return !n ? '' : n === 1 ? '1 note is on a room that this map does not have' : `${n} notes are on rooms that this map does not have`;
  }
  private subOf: (h: Hit) => string = () => '';
  private grow(): void {
    const from = this.rows.length;
    const next = this.hits.slice(from, from + ROWS).map((h, i) => this.row(h, from + i));
    this.rows.push(...next);
    next.forEach((r, i) => this.dress(r, from + i));
    this.body.append(...next);
  }
  /** The list has rolled: more of its rows. */
  private more(): void {
    const b = this.body;
    if (!this.picking && this.rows.length < this.hits.length && b.scrollTop + 2 * b.clientHeight > b.scrollHeight) this.grow();
  }

  private row(h: Hit, i: number): HTMLElement {
    const { doc } = this.o;
    const r = el(doc, 'div', 'wc-ms-row');
    r.dataset.i = String(i);
    r.setAttribute('role', 'option');
    const far = h.room === this.here ? 'You are here' : h.steps !== null ? farWord(h.steps) : this.here === null ? '' : 'No known way';
    const farEl = el(doc, 'span', 'wc-ms-far', far);
    farEl.toggleAttribute('data-deadly', !!h.deadly);
    setTip(farEl, [h.steps ? stepsText(h.steps) : '', h.deadly ? 'the way goes through a death trap' : '', h.unsure ? `the way ${ELSEWHERE}` : ''].filter(Boolean).join(', '));
    const line = el(doc, 'div', 'wc-ms-line');
    const own = this.o.notes()?.in(h.room)[0];
    line.append(...(own ? [pinPicture(doc, own.pin, own.color)] : []), el(doc, 'span', 'wc-ms-name', h.name || 'A room without a name'), farEl);
    const sub = el(doc, 'div', 'wc-ms-sub');
    const text = this.subOf(h);
    const [a, b] = h.why?.at ?? [0, 0];
    sub.append(text.slice(0, a), ...(b > a ? [el(doc, 'b', '', text.slice(a, b))] : []), text.slice(b));
    const words = el(doc, 'div', 'wc-ms-words');
    words.append(line, sub);
    const act = (name: 'centre' | 'way' | 'mark', says: string, key: string, svg: SVGSVGElement): HTMLButtonElement => {
      const x = el(doc, 'button', `wc-ms-act wc-ms-${name}`);
      x.type = 'button';
      x.tabIndex = -1;
      x.dataset.act = name;
      x.setAttribute('aria-label', says);
      setTip(x, `${says} (${key})`, null, `ms-${name}-${h.room}`);
      x.append(svg);
      return x;
    };
    r.append(words, act('centre', 'Centre the map on it', 'Alt+Enter', iconSvg(doc, 'sight', '')), h.steps ? act('way', 'Set destination: shows the way', 'Enter twice', iconSvg(doc, 'pin', '')) : el(doc, 'span', 'wc-ms-act'), act('mark', 'Mark on the map', 'Shift+Enter', this.ring(false)));
    return r;
  }
  /** What of a row changes while it is there. */
  private dress(r: HTMLElement, i: number): void {
    const h = this.picking ? undefined : this.hits[i];
    r.toggleAttribute('data-sel', i === this.sel);
    setAttr(r, 'aria-selected', String(i === this.sel));
    if (i === this.sel) {
      r.id = 'wc-ms-sel';
      setAttr(this.input, 'aria-activedescendant', r.id);
    } else if (r.id) r.removeAttribute('id');
    if (!h) return;
    r.toggleAttribute('data-chosen', h.room === this.chosen);
    r.toggleAttribute('data-led', h.room === this.o.led());
    const on = this.marks.has(h.room);
    if (on === r.hasAttribute('data-marked')) return;
    r.toggleAttribute('data-marked', on);
    const b = r.querySelector<HTMLElement>('[data-act="mark"]')!;
    b.replaceChildren(this.ring(on));
    const says = on ? 'Take the mark away' : 'Mark on the map';
    b.setAttribute('aria-label', says);
    setTip(b, `${says} (Shift+Enter)`, null, `ms-mark-${h.room}`);
  }
  /** The field, the places and how many each has. */
  private head(): void {
    const { input, token, allBtn } = this;
    setHidden(token, this.pick === null);
    if (this.pick && token.dataset.pick !== this.pick) {
      token.dataset.pick = this.pick;
      token.replaceChildren(this.signOf(this.pick), PICKS[this.pick].label);
      setTip(token, 'Take it away (Backspace)');
    }
    const ask = this.pick ? 'and…' : ASK[this.scope][0];
    if (input.placeholder !== ask) input.placeholder = ask;
    for (const [id, { b, n }] of this.places) {
      b.toggleAttribute('data-on', !this.pick && id === this.scope);
      setAttr(b, 'aria-pressed', String(!this.pick && id === this.scope));
      if (!this.known) continue;
      setText(n, this.by ? String(this.by[id]) : '');
      b.toggleAttribute('data-none', !!this.by && !this.by[id]);
    }
    const { canAll } = this;
    // (While the next answer is awaited it stays: it would blink with every letter.)
    if (this.known) setHidden(allBtn, !canAll);
    if (canAll) {
      const on = this.allOn;
      setText(allBtn, on ? 'Unmark all' : `Mark all ${this.rooms.length}`);
      allBtn.toggleAttribute('data-marked', on);
      setTip(allBtn, `${on ? 'Takes the marks of all these away' : 'Marks all that was found; the marks stay on the map'} (Ctrl+Enter)`);
    }
    setHidden(this.foot, this.picking || !this.hits.length || this.o.touch);
    this.hint();
    this.body.setAttribute('role', 'listbox');
    if (this.sel < 0) setAttr(input, 'aria-activedescendant', null);
    this.place();
  }
  private hint(): void {
    const h = this.picking ? undefined : this.hits[this.sel];
    const does = !this.stands(h) ? ' shows it' : h!.room === this.here ? ' closes' : ' shows the way';
    if (this.enterDoes.data !== does) this.enterDoes.data = does;
  }
  /** The second line of each result; of those that would look alike, with how far. */
  private subs(): (h: Hit) => string {
    const of = (h: Hit): string => (h.why ? h.why.text : h.area);
    const key = (h: Hit): string => `${h.name}\n${of(h)}`;
    const n = new Map<string, number>();
    for (const h of this.hits) n.set(key(h), (n.get(key(h)) ?? 0) + 1);
    return (h) => (n.get(key(h))! > 1 && h.steps ? [of(h), stepsText(h.steps)].filter(Boolean).join(', ') : of(h));
  }
  private signOf(id: Pick): HTMLElement {
    const s = el(this.o.doc, 'span', 'wc-ms-picture');
    const url = this.o.picture(SIGNS[id]);
    if (url) cropSign(s, SIGNS[id], url);
    return s;
  }
  /** The ring of a mark; on: as it lies on the map. */
  private ring(on: boolean): SVGSVGElement {
    const { doc } = this.o;
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', on ? 'wc-ms-ring is-on' : 'wc-ms-ring');
    const c = doc.createElementNS(SVG_NS, 'circle');
    for (const k of ['cx', 'cy']) c.setAttribute(k, '32');
    c.setAttribute('r', on ? '26' : '23');
    svg.append(c);
    if (on) {
      const p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', TICK);
      svg.append(p);
    }
    return svg;
  }
}
