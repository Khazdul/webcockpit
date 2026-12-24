// The map in all of a window, and back (`#map full`, Alt+M, the button in the
// Map pane's row). The map keeps its thread and its picture: it is only asked
// for a bigger one. The window (app/src/full.rs) grows it out of its pane and
// draws the game's last lines and the input line over it; here is what lies
// there besides: who one is and how one fares, the group, the clock and the
// way back. All of it in logical px from inside the window's padding.

import type { Transition } from '../../src/gmcp/clock';
import { VITAL_KINDS } from '../../src/gmcp/bands';
import { barClockView, nextRingStepAt } from '../../src/menubar/bar-clock';
import { ICON } from '../../src/menubar/icons';
import { barView, groupVitals, groupRows } from '../../src/panes/group-model';
import { type PaneTheme } from '../../src/panes/pane-theme';
import type { Settings } from '../../src/settings/types';
import type { MapFull } from './lab';
import { type Looks, faceSig } from './looks';
import { Scene } from './scene';
import { type CellPx, Parts, type SceneSheet, Sheets } from './sheets';
import { accentOn } from './look';
import { type GroupInk, bar, disc, tube } from './ui/group';
import { cinzel, hack, line, thin } from './ui/pane';
import { type Rect, Svg, width } from './ui/svg';
import type { PaneEnv } from './views/builtin';
import { GroupView } from './views/group';

type XYWH = [number, number, number, number];
/** `from`: the pane's hole that it grows out of; `text` and `line`: the game's last lines and the input line; `tall`: the text's top while it is scrolled back. */
export type FullWire = ['full', { win: string; from: XYWH | null; text: XYWH; line: XYWH; tall: number } | null];

/** A window as the map has it: inside the padding, the padding, all of it. */
export interface FullView {
  w: number;
  h: number;
  pad: number;
  cell: CellPx;
}
export interface FullHost {
  out(w: FullWire | ['cursor', string] | ['tip', string, number, number, string]): void;
  /** The window the map is in: '' the client's, 'map' its own. */
  win(): string;
  view(win: string): FullView | null;
  /** The map's place in the client's window; null: it is not shown there. */
  hole(): Rect | null;
  /** The map is so big from now on, whatever its pane is; null: its pane's. */
  size(size: { w: number; h: number } | null): void;
  /** The map's own mouse, in cells from the picture's corner. */
  mouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number, shift: boolean): boolean;
  /** The right button went down on it; true: the drag turns it. */
  turn(x: number, y: number): boolean;
  cursor(x: number, y: number): string | null;
  wheel(dy: number, x: number, y: number): void;
  /** The map fills the window, or is on its way in or out. */
  turned(): void;
  /** False: a menu's page or a played run has the window. */
  may(): boolean;
  theme(): PaneTheme;
  clock(): Transition | null;
  look(): MapFull;
  env: PaneEnv;
  looks: Looks;
}

/** Where things lie over the map. */
export interface FullPlan {
  own: Rect;
  group: Rect;
  clock: Rect;
  leave: Rect;
  text: Rect;
  line: Rect;
  shade: Rect;
  /** The text's top while it is scrolled back. */
  tall: number;
}
/** `corners`: the character and the group at the top left, the text at the bottom left. `band`: all of it along the bottom. */
export function plan(look: MapFull, v: FullView): FullPlan {
  const { w: cw, h: ch } = v.cell;
  const m = Math.round(Math.min(1.5 * ch, v.w * 0.03));
  const side = Math.min(36 * cw, v.w * 0.34);
  const cols = Math.floor(Math.min(look === 'band' ? v.w - side - 4 * m - 2.2 * ch : v.w * 0.64, 100 * cw) / cw);
  const rows = Math.max(3, Math.min(look === 'band' ? 8 : 10, Math.floor((v.h * 0.34) / ch)));
  const line = { x: m, y: v.h - m - ch, w: cols * cw, h: ch };
  const text = { x: m, y: line.y - 0.6 * ch - rows * ch, w: cols * cw, h: rows * ch };
  const own = { x: m, y: m, w: side, h: 3.2 * ch };
  const d = 2 * ch;
  const tall = look === 'band' ? 3.5 * ch : own.y + own.h + 0.6 * ch;
  const leave = { x: v.w - m - d, y: m, w: d, h: d };
  const clock = { x: leave.x - 0.6 * ch - d, y: m, w: d, h: d };
  if (look === 'band') {
    // (The compass of the map in 3D is in the corner.)
    const x = v.w - m - side - 2.2 * ch;
    const top = v.h - m - 9.2 * ch;
    return { own: { ...own, x, y: top }, group: { x, y: top + 3.8 * ch, w: side, h: 5.4 * ch }, clock, leave, text, line, tall, shade: { x: -v.pad, y: text.y - 3 * ch, w: v.w + 2 * v.pad, h: v.h + v.pad - text.y + 3 * ch } };
  }
  const y = own.y + own.h + 0.6 * ch;
  return { own, group: { x: m, y, w: side, h: Math.max(0, text.y - 2 * ch - y) }, clock, leave, text, line, tall, shade: { x: -v.pad, y: text.y - 4 * ch, w: Math.min(v.w + 2 * v.pad, v.pad + text.x + text.w * 1.3), h: v.h + v.pad - text.y + 4 * ch } };
}

const xywh = (r: Rect): XYWH => [r.x, r.y, r.w, r.h];
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
/** Hack's advance, em. */
const ADVANCE = 0.60205;

export class FullMap {
  /** Asked for. */
  on = false;
  /** It covers the window's panes, all of them. */
  open = false;
  /** On the screen, on its way in or out too: in which window. */
  private at: string | null = null;
  private dirty = false;
  private readonly sheets = new Sheets();
  private readonly parts = new Parts();
  private readonly group: GroupView;
  private wake: ReturnType<typeof setTimeout> | null = null;
  private told = '';
  private over = false;
  private held = false;
  private box: { x: number; y: number; draw: ((x: number, y: number, v: { w: number; h: number; dpr: number }) => Svg) } | null = null;
  private pointer = { x: 0, y: 0 };
  private cursor = '';

  constructor(private readonly h: FullHost) {
    // The Group pane's own cards, each on its dark plate: there is a map behind them.
    const { settings } = h.env;
    const clear = (): Settings => {
      const s = settings.get();
      return { ...s, panes: { ...s.panes, group: { ...s.panes.group, glass: false } } };
    };
    this.group = new GroupView({ ...h.env, settings: { get: clear } as typeof settings, changed: () => this.changed(), wake: (_p, at) => this.later(at) }, h.looks, null);
  }

  /** The map is in a window's whole; `''`: the client's, whose panes and bar are not seen. */
  covers(win: string): boolean {
    return this.at === win;
  }
  toggle(on = !this.on): void {
    if (on === this.on) return;
    if (!on) {
      this.on = this.open = false;
      this.held = false;
      this.told = '';
      this.tell(null);
      this.h.out(['full', null]);
      this.h.turned();
      return;
    }
    const win = this.h.win();
    if (!this.h.may() || !this.h.view(win)) return;
    this.on = true;
    this.at = win;
    this.changed();
    this.h.turned();
  }
  /** From the window: the map covers it now, or is back in its pane. */
  settled(open: boolean): void {
    if (open !== this.on) return;
    this.open = open;
    if (!open) {
      this.at = null;
      this.h.size(null);
      this.put([]);
      if (this.wake) clearTimeout(this.wake);
      this.wake = null;
    }
    this.h.turned();
  }

  changed(): void {
    this.dirty = true;
  }
  private due = 0;
  private later(at: number): void {
    if (this.wake && this.due <= at) return;
    if (this.wake) clearTimeout(this.wake);
    this.due = at;
    this.wake = setTimeout(() => ((this.wake = null), this.changed()), Math.max(0, at - Date.now()));
  }

  /** After the text and the panes. */
  flush(): void {
    if (this.on && (!this.h.may() || this.h.win() !== this.at)) this.toggle(false);
    if (!this.dirty || !this.on || this.at === null) return;
    this.dirty = false;
    const v = this.h.view(this.at);
    if (!v) return;
    const p = plan(this.h.look(), v);
    const list = this.draw(v, p);
    const wire: FullWire = ['full', { win: this.at, from: this.at === '' ? (this.h.hole() && xywh(this.h.hole()!)) : null, text: xywh(p.text), line: xywh(p.line), tall: p.tall }];
    const key = JSON.stringify([wire, v]);
    if (key !== this.told) {
      this.told = key;
      this.h.size({ w: v.w + 2 * v.pad, h: v.h + 2 * v.pad });
      this.h.out(wire);
    }
    this.put(list);
  }

  private put(list: SceneSheet[]): void {
    const at = this.at ?? '';
    const prefix = at ? `own/${at}/full/` : 'full/';
    const v = this.h.view(at);
    if (v || !list.length) this.sheets.put('full', prefix, list, 0, 0, v?.cell.dpr ?? 1, -300);
  }

  // --------------------------------------------------------------- the look

  private draw(v: FullView, p: FullPlan): SceneSheet[] {
    const { env, looks } = this.h;
    const st = env.settings.get();
    const now = env.now();
    const { cell } = v;
    const { w: cw, h: ch, dpr } = cell;
    const px = cw / ADVANCE;
    const s = new Scene(cell, 'float');
    // The cards are dark whatever the theme is: a map lies behind.
    const t = this.h.theme();
    const c = { light: false, clear: true, iron: '#4a4238', lamp: '#d8b26a', lo: '#14110d', hi: '#7a6c58', ink: '#d9cfbf', label: '#b7ab98', track: '#2a251f', hot: '#fff6e4', text: '#ece4d6' } as unknown as GroupInk['c'];
    const list: SceneSheet[] = [];
    const add = (key: string, state: string, make: () => Svg, at?: { x: number; y: number }, scale?: number): void => {
      list.push({ ...this.parts.get(key, `${state}|${cw}|${ch}|${dpr}`, make), ...(at ? { at } : {}), ...(scale ? { scale } : {}) });
    };
    const flat = JSON.stringify(p);
    add('shade', flat, () => shade(p, ch), undefined, 0.25);

    const char = env.game.char.view();
    const mine = groupVitals(st, false);
    const bars = VITAL_KINDS.filter((k) => k !== 'mana' || char.mana).map((k) => ({ k, v: barView(k, char.vitals[k], mine[k], false) }));
    const q = looks.self();
    const face = looks.face(q.look, q.alt, 't');
    const foe = env.game.group.fight().opponent;
    const k: GroupInk = { c, border: '#6b5d49', engrave: '', back: 'rgba(0,0,0,0)', mid: t.ramp.mid!, gold: '#ffd700', foe: '#c75a4a', dpr, w: p.own.w, cw, ch, px };
    if (char.name) {
      const d = p.own.h - 0.3 * ch;
      add('me', `${flat}|${char.name}|${faceSig(face)}`, () => {
        const g = new Svg({ x: -6, y: -6, w: p.own.w + 12, h: p.own.h + 12 }, 1, dpr);
        disc(g, { x: 1, y: 1, w: Math.round(d), h: Math.round(d) }, c.lamp, face, 2);
        const x = d + 0.8 * cw;
        line(g, x, 0, ch, char.name!, cinzel(px * 1.12, 0.05), { color: c.hot, shadow: [{ blur: 3, color: 'rgba(0,0,0,.95)' }, { y: 1, blur: 1, color: 'rgba(0,0,0,.9)' }] }, dpr);
        return g;
      }, p.own);
      const x = d + 0.8 * cw;
      const hp = bars.find((b) => b.k === 'hp')!;
      const rest = bars.filter((b) => b.k !== 'hp');
      const w = p.own.w - x;
      const gap = 0.9 * cw;
      const one = (w - gap * (rest.length - 1)) / Math.max(1, rest.length);
      add('mine', `${flat}|${JSON.stringify(bars)}`, () => {
        const g = new Svg({ x: x - 4, y: -4, w: w + 8, h: p.own.h + 8 }, 1, dpr);
        const dark = [{ blur: 3, color: 'rgba(0,0,0,.95)' }, { y: 1, blur: 1, color: 'rgba(0,0,0,.9)' }];
        const nums = hack(px * 0.8);
        line(g, x + w, 0, ch, hp.v.num, nums, { color: c.text, anchor: 'end', shadow: dark }, dpr);
        bar(g, k, tube({ x, y: ch * 1.0, w, h: 0.75 * ch }, 0.5 * ch, 4), hp.v, 1);
        rest.forEach((b, i) => {
          const at = x + i * (one + gap);
          const f = hack(px * 0.72);
          const n = width(f, b.v.num);
          line(g, at + one, ch * 1.95, ch * 0.9, b.v.num, f, { color: c.label, anchor: 'end', shadow: dark }, dpr);
          bar(g, k, tube({ x: at, y: ch * 1.95, w: Math.max(8, one - n - 0.6 * cw), h: 0.9 * ch }, 0.26 * ch), b.v, 1);
        });
        return g;
      }, p.own);
    }

    // The group: the pane's own cards.
    let tall = p.own.h;
    const members = env.game.group.displayed({ showPlayers: st.group.showPlayers, npcMode: st.group.npcMode }).length;
    const fights = foe !== null && st.group.fight;
    if (members || fights) {
      const most = Math.min(p.group.h, (members * 2 + (fights ? 3.5 : 0)) * ch);
      if (most >= ch && groupRows(members, fights, most, ch)) {
        tall = p.group.y + most - p.own.y;
        this.group.render(s, p.group.w / cw, most / ch, { ...t, light: false });
        for (const q of s.sheets) list.push({ ...q, key: `g/${q.key}`, at: { x: p.group.x + (q.at?.x ?? 0), y: p.group.y + (q.at?.y ?? 0) } });
      }
    }

    // One dark pane of glass under them all.
    if (char.name) {
      const r = { x: p.own.x - 0.7 * ch, y: p.own.y - 0.55 * ch, w: p.own.w + 1.4 * ch, h: tall + 1.1 * ch };
      // (Text that is scrolled back ends under it.)
      if (p.own.y < p.text.y - tall) p.tall = Math.min(p.text.y, r.y + r.h + 0.9 * ch);
      list.splice(1, 0, this.parts.get('pane', `${JSON.stringify(r)}|${dpr}`, () => {
        const g = new Svg({ x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28 }, 0);
        g.box(r, { r: 9, fill: [{ deg: 180, stops: [[0, 'rgba(24,20,15,.8)'], [1, 'rgba(12,10,8,.74)']] }], shadow: [{ y: 2, blur: 12, color: 'rgba(0,0,0,.5)' }, { spread: 1, color: thin(c.lamp, 0.13), inset: true }, { y: 1, color: thin(c.lamp, 0.24), inset: true }] });
        return g;
      }));
    }

    // The clock, as in the bar, and the way back.
    const when = this.h.clock();
    const clock = barClockView(when, now);
    if (clock.sync !== 'none') {
      const day = clock.period === 'day';
      const [arc, glyph] = day ? ['#d9a54a', '#e8b04a'] : ['#5b93d6', '#8bb6ea'];
      add('clock', `${flat}|${JSON.stringify(clock)}`, () => {
        const g = plate(p.clock);
        const z = p.clock.w * 0.8;
        g.raw(`<g transform="translate(${(p.clock.w - z) / 2} ${(p.clock.h - z) / 2}) scale(${z / 24})" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10" stroke="rgba(255,255,255,.1)" stroke-width="1.2"/><path d="${clock.ring}" stroke="${arc}" stroke-width="1.5"/><path d="${clock.glyph}" ${day ? `stroke="${glyph}" stroke-width="1.5"` : `fill="${glyph}"`}/></g>`);
        return g;
      }, p.clock);
      const step = when && nextRingStepAt(when, now);
      if (step && step > now) this.later(step + 5);
    }
    add('leave', `${flat}|${this.over}|${accentOn('#000000')}`, () => {
      const g = plate(p.leave, this.over);
      const z = p.leave.w * 0.5;
      g.drawing((p.leave.w - z) / 2, (p.leave.h - z) / 2, z, 24, `<path d="${ICON.fullscreenExit}"/>`, this.over ? c.hot : c.label, 1.8);
      return g;
    }, p.leave);
    const { box } = this;
    if (box) {
      const all = { w: v.w + 2 * v.pad, h: v.h + 2 * v.pad, dpr };
      list.push({ key: 'tell', svg: box.draw(box.x + v.pad, box.y + v.pad, all), at: { x: -v.pad, y: -v.pad } });
    }
    this.parts.sweep();
    return list;
  }

  /** The map's box about the square under the mouse. */
  tell(draw: ((x: number, y: number, v: { w: number; h: number; dpr: number }) => Svg) | null): void {
    this.box = draw && { ...this.pointer, draw };
    this.changed();
  }

  // -------------------------------------------------------------- the mouse

  /** In cells from inside the padding, as the panes have it. */
  mouse(what: 'move' | 'down' | 'up' | 'leave', cx: number, cy: number, shift = false): void {
    const v = this.h.view(this.at!);
    if (!v) return;
    const [x, y] = [cx * v.cell.w, cy * v.cell.h];
    const map = (w: 'move' | 'down' | 'drag' | 'up' | 'leave'): boolean => this.h.mouse(w, (x + v.pad) / v.cell.w, (y + v.pad) / v.cell.h, shift);
    this.pointer = { x, y };
    if (this.held && what !== 'leave') {
      map(what === 'up' ? 'up' : 'drag');
      if (what === 'up') this.held = false;
      return this.point(what === 'up' ? 'default' : 'grabbing');
    }
    const on = what !== 'leave' && inside(plan(this.h.look(), v).leave, x, y);
    if (on !== this.over) {
      this.over = on;
      this.h.out(['tip', this.at!, cx, cy, on ? 'Back to the panes (Esc)' : '']);
      this.changed();
    }
    if (what === 'leave' || on) {
      map('leave');
      this.point(on ? 'pointer' : 'default');
      if (what === 'down') {
        this.h.out(['tip', this.at!, cx, cy, '']);
        this.over = false;
        this.toggle(false);
      }
      return;
    }
    if (what === 'down') {
      this.held = map('down');
      return this.point(this.held ? 'grabbing' : 'default');
    }
    map(what);
    this.point(this.h.cursor((x + v.pad) / v.cell.w, (y + v.pad) / v.cell.h) ?? 'default');
  }
  /** The right button went down: the map in 3D turns with the drag. */
  turn(cx: number, cy: number): void {
    const v = this.h.view(this.at!);
    if (!v || this.held || !this.h.turn(cx + v.pad / v.cell.w, cy + v.pad / v.cell.h)) return;
    this.held = true;
    this.point('grabbing');
  }
  private point(c: string): void {
    if (c === this.cursor) return;
    this.cursor = c;
    this.h.out(['cursor', c]);
  }
  wheel(dy: number, cx: number, cy: number): void {
    const v = this.h.view(this.at!);
    if (v && dy) this.h.wheel(dy, cx + v.pad / v.cell.w, cy + v.pad / v.cell.h);
  }
}

/** A dark coin that a sign stands on. */
function plate(r: Rect, lit = false): Svg {
  const g = new Svg({ x: -8, y: -8, w: r.w + 16, h: r.h + 16 }, 0);
  g.box({ x: 0, y: 0, w: r.w, h: r.h }, { r: r.w / 2, fill: [lit ? 'rgba(46,38,28,.86)' : 'rgba(16,13,10,.66)'], shadow: [{ y: 1, blur: 6, color: 'rgba(0,0,0,.45)' }, { y: 1, color: thin('#d8b26a', lit ? 0.4 : 0.2), inset: true }] });
  return g;
}

/** Dusk under the text, with no edge anywhere: small, as it is drawn large. */
function shade(p: FullPlan, ch: number): Svg {
  const { shade: r, text } = p;
  const g = new Svg(r, 0);
  const dark = '#0b0907';
  const [top, full] = [0, Math.min(0.9, (text.y + ch - r.y) / r.h)];
  const v = g.def((id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="${top}" stop-color="#fff" stop-opacity="0"/><stop offset="${full * 0.55}" stop-color="#fff" stop-opacity=".4"/><stop offset="${full}" stop-color="#fff" stop-opacity=".8"/><stop offset="1" stop-color="#fff"/></linearGradient>`);
  const mask = g.def((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${v}"/></mask>`);
  const end = Math.min(1, (text.x + text.w * 0.7 - r.x) / r.w);
  const h = g.def((id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark}" stop-opacity=".9"/><stop offset="${end}" stop-color="${dark}" stop-opacity=".82"/><stop offset="${end + (1 - end) * 0.5}" stop-color="${dark}" stop-opacity=".3"/><stop offset="1" stop-color="${dark}" stop-opacity="${r.w > text.w * 1.5 ? 0.6 : 0}"/></linearGradient>`);
  g.raw(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${h}" mask="${mask}"/>`);
  return g;
}
