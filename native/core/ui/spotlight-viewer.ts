// A Spotlights reel, played (src/chrome/frames/spotlights-viewer.tsx, its
// css; src/player/spotlight-mode.ts): each spotlight's seconds of game text,
// one after the other, with a rule that drains to the moment, a track of the
// moments, and Display. The window draws the text on the stage it is given,
// as for the Run log (run-log-page.ts); no pane is shown.
//
// Not as the web's: it neither grows out of its card nor shrinks back.

import { SPEEDS } from '../../../src/player/engine';
import { KIND_COLOR, LETTER_KIND, PLAYER_ICON } from '../../../src/player/icons';
import { type Reel, countdownLeft, navTarget, reelMarks, spotAt, spotMoments, spotStarts } from '../../../src/player/spotlight-reel';
import { type PlacedMark, fmtClock, fmtSpeed } from '../../../src/player/strip';
import type { Timeline } from '../../../src/player/timeline';
import { SKIP_MS } from '../../../src/player/view';
import { VIEWER_FONTS, VIEWER_THEMES, viewerLabel } from '../../../src/player/viewer';
import { KIND_LABEL } from '../../../src/share/spotlights';
import type { Player } from '../player';
import { webMono } from './bar';
import { type Drawn, PageParts, nothing, seg } from './kit';
import { type Button, GLASS_HOT, LK, WELL_IN, backButton, button, buttonWidth, iconButton } from './lantern';
import type { RunLogHost } from './run-log-page';
import { kindIcon } from './spotlights-page';
import type { Scenery } from './start';
import { type Rect, Svg, baseline, display, fit, serif, width } from './svg';
import type { Hot, Page, Ui, View } from './ui';

/** Marks nearer each other than this are one, px. */
const NEAR = 20;
/** The rule and the playhead go in steps, as the web's do. */
const STEP_MS = 50;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (us: number): string => {
  const d = new Date(us / 1000);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const PLATE = { r: 4, border: 'rgba(255,214,160,.16)', fill: ['rgba(16,12,10,.96)'], shadow: [{ y: 6, blur: 18, color: 'rgba(0,0,0,.6)' }] };
const GLASS = [{ deg: 180, stops: [[0, 'rgba(255,232,200,.13)'], [0.48, 'rgba(255,220,180,.04)'], [0.52, 'rgba(255,210,160,.02)'], [1, 'rgba(255,200,150,.06)']] as [number, string][] }];

export class SpotlightViewer implements Page {
  private readonly parts = new PageParts();
  private readonly off: () => void;
  private readonly timer: ReturnType<typeof setInterval>;
  private readonly starts: number[];
  private readonly moments: number[];
  private readonly marks: PlacedMark[];
  private well: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private staged = '';
  private seen = '';
  private rough = '';
  /** Display is open; its row, for the keys. */
  private display: { row: 0 | 1 } | null = null;
  private drag: number | null = null;
  private hint: { x: number; ms: number } | null = null;
  private tip: number | null = null;
  /** The window was not in full screen before. */
  private mine = false;
  private gone = false;

  constructor(private readonly ui: Ui, private readonly scenery: Scenery, readonly player: Player, timeline: Timeline, private readonly reel: Reel, start: number, private readonly h: RunLogHost, private readonly left: (at: number) => void) {
    this.starts = spotStarts(timeline);
    this.moments = spotMoments(timeline, reel.spots);
    this.marks = reelMarks(timeline, reel.spots);
    const { engine } = player;
    this.off = engine.subscribe(() => this.told(false));
    this.timer = setInterval(() => this.told(true), STEP_MS);
    player.changed = () => this.ui.changed();
    this.place(ui.view);
    const t = this.starts[Math.max(0, Math.min(reel.spots.length - 1, start))] ?? 0;
    if (t > 0) engine.seek(t);
    engine.play();
  }

  /** Back to the wall, or the app's end. */
  leave(): void {
    if (this.gone) return;
    this.gone = true;
    const at = this.index;
    this.off();
    clearInterval(this.timer);
    if (this.mine) this.h.fullscreen();
    this.left(at);
    this.player.dispose();
    this.h.stage(null);
    this.ui.pop(this);
    this.h.closed();
  }
  // (From the window, for the Run log's cursor line and its controls that hide.)
  marked(): void {}
  stir(): void {}

  // ------------------------------------------------------------- the engine

  private get index(): number {
    return spotAt(this.starts, this.player.engine.position);
  }
  private get ended(): boolean {
    const e = this.player.engine;
    return e.atEnd && !e.playing;
  }
  /** Something may have changed; `fine`: what moves all the time too. */
  private told(fine: boolean): void {
    if (this.gone) return;
    const e = this.player.engine;
    const rough = JSON.stringify([this.index, e.playing, e.speed, Math.floor(e.position / 1000), this.ended]);
    const seen = fine ? JSON.stringify([this.headX(), this.drain()]) : this.seen;
    if (rough === this.rough && seen === this.seen) return;
    [this.rough, this.seen] = [rough, seen];
    this.ui.changed();
  }
  private go(dir: -1 | 1): void {
    const e = this.player.engine;
    const t = navTarget(this.starts, e.position, dir);
    if (t === null) return;
    const { atEnd } = e;
    e.seek(t);
    if (atEnd) e.play();
  }
  private seek(ms: number): void {
    const e = this.player.engine;
    e.seek(Math.max(0, Math.min(e.duration, ms)));
    this.ui.changed();
  }
  private again(): void {
    const e = this.player.engine;
    e.seek(0);
    if (!e.playing) e.play();
  }
  private speed(by: 1 | -1): void {
    const e = this.player.engine;
    const v = SPEEDS[SPEEDS.indexOf(e.speed) + by];
    if (v) e.setSpeed(v);
  }
  private full(): void {
    this.mine = !this.h.isFull();
    this.h.fullscreen();
  }
  private show(row: 0 | 1 | null): void {
    this.display = row === null ? null : { row };
    this.ui.changed();
  }
  outside(): void {
    if (this.display) this.show(null);
  }

  key(name: string, text: string): void {
    this.ui.changed();
    const k = text.toLowerCase();
    if (k === 'd') return this.show(this.display ? null : 0);
    const { display: open } = this;
    if (open) {
      if (name === 'Escape') return this.show(null);
      if (name === 'ArrowUp' || name === 'ArrowDown') return this.show(name === 'ArrowUp' ? 0 : 1);
      if (name === 'ArrowLeft' || name === 'ArrowRight') {
        const { controls: c } = this.player;
        const next = <T>(l: readonly T[], cur: T): T => l[Math.max(0, Math.min(l.length - 1, l.indexOf(cur) + (name === 'ArrowLeft' ? -1 : 1)))]!;
        return open.row === 0 ? c.setFont(next(VIEWER_FONTS, c.font())) : c.setTheme(next(VIEWER_THEMES, c.theme()));
      }
    }
    if (name === 'Escape') return this.leave();
    if (name === 'F11') return this.full();
    if (k === 'p' && this.ended) return this.again();
    if (text === ' ') return this.player.engine.toggle();
    if (name === 'ArrowLeft') return this.go(-1);
    if (name === 'ArrowRight') return this.go(1);
    if (name === 'Shift+ArrowLeft' || name === 'Shift+ArrowRight') return this.seek(this.player.engine.position + (name === 'Shift+ArrowLeft' ? -SKIP_MS : SKIP_MS));
    if (name === 'Home') return this.seek(0);
    const speed = /^[1-6]$/.test(text) ? SPEEDS[Number(text) - 1] : undefined;
    if (speed) this.player.engine.setSpeed(speed);
  }

  // ---------------------------------------------------------------- drawing

  private box = { x: 0, y: 0, w: 0, h: 0 };
  /** What stands over the well is this high, and under it. */
  private static readonly HEAD = 119;
  private static readonly FOOT = 46 + 42 + 19;

  private place(v: View): void {
    const m = Math.round(Math.max(12, Math.min(28, v.w * 0.019)));
    const b = (this.box = { x: m, y: m, w: Math.round(v.w - 2 * m), h: Math.round(v.h - 2 * m) });
    const top = b.y + 53 + SpotlightViewer.HEAD;
    const w = (this.well = { x: b.x + 31, y: top, w: b.w - 62, h: Math.max(60, b.y + b.h - SpotlightViewer.FOOT - top) });
    // (Inside its line, and as far in as the web's.)
    const s = { x: w.x + 17, y: w.y + 9, w: Math.max(1, w.w - 24), h: Math.max(1, w.h - 16) };
    this.player.room(s.w, s.h, v.dpr);
    const to = { inset: [s.x, s.y, v.w - s.x - s.w, v.h - s.y - s.h] as [number, number, number, number], band: 0 };
    const key = JSON.stringify(to);
    if (key !== this.staged) this.h.stage(to);
    this.staged = key;
  }
  private get track(): Rect {
    const { well: w } = this;
    return { x: w.x + 8, y: w.y + w.h + 6, w: w.w - 16, h: 40 };
  }
  private headX(): number {
    const e = this.player.engine;
    return e.duration > 0 ? Math.round(Math.max(0, Math.min(1, (this.drag ?? e.position) / e.duration)) * this.track.w) : 0;
  }
  /** How long the rule to the moment still is, px, on both sides alike. */
  private drain(): number {
    const [i, w] = [this.index, this.well.w - 8];
    return 2 * Math.round((countdownLeft(this.starts[i] ?? 0, this.moments[i] ?? 0, this.player.engine.position) * w) / 2);
  }

  draw(v: View): Drawn {
    const d = nothing();
    if (this.gone) return d;
    this.place(v);
    const { box: b, well: w, parts, ui } = this;
    const { bg } = this.player;
    d.sheets.push(...this.scenery.sheets(v, 'none'));
    parts.box(d, 'sv-box', 5, b, 'History', v, '#0b0907');
    parts.put(d, ui, 'sv-back', 7, { x: b.x + 8, y: b.y + 10, w: 110, h: 40 }, 0, (s, hots) => backButton(s, hots, b, ui.hot, () => this.leave()));
    parts.put(d, ui, 'sv-well', 7, { x: w.x, y: w.y, w: w.w, h: w.h + 2 }, bg, (s) => s.box(w, { r: 5, border: 'rgba(255,214,160,.12)', fill: [bg], shadow: WELL_IN }));
    this.head(d, b);
    this.trackSheets(d);
    this.controls(d);
    if (this.ended) this.end(d);
    if (this.display) this.pop(d);
    return d;
  }

  private head(d: Drawn, b: Rect): void {
    const { ui, reel, well: w } = this;
    const i = this.index;
    const n = reel.spots.length;
    const s0 = reel.spots[i];
    const top = b.y + 57;
    this.parts.put(d, ui, 'sv-head', 7, { x: w.x, y: top - 2, w: w.w, h: 94 }, i, (s, hots) => {
      const count = display(11, 0.22);
      const said = `${i + 1} / ${n}`;
      const mid = Math.max(74, width(count, said));
      const right = w.x + w.w - 4;
      const y = top + 57;
      const nav = (id: string, x: number, icon: 'prev' | 'next', no: boolean, press: () => void): void =>
        void s.group(no ? 'opacity=".5"' : '', () => iconButton(s, no ? [] : hots, x, y, id, icon, no ? '' : ui.hot, press));
      nav('sv-prev', right - 28 - 6 - mid - 6 - 28, 'prev', i <= 0, () => this.go(-1));
      s.text(right - 34 - mid / 2, baseline(count, y + 8.5, 11), said, count, { color: LK.dim, anchor: 'middle' });
      nav('sv-next', right - 28, 'next', i + 1 >= n, () => this.go(1));
      if (!s0) return;
      const [x, room] = [w.x + 4, w.w - 8 - 62 - mid - 28];
      const color = KIND_COLOR[s0.kind];
      const [kf, lf, bf, mf] = [display(11, 0.22), display(Math.max(21, Math.min(28, 0.02 * ui.view.w)), 0.05), display(12.5, 0.12), serif(17.5)];
      kindIcon(s, x, top, 16, s0.kind, color, 1.7);
      s.text(x + 24, baseline(kf, top + 2.5, 11), KIND_LABEL[s0.kind].toUpperCase(), kf, { color });
      s.text(x, baseline(lf, top + 24, 34), fit(lf, s0.label, room), lf, { color: LK.on });
      const who = s0.character.toUpperCase();
      const my = baseline(mf, top + 64, 21);
      s.text(x, my, who, bf, { color: LK.text });
      s.text(x + width(bf, who), my, fit(mf, `${s0.level !== undefined ? ` · level ${s0.level}` : ''} · ${longDate(s0.atUs)}`, room - width(bf, who)), mf, { color: LK.dim });
    });
    // The rule that drains to the moment.
    const y = w.y - 11;
    this.parts.put(d, ui, 'sv-rule', 7, { x: w.x + 4, y, w: w.w - 8, h: 1 }, 0, (s) => s.box({ x: w.x + 4, y, w: w.w - 8, h: 1 }, { fill: [LK.rule] }));
    const left = this.drain();
    const r = { x: w.x + w.w / 2 - left / 2, y: y - 0.5, w: left, h: 2 };
    if (left > 0) this.parts.put(d, ui, 'sv-drain', 8, r, 0, (s) => s.box(r, { r: 1, fill: ['rgba(240,210,160,.75)'] }));
  }

  private trackSheets(d: Drawn): void {
    const { ui, track: t, starts } = this;
    const e = this.player.engine;
    const dur = Math.max(1, e.duration);
    const px = (ms: number): number => (ms / dur) * t.w;
    const line = t.y + 28;
    this.parts.put(d, ui, 'sv-line', 7, { x: t.x - 1, y: line - 2, w: t.w + 2, h: 8 }, [dur], (s) => {
      s.box({ x: t.x, y: line, w: t.w, h: 3 }, { r: 2, fill: ['rgba(255,214,160,.13)'], shadow: [{ y: 1, blur: 1, color: 'rgba(0,0,0,.5)', inset: true }] });
      for (const q of starts.slice(1)) s.box({ x: t.x + px(q), y: line - 2, w: 1, h: 7 }, { fill: ['rgba(255,214,160,.35)'] });
    });
    const x = this.headX();
    if (x > 0) this.parts.put(d, ui, 'sv-done', 8, { x: t.x, y: line, w: x, h: 3 }, 0, (s) => s.box({ x: t.x, y: line, w: x, h: 3 }, { r: 2, fill: [{ deg: 90, stops: [[0, 'rgba(126,174,178,.55)'], [0.8, '#7eaeb2'], [1, '#d4ecee']] }] }));
    d.sheets.push({ id: 'sv-knob', z: 9, rect: { x: t.x + x - 12, y: line + 1.5 - 12, w: 24, h: 24 }, svg: KNOB });

    // The moments: those that stand close are one.
    const groups: { offset: number; marks: PlacedMark[]; x: number }[] = [];
    for (const m of [...this.marks].sort((a, b) => a.offset - b.offset)) {
      const last = groups.at(-1);
      if (last && px(m.offset) - last.x < NEAR) last.marks.push(m);
      else groups.push({ offset: m.offset, marks: [m], x: px(m.offset) });
    }
    const cur = this.moments[this.index];
    const bright = groups.map((g) => e.position >= g.offset || g.marks.some((m) => m.offset === cur));
    const at = (ax: number): number => Math.max(0, Math.min(1, (ax - t.x) / t.w)) * e.duration;
    const over = (ax: number): void => ((this.hint = { x: ax, ms: at(ax) }), ui.changed());
    d.hots.push({
      id: 'sv-track', rect: t,
      press: (ax) => ((this.drag = at(ax)), over(ax)),
      drag: (ax) => ((this.drag = at(ax)), over(Math.max(t.x, Math.min(t.x + t.w, ax)))),
      release: () => {
        const to = this.drag;
        this.drag = this.hint = null;
        if (to !== null) this.seek(to);
      },
      move: over,
      over: (on) => void (!on && this.drag === null && (this.hint = null)),
    });
    this.parts.put(d, ui, 'sv-marks', 8, { x: t.x - 12, y: t.y, w: t.w + 24, h: 22 }, [bright, dur], (s, hots) => groups.forEach((g, i) => {
      const kind = LETTER_KIND[g.marks[0]!.letter];
      const id = `sv-mark-${i}`;
      kindIcon(s, t.x + g.x - 7.5, t.y + 3.5, 15, kind, KIND_COLOR[kind], 1.7, bright[i] || ui.hot === id ? 1 : 0.55);
      hots.push({ id, rect: { x: t.x + g.x - 11, y: t.y, w: 22, h: 22 }, press: () => this.seek(g.offset), over: (on) => ((this.tip = on ? i : null), ui.changed()) });
    }));
    const g = this.tip === null ? undefined : groups[this.tip];
    if (g) {
      const [f, bold] = [serif(15, false), { ...serif(15, false), bold: true }];
      const lines = g.marks.map((m) => {
        const c = (m.tip ?? '').indexOf(': ');
        return { kind: LETTER_KIND[m.letter], who: c > 0 ? `${m.tip!.slice(0, c + 1)} ` : '', rest: c > 0 ? m.tip!.slice(c + 2) : (m.tip ?? '') };
      });
      const w = Math.max(...lines.map((l) => 21 + width(bold, l.who) + width(f, l.rest))) + 20;
      const h = lines.length * 22 + 8;
      const r = { x: Math.max(t.x, Math.min(t.x + t.w - w, t.x + g.x - w / 2)), y: t.y + 10 - h - 12, w, h };
      this.over(d, 'sv-tip', 16, r, lines, (s) => lines.forEach((l, i) => {
        kindIcon(s, r.x + 10, r.y + 8 + i * 22, 14, l.kind, KIND_COLOR[l.kind], 1.7);
        const y = baseline(f, r.y + 4 + i * 22, 22);
        s.text(r.x + 31, y, l.who, bold, { color: LK.head });
        s.text(r.x + 31 + width(bold, l.who), y, l.rest, f, { color: LK.text });
      }));
    } else if (this.hint) {
      const f = webMono(11.5);
      const text = fmtClock(this.hint.ms, true);
      const w = width(f, text) + 20;
      const r = { x: Math.round(this.hint.x - w / 2), y: t.y - 6, w, h: 24 };
      this.over(d, 'sv-hint', 16, r, text, (s) => s.text(r.x + 10, baseline(f, r.y, 24), text, f, { color: LK.text }));
    }
  }
  /** A small plate over everything. */
  private over(d: Drawn, id: string, z: number, r: Rect, state: unknown, make: (s: Svg, hots: Hot[]) => void): void {
    this.parts.put(d, this.ui, id, z, { x: r.x - 24, y: r.y - 18, w: r.w + 48, h: r.h + 48 }, state, (s, hots) => (s.box(r, PLATE), make(s, hots)));
  }

  private controls(d: Drawn): void {
    const { ui, well: w, track: t } = this;
    const e = this.player.engine;
    const y = t.y + t.h;
    const mid = y + 21;
    const f = webMono(12.5);
    const speed = fmtSpeed(e.speed);
    const [now, all] = [fmtClock(this.drag ?? e.position, true), fmtClock(e.duration, true)];
    const v = Math.max(38, width(f, speed));
    const i = SPEEDS.indexOf(e.speed);
    const clock = w.x + 2 + 34 + 4 + 34 + 8 + 42 + 8 + 34 + 4 + 8 + (2 + 48 + v) + 4 + 12;
    const show: Button = { id: 'sv-display', label: 'Display', letter: 'd', icon: 'display', small: true, selected: this.display !== null, press: () => this.show(this.display ? null : 0) };
    const fs = w.x + w.w - 2 - 34;
    this.parts.put(d, ui, 'sv-ctl', 7, { x: w.x, y: y - 4, w: clock - 12 - w.x, h: 52 }, [e.playing, speed], (s, hots) => {
      const put = (id: string, x: number, wide: number, high: number, size: number, markup: string, stroke: number, no: boolean, press: () => void): void => {
        const r = { x, y: mid - high / 2, w: wide, h: high };
        const color = !no && ui.hot === id ? LK.on : LK.item;
        s.drawing(x + (wide - size) / 2, mid - size / 2, size, 24, markup.replaceAll('$', color), color, stroke, no ? 0.32 : 1);
        if (!no) hots.push({ id, rect: r, press });
      };
      const ten = '<text x="12" y="15.6" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="bold" font-size="8.5" fill="$" stroke="none">10</text>';
      const path = (q: string): string => `<path d="${q}"/>`;
      let x = w.x + 2;
      put('sv-start', x, 34, 34, 18, path(PLAYER_ICON.start), 1.8, false, () => this.seek(0));
      x += 38;
      put('sv-ten-back', x, 34, 34, 21, path(PLAYER_ICON.back) + ten, 1.6, false, () => this.seek(e.position - SKIP_MS));
      x += 34 + 8;
      const lit = ui.hot === 'sv-play';
      const r = { x, y, w: 42, h: 42 };
      s.box(r, { r: 21, border: 'rgba(255,214,160,.16)', fill: lit ? GLASS_HOT! : GLASS, shadow: [{ y: 1, color: lit ? 'rgba(255,240,215,.6)' : 'rgba(255,236,206,.42)', inset: true }, { y: -1, color: 'rgba(0,0,0,.25)', inset: true }, { y: 1, blur: 2, color: 'rgba(0,0,0,.45)' }] });
      s.icon(x + 11.5, y + 11.5, 19, e.playing ? 'pause' : 'play', lit ? LK.glassHot : LK.glassText, 1.5);
      hots.push({ id: 'sv-play', rect: r, press: () => e.toggle() });
      x += 42 + 8;
      put('sv-ten-fwd', x, 34, 34, 21, path(PLAYER_ICON.fwd) + ten, 1.6, false, () => this.seek(e.position + SKIP_MS));
      x += 34 + 4 + 8;
      s.box({ x, y: mid - 15, w: 2 + 48 + v, h: 30 }, { r: 6, fill: ['rgba(6,5,4,.42)'], border: 'rgba(255,214,160,.12)', shadow: WELL_IN });
      put('sv-slower', x + 1, 24, 28, 14, path(PLAYER_ICON.prev), 2, i <= 0, () => this.speed(-1));
      s.text(x + 25 + v / 2, baseline(f, mid - 8, 16), speed, f, { color: LK.text, anchor: 'middle' });
      put('sv-faster', x + 25 + v, 24, 28, 14, path(PLAYER_ICON.next), 2, i >= SPEEDS.length - 1, () => this.speed(1));
    });
    this.parts.put(d, ui, 'sv-clock', 7, { x: clock, y: mid - 9, w: width(f, `${all} / ${all}`) + 2, h: 18 }, [now, all], (s) => {
      const base = baseline(f, mid - 8, 16);
      s.text(clock, base, now, f, { color: LK.text });
      s.text(clock + width(f, now), base, ` / ${all}`, f, { color: LK.faint });
    });
    const x = fs - 10 - buttonWidth(show);
    this.parts.put(d, ui, 'sv-right', 7, { x: x - 16, y: y - 4, w: w.x + w.w - x + 16, h: 52 }, this.display !== null, (s, hots) => {
      button(s, hots, x, mid - 14, show, ui.hot);
      s.icon(fs + 8, mid - 9, 18, 'fullscreen', ui.hot === 'sv-full' ? LK.on : LK.item);
      hots.push({ id: 'sv-full', rect: { x: fs, y: mid - 17, w: 34, h: 34 }, press: () => this.full() });
    });
  }

  /** A place over the game text takes the mouse there. */
  private hit(d: Drawn, id: string, z: number, r: Rect): void {
    d.sheets.push({ id, z, rect: r, svg: new Svg(r).toString(), hit: true, res: 1 / 8 });
  }

  private end(d: Drawn): void {
    const { ui, well: w, reel } = this;
    const n = reel.spots.length;
    const veil = { x: w.x + 1, y: w.y + 1, w: w.w - 2, h: w.h - 2 };
    d.sheets.push({ id: 'sv-veil', z: 11, rect: veil, hit: true, res: 1 / 4, svg: new Svg(veil).box(veil, { fill: [{ rx: veil.w * 0.6, ry: veil.h * 0.55, cx: veil.w / 2, cy: veil.h / 2, stops: [[0, 'rgba(8,6,5,.86)'], [1, 'rgba(5,4,3,.6)']] }] }).toString() });
    const list: Button[] = [{ id: 'sv-again', label: 'Play again', letter: 'p', icon: 'play', primary: true, press: () => this.again() }, { id: 'sv-wall', label: 'Back to the wall', icon: 'back', press: () => this.leave() }];
    const [a, c] = list.map(buttonWidth) as [number, number];
    const r = { x: Math.round(w.x + (w.w - a - c - 68) / 2), y: Math.round(w.y + (w.h - 137) / 2), w: a + c + 68, h: 137 };
    this.parts.put(d, ui, 'sv-end', 12, { x: r.x - 60, y: r.y - 40, w: r.w + 120, h: r.h + 100 }, n, (s, hots) => {
      const [cx, tf, nf] = [r.x + r.w / 2, display(11, 0.32), display(26, 0.05)];
      s.box(r, { r: 6, border: 'rgba(255,214,160,.16)', fill: [{ deg: 180, stops: [[0, 'rgba(255,214,160,.05)'], [0.4, 'rgba(255,214,160,0)']] }, 'rgba(16,12,10,.94)'], shadow: [{ y: 1, color: 'rgba(255,236,206,.12)', inset: true }, { y: 20, blur: 48, spread: -8, color: 'rgba(0,0,0,.85)' }] });
      s.text(cx, baseline(tf, r.y + 23, 11), 'END OF THE REEL', tf, { color: LK.head, anchor: 'middle' });
      s.text(cx, baseline(nf, r.y + 44, 28.6), `${n} of ${n}`, nf, { color: LK.on, anchor: 'middle' });
      button(s, hots, r.x + 29, r.y + 82, list[0]!, ui.hot);
      button(s, hots, r.x + 39 + a, r.y + 82, list[1]!, ui.hot);
    });
  }

  private pop(d: Drawn): void {
    const { ui, well: w, track: t } = this;
    const { controls: c } = this.player;
    const row = this.display!.row;
    const [tf, sf, nf] = [display(12.5, 0.18), display(11, 0.22), serif(16, false)];
    const fonts = VIEWER_FONTS.map((q) => ({ id: `sv-font-${q}`, label: viewerLabel(q), on: c.font() === q, press: () => c.setFont(q) }));
    const wide = Math.min(384, w.w);
    const h = 16 + 28 + 12 + 24 + 36 + 14 + 24 + 68 + 16;
    const r = { x: w.x + w.w - wide, y: t.y + t.h - h, w: wide, h };
    this.over(d, 'sv-pop', 17, r, [row, c.font(), c.theme(), c.swatch('default')], (s, hots) => {
      hots.push({ id: 'sv-pop', rect: r, cursor: 'default', press: () => {} });
      const x = r.x + 16;
      let y = r.y + 16;
      s.text(x, baseline(tf, y + 8, 12.5), 'DISPLAY', tf, { color: LK.head });
      iconButton(s, hots, r.x + r.w - 44, y, 'sv-pop-close', 'close', ui.hot, () => this.show(null));
      y += 40;
      s.text(x, baseline(sf, y + 4, 11), 'FONT SIZE', sf, { color: row === 0 ? LK.head : LK.dim });
      y += 24;
      seg(s, hots, r.x + r.w - 16, y, fonts, ui.hot, row === 0, (r.w - 32 - 8 - 6) / 4);
      y += 50;
      s.text(x, baseline(sf, y + 4, 11), 'COLOURS', sf, { color: row === 1 ? LK.head : LK.dim });
      y += 24;
      const cw = (r.w - 32 - 20) / 3;
      VIEWER_THEMES.forEach((q, i) => {
        const at = { x: x + (i % 3) * (cw + 10), y: y + Math.floor(i / 3) * 36, w: cw, h: 32 };
        const id = `sv-theme-${q}`;
        const on = c.theme() === q;
        if (on && row === 1) s.box(at, { r: 5, border: 'rgba(255,214,160,.5)' });
        s.box({ x: at.x + 6, y: at.y + 8, w: 16, h: 16 }, { r: 8, fill: [c.swatch(q)], shadow: on ? [{ spread: 1, color: '#000' }, { spread: 2.5, color: 'rgba(255,214,160,.75)' }] : [{ spread: 1, color: 'rgba(255,214,160,.28)' }] });
        s.text(at.x + 31, baseline(nf, at.y, 32), viewerLabel(q), nf, { color: on ? LK.on : ui.hot === id ? LK.text : LK.item });
        hots.push({ id, rect: at, press: () => c.setTheme(q) });
      });
    });
    this.hit(d, 'sv-pop-hit', 17, r);
  }
}

/** The playhead: a rivet in the inlay's tint. */
const KNOB = (() => {
  const s = new Svg({ x: 0, y: 0, w: 24, h: 24 });
  return s.box({ x: 6, y: 6, w: 12, h: 12 }, { r: 6, fill: [{ rx: 7.4, ry: 7.4, cx: 4.56, cy: 3.84, stops: [[0.19, '#eef9fa'], [0.46, '#72a7ac'], [0.81, '#1b3335']] }], shadow: [{ spread: 1, color: 'rgba(0,0,0,.7)' }, { blur: 6, color: 'rgba(126,174,178,.55)' }] }).toString();
})();
