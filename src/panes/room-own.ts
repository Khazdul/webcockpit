// The player's own notes in the box of a room (stage 109 session 6b, ADR
// 0220): what stands there, the field a note is written in, the pins and
// their colours. In the search's chunk (map-search.ts), so only the live app
// on a desktop's layout has it. The box (room-box.ts `BoxOwn`) gives it a
// place, and is told when it grows; the notes are src/map/map-notes-store.ts.
//
// - A note is text that a person wrote, perhaps on another device: it is
//   only ever put here as text, never as markup.
// - The field has the keys while the player writes, and gives them back to
//   who had them. Enter saves; so does all that closes the field but Esc: a press
//   elsewhere, another room, the box's cross, the page that goes.
// - Esc: what was opened last closes. Words that were not saved then stay
//   beside the note as "Not saved", also when the box is opened again: a press
//   on them goes on writing. They live as long as the page.
// - What is removed can be brought back while the box is open.
// - Several notes on one room (two devices, apart): each has its row, and is
//   changed by a press on it. The buttons are the newest's, or the one's that
//   was pressed last.

import { NOTES_MAX, type MapNote } from '../map/map-notes';
import { type MapNotes, type NoteChange, noteText } from '../map/map-notes-store';
import { NOTE_MAX, PINS, PIN_COLORS, PIN_NAMES, type PinKind } from '../map/own-notes';
import { pinMark } from '../map/pins';
import type { RoomInfo } from '../map/room-info';
import { ownFieldAttrs } from '../core/own-keyboard';
import { OWN_KEYS_ATTR } from '../ui/input-pane';
import { el, setAttr, setText } from './dom';
import { SVG_NS } from './icons';
import type { BoxOwn } from './room-box';

/** So near the end the field says how much there is room for. */
const NEAR_END = 50;
const FULL = `You have ${NOTES_MAX} notes, the most there is room for. Remove one to write another.`;
const REFUSED = 'This browser did not store it: it is gone when the page is closed.';
const COLOR_NAMES = ['Gold', 'Red', 'Green', 'Blue', 'Violet', 'Pale'] as const;
const PENCIL = 'M4 20h4.200L19.500 8.700l-4.200-4.200L4 15.800zM12.800 7l4.200 4.200';
const PIN = 'M12 21.500c-1.800-4-6.500-7-6.500-12a6.500 6.500 0 0 1 13 0c0 5-4.700 8-6.500 12zM12 7.200a2.300 2.300 0 1 0 0 4.600a2.300 2.300 0 1 0 0-4.600';

const isPin = (p: string): p is PinKind => (PINS as readonly string[]).includes(p);
/** A pin, as it is on the map; one of a newer version's as the plain one. */
export function pinPicture(doc: Document, pin: string, color: number): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '10 4 44 60');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'wc-pin');
  // (Of our own drawings and a number: nothing of the note's.)
  svg.innerHTML = pinMark(isPin(pin) ? pin : 'note', color >>> 0 & 0xffffff);
  return svg;
}

export interface RoomOwnOptions {
  doc: Document;
  notes: MapNotes;
  /** It has another height. */
  sized: () => void;
  /** The field has opened or closed. */
  wrote: () => void;
  /** The game's line has the keys again. */
  focusGame: () => void;
  /** Said to the player in the game's window. */
  say: (text: string) => void;
}

/** Of which note a draft is: its uid, or the room of a new one. */
interface Target {
  uid: string | null;
  room: string;
}
interface Writing extends Target {
  /** What stood in the field when it opened. */
  was: string;
  info: RoomInfo | null;
}

export class RoomOwn implements BoxOwn {
  readonly el: HTMLDivElement;
  readonly acts: readonly HTMLButtonElement[];
  private readonly pencil: HTMLButtonElement;
  private readonly pinBtn: HTMLButtonElement;
  private readonly field: HTMLTextAreaElement;
  /** The row that is written in: its pin, the field, and what is said under it. */
  private readonly edit: HTMLDivElement;
  private readonly editPin: HTMLSpanElement;
  private readonly hint: HTMLDivElement;
  private info: RoomInfo | null = null;
  private writes: Writing | null = null;
  private pins = false;
  /** The pins were opened after the field. */
  private pinsLast = false;
  /** The note that was pressed last, of several. */
  private cur: string | null = null;
  /** Words that Esc has put away, by note or room. */
  private readonly drafts = new Map<string, string>();
  private gone: MapNote | null = null;
  private full = false;
  /** Enter was pressed before the room was known. */
  private soon = false;
  /** It is moved in the page: the field's focus is not lost for that. */
  private moving = false;
  private quiet = false;
  private high = 0;
  /** Who had the keys before the field. */
  private had: HTMLElement | null = null;
  private readonly off: () => void;

  constructor(private readonly o: RoomOwnOptions) {
    const { doc } = o;
    this.el = el(doc, 'div', 'wc-rbox-own');
    this.el.setAttribute(OWN_KEYS_ATTR, '');
    this.pencil = this.act('note', PENCIL, () => this.onPencil());
    this.pinBtn = this.act('pin', PIN, () => this.onPins());
    this.acts = [this.pencil, this.pinBtn];
    this.field = el(doc, 'textarea', 'wc-rbox-field');
    this.field.rows = 1;
    this.field.maxLength = NOTE_MAX;
    this.field.placeholder = 'A note of your own';
    this.field.spellcheck = false;
    this.field.autocomplete = 'off';
    this.field.setAttribute('enterkeyhint', 'done');
    // (On a phone the client's own keyboard types in it.)
    for (const [k, v] of Object.entries(ownFieldAttrs())) this.field.setAttribute(k, v);
    this.field.setAttribute('aria-label', 'A note of your own');
    this.field.addEventListener('keydown', (e) => this.onKey(e));
    this.field.addEventListener('input', () => this.typed());
    this.field.addEventListener('blur', () => this.onBlur());
    this.editPin = el(doc, 'span', 'wc-rbox-pin');
    this.hint = el(doc, 'div', 'wc-rbox-hint');
    this.edit = el(doc, 'div', 'wc-rbox-note');
    this.edit.dataset.writes = '';
    const words = el(doc, 'div', 'wc-rbox-ownwords');
    words.append(this.field, this.hint);
    this.edit.append(this.editPin, words);
    this.off = o.notes.subscribe(() => this.info && this.changed());
    doc.defaultView?.addEventListener('pagehide', this.onHide);
  }

  dispose(): void {
    this.keep();
    this.off();
    this.o.doc.defaultView?.removeEventListener('pagehide', this.onHide);
    this.el.remove();
  }

  // -------------------------------------------------------------- the box's

  get writing(): boolean {
    return this.writes !== null;
  }

  /** What has been written and is not kept yet; '': nothing. */
  get words(): string {
    const w = this.writes;
    return w?.info && this.field.value !== w.was ? noteText(this.field.value) : '';
  }
  /** One of the player's notes says that. */
  has(words: string): boolean {
    return this.o.notes.all().some((n) => n.text === words);
  }

  show(info: RoomInfo | null, write = false): void {
    this.quiet = true;
    const same = info !== null && this.info?.room === info.room;
    const waited = this.writes?.info === null;
    if (!same && !waited) this.keep();
    this.info = info;
    if (!same) {
      this.pins = this.full = false;
      this.cur = this.gone = null;
    }
    if (waited && !write) this.giveUp();
    if (info && write) {
      const typed = waited ? this.field.value : '';
      if (waited) this.writes = null;
      this.begin(this.target(this.draft?.note ?? this.chosen), typed);
    }
    this.render();
    this.quiet = false;
    if (this.soon) {
      this.soon = false;
      this.end(true);
    }
  }

  over(build: () => void): void {
    const { field } = this;
    const has = this.writes !== null;
    const [from, to] = [field.selectionStart, field.selectionEnd];
    this.moving = true;
    build();
    if (has) {
      field.focus({ preventScroll: true });
      field.setSelectionRange(from, to);
    }
    this.moving = false;
    if (has) this.grow();
  }

  keep(): void {
    if (!this.writes) return;
    if (this.writes.info) this.end(true);
    else this.giveUp();
  }

  back(): boolean {
    if (this.pins && (this.pinsLast || !this.writes)) {
      this.pins = false;
      this.changed();
      return true;
    }
    if (!this.writes) return false;
    if (this.writes.info) this.end(false);
    else this.giveUp();
    return true;
  }

  hurry(host: HTMLElement): void {
    if (this.writes) this.keep();
    this.writes = { uid: null, room: '', was: '', info: null };
    this.had = this.o.doc.activeElement as HTMLElement | null;
    this.field.value = '';
    this.soon = false;
    // (Not seen, but there: who types on writes in it from now on.)
    this.over(() => {
      this.el.replaceChildren(this.edit);
      this.el.toggleAttribute('data-waits', true);
      host.append(this.el);
    });
  }

  giveUp(): string {
    if (!this.writes || this.writes.info) return '';
    const words = noteText(this.field.value);
    this.writes = null;
    this.soon = false;
    this.moving = true;
    this.el.removeAttribute('data-waits');
    this.el.remove();
    this.moving = false;
    this.giveBack();
    return words;
  }

  // --------------------------------------------------------------- the notes

  private get mine(): readonly MapNote[] {
    const { info } = this;
    return info ? this.o.notes.in(info.room, info.key) : [];
  }
  /** The one that the buttons are about. */
  private get chosen(): MapNote | undefined {
    const { mine } = this;
    return mine.find((n) => n.uid === (this.writes ? this.writes.uid : this.cur)) ?? (this.writes ? undefined : mine[0]);
  }
  private target(note?: MapNote): Target {
    const { hash, x, y, z } = this.info!.key;
    return { uid: note?.uid ?? null, room: `${hash},${x},${y},${z}` };
  }
  private draftKey = (t: Target): string => t.uid ?? t.room;
  /** What was put away of the notes that stand here, or of a new one. */
  private get draft(): { note: MapNote | undefined; text: string } | null {
    const { room } = this.target();
    for (const note of [...this.mine, undefined]) {
      const text = this.drafts.get(note?.uid ?? room);
      if (text !== undefined) return { note, text };
    }
    return null;
  }

  private set(change: NoteChange, uid: string | null): MapNote | null {
    const n = this.o.notes.set(this.info!.key, change, uid ?? undefined);
    this.full = n === null;
    if (n) {
      this.gone = null;
      this.cur = n.uid;
    }
    return n;
  }

  // ------------------------------------------------------------ the field

  private begin(t: Target, typed = ''): void {
    const { notes } = this.o;
    const note = t.uid === null ? undefined : notes.get(t.uid);
    if (!note && notes.full) {
      this.full = true;
      this.writes = null;
      if (typed) this.drafts.set(this.draftKey(t), typed);
      return;
    }
    const { activeElement } = this.o.doc;
    if (!this.writes && activeElement !== this.field) this.had = activeElement as HTMLElement | null;
    const key = this.draftKey(t);
    const was = note?.text ?? '';
    const text = [this.drafts.get(key) ?? was, typed].filter(Boolean).join(' ');
    this.drafts.delete(key);
    this.writes = { ...t, was, info: this.info };
    this.cur = t.uid;
    this.full = this.pinsLast = false;
    this.gone = null;
    this.field.value = text;
    this.field.setSelectionRange(text.length, text.length);
  }
  private write(note?: MapNote): void {
    this.save();
    this.begin(this.target(note));
    this.over(() => this.render());
    this.o.sized();
  }
  /** What stands in the field is the note; the box stays, also without its room. */
  private save(): void {
    this.quiet = true;
    this.end(true);
    this.quiet = false;
  }
  /** The field closes: what stands in it is the note, or is put away. */
  private end(save: boolean, focus = true): void {
    const w = this.writes;
    if (!w?.info) return;
    const { field } = this;
    const text = field.value;
    const has = this.o.doc.activeElement === field;
    if (text !== w.was) {
      const words = noteText(text);
      const there = w.uid !== null && this.o.notes.get(w.uid) !== undefined;
      if (!save) {
        if (words) this.drafts.set(this.draftKey(w), text);
      } else if (words || there) {
        const n = this.o.notes.set(w.info.key, { text }, w.uid ?? undefined);
        this.full = n === null;
        if (n) this.cur = n.uid;
        else {
          this.drafts.set(this.draftKey(w), text);
          this.o.say(`Not noted: ${words} (${FULL})`);
        }
      }
    }
    this.writes = null;
    this.moving = true;
    this.render();
    this.moving = false;
    if (has && focus) this.giveBack();
    if (this.quiet) return;
    this.o.sized();
    this.o.wrote();
  }
  private giveBack(): void {
    const { had } = this;
    this.had = null;
    // (A field that has gone has nothing to give the keys to.)
    if (had && had !== this.field && /^(INPUT|TEXTAREA)$/.test(had.tagName) && had.isConnected && had.offsetParent !== null) had.focus({ preventScroll: true });
    else this.o.focusGame();
  }
  private onBlur(): void {
    // (Another window has the keys: they come back.)
    if (this.moving || this.o.doc.activeElement === this.field) return;
    this.end(true, false);
  }
  private readonly onHide = (): void => {
    const w = this.writes;
    if (!w?.info || this.field.value === w.was || !noteText(this.field.value)) return;
    const n = this.o.notes.set(w.info.key, { text: this.field.value }, w.uid ?? undefined);
    if (n) Object.assign(w, { uid: n.uid, was: this.field.value });
  };
  private onKey(e: KeyboardEvent): void {
    if (e.isComposing) return;
    if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) this.back();
    else if (e.key === 'Enter') {
      // (Held down, it was the line's.)
      if (!e.repeat) {
        if (this.writes?.info) this.end(true);
        else this.soon = true;
      }
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  private typed(): void {
    if (this.writes?.info) this.say();
    if (this.grow()) this.o.sized();
  }
  /** As high as its words; true: it was another height. */
  private grow(): boolean {
    const { field } = this;
    field.style.height = 'auto';
    const h = field.scrollHeight;
    field.style.height = h ? `${h}px` : '';
    const other = h !== this.high;
    this.high = h;
    return other;
  }

  // ----------------------------------------------------------- the buttons

  private onPencil(): void {
    if (this.writes) return this.end(true);
    this.write(this.draft ? this.draft.note : this.chosen);
  }
  private onPins(): void {
    this.pins = !this.pins;
    this.pinsLast = this.pins && this.writes !== null;
    this.full = false;
    this.changed();
  }
  private choose(change: NoteChange): void {
    const w = this.writes;
    const n = this.set(change, w ? w.uid : (this.chosen?.uid ?? null));
    // (Of a new one the pin is there before its words.)
    if (w && n) w.uid = n.uid;
    this.changed();
  }
  private remove(): void {
    this.save();
    const n = this.chosen;
    if (!n) return;
    this.o.notes.remove(n.uid);
    this.gone = n;
    this.cur = null;
    this.pins = this.full = false;
    this.changed();
  }
  private undo(): void {
    const n = this.gone;
    this.gone = null;
    if (n) {
      this.o.notes.restore(n);
      this.cur = n.uid;
    }
    this.changed();
  }
  private settle(save: boolean): void {
    const { draft } = this;
    if (!draft) return;
    const t = this.target(draft.note);
    if (save && !this.set({ text: draft.text }, t.uid)) return this.changed();
    this.drafts.delete(this.draftKey(t));
    this.changed();
  }

  // --------------------------------------------------------------- drawing

  private changed(): void {
    if (this.quiet || !this.info || this.writes?.info === null) return;
    this.over(() => this.render());
    this.o.sized();
  }
  /** The parts anew; the row that is written in is not taken out of the page. */
  private render(): void {
    const { doc, notes } = this.o;
    const { info, writes, el: box } = this;
    box.removeAttribute('data-waits');
    if (!info) return;
    const { mine, chosen } = this;
    const parts: Node[] = [];
    if (writes && (writes.uid === null || !mine.some((n) => n.uid === writes.uid))) parts.push(this.edit);
    for (const n of mine) parts.push(writes?.uid === n.uid ? this.edit : this.row(n));
    const { draft } = this;
    if (!writes && draft) {
      const words = this.text('wc-rbox-put', noteText(draft.text), () => this.write(draft.note), 'Go on writing');
      parts.push(this.line('Not saved: ', words, this.o.doc.createTextNode(' '), this.text('wc-rbox-do', 'Save', () => this.settle(true)), this.text('wc-rbox-do', 'Drop', () => this.settle(false))));
    }
    if (this.gone) parts.push(this.line('Removed. ', this.text('wc-rbox-do', 'Undo', () => this.undo())));
    if (this.full) parts.push(this.line(FULL));
    if (notes.refused && mine.length) parts.push(this.line(REFUSED));
    if (this.pins) parts.push(this.palette(chosen));
    const keep = writes ? parts.indexOf(this.edit) : -1;
    if (keep >= 0 && this.edit.parentNode === box) {
      for (const c of [...box.childNodes]) if (c !== this.edit) c.remove();
      this.edit.before(...parts.slice(0, keep));
      this.edit.after(...parts.slice(keep + 1));
    } else box.replaceChildren(...parts);
    if (writes) {
      this.editPin.replaceChildren(pinPicture(doc, chosen?.pin ?? 'note', chosen?.color ?? PIN_COLORS[0]));
      this.say();
    }
    const says = chosen?.text ? 'Change your note' : 'Write a note of your own';
    setAttr(this.pencil, 'aria-label', writes ? 'Save your note' : says);
    this.pencil.title = writes ? 'Save your note (Enter)' : says;
    this.pencil.toggleAttribute('data-on', writes !== null);
    this.pinBtn.toggleAttribute('data-on', this.pins);
    setAttr(this.pinBtn, 'aria-expanded', String(this.pins));
  }
  private row(n: MapNote): HTMLElement {
    const { doc } = this.o;
    const r = el(doc, 'button', 'wc-rbox-note');
    r.type = 'button';
    r.tabIndex = -1;
    r.dataset.uid = n.uid;
    r.title = 'Change your note';
    const pin = el(doc, 'span', 'wc-rbox-pin');
    pin.append(pinPicture(doc, n.pin, n.color));
    const words = el(doc, 'span', 'wc-rbox-ownwords', n.text || 'Marked by you');
    words.toggleAttribute('data-none', !n.text);
    r.append(pin, words);
    r.addEventListener('click', () => this.write(n));
    return r;
  }
  private line(text: string, ...more: Node[]): HTMLElement {
    const d = el(this.o.doc, 'div', 'wc-rbox-said', text);
    d.append(...more);
    return d;
  }
  private text(cls: string, text: string, go: () => void, title = ''): HTMLButtonElement {
    const b = el(this.o.doc, 'button', cls, text);
    b.type = 'button';
    b.tabIndex = -1;
    if (title) b.title = title;
    b.addEventListener('click', go);
    return b;
  }
  /** What is said under the field: the keys, and near the end how much there is room for. */
  private say(): void {
    const n = this.field.value.length;
    setText(this.hint, n > NOTE_MAX ? `${n} letters: what is over ${NOTE_MAX} is cut when you save` : n > NOTE_MAX - NEAR_END ? `${n} of ${NOTE_MAX}` : 'Enter saves');
    this.hint.toggleAttribute('data-much', n >= NOTE_MAX);
  }
  private palette(note: MapNote | undefined): HTMLElement {
    const { doc } = this.o;
    const all = el(doc, 'div', 'wc-rbox-pins');
    const color = note?.color ?? PIN_COLORS[0];
    const row = (label: string, ...bs: HTMLElement[]): void => {
      const d = el(doc, 'div', 'wc-rbox-choice');
      d.setAttribute('role', 'group');
      d.setAttribute('aria-label', label);
      d.append(...bs);
      all.append(d);
    };
    const choice = (cls: string, says: string, on: boolean, change: NoteChange, picture: Node): HTMLButtonElement => {
      const b = this.text(`wc-rbox-pick ${cls}`, '', () => this.choose(change), says);
      b.setAttribute('aria-label', says);
      b.setAttribute('aria-pressed', String(on));
      b.append(picture);
      return b;
    };
    row('Your pin', ...PINS.map((p) => choice('is-pin', PIN_NAMES[p], note?.pin === p, { pin: p }, pinPicture(doc, p, color))));
    const inks = PIN_COLORS.map((c, i) => {
      const dot = el(doc, 'span', 'wc-rbox-ink');
      dot.style.background = `#${c.toString(16).padStart(6, '0')}`;
      return choice('is-ink', COLOR_NAMES[i]!, note?.color === c, { color: c }, dot);
    });
    if (note) inks.push(this.text('wc-rbox-do wc-rbox-drop', 'Remove', () => this.remove(), 'Remove your note and its pin'));
    row('Its colour', ...inks);
    return all;
  }

  private act(name: string, d: string, go: () => void): HTMLButtonElement {
    const { doc } = this.o;
    const b = el(doc, 'button', `wc-rbox-btn wc-rbox-act-${name}`);
    b.type = 'button';
    b.tabIndex = -1;
    const says = name === 'pin' ? 'Your pin and its colour' : 'Write a note of your own';
    b.title = says;
    b.setAttribute('aria-label', says);
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const p = doc.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
    b.append(svg);
    b.addEventListener('click', go);
    return b;
  }
}
