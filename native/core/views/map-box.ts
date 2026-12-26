// The box of a room on the map: opened by a click on the room, on a sign or
// on somebody who stands there. It stands beside its room, never over it, and
// goes along with it; in the client's window it may lie over what is beside
// the map. The map's thread says what is in the room and where that is in the
// picture (core/map-guide.ts); this shows it and takes the mouse. The keys are
// the game's all the while, but while a note is being written.

import type { FieldEvent } from '../../../src/panes/script-pane';
import type { BoxFor, FromBox, RoomInfo, ToBox } from '../../../src/map/room-info';
import type { MapStyle } from '../lab';
import { NOTE_MAX, type OwnNotes, PINS, PIN_COLORS, PIN_NAMES } from '../../../src/map/own-notes';
import { type Scene, hex } from '../scene';
import { Parts } from '../sheets';
import { type BoxNow, type Laid, type SpotId, boxFixed, boxGround, boxText, boxThumb, layBox } from '../ui/room-box';
import type { Rect, Svg } from '../ui/svg';

/** The note's field; the search has 1 (map-finder.ts). */
export const NOTE = 2;
/** It comes and goes in this time, and is seen from the first picture on. */
const FADE_MS = 120;
const FIRST = 0.4;
const FRAME_MS = 16;
/** The tick at what was copied stands so long. */
const COPIED_MS = 1400;
/** After a press beside it the field stays so long: the press may be on the pencil. */
const BLUR_MS = 150;
/** A cell of the game's text at its usual size, px: the box grows with it. */
const USUAL = 10.235;
/** px at that size: how wide it is, how high at the most (then its text rolls), how far from its room, and from the window's edge. */
const WIDE = 372;
const MOST = 480;
/** Over or under its room it may be so low. */
const LOWEST = 210;
/** What it does not show of itself matters so much (the map it covers is 1). */
const HIDDEN = 0.5;
/** What it does last of all: lie over the player's token. */
const LAST = 1e7;
/** (So much of its square may: the token stands at the upper end of it.) */
const SLIVER = 0.25;
const GAP = 14;
const EDGE = 6;
/** How much of a small map it may take, when there is no place beside the room. */
const LOW = 0.6;

/** The window as it is for the box, logical px. */
export interface Ground {
  /** The map's picture. */
  map: Rect;
  /** Where the box may lie. */
  free: Rect;
  /** The map has this window to itself: the box is drawn in its pane. */
  own: boolean;
  /** What else there is to be seen, and how much it matters: the map is 1. */
  mind?: readonly (readonly [Rect, number])[];
  cell: { w: number; h: number; dpr: number };
}
/** What the cockpit shows over all panes (cockpit.ts `guest`). */
export interface Guest {
  rect: Rect;
  render(s: Scene): void;
  /** The sheet that its fields lie on; its corner is the guest's. */
  anchor: string;
  onField(id: number, e: FieldEvent): void;
  onWheel(rows: number): boolean;
  /** Another window has the keys; the field gets them back with its own. */
  onAway(text: string): void;
  /** The panes lie otherwise. */
  onLaid(): void;
}
export interface BoxEnv {
  own: OwnNotes | null;
  say(m: ToBox): void;
  /** The map's pane is drawn again. */
  changed(): void;
  now(): number;
  style(): MapStyle;
  /** The colour behind the game's text. */
  bg(): string;
  /** null: the map is not seen. */
  ground(): Ground | null;
  /** The client's window without the map, for a note that is not finished. */
  spare(): Ground | null;
  /** Said to the player. */
  sys(text: string): void;
  guest(g: Guest | null): void;
  /** Gives the note's field the keys, or the game's line. `own`: the field is in the map's own window. */
  focus(field: number | null, own?: boolean): void;
  copy(text: string): void;
  /** To which room the way is shown. */
  way(): number | null;
  lead(room: number, name: string): void;
  stop(): void;
}

export type Side = 'right' | 'left' | 'below' | 'above';
const SIDES: readonly Side[] = ['right', 'left', 'below', 'above'];
const within = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Where a box of `w` x `h` stands beside `room` in `free`: on the side it is on (`keep`; `up`: how far its top is over the room's middle) while there is room, else where it covers what matters least (`cost`); null: nowhere. Over or under the room it may be lower than `h`, but not than `low`: its text rolls. */
export function beside(room: Rect, w: number, h: number, free: Rect, gap: number, keep?: { side: Side | null; up: number } | null, cost: (at: Rect) => number = () => 0, low = h): { side: Side; x: number; y: number; h: number; up: number } | null {
  if (w > free.w) return null;
  const [right, foot] = [free.x + free.w - w, free.y + free.h - h];
  const under = Math.min(h, free.y + free.h - (room.y + room.h + gap));
  const over = Math.min(h, room.y - gap - free.y);
  const across = within(room.x + room.w / 2 - w / 2, free.x, right);
  // (Beside it, it keeps its height when it grows by a row: a button stays under the pointer.)
  const up = keep?.side ? keep.up : 0.3 * h;
  const down = within(room.y + room.h / 2 - up, free.y, foot);
  const at = { right: [room.x + room.w + gap, down, h], left: [room.x - gap - w, down, h], below: [across, room.y + room.h + gap, under], above: [across, room.y - gap - over, over] } as const;
  const fits = SIDES.flatMap((side) => {
    const [x, y, high] = at[side];
    return high >= Math.min(low, h) && x >= free.x - 0.5 && x <= right + 0.5 && y >= free.y - 0.5 && y + high <= free.y + free.h + 0.5 ? [{ side, x, y, h: high, up }] : [];
  });
  return fits.find((p) => p.side === keep?.side) ?? fits.map((p) => ({ p, c: cost({ x: p.x, y: p.y, w, h: p.h }) + (HIDDEN * (h - p.h) * w) })).sort((a, b) => a.c - b.c)[0]?.p ?? null;
}

/** So much of `b` lies under `a`, px². */
const covers = (a: Rect, b: Rect): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** How much of `b` lies under `a`, 0..1. */
const hidden = (a: Rect, b: Rect): number => covers(a, b) / Math.max(1, b.w * b.h);
const shift = (r: Rect, x: number, y: number): Rect => ({ x: r.x + x, y: r.y + y, w: r.w, h: r.h });
const middle = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
const holds = (r: Rect, [x, y]: [number, number]): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export class MapBox {
  private readonly parts = new Parts();
  private info: RoomInfo | null = null;
  /** Its room in the map's picture; null: the map is on its way there. */
  private rect: Rect | null = null;
  /** Where the player's token is, when it is in the picture and not in this room. */
  private you: Rect | null = null;
  private n = 0;
  /** Asked for: what is done with the room instead of showing it, and whether its note is written at once. */
  private asks: { then?: (a: RoomInfo | null) => void; write: boolean } | null = null;
  private laid: { l: Laid; key: string } | null = null;
  private at: { x: number; y: number; side: Side | null; up: number } | null = null;
  /** Without a place beside the room the map gives way: it has been told. */
  private gave = false;
  private scroll = 0;
  private writes = false;
  private pins = false;
  private draft = '';
  private copied = false;
  private copiedEnds: ReturnType<typeof setTimeout> | undefined;
  private blurs: ReturnType<typeof setTimeout> | undefined;
  /** When it began to come, or to go. */
  private from = 0;
  private goes = false;
  /** A note is being written and its room is gone from the picture: it stays where it is till the note is saved or dropped. */
  private loose = false;
  /** The note's field is in the map's own window. */
  private inWin = false;
  private size = '';
  private shownOnce = false;
  private ticks: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly env: BoxEnv) {}

  /** It is there (not: on its way out). */
  get open(): boolean {
    return this.info !== null && !this.goes;
  }
  get room(): number | null {
    return this.open ? this.info!.room : null;
  }
  /** It is there or asked for: the map is to be seen. */
  get wanted(): boolean {
    return this.open || this.asks !== null;
  }
  get writing(): boolean {
    return this.open && this.writes;
  }
  /** The keys wait for its field. */
  get hurried(): boolean {
    return !!this.asks?.write;
  }

  /** Opens it, or changes it to another room. With `then` nothing is shown. */
  ask(at: BoxFor, o: { then?: (a: RoomInfo | null) => void; write?: boolean } = {}): void {
    if (this.open) this.keep();
    this.asks = { ...(o.then ? { then: o.then } : {}), write: !!o.write };
    this.env.say({ t: 'box', n: ++this.n, at });
  }
  giveUp(): void {
    // (An older one has lost its room: the thread is told of none.)
    this.leave();
    this.asks = null;
    this.n++;
    this.env.say({ t: 'unbox' });
  }

  /** It goes by itself: not while a note is written, for the rest of its words would go to the game. */
  leave(): void {
    if (!this.writing) return this.close();
    this.loose = true;
    this.update();
  }
  private refused = false;
  /** `#map note` came to nothing: what was typed for it is not to be sent. Asked once. */
  get nowhere(): boolean {
    const was = this.refused;
    this.refused = false;
    return was;
  }

  take(m: FromBox): void {
    if (m.t === 'boxAt') {
      if (!this.open) return;
      if (!m.rect) return this.writes ? this.leave() : this.close(true, false);
      this.loose = false;
      this.rect = m.rect;
      this.you = m.you ?? null;
      if (m.way) this.info = { ...this.info!, ...m.way };
      return this.update();
    }
    if (m.n !== this.n || !this.asks) return;
    const { then, write } = this.asks;
    this.asks = null;
    if (then) {
      // (Asked for by a command: the box that is open keeps its room.)
      if (this.open && !this.loose) this.env.say({ t: 'box', n: this.n, at: { room: this.info!.room } });
      else this.env.say({ t: 'unbox' });
      return then(m.info);
    }
    if (!m.info) {
      if (write) {
        this.refused = true;
        this.env.sys('The map does not know where you are.');
      }
      return write ? this.leave() : this.close();
    }
    const same = this.open && m.info.room === this.info!.room;
    if (!this.open) this.from = this.env.now();
    this.goes = this.loose = false;
    const wrote = this.writes && !same;
    this.info = m.info;
    this.rect = m.moving ? null : m.rect;
    this.you = m.moving ? null : (m.you ?? null);
    if (!same) {
      this.at = null;
      this.gave = this.writes = this.pins = this.copied = false;
      this.scroll = 0;
    }
    if (this.rect && !same) this.at = null;
    if (m.moving) this.approach(m.rect);
    if (write) this.write(true);
    else if (wrote) this.env.focus(null);
    this.update();
  }

  /** Its room comes to the middle of the map: it stands as if that were there already. */
  private approach(r: Rect): void {
    const g = this.env.ground();
    if (!g) return;
    const side = within(Math.max(r.w, r.h), 12, 0.3 * Math.min(g.map.w, g.map.h));
    this.rect = { x: (g.map.w - side) / 2, y: (g.map.h - side) / 2, w: side, h: side };
    this.at = null;
    this.gave = false;
    this.place(g);
    if (!this.gave) this.env.say({ t: 'boxFree', free: { x: 0, y: 0, w: g.map.w, h: g.map.h } });
  }

  /** `save`: what stands in the field is the note. `told`: the thread knows it is gone. */
  close(save = true, tell = true): void {
    if (!this.open) return;
    if (save) this.keep();
    const wrote = this.writes;
    this.goes = true;
    this.from = this.env.now();
    this.writes = this.loose = false;
    if (tell) this.env.say({ t: 'unbox' });
    if (wrote) this.env.focus(null);
    this.update();
  }
  /** The map is another's, or not seen: it is gone at once. */
  gone(): void {
    if (!this.info) return;
    if (this.open) this.close();
    this.end();
  }
  private end(): void {
    clearTimeout(this.ticks);
    clearTimeout(this.blurs);
    this.info = this.laid = this.at = this.rect = null;
    this.goes = this.loose = this.shownOnce = false;
    this.size = '';
    this.env.guest(null);
    this.env.changed();
  }

  // ------------------------------------------------------------ the note

  private get mine() {
    return (this.info && this.env.own?.in(this.info.room)) ?? null;
  }
  /** What is written is the note. */
  private keep(): void {
    if (!this.writes || !this.info) return;
    const text = this.draft.trim();
    if (text !== (this.mine?.text ?? '')) this.env.own?.set(this.info.room, this.info.key, { text });
  }
  private write(on: boolean): void {
    clearTimeout(this.blurs);
    if (on === this.writes || !this.env.own) return;
    if (!on) this.keep();
    this.writes = on;
    if (on) this.draft = this.mine?.text ?? '';
    this.update();
    this.env.focus(on ? NOTE : null, this.inWin);
    if (!on && this.loose) this.close();
  }
  /** A press on the box or the map took the keys from the field: it has them again. */
  regain(): void {
    if (!this.writing) return;
    clearTimeout(this.blurs);
    this.env.focus(NOTE, this.inWin);
  }
  /** Its window has not the keys: it keeps its field for when it has. */
  away(text: string): void {
    this.draft = text;
    if (this.writes) this.keep();
  }
  onField(id: number, e: FieldEvent): void {
    if (id !== NOTE || !this.writes) return;
    if (e.type === 'change') this.draft = e.text;
    else if (e.type === 'submit') this.write(false);
    else if (e.type === 'cancel') {
      this.draft = this.mine?.text ?? '';
      this.write(false);
    } else if (e.type === 'blur') {
      this.keep();
      clearTimeout(this.blurs);
      this.blurs = setTimeout(() => {
        if (!this.writes) return;
        this.writes = false;
        if (this.loose) this.close();
        else this.update();
      }, BLUR_MS);
    }
  }
  onWheel(rows: number): boolean {
    const l = this.laid?.l;
    if (!l) return false;
    const to = within(this.scroll + rows * l.m.h, 0, l.all - l.view.h);
    if (to === this.scroll) return false;
    this.scroll = to;
    this.update();
    return true;
  }

  // ----------------------------------------------------------- where it is

  private get now(): BoxNow {
    const i = this.info!;
    const own = this.env.own;
    const more = own !== null;
    return { own: this.mine, writes: this.writes, pins: this.pins, way: !more ? null : this.env.way() === i.room ? 'stop' : i.steps ? 'show' : null, copied: this.copied, more };
  }
  private lay(w: number, most: number, k: number): Laid {
    const { now, info } = this;
    const [style, bg] = [this.env.style(), this.env.bg()];
    const key = JSON.stringify([style, bg, w, most, k, now, info]);
    if (this.laid?.key !== key) this.laid = { key, l: layBox(style, info!, now, w, most, k, bg) };
    this.scroll = within(this.scroll, 0, this.laid.l.all - this.laid.l.view.h);
    return this.laid.l;
  }
  /** The player has walked in under it: then it may change sides. */
  private under(you: Rect): boolean {
    return !!this.at?.side && !!this.laid && hidden({ ...this.at, w: this.laid.l.w, h: this.laid.l.h }, you) > SLIVER;
  }
  /** Lays it out where it is to be now. */
  private place(g: Ground): void {
    const { map } = g;
    const k = within(g.cell.w / USUAL, 0.8, 2.2);
    if (this.loose) return this.rest(g, k);
    const free = { x: g.free.x + EDGE, y: g.free.y + EDGE, w: g.free.w - 2 * EDGE, h: g.free.h - 2 * EDGE };
    const room = shift(this.rect!, map.x, map.y);
    if (!this.gave) {
      const l = this.lay(Math.round(Math.min(WIDE * k, free.w)), Math.min(MOST * k, 0.9 * free.h), k);
      // (What the player has to see in a fight first of all: their hits and their own token.)
      const you = this.you && shift(this.you, map.x, map.y);
      const to = beside(room, l.w, l.h, free, GAP * k, you && this.under(you) ? null : this.at, (at) => (you ? LAST * Math.max(0, hidden(at, you) - SLIVER) : 0) + covers(at, map) + (g.mind ?? []).reduce((n, [r, much]) => n + much * covers(at, r), 0), LOWEST * k);
      if (to) {
        const { side, x, up } = to;
        const h = to.h < l.h ? this.lay(l.w, to.h, k).h : l.h;
        return void (this.at = { side, x, y: side === 'above' ? to.y + to.h - h : to.y, up });
      }
    }
    // Along the lower edge of the map, which gives way so that the room is seen over it.
    const z = Math.min(k, Math.max(0.78, map.h / 420));
    const l = this.lay(Math.round(Math.min(WIDE * z, map.w - 2 * EDGE)), LOW * map.h, z);
    const y = map.h - EDGE - l.h;
    this.at = { side: null, up: 0, x: map.x + Math.min(EDGE, map.w - l.w), y: map.y + y };
    if (this.gave) return;
    this.gave = true;
    this.env.say({ t: 'boxFree', free: { x: 0, y: 0, w: map.w, h: Math.max(24, y - 4) } });
  }

  /** Without its room: where it is, as far as the window reaches. */
  private rest(g: Ground, k: number): void {
    const f = g.free;
    const l = this.lay(Math.round(Math.min(WIDE * k, f.w - 2 * EDGE)), Math.min(MOST * k, 0.9 * f.h), k);
    const at = this.at ?? { side: null, up: 0, x: g.map.x + (g.map.w - l.w) / 2, y: g.map.y + g.map.h - l.h };
    this.at = { ...at, x: within(at.x, f.x + EDGE, f.x + f.w - EDGE - l.w), y: within(at.y, f.y + EDGE, f.y + f.h - EDGE - l.h) };
  }
  /** Something of it may be otherwise: the room's place, the note, the window. */
  update(): void {
    clearTimeout(this.ticks);
    if (!this.info) return;
    let g = this.env.ground();
    if (!g && this.writing) {
      this.loose = true;
      g = this.env.spare();
    }
    if (!g) return void this.gone();
    const t = (this.env.now() - this.from) / FADE_MS;
    if (this.goes && t >= 1) return this.end();
    if (t < 1) this.ticks = setTimeout(() => this.update(), FRAME_MS);
    if (!this.goes && this.rect) {
      // (The window is larger or smaller: there may be a place beside the room now.)
      const size = `${Math.round(g.map.w)}x${Math.round(g.map.h)}|${Math.round(g.free.w)}x${Math.round(g.free.h)}`;
      if (size !== this.size && this.size) [this.at, this.gave] = [null, false];
      this.size = size;
      const was = this.gave;
      this.place(g);
      // (The map gives way first; then the room has been taken under it by hand.)
      if (was && this.gave && this.laid && holds({ ...this.at!, w: this.laid.l.w, h: this.laid.l.h }, middle(shift(this.rect, g.map.x, g.map.y)))) {
        const y = this.at!.y - g.map.y;
        if (middle(this.rect)[1] > y + 2) return this.leave();
      }
    }
    // (The field is in another window now: the keys go along.)
    const moves = this.writing && g.own !== this.inWin && this.shownOnce;
    this.inWin = g.own;
    this.shownOnce = true;
    if (moves) this.env.focus(NOTE, this.inWin);
    if (g.own) {
      this.env.guest(null);
      return this.env.changed();
    }
    const { l } = this.laid!;
    this.env.guest({ anchor: 'box-c', rect: { x: this.at!.x, y: this.at!.y, w: l.w, h: l.h }, render: (s) => this.render(s, 0, 0, ''), onField: (id, e) => this.onField(id, e), onWheel: (rows) => this.onWheel(rows), onAway: (text) => this.away(text), onLaid: () => this.update() });
  }
  /** In the map's own window it is part of the pane. */
  inPane(s: Scene): void {
    if (!this.info || !this.at || !this.env.ground()?.own) return;
    this.render(s, this.at.x, this.at.y, 'over-');
  }
  /** Where it lies in the map's own window; null: not there. */
  get inOwn(): Rect | null {
    return this.info && this.at && this.laid && this.env.ground()?.own ? { x: this.at.x, y: this.at.y, w: this.laid.l.w, h: this.laid.l.h } : null;
  }
  /** The pointer is on it there. */
  has(x: number, y: number): boolean {
    const r = this.inOwn;
    return !!r && holds(r, [x, y]);
  }

  // -------------------------------------------------------------- drawing

  private get fade(): number {
    const t = within((this.env.now() - this.from) / FADE_MS, 0, 1);
    return this.goes ? 1 - t : FIRST + (1 - FIRST) * t;
  }
  private render(s: Scene, x: number, y: number, pre: string): void {
    const l = this.laid?.l;
    if (!l || !this.info) return;
    const { dpr } = s.cell;
    const { fade, now } = this;
    const { key } = this.laid!;
    const bg = this.env.bg();
    const put = (id: string, state: string, make: () => Svg, dx = 0, dy = 0, cut?: Rect): void => void s.sheets.push({ ...this.parts.get(`${pre}box-${id}`, `${state}|${dpr}`, make), at: { x: x + dx, y: y + dy }, fade, ...(cut ? { cut } : {}) });
    const over = this.open && s.over?.startsWith('box-') ? (s.over.slice(4) as SpotId) : null;
    put('a', `${l.style}|${l.w}|${l.h}|${l.k}|${bg}`, () => boxGround(l, dpr, bg));
    put('b', key, () => boxText(l, dpr), 0, l.view.y - this.scroll, shift(l.view, x, y));
    put('c', `${key}|${over}`, () => boxFixed(l, now, over, dpr));
    if (l.all > l.view.h + 0.5) {
      const h = Math.max(18, (l.view.h * l.view.h) / l.all);
      put('d', `${h}|${l.style}`, () => boxThumb(l, dpr), l.w - Math.min(9, l.m.pad[1] / 2) - 1.5, l.view.y + ((l.view.h - h) * this.scroll) / (l.all - l.view.h));
    }
    this.parts.sweep();
    if (!this.open) return;
    // (Its ground: a press beside the buttons is nobody's.)
    s.spot(x, y, l.w, l.h, 'box', '', this.writes ? () => this.regain() : null);
    for (const { id, r } of l.spots) s.spot(x + r.x, y + r.y, r.w, r.h, `box-${id}`, this.tip(id, now), () => this.press(id));
    if (l.field) {
      const { w: cw, h: ch } = s.cell;
      s.fields.push({
        id: NOTE, x: (x + l.field.x) / cw, y: (y + l.field.y + (l.field.h - ch) / 2) / ch, w: Math.floor(l.field.w / cw), value: this.draft, placeholder: 'A note of your own', max: NOTE_MAX,
        fg: hex(l.m.c.own), bg: 0xff000000, keys: [], ink: [hex(l.m.c.dim), hex(l.m.c.own)],
      });
    }
  }
  private tip(id: SpotId, now: BoxNow): string {
    if (id.startsWith('pin-')) return PIN_NAMES[PINS[Number(id.slice(4))]!];
    const says: Partial<Record<SpotId, string>> = { close: 'Close', way: now.way === 'stop' ? 'Do not show the way any more' : 'Show the way here', note: now.own?.text ? 'Change your note' : 'Write a note of your own', pin: 'Your pin and its colour', copy: 'Copy directions' };
    return says[id] ?? '';
  }
  private press(id: SpotId): void {
    const { info, env } = this;
    if (!info || !this.open) return;
    if (id === 'close') return this.close();
    if (id === 'note') return this.write(!this.writes);
    if (id === 'pin') this.pins = !this.pins;
    else if (id === 'way') {
      if (env.way() === info.room) env.stop();
      else {
        // (First where the map goes, then that it need not go back.)
        env.lead(info.room, info.name);
        return this.close();
      }
    } else if (id === 'copy') {
      env.copy(info.dirs!);
      this.copied = true;
      clearTimeout(this.copiedEnds);
      this.copiedEnds = setTimeout(() => {
        this.copied = false;
        this.update();
      }, COPIED_MS);
    } else if (id === 'drop') {
      env.own!.remove(info.room);
      this.draft = '';
      this.pins = false;
    } else {
      this.keep();
      const i = Number(id.slice(4));
      env.own!.set(info.room, info.key, id.startsWith('pin-') ? { pin: PINS[i]! } : { color: PIN_COLORS[i]! });
    }
    this.update();
    this.regain();
  }
}
/** What the search and `#map note` do with it. */
export type BoxDoor = Pick<MapBox, 'ask' | 'close' | 'wanted' | 'hurried' | 'giveUp' | 'writing'>;
