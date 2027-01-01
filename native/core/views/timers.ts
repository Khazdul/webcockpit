// The Timers pane as the web's (src/panes/timers.ts): chips that drain or
// rings, by group. The model is the web client's (timers-model.ts). A timer
// is a sheet of its own: a second that passes paints the few whose text or
// fill has changed. The settings are read at every drawing.

import { PANE_LABELS } from '../../../src/layout/types';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { timersModel, timersTimed } from '../../../src/panes/timers-model';
import { paneLook } from '../../../src/settings/types';
import { paneBorder, paneEffectiveBg } from '../../../src/theme/color';
import { surfaceColors } from '../../../src/theme/surface';
import type { HerbEntry } from '../../../src/timers/entry';
import type { Pane } from '../cockpit';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { paneInk } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';
import * as ui from '../ui/timers';
import { type PaneEnv, tipText } from './builtin';

/** Hack's advance, em. */
const ADVANCE = 0.60205;
type Put = (key: string, state: string, to: ui.Corner, make: (p: ui.Corner) => Svg, cut?: Rect) => void;

export class TimersView implements Pane {
  readonly id = 'timers';
  private readonly parts = new Parts();
  /** The list of herblores to start is open. */
  private menu = false;
  /** Px scrolled, and the most: the list's and the open menu's. */
  private top = 0;
  private menuTop = 0;
  private most = 0;
  private menuMost = 0;
  private ch = 18;
  constructor(private readonly env: PaneEnv) {}
  title = (): string => PANE_LABELS.timers;

  onWheel(_dx: number, dy: number): boolean {
    const [was, most] = this.menu ? [this.menuTop, this.menuMost] : [this.top, this.most];
    const to = Math.max(0, Math.min(most, was + dy * this.ch));
    if (to === was) return false;
    if (this.menu) this.menuTop = to;
    else this.top = to;
    return true;
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const now = this.env.now();
    const { w: cw, h: ch, dpr } = s.cell;
    const [W, H] = [cols * cw, rows * ch];
    this.ch = ch;
    const look = paneLook(st, this.id, s.place === 'dock');
    const c = paneInk(st, t, look);
    const border = paneBorder(look.color, st.appearance.bg);
    const k = ui.timersInk(c, border, paneEffectiveBg(look.color, st.appearance.bg), st.timers.style, s.cell, cw / ADVANCE);
    const stamp = `${cw}|${ch}|${dpr}|${c.light}|${k.style}|${k.back}|${border}|${c.lamp}|${c.ink}|${c.label}|${c.track}`;
    const put: Put = (key, state, to, make, cut) => {
      const at = { x: Math.floor(to.x), y: Math.floor(to.y) };
      const p = { x: to.x - at.x, y: to.y - at.y };
      s.sheets.push({ ...this.parts.get(key, `${state}|${p.x.toFixed(2)}|${p.y.toFixed(2)}|${stamp}`, () => make(p)), at, ...(cut ? { cut } : {}) });
    };

    const view = game.timers.view(now);
    const groups = timersModel({ view, settings: st.timers, now, light: c.light, width: Math.max(0, W - 0.6 * cw), charW: ui.letter(k.em) })
      // (Before the character is in the game there is no herblore to start.)
      .filter((g) => g.items.length > 0 || this.env.playing());
    const l = ui.layout(k, groups, st.timers.headers, W);

    // A list that does not fit gives its last row to the count of what is outside.
    let room = H;
    let more: ReturnType<typeof ui.indicator> = null;
    this.most = 0;
    if (l.h > H + 1) {
      this.most = l.h - Math.max(0, H - ch);
      this.top = Math.min(this.top, this.most);
      const outside = (h: number): number => l.items.filter(({ b }) => b.y >= this.top && b.y + b.h > this.top + h + 1).length;
      if (this.top > 0 || outside(H) > 0) {
        room = Math.max(0, H - ch);
        more = ui.indicator(this.top > 0 ? Math.max(1, l.items.filter(({ b }) => b.y < this.top).length) : 0, outside(room));
      }
    } else this.top = 0;
    const up = Math.round(this.top);
    const box: Rect = { x: 0, y: 0, w: W, h: room };
    const seen = (b: Rect): boolean => b.y + b.h > up - 6 && b.y < up + room + 6;
    const spot = (b: Rect, name: string, tip: string, go?: () => void): void => {
      const [a, z] = [Math.max(0, b.y - up), Math.min(room, b.y - up + b.h)];
      if (z > a) s.spot(b.x, a, b.w, z - a, name, tip, go);
    };

    let plus: Rect | null = null;
    for (const q of l.groups) {
      if (q.add) plus = { ...q.add, y: q.add.y - up };
      if (!q.head || !seen(q.head)) continue;
      const { g, head } = q;
      const hot = q.add !== null && (this.menu || s.over === 'add');
      put(`h:${g.group}`, `${g.label}|${g.icon}|${g.color}|${head.w}|${hot}`, { x: head.x, y: head.y - up }, (p) => ui.head(k, p, q, hot), box);
      if (q.add) spot(q.add, 'add', 'Start a herblore', () => this.open(!this.menu));
    }
    for (const q of l.items) {
      if (!seen(q.b)) continue;
      const { t: it, b } = q;
      const name = `i:${it.id}`;
      // (Only what looks otherwise under the pointer is painted for it.)
      const over = !it.remove ? '' : s.over === `${name}:x` ? 'x' : it.remove === 'herb' && s.over === name ? 'row' : '';
      put(name, ui.itemSig(q, over), { x: b.x, y: b.y - up }, (p) => ui.item(k, p, q, over), box);
      spot(b, name, tipText(it.full, it.tip));
      const x = ui.cross(k, it, b);
      if (!x) continue;
      const { herbKey } = it;
      const at = { ...x, x: b.x + x.x, y: b.y + x.y };
      if (it.remove === 'charm') spot(at, `${name}:x`, tipText(it.full, 'Forget this charmie'), () => game.timers.dropCharm(it.id));
      else if (herbKey) spot(at, `${name}:x`, tipText(it.full, 'Stop this herblore'), () => game.timers.removeHerb(herbKey));
    }
    if (more) {
      const { text, up: back } = more;
      put('more', `${text}|${W}`, { x: 0, y: room }, () => ui.more(k, text, W));
      if (back) s.spot(0, room, W, ch, 'more', '', () => {
        this.top = 0;
        this.env.changed(this);
      });
    }
    if (this.menu && plus) this.herbs(s, k, put, view.herbs, plus, W, H, surfaceColors(st.appearance.bg));
    else this.menu = false;
    this.parts.sweep();
    if (timersTimed(groups)) this.env.wake(this, now + 1000 - (now % 1000));
  }

  /** The herblores to start, under the + as far as the pane has room. */
  private herbs(s: Scene, k: ui.TimersInk, put: Put, herbs: readonly HerbEntry[], plus: Rect, W: number, H: number, sf: ReturnType<typeof surfaceColors>): void {
    const { game } = this.env;
    const size = ui.menuSize(k, herbs);
    const w = Math.min(size.w, W);
    const h = Math.min(size.h, H);
    const x = Math.round(Math.max(0, Math.min(plus.x, W - w)));
    const y = Math.round(Math.max(0, Math.min(plus.y + plus.h + 2, H - h)));
    this.menuMost = size.h - h;
    this.menuTop = Math.min(this.menuTop, this.menuMost);
    const all: Rect = { x: 0, y: 0, w: W, h: H };
    const inside: Rect = { x: x + 1, y: y + 1, w: w - 2, h: h - 2 };
    s.spot(0, 0, W, H, 'away', '', () => this.open(false));
    put('m', `${w}|${h}|${sf.bg}${sf.border}`, { x, y }, () => ui.menuCard(k, sf, w, h), all);
    s.spot(x, y, w, h, 'menu', '');
    herbs.forEach((e, i) => {
      const at = { x: x + 5, y: y + 5 + i * size.row - Math.round(this.menuTop) };
      const [a, z] = [Math.max(inside.y, at.y), Math.min(inside.y + inside.h, at.y + size.row)];
      if (z <= a) return;
      const over = !e.active && s.over === `m:${e.key}`;
      put(`m:${e.key}`, `${e.name}|${e.active}|${over}|${w}|${sf.bg}`, at, (p) => ui.menuRow(k, p, sf, e, w - 10, size.row, over), inside);
      s.spot(at.x, a, w - 10, z - a, `m:${e.key}`, '', e.active ? null : () => {
        game.timers.addHerb(e.key);
        this.open(false);
      });
    });
  }

  get listOpen(): boolean {
    return this.menu;
  }
  closeList(): void {
    this.open(false);
  }
  private open(on: boolean): void {
    this.menu = on;
    this.menuTop = 0;
    this.env.changed(this);
  }
}
