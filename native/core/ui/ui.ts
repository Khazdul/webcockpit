// The menus over the game: pages in a stack (the start page and what it
// opens, or a popup from the bar), and what always shows (the bar). A page
// says which sheets it is made of and where it can be pressed; only a sheet
// whose SVG has changed is painted again (app/src/paint.rs).

import type { Rect } from './svg';

export interface View {
  /** The window in logical px, and device px a logical px. */
  w: number;
  h: number;
  dpr: number;
}
export interface Sheet {
  id: string;
  z: number;
  rect: Rect;
  svg: string;
  /** Takes the mouse although the game goes on. */
  hit?: boolean;
  opacity?: number;
}
/** A place for the mouse. The last one that holds the point has it. */
export interface Hot {
  id: string;
  rect: Rect;
  cursor?: string;
  press?(x: number, y: number, clicks: number): void;
  drag?(x: number, y: number): void;
  release?(): void;
  wheel?(rows: number): void;
  /** The mouse came to it, or left it. */
  over?(on: boolean): void;
}
export interface Page {
  /** The page as it is now; `hot` is the id of the place the mouse is at. */
  draw(v: View, ui: Ui): { sheets: Sheet[]; hots: Hot[] };
  /** A key: its name (src/script/keys.ts, `Ctrl+A`, `Enter`) and what it types. */
  key?(name: string, text: string): void;
  /** Pressed beside every place. */
  outside?(): void;
  shown?(): void;
  hidden?(): void;
}

export const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export class Ui {
  view: View = { w: 0, h: 0, dpr: 1 };
  /** Where the mouse is. */
  hot = '';
  private stack: Page[] = [];
  private under: Page[] = [];
  private hots: Hot[] = [];
  private held: Hot | null = null;
  private readonly shown = new Map<string, string>();
  private stale = true;
  private modal = false;
  private cursor = '';

  /** `prefix`: of its sheets' names, for another window than the client's. */
  constructor(private readonly out: (w: ['modal', boolean] | ['cursor', string]) => void, private readonly prefix = '') {}

  /** Always there, under the pages: the bar. */
  always(p: Page): void {
    this.under.push(p);
    this.changed();
  }
  get top(): Page | undefined {
    return this.stack.at(-1);
  }
  has(p: Page): boolean {
    return this.stack.includes(p);
  }
  push(p: Page): void {
    this.top?.hidden?.();
    this.stack.push(p);
    p.shown?.();
    this.hot = '';
    this.changed();
  }
  pop(p: Page | undefined = this.top): void {
    const at = p ? this.stack.indexOf(p) : -1;
    if (at < 0) return;
    this.top?.hidden?.();
    this.stack.length = at;
    this.top?.shown?.();
    this.held = null;
    this.hot = '';
    this.changed();
  }
  clear(): void {
    while (this.top) this.pop();
  }
  changed(): void {
    this.stale = true;
  }
  resize(w: number, h: number, dpr: number): void {
    this.view = { w, h, dpr };
    this.changed();
  }

  /** After every call from Rust: what has changed goes to the painter. */
  flush(): void {
    if (!this.stale || this.view.w === 0) return;
    this.stale = false;
    const modal = this.stack.length > 0;
    const parts = [...this.under, ...(this.top ? [this.top] : [])].map((p) => ({ p, ...p.draw(this.view, this) }));
    // While a page has the mouse, what lies under it is only looked at.
    this.hots = parts.filter(({ p }) => !modal || p === this.top).flatMap((d) => d.hots);
    const sheets = parts.flatMap((d) => d.sheets);
    const { dpr } = this.view;
    for (const s of sheets) {
      // On whole device px, or the picture would be drawn between them.
      const snap = (v: number): number => Math.round(v * dpr) / dpr;
      const r = { x: snap(s.rect.x), y: snap(s.rect.y), w: Math.max(1, snap(s.rect.w)), h: Math.max(1, snap(s.rect.h)) };
      const key = JSON.stringify([r, s.z, s.hit, s.opacity, dpr]) + s.svg;
      if (this.shown.get(s.id) === key) continue;
      this.shown.set(s.id, key);
      host.sheet(this.prefix + s.id, s.z, !!s.hit, r.x, r.y, r.w, r.h, dpr, s.opacity ?? 1, s.svg);
    }
    for (const id of [...this.shown.keys()]) {
      if (sheets.some((s) => s.id === id)) continue;
      this.shown.delete(id);
      host.unsheet(this.prefix + id);
    }
    if (modal !== this.modal) this.out(['modal', (this.modal = modal)]);
  }

  private at(x: number, y: number): Hot | undefined {
    return [...this.hots].reverse().find((h) => inside(h.rect, x, y));
  }
  private point(h: Hot | undefined): void {
    const cursor = h?.cursor ?? (h?.press ? 'pointer' : 'default');
    if (cursor !== this.cursor) this.out(['cursor', (this.cursor = cursor)]);
    if ((h?.id ?? '') === this.hot) return;
    this.hots.find((q) => q.id === this.hot)?.over?.(false);
    this.hot = h?.id ?? '';
    h?.over?.(true);
    this.changed();
  }

  mouse(what: 'move' | 'down' | 'up' | 'leave' | 'wheel', x: number, y: number, n: number): void {
    if (what === 'leave') {
      this.cursor = '';
      return this.point(undefined);
    }
    if (what === 'up') {
      this.held?.release?.();
      this.held = null;
      return this.point(this.at(x, y));
    }
    if (what === 'move' && this.held) return this.held.drag?.(x, y);
    const h = this.at(x, y);
    if (what === 'move') return this.point(h);
    if (what === 'wheel') return [...this.hots].reverse().find((q) => q.wheel && inside(q.rect, x, y))?.wheel!(n);
    this.point(h);
    if (!h) return this.top?.outside?.();
    this.held = h;
    h.press?.(x, y, n);
  }
  key(name: string, text: string): void {
    this.top?.key?.(name, text);
  }
}
