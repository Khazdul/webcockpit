// The panes' and docks' sheets (app/src/paint.rs): what is drawn with boxes,
// gradients and the serif fonts lies under a pane's text and icons. Only
// one whose picture or place has changed goes to the painter again.

import type { Rect, Svg } from './ui/svg';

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
  /** Where the picture's own 0, 0 is: one that only moves is not painted again. */
  at?: { x: number; y: number };
  /** Device px a logical px, when fewer than the window's do (soft light). */
  scale?: number;
  /** Only what is inside this box (as `at`, of what it belongs to) shows. */
  cut?: Rect;
  /** How much of it is seen, 0..1; it is not painted again for that. */
  fade?: number;
}

/**
 * A pane's pictures by their part: one is made again only when what it is
 * made of (`state`) has changed.
 */
export class Parts {
  private readonly made = new Map<string, { state: string; svg: Svg }>();
  private asked = new Set<string>();
  get(key: string, state: string, make: () => Svg): SceneSheet {
    this.asked.add(key);
    let m = this.made.get(key);
    if (m?.state !== state) this.made.set(key, (m = { state, svg: make() }));
    return { key, svg: m.svg };
  }
  /** Those not asked for since the last time go. */
  sweep(): void {
    for (const key of this.made.keys()) if (!this.asked.has(key)) this.made.delete(key);
    this.asked = new Set();
  }
}

const snap = (v: number, dpr: number): number => Math.round(v * dpr) / dpr;
/** Where a sheet comes in the window, whole device px: `x`, `y`: the corner of what it belongs to. */
export function sheetRect(s: SceneSheet, x: number, y: number, dpr: number): readonly [number, number, number, number] {
  const a = s.svg.area;
  const o = s.at ?? { x: 0, y: 0 };
  return [snap(x + o.x + a.x, dpr), snap(y + o.y + a.y, dpr), Math.max(1 / dpr, snap(a.w, dpr)), Math.max(1 / dpr, snap(a.h, dpr))];
}

export class Sheets {
  /** A finished picture's text: a part that stays is not written again. */
  private readonly texts = new WeakMap<Svg, string>();
  private readonly shown = new Map<string, Map<string, { place: string; svg: string }>>();

  /** `group`'s sheets from now on. The first lies undermost; `x`, `y`: their corner in the window. */
  put(group: string, prefix: string, list: readonly SceneSheet[], x: number, y: number, dpr: number, z: number): void {
    const was = this.shown.get(group);
    const now = new Map<string, { place: string; svg: string }>();
    list.forEach((s, i) => {
      const id = `${prefix}${s.key}`;
      const r = sheetRect(s, x, y, dpr);
      let svg = this.texts.get(s.svg);
      if (svg === undefined) this.texts.set(s.svg, (svg = s.svg.toString()));
      const c = s.cut;
      const cut = c && [snap(x + c.x, dpr), snap(y + c.y, dpr), snap(x + c.x + c.w, dpr), snap(y + c.y + c.h, dpr)];
      const place = `${r.join()}|${cut?.join()}|${i}|${s.scale ?? dpr}|${s.fade ?? 1}`;
      now.set(id, { place, svg });
      const old = was?.get(id);
      if (old?.place !== place || old.svg !== svg) host.sheet(id, z + i, false, ...r, s.scale ?? dpr, s.fade ?? 1, svg, cut);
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
    // (Else the painter would only move the ones it has painted.)
    for (const id of this.shown.get(group)?.keys() ?? []) host.unsheet(id);
    this.shown.delete(group);
  }
}
