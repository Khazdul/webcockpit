// `#weather test`: a small panel in a corner with every effect of the weather,
// one at a time, to look at closely and to mark OK or Wrong with a comment.
// It takes the keys while it is open; the game goes on under it.

import type { SettingsStore } from '../../../src/settings/store';
import { EFFECTS, type Effect, GROUPS } from '../weather-test/effects';
import type { Mark, Marks } from '../weather-test/marks';
import { type Stage, TestRun } from '../weather-test/run';
import type { Bar } from './bar';
import { Field } from './lantern';
import { type Pen, Popup, alpha } from './popup';
import { type Rect, width, wrap } from './svg';
import type { Ui } from './ui';

/** (The page's letters have no tick and no cross.) */
const COLOR: Record<Mark, string> = { ok: '#4caf6d', wrong: '#d9534f' };
/** Where the panel stands, in the order of its key. */
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
/** The bar's height, px: it stays free. */
const BAR = 34;
/** Where the last panel was: the effect, the corner. */
const last = { at: -1, corner: 0 };

export class WeatherTest extends Popup {
  readonly id = 'test';
  protected readonly wide = 37;
  protected override readonly title = 'Weather test';
  private readonly run: TestRun;
  private readonly note = new Field('note', false, 600);
  private no: string | null = null;
  private copied = false;

  constructor(ui: Ui, bar: Bar, store: SettingsStore, private readonly stage: Stage, private readonly marks: Marks) {
    super(ui, bar, store);
    this.run = new TestRun(stage);
    if (last.at < 0) last.at = Math.max(0, EFFECTS.findIndex((e) => !marks.get(e.id).mark));
  }
  private get effect(): Effect {
    return EFFECTS[last.at]!;
  }
  shown(): void {
    this.go(last.at);
  }
  override hidden(): void {
    super.hidden();
    this.run.stop();
    this.stage.end();
  }
  /** Beside it the text and the panes are only looked at: it stays. */
  override outside(): void {
    if (this.list) super.outside();
  }
  protected override get by(): Rect {
    const [x, y] = CORNERS[last.corner]!;
    const { w, h } = this.ui.view;
    return { x: x * w, y: y ? h - BAR : 0, w: 0, h: 0 };
  }

  private go(at: number): void {
    last.at = (at + EFFECTS.length) % EFFECTS.length;
    this.copied = false;
    this.note.set(this.marks.get(this.effect.id).note ?? '');
    this.no = this.run.show(this.effect);
    this.ui.changed();
  }
  private step(by: number): void {
    this.focusOn('');
    this.go(last.at + by);
  }
  private still(): void {
    this.run.hold(!this.run.held);
  }
  /** OK goes on to the next; Wrong asks what is wrong. The same again takes it back. */
  private mark(m: Mark): void {
    const same = this.marks.get(this.effect.id).mark === m;
    this.marks.set(this.effect, { mark: same ? undefined : m });
    if (same) return;
    if (m === 'ok') this.step(1);
    else this.focusOn('note');
  }

  override key(name: string, text: string): void {
    if (name === 'Escape' && this.at === 'note' && !this.list) return this.focusOn(''), this.ui.changed();
    super.key(name, text);
  }
  private typed(name: string, text: string): boolean {
    if (name.endsWith('Tab') || name === 'ArrowUp' || name === 'ArrowDown') return false;
    if (name === 'Enter' || name === 'NumpadEnter') return this.step(1), true;
    const was = this.note.text;
    this.note.key(name, text);
    if (this.note.text !== was) this.marks.set(this.effect, { note: this.note.text.trim() });
    return true;
  }
  protected override other(name: string, text: string): boolean {
    const keys: Record<string, () => void> = {
      ArrowLeft: () => this.step(-1), ArrowRight: () => this.step(1), ' ': () => this.still(), r: () => this.go(last.at), o: () => this.mark('ok'), w: () => this.mark('wrong'), m: () => this.move(),
    };
    const f = keys[name] ?? keys[text.toLowerCase()];
    f?.();
    return !!f;
  }
  private move(): void {
    last.corner = (last.corner + 1) % CORNERS.length;
  }

  protected body(p: Pen): void {
    const { e, sf, at } = p;
    const { effect: x, marks } = this;
    const found = marks.get(x.id);
    const [left, right] = [at.x + e(1.077), at.x + at.w - e(1.077)];
    const room = right - left;
    p.y += e(0.6);

    const half = (room - e(0.6)) / 2 / p.em;
    const of = EFFECTS.filter((q) => q.group === x.group);
    const jump = (id: string): void => this.go(EFFECTS.findIndex((q) => q.id === id));
    p.dropdown('group', left + e(half), p.y + e(0.95), GROUPS.map((g) => {
      const n = marks.count(EFFECTS.filter((q) => q.group === g));
      return { value: g, label: `${g} ${n.ok + n.wrong}/${n.all}${n.wrong ? `, ${n.wrong} wrong` : ''}` };
    }), x.group, (g) => jump(EFFECTS.find((q) => q.group === g)!.id), half);
    p.dropdown('effect', right, p.y + e(0.95), of.map((q) => {
      const { mark } = marks.get(q.id);
      return { value: q.id, label: q.title, swatch: mark ? COLOR[mark] : sf.border };
    }), x.id, jump, half);
    p.y += e(1.9 + 0.7);

    p.text(left, p.y, e(1.4), x.title, sf.hot, { max: room });
    p.y += e(1.5);
    // (Always room for two lines: the buttons stay where they are.)
    wrap(p.font(), this.no ?? x.look, room).slice(0, 2).forEach((l, i) => p.text(left, p.y + i * e(1.3), e(1.3), l, this.no ? sf.danger : sf.fg));
    p.y += e(2.6 + 0.6);

    // Four alike, and the two marks alike under them.
    const buttons = (all: readonly [id: string, label: string, press: () => void, on?: string | false][]): void => {
      const [gap, w] = [e(0.5), (room - e(0.5) * (all.length - 1)) / all.length];
      all.forEach(([id, label, press, on], i) => {
        const bx = left + i * (w + gap);
        if (on) p.s.box({ x: bx, y: p.y, w, h: e(1.85) }, { r: 3, fill: [alpha(on, 0.28)] });
        p.button(id, bx + w, p.y, label, press, { h: 1.85, pad: 0.3, wide: w });
      });
      p.y += e(1.85 + 0.5);
    };
    buttons([['back', '← Back', () => this.step(-1)], ['again', 'Again (R)', () => this.go(last.at)], ['hold', this.run.held ? 'Go on (Space)' : 'Hold (Space)', () => this.still(), this.run.held && sf.focus], ['next', 'Next →', () => this.step(1)]]);
    buttons([['ok', 'OK (O)', () => this.mark('ok'), found.mark === 'ok' && COLOR.ok], ['wrong', 'Wrong (W)', () => this.mark('wrong'), found.mark === 'wrong' && COLOR.wrong]]);
    this.comment(p, { x: left, y: p.y, w: room, h: e(1.95) });
    p.y += e(1.95 + 0.7);

    const n = marks.count();
    const k = 0.846;
    p.text(left, p.y, e(1.69), `${last.at + 1} of ${n.all} · ${n.ok} OK, ${n.wrong} wrong · ${marks.system}`, sf.faint, { k });
    const bx = p.button('copy', right, p.y, this.copied ? 'Copied' : 'Copy the result', () => (this.ui.copy(marks.text()), (this.copied = true)));
    p.button('move', bx - e(0.5), p.y, 'Move (M)', () => this.move());
    p.y += e(1.69 + 0.6);
  }
  private comment(p: Pen, r: Rect): void {
    const { e, sf, s } = p;
    const focus = this.at === 'note';
    s.box(r, { r: 3, fill: [sf.field], border: focus ? sf.focus : p.hot('note') ? sf.borderHot : sf.border });
    const one = width(p.font(), 'x');
    const n = Math.floor((r.w - e(1.2)) / one);
    const { text, caret, mark } = this.note;
    const from = Math.max(0, caret - n);
    const x = (i: number): number => r.x + e(0.6) + Math.max(0, Math.min(n, i - from)) * one;
    if (focus && caret !== mark) s.box({ x: x(Math.min(caret, mark)), y: r.y + e(0.3), w: x(Math.max(caret, mark)) - x(Math.min(caret, mark)), h: r.h - e(0.6) }, { fill: [alpha(sf.focus, 0.45)] });
    p.text(r.x + e(0.6), r.y, r.h, text ? text.slice(from, from + n) : focus ? '' : 'Comment: what is wrong, or how it should be', text ? sf.fg : sf.faint);
    if (focus) s.box({ x: x(caret), y: r.y + e(0.35), w: 1, h: r.h - e(0.7) }, { fill: [sf.fg] });
    p.control({
      id: 'note', rect: r, plain: true, key: (name, t) => this.typed(name, t),
      press: (px) => (this.note.caret = this.note.mark = Math.max(0, Math.min(text.length, from + Math.round((px - r.x - e(0.6)) / one)))),
    }, { cursor: 'text' });
  }
}
