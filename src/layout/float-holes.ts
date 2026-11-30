// Holes under floating panes (ADR 0091 "Engine", item 57; ADR 0095 and its
// round 1 addendum; ADR 0185). The cockpit (cockpit.ts) owns them and calls
// `sync()` after every relayout, synchronously, before the layout is
// painted, so a moved float and its holes move in one frame; the weather
// (weather/index.ts) calls it too when it marks or unmarks the cockpit
// `data-weather` and before it measures. Layout changes only, never per
// frame.
//
// A hole is a `clip-path` on a pane or a dock under a float (`holeClip`),
// so the float shows what is behind that instead:
//
//   float          weather on                         weather off
//   glass          see-through (`data-weather-see`);  nothing: the float
//                  holes in the docked panes, the     is opaque
//                  docks (`.wc-dock`, ADR 0178) and
//                  the floats below it
//   clear          no holes: what lies under it shows through it, the
//                  game text too
//
// The game text and the input line never get a hole (ADR 0185, owner
// 2026-11-30): they show through a see-through float, as the weather and
// the balloons do. A hole there was a path clip on the scrolling text,
// which made Firefox's software WebRender re-raster the masked text on
// every new line (ADR 0135), and the veils that replaced it in Firefox hid
// the weather and the balloons in and round the float.
//
// The rest is pure.

import type { Rect } from './allocate';

/** `r` less every rect in `cuts`, as disjoint rects (none when the cuts cover it). */
export function cutRects(r: Rect, cuts: readonly Rect[]): Rect[] {
  let out: Rect[] = [r];
  for (const c of cuts) {
    const next: Rect[] = [];
    for (const a of out) {
      const ax1 = a.x + a.w, ay1 = a.y + a.h;
      const x0 = Math.max(a.x, c.x), x1 = Math.min(ax1, c.x + c.w);
      const y0 = Math.max(a.y, c.y), y1 = Math.min(ay1, c.y + c.h);
      if (x1 <= x0 || y1 <= y0) {
        next.push(a);
        continue;
      }
      if (y0 > a.y) next.push({ x: a.x, y: a.y, w: a.w, h: y0 - a.y });
      if (y1 < ay1) next.push({ x: a.x, y: y1, w: a.w, h: ay1 - y1 });
      if (x0 > a.x) next.push({ x: a.x, y: y0, w: x0 - a.x, h: y1 - y0 });
      if (x1 < ax1) next.push({ x: x1, y: y0, w: ax1 - x1, h: y1 - y0 });
    }
    out = next;
  }
  return out;
}

/**
 * A `clip-path` that shows an element of size `w` × `h` but the union of
 * `holes` (element px): one even-odd path, the element's box (with a margin)
 * and the holes made disjoint and cut to that box, so overlapping holes stay
 * holes. Empty without holes (owner item 57: the text under a float).
 */
export function holeClip(w: number, h: number, holes: readonly Rect[]): string {
  const m = 64;
  const box = { x: -m, y: -m, w: w + 2 * m, h: h + 2 * m };
  const parts: Rect[] = [];
  for (const hole of holes) {
    const x0 = Math.max(box.x, hole.x), y0 = Math.max(box.y, hole.y);
    const x1 = Math.min(box.x + box.w, hole.x + hole.w), y1 = Math.min(box.y + box.h, hole.y + hole.h);
    if (x1 > x0 && y1 > y0) parts.push(...cutRects({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, parts));
  }
  if (!parts.length) return '';
  const n = (v: number): string => String(Math.round(v * 100) / 100);
  const rect = (r: Rect): string => `M${n(r.x)} ${n(r.y)}H${n(r.x + r.w)}V${n(r.y + r.h)}H${n(r.x)}Z`;
  return `path(evenodd, "${rect(box)}${parts.map(rect).join('')}")`;
}

/**
 * See-through floating panes (owner feedback 3, 13, 18, item 57; ADR 0091
 * "Engine"). With weather on a glass float has no fill of its own
 * (`data-weather-see`), like a docked pane: the back layer shows through it
 * directly, so it always shows the very frame the weather round it shows (a
 * copy of the back layer in a canvas of its own was presented apart and now
 * and then ran a frame off: a lit rectangle in a lightning flicker). The
 * docked panes, the docks' own elements (dock-layer.ts: a dock is cut as a
 * pane, by a clip on `.wc-dock` itself) and the floats below it are clipped
 * out; the game text and the input line are not (ADR 0185). A clip makes an
 * element a backdrop root, so the glass of a clipped pane or dock would
 * blur nothing: a pane or dock with a hole is marked `data-weather-under`
 * and gets the glass without blur (weather.css, docks.css, as in Firefox)
 * while covered.
 *
 * A clear float (`data-clear`, ADR 0095 round 1) cuts no hole: what lies
 * under it shows through it.
 */
export interface FloatHoles {
  /** Recuts the holes for the current layout. */
  sync(): void;
  /** Undoes every hole and mark. */
  clear(): void;
}

export function floatHoles(root: HTMLElement): FloatHoles {
  /** The clip each element got from here (to leave it alone when unchanged and to undo it). */
  const clips = new Map<HTMLElement, string>();
  const see = new Set<HTMLElement>();
  const unclip = (el: HTMLElement): void => {
    el.style.removeProperty('clip-path');
    el.removeAttribute('data-weather-under');
    clips.delete(el);
  };
  return {
    sync() {
      // Weather off, a glass float is opaque and a clear one cuts nothing: no holes, no marks.
      const weather = root.hasAttribute('data-weather');
      // Read only once a float is found (stage 83 H): with none there is nothing to measure,
      // and the read would force the style and layout of the relayout that called this.
      let base: DOMRect | null = null;
      const rel = (el: HTMLElement) => {
        base ??= root.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
      };
      const floats: { el: HTMLElement; r: ReturnType<typeof rel>; z: number; i: number; clear: boolean }[] = [];
      if (weather) {
        for (const el of root.querySelectorAll<HTMLElement>(':scope > .wc-pane[data-floating]')) {
          if (el.hidden) continue;
          const r = rel(el);
          if (r.w <= 0 || r.h <= 0) continue;
          floats.push({ el, r, z: Number(el.style.zIndex) || 0, i: floats.length, clear: el.hasAttribute('data-clear') });
        }
      }
      // See-through: every float while the weather runs.
      for (const el of see) if (!floats.some((f) => f.el === el)) el.removeAttribute('data-weather-see');
      see.clear();
      for (const f of floats) {
        f.el.setAttribute('data-weather-see', '');
        see.add(f.el);
      }
      const next = new Map<HTMLElement, string>();
      // Only glass floats cut: a clear one lets everything under it show.
      const cutters = floats.filter((f) => !f.clear);
      if (cutters.length) {
        for (const el of root.querySelectorAll<HTMLElement>(':scope > .wc-dock, :scope > .wc-pane')) {
          if (el.hidden) continue;
          const self = floats.find((f) => f.el === el);
          const r = self?.r ?? rel(el);
          if (r.w <= 0 || r.h <= 0) continue;
          const holes = cutters
            .filter((f) => f !== self && (!self || f.z > self.z || (f.z === self.z && f.i > self.i)))
            .filter((f) => f.r.x < r.x + r.w && f.r.x + f.r.w > r.x && f.r.y < r.y + r.h && f.r.y + f.r.h > r.y)
            .map((f) => ({ x: f.r.x - r.x, y: f.r.y - r.y, w: f.r.w, h: f.r.h }));
          const clip = holes.length ? holeClip(r.w, r.h, holes) : '';
          if (clip) next.set(el, clip);
        }
      }
      for (const el of [...clips.keys()]) if (!next.has(el)) unclip(el);
      for (const [el, clip] of next) {
        if (clips.get(el) === clip) continue;
        el.style.setProperty('clip-path', clip);
        el.setAttribute('data-weather-under', '');
        clips.set(el, clip);
      }
    },
    clear() {
      for (const el of [...clips.keys()]) unclip(el);
      for (const el of see) el.removeAttribute('data-weather-see');
      see.clear();
    },
  };
}
