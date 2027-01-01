// Light (src/layout/dock-themes/light.css): one thin lit line toward the
// game, its light dying away thirty cells into the dock, and a line through
// every heading that runs on to it. No separators.

import type { DockPx, Side } from '../../../src/layout/dock-frame';
import { titlePx } from '../../../src/panes/frame';
import type { CellPx } from '../sheets';
import { type DockArt, type DockInk, type Head, type Stripe, faded, pin, putArms, putStripes, studs, titleBase } from './dock-parts';
import { lab, lch, mixSrgb, thin } from './ink';
import { type Rect, type Shadow, type Stop, Svg, display, width } from './svg';

/** `oklch(0.7 0.008 80)`. */
const PLAIN = lab(0.7, 0.00139, 0.00788);
const PARCHMENT = 'rgb(255,253,245)';

const glowOf = (k: DockInk): string => (k.light ? PARCHMENT : lch(k.metal.lamp, 0.66, (c) => c * (k.plain ? 0.5 : k.color === 'grey' ? 0.4 : k.color === 'orange' ? 0.95 : 1.4)));
/** The way from the game into the dock, as a gradient's angle. */
const INTO: Record<Side, number> = { l: 90, r: 270, t: 180, b: 0 };
/** `b` from its side toward the game on, `n` deep. */
const deep = (side: Side, b: Rect, from: number, n: number): Rect =>
  side === 'l' ? { ...b, x: b.x + from, w: n } : side === 'r' ? { ...b, x: b.x + b.w - from - n, w: n } : side === 't' ? { ...b, y: b.y + from, h: n } : { ...b, y: b.y + b.h - from - n, h: n };

export function lightSurface(svg: Svg, d: DockPx, { ink, c, f, m, border }: DockArt): void {
  const b = d.px;
  svg.box(b, { fill: [ink.fill] });
  // The shade along the screen's edges.
  const shade: Stop[] = ink.light ? [[0, thin(ink.shade, 0.75)], [0.22, thin(ink.shade, 0.42)], [0.55, thin(ink.shade, 0.15)], [1, 'transparent']] : [[0, 'rgba(0,0,0,0.46)'], [0.22, 'rgba(0,0,0,0.27)'], [0.55, 'rgba(0,0,0,0.11)'], [1, 'transparent']];
  svg.group(`opacity="${ink.glass ? 0.6 : 1}"`, () => {
    for (const side of [...d.screen].reverse()) svg.box(deep(side, b, 0, 4 * c.h), { fill: [{ deg: INTO[side], stops: shade }] });
  });
  // The light of the strips, and of those of a later dock as far as it reaches in here.
  const glow = glowOf(ink);
  // (light.css: `--l-m`, where the border's word is the last.)
  const k = (ink.light ? 3.6 : 1) * (border ? (ink.sky && ink.glass ? 0.8 : 1) : ink.color === 'orange' && !ink.light ? 0.6 : 0.75);
  const fall: Stop[] = [[0, thin(glow, 0.11 * k)], [0.07, thin(glow, 0.074 * k)], [0.19, thin(glow, 0.046 * k)], [0.38, thin(glow, 0.024 * k)], [0.64, thin(glow, 0.009 * k)], [1, 'transparent']];
  const far = 30 * c.w;
  const gap = border ? m.surfaceGap / c.dpr : 0;
  const order = f.docks.map((q) => q.id);
  for (const id of order.slice(order.indexOf(d.id))) {
    for (const e of f.edges) if (e.dock === id) svg.box(deep(e.side, e.px, gap, far), { fill: [{ deg: INTO[e.side], stops: fall }] });
    for (const j of f.joints) {
      if (j.dock !== id || j.kind === 'through') continue;
      const { x, y, w: E } = j.px;
      if (j.kind === 'concave') {
        svg.box({ x: x + gap, y, w: far, h: E }, { fill: [{ deg: 90, stops: fall }] });
        svg.box({ x, y: y + E - gap - far, w: E, h: far }, { fill: [{ deg: 0, stops: fall }] });
        continue;
      }
      // Round the game's corner: a quarter of a circle.
      const r = { x: j.dx > 0 ? x : x - far, y: j.dy > 0 ? y : y - far, w: far + E, h: far + E };
      svg.box(r, { fill: [{ rx: far, ry: far, cx: j.dx > 0 ? gap : r.w - gap, cy: j.dy > 0 ? gap : r.h - gap, stops: fall }] });
    }
  }
}

export function lightEdges(art: DockArt): void {
  const { ink, f, m, c } = art;
  const { metal, light, plain } = ink;
  const [near, mid] = light ? ['rgba(255,255,255,0.6)', 'rgba(255,255,255,0.14)'] : plain ? [thin(glowOf(ink), 0.2), thin(glowOf(ink), 0.06)] : [thin(metal.lamp, 0.17), thin(metal.lamp, 0.05)];
  // Clear over the weather the line stands alone against the sky.
  const more = ink.sky && ink.clear;
  const line = light ? thin(metal.lo, more ? 0.4 : 0.3) : plain ? thin(PLAIN, more ? 0.4 : 0.28) : thin(metal.lamp, more ? 0.36 : 0.24);
  const stripes: Stripe[] = [];
  const n = m.E - m.free;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const color = t < 0.55 ? mixSrgb(mid, t / 0.55, near) : thin(mid, (1 - t) / 0.45);
    stripes.push([m.free + i, 1, ink.clear ? thin(color, 0.6) : color]);
  }
  stripes.push([m.free, m.hair, line]);
  for (const e of f.edges) putStripes(art, e.side, e.px, stripes);
  f.joints.forEach((j, i) => {
    if (j.arms.length === 0) return;
    pin(art, `joint${i}`, j.px, (svg) => putArms(svg, j, c.dpr, () => stripes));
  });
  // The headings' lines run on to the lit one, with a dot on it.
  const { far, dot, lip } = lines(ink);
  const [hair, top] = [m.hair / c.dpr, headMid(c)];
  const at = (m.free + m.hair / 2) / c.dpr;
  f.nodes.forEach((q, i) => {
    pin(art, `node${i}`, q.px, (svg, b) => {
      const left = q.gameEnd === 'l';
      const x = left ? at : b.w - at;
      const run = { x: left ? x : 0, y: top, w: left ? b.w - x : x, h: hair };
      if (lip) svg.box({ ...run, y: run.y + hair }, { fill: [lip] });
      svg.box(run, { fill: [far] });
      svg.box(b, { fill: [{ rx: 1.7, ry: 1.7, cx: x, cy: top + hair / 2, stops: [[0, dot], [1.1 / 1.7, dot], [1, 'transparent']] }] });
    });
  });
}

/** The line through a heading: beside the title, far from it, its dot, its lip. */
function lines({ metal, light, plain, sky, clear }: DockInk): { lit: string; far: string; dot: string; lip: string | null } {
  const more = sky && clear;
  if (light) return { lit: thin(metal.lo, more ? 0.56 : 0.38), far: thin(metal.lo, more ? 0.18 : 0.1), dot: thin(metal.lo, 0.62), lip: 'rgba(255,255,255,0.55)' };
  return plain ? { lit: more ? thin(metal.lamp, 0.46) : thin(PLAIN, 0.34), far: more ? thin(metal.lamp, 0.16) : thin(PLAIN, 0.08), dot: thin(PLAIN, 0.48), lip: null } : { lit: thin(metal.lamp, more ? 0.46 : 0.3), far: thin(metal.lamp, more ? 0.16 : 0.07), dot: thin(metal.lamp, 0.42), lip: null };
}
/** The row's middle (`--dock-head-mid`). */
const headMid = (c: CellPx): number => Math.ceil((c.h * c.dpr) / 2) / c.dpr;

export function lightHead(h: Head, ink: DockInk, c: CellPx): Svg {
  const { metal: m, light, clear, plain } = ink;
  const font = { ...display(titlePx(c.h), 0.08), whole: true };
  const gap = 0.65 * font.size;
  const svg = new Svg({ x: 0, y: -4, w: h.w, h: c.h + 12 }, c.dpr);
  const x = h.x + gap;
  if (h.border) {
    const { lit, far, lip } = lines(ink);
    const [hair, y] = [Math.max(1, Math.round(c.dpr)) / c.dpr, headMid(c)];
    const from = x + width(font, h.title) + gap;
    const long = h.w - from;
    const line = (b: Rect, stops: Stop[]): void => {
      if (lip) svg.box({ ...b, y: b.y + hair }, { fill: [lip] });
      svg.box(b, { fill: [{ deg: 90, stops }] });
    };
    line({ x: 0, y, w: h.x, h: hair }, [[0, far], [1, lit]]);
    if (long > 0) {
      const [a, z] = [(5 * c.w) / long, (16 * c.w) / long];
      const stops: Stop[] = a >= 1 ? [[0, lit], [1, mixSrgb(thin(lit, 0.4), 1 / a, lit)]] : z >= 1 ? [[0, lit], [a, thin(lit, 0.4)], [1, mixSrgb(far, (1 - a) / (z - a), thin(lit, 0.4))]] : [[0, lit], [a, thin(lit, 0.4)], [z, far], [1, far]];
      line({ x: from, y, w: long, h: hair }, stops);
    }
  }
  const shadow: Shadow[] = light
    ? [{ y: 1, color: 'rgba(255,255,255,0.7)' }, ...(clear ? [{ blur: 4, color: 'rgba(255,253,245,0.9)' }] : [])]
    : clear
      ? [{ blur: 2, color: '#000000' }, { blur: 5, color: '#000000' }, { y: 1, blur: 1, color: '#000000' }]
      : [{ blur: 0.5 * c.h, color: plain ? thin(lch(m.lamp, 0.78, (v) => v * 0.5), 0.34) : thin(m.lamp, 0.5) }];
  faded(svg, h, c, () => svg.text(x, titleBase(font.size, c.h), h.title, font, { color: light ? ink.ink : mixSrgb(m.lamp, 0.75, '#ffffff'), shadow }));
  if (h.hot) {
    const [hi, lo] = light ? ['rgba(255,255,255,0.9)', thin(ink.ink, 0.8)] : [thin(lch(m.lamp, 0.82, (v) => v * 0.6), 0.6), 'rgba(0,0,0,0.7)'];
    studs(h, c, (b) =>
      svg.box(b, {
        fill: [
          { rx: 1.4, ry: 1.4, cx: 2.5, cy: 1.6, stops: [[0, hi], [0.9 / 1.4, hi], [1, 'transparent']] },
          { rx: 1.6, ry: 1.6, cx: 2.5, cy: 2.6, stops: [[0, lo], [1.1 / 1.6, lo], [1, 'transparent']] },
        ],
      }));
  }
  return svg;
}
