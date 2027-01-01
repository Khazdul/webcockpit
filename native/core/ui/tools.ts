// The menus' own windows: a page beside the game (an editor), in a window of
// the desktop's with a stack of its own (app/src/main.rs `tools`).

import { type Page, Ui, type UiWire } from './ui';

export type ToolWire = ['tool', string, string | null, number, number];

export class Tools {
  private readonly open = new Map<string, Ui>();
  constructor(private readonly out: (w: UiWire | ToolWire) => void) {}

  get(id: string): Ui | undefined {
    return this.open.get(id);
  }
  /** Shows `id`: a new window with the page `make` gives, or the one that is open, brought to the front. */
  show(id: string, title: string, w: number, h: number, make: (ui: Ui) => Page): void {
    if (!this.open.has(id)) {
      const ui = new Ui((x) => this.out(x), id);
      this.open.set(id, ui);
      ui.push(make(ui));
    }
    this.out(['tool', id, title, w, h]);
  }
  /** The window's size (px, a cell, the scale), or that it is to close or lost the keys. */
  told(id: string, what: 'size' | 'close' | 'blur', w: number, h: number, cw: number, ch: number, dpr: number): void {
    const ui = this.open.get(id);
    if (what === 'size') ui?.resize(w / dpr, h / dpr, dpr, { w: cw / dpr, h: ch / dpr });
    else if (what === 'close') ui?.top?.close?.();
    else ui?.top?.blur?.();
  }
  flush(): void {
    for (const [id, ui] of [...this.open]) {
      ui.flush();
      if (ui.top) continue;
      this.open.delete(id);
      this.out(['tool', id, null, 0, 0]);
    }
  }
}
