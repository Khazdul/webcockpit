// What the player does on the Map pane beside looking at it: the search on
// the map, the way that is shown, and a room's card with the player's own
// note. The map's thread finds and measures (core/map-guide.ts); this asks,
// shows and takes the keys. Nothing here sends anything to the game.

import type { FieldEvent } from '../../../src/panes/script-pane';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { type Settings, paneLook } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import { type Found, type Hit, PICKS, type Pick, RARE, SCOPES, type Scope, type Way, farWord, oneLetter, placeOf } from '../map-find';
import type { About, FromGuide, ToGuide } from '../map-guide';
import { lab } from '../lab-now';
import { QUALITIES, titled } from '../map3d/levels';
import { NOTE_MAX, type OwnNotes, PINS, PIN_COLORS, PIN_NAMES, type PinKind } from '../own-notes';
import { type Scene, hex } from '../scene';
import { Parts } from '../sheets';
import { commInk, fieldTop } from '../ui/comm';
import * as ui from '../ui/map-card';
import { paneInk } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';

const FIND = 1;
const NOTE = 2;
/** The glass comes and goes in so many steps. */
const FADE = 6;
const FADE_MS = 24;
const TOLD_MS = 6000;
/** So long after the last letter the map is drawn out to what was found. */
const WIDE_MS = 380;
/** The smallest letters of a whole room card, logical px. */
const CARD_EM = 9.8;
const PICK_IDS = Object.keys(PICKS) as Pick[];
/** What the field says in each place, and what is under it before a word is there. */
const ASK: Record<Scope, [string, string]> = {
  all: ['Search the map', ''], name: ['A room or an area', 'Looks in the names of rooms and areas.'], note: ['A word in a note', 'You have no notes of your own yet.'],
  herb: ['A herb', ''], text: ['What a room says', 'Looks in descriptions and at who and what is there.'],
};

export interface FinderEnv {
  own: OwnNotes;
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
  /** The box about a room goes. */
  hush(): void;
}

/** What a key or a button of the list does: Enter (choose, then the way), and its sisters. */
type Act = 'enter' | 'mark' | 'all' | 'centre';
const SISTERS: Partial<Record<string, Act>> = { 'Shift+Enter': 'mark', 'Ctrl+Enter': 'all', 'Alt+Enter': 'centre' };
const SISTER_KEYS = Object.keys(SISTERS).flatMap((k) => [k, k.replace('Enter', 'NumpadEnter')]);
/** The search says its keys under the results, once a card is so many rows high. */
const FOOT_ROWS = 2;
/** The tick at what was copied stands so long. */
const COPIED_MS = 1400;
/** There is a way to it, and one is not there already. */
const leads = (h: Hit): boolean => !!h.steps;

/** The ink of what lies on the map, in letters of `size`. */
export function cardInkOf(s: Scene, st: Readonly<Settings>, t: PaneTheme, size: number): ui.CardInk {
  const look = paneLook(st, 'map', s.place === 'dock');
  return ui.cardInk(commInk(paneInk(st, t, look), paneBorder(look.color, st.appearance.bg), paneEffectiveBg(look.color, st.appearance.bg), s.cell, size));
}
export const stepsText = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);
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
  private card: Rect | null = null;
  /** So much of the map's lower edge the way's card takes, logical px. */
  foot = 0;
  /** The way's card, when it is there. */
  wayBox: Rect | null = null;
  /** Of the map, what the way's card leaves. */
  private whole: Rect | undefined;

  private way: Way | null = null;
  private told: { word: string; name: string; fine: boolean } | null = null;
  private toldEnds: ReturnType<typeof setTimeout> | null = null;

  private about: About | null = null;
  /** Where its card was put: it stays there. */
  private placed: { x: number; y: number; for: About } | null = null;
  /** The card whose directions have just been copied. */
  private copied: About | null = null;
  private copiedEnds: ReturnType<typeof setTimeout> | null = null;
  private draft = '';
  private abouts = 0;
  /** What is done when the room is known, instead of its card. */
  private then: ((a: About | null) => void) | null = null;
  /** It is the card that comes, and it takes the keys. */
  private opens = false;

  constructor(private readonly env: FinderEnv) {}

  // ------------------------------------------------------------ the thread

  /** The map is there: it hears of the notes. */
  ready(): void {
    this.env.say({ t: 'own', notes: this.env.own.all(), drawn: this.env.pins() });
  }
  noted(): void {
    this.ready();
    if (this.open) this.seek(false);
    this.env.changed();
  }
  take(m: Exclude<FromGuide, { t: 'away' | 'beacons' | 'company' }>): void {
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
    } else if (m.t === 'way') {
      const was = this.way;
      this.way = m.done ? null : m.way;
      if (m.done) this.tell('You are there', m.way!.name, true);
      else if (m.none) this.tell('No way that is known', was?.name ?? this.goal, false);
      else if (m.way) this.told = null;
    } else {
      if (m.n !== this.abouts) return;
      const { then } = this;
      this.then = null;
      if (then) return then(m.about);
      this.about = m.about;
      this.draft = env.own.in(m.about?.room)?.text ?? '';
      if (m.about) this.shut(false);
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
    this.close(true);
    this.open = true;
    this.text = text;
    this.pick = pick;
    this.scope = scope;
    this.sel = -1;
    this.env.hush();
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
      return this.env.say({ t: 'unmark' });
    }
    this.env.say({ t: 'seek', n: ++this.asked, query: { text: this.text, pick: this.pick, scope: this.scope } });
  }
  /** When the player has written it all, the map is drawn out to the nearest of what was found. */
  private later(on = true): void {
    if (this.wide !== null) clearTimeout(this.wide);
    this.wide = !on ? null : setTimeout(() => {
      this.wide = null;
      if (this.open && this.total > 0 && this.pointed === null) this.env.say({ t: 'wide', ...(this.free ? { free: this.free } : {}) });
    }, WIDE_MS);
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
    this.point(h.room, true);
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
    this.env.say({ t: 'unmark' });
    // (What the pointer rested on is gone.)
    this.env.tip('');
    if (back) this.env.say({ t: 'spot', room: null, home: true });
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
    if (go) this.point(h.room);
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

  // ------------------------------------------------------------ the room card

  ask(at: (ToGuide & { t: 'about' })['at'], then?: (a: About | null) => void, opens = false): void {
    this.close(true);
    this.then = then ?? null;
    this.opens = opens;
    this.env.hush();
    this.env.say({ t: 'about', n: ++this.abouts, at });
  }
  private close(save: boolean): void {
    if (this.about && save) this.note();
    if (!this.about) return;
    this.about = this.placed = null;
    this.env.say({ t: 'spot', room: null });
    this.env.changed();
  }
  /** What stands in the field is the note. */
  private note(what: { pin?: PinKind; color?: number } = {}): void {
    const a = this.about;
    if (!a) return;
    const was = this.env.own.in(a.room);
    const text = this.draft.trim();
    if (!Object.keys(what).length && text === (was?.text ?? '')) return;
    this.env.own.set(a.room, a.key, { text, ...what });
  }

  // ------------------------------------------------------------ keys, mouse

  get listOpen(): boolean {
    return this.open || this.about !== null;
  }
  /** Something was pressed that waits for what the map's thread finds. */
  get hurried(): boolean {
    return (this.open && this.hasty.length > 0) || (this.opens && this.then !== null);
  }
  /** Nobody waits for it any more: the search or the card goes, the input line has the keys again, and an answer
      that comes now does nothing. */
  giveUp(): void {
    if (!this.hurried) return;
    if (this.opens && this.then) {
      this.then = null;
      this.abouts++;
    }
    this.asked++;
    this.shut();
    this.env.focus(null);
    this.env.sys('The map did not answer in time.');
    this.env.changed();
  }
  /** A card is on its way or there: the map is to be seen. */
  get wanted(): boolean {
    return this.listOpen || this.then !== null;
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
  closeList(): void {
    this.shut();
    this.close(true);
  }
  /** Enter leaves the keys in the search while it is open. */
  get keepsFocus(): boolean {
    return this.open;
  }
  onField(id: number, e: FieldEvent): void {
    if (id === NOTE) {
      if (e.type === 'change') this.draft = e.text;
      else if (e.type === 'submit') this.close(true);
      else if (e.type === 'cancel') this.close(false);
      else if (e.type === 'blur') this.note();
      return;
    }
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
  /** The right button: a result's room, or the one on the map. */
  onMenu(over: string | null, x: number, y: number): void {
    const hit = /^over-[rgmsv]\d/.test(over ?? '') ? this.hits[Number(over!.slice(6))] : undefined;
    // (The view stays where the search has shown it; it goes home when the card does.)
    if (hit) this.shut(false);
    else if (inBox(this.card, x, y)) return;
    this.ask(hit ? { room: hit.room } : { x, y });
  }

  /** The map in 3D is being turned: a card would no longer be at its room. */
  turned(): void {
    this.close(true);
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
      // (`#map grey` alone looks for the Grey Havens, and fog with other words for those.)
      case 'grid':
      case 'grey':
      case 'fog': {
        const id = word.toLowerCase() as 'grid' | 'grey' | 'fog';
        const on = /^(on|off)$/i.exec(rest)?.[1]?.toLowerCase();
        if (!on && (id === 'grey' || (id === 'fog' && rest))) return this.look(args);
        if (on) lab.update({ map: { [id]: on === 'on' } });
        const now = lab.get().map[id];
        const state = { grid: `The room grid is ${now ? 'on' : 'off'}.`, grey: `Land without rooms is ${now ? 'greyed out' : 'not greyed out'}.`, fog: `The fog of war is ${now ? 'on' : 'off'}.` }[id];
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
      case 'light':
        if (rest) return this.look(args);
        return env.sys("The light on the map follows the game's hour and weather.");
      case 'note':
        if (!rest && !env.show()) return;
        return this.ask('here', (a) => {
          if (!a) return env.sys('The map does not know where you are.');
          if (!rest) {
            this.about = a;
            this.draft = env.own.in(a.room)?.text ?? '';
            env.focus(NOTE);
            return env.changed();
          }
          if (rest.toLowerCase() === 'remove') return env.sys(env.own.remove(a.room) ? `Your note on ${a.name} is removed.` : `You have no note on ${a.name}.`);
          const pin = PINS.find((p) => p === more[0]!.toLowerCase());
          env.own.set(a.room, a.key, { text: pin ? rest.slice(pin.length).trim() : rest, ...(pin ? { pin } : {}) });
          env.sys(`Noted on ${a.name}.`);
        }, !rest);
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
    if (this.open) this.search(s, k, put, box, seen);
    else {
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
    if (this.about) {
      // Whole in a small pane too: smaller, and then without its pins.
      const [aw, ah] = [box.w / ui.ROOM_CARD.w, box.h];
      const tight = Math.min(aw, ah / ui.roomHeight(false)) < CARD_EM;
      const size = Math.min(em, Math.max(CARD_EM - 0.6, Math.min(aw, ah / ui.roomHeight(tight))));
      this.room(s, size === em ? k : inkOf(size), put, box, seen, gap, tight);
    }
    if (inBox(this.card, px?.x ?? -1, px?.y ?? -1)) env.hush();
    this.overWas = s.over;
    this.parts.sweep();
  }

  private button(s: Scene, k: ui.CardInk, put: Put, at: Rect, wanted: boolean): void {
    const to = wanted ? FADE : 0;
    if (this.shown !== to) {
      this.shown += Math.sign(to - this.shown);
      this.env.wake(FADE_MS);
    }
    const d = Math.round(1.9 * k.em);
    if (this.marked) {
      const { marks, words, from } = this;
      const text = words ?? (marks.size === 1 ? [...marks.values()][0]! : `${marks.size} marked`);
      const count = words === null ? '' : String(marks.size);
      const w = Math.ceil(Math.min(at.w, ui.markedWidth(k, text, count)));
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
    if (picking) {
      this.cols = Math.max(3, Math.min(6, Math.floor(inner.w / (5.6 * em))));
      this.body.row = ui.chipHeight(k) + 0.15 * em;
      all = label + Math.ceil(PICK_IDS.length / this.cols) * this.body.row;
    } else {
      this.body.row = ui.rowHeight(k);
      all = this.hits.length ? this.hits.length * this.body.row : this.known ? this.lines(k, inner.w).length * 1.35 * em + 0.5 * em : 0;
    }
    // Without room beside it, the map keeps its lower part.
    const most = Math.max(2.9 * em, picking ? 0 : Math.min(2.5 * this.body.row, box.h - headH - 2 * lead), (picking ? box.h : beside ? Math.min(box.h, 34 * em) : 0.6 * box.h) - headH - 2 * lead);
    // Its keys, where the results have room all the same.
    const keysH = !picking && this.hits.length && (Math.min(all, most) === all ? headH + all + 2 * lead + ui.FOOT_H * em <= box.h : most - ui.FOOT_H * em >= FOOT_ROWS * this.body.row) ? ui.FOOT_H * em : 0;
    const h = Math.min(all, Math.min(all, most) === all ? most : most - keysH);
    this.body.h = h;
    this.body.all = all;
    if (this.follow && this.sel >= 0) {
      const at = picking ? label + Math.floor(this.sel / this.cols) * this.body.row : this.sel * this.body.row;
      this.top = Math.max(at + this.body.row - h, Math.min(at, this.top));
      if (picking && this.sel < this.cols) this.top = 0;
    }
    this.follow = false;
    this.top = Math.max(0, Math.min(this.top, all - h));
    const card = { x, y, w, h: headH + (h ? h + 2 * lead + keysH : 0) };
    this.card = card;
    this.free = beside ? { ...seen, x: x + w, w: right - x - w } : { ...seen, y: y + card.h, h: foot - y - card.h };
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
    const subOf = this.subs();
    this.hits.forEach((hit, i) => {
      const at = { ...inner, y: y0 + i * this.body.row, h: this.body.row };
      if (at.y > view.y + view.h || at.y + at.h < view.y) return;
      const under = new RegExp(`^over-([rgmsv])${i}$`).exec(this.rest === null ? (s.over ?? '') : '')?.[1];
      const chosen = hit.room === this.chosen;
      const lit = i === this.sel || !!under;
      const on = this.marks.has(hit.room);
      const r: ui.Row = {
        name: hit.name, sub: subOf(hit), ...(hit.why?.at ? { at: hit.why.at } : {}), own: hit.why?.k === 'own',
        far: hit.room === this.here ? 'You are here' : hit.steps !== null ? farWord(hit.steps) : this.here === null ? '' : 'No known way',
        deadly: !!hit.deadly, leads: leads(hit), led: this.way?.to === hit.room, marked: on,
      };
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
      if (lit || chosen) s.spot(edge - 3 * side, from, side, to - from, `over-v${i}`, `Centre the map on it${i === this.sel ? ' (Alt+Enter)' : ''}`, () => this.centre(i));
      if (r.leads) s.spot(edge - 2 * side, from, side, to - from, `over-g${i}`, `Set destination: shows the way${chosen ? ' (Enter)' : keys ? ' (Enter twice)' : ''}`, () => this.go(hit));
      const fw2 = ui.farWidth(k, r.far);
      const tip = [hit.steps ? stepsText(hit.steps) : '', hit.deadly ? 'the way goes through a death trap' : ''].filter(Boolean).join(', ');
      if (tip) s.spot(at.x + ui.wordsEnd(k, at.w) - fw2, from, fw2, Math.min(to, at.y + 1.45 * em) - from, `over-s${i}`, tip, () => this.choose(i, false));
    });
    if (keysH) {
      const keys: [string, string][] = [['Enter', this.chosen === null ? 'chooses' : 'the way'], ['Alt+Enter', 'centres'], ['Shift+Enter', 'marks']];
      put('keys', `${w}|${keys[0]![1]}`, { x, y: y + card.h - keysH }, (p) => ui.foot(k, p, w, keys));
    }
    if (all > h) {
      const th = Math.max(1.2 * em, (h * h) / all);
      put('thumb', `${th}`, { x: x + w - 5, y: view.y + ((h - th) * this.top) / (all - h) }, (p) => ui.thumb(k, p, th));
    }
  }

  /** The second line of each result; of those that would look alike, with how far. */
  private subs(): (h: Hit) => string {
    const of = (h: Hit): string => (h.why ? h.why.text : h.area);
    const key = (h: Hit): string => `${h.name}\n${of(h)}`;
    const n = new Map<string, number>();
    for (const h of this.hits) n.set(key(h), (n.get(key(h)) ?? 0) + 1);
    return (h) => (n.get(key(h))! > 1 && h.steps ? [of(h), stepsText(h.steps)].filter(Boolean).join(', ') : of(h));
  }
  /** What stands under the field when there is no result. */
  private lines(k: ui.CardInk, w: number): string[] {
    const { scope } = this;
    const none = `No ${scope === 'herb' ? 'herb' : scope === 'note' ? 'note' : scope === 'name' ? 'name' : 'room'} has that.`;
    const text = this.text.startsWith('#') ? 'A command: Enter runs it.' : this.text.trim() || this.pick ? (scope === 'all' ? 'No room on the map has that.' : none) : scope === 'note' ? `${ASK.note[1]} Right-click a room to write one, or look for a word in the map's.` : ASK[scope][1];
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
    s.spot(at.x, at.y, w, h, 'over-way', c.word ? '' : `${c.name}, ${c.count}\n${way!.dirs}`);
    const b = ui.WAY_BUTTON * em;
    s.spot(at.x + w - 0.3 * em - b, at.y + 0.3 * em, b, b, 'over-end', told ? 'Close' : 'Do not show the way any more', () => (told && !way ? ((this.told = null), this.env.changed()) : this.stop()));
    if (!told) s.spot(at.x + w - 0.3 * em - 2 * b, at.y + 0.3 * em, b, b, 'over-copy', 'Copy the whole way', () => this.env.copy(way!.dirs));
  }

  private room(s: Scene, k: ui.CardInk, put: Put, box: Rect, seen: Rect, gap: number, tight: boolean): void {
    const { em } = k;
    const { env } = this;
    const a = this.about!;
    const own = env.own.in(a.room);
    const [w, h] = [ui.ROOM_CARD.w * em, ui.roomHeight(tight) * em];
    const shown = this.way?.to === a.room;
    const c: ui.RoomCard = {
      name: a.name || 'A room without a name',
      sub: [a.area, a.steps === null ? 'no known way' : a.steps === 0 ? 'you are here' : stepsText(a.steps), ...(a.deadly ? ['a death trap on the way'] : [])].filter(Boolean).join(' · '),
      dirs: a.dirs ?? '', deadly: a.deadly, pin: own?.pin ?? null, color: own?.color ?? PIN_COLORS[0], way: shown ? 'stop' : a.steps ? 'show' : null, copied: this.copied === a, noted: !!own, tight,
    };
    // Beside its room, where there is room.
    const r = a.rect;
    if (this.placed?.for !== a) {
      const off = 0.6 * em;
      const [end, foot] = [box.x + box.w - w, box.y + box.h - h];
      const [mx, my] = [r.x + r.w / 2, r.y + r.h / 2];
      const across = Math.max(box.x, Math.min(end, mx - w / 2));
      const down = Math.max(box.y, Math.min(foot, my - 2.5 * em));
      const places = [[r.x + r.w + off, down], [r.x - off - w, down], [across, r.y + r.h + off], [across, r.y - off - h]] as const;
      const there = !a.moving && inBox(seen, mx, my);
      const fits = places.find(([px, py]) => px >= box.x && px <= end && py >= box.y && py <= foot && there);
      const left = !there || mx >= seen.x + seen.w / 2;
      const [x, y] = fits ?? [left ? box.x : end, down];
      this.placed = { x, y, for: a };
      // Without room for both the map gives way: its room is seen beside the card.
      env.say({ t: 'spot', room: a.room, ...(fits ? { still: true } : { free: left ? { ...seen, x: x + w, w: seen.x + seen.w - x - w } : { ...seen, w: x - seen.x } }) });
    }
    const { x, y } = this.placed;
    const at = { x, y };
    const lit = /^over-(pin|ink|way|copy|drop|close)/.test(s.over ?? '') ? s.over : null;
    put('room', `${JSON.stringify(c)}|${lit}|${em}`, at, (p) => ui.room(k, p, c, lit));
    s.spot(x, y, w, h, 'over-room', '');
    s.spot(x + w - 2 * em, y, 2 * em, 1.9 * em, 'over-close', 'Close', () => this.close(true));
    s.fields.push({
      id: NOTE, x: (x + 1.1 * em) / k.cw, y: fieldTop(k, y + (ui.ROOM_CARD.field + 0.25) * em) / k.ch, w: Math.floor((w - 2.2 * em) / k.cw), value: this.draft, placeholder: 'A note of your own', max: NOTE_MAX,
      fg: hex(k.hot), bg: 0xff000000, keys: [], ink: [hex(k.dim), hex(k.gold)],
    });
    if (!tight) PINS.forEach((kind, i) => {
      const b = ui.pinBox(k, at, i);
      s.spot(b.x, b.y, b.w, b.h, `over-pin-${kind}`, PIN_NAMES[kind], () => (this.note({ pin: kind }), env.changed()));
    });
    if (!tight) PIN_COLORS.forEach((color, i) => {
      const b = ui.colourBox(k, at, i);
      s.spot(b.x, b.y, b.w, b.h, `over-ink-${i}`, '', () => (this.note({ color }), env.changed()));
    });
    if (c.dirs) {
      const b = ui.copyBox(k, at);
      s.spot(b.x, b.y, b.w, b.h, 'over-copy', 'Copy directions', () => {
        env.copy(a.dirs!);
        this.copied = a;
        if (this.copiedEnds !== null) clearTimeout(this.copiedEnds);
        this.copiedEnds = setTimeout(() => {
          this.copied = null;
          env.changed();
        }, COPIED_MS);
        env.changed();
      });
    }
    for (const { id, r: b } of ui.buttonBoxes(k, at, c)) {
      s.spot(b.x, b.y, b.w, b.h, `over-${id}`, '', () => {
        if (id === 'drop') {
          env.own.remove(a.room);
          this.draft = '';
          return this.close(false);
        }
        this.close(true);
        if (shown) this.stop();
        else this.lead(a.room, a.name);
      });
    }
  }
}
type Put = (key: string, state: string, to: { x: number; y: number }, make: (p: { x: number; y: number }) => Svg, cut?: Rect) => void;
