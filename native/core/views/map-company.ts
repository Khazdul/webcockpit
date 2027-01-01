// The group on the Map pane: a plate at the edge for each one who is outside
// the picture, and the sign that says whom the map follows instead of the
// player. The map's thread says who is where (src/map/company.ts).

import type { PaneTheme } from '../../../src/panes/pane-theme';
import type { Settings } from '../../../src/settings/types';
import { NAME_MAX, layPlates, roomy, shortNames } from '../../../src/map/beacons';
import { type Beacon, type FromCompany, type Led, type LedState, YOU } from '../../../src/map/company';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { ADVANCE } from '../ui/map-card';
import * as ui from '../ui/map-company';
import type { Rect } from '../ui/svg';
import { cardInkOf } from './map-finder';
import { HOME_KEY } from './map-home';

/** The arrow turns in such steps, degrees. */
const TURN = 5;
/** A plate goes no further than this at once, px. */
const LEAP = 8;

const EDGE = 5;
const GAP = 4;
/** Those on another map stand in the lower left corner, one over the other, and take so much of the height at most; then in the next column. */
const TALL = 0.5;
export interface FarPlate extends Rect { id: number; text: string }
const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x && a.y < b.y + b.h + GAP && a.y + a.h + GAP > b.y;
/** The longest words that all have room for: with the room, without it, the name alone, `short`. One without a place is left out. */
export function layFar(list: readonly Beacon[], short: (b: Beacon) => string, wide: (text: string) => number, h: number, box: Rect, taken: readonly Rect[]): FarPlate[] {
  const cut = (n: string): string => (n.length > NAME_MAX ? `${n.slice(0, NAME_MAX - 1)}…` : n);
  const ways: ((b: Beacon) => string)[] = [
    (b) => `${cut(b.name)}, ${b.on}${b.place ? `: ${b.place}` : ''}`, (b) => `${cut(b.name)}, ${b.on}`, (b) => cut(b.name), short,
  ];
  let out: FarPlate[] = [];
  for (const say of ways) {
    out = [];
    let [x, col] = [box.x + EDGE, 0];
    const top = box.y + box.h * (1 - TALL);
    let y = box.y + box.h - EDGE - h;
    // (Of the long ones no more than one column, not over the middle of the map.)
    const most = say === short ? box.w - 2 * EDGE : 0.72 * box.w;
    for (const b of list) {
      const w = wide(say(b));
      for (;;) {
        if (y < top) [x, y, col] = [x + col + GAP, box.y + box.h - EDGE - h, 0];
        if (x + w > box.x + EDGE + most) break;
        const r = { x: Math.round(x), y: Math.round(y), w, h };
        const under = taken.filter((q) => meet(r, q));
        if (!under.length) {
          out.push({ ...r, id: b.id, text: say(b) });
          col = Math.max(col, w);
          y -= h + GAP;
          break;
        }
        y = Math.min(y - 1, ...under.map((q) => q.y - GAP - h));
      }
    }
    if (out.length === list.length) break;
  }
  return out;
}

export interface CompanyAt {
  w: number;
  h: number;
  /** The part of the map that no card covers. */
  free: Rect;
  /** So much of the picture's top is the pane's own. */
  top: number;
  /** What lies there besides what takes the pointer. */
  taken: readonly (Rect | null)[];
  /** The key back to the character is this one's. */
  key: boolean;
  /** The button to the place they are in lies there (map-side.ts): it says so, and the player needs no plate. */
  said?: boolean;
}

export class CompanyView {
  private readonly parts = new Parts();
  private list: readonly Beacon[] = [];
  /** Where each plate was drawn last. */
  private readonly stood = new Map<number, { x: number; y: number }>();
  led: Led | null = null;
  private state: LedState = 'with';

  constructor(private readonly env: { follow(id: number | null): void; /** Everyone's names, for the shortest that tell them apart. */ names(): readonly string[]; /** Another is followed, or none. */ changed(): void; /** What the pointer rested on is gone. */ hush(): void; wake(ms: number): void }) {}

  take(m: FromCompany): void {
    if (m.t === 'beacons') {
      this.list = m.list;
      if (m.cut) this.stood.clear();
    }
    else {
      [this.led, this.state] = [m.led, m.state];
      this.env.changed();
    }
  }
  /** The map's thread is another pane's. */
  gone(): void {
    this.list = [];
    if (this.led) this.take({ t: 'company', led: null, state: 'with' });
  }
  /** Whom the map goes with now, though nobody knows where they are just then; null: the player. */
  get follows(): number | null {
    return this.state === 'left' ? null : (this.led?.id ?? null);
  }
  /** The pointer is on something of this. */
  static over(name: string | null): boolean {
    return !!name?.startsWith('mate');
  }

  render(s: Scene, at: CompanyAt, t: PaneTheme, st: Readonly<Settings>): void {
    const { cell } = s;
    if (this.list.length || this.led) {
      const em = Math.min((0.88 * cell.w) / ADVANCE, at.w / 20);
      const k = cardInkOf(s, st, t, em);
      const ink = `${cell.dpr}|${em}|${k.paper}|${k.c.ink}|${k.hot}|${k.dim}`;
      const box = { x: 0, y: at.top, w: at.w, h: at.h - at.top };
      // (All that takes the pointer on the map lies there already.)
      const taken = [...at.taken.filter((q): q is Rect => !!q), ...s.hots.map((q) => ({ x: q.x * cell.w, y: q.y * cell.h, w: q.w * cell.w, h: q.h * cell.h }))];
      // (Over the plates: one that slides past it goes under.)
      let sign: Scene['above'][number] | null = null;
      if (this.led) {
        const { name, color } = this.led;
        const h = ui.signHeight(k);
        const free = { ...at.free, y: Math.max(at.free.y, at.top), h: at.free.y + at.free.h - Math.max(at.free.y, at.top) };
        const most = free.w - 10;
        const [long, short] = ui.signText(name, this.state);
        const text = ui.signWidth(k, long) <= most ? long : short;
        const w = Math.min(most, ui.signWidth(k, text));
        const r = { x: Math.round(free.x + (free.w - w) / 2), y: Math.round(free.y + 6), w, h };
        // (Under what is at the top already.)
        for (const q of [...taken].sort((a, b) => a.y - b.y)) if (r.x < q.x + q.w + 5 && r.x + w + 5 > q.x && r.y < q.y + q.h + 5 && r.y + h + 5 > q.y && q.y + q.h + 5 + h <= at.h) r.y = Math.round(q.y + q.h + 5);
        const over = s.over === 'mate-end';
        const quiet = this.state !== 'with';
        sign = { ...this.parts.get('following', `${text}|${w}|${color}|${quiet}|${over}|${ink}`, () => ui.following(k, w, text, color, quiet, over)), at: { x: r.x, y: r.y } };
        const x = 2 * em;
        s.spot(r.x, r.y, w - x, h, 'mate-sign', quiet ? `${long}. The map goes back to you in a moment.` : `The map goes where ${name} goes, also while you walk.`);
        s.spot(r.x + w - x, r.y, x, h, 'mate-end', `Back to your character${at.key ? ` (${HOME_KEY})` : ''}`, () => this.env.follow(null));
        taken.push(r);
      }
      this.plates(s, k, ink, box, taken, !!at.said);
      if (sign) s.above.push(sign);
    }
    if (CompanyView.over(s.over) && !s.hots.some((q) => q.name === s.over)) this.env.hush();
    this.parts.sweep();
  }

  private plates(s: Scene, k: ReturnType<typeof cardInkOf>, ink: string, box: Rect, taken: readonly Rect[], said: boolean): void {
    if (!this.list.length) return;
    const h = ui.plateHeight(k);
    const all = shortNames([...this.env.names(), ...this.list.map((b) => b.name)]).set('You', 'You');
    const far = layFar(this.list.filter((b) => b.on && !(said && b.id === YOU)), (b) => all.get(b.name)!, (text) => ui.farWidth(k, text), h, box, taken);
    for (const p of far) {
      const b = this.list.find((q) => q.id === p.id)!;
      const name = `mate-${b.id}`;
      const over = s.over === name;
      s.above.push({ ...this.parts.get(name, `far|${p.text}|${b.color}|${over}|${ink}`, () => ui.far(k, p.w, p.text, b.color, over)), at: { x: p.x, y: p.y } });
      const where = `${b.on === 'Outside' ? 'Outside, ' : `In ${b.on}, `}${b.place ? `at ${b.place}` : 'in a room you have not seen'}.`;
      s.spot(p.x, p.y, p.w, p.h, name, b.id === YOU ? `You\n${where} Press to go back to your character.` : `${b.name}\n${where} Press to go there and follow.`, () => this.env.follow(b.id === YOU ? null : b.id));
    }
    this.near(s, k, ink, box, [...taken, ...far], this.list.filter((b) => !b.on), all);
  }
  /** Those on the map that is drawn. */
  private near(s: Scene, k: ReturnType<typeof cardInkOf>, ink: string, box: Rect, taken: readonly Rect[], list: readonly Beacon[], short: ReadonlyMap<string, string>): void {
    if (!list.length) return this.stood.clear();
    const h = ui.plateHeight(k);
    const cut = (n: string): string => (n.length > NAME_MAX ? `${n.slice(0, NAME_MAX - 1)}…` : n);
    const whole = list.map((b) => ({ b, text: cut(b.name), w: ui.plateWidth(k, cut(b.name), b.up) }));
    const brief = (): typeof whole => list.map((b) => ({ b, text: short.get(b.name)!, w: ui.plateWidth(k, short.get(b.name)!, b.up) }));
    let laid = layPlates(roomy(whole.map((q) => q.w), h, box) ? whole : brief(), h, box, taken);
    if (laid.length < whole.length) laid = layPlates(brief(), h, box, taken);
    const { stood } = this;
    for (const id of stood.keys()) if (!laid.some((p) => p.id === id)) stood.delete(id);
    for (const p of laid) {
      // (Pushed aside by something, it slides there: it follows the picture, but does not leap.)
      const was = stood.get(p.id);
      const far = was ? Math.hypot(p.x - was.x, p.y - was.y) : 0;
      if (was && far > LEAP) {
        const by = Math.max(LEAP, far * 0.3) / far;
        [p.x, p.y] = [Math.round(was.x + (p.x - was.x) * by), Math.round(was.y + (p.y - was.y) * by)];
        this.env.wake(16);
      }
      stood.set(p.id, { x: p.x, y: p.y });
      const b = list.find((q) => q.id === p.id)!;
      const name = `mate-${b.id}`;
      const over = s.over === name;
      const deg = (Math.round((Math.atan2(b.v, b.u) * 180) / Math.PI / TURN) * TURN) % 360;
      s.above.push({ ...this.parts.get(name, `${p.text}|${p.w}|${p.right}|${b.up}|${over}|${ink}`, () => ui.plate(k, p.w, p.text, p.right, b.up, over)), at: { x: p.x, y: p.y } });
      s.above.push({ ...this.parts.get(`${name}:to`, `${b.color}|${deg}|${ink}`, () => ui.pointer(k, b.color, deg)), at: { x: p.right ? p.x + p.w - h : p.x, y: p.y } });
      const where = `${b.place ? `At ${b.place}` : 'In a room you have not seen'}${b.up ? `, ${b.up > 0 ? 'above' : 'below'} this layer` : ''}.`;
      s.spot(p.x, p.y, p.w, p.h, name, b.id === YOU ? `You\n${where} Press to go back to your character.` : `${b.name}\n${where} Press to go there and follow.`, () => this.env.follow(b.id === YOU ? null : b.id));
    }
  }
}
