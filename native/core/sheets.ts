// The panes' and docks' sheets (app/src/paint.rs): what is drawn with boxes,
// gradients and the serif fonts lies under a pane's text and icons. Only
// one whose picture or place has changed goes to the painter again.

import type { Svg } from './ui/svg';

/** A window's cell in logical px, and device px a logical px. */
export interface CellPx {
  w: number;
  h: number;
  dpr: number;
}
/** A picture at a place in logical px of what it belongs to. */
export interface SceneSheet {
  key: string;
  svg: Svg;
  /** Device px a logical px, when fewer than the window's do (soft light). */
  scale?: number;
}

export class Sheets {
  private readonly shown = new Map<string, Map<string, string>>();

  /** `group`'s sheets from now on. The first lies undermost; `x`, `y`: their corner in the window. */
  put(group: string, prefix: string, list: readonly SceneSheet[], x: number, y: number, dpr: number, z: number): void {
    const was = this.shown.get(group);
    const now = new Map<string, string>();
    list.forEach((s, i) => {
      const id = `${prefix}${s.key}`;
      const snap = (v: number): number => Math.round(v * dpr) / dpr;
      const a = s.svg.area;
      const r = [snap(x + a.x), snap(y + a.y), Math.max(1 / dpr, snap(a.w)), Math.max(1 / dpr, snap(a.h))] as const;
      const svg = s.svg.toString();
      const key = `${r.join()}|${i}|${s.scale ?? dpr}|${svg}`;
      now.set(id, key);
      if (was?.get(id) !== key) host.sheet(id, z + i, false, ...r, s.scale ?? dpr, 1, svg);
    });
    for (const id of was?.keys() ?? []) if (!now.has(id)) host.unsheet(id);
    if (now.size) this.shown.set(group, now);
    else this.shown.delete(group);
  }

  /** Those of the groups that `keep` does not know go. */
  only(keep: (group: string) => boolean): void {
    for (const g of [...this.shown.keys()]) if (!keep(g)) this.put(g, '', [], 0, 0, 1, 0);
  }
  /** `group`'s sheets are sent again: a new window has none. */
  forget(group: string): void {
    this.shown.delete(group);
  }
}
