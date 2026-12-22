// One session's Statistics (src/chrome/frames/history-stats.tsx), over
// History: allies, achievements, kills and PvPs in tables that sort, XP and
// TP per hour, the way from level to level. The numbers and the lines' paths
// are the web client's own (`buildStats`, `rateSeries`, `sparkPaths`,
// `rulerView`), once for a session.

import { HS_PATH, type RulerView, RULER_LABEL_MIN, SPARK_BUCKETS, SPARK_H, type SparkPaths, rulerView, sparkPaths, statsWhen } from '../../../src/chrome/frames/history-stats';
import {
  DEFAULT_KILL_SORT, DEFAULT_PVP_SORT, type KillSortKey, type PvpSortKey, type StatSort, fmtClock, fmtK, nextStatSort, sortKills, sortPvps,
} from '../../../src/chrome/frames/stats-layout';
import { notFetchedWords } from '../../../src/runs/cloud-hook';
import type { RunLibrary } from '../../../src/runs/library';
import { type StatsModel, buildStats, rateSeries } from '../../../src/runs/stats';
import type { Session } from '../../../src/runs/stitch';
import { eventsOf } from '../stats-runs';
import { LargePage } from './characters-page';
import type { Drawn } from './kit';
import { LK, WELL_IN, rule } from './lantern';
import { type Font, type Rect, Svg, baseline, display, figures, fit, serif, width, wrap } from './svg';
import type { Hot, Ui, View } from './ui';

export interface StatsHost {
  session: Session;
  library(): Promise<RunLibrary | null>;
}
const [TEAL, PK, LEVEL, ACH] = ['#7cc4c8', '#e0915a', '#7fbf7f', '#e3b341'];
const TOP = 2;
const HEAD = 19.5;
const ROW = 31;
const TD = figures(16);
const TH = display(10.5, 0.22);
const SEC = display(11, 0.24);
/** The scroll bar's room at a table's right. */
const GUT = 8;

const right = (s: Svg, x: number, y: number, text: string, f: Font, color: string): Svg => s.text(x, y, text, f, { color, anchor: 'end' });
interface Table {
  id: 'kills' | 'pvps';
  heads: { key: string; label: string }[];
  widths: number[];
  sort: StatSort<string>;
  rows: string[][];
  none: string;
  total: string[] | null;
  by(key: string): void;
}

export class StatsPage extends LargePage<StatsHost> {
  protected override readonly title = 'Statistics';
  private model: StatsModel | null = null;
  private pics: { xp: SparkPaths; tp: SparkPaths; ruler: RulerView | null } | null = null;
  private error: string | null = null;
  private kills: StatSort<KillSortKey> = DEFAULT_KILL_SORT;
  private pvps: StatSort<PvpSortKey> = DEFAULT_PVP_SORT;
  /** Allies, achievements, kills, PvPs: the one the keys scroll. */
  private at = 2;
  private readonly tops = [0, 0, 0, 0];
  /** Each one's height, that of all in it, and its place in the page. */
  private rooms = [0, 1, 2, 3].map(() => ({ show: 0, all: 0, y: 0, h: 0, room: 0 }));
  private asked = false;

  constructor(ui: Ui, c: StatsHost) {
    super(ui, c);
  }
  shown(): void {
    if (this.asked) return;
    this.asked = true;
    void this.read();
  }
  private async read(): Promise<void> {
    const { session: s } = this.c;
    try {
      const lib = await this.c.library();
      if (!lib) throw new Error('the storage could not be opened');
      const got = await lib.ensureLocal(s);
      if (!got.ok) throw new Error(notFetchedWords(got.why));
      const m = buildStats(await eventsOf(lib, s), { character: s.character });
      const [start, end] = [m.startUs ?? 0, m.endUs ?? 0];
      const line = (g: StatsModel['xpGains']): SparkPaths => sparkPaths(m.startUs === null ? new Array<number>(SPARK_BUCKETS).fill(0) : rateSeries(g, start, end, SPARK_BUCKETS));
      this.pics = { xp: line(m.xpGains), tp: line(m.tpGains), ruler: m.ruler ? rulerView(m.ruler) : null };
      this.model = m;
    } catch (e) {
      this.error = `Could not read the session: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.ui.changed();
  }
  protected back(): void {
    this.ui.pop(this);
  }

  // ----------------------------------------------------------------- keys

  key(name: string): void {
    if (name === 'Escape') return this.back();
    if (!this.model) return;
    if (name === 'Tab' || name === 'Shift+Tab') {
      this.at = (this.at + (name === 'Tab' ? 1 : 3)) % 4;
      const r = this.rooms[this.at]!;
      this.reveal(r.y - 8, r.h + 16, r.room);
      return this.ui.changed();
    }
    const r = this.rooms[this.at]!;
    const inner = r.all > r.show + 1;
    const page = Math.max(ROW, (inner ? r.show : r.room) - ROW);
    const by = { ArrowUp: -ROW, ArrowDown: ROW, PageUp: -page, PageDown: page, Home: -1e9, End: 1e9 }[name];
    if (by === undefined) return;
    if (inner) this.roll(this.at, by);
    else this.move(by);
  }
  private roll(i: number, by: number): void {
    const { show, all } = this.rooms[i]!;
    this.tops[i] = Math.max(0, Math.min(all - show, this.tops[i]! + by));
    this.ui.changed();
  }
  private take(i: number): void {
    if (this.at === i) return;
    this.at = i;
    this.ui.changed();
  }
  /** What a section takes of the mouse under its own places. */
  private ground(hots: Hot[], i: number, w: number, h: number): void {
    hots.push({ id: `st-${i}`, rect: { x: 0, y: 0, w, h }, cursor: 'default', press: () => this.take(i), wheel: (n) => {
      this.take(i);
      const { show, all } = this.rooms[i]!;
      if (all > show + 1) this.roll(i, n * 24);
      else this.move(n * 24);
    } });
  }

  // -------------------------------------------------------------- drawing

  protected content(d: Drawn, body: Rect, v: View): number {
    const { model: m, pics } = this;
    const { session } = this.c;
    const one = body.w + 62 <= 760;
    const [x, w] = [body.x + 2, body.w - 4];
    const top = body.y - this.scroll;
    const put = (id: string, r: Rect, state: unknown, make: (s: Svg, hots: Hot[]) => void): void => this.part(d, id, 7, { ...r, y: r.y + top }, body, 6, state, make);

    // Who, how high and when.
    const name = display(one ? 21 : 26, 0.08);
    const lf = display(10.5, 0.24);
    const wf = serif(one ? 15.5 : 17);
    const level = session.level ?? m?.level ?? null;
    const words = level === null ? '' : `LEVEL ${level}`;
    const when = statsWhen(session);
    const stars = session.saved ? session.rating : 0;
    const who = width(name, session.character) + (words ? 12 + width(lf, words) : 0);
    const said = width(wf, when) + (stars ? 24 + stars * 16 : 0);
    const below = who + 18 + said > w;
    const lines = below ? wrap(wf, when, w - (stars ? 24 + stars * 16 : 0)) : [when];
    const hh = 26 + (below ? 6 + lines.length * 22 : 0) + 12;
    put('st-head', { x, y: TOP, w, h: hh + 1 }, [who, words, lines, stars], (s) => {
      const by = baseline(name, 0, 26);
      s.text(0, by, session.character, name, { color: LK.head });
      if (words) s.text(width(name, session.character) + 12, by, words, lf, { color: LK.dim });
      let [lx, ly] = below ? [0, 32 + baseline(wf, 0, 22)] : [who + 18, by];
      lines.forEach((l, i) => s.text(lx, ly + i * 22, l, wf, { color: LK.dim }));
      ly += (lines.length - 1) * 22;
      lx += width(wf, lines.at(-1)!);
      if (stars) s.text(lx, ly, ' ·', wf, { color: LK.dim });
      for (let i = 0; i < stars; i++) star(s, lx + 20 + i * 15.7, ly - 5, 6.2);
      rule(s, 0, hh, w);
    });
    let y = TOP + hh + 1 + 14;
    if (!m || !pics) {
      const f = serif(19);
      const text = wrap(f, this.error ?? 'Loading…', w - 32, true);
      put('st-note', { x, y, w, h: 80 + text.length * 27 }, text, (s) => text.forEach((l, i) => s.text(w / 2, baseline(f, 40 + i * 26.6, 26.6), l, f, { color: this.error ? LK.danger : LK.dim, anchor: 'middle' })));
      return y + 80 + text.length * 27;
    }

    const cw = one ? w : (w - 34) / 2;
    const gap = one ? 18 : 22;
    const most = one ? Infinity : 96;
    /** Two parts side by side, or one under the other. */
    const pair = (a: { h: number; draw(r: Rect): void }, b: { h: number; draw(r: Rect): void }): void => {
      a.draw({ x, y, w: cw, h: a.h });
      if (one) y += a.h + gap;
      b.draw({ x: one ? x : x + cw + 34, y, w: cw, h: b.h });
      y += (one ? b.h : Math.max(a.h, b.h)) + gap;
    };
    const small = (i: number, title: string, all: number, key: unknown, inside: (s: Svg) => void): { h: number; draw(r: Rect): void } => {
      const show = Math.min(most, all);
      return { h: 21 + show, draw: (r) => {
        this.fits(i, r, show, all, body.h);
        put(`st-sec-${i}`, r, [key, this.at === i, this.tops[i]], (s, hots) => {
          this.ground(hots, i, r.w, r.h);
          s.text(0, baseline(SEC, 0, 11), title.toUpperCase(), SEC, { color: this.at === i ? LK.accent : LK.dim });
          s.clip({ x: -2, y: 21, w: r.w + 4, h: show }, () => s.group(`transform="translate(0 ${21 - this.tops[i]!})"`, () => inside(s)));
          this.bar(s, r.w, 21, i);
        });
      } };
    };
    const none = serif(16);
    const af: Font = { ...serif(16.5, false), bold: true };
    const names: { x: number; y: number; name: string }[] = [];
    let [ax, ay] = [0, 0];
    for (const a of m.allies) {
      const wide = 12 + width(af, a);
      if (ax && ax + wide > cw - GUT) [ax, ay] = [0, ay + 30.75];
      names.push({ x: ax, y: ay, name: a });
      ax += wide + 22;
    }
    const mf = figures(16.5);
    pair(
      small(0, 'Allies', names.length ? ay + 24.75 : 22.4, m.allies, (s) => {
        for (const a of names) {
          const by = baseline(af, a.y, 24.75);
          s.raw(`<path d="M${a.x + 3} ${(by - 8.5).toFixed(2)}l2.7 4.2-2.7 4.2-2.7-4.2z" fill="${TEAL}"/>`);
          s.text(a.x + 12, by, a.name, af, { color: LK.text });
        }
        if (!names.length) s.text(0, baseline(none, 0, 22.4), 'Played alone.', none, { color: LK.faint });
      }),
      small(1, 'Achievements', m.milestones.length ? m.milestones.length * 26.4 : 22.4, m.milestones.length, (s) => {
        m.milestones.forEach((q, i) => {
          const at = i * 26.4;
          const clock = fmtClock(q.us - (m.startUs ?? q.us));
          const tf = figures(14);
          s.drawing(0, at + 5.7, 15, 24, `<path d="${q.kind === 'level' ? HS_PATH.level : HS_PATH.achievement}"/>`, q.kind === 'level' ? LEVEL : ACH, 1.8);
          s.text(25, baseline(mf, at, 26.4), fit(mf, q.text.slice(2), cw - GUT - 39 - width(tf, clock)), mf, { color: LK.text });
          right(s, cw - GUT - 4, baseline(tf, at + 6.2, 14), clock, tf, LK.faint);
        });
        if (!m.milestones.length) s.text(0, baseline(none, 0, 22.4), 'None this session.', none, { color: LK.faint });
      }),
    );

    const high = one ? Infinity : Math.max(190, v.h - 650);
    const kills: Table = {
      id: 'kills', heads: [{ key: 'name', label: 'Kills' }, { key: 'n', label: 'N' }, { key: 'xpPer', label: 'XP/N' }, { key: 'xpTotal', label: 'XP tot' }], widths: one ? [30, 48, 70] : [44, 64, 76],
      sort: this.kills, rows: sortKills(m.kills, this.kills).map((k) => [k.name, String(k.n), fmtK(k.xpPer), fmtK(k.xpTotal)]), none: 'No kills.',
      total: m.killTotal.n > 0 ? ['Total', String(m.killTotal.n), '', fmtK(m.killTotal.xp)] : null,
      by: (key) => void (this.kills = nextStatSort(this.kills, key as KillSortKey)),
    };
    const pvps: Table = {
      id: 'pvps', heads: [{ key: 'name', label: 'PvPs' }, { key: 'n', label: 'N' }, { key: 'xp', label: 'XP' }], widths: one ? [30, 70] : [44, 76],
      sort: this.pvps, rows: sortPvps(m.pvps, this.pvps).map((p) => [p.label, String(p.n), fmtK(p.xp)]), none: 'No PvP this session.',
      total: m.pvpTotal.n > 0 ? ['Total', String(m.pvpTotal.n), fmtK(m.pvpTotal.xp)] : null,
      by: (key) => void (this.pvps = nextStatSort(this.pvps, key as PvpSortKey)),
    };
    const table = (i: number, t: Table): { h: number; draw(r: Rect): void } => {
      const all = Math.max(1, t.rows.length) * ROW;
      const show = Math.min(high, all);
      return { h: HEAD + show + (t.total ? ROW : 0), draw: (r) => {
        this.fits(i, r, show, all, body.h);
        put(`st-sec-${i}`, r, [t.sort, this.at === i, this.tops[i], one], (s, hots) => this.table(s, hots, i, t, r.w, show, one));
      } };
    };
    pair(table(2, kills), table(3, pvps));
    const chart = (id: string, title: string, p: SparkPaths, color: string): { h: number; draw(r: Rect): void } => ({ h: 112, draw: (r) => put(`st-${id}`, r, 0, (s) => spark(s, r.w, title, p, color, fmtClock(m.durationUs))) });
    pair(chart('xp', 'XP per hour', pics.xp, LK.gold), chart('tp', 'TP per hour', pics.tp, TEAL));
    const { ruler } = pics;
    put('st-ruler', { x, y, w, h: 86 }, 0, (s) => {
      s.text(0, baseline(SEC, 0, 11), 'EXPERIENCE', SEC, { color: LK.dim });
      if (ruler) way(s, w, 21, ruler);
      else s.text(w / 2, baseline(serif(17), 35, 23.8), 'No XP data.', serif(17), { color: LK.dim, anchor: 'middle' });
    });
    return y + 86;
  }

  private fits(i: number, r: Rect, show: number, all: number, room: number): void {
    this.rooms[i] = { show, all, y: r.y, h: r.h, room };
    this.tops[i] = Math.max(0, Math.min(all - show, this.tops[i]!));
  }
  /** The scroll bar of a part whose rows begin at `y`. */
  private bar(s: Svg, w: number, y: number, i: number): void {
    const { show, all } = this.rooms[i]!;
    if (all <= show + 1) return;
    const h = Math.max(24, (show * show) / all);
    s.box({ x: w - 5, y: y + ((show - h) * this.tops[i]!) / (all - show), w: 5, h }, { r: 2.5, fill: ['rgba(255,214,160,.22)'] });
  }

  private table(s: Svg, hots: Hot[], i: number, t: Table, w: number, show: number, one: boolean): void {
    const gap = one ? 8 : 12;
    const end = w - 2 - (one ? 0 : GUT);
    // Each number's right end; the name has what is left.
    const ends = t.widths.map((_, k) => end - t.widths.slice(k + 1).reduce((a, q) => a + q + gap, 0));
    const room = ends[0]! - t.widths[0]! - gap - 2;
    this.ground(hots, i, w, HEAD + show + ROW);
    t.heads.forEach((h, k) => {
      const id = `st-${t.id}-${h.key}`;
      const on = t.sort.key === h.key;
      const text = h.label.toUpperCase();
      const wide = width(TH, text) + (on ? 11 : 0);
      const x = k ? ends[k - 1]! - wide : 2;
      const color = !k && this.at === i ? LK.accent : on || this.ui.hot === id ? LK.text : LK.dim;
      s.text(x, baseline(TH, 0, 10.5), text, TH, { color });
      if (on) s.raw(`<path d="M${(x + wide - 8).toFixed(1)} ${t.sort.dir < 0 ? 3 : 8.5}h7l-3.5 ${t.sort.dir < 0 ? 5.5 : -5.5}z" fill="${color}"/>`);
      const [a, z] = k ? [ends[k - 1]! - Math.max(wide, t.widths[k - 1]!), ends[k - 1]!] : [2, 2 + room];
      hots.push({ id, rect: { x: a, y: 0, w: z - a, h: HEAD - 1 }, press: () => {
        t.by(h.key);
        this.at = i;
        this.tops[i] = 0;
        this.ui.changed();
      } });
    });
    rule(s, 0, HEAD - 1, w);
    const top = this.tops[i]!;
    const cells = (y: number, r: string[], f: Font, color: string): void => {
      const by = baseline(f, y + 5, 20);
      const lead = t.id === 'pvps' && f === TD ? 22 : 0;
      if (lead) s.drawing(2, y + 7.5, 14, 24, `<path d="${HS_PATH.pkill}"/>`, PK, 1.8);
      s.text(2 + lead, by, fit(f, r[0]!, room - lead), f, { color });
      r.slice(1).forEach((q, k) => q && right(s, ends[k]!, by, q, TD, color));
    };
    s.clip({ x: 0, y: HEAD, w, h: show }, () => {
      const [from, to] = [Math.floor(top / ROW), Math.ceil((top + show) / ROW)];
      t.rows.slice(from, to).forEach((r, k) => {
        const y = HEAD + (from + k) * ROW - top;
        cells(y, r, TD, LK.text);
        if (from + k < t.rows.length - 1) s.group('opacity=".5"', () => void rule(s, 0, y + ROW - 1, w - (one ? 0 : GUT)));
      });
      if (!t.rows.length) s.text(2, baseline(serif(16), HEAD + 4, 22.4), t.none, serif(16), { color: LK.faint });
    });
    this.bar(s, w, HEAD, i);
    if (!t.total) return;
    rule(s, 0, HEAD + show, w);
    cells(HEAD + show + 1, t.total, { ...serif(16, false), bold: true }, LK.head);
  }
}

function star(s: Svg, x: number, y: number, r: number): void {
  const at = (i: number): string => {
    const [a, q] = [(Math.PI * i) / 5 - Math.PI / 2, i % 2 ? r * 0.4 : r];
    return `${(x + q * Math.cos(a)).toFixed(2)} ${(y + q * Math.sin(a)).toFixed(2)}`;
  };
  s.raw(`<path d="M${Array.from({ length: 10 }, (_, i) => at(i)).join('L')}z" fill="${LK.gold}"/>`);
}

function spark(s: Svg, w: number, title: string, p: SparkPaths, color: string, end: string): void {
  const f = figures(13);
  s.text(0, baseline(SEC, 0, 11), title.toUpperCase(), SEC, { color: LK.dim });
  const says = [fmtK(p.max), fmtK(p.max / 2), '0'];
  const x = Math.max(...says.map((t) => width(f, t))) + 8;
  says.forEach((t, i) => right(s, x - 8, baseline(f, 21 + i * 30.5, 13), t, f, LK.faint));
  const wide = w - x - 1;
  // (The web stretches the drawing and not the line's breadth, which the painter cannot.)
  const to = (d: string): string => d.replace(/([\d.]+) ([\d.]+)/g, (_, px: string, py: string) => `${(x + 1 + (+px * wide) / p.w).toFixed(2)} ${(21 + (+py * 73) / SPARK_H).toFixed(2)}`);
  s.raw(`<path d="${to(p.area)}" fill="${color}" fill-opacity=".16"/><path d="${to(p.line)}" fill="none" stroke="${color}" stroke-width="1.4" stroke-linejoin="round"/>`);
  s.raw(`<rect x="${x}" y="21" width="1" height="74" fill="${LK.rule}"/><rect x="${x}" y="94" width="${wide + 1}" height="1" fill="${LK.rule}"/>`);
  s.text(x, baseline(f, 99, 13), '00:00', f, { color: LK.faint });
  right(s, w, baseline(f, 99, 13), end, f, LK.faint);
}

/** The XP ruler: from the level it began in to the next, and what was gained. */
function way(s: Svg, w: number, y: number, v: RulerView): void {
  const f = figures(15);
  const [a, b] = [(v.a / 100) * w, (v.b / 100) * w];
  const color = v.loss ? LK.danger : LK.accent;
  const wide = width(f, v.label) + 20;
  let mid = (a + b) / 2;
  if (v.b - v.a < RULER_LABEL_MIN) mid = Math.max(wide / 2, Math.min(w - wide / 2, mid));
  else {
    s.raw(`<rect x="${a.toFixed(2)}" y="${y}" width="1" height="20" fill="${color}"/><rect x="${(b - 1).toFixed(2)}" y="${y}" width="1" height="20" fill="${color}"/>`);
    const sides: [number, number, number][] = [[a, mid - wide / 2, 90], [mid + wide / 2, b, 270]];
    for (const [p, q, deg] of sides) if (q > p) s.box({ x: p, y: y + 9, w: q - p, h: 1 }, { fill: [{ deg, stops: [[0, color], [0.6, 'rgba(233,196,124,.4)'], [1, 'rgba(233,196,124,.4)']] }] });
  }
  s.box({ x: mid - wide / 2, y, w: wide, h: 20 }, { r: 3, fill: ['#1a1612'] });
  s.text(mid, baseline(f, y, 20), v.label, f, { color, anchor: 'middle' });
  const track = { x: 0, y: y + 26, w, h: 12 };
  s.box(track, { r: 5, fill: ['rgba(6,5,4,.42)'], border: 'rgba(255,214,160,.12)', shadow: WELL_IN });
  const stops: [number, string][] = v.loss ? [[0, '#f0a090'], [0.55, '#b84a36'], [1, '#7a2a1c']] : [[0, '#f5d896'], [0.55, '#c9973f'], [1, '#8a6326']];
  s.box({ x: a, y: track.y + 2, w: Math.max(3, b - a), h: 8 }, { r: 4, fill: [{ deg: 180, stops }], shadow: [{ blur: 10, color: v.loss ? 'rgba(230,100,80,.35)' : 'rgba(233,180,90,.35)' }] });
  const lf = display(12, 0.12);
  v.marks.forEach((m, i) => {
    const at = (m.at / 100) * w;
    s.raw(`<rect x="${Math.min(w - 1, at).toFixed(2)}" y="${track.y - 3}" width="1" height="18" fill="${LK.text}" fill-opacity=".4"/>`);
    const last = i === v.marks.length - 1 && i > 0;
    s.text(at, baseline(lf, track.y + 18, 12), String(m.level), lf, { color: LK.dim, anchor: i === 0 ? 'start' : last ? 'end' : 'middle' });
  });
}
