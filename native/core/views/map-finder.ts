// What the player does on the Map pane beside looking at it: the search on
// the map, and the way that is shown. (A room's box is map-box.ts.) The map's
// thread finds and measures (src/map/guide.ts); this asks, shows and takes
// the keys. Nothing here sends anything to the game.

import type { FieldEvent } from '../../../src/panes/script-pane';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { type Settings, paneLook } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import { type Found, type Hit, PICKS, type Pick, RARE, SCOPES, type Scope, type Way, farWord, oneLetter, placeOf } from '../../../src/map/find';
import type { FromGuide, ToGuide } from '../../../src/map/guide';
import { ELSEWHERE } from '../../../src/map/room-info';
import { lab } from '../lab-now';
import type { Facing } from '../map3d/camera';
import { QUALITIES, titled } from '../map3d/levels';
import type { MapNote } from '../../../src/map/map-notes';
import type { MapNotes } from '../../../src/map/map-notes-store';
import { PINS } from '../../../src/map/own-notes';
import { type Scene, hex } from '../scene';
import { Parts } from '../sheets';
import { commInk, fieldTop } from '../ui/comm';
import { type BoxDoor, FULL } from './map-box';
import * as ui from '../ui/map-card';
import { paneInk } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';

const FIND = 1;
/** The glass comes and goes in so many steps. */
const FADE = 6;
const FADE_MS = 24;
const TOLD_MS = 6000;
/** So long after the last letter the map is drawn out to what was found. */
const WIDE_MS = 380;
const PICK_IDS = Object.keys(PICKS) as Pick[];
/** What the field says in each place, and what is under it before a word is there. */
const ASK: Record<Scope, [string, string]> = {
  all: ['Search the map', ''], name: ['A room or an area', 'Looks in the names of rooms and areas.'], note: ['A word in a note', 'You have no notes of your own yet.'],
  herb: ['A herb', ''], text: ['Who or what is there', 'Looks at who and what is there, and in the descriptions of a map that has them.'],
};

export interface FinderEnv {
  own: MapNotes;
  /** The switches (core/lab.ts). */
  button(): boolean;
  pins(): boolean;
  say(m: ToGuide): void;
  changed(): void;
  wake(ms: number): void;
  /** Brings the map to be seen, if it is not; false: it cannot be, and the player has been told why. */
  show(): boolean;
  /** A way is shown: the map is to be seen for some seconds more. */
  glance(): void;
  /** The view goes back to the character, on a map that is seen. */
  home(): void;
  /** Shows what is outside the place the character is in, or the place again. */
  outside(): void;
  /** `#map follow`: the map goes with one of the group; '': no more. */
  follow(name: string): void;
  /** Gives a field of the pane the keys, or the game's line. */
  focus(field: number | null): void;
  copy(text: string): void;
  /** What the pane says in its tooltip. */
  tip(text: string): void;
  /** The fog of war's button; null: it has none here. */
  eye?(): { all: boolean; turn(): void } | null;
  /** A command that was typed in the search field. */
  run(text: string): void;
  /** To the game's text, as the app's own word. */
  sys(text: string): void;
  /** The box of a room (map-box.ts). */
  box(): BoxDoor;
  /** Turns the maps in 3D (`usual`: with the slant they have from the start); gives how they are turned. */
  view(to?: Facing, usual?: boolean): Readonly<Facing>;
}

/** What a key or a button of the list does: Enter (choose, then the way), and its sisters. */
type Act = 'enter' | 'mark' | 'all' | 'centre';
const SISTERS: Partial<Record<string, Act>> = { 'Shift+Enter': 'mark', 'Ctrl+Enter': 'all', 'Alt+Enter': 'centre' };
const SISTER_KEYS = Object.keys(SISTERS).flatMap((k) => [k, k.replace('Enter', 'NumpadEnter')]);
/** The search says its keys under the results, once a card is so many rows high. */
const FOOT_ROWS = 2;
/** There is a way to it, and one is not there already. */
const leads = (h: Hit): boolean => !!h.steps;

/** The ink of what lies on the map, in letters of `size`. */
export function cardInkOf(s: Scene, st: Readonly<Settings>, t: PaneTheme, size: number): ui.CardInk {
  const look = paneLook(st, 'map', s.place === 'dock');
  return ui.cardInk(commInk(paneInk(st, t, look), paneBorder(look.color, st.appearance.bg), paneEffectiveBg(look.color, st.appearance.bg), s.cell, size));
}
export const stepsText = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);
const UP: Readonly<Record<string, number>> = { north: 0, east: 90, south: 180, west: 270 };
const LOOKS = ['land', 'board', 'parchment', 'flat'] as const;
const lookName = (l: (typeof LOOKS)[number]): string => (l === 'land' ? 'Landscape' : `${l[0]!.toUpperCase()}${l.slice(1)}`);
const inBox = (r: Rect | null, x: number, y: number): boolean => !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export class MapFinder {
  private readonly parts = new Parts();
  private shown = 0;
  private open = false;
  private text = '';
  private pick: Pick | null = null;
  private scope: Scope = 'all';
  private by: Found['by'] = null;
  /** The rooms the player has marked, with their names; `words`: they are all that this search found. They stay when it is closed; what is only found is lit while it is open. */
  private readonly marks = new Map<number, string>();
  private words: string | null = null;
  private from: { text: string; pick: Pick | null; scope: Scope } = { text: '', pick: null, scope: 'all' };
  /** The room that is chosen in the list: the map stays at it, and Enter shows the way there. */
  private chosen: number | null = null;
  private wide: ReturnType<typeof setTimeout> | null = null;
  /** The time was up before the answer was there: the map is drawn out when it comes. */
  private due = false;
  private hits: Hit[] = [];
  private total = 0;
  /** Every room that was found, of which `hits` are the best. */
  private rooms: readonly number[] = [];
  private here: number | null = null;
  /** The answer that is awaited, and whether one has come for what is asked now. */
  private asked = 0;
  private known = true;
  /** Pressed before the answer was there. */
  private hasty: Act[] = [];
  private sel = -1;
  private top = 0;
  private body = { h: 0, all: 0, row: 1 };
  /** Set by the keys: the chosen one is brought into view. */
  private follow = false;
  private overWas: string | null = null;
  /** Where the pointer lay when the list came under it (`undefined`: to be seen): it points at nothing till it moves. */
  private rest: string | null | undefined = null;
  private pointed: number | null = null;
  private free: Rect | undefined;
  /** The map has room beside the search. */
  private wideEnough = true;
  private card: Rect | null = null;
  /** So much of the map's lower edge the way's card takes, logical px. */
  foot = 0;
  /** The way's card, when it is there. */
  wayBox: Rect | null = null;
  /** What of this is at the map's top: the open search, or where its button and the fog's come (also while they are not there), or the marks' plate. */
  head: Rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Of the map, what the way's card leaves. */
  private whole: Rect | undefined;

  private way: Way | null = null;
  private told: { word: string; name: string; fine: boolean } | null = null;
  private toldEnds: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly env: FinderEnv) {}

  // ------------------------------------------------------------ the thread

  /** The map is there: it hears of the notes. */
  ready(): void {
    const { own, pins } = this.env;
    this.knows = { all: own.all(), drawn: pins() };
    this.env.say({ t: 'own', notes: own.forGuide(), drawn: pins() });
  }
  /** What it has heard of them (`MapNotes.all` is the same array until a note has changed). */
  private knows: { all: readonly MapNote[]; drawn: boolean } | null = null;
  noted(): void {
    const { own, pins } = this.env;
    if (this.knows?.all !== own.all() || this.knows.drawn !== pins()) {
      this.ready();
      if (this.open) this.seek(false);
    }
    this.env.changed();
  }
  take(m: Exclude<FromGuide, { t: 'away' | 'beacons' | 'company' | 'box' | 'boxAt' }>): void {
    const { env } = this;
    if (m.t === 'owned') return env.own.placed(m.rooms);
    if (m.t === 'unmarked') {
      this.marks.clear();
      if (this.open) this.seek(true);
      return env.changed();
    }
    if (m.t === 'sought') {
      if (m.n !== this.asked) return;
      this.known = true;
      this.hits = m.hits;
      this.total = m.total;
      this.rooms = m.rooms;
      this.here = m.here;
      this.by = m.by;
      // (They walk: the chosen one may stand in another place.)
      const at = this.chosen === null ? -1 : m.hits.findIndex((h) => h.room === this.chosen);
      if (at < 0) this.chosen = null;
      else this.sel = at;
      this.sel = m.hits.length ? Math.max(0, Math.min(this.sel, m.hits.length - 1)) : -1;
      for (const act of this.hasty.splice(0)) if (this.open) this.does(act);
      this.widen();
    } else if (m.t === 'way') {
      const was = this.way;
      this.way = m.done ? null : m.way;
      if (m.done) this.tell('You are there', m.way!.name, true);
      else if (m.none) this.tell('No way that is known', was?.name ?? this.goal, false);
      else if (m.way) this.told = null;
    }
    env.changed();
  }
  private goal = '';
  private tell(word: string, name: string, fine: boolean): void {
    this.told = { word, name, fine };
    if (this.toldEnds !== null) clearTimeout(this.toldEnds);
    this.toldEnds = setTimeout(() => {
      this.told = null;
      this.env.changed();
    }, TOLD_MS);
  }
  /** The player is in another room: what is nearest may be another. */
  walked(): void {
    if (this.open && !this.idle) this.seek(false);
  }

  // ------------------------------------------------------------ the search

  start(text = '', pick: Pick | null = null, scope: Scope = 'all'): void {
    if (!this.env.show()) return;
    this.env.box().close();
    // (Its index is made before the first word.)
    if (!this.open) this.env.say({ t: 'ready' });
    this.open = true;
    this.text = text;
    this.pick = pick;
    this.scope = scope;
    this.sel = -1;
    this.seek(true);
    this.env.focus(FIND);
    this.env.changed();
  }
  private seek(anew: boolean): void {
    if (anew) {
      this.top = 0;
      this.sel = -1;
      this.chosen = null;
      this.hasty = [];
      this.rest = undefined;
      this.point(null);
      this.later();
    }
    this.known = false;
    if (this.idle) {
      this.asked++;
      this.hits = [];
      this.rooms = [];
      this.total = 0;
      this.by = null;
      this.known = true;
      return this.env.say({ t: 'unseek' });
    }
    this.env.say({ t: 'seek', n: ++this.asked, query: { text: this.text, pick: this.pick, scope: this.scope } });
  }
  /** When the player has written it all, the map is drawn out to the nearest of what was found. */
  private later(on = true): void {
    if (this.wide !== null) clearTimeout(this.wide);
    this.due = false;
    this.wide = !on ? null : setTimeout(() => {
      this.wide = null;
      this.due = true;
      this.widen();
    }, WIDE_MS);
  }
  private widen(): void {
    if (!this.due || !this.known) return;
    this.due = false;
    if (this.open && this.total > 0 && this.pointed === null) this.env.say({ t: 'wide', ...(this.free ? { free: this.free } : {}) });
  }
  /** Something is marked on the map while the search is closed. */
  get marked(): boolean {
    return this.marks.size > 0;
  }
  /** The marks go from the map. */
  unmark(): void {
    if (!this.marks.size) return;
    this.marks.clear();
    this.env.say({ t: 'marks', rooms: [] });
    this.env.changed();
  }
  /** The map goes there (null: back). */
  private point(room: number | null, near = false): void {
    if (room === this.pointed && (room === null || !near) && !this.lying) return;
    this.pointed = room;
    this.lying = false;
    this.env.say({ t: 'spot', room, ...(near ? { near } : {}), ...(this.free ? { free: this.free } : {}) });
  }
  /** It is lit on the map, if it is in the picture: the map stays. */
  private light(room: number | null): void {
    if (room === this.pointed) return;
    this.pointed = room;
    this.lying = true;
    this.env.say({ t: 'spot', room, still: true });
  }
  /** All of the place that this result stands for is shown, in what the search leaves of the map. */
  private showAll(h: Hit): void {
    this.pointed = h.room;
    this.lying = false;
    this.fits = true;
    this.env.changed();
  }
  /** It is to be shown when the search has been drawn: only then is it known what that leaves. */
  private fits = false;
  /** In a small map the list is that one row then, till one goes on in it. */
  private get folded(): boolean {
    return !this.wideEnough && this.chosen !== null && this.chosen === this.pointed && !!this.hits.find((h) => h.room === this.chosen)?.whole;
  }
  /** What is pointed at is only lit. */
  private lying = false;
  /** The map goes to that result, and the search stays as it is. */
  private centre(i: number): void {
    const h = this.hits[i];
    if (!h) return;
    if (h.room !== this.chosen) this.chosen = null;
    this.sel = i;
    this.follow = true;
    this.later(false);
    if (h.whole) this.showAll(h);
    else this.point(h.room, true);
    this.env.focus(FIND);
    this.env.changed();
  }
  /** The search goes, and with it the light on what was only found. `back`: the view goes where it was. */
  private shut(back = true): void {
    if (!this.open) return;
    this.open = false;
    this.card = this.chosen = null;
    this.hasty = [];
    this.later(false);
    this.env.say({ t: 'unseek' });
    // (What the pointer rested on is gone.)
    this.env.tip('');
    // (It closes before the place was drawn beside it.)
    if (back && this.fits) this.env.say({ t: 'spot', room: this.pointed, whole: true });
    else if (back) this.env.say({ t: 'spot', room: null, home: true });
    this.fits = false;
    this.pointed = null;
    this.env.changed();
  }
  /** What Enter and its two sisters do. */
  private does(act: Act): void {
    const h = this.hits[this.sel];
    if (act === 'all') return this.markAll();
    if (!h) return;
    if (act === 'mark') return this.mark(h);
    if (act === 'centre') return this.centre(this.sel);
    if (this.chosen === null) return this.choose(this.sel);
    // (They stand in it: there is nowhere to go, and the game has the keys again.)
    if (h.room === this.here) {
      this.shut();
      return this.env.focus(null);
    }
    this.go(h);
  }
  /** A result is chosen: what can be done with it is shown. Nothing is done yet. `go`: the map goes to its room. */
  private choose(i: number, go = true): void {
    const h = this.hits[i];
    if (!h) return;
    this.sel = i;
    this.chosen = h.room;
    this.follow = true;
    this.later(false);
    if (h.whole && !go && !this.wideEnough) {
      // (The search covers most of a small map: by the mouse it is out of the way at once. After Enter it stays, folded, for the next one is the search's too.)
      this.shut(false);
      this.env.say({ t: 'spot', room: h.room, whole: true });
      return this.env.focus(null);
    }
    if (h.whole) this.showAll(h);
    else if (go) this.point(h.room);
    else this.light(h.room);
    // (A press of the mouse took the keys from the field.)
    this.env.focus(FIND);
    this.env.changed();
  }
  /** The way to it is shown, and the game has the keys again. */
  private go(h: Hit): void {
    this.shut(false);
    this.lead(h.room, h.name);
    this.env.focus(null);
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
    this.env.say({ t: 'marks', rooms: [...this.marks.keys()] });
    this.env.focus(FIND);
    this.env.changed();
  }
  /** To which room the way is shown. */
  get leads(): number | null {
    return this.way?.to ?? null;
  }
  lead(room: number, name: string): void {
    this.goal = name;
    this.env.glance();
    this.env.say({ t: 'way', to: room, look: true, ...(this.whole ? { free: this.whole } : {}) });
  }
  stop(): void {
    this.told = null;
    if (this.way) this.env.say({ t: 'way', to: null });
    this.env.changed();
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
    this.seek(true);
    this.env.focus(FIND);
    this.env.changed();
  }

  // ------------------------------------------------------------ keys, mouse

  get listOpen(): boolean {
    return this.open;
  }
  /** Something was pressed that waits for what the map's thread finds. */
  get hurried(): boolean {
    return (this.open && this.hasty.length > 0) || this.env.box().hurried;
  }
  /** Nobody waits for it any more: the search or the card goes, the input line has the keys again, and an answer
      that comes now does nothing. */
  giveUp(): void {
    if (!this.hurried) return;
    if (this.env.box().hurried) this.env.box().giveUp();
    this.asked++;
    this.shut();
    if (!this.env.box().writing) this.env.focus(null);
    this.env.sys('The map did not answer in time.');
    this.env.changed();
  }
  /** A card is on its way or there: the map is to be seen. */
  get wanted(): boolean {
    return this.open || this.env.box().wanted;
  }
  /** The search has the keys, also when its pane has just come to another place. */
  refocus(): void {
    if (this.open) this.env.focus(FIND);
  }
  /** The search is open. */
  get searching(): boolean {
    return this.open;
  }
  /** Its key: it comes with the keys in it, or goes and the game has them again. */
  toggle(): void {
    if (!this.open) return this.start();
    this.shut();
    this.env.focus(null);
  }
  /** `stays`: the map as it is, and nothing on it is pointed at. */
  closeList(stays = false): void {
    if (!this.open) return;
    this.shut(!stays);
    if (stays) this.env.say({ t: 'spot', room: null, still: true });
  }
  /** Enter leaves the keys in the search while it is open. */
  get keepsFocus(): boolean {
    return this.open;
  }
  onField(id: number, e: FieldEvent): void {
    if (e.type === 'cancel') return this.shut();
    if (e.type === 'change') {
      const place = placeOf(e.text);
      if (place) this.scope = place.scope;
      else if (RARE.test(e.text)) this.scope = 'all';
      this.text = place ? place.text : e.text;
      return this.seek(true);
    }
    if (e.type === 'submit') {
      if (this.text.startsWith('#')) {
        const line = this.text;
        this.shut();
        this.env.focus(null);
        return this.env.run(line);
      }
      // (Typed and sent at once: the answer is on its way.)
      if (!this.picking) return this.press('enter');
      if (this.sel >= 0) this.choosePick(PICK_IDS[this.sel]!);
      return;
    }
    if (e.type !== 'key') return;
    if (e.key === 'Backspace') return this.choosePick(null);
    const act = SISTERS[e.key.replace('Numpad', '')];
    if (act) return this.picking ? undefined : this.press(act);
    const cols = this.picking ? this.cols : 1;
    const page = Math.max(1, Math.floor(this.body.h / this.body.row) - 1);
    const by = { ArrowDown: cols, ArrowUp: -cols, PageDown: page * cols, PageUp: -page * cols, Tab: 1, 'Shift+Tab': -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const n = this.picking ? PICK_IDS.length : this.hits.length;
    if (!by || !n) return;
    // (The first result is chosen already, but not looked at.)
    const first = this.sel < 0 || (!this.picking && this.sel === 0 && this.pointed === null && by > 0);
    const to = first ? 0 : this.sel + by;
    if (this.picking && (to < 0 || to >= n)) return;
    this.sel = Math.max(0, Math.min(n - 1, to));
    this.follow = true;
    this.chosen = null;
    if (!this.picking) this.light(this.hits[this.sel]!.room);
  }
  private press(act: Act): void {
    if (this.known) this.does(act);
    else this.hasty.push(act);
  }
  private cols = 3;
  /** Nothing is asked yet: the quick choices are shown. */
  private get picking(): boolean {
    return !this.pick && !this.text.trim() && this.scope === 'all';
  }
  /** There is nothing to look for (Herbs alone has them all, Notes the player's own). */
  private get idle(): boolean {
    return !this.pick && !this.text.trim() && this.scope !== 'herb' && this.scope !== 'note';
  }
  /** True: the wheel was the card's. */
  onWheel(dy: number, x: number, y: number, em: number): boolean {
    if (!inBox(this.card, x, y)) return false;
    this.top = Math.max(0, Math.min(this.body.all - this.body.h, this.top + dy * 1.3 * em));
    return true;
  }
  /** The right button on a result: its room's box. True: it was the card's. */
  onMenu(over: string | null, x: number, y: number): boolean {
    const hit = /^over-[rgmsv]\d/.test(over ?? '') ? this.hits[Number(over!.slice(6))] : undefined;
    if (!hit) return inBox(this.card, x, y);
    this.closeList(true);
    this.env.box().ask({ room: hit.room });
    return true;
  }

  /** The part of the map beside the search; null: it is not open. */
  get beside(): Rect | null {
    return this.open ? (this.free ?? null) : null;
  }

  // ------------------------------------------------------------ the command

  /** `#map …`; gives what is to be told. */
  command(args: string): void {
    const { env } = this;
    const [word = '', ...more] = args.split(/\s+/);
    const rest = args.slice(word.length).trim();
    switch (word.toLowerCase()) {
      case 'stop':
        if (!this.way && !this.marked) return env.sys('No way is shown.');
        this.unmark();
        return this.stop();
      case 'center':
      case 'centre':
        if (!rest) return env.home();
        return this.look(args);
      case 'follow':
        return env.follow(rest);
      // (With more words it is looked for.)
      case 'outside':
        return rest ? this.look(args) : env.outside();
      // (`#map grey` alone looks for the Grey Havens, and fog with other words for those.)
      case 'grid':
      case 'places':
      case 'grey':
      case 'fog': {
        const id = word.toLowerCase() as 'grid' | 'grey' | 'places' | 'fog';
        const on = /^(on|off)$/i.exec(rest)?.[1]?.toLowerCase();
        if (!on && (id === 'grey' || ((id === 'fog' || id === 'places') && rest))) return this.look(args);
        if (on) lab.update({ map: { [id]: on === 'on' } });
        const now = lab.get().map[id];
        const state = { places: now ? 'Bree, Moria and Rivendell each have a map of their own.' : 'Bree, Moria and Rivendell are on the large map.', grid: `The room grid is ${now ? 'on' : 'off'}.`, grey: `Land without rooms is ${now ? 'greyed out' : 'not greyed out'}.`, fog: `The fog of war is ${now ? 'on' : 'off'}.` }[id];
        return env.sys(on ? state : `${state} #map ${id} ${now ? 'off' : 'on'} changes it.`);
      }
      case 'look': {
        const to = LOOKS.find((l) => l === (rest.toLowerCase() === 'landscape' ? 'land' : rest.toLowerCase()));
        if (to) lab.update({ map: { style: to } });
        return env.sys(`The map's look is ${lookName(lab.get().map.style)}.${to ? '' : ` #map look ${LOOKS.map(lookName).join(' | ').toLowerCase()} chooses another.`}`);
      }
      case 'quality': {
        const to = QUALITIES.find((q) => q === rest.toLowerCase());
        if (!to && rest) return this.look(args);
        if (to) lab.update({ map: { quality: to } });
        const { quality, auto } = lab.get().map;
        return env.sys(`Quality of Landscape: ${quality === 'auto' ? `Auto (${titled(auto)} now)` : titled(quality)}.${to ? '' : ` #map quality ${QUALITIES.join(' | ')} changes it.`}`);
      }
      case 'connections': {
        const { style, connections } = lab.get().map;
        const to = (['off', 'near', 'all'] as const).find((l) => l === rest.toLowerCase());
        if (to) lab.update({ map: { connections: { [style]: to } } });
        return env.sys(`Connections on ${lookName(style)}: ${to ?? connections[style]}.${to ? '' : ' #map connections off | near | all.'}`);
      }
      case 'view': {
        const words = rest.toLowerCase().split(/\s+/).filter(Boolean);
        if (!words.every((q) => q === 'top' || q === 'slant' || q in UP)) return this.look(args);
        let to = env.view();
        for (const q of words) to = q in UP ? { ...to, heading: UP[q]! } : { ...to, top: q === 'top' };
        if (words.length) to = env.view(to, words.includes('slant'));
        const up = Object.keys(UP).find((q) => UP[q] === to.heading) ?? `${to.heading} degrees`;
        const flat = lab.get().map.style === 'flat' ? ' The flat map is always seen from straight above, north up.' : '';
        return env.sys(`The maps in 3D are seen ${to.top ? 'from straight above' : 'at a slant'}, ${up} up.${words.length ? '' : ' #map view top | slant | north | east | south | west changes it.'}${flat}`);
      }
      case 'light':
        if (rest) return this.look(args);
        return env.sys("The light on the map follows the game's hour and weather.");
      case 'note':
        if (!rest && !env.show()) return;
        this.closeList();
        if (!rest) return env.box().ask('here', { write: true });
        return env.box().ask('here', { then: (a) => {
          if (!a) return env.sys('The map does not know where you are.');
          const [was] = env.own.in(a.room, a.key);
          const before = was?.text ? ` It said: ${was.text}` : '';
          if (rest.toLowerCase() === 'remove') {
            if (was) env.own.remove(was.uid);
            return env.sys(was ? `Your note on ${a.name} is removed.${before}` : `You have no note on ${a.name}.`);
          }
          const pin = PINS.find((p) => p === more[0]!.toLowerCase());
          const text = pin ? rest.slice(pin.length).trim() : rest;
          // (A pin alone leaves the words as they are.)
          const n = env.own.set(a.key, { ...(text ? { text } : {}), ...(pin ? { pin } : {}) }, was?.uid);
          env.sys(n ? `Noted on ${a.name}.${was && was.text !== n.text ? before : ''}` : `Not noted: ${rest} (${FULL})`);
        } });
      default:
        return this.look(args);
    }
  }
  /** Searches for what is written: `sage`, `note:sage`, or a quick choice by its name. */
  look(text: string): void {
    const place = placeOf(text);
    if (place) return this.start(place.text, null, place.scope);
    const word = text.toLowerCase();
    const only = placeOf(`${word}:`)?.scope;
    // (Two of them have something to show without a word.)
    if (only === 'herb' || word === 'notes') return this.start('', null, only);
    this.start(text);
  }

  // ------------------------------------------------------------ drawing

  /** Over the map, `W` × `H` logical px. */
  render(s: Scene, W: number, H: number, t: PaneTheme, st: Readonly<Settings>): void {
    const { env } = this;
    const { w: cw, h: ch, dpr } = s.cell;
    // (A little smaller than the pane's own letters: it is a guest on the map.)
    const em = Math.min((0.88 * cw) / ui.ADVANCE, W / 20);
    const look = paneLook(st, 'map', s.place === 'dock');
    const fill = paneEffectiveBg(look.color, st.appearance.bg);
    const inkOf = (size: number): ui.CardInk => cardInkOf(s, st, t, size);
    const k = inkOf(em);
    const stamp = `${cw}|${ch}|${dpr}|${em}|${t.light}|${fill}|${k.self}|${k.dim}|${k.c.ink}`;
    const put = (key: string, state: string, to: { x: number; y: number }, make: (p: { x: number; y: number }) => Svg, cut?: Rect): void => {
      const at = { x: Math.floor(to.x), y: Math.floor(to.y) };
      const part = { x: to.x - at.x, y: to.y - at.y };
      s.sheets.push({ ...this.parts.get(`over-${key}`, `${state}|${part.x.toFixed(2)}|${part.y.toFixed(2)}|${stamp}`, () => make(part)), at, ...(cut ? { cut } : {}) });
    };
    const gap = 0.45 * em;
    // (Under the frame's hood, and the buttons of a pane without a title.)
    const topY = gap + (s.framed ? 0.75 * em : s.titled ? 0 : ch);
    const px = s.pointer ? { x: s.pointer.x * cw, y: s.pointer.y * ch } : null;

    const box = { x: gap, y: topY, w: W - 2 * gap, h: H - topY - gap };
    const seen = { x: 0, y: 0, w: W, h: H };
    this.whole = { ...seen, h: H - 3.2 * em };
    this.foot = 0;
    this.wayBox = null;
    const d = Math.round(1.9 * em);
    if (this.open) {
      this.search(s, k, put, box, seen);
      this.head = this.card!;
    } else {
      this.head = { x: box.x, y: box.y, w: Math.max(this.plate(k, box.w)?.w ?? 0, (env.button() ? d : 0) + (env.eye?.() ? gap + d : 0)), h: d };
      this.card = null;
      this.button(s, k, put, box, px !== null && env.button());
      this.eye(s, k, put, { x: box.x + (env.button() ? Math.round(1.9 * em) + gap : 0), y: box.y }, px !== null);
      if (this.way || this.told) {
        const at = { x: box.x, y: H - gap - ui.WAY_HEIGHT * em, w: box.w };
        this.wayCard(s, k, put, at);
        this.foot = H - at.y;
        this.wayBox = { ...at, w: Math.min(at.w, 27 * em), h: ui.WAY_HEIGHT * em };
      }
    }
    this.overWas = s.over;
    this.parts.sweep();
  }

  /** What is marked, as its plate says it; null: nothing is. */
  private plate(k: ui.CardInk, most: number): { text: string; count: string; w: number } | null {
    const { marks, words } = this;
    if (!this.marked) return null;
    const text = words ?? (marks.size === 1 ? [...marks.values()][0]! : `${marks.size} marked`);
    const count = words === null ? '' : String(marks.size);
    return { text, count, w: Math.ceil(Math.min(most, ui.markedWidth(k, text, count))) };
  }
  private button(s: Scene, k: ui.CardInk, put: Put, at: Rect, wanted: boolean): void {
    const to = wanted ? FADE : 0;
    if (this.shown !== to) {
      this.shown += Math.sign(to - this.shown);
      this.env.wake(FADE_MS);
    }
    const d = Math.round(1.9 * k.em);
    const plate = this.plate(k, at.w);
    if (plate) {
      const { from } = this;
      const { text, count, w } = plate;
      put('marked', `${text}|${count}|${w}|${/^over-(find|unmark)$/.test(s.over ?? '') ? s.over : ''}`, at, (p) => ui.marked(k, p, w, text, count, s.over));
      s.spot(at.x, at.y, w - 1.7 * k.em, d, 'over-find', 'Back to the search', () => this.start(from.text, from.pick, from.scope));
      s.spot(at.x + w - 1.7 * k.em, at.y, 1.7 * k.em, d, 'over-unmark', 'Take the marks away (Esc)', () => this.unmark());
      return;
    }
    if (!this.shown) return;
    const over = s.over === 'over-find';
    put('find', `${this.shown}|${over}`, at, (p) => ui.glass(k, p, d, this.shown / FADE, over));
    s.spot(at.x, at.y, d, d, 'over-find', 'Search the map', () => this.start());
  }

  /** The fog's: all of the map for the moment, and fog again. It stays while the fog is lifted. */
  private eye(s: Scene, k: ui.CardInk, put: Put, at: { x: number; y: number }, wanted: boolean): void {
    const eye = this.env.eye?.();
    if (!eye || !(wanted || eye.all)) return;
    const d = Math.round(1.9 * k.em);
    const over = s.over === 'over-eye';
    put('eye', `${eye.all}|${over}`, at, (p) => ui.eye(k, p, d, eye.all, over));
    s.spot(at.x, at.y, d, d, 'over-eye', eye.all ? 'Fog again' : 'Show all that the fog hides', () => (eye.turn(), this.env.changed()));
  }

  private search(s: Scene, k: ui.CardInk, put: Put, box: Rect, seen: Rect): void {
    const { em } = k;
    // The pointer is on another: it is the chosen one.
    const lies = s.pointer ? `${s.pointer.x},${s.pointer.y}` : null;
    if (this.rest === undefined) this.rest = lies;
    else if (this.rest !== null && lies !== this.rest) this.rest = this.overWas = null;
    // (One is chosen: the map stays at it, and a row under the pointer only lights up.)
    if (this.rest === null && s.over !== this.overWas && this.chosen === null) {
      const n = /^over-[rcgmsv](\d+)$/.exec(s.over ?? '');
      if (n) {
        this.sel = Number(n[1]);
        if (!this.picking) this.light(this.hits[this.sel]?.room ?? null);
      } else if (/^over-[rgmsv]\d/.test(this.overWas ?? '')) this.light(null);
    }
    const w = Math.min(box.w, 28 * em);
    const [right, foot] = [seen.x + seen.w, seen.y + seen.h];
    const beside = right - w - box.x >= 11 * em;
    this.wideEnough = beside;
    const { x, y } = box;
    const fieldH = 2.2 * em;
    const headH = fieldH + ui.placesHeight(k);
    const inner = { x: x + 0.35 * em, w: w - 0.7 * em };
    const top = y + headH;
    const { picking } = this;
    let all: number;
    const label = 1.5 * em;
    const lead = 0.35 * em;
    const { canAll } = this;
    // (Over the results: which of the notes are on none of them.)
    const lost = this.hits.length ? this.lost() : '';
    const lostLines = lost ? ui.broken(k, lost, inner.w) : [];
    const over = lostLines.length * 1.35 * em;
    if (picking) {
      this.cols = Math.max(3, Math.min(6, Math.floor(inner.w / (5.6 * em))));
      this.body.row = ui.chipHeight(k) + 0.15 * em;
      all = label + Math.ceil(PICK_IDS.length / this.cols) * this.body.row;
    } else {
      this.body.row = ui.rowHeight(k);
      all = this.hits.length ? over + this.hits.length * this.body.row : this.known ? this.lines(k, inner.w).length * 1.35 * em + 0.5 * em : 0;
    }
    // Without room beside it, the map keeps its lower part.
    const most = this.folded ? this.body.row : Math.max(2.9 * em, picking ? 0 : Math.min(2.5 * this.body.row, box.h - headH - 2 * lead), (picking ? box.h : beside ? Math.min(box.h, 34 * em) : 0.6 * box.h) - headH - 2 * lead);
    // Its keys, where the results have room all the same.
    const keysH = !picking && this.hits.length && (Math.min(all, most) === all ? headH + all + 2 * lead + ui.FOOT_H * em <= box.h : most - ui.FOOT_H * em >= FOOT_ROWS * this.body.row) ? ui.FOOT_H * em : 0;
    const h = Math.min(all, Math.min(all, most) === all ? most : most - keysH);
    this.body.h = h;
    this.body.all = all;
    if (this.follow && this.sel >= 0) {
      const at = picking ? label + Math.floor(this.sel / this.cols) * this.body.row : this.sel && over + this.sel * this.body.row;
      this.top = Math.max(at + this.body.row - h, Math.min(at, this.top));
      if (picking && this.sel < this.cols) this.top = 0;
    }
    this.follow = false;
    this.top = Math.max(0, Math.min(this.top, all - h));
    const card = { x, y, w, h: headH + (h ? h + 2 * lead + keysH : 0) };
    this.card = card;
    this.free = beside ? { ...seen, x: x + w, w: right - x - w } : { ...seen, y: y + card.h, h: foot - y - card.h };
    if (this.fits && this.pointed !== null) this.env.say({ t: 'spot', room: this.pointed, whole: true, free: this.free });
    this.fits = false;
    put('ground', `${w}|${card.h}`, card, (p) => ui.ground(k, p, w, card.h));
    // (What is under it has no part in the mouse.)
    s.spot(card.x, card.y, card.w, card.h, 'over-card', '');
    const boxes = ui.placeBoxes(k, inner.w, this.by);
    // (How many there are stands at each place, where there is room for that.)
    const count = picking || !this.hits.length || !this.known || boxes[0]!.count || canAll ? '' : String(this.total);
    put('head', `${w}|${count}|${s.over === 'over-shut'}`, card, (p) => ui.head(k, p, w, fieldH, count, s.over));
    const lit = /^over-in-/.test(s.over ?? '') ? s.over : null;
    const on = this.pick ? null : this.scope;
    put('places', `${JSON.stringify(boxes)}|${on}|${lit}|${JSON.stringify(this.by)}`, { x: inner.x, y: y + fieldH }, (p) => ui.places(k, p, inner.w, boxes, on, lit, this.by));
    for (const b of boxes) s.spot(inner.x + b.x, y + fieldH, b.w, ui.placesHeight(k), `over-in-${b.id}`, '', () => this.choosePlace(b.id));
    if (h > 0) put('rule', `${w}`, { x, y: y + headH - 1 }, (p) => ui.rule(k, p, w));
    s.spot(x + w - 1.9 * em, y, 1.9 * em, fieldH, 'over-shut', 'Close (Esc)', () => {
      this.shut();
      this.env.focus(null);
    });
    let fx = x + 1.95 * em;
    if (this.pick) {
      const { pick } = this;
      const tw = ui.tokenWidth(k, pick);
      put('token', `${pick}|${s.over === 'over-token'}`, { x: fx, y: y + 0.38 * em }, (p) => ui.token(k, p, pick, s.over === 'over-token'));
      s.spot(fx, y, tw, fieldH, 'over-token', 'Take it away (Backspace)', () => this.choosePick(null));
      fx += tw + 0.5 * em;
    }
    let aw = 0;
    if (canAll) {
      const { allOn } = this;
      const label = allOn ? 'Unmark all' : `Mark all ${this.rooms.length}`;
      aw = ui.allWidth(k, label);
      const at = { x: x + w - 1.9 * em - aw, y: y + 0.35 * em };
      put('all', `${label}|${s.over === 'over-all'}`, at, (p) => ui.all(k, p, label, allOn, s.over === 'over-all'));
      s.spot(at.x, y, aw, fieldH, 'over-all', `${allOn ? 'Takes the marks of all these away' : 'Marks all that was found; the marks stay on the map'} (Ctrl+Enter)`, () => this.markAll());
      aw += 0.5 * em;
    }
    const fw = x + w - 1.9 * em - aw - (count ? (count.length * 0.52 + 0.6) * em : 0) - fx;
    s.fields.push({
      id: FIND, x: fx / k.cw, y: fieldTop(k, y + (fieldH - 1.3 * em) / 2) / k.ch, w: Math.max(1, Math.floor(fw / k.cw)), value: this.text, placeholder: this.pick ? 'and…' : ASK[this.scope][0], max: 80,
      fg: hex(k.hot), bg: 0xff000000, keys: [...(picking ? [] : SISTER_KEYS), ...(this.text ? [] : this.pick || this.scope !== 'all' ? ['Backspace'] : ['ArrowLeft', 'ArrowRight'])], ink: [hex(k.dim), hex(k.gold)],
    });
    if (!h) return;
    const view: Rect = { x, y: top + lead, w, h };
    const see = (key: string, state: string, at: Rect, name: string | null, tip: string, make: (p: { x: number; y: number }) => Svg, go?: () => void): void => {
      const [a, z] = [Math.max(view.y, at.y), Math.min(view.y + view.h, at.y + at.h)];
      if (z <= a) return;
      put(key, state, at, make, view);
      if (name) s.spot(at.x, a, at.w, z - a, name, tip, go);
    };
    const y0 = view.y - this.top;
    if (picking) {
      see('label', `${inner.w}`, { ...inner, y: y0, h: label }, null, '', (p) => ui.nearest(k, p, inner.w));
      const each = inner.w / this.cols;
      PICK_IDS.forEach((id, i) => {
        const at = { x: inner.x + (i % this.cols) * each, y: y0 + label + Math.floor(i / this.cols) * this.body.row, w: each, h: ui.chipHeight(k) };
        const lit = i === this.sel;
        see(`c-${id}`, `${at.w}|${lit}`, at, `over-c${i}`, '', (p) => ui.chip(k, p, id, at.w, lit), () => this.choosePick(id));
      });
      return;
    }
    if (!this.hits.length) {
      if (this.known) this.lines(k, inner.w).forEach((l, i) => see(`none${i}`, l, { ...inner, y: y0 + (0.25 + 1.35 * i) * em, h: 1.35 * em }, null, '', (p) => ui.word(k, p, l, inner.w, 1.35 * em)));
      return;
    }
    lostLines.forEach((l, i) => see(`lost${i}`, l, { ...inner, y: y0 + 1.35 * i * em, h: 1.35 * em }, null, '', (p) => ui.word(k, p, l, inner.w, 1.35 * em)));
    const subOf = this.subs();
    this.hits.forEach((hit, i) => {
      const at = { ...inner, y: y0 + over + i * this.body.row, h: this.body.row };
      if (at.y > view.y + view.h || at.y + at.h < view.y) return;
      const under = new RegExp(`^over-([rgmsv])${i}$`).exec(this.rest === null ? (s.over ?? '') : '')?.[1];
      const chosen = hit.room === this.chosen;
      const lit = i === this.sel || !!under;
      const on = this.marks.has(hit.room);
      const r: ui.Row = {
        name: hit.name, sub: subOf(hit), ...(hit.whole ? { at: [0, hit.whole.length] as [number, number] } : hit.why?.at ? { at: hit.on ? [hit.why.at[0] + hit.on.length + 2, hit.why.at[1] + hit.on.length + 2] as [number, number] : hit.why.at } : {}), own: hit.why?.k === 'own',
        far: hit.room === this.here ? 'You are here' : hit.steps !== null ? farWord(hit.steps) : this.here === null ? '' : 'No known way',
        deadly: !!hit.deadly, leads: leads(hit), led: this.way?.to === hit.room, marked: on,
      };
      // (In a narrow map a place has its whole name; how far it is stands in the pin's tooltip.)
      if (hit.whole && !ui.nameFits(k, at.w, r.name, r.far)) r.far = '';
      const sign = under === 'g' ? 'go' : under === 'm' ? 'mark' : under === 'v' ? 'centre' : null;
      see(`r${i}`, `${JSON.stringify(r)}|${at.w}|${lit}|${chosen}|${sign}`, at, `over-r${i}`, '', (p) => ui.row(k, p, r, at.w, lit, chosen, sign), () => this.choose(i, false));
      // Its signs, as high as the row, and the word for how far.
      const [from, to] = [Math.max(view.y, at.y), Math.min(view.y + view.h, at.y + at.h)];
      if (to - from < 2) return;
      const side = ui.signWidth(k, at.w) * em;
      // (While another is chosen the keys are that one's.)
      const keys = chosen || this.chosen === null;
      const edge = at.x + at.w - 0.15 * em;
      s.spot(edge - side, from, side, to - from, `over-m${i}`, `${on ? 'Take the mark away' : 'Mark on the map'}${keys ? ' (Shift+Enter)' : ''}`, () => this.mark(hit));
      if (lit || chosen) s.spot(edge - 3 * side, from, side, to - from, `over-v${i}`, `${hit.whole ? 'Show all of it' : 'Centre the map on it'}${i === this.sel ? ' (Alt+Enter)' : ''}`, () => this.centre(i));
      if (r.leads) s.spot(edge - 2 * side, from, side, to - from, `over-g${i}`, `Set destination: shows the way${hit.whole ? ` to its nearest gate${r.far ? '' : `, ${stepsText(hit.steps!)}`}` : ''}${chosen ? ' (Enter)' : keys ? ' (Enter twice)' : ''}`, () => this.go(hit));
      const fw2 = ui.farWidth(k, r.far);
      const tip = [hit.steps ? stepsText(hit.steps) : '', hit.deadly ? 'the way goes through a death trap' : '', hit.unsure ? `the way ${ELSEWHERE}` : ''].filter(Boolean).join(', ');
      if (tip) s.spot(at.x + ui.wordsEnd(k, at.w) - fw2, from, fw2, Math.min(to, at.y + 1.45 * em) - from, `over-s${i}`, tip, () => this.choose(i, false));
    });
    if (keysH) {
      const keys: [string, string][] = [['Enter', this.chosen !== null ? 'the way' : this.hits[this.sel]?.whole ? 'shows it' : 'chooses'], ['Alt+Enter', 'centres'], ['Shift+Enter', 'marks']];
      put('keys', `${w}|${keys[0]![1]}`, { x, y: y + card.h - keysH }, (p) => ui.foot(k, p, w, keys));
    }
    if (all > h) {
      const th = Math.max(1.2 * em, (h * h) / all);
      put('thumb', `${th}`, { x: x + w - 5, y: view.y + ((h - th) * this.top) / (all - h) }, (p) => ui.thumb(k, p, th));
    }
  }

  /** The second line of each result; of those that would look alike, with how far. */
  private subs(): (h: Hit) => string {
    // (`in Moria`, and not that it is in Moria once more.)
    const of = (h: Hit): string => (h.whole ? `${h.whole[0]!.toUpperCase()}${h.whole.slice(1)}${h.steps === null || !h.why ? '' : `, nearest gate: ${h.why.text}`}` : [h.on, h.why ? h.why.text : h.on?.endsWith(` ${h.area}`) ? '' : h.area].filter(Boolean).join(', '));
    const key = (h: Hit): string => `${h.name}\n${of(h)}`;
    const n = new Map<string, number>();
    for (const h of this.hits) n.set(key(h), (n.get(key(h)) ?? 0) + 1);
    return (h) => (n.get(key(h))! > 1 && h.steps ? [of(h), stepsText(h.steps)].filter(Boolean).join(', ') : of(h));
  }
  /** Of the player's own that are listed: how many this map has no room for. */
  private lost(): string {
    const n = this.scope === 'note' && !this.text.trim() ? this.env.own.lost : 0;
    return !n ? '' : n === 1 ? '1 note is on a room that this map does not have' : `${n} notes are on rooms that this map does not have`;
  }
  /** What stands under the field when there is no result. */
  private lines(k: ui.CardInk, w: number): string[] {
    const { scope } = this;
    const lost = this.lost();
    const none = `No ${scope === 'herb' ? 'herb' : scope === 'note' ? 'note' : scope === 'name' ? 'name' : 'room'} has that.`;
    const text = this.text.startsWith('#') ? 'A command: Enter runs it.' : this.text.trim() || this.pick ? (scope === 'all' ? 'No room on the map has that.' : none) : lost ? `${lost}.` : scope === 'note' ? `${ASK.note[1]} Click a room and then the pencil to write one, or look for a word in the map's.` : ASK[scope][1];
    return ui.broken(k, text, w);
  }

  private wayCard(s: Scene, k: ui.CardInk, put: Put, at: { x: number; y: number; w: number }): void {
    const { em } = k;
    const { way, told } = this;
    const c: ui.WayCard = told
      ? { steps: [], name: told.name, count: '', deadly: false, word: told.word, fine: told.fine }
      : { steps: way!.steps, name: way!.name, count: stepsText(way!.steps.length), deadly: way!.deadly };
    const w = Math.min(at.w, 27 * em);
    const h = ui.WAY_HEIGHT * em;
    put('way', `${JSON.stringify([c.word, c.fine, c.name, c.count, c.deadly, c.steps.slice(0, 40)])}|${w}|${s.over === 'over-end' || s.over === 'over-copy' ? s.over : ''}`, at, (p) => ui.way(k, p, c, w, s.over));
    s.spot(at.x, at.y, w, h, 'over-way', c.word ? '' : `${c.name}, ${c.count}${way!.unsure ? `, ${ELSEWHERE}` : ''}\n${way!.dirs}`);
    const b = ui.WAY_BUTTON * em;
    s.spot(at.x + w - 0.3 * em - b, at.y + 0.3 * em, b, b, 'over-end', told ? 'Close' : 'Do not show the way any more', () => (told && !way ? ((this.told = null), this.env.changed()) : this.stop()));
    if (!told) s.spot(at.x + w - 0.3 * em - 2 * b, at.y + 0.3 * em, b, b, 'over-copy', 'Copy the whole way', () => this.env.copy(way!.dirs));
  }

}
type Put = (key: string, state: string, to: { x: number; y: number }, make: (p: { x: number; y: number }) => Svg, cut?: Rect) => void;
