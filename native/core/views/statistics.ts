// The Statistics pane as the web's (src/chrome/stats-pane.ts): the run being
// played, kill by kill. Its numbers are the web client's own (stats-feed.ts,
// stats-pane-model.ts, src/runs); this only lays them out. It reads the run
// while it is shown, and at most once a second.

import { StatsFeed, type StatsFeedState } from '../../../src/chrome/stats-feed';
import { type KillEntry, barScale, extendsKills, fmtAge, fmtRunClock, raterOf, tilesOf } from '../../../src/chrome/stats-pane-model';
import { fmtK } from '../../../src/chrome/frames/stats-layout';
import { xpToNextLevel } from '../../../src/gmcp/levels';
import { PANE_LABELS } from '../../../src/layout/types';
import type { PaneTheme } from '../../../src/panes/pane-theme';
import { type KillRater, ratingOf } from '../../../src/runs/kill-rating';
import type { LiveRuns } from '../../../src/runs/live';
import { paneLook } from '../../../src/settings/types';
import { paneEffectiveBg } from '../../../src/theme/color';
import type { Pane } from '../cockpit';
import type { Scene } from '../scene';
import { Parts } from '../sheets';
import { paneInk } from '../ui/pane';
import type { Rect, Svg } from '../ui/svg';
import * as ui from '../ui/statistics';
import type { PaneEnv } from './builtin';

/** Hack's advance, em. */
const ADVANCE = 0.60205;
/** Px from the end of the list that still follow it. */
const PIN = 4;
/** The rows' ages are written again this often. */
const AGES_US = 60e6;
/** The bars' scale is another one when it has moved this much. */
const STEP = 0.03;

export interface StatisticsEnv extends PaneEnv {
  runs: LiveRuns;
  /** What is kept of the run's chain is looked up again. */
  forget(): void;
  tip(text: string): void;
  copy(text: string): void;
}

export class StatisticsView implements Pane {
  readonly id = 'statistics';
  private readonly parts = new Parts();
  private readonly feed: StatsFeed;
  private st: StatsFeedState;
  private kills: readonly KillEntry[] = [];
  private rater: KillRater = raterOf([]);
  private scale = 1;
  private tiles = ['—', '—', '—'];
  private ageRef = 0;
  /** Px from the end of the list, and the kills that came while it was elsewhere. */
  private below = 0;
  private unseen = 0;
  /** Where the rows are, for the mouse. */
  private at = { cw: 10, ch: 18, x: 0, y: 0, w: 0, h: 0, row: 1, top: 0 };
  /** Rows marked to copy. */
  private marked: { a: number; b: number } | null = null;

  constructor(private readonly env: StatisticsEnv) {
    this.feed = new StatsFeed({ runs: env.runs, replay: () => env.still === true });
    this.st = this.feed.state;
    this.feed.subscribe((s) => this.apply(s));
  }
  title = (): string => PANE_LABELS.statistics;

  /** News of the character: drawn again only for what is shown of it. */
  settle(): void {
    const { char } = this.env.game;
    const { name, level } = char.view();
    const is = `${name}|${level}|${char.vitals.get('xp')}`;
    if (is !== this.told) this.env.changed(this);
    this.told = is;
  }
  private told = '';

  onSize(cols: number, rows: number): void {
    const shown = cols > 0 && rows > 0;
    if (shown) this.env.forget();
    this.feed.setShown(shown);
  }

  private apply(s: StatsFeedState): void {
    this.st = s;
    const next = s.kills;
    if (next !== this.kills) {
      if (extendsKills(this.kills, next)) {
        const added = next.length - this.kills.length;
        if (this.below > PIN) {
          this.below += added * this.at.row;
          this.unseen += added;
        }
      } else {
        this.below = this.unseen = 0;
        this.marked = null;
      }
      this.kills = next;
      this.rater = raterOf(next);
      const scale = barScale(this.rater.median, next);
      if (!(Math.abs(scale - this.scale) <= this.scale * STEP)) this.scale = scale;
    }
    const m = s.model;
    if (m) {
      this.ageRef = s.live ? this.feed.nowUs() : (m.endUs ?? 0);
      const t = tilesOf(next, this.rater.median, m, m.durationUs);
      this.tiles = [t.avg, t.median, t.xpPerHour];
    } else this.tiles = ['—', '—', '—'];
    this.env.changed(this);
  }

  // ------------------------------------------------------------------ mouse

  /** Kills in the list: all but the card's. */
  private get rows(): number {
    return Math.max(0, this.kills.length - 1);
  }
  onWheel(_dx: number, dy: number): boolean {
    const most = Math.max(0, this.rows * this.at.row - this.at.h);
    const to = Math.max(0, Math.min(most, this.below - dy * this.at.ch));
    if (to === this.below) return false;
    this.below = to;
    if (to <= PIN) this.unseen = 0;
    return true;
  }
  private rowAt(x: number, y: number, near = false): number | null {
    const { at } = this;
    const [px, py] = [x * at.cw - at.x, y * at.ch - at.y];
    if (!near && (px < 0 || px >= at.w || py < 0 || py >= at.h)) return null;
    const i = Math.floor((Math.max(0, Math.min(at.h - 1, py)) + at.top) / at.row);
    return i < this.rows ? i : near && this.rows ? this.rows - 1 : null;
  }
  cursorAt(x: number, y: number): string | null {
    return this.rowAt(x, y) === null ? null : 'text';
  }
  onMouse(what: 'move' | 'down' | 'drag' | 'up' | 'leave', x: number, y: number): boolean {
    if (what === 'leave') return false;
    if (what === 'move') {
      const i = this.rowAt(x, y);
      this.env.tip(i === null ? '' : this.kills[i]!.name);
      return false;
    }
    if (what === 'down') {
      const i = this.rowAt(x, y);
      if (this.marked) this.env.changed(this);
      this.marked = null;
      if (i === null) return false;
      this.press = i;
      return true;
    }
    const over = y * this.at.ch < this.at.y ? -1 : y * this.at.ch >= this.at.y + this.at.h ? 1 : 0;
    if (over && what === 'drag') this.onWheel(0, over);
    const b = this.rowAt(x, y, true);
    // (A press alone marks nothing.)
    if (b !== null && (this.marked || b !== this.press)) this.marked = { a: this.press, b };
    if (what === 'up' && this.marked) {
      const [from, to] = [Math.min(this.marked.a, this.marked.b), Math.max(this.marked.a, this.marked.b)];
      this.env.copy(this.kills.slice(from, to + 1).map((k) => `${this.age(k)}\t${k.name}\t${fmtK(k.xp)}`).join('\n'));
    }
    this.env.changed(this);
    return true;
  }
  private press = 0;
  private age = (k: KillEntry): string => fmtAge(this.ageRef - k.us);

  // ---------------------------------------------------------------- drawing

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    const { game, settings } = this.env;
    const st = settings.get();
    const { w: cw, h: ch, dpr } = s.cell;
    const [W, H] = [cols * cw, rows * ch];
    const look = paneLook(st, this.id, s.place === 'dock');
    const fill = paneEffectiveBg(look.color, st.appearance.bg);
    const c = paneInk(st, t, look);
    const k = ui.statsInk(c, fill, dpr, cw / ADVANCE);
    const stamp = `${cw}|${ch}|${dpr}|${c.light}|${c.clear}|${fill}|${c.lamp}|${c.lo}|${c.ink}|${c.label}|${c.track}`;
    const put = (key: string, state: string, to: ui.Corner, make: (p: ui.Corner) => Svg, clip?: Rect): void => {
      const at = { x: Math.floor(to.x), y: Math.floor(to.y) };
      const p = { x: to.x - at.x, y: to.y - at.y };
      s.sheets.push({ ...this.parts.get(key, `${state}|${p.x.toFixed(2)}|${p.y.toFixed(2)}|${stamp}`, () => make(p)), at, ...(clip ? { cut: clip } : {}) });
    };

    const last = this.kills.at(-1) ?? null;
    const l = ui.layout(k, W, H, !last?.pk);
    const { list } = l;

    // The header: the run's character, else the one that is played.
    const { model: m, noRun, ended, live, rating } = this.st;
    const who = game.char.view();
    const level = m?.level ?? who.level;
    const now = this.feed.nowUs();
    const ran = !m || m.startUs === null ? null : live ? Math.max(now, m.endUs ?? 0) - m.startUs : m.durationUs;
    const h: ui.Head = {
      name: m?.character ?? who.name ?? '—', level: level !== null ? `L${level}` : '', none: noRun, clock: noRun ? 'no run yet' : ran === null ? '' : fmtRunClock(ran),
      ended: ended && !noRun, stars: m ? rating : 0, allies: m?.allies.length ? `with ${m.allies.join(', ')}` : '',
    };
    const places = ui.headPlaces(k, h);
    put('head', JSON.stringify([{ ...h, clock: '' }, places.after, l.top.w]), l.top, (p) => ui.head(k, p, h, l.top.w));
    if (h.clock) put('clock', `${h.clock}|${h.none}`, { x: l.top.x + places.clock, y: l.top.y }, (p) => ui.clock(k, p, h), { ...l.top, y: 0, h: l.top.y + l.top.h + 4 });

    const xp = game.char.vitals.get('xp');
    const tnl = typeof xp === 'number' && Number.isFinite(xp) ? xpToNextLevel(xp) : null;
    const values = [...this.tiles, tnl !== null ? fmtK(tnl) : '—'];
    l.tiles.forEach((b, i) => put(`t${i}`, `${values[i]}|${b.w}`, b, (p) => ui.tile(k, p, b, ['Avg / kill', 'Median', 'XP / h', 'TNL'][i]!, values[i]!)));
    if (l.section) put('section', `${this.kills.length}|${l.section.w}`, l.section, (p) => ui.section(k, p, list.w, String(this.kills.length)));

    // The kills before the last, the newest lowest.
    const n = this.rows;
    if (l.row !== this.at.row) this.below *= l.row / this.at.row;
    const box: Rect = { x: list.x, y: Math.ceil(list.y), w: list.w, h: Math.floor(list.h) };
    this.below = Math.max(0, Math.min(this.below, n * l.row - box.h));
    const top = Math.round(Math.max(0, n * l.row - box.h - this.below));
    this.at = { cw, ch, x: box.x, y: box.y, w: box.w, h: box.h, row: l.row, top };
    const { median } = this.rater;
    if (live && now - this.ageRef >= AGES_US) this.ageRef = now;
    const [from, to] = this.marked ? [Math.min(this.marked.a, this.marked.b), Math.max(this.marked.a, this.marked.b)] : [-1, -2];
    for (let i = Math.floor(top / l.row); i < Math.min(n, Math.ceil((top + box.h) / l.row)); i++) {
      const e = this.kills[i]!;
      const r: ui.Row = {
        name: e.name, age: this.age(e), xp: fmtK(e.xp), fill: Math.round(Math.max(0, Math.min(1, e.xp / this.scale)) * 200) / 200,
        tone: e.pk ? 'pk' : median !== null && median > 0 ? ratingOf(e.xp / median) : null, alt: i % 2 === 1, newest: i === n - 1, marked: i >= from && i <= to,
      };
      put(`r${i}`, `${JSON.stringify(r)}|${box.w}|${l.row}|${l.narrow}`, { x: box.x, y: box.y + i * l.row - top }, () => ui.row(k, r, box.w, l.row, l.narrow), box);
    }
    if (n && median !== null) {
      const [x, w] = ui.columns(k, box.w, l.narrow).bar;
      const high = Math.min(box.h, n * l.row - top);
      put('median', `${high}`, { x: Math.round(box.x + x + w / 3), y: box.y }, () => ui.median(k, high), box);
    }

    const shown: ui.Last | null = last && { name: last.name, xp: fmtK(last.xp), pk: last.pk, rated: last.pk ? null : this.rater.rate(last.xp) };
    put('card', `${JSON.stringify(shown)}|${l.card.w}|${l.card.h}`, l.card, (p) => ui.card(k, p, l.card, shown, l.short));
    if (this.unseen > 0) {
      const text = `↓ ${this.unseen} new`;
      const size = ui.moreSize(k, text);
      const at = { x: Math.round(box.x + (box.w - size.w) / 2), y: Math.round(box.y + box.h - size.h - 0.4 * k.e) };
      put('more', `${text}|${s.over === 'more'}`, at, () => ui.more(k, text, s.over === 'more'));
      s.spot(at.x, at.y, size.w, size.h, 'more', '', () => {
        this.below = this.unseen = 0;
        this.env.changed(this);
      });
    }
    this.parts.sweep();
    if (live && m?.startUs != null) this.env.wake(this, Date.now() + (1e6 - ((now - m.startUs) % 1e6)) / 1000 + 1);
  }
}
