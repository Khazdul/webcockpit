// History's Run log: a recorded run played where the game is (core/player.ts),
// with what lies over it (src/player/view.ts, player.css): Back, the header
// with its key hints, the rail with the gold playhead and the kinds' marks,
// the control box with Panes and Display. The window draws the text and the
// panes itself, on a stage this page gives it, inside its iron box.
//
// Not as the web's: the key hints never lie under the box's plate, and what
// hides does so at once. Full screen, the run has the window without the box.

import { CLOSE_X } from '../../../src/menubar/icons';
import { KIND_PATH, LETTER_KIND, PLAYER_ICON, kindTokens } from '../../../src/player/icons';
import { SPEEDS } from '../../../src/player/engine';
import { type HeaderHint, HINT_SEP, MARK_SLOT, type MarkRow, RAIL_PAD, RAIL_W, fitHints, fmtClock, fmtSpeed, markRows, railFraction, yToOffset } from '../../../src/player/strip';
import { HIDE_MS, PAGE_STEP, SKIP_MS, runHeader } from '../../../src/player/view';
import { VIEWER_FONTS, VIEWER_THEMES, viewerLabel } from '../../../src/player/viewer';
import { hexToRgb, isLight, lineHighlight, mix } from '../../../src/theme/color';
import { type SurfaceColors, surfaceColors } from '../../../src/theme/surface';
import type { Player } from '../player';
import { shadows, webMono } from './bar';
import { type Drawn, PageParts, nothing } from './kit';
import { LK, hoodSheet } from './lantern';
import { alpha } from './popup';
import type { Scenery } from './start';
import { type Font, type Rect, Svg, baseline, display, fit, width } from './svg';
import type { Hot, Page, Ui, View } from './ui';

export interface RunLogHost {
  /** Where the window draws the run (from its sides, logical px) and the colour under the cursor line; null: no more. */
  stage(s: { inset: [number, number, number, number]; band: number } | null): void;
  /** Moves the cursor line; the window says where it is now (`marked`). */
  mark(m: 'off' | 'end' | { by: number }): void;
  /** Turns the window's full screen on or off. */
  fullscreen(): void;
  isFull(): boolean;
  closed(): void;
}

type Act = 'start' | 'back' | 'play' | 'fwd' | 'slower' | 'faster' | 'panes' | 'display' | 'full' | 'close';
const TIPS: Record<Act, string> = {
  start: 'To the start (Home)', back: 'Back 10 s (←)', play: 'Play / pause (Space)', fwd: 'Forward 10 s (→)', slower: 'Slower (1–6)', faster: 'Faster (1–6)',
  panes: 'Panes', display: 'Display: font size and colours', full: 'Fullscreen', close: 'Back to History (Esc)',
};
const TIP_MS = 500;
/** The window's frame (`.wc-lk-win`): the iron and its line. */
const FRAME = 9;
const [BOX_RIGHT, BOX_RIGHT_COMPACT, BOX_BOTTOM, BOX_MARGIN] = [28, 24, 12, 8];
const POP_W = 290;
const path = (d: string): string => `<path d="${d}"/>`;

export class RunLogPage implements Page {
  private readonly parts = new PageParts();
  private readonly off: () => void;
  private stage: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private staged = '';
  private seen = '';
  private lit = true;
  private hiding: ReturnType<typeof setTimeout> | null = null;
  private popup: 'panes' | 'display' | null = null;
  private from = 0;
  /** The playhead is dragged: where to. */
  private drag: { offset: number; y: number } | null = null;
  private mark: MarkRow | null = null;
  /** The button the mouse has been at for a while. */
  private tip: Act | null = null;
  private tipping: ReturnType<typeof setTimeout> | null = null;
  private was: { playing: boolean; seeking: boolean };
  /** The cursor line was moved: when its line came (us), null for the last. */
  private cursor: { at: number | null } | null = null;
  /** It has the window; `mine`: which was not in full screen before. */
  private full = false;
  private mine = false;
  private gone = false;

  constructor(private readonly ui: Ui, private readonly scenery: Scenery, readonly player: Player, private readonly h: RunLogHost) {
    const { engine } = player;
    this.was = { playing: engine.playing, seeking: engine.seeking };
    this.off = engine.subscribe(() => this.told());
    player.changed = () => this.ui.changed();
    this.place(ui.view);
    engine.play();
    this.touch();
  }

  /** Exit, Escape, or the app's end. */
  leave(): void {
    if (this.gone) return;
    this.gone = true;
    this.off();
    if (this.hiding) clearTimeout(this.hiding);
    if (this.tipping) clearTimeout(this.tipping);
    if (this.mine) this.h.fullscreen();
    this.player.dispose();
    this.h.stage(null);
    this.ui.pop(this);
    this.h.closed();
  }

  // ------------------------------------------------------------ the engine

  private told(): void {
    const e = this.player.engine;
    const { playing, seeking } = e;
    const { was } = this;
    this.was = { playing, seeking };
    if (playing !== was.playing) {
      if (playing) this.unmark();
      this.touch();
    }
    // Paused, or arrived while paused: the cursor stands on the last line.
    if (!playing && !seeking && (was.playing || was.seeking)) {
      this.cursor = null;
      this.h.mark('end');
    }
    const now = JSON.stringify([playing, seeking, e.speed, e.run, this.clock(e.position), this.head(e.position)]);
    if (now === this.seen) return;
    this.seen = now;
    this.ui.changed();
  }
  private unmark(): void {
    this.cursor = null;
    this.h.mark('off');
  }
  /** From the window: the cursor line is at the one that came at `us`; -1: the last. */
  marked(us: number): void {
    if (this.player.engine.playing || this.player.engine.seeking) return;
    this.cursor = { at: us < 0 ? null : us };
  }
  private toggle(): void {
    const e = this.player.engine;
    if (e.playing) return e.pause();
    const at = this.cursor?.at ?? null;
    this.unmark();
    if (at !== null) e.seek(this.player.playAt(at));
    e.play();
  }
  private seek(ms: number): void {
    const e = this.player.engine;
    this.unmark();
    e.seek(Math.max(0, Math.min(e.duration, ms)));
  }
  private skip(ms: number): void {
    this.seek(this.player.engine.position + ms);
  }
  private move(m: 'end' | { by: number }): void {
    const e = this.player.engine;
    if (e.seeking) return;
    if (e.playing) e.pause();
    this.h.mark(m);
  }
  private act(a: Act): void {
    const e = this.player.engine;
    this.hush();
    if (a === 'start') return this.seek(0);
    if (a === 'back' || a === 'fwd') return this.skip(a === 'back' ? -SKIP_MS : SKIP_MS);
    if (a === 'play') return this.toggle();
    if (a === 'slower' || a === 'faster') {
      const v = SPEEDS[SPEEDS.indexOf(e.speed) + (a === 'faster' ? 1 : -1)];
      return void (v && e.setSpeed(v));
    }
    if (a === 'close') return this.leave();
    if (a === 'full') return this.fill();
    this.open(this.popup === a ? null : a);
  }
  private open(p: 'panes' | 'display' | null): void {
    this.popup = p;
    this.from = 0;
    this.touch();
    this.ui.changed();
  }
  private fill(): void {
    this.full = !this.full;
    if (this.full ? !this.h.isFull() : this.mine) {
      this.mine = this.full;
      this.h.fullscreen();
    }
    this.ui.changed();
  }

  // --------------------------------------------------------- what is shown

  /** The mouse or a key did something; `rows`: of the wheel over the text (up is more). */
  stir(rows = 0): void {
    this.touch();
    if (rows && !this.player.engine.playing) this.move({ by: rows > 0 ? -1 : 1 });
  }
  private touch(): void {
    if (!this.lit) this.ui.changed();
    this.lit = true;
    if (this.hiding) clearTimeout(this.hiding);
    this.hiding = null;
    if (!this.player.engine.playing || this.popup) return;
    this.hiding = setTimeout(() => {
      this.hiding = null;
      if (!this.player.engine.playing || this.drag || this.popup) return;
      this.lit = false;
      this.mark = null;
      this.hush();
      this.ui.changed();
    }, HIDE_MS);
  }
  private hush(): void {
    if (this.tipping) clearTimeout(this.tipping);
    this.tipping = null;
    if (this.tip) this.ui.changed();
    this.tip = null;
  }
  private hover(a: Act, on: boolean): void {
    this.hush();
    if (on) this.tipping = setTimeout(() => ((this.tip = a), this.ui.changed()), TIP_MS);
  }
  private clock(ms: number): string {
    return fmtClock(ms, true);
  }
  /** Where the playhead is on the rail. */
  private head(ms: number): number {
    return Math.round(railFraction(ms, this.player.engine.duration) * Math.max(0, this.stage.h - 2 * RAIL_PAD));
  }

  key(name: string, text: string): void {
    this.touch();
    if (name === 'Escape') return this.popup ? this.open(null) : this.leave();
    if (name === 'F11') return this.fill();
    if (text === ' ') return this.toggle();
    const to = {
      ArrowLeft: () => this.skip(-SKIP_MS), ArrowRight: () => this.skip(SKIP_MS), Home: () => this.seek(0),
      ArrowUp: () => this.move({ by: -1 }), ArrowDown: () => this.move({ by: 1 }), PageUp: () => this.move({ by: -PAGE_STEP }), PageDown: () => this.move({ by: PAGE_STEP }),
      End: () => this.move('end'),
    }[name];
    if (to) return to();
    const speed = /^[1-6]$/.test(text) ? SPEEDS[Number(text) - 1] : undefined;
    if (speed) this.player.engine.setSpeed(speed);
  }

  // -------------------------------------------------------------- drawing

  /** The run's room: inside the frame, left of the rail. */
  private place(v: View): Rect | null {
    const m = this.full ? 0 : Math.round(Math.max(12, Math.min(28, v.w * 0.019)));
    const box = this.full ? null : { x: m, y: m, w: Math.round(v.w - 2 * m), h: Math.round(v.h - 2 * m) };
    const [x, y] = box ? [box.x + FRAME, box.y + FRAME] : [0, 0];
    this.stage = { x, y, w: Math.max(1, v.w - 2 * x - RAIL_W), h: Math.max(1, v.h - 2 * y) };
    const { bg } = this.player;
    const c = hexToRgb(isLight(bg) ? lineHighlight(bg) : surfaceColors(bg).raised);
    const to = { inset: [x, y, x + RAIL_W, y] as [number, number, number, number], band: (c.r << 16) | (c.g << 8) | c.b };
    this.player.room(this.stage.w, this.stage.h, v.dpr);
    const key = JSON.stringify(to);
    if (key !== this.staged) this.h.stage(to);
    this.staged = key;
    return box;
  }

  draw(v: View): Drawn {
    const d = nothing();
    if (this.gone) return d;
    const box = this.place(v);
    const { bg } = this.player;
    const sf = surfaceColors(bg);
    const light = sf.scheme === 'light';
    let plate: Rect | null = null;
    if (box) {
      d.sheets.push(...this.scenery.sheets(v, 'none'));
      this.parts.box(d, 'rl-box', 5, box, 'Run log', v, bg);
      const hood = hoodSheet('rl-hood', 19, box, 'Run log');
      plate = hood.plate;
      d.sheets.push(hood);
    }
    this.rail(d, sf, light ? sf.gold : '#ffb000');
    if (!this.lit) return d;
    this.header(d, v, sf, light, plate);
    this.marks(d, sf);
    this.controls(d, v, sf);
    if (this.drag) this.hint(d, sf, light ? sf.gold : '#ffb000', this.drag);
    return d;
  }

  /** Takes the mouse there, and no more than there: a sheet with a shadow reaches further than what it shows. */
  private hit(d: Drawn, id: string, z: number, r: Rect): void {
    d.sheets.push({ id, z, rect: r, svg: new Svg(r).toString(), hit: true, res: 1 / 8 });
  }

  private rail(d: Drawn, sf: SurfaceColors, gold: string): void {
    const { stage: s, ui, lit } = this;
    const { bg } = this.player;
    const e = this.player.engine;
    const r = { x: s.x + s.w, y: s.y, w: RAIL_W, h: s.h };
    const y = this.head(this.drag?.offset ?? e.position);
    this.parts.put(d, ui, 'rl-rail', 12, r, [y, bg, lit], (p, hots) => {
      p.box(r, { fill: [bg] });
      if (!lit) return;
      const track = { x: r.x + 4, y: r.y + RAIL_PAD, w: 4, h: Math.max(0, r.h - 2 * RAIL_PAD) };
      p.box(track, { r: 2, fill: [ui.hot === 'rl-rail' ? sf.border : sf.line] });
      if (y > 0) p.box({ ...track, h: y }, { r: 2, fill: [sf.borderHot] });
      p.box({ x: r.x, y: track.y + y - 1, w: RAIL_W, h: 3 }, { r: 1, fill: [gold], shadow: [{ blur: 6, color: alpha(gold, 0.45) }] });
      const to = (py: number): void => {
        this.drag = { offset: yToOffset(py - r.y, r.h, RAIL_PAD, e.duration), y: py };
        this.ui.changed();
      };
      hots.push({
        id: 'rl-rail', rect: r, press: (_x, py) => to(py), drag: (_x, py) => to(py),
        release: () => {
          const { drag } = this;
          this.drag = null;
          if (drag) this.seek(drag.offset);
          this.touch();
          this.ui.changed();
        },
      });
    });
    d.sheets.at(-1)!.hit = true;
  }

  private header(d: Drawn, v: View, sf: SurfaceColors, light: boolean, plate: Rect | null): void {
    const { stage: s, ui } = this;
    const { bg } = this.player;
    const { cell } = v;
    if (!cell || cell.h === 0) return;
    const f = webMono(this.player.fontSize);
    const cw = cell.w;
    // Back: as tall as the row, a little down from the edge.
    const fb = display(10, 0.2);
    const back = { x: s.x + 10, y: s.y + 4, w: 6 + 11 + 4 + width(fb, 'Back') + 9 + 2, h: Math.max(15, Math.round(cell.h)) };
    this.parts.put(d, ui, 'rl-back', 14, { x: back.x - 3, y: s.y, w: back.w + 6, h: back.h + 8 }, bg, (p, hots) => {
      const lit = ui.hot === 'rl-back';
      p.box({ x: back.x - 3, y: s.y, w: back.w + 6, h: 4 }, { fill: [bg] });
      p.box(back, { r: 3, border: 'rgba(255,214,160,.16)', fill: [bg], shadow: [{ y: 1, color: 'rgba(255,236,206,.42)', inset: true }] });
      const color = lit ? LK.glassHot : LK.back;
      p.icon(back.x + 7, back.y + (back.h - 11) / 2, 11, 'back', color, 1.8, 0.8);
      p.text(back.x + 22, baseline(fb, back.y + (back.h - 10) / 2, 10), 'Back', fb, { color, shadow: [{ y: 1, blur: 1, color: 'rgba(0,0,0,.6)' }] });
      hots.push({ id: 'rl-back', rect: back, press: () => this.leave() });
    });
    d.sheets.at(-1)!.hit = true;

    const { left, hints } = runHeader(this.player.head(), () => {});
    const from = back.x + back.w + 8;
    const end = s.x + s.w;
    const said = (): string => left.map((p) => p.text).join(HINT_SEP);
    const before = plate ? plate.x - cw : end;
    while (left.length > 1 && from + width(f, said()) + 2 * cw > before) left.pop();
    const words = said();
    const chip = (t: string): number => width(f, t) + 2 * cw;
    const joined = (l: readonly string[]): string => l.join(HINT_SEP);
    const [lw, all] = [chip(words), chip(joined(hints.map((h: HeaderHint) => h.text)))];
    const wide = Math.min(Math.max(80 * cw, lw + 2 * cw + all), s.w);
    let x = Math.max(from, s.x + (s.w - wide) / 2);
    let right = Math.min(end, x + wide);
    // Both stand clear of the plate: the name before it, the keys after it.
    if (plate) {
      if (x + lw > plate.x - cw && x < plate.x + plate.w) x = Math.max(from, plate.x - cw - lw);
      right = Math.max(right, Math.min(end, plate.x + plate.w + cw + all));
    }
    const free = Math.max(x + lw + 2 * cw, plate ? plate.x + plate.w + cw : 0);
    const list = fitHints(Math.floor((right - free) / cw) - 2, hints).filter(() => right - free > 2 * cw);
    const keys = joined(list);
    const kw = chip(keys);
    const area = { x, y: s.y, w: right - x, h: cell.h };
    this.parts.put(d, ui, 'rl-head', 13, area, [words, keys, bg, cw], (p, hots) => {
      const base = baseline(f, s.y, cell.h);
      p.box({ x, y: s.y, w: lw, h: cell.h }, { r: 3, fill: [bg] });
      let at = x + cw;
      left.forEach((part, i) => {
        if (i) p.text(at, base, HINT_SEP, f, { color: light ? sf.borderHot : sf.off }), (at += width(f, HINT_SEP));
        p.text(at, base, part.text, f, { color: part.cls ? (light ? sf.hot : sf.fg) : light ? sf.dim : sf.icon });
        at += width(f, part.text);
      });
      if (!keys) return;
      p.box({ x: right - kw, y: s.y, w: kw, h: cell.h }, { r: 3, fill: [bg] });
      const esc = list.at(-1) === 'ESC Back' ? 'ESC Back' : '';
      const rest = keys.slice(0, keys.length - esc.length);
      p.text(right - kw + cw, base, rest, f, { color: light ? sf.dim : sf.icon });
      if (!esc) return;
      const ex = right - kw + cw + width(f, rest);
      p.text(ex, base, esc, f, { color: ui.hot === 'rl-esc' ? sf.hot : light ? sf.dim : sf.icon });
      hots.push({ id: 'rl-esc', rect: { x: ex, y: s.y, w: width(f, esc), h: cell.h }, press: () => this.leave() });
    });
    d.sheets.at(-1)!.hit = true;
  }

  private marks(d: Drawn, sf: SurfaceColors): void {
    const { stage: s, ui } = this;
    const { bg, marks, engine } = this.player;
    if (!marks.length) return;
    const span = Math.max(0, s.h - 2 * RAIL_PAD);
    const rows = markRows(marks, engine.duration, Math.max(1, Math.floor(span / MARK_SLOT)));
    if (!rows.length) return;
    const wideOf = (m: MarkRow): number => 6 + 15 * m.letters.length - 1;
    const end = s.x + s.w + RAIL_W - 14;
    const most = Math.max(...rows.map(wideOf));
    const color = kindTokens(bg);
    const top = (m: MarkRow): number => s.y + Math.round(RAIL_PAD + railFraction(m.offset, engine.duration) * span) - 9;
    this.parts.put(d, ui, 'rl-marks', 13, { x: end - most, y: s.y, w: most, h: s.h }, [rows, bg], (p, hots) => {
      rows.forEach((m, i) => {
        const r = { x: end - wideOf(m), y: top(m), w: wideOf(m), h: 18 };
        const id = `rl-mark-${i}`;
        p.box(r, { r: 3, fill: [ui.hot === id ? sf.raised : alpha(sf.bg, 0.6)] });
        m.letters.forEach((l, k) => p.drawing(r.x + 3 + 15 * k, r.y + 2, 14, 24, path(KIND_PATH[LETTER_KIND[l]]), color[`--kind-${LETTER_KIND[l]}`]!, 1.8));
        hots.push({
          id, rect: r, press: () => this.seek(m.offset),
          over: (on) => {
            if (on) this.mark = m;
            else if (this.mark?.row === m.row) this.mark = null;
            this.ui.changed();
          },
        });
      });
    });
    // (Only the marks take the mouse, not the column they stand in.)
    const sheet = d.sheets.pop()!;
    d.sheets.push(sheet);
    rows.forEach((m, i) => this.hit(d, `rl-mark-hit-${i}`, 13, { x: end - wideOf(m), y: top(m), w: wideOf(m), h: 18 }));
    const m = rows.find((r) => r.row === this.mark?.row);
    if (!m) return;
    const f = webMono(12);
    const lines = m.tips.map((t) => fit(f, t, s.w - 80));
    const w = Math.max(...lines.map((l) => width(f, l))) + 18;
    const h = 16 * lines.length + 10;
    const r = { x: end - wideOf(m) - 4 - w, y: Math.max(s.y, Math.min(top(m), s.y + s.h - h)), w, h };
    this.parts.put(d, ui, 'rl-tip', 17, { x: r.x - 30, y: r.y - 20, w: w + 60, h: h + 60 }, [lines, bg], (p) => {
      p.box(r, { r: 4, border: sf.border, fill: [sf.glass], shadow: shadows(sf.shadow) });
      lines.forEach((l, i) => p.text(r.x + 9, baseline(f, r.y + 5 + 16 * i, 16), l, f, { color: sf.fg }));
    });
  }

  private hint(d: Drawn, sf: SurfaceColors, gold: string, at: { offset: number; y: number }): void {
    const { stage: s, ui } = this;
    const f = webMono(12);
    const text = this.clock(at.offset);
    const w = width(f, text) + 14;
    const y = Math.max(s.y, Math.min(at.y, s.y + s.h)) - 10;
    const r = { x: s.x + s.w + RAIL_W - 18 - w, y: Math.round(y), w, h: 20 };
    this.parts.put(d, ui, 'rl-hint', 18, { x: r.x - 30, y: r.y - 20, w: w + 60, h: 80 }, text, (p) => {
      p.box(r, { r: 3, border: sf.border, fill: [sf.glass], shadow: shadows(sf.shadow) });
      p.text(r.x + 7, baseline(f, r.y + 2, 16), text, f, { color: gold });
    });
  }

  // ------------------------------------------------------- the control box

  private controls(d: Drawn, v: View, sf: SurfaceColors): void {
    const { stage: s, ui } = this;
    const e = this.player.engine;
    const { bg } = this.player;
    const f = webMono(12);
    const speed = fmtSpeed(e.speed);
    const cur = this.clock(this.drag?.offset ?? e.position);
    const dur = ` / ${this.clock(e.duration)}`;
    // As long as the longest it shows, or the box would move as it plays.
    const time = width(f, this.clock(e.duration)) + width(f, dur);
    const mid = Math.max(38, width(f, speed));
    const full = 2 + 16 + 28 + 28 + 38 + 28 + (4 + 2 + 40 + mid) + (10 + time) + 12 + 9 + 4 * 28 + 2 * 11;
    const compact = s.w - BOX_RIGHT - BOX_MARGIN < full;
    const [bw, sw, lo, pad] = compact ? [26, 18, Math.max(32, width(f, speed)), 4] : [28, 20, mid, 6];
    const w = compact ? 2 + 8 + 3 * bw + 38 + (6 + 2 * sw + lo) + 4 + 4 * bw + 2 * 9 : full;
    const h = 34 + 2 * pad + 2;
    const b = { x: Math.round(s.x + s.w - (compact ? BOX_RIGHT_COMPACT : BOX_RIGHT) - w), y: Math.round(s.y + s.h - BOX_BOTTOM - h), w, h };
    let clockAt = 0;
    const at: Partial<Record<Act, Rect>> = {};
    const midY = b.y + h / 2;
    const i = SPEEDS.indexOf(e.speed);
    const fullIcon = this.full ? 'fullscreenExit' : 'fullscreen';
    // (Its place is worked out whether or not it is drawn again.)
    let x = b.x + 1 + (compact ? 4 : 10);
    const put = (a: Act, wide: number, high: number, gap = 2): Rect => {
      const r = { x, y: midY - high / 2, w: wide, h: high };
      x += wide + gap;
      return (at[a] = r);
    };
    put('start', bw, 28);
    put('back', bw, 28, 4);
    put('play', 34, 34, 4);
    put('fwd', bw, 28, 6);
    const step = { x, y: midY - 13, w: 2 + 2 * sw + lo, h: 26 };
    x += 1;
    put('slower', sw, 24, lo);
    put('faster', sw, 24, 3);
    if (!compact) {
      clockAt = x + 10;
      x += 10 + time + 2 + 12 + 2;
    } else x += 4 + 2;
    const sep = compact ? null : { x: x + 4, y: midY - 8, w: 1, h: 16 };
    if (sep) x += 9 + 2;
    for (const a of ['panes', 'display', 'full', 'close'] as const) put(a, bw, 28);

    this.parts.put(d, ui, 'rl-ctl', 15, { x: b.x - 30, y: b.y - 20, w: w + 60, h: h + 32 }, [e.playing, speed, this.popup, fullIcon, bg, compact], (p, hots) => {
      p.box(b, { r: 6, border: sf.border, fill: [sf.glass], shadow: shadows(sf.shadow) });
      p.box(step, { r: 4, border: sf.border });
      if (sep) p.box(sep, { fill: [sf.border] });
      const hot = (a: Act): boolean => ui.hot === `rl-${a}`;
      const act = (a: Act, no: boolean, draw: (r: Rect, color: string) => void): void => {
        const r = at[a]!;
        const on = a === this.popup;
        if (a !== 'play' && !no && (on || hot(a))) p.box(r, { r: 4, fill: [on ? sf.raised : sf.hover] });
        p.group(no ? 'opacity=".3"' : '', () => draw(r, !no && (on || hot(a)) ? sf.hot : sf.icon));
        hots.push({ id: `rl-${a}`, rect: r, ...(no ? { cursor: 'default' } : {}), press: () => void (no || this.act(a)), over: (o) => this.hover(a, o) });
      };
      const icon = (size: number, d1: string, stroke: number, more = '') => (r: Rect, color: string): void =>
        void p.drawing(r.x + (r.w - size) / 2, r.y + (r.h - size) / 2, size, 24, path(d1) + more.replaceAll('$', color), color, stroke);
      const ten = '<text x="12" y="15.6" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="bold" font-size="8.5" fill="$" stroke="none">10</text>';
      act('start', false, icon(16, PLAYER_ICON.start, 1.7));
      act('back', false, icon(21, PLAYER_ICON.back, 1.5, ten));
      act('fwd', false, icon(21, PLAYER_ICON.fwd, 1.5, ten));
      act('play', false, (r) => {
        p.box(r, { r: 17, border: hot('play') ? sf.borderHot : mix(sf.border, sf.borderHot, 0.3), ...(hot('play') ? { fill: [sf.hover] } : {}) });
        if (e.playing) return icon(15, PLAYER_ICON.pause, 3)(r, sf.hot);
        p.drawing(r.x + 9.5, r.y + 9.5, 15, 24, `<path d="${PLAYER_ICON.play}" fill="${sf.hot}"/>`, sf.hot, 1.2);
      });
      act('slower', i <= 0, icon(12, PLAYER_ICON.prev, 2));
      act('faster', i >= SPEEDS.length - 1, icon(12, PLAYER_ICON.next, 2));
      p.text(step.x + step.w / 2, baseline(f, midY - 8, 16), speed, f, { color: sf.fg, anchor: 'middle' });
      act('panes', false, icon(16, PLAYER_ICON.panes, 1.7));
      act('display', false, icon(16, PLAYER_ICON.display, 1.7));
      act('full', false, icon(16, PLAYER_ICON[fullIcon], 1.7));
      act('close', false, icon(16, PLAYER_ICON.close, 1.7));
    });
    this.hit(d, 'rl-ctl-hit', 15, b);
    if (!compact) {
      // A sheet of its own: it changes every second.
      this.parts.put(d, ui, 'rl-clock', 16, { x: clockAt - 2, y: midY - 8, w: time + 4, h: 16 }, [cur, dur, bg], (p) => {
        const y = baseline(f, midY - 8, 16);
        p.text(clockAt, y, cur, f, { color: sf.fg });
        p.text(clockAt + width(f, cur), y, dur, f, { color: sf.icon });
      });
    }
    if (this.popup) this.pop(d, sf, b, this.popup);
    const { tip } = this;
    const target = tip && at[tip];
    if (!tip || !target) return;
    const ft = webMono(this.player.fontSize * 0.72);
    const text = tip === 'full' && this.full ? 'Leave fullscreen' : TIPS[tip];
    const [tw, th] = [width(ft, text) + 12, ft.size * 1.4 + 2];
    const r = { x: Math.round(Math.max(4, Math.min(target.x + target.w / 2 - tw / 2, v.w - tw - 4))), y: Math.round(b.y - th - 4), w: tw, h: th };
    if (this.popup) return;
    this.parts.put(d, ui, 'rl-label', 18, { x: r.x - 30, y: r.y - 20, w: tw + 60, h: th + 60 }, [text, bg], (p) => {
      p.box(r, { r: 3, border: sf.border, fill: [sf.raised], shadow: shadows(sf.shadow) });
      p.text(r.x + 6, baseline(ft, r.y + 1, th - 2), text, ft, { color: sf.hot });
    });
  }

  private pop(d: Drawn, sf: SurfaceColors, b: Rect, name: 'panes' | 'display'): void {
    const { stage: s, ui } = this;
    const { bg, controls: c } = this.player;
    const [f13, f12, f11] = [webMono(13), webMono(12), webMono(11, false, 0.08)];
    const list = name === 'panes' ? c.panes.list() : [];
    const room = b.y - 8 - (s.y + 6);
    const show = Math.max(1, Math.min(list.length, Math.floor((room - 2 - 30 - 4 - 41) / 30)));
    this.from = Math.max(0, Math.min(this.from, list.length - show));
    const { from } = this;
    const w = Math.min(POP_W, b.x + b.w - s.x - 8);
    const h = name === 'panes' ? 2 + 30 + show * 30 + 4 + 41 : 2 + 30 + 28 + 26 + 8 + 28 + 58 + 12;
    const r = { x: b.x + b.w - w, y: b.y - 8 - h, w, h };
    const state = [name, list, from, name === 'panes' ? c.panes.canReset() : [c.font(), c.theme(), c.swatch('default')], bg];
    this.parts.put(d, ui, 'rl-pop', 17, { x: r.x - 30, y: r.y - 20, w: w + 60, h: h + 60 }, state, (p, hots) => {
      const wheel = (n: number): void => ((this.from -= Math.sign(n)), this.touch(), this.ui.changed());
      hots.push({ id: 'rl-pop', rect: r, cursor: 'default', press: () => {}, wheel });
      const hot = (id: string): boolean => ui.hot === id;
      const put = (id: string, rect: Rect, press: () => void, more: Partial<Hot> = {}): void => void hots.push({ id, rect, press: () => (press(), this.touch(), this.ui.changed()), ...more });
      const line = (f: Font, x: number, y: number, high: number, t: string, color: string, anchor: 'start' | 'middle' = 'start'): void => void p.text(x, baseline(f, y, high), t, f, { color, anchor });
      p.box(r, { r: 6, border: sf.border, fill: [sf.glass], shadow: shadows(sf.shadow) });
      const x = r.x + 1;
      let y = r.y + 1;
      line(f11, x + 12, y + 7, 16, name.toUpperCase(), sf.dim);
      const cross = { x: r.x + w - 1 - 6 - 22, y: y + 4, w: 22, h: 22 };
      if (hot('rl-x')) p.box(cross, { r: 3, fill: [sf.hover] });
      p.drawing(cross.x + 5.5, cross.y + 5.5, 11, 12, path(CLOSE_X), hot('rl-x') ? sf.hot : sf.icon, 1.8);
      put('rl-x', cross, () => this.open(null));
      y += 30;
      if (name === 'panes') {
        for (const one of list.slice(from, from + show)) {
          const row = { x, y, w: w - 2, h: 30 };
          const id = `rl-pane-${one.id}`;
          if (hot(id)) p.box(row, { fill: [sf.hover] });
          line(f13, x + 12, y + 7, 16, fit(f13, one.label, w - 2 - 24 - 38), hot(id) || one.on ? sf.fg : mix(sf.dim, sf.fg, 0.3));
          const t = { x: x + w - 2 - 12 - 26, y: y + 8, w: 26, h: 14 };
          p.box(t, { r: 7, border: one.on ? sf.onTrack : sf.border, fill: [one.on ? sf.onTrack : sf.field] });
          p.box({ x: t.x + (one.on ? 15 : 3), y: t.y + 3, w: 8, h: 8 }, { r: 4, fill: [one.on ? sf.onKnob : sf.off] });
          put(id, row, () => c.panes.toggle(one.id), { wheel });
          y += 30;
        }
        y += 4;
        p.box({ x, y, w: w - 2, h: 1 }, { fill: [sf.line] });
        const can = c.panes.canReset();
        const bw = width(f12, 'Reset layout') + 20;
        const at = { x: x + w - 2 - 12 - bw, y: y + 9, w: bw, h: 22 };
        const lit = can && hot('rl-reset');
        p.group(can ? '' : 'opacity=".4"', () => {
          p.box(at, { r: 3, border: lit ? sf.borderHot : sf.border, ...(lit ? { fill: [sf.hover] } : {}) });
          line(f12, at.x + 10, at.y + 3, 16, 'Reset layout', lit ? sf.hot : sf.dim);
        });
        put('rl-reset', at, () => void (can && c.panes.reset()), can ? {} : { cursor: 'default' });
        return;
      }
      const fs = webMono(11, false, 0.06);
      line(fs, x + 12, y + 8, 16, 'FONT SIZE', sf.faint);
      y += 28;
      const seg = { x: x + 12, y, w: w - 26, h: 26 };
      const n = VIEWER_FONTS.length;
      p.clip(seg, () => {
        VIEWER_FONTS.forEach((one, i) => {
          const at = { x: seg.x + (seg.w * i) / n, y: seg.y, w: seg.w / n, h: 26 };
          const id = `rl-font-${one}`;
          const on = c.font() === one;
          if (on || hot(id)) p.box(at, { fill: [on ? sf.raised : sf.hover] });
          if (i) p.box({ x: at.x, y: at.y, w: 1, h: 26 }, { fill: [sf.border] });
          line(f12, at.x + at.w / 2, at.y + 5, 16, viewerLabel(one), on ? sf.hot : hot(id) ? sf.fg : sf.dim, 'middle');
          put(id, at, () => c.setFont(one));
        });
      }, 3);
      p.box(seg, { r: 3, border: sf.border });
      y += 26 + 8;
      line(fs, x + 12, y + 8, 16, 'COLOURS', sf.faint);
      y += 28;
      const sw = (w - 26 - 12) / 3;
      VIEWER_THEMES.forEach((one, i) => {
        const at = { x: x + 12 + (i % 3) * (sw + 6), y: y + Math.floor(i / 3) * 32, w: sw, h: 26 };
        const id = `rl-theme-${one}`;
        const on = c.theme() === one;
        p.box(at, { r: 3, border: on ? sf.dim : hot(id) ? sf.borderHot : sf.border });
        p.box({ x: at.x + 8, y: at.y + 7, w: 12, h: 12 }, { r: 2, border: alpha(sf.hot, 0.22), fill: [c.swatch(one)] });
        line(f12, at.x + 27, at.y + 5, 16, viewerLabel(one), on ? sf.hot : hot(id) ? sf.fg : sf.dim);
        put(id, at, () => c.setTheme(one));
      });
    });
    this.hit(d, 'rl-pop-hit', 17, r);
  }
}
