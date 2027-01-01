// A script's pane: its content (src/panes/script-content.ts) as a scene.

import type { ScriptPaneId } from '../../../src/layout/types';
import { type PaneTheme, paneColor, paneInk, themeFill } from '../../../src/panes/pane-theme';
import type { PaneContent, PaneGauge, PaneSpan } from '../../../src/panes/script-content';
import { type FieldEvent, paneIndicator } from '../../../src/panes/script-pane';
import type { ScriptPaneEvents } from '../../../src/panes/script-surface';
import type { Pane } from '../cockpit';
import { BOLD, ITALIC, type Scene, UNDERLINE, fit, hex } from '../scene';

const INDICATOR = 0xd4a04e;

export class ScriptView implements Pane {
  /** Rows hidden above; null: at the anchor. */
  private at: number | null = null;
  wheelOn = false;

  constructor(
    readonly id: ScriptPaneId,
    private readonly c: PaneContent,
    private readonly events: ScriptPaneEvents,
    /** Uncoloured text before the pane's own contrast rule. */
    private readonly fg: () => string,
    /** Of a played run: its links and fields do nothing. */
    private readonly still = false,
  ) {}

  title = (): string => this.c.title || this.id;
  get cross(): boolean {
    return this.c.cross;
  }
  get outline(): boolean {
    return this.c.outline;
  }
  onSize = (cols: number, rows: number): void => this.events.onResize(cols, rows);
  onField = (id: number, e: FieldEvent): void => this.events.onField?.(id, e);
  // In a microtask, as on the web: never inside the settings' update.
  onTheme = (): void => queueMicrotask(() => this.events.onTheme?.());

  private shape(rows: number): { over: boolean; list: number; top: number; end: number } {
    const n = this.c.lines.length;
    const over = n > rows;
    const list = over ? rows - 1 : rows;
    const end = Math.max(0, n - list);
    const rest = this.c.anchor === 'top' ? 0 : end;
    return { over, list, end, top: Math.min(this.at ?? rest, end) };
  }
  private rows = 0;

  onWheel(dx: number, dy: number): boolean {
    if (this.wheelOn && this.events.onWheel?.(dx, dy)) return true;
    const { over, top, end } = this.shape(this.rows);
    if (!over || dy === 0) return false;
    const to = Math.max(0, Math.min(end, top + dy));
    this.at = to === (this.c.anchor === 'top' ? 0 : end) ? null : to;
    return true;
  }

  gripAt(x: number, y: number): boolean {
    return this.c.gripAt(Math.floor(y) - this.offset(), Math.floor(x));
  }
  /** Screen row of content row 0. */
  private offset(): number {
    const { over, top } = this.shape(this.rows);
    return (over && this.c.anchor === 'bottom' ? 1 : 0) - top;
  }

  render(s: Scene, cols: number, rows: number, t: PaneTheme): void {
    this.rows = rows;
    const { c } = this;
    const ink = paneInk(this.fg(), t.bg, t.light);
    const fg = hex(ink.base);
    const { over, list, top } = this.shape(rows);
    const y0 = this.offset();
    const color = (v: number, text: boolean): number => {
      const css = paneColor(v, t.ansi, t.ramp);
      return css === '' ? fg : hex(text ? ink.fg(css) : css);
    };
    const gauge = (y: number, g: PaneGauge): void => {
      const x = g.col ?? 0;
      const w = Math.min(g.width ?? cols - x, cols - x);
      if (g.track !== false) s.rect(x, y, w, 1, g.track === undefined ? hex(t.ramp.track) : color(g.track, false));
      s.rect(x, y, (w * g.value) / g.max, 1, hex(themeFill(t, g.color)));
      const label = fit(g.label, w);
      const free = w - label.length;
      s.text(x + (g.align === 'left' ? 0 : g.align === 'right' ? free : Math.floor(free / 2)), y, label, hex(t.ramp.vtext));
    };
    const spans = (y: number, list: readonly PaneSpan[]): void => {
      let x = 0;
      for (const p of list) {
        const text = p.text.slice(0, cols - x);
        if (p.bg !== undefined) s.rect(x, y, text.length, 1, color(p.bg, false));
        s.text(x, y, text, p.fg === undefined ? fg : color(p.fg, p.bg === undefined), (p.bold ? BOLD : 0) | (p.italic ? ITALIC : 0) | (p.underline ? UNDERLINE : 0));
        x += p.text.length;
        if (x >= cols) return;
      }
    };
    const seen = (row: number): boolean => row >= top && row < top + list;
    for (let i = top; i < Math.min(c.lines.length, top + list); i++) {
      const l = c.lines[i]!;
      if ('gauge' in l) gauge(i + y0, l.gauge);
      else {
        for (const g of l.gauges ?? []) gauge(i + y0, g);
        spans(i + y0, l.spans);
      }
    }
    for (const l of c.links) {
      if (!seen(l.row) || l.col >= cols) continue;
      const style = c.hoverOf(l);
      s.hot({
        x: l.col,
        y: l.row + y0,
        w: Math.min(l.len, cols - l.col),
        h: 1,
        ...(l.hint ? { tip: l.hint } : {}),
        ...(l.tip || this.still ? {} : { go: () => this.events.onLink(l.id) }),
        glow: style,
      });
    }
    for (const f of c.fields) {
      if (!seen(f.row) || f.col >= cols) continue;
      s.fields.push({ id: f.id, x: f.col, y: f.row + y0, w: Math.min(f.len, cols - f.col), value: f.value, placeholder: f.placeholder, max: f.maxLength, fg: hex(t.ramp.vtext), bg: hex(t.ramp.track), keys: f.keys ?? [] });
    }
    const more = over ? paneIndicator(c.lines.length, rows, top, c.anchor) : null;
    if (more) s.text(0, c.anchor === 'bottom' ? 0 : rows - 1, fit(more.text, cols), INDICATOR, ITALIC);
  }
}
