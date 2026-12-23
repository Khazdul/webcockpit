// The menus over the game: pages in a stack (the start page and what it
// opens, or a popup from the bar), and what always shows (the bar). A page
// says which sheets it is made of and where it can be pressed; only a sheet
// whose SVG has changed is painted again (app/src/paint.rs).

import type { Op } from '../scene';
import type { Rect } from './svg';

export interface View {
  /** The window in logical px, and device px a logical px. */
  w: number;
  h: number;
  dpr: number;
  /** The game text's cell in logical px, for `Cells`. */
  cell?: { w: number; h: number };
}
/** Text in the game's own letters over the sheets up to `z`: quick, for what is typed. */
export interface Cells {
  id: string;
  z: number;
  /** Logical px: nothing is drawn outside. */
  clip: Rect;
  /** Places in cells from the window's corner. */
  ops: Op[];
}
export interface Sheet {
  id: string;
  z: number;
  rect: Rect;
  svg: string;
  /** Takes the mouse although the game goes on. */
  hit?: boolean;
  opacity?: number;
  /** Painted with this share of the window's px: for what is soft. */
  res?: number;
}
/** A place for the mouse. The last one that holds the point has it. */
export interface Hot {
  id: string;
  rect: Rect;
  cursor?: string;
  press?(x: number, y: number, clicks: number): void;
  drag?(x: number, y: number): void;
  /** The mouse goes over it, nothing pressed. */
  move?(x: number, y: number): void;
  release?(): void;
  wheel?(rows: number, x: number, y: number): void;
  /** The mouse came to it, or left it. */
  over?(on: boolean): void;
}
export interface Page {
  /** The page as it is now; `hot` is the id of the place the mouse is at. */
  draw(v: View, ui: Ui): { sheets: Sheet[]; hots: Hot[]; cells?: Cells[] };
  /** It lies over the page before it, which is still seen. */
  overlay?: boolean;
  /**
   * A key: its name (src/script/keys.ts, `Ctrl+A`, `Enter`; with Ctrl the
   * letter on the key) and what it types. `raw`: the name by the key's place.
   */
  key?(name: string, text: string, raw: string): void;
  /** Pressed beside every place. */
  outside?(): void;
  shown?(): void;
  hidden?(): void;
  /** The window is to close (a window of the menus' own): the page asks, or goes. */
  close?(): void;
  /** The window lost the keys. */
  blur?(): void;
}

/** What a window of the menus' says and is told; `tool`: no title closes it. */
export type UiWire =
  | ['modal', boolean]
  | ['cursor', string]
  | ['cells', string, string, { z: number; clip: [number, number, number, number]; ops: Op[] } | null]
  | ['copy', string, boolean]
  | ['resetDead'];

export const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Higher than anything of a box (popup.ts, layout-dialog.ts). */
const OVER = 40;

export class Ui {
  view: View = { w: 0, h: 0, dpr: 1 };
  /** Where the mouse is. */
  hot = '';
  private stack: Page[] = [];
  private under: Page[] = [];
  private hots: Hot[] = [];
  private held: Hot | null = null;
  private readonly shown = new Map<string, string>();
  private readonly texts = new Map<string, string>();
  /** The last page's number whose sheets are being painted; 0: none are. */
  private waits = 0;
  /** Shift was held at the last press. */
  shift = false;
  private stale = true;
  private modal = false;
  private cursor = '';

  /** `win`: a window of the menus' own (core/ui/tools.ts); '' is the client's. `prefix`: of its sheets' names. */
  constructor(readonly out: (w: UiWire) => void, private readonly win = '', private readonly prefix = win && `tool/${win}/`) {}

  copy(text: string, primary = false): void {
    if (text) this.out(['copy', text, primary]);
  }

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
  resize(w: number, h: number, dpr: number, cell?: { w: number; h: number }): void {
    this.view = { w, h, dpr, ...(cell ? { cell } : {}) };
    this.changed();
  }

  /** After every call from Rust: what has changed goes to the painter. */
  flush(): void {
    if (!this.stale || this.view.w === 0) return;
    this.stale = false;
    const modal = this.stack.length > 0;
    let from = this.stack.length - 1;
    while (from > 0 && this.stack[from]!.overlay) from--;
    const parts = [...this.under, ...this.stack.slice(Math.max(0, from))].map((p) => {
      const d = p.draw(this.view, this);
      // Boxes are drawn from the same heights up: one over another box lies above all of it.
      const up = OVER * this.stack.slice(0, Math.max(0, this.stack.indexOf(p))).filter((o) => o.overlay).length;
      return up ? { p, ...d, sheets: d.sheets.map((s) => ({ ...s, z: s.z + up })), ...(d.cells ? { cells: d.cells.map((c) => ({ ...c, z: c.z + up })) } : {}) } : { p, ...d };
    });
    // While a page has the mouse, what lies under it is only looked at.
    this.hots = parts.filter(({ p }) => !modal || p === this.top).flatMap((d) => d.hots);
    const sheets = parts.flatMap((d) => d.sheets);
    const { dpr } = this.view;
    // Another page or view: its texts wait for its sheets, which take the painter a moment.
    let other = false;
    for (const s of sheets) {
      // On whole device px, or the picture would be drawn between them.
      const snap = (v: number): number => Math.round(v * dpr) / dpr;
      const r = { x: snap(s.rect.x), y: snap(s.rect.y), w: Math.max(1 / dpr, snap(s.rect.x + s.rect.w) - snap(s.rect.x)), h: Math.max(1 / dpr, snap(s.rect.y + s.rect.h) - snap(s.rect.y)) };
      const key = JSON.stringify([r, s.z, s.hit, s.opacity, s.res, dpr]) + s.svg;
      if (this.shown.get(s.id) === key) continue;
      other ||= !this.shown.has(s.id);
      this.shown.set(s.id, key);
      host.sheet(this.prefix + s.id, s.z, !!s.hit, r.x, r.y, r.w, r.h, dpr * (s.res ?? 1), s.opacity ?? 1, s.svg);
    }
    for (const id of [...this.shown.keys()]) {
      if (sheets.some((s) => s.id === id)) continue;
      this.shown.delete(id);
      other = true;
      host.unsheet(this.prefix + id);
    }
    const cells = parts.flatMap((d) => d.cells ?? []);
    if (other && (cells.length || this.texts.size)) {
      const n = ++this.waits;
      void painted().then(() => {
        if (n !== this.waits) return;
        this.waits = 0;
        this.changed();
      });
    }
    if (!this.waits) this.say(cells, dpr);
    if (this.win) return;
    if (modal !== this.modal) this.out(['modal', (this.modal = modal)]);
  }
  private say(cells: Cells[], dpr: number): void {
    for (const { id, z, clip, ops } of cells) {
      const at = { z, clip: [clip.x * dpr, clip.y * dpr, (clip.x + clip.w) * dpr, (clip.y + clip.h) * dpr].map(Math.round) as [number, number, number, number], ops };
      const key = JSON.stringify(at);
      if (this.texts.get(id) === key) continue;
      this.texts.set(id, key);
      this.out(['cells', this.win, id, at]);
    }
    for (const id of [...this.texts.keys()]) {
      if (cells.some((c) => c.id === id)) continue;
      this.texts.delete(id);
      this.out(['cells', this.win, id, null]);
    }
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

  mouse(what: 'move' | 'down' | 'up' | 'leave' | 'wheel', x: number, y: number, n: number, shift = false): void {
    this.shift = shift;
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
    if (what === 'move') {
      this.point(h);
      return h?.move?.(x, y);
    }
    if (what === 'wheel') return [...this.hots].reverse().find((q) => q.wheel && inside(q.rect, x, y))?.wheel!(n, x, y);
    this.point(h);
    if (!h) return this.top?.outside?.();
    this.held = h;
    h.press?.(x, y, n);
  }
  key(raw: string, text: string, letter = ''): void {
    // Ctrl with a letter is the letter's, wherever the layout has it.
    const name = raw.startsWith('Ctrl+') && /^[a-z]$/.test(letter) ? raw.slice(0, raw.lastIndexOf('+') + 1) + letter.toUpperCase() : raw;
    this.top?.key?.(name, text, raw);
  }
}
