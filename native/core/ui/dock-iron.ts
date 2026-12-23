// Iron (src/layout/dock-themes/iron.css): the lantern's light on the
// surface, its band of iron toward the game with brackets and rivets at the
// corners, scored separators, titles engraved between two forged rules.

import type { DockPx, EdgePx, JointPx, Side } from '../../../src/layout/dock-frame';
import type { StripRole } from '../../../src/layout/dock-themes/metrics';
import { titlePx } from '../../../src/panes/frame';
import type { CellPx } from '../sheets';
import { type DockArt, type DockInk, type Head, type Stripe, across, faded, pin, putArms, putSeps, putStripes, studs, titleBase } from './dock-parts';
import { type Metal, lch, mixSrgb, thin } from './ink';
import { type Rect, type Stop, Svg, display, width } from './svg';

const rivet = (m: Metal, light: boolean): Stop[] => {
  const pin = light ? '#ffffff' : mixSrgb(m.lamp, 0.7, '#ffffff');
  return [[0, pin], [0.3, pin], [0.52, m.lo], [0.74, m.lo], [0.96, 'transparent']];
};

export function ironSurface(svg: Svg, d: DockPx, { ink, c }: DockArt): void {
  const b = d.px;
  const { lamp } = ink.metal;
  svg.box(b, ink.light
    ? {
        fill: [
          { rx: b.w * 0.42, ry: 3 * c.h, cx: b.w / 2, cy: 0, stops: [[0, 'rgba(255,255,255,0.3)'], [1, 'transparent']] },
          { rx: b.w * 1.25, ry: b.h * 0.9, cx: b.w / 2, cy: b.h * 0.35, stops: [[0, 'rgba(255,253,245,0.42)'], [0.6, 'rgba(255,253,245,0.26)'], [1, 'rgba(255,253,245,0.2)']] },
          ink.fill,
        ],
        shadow: [{ blur: 1.2 * c.h, color: ink.shade, inset: true }],
      }
    : {
        fill: [{ rx: b.w * 1.2, ry: b.h * 0.8, cx: b.w / 2, cy: 0, stops: [[0, thin(lamp, 0.09)], [0.55, thin(lamp, 0.03)], [0.88, 'transparent']] }, ink.fill],
        shadow: [{ blur: 1.3 * c.h, color: `rgba(0,0,0,${ink.sky && ink.glass ? 0.35 : 0.55})`, inset: true }],
      });
}

/** Where a stripe of the band begins, device px from the game. */
const at = ({ m }: DockArt, role: StripRole, last = false): number => m.marks.filter((k) => k.role === role).at(last ? -1 : 0)?.at ?? 0;
/** The band has its contours, and so room for rivets: from the lit hairline to the dark one (logical px). */
function rivetOf(art: DockArt): { from: number; size: number } | null {
  if (art.m.marks.length <= 5) return null;
  const from = at(art, 'hair-game');
  return { from: from / art.c.dpr, size: (at(art, 'contour', true) - from) / art.c.dpr };
}
const stud = (svg: Svg, { ink }: DockArt, x: number, y: number, size: number): void =>
  void svg.box({ x, y, w: size, h: size }, { fill: [{ rx: size / 2, ry: size / 2, cx: size / 2, cy: size / 2, stops: rivet(ink.metal, ink.light) }] });
/** The rivet of a joint, in the joint's own box. */
export function ironRivet(svg: Svg, art: DockArt, j: JointPx): void {
  const r = rivetOf(art);
  if (r) stud(svg, art, j.dx > 0 ? r.from : j.px.w - r.from - r.size, j.dy > 0 ? r.from : j.px.h - r.from - r.size, r.size);
}
/** Whether the corners' brackets run on along a strip, from its start and its end. */
function brackets({ f }: DockArt, e: EdgePx): [boolean, boolean] {
  const v = e.axis === 'v';
  const bent = f.joints.some((j) => j.kind === 'concave' && j.dock === e.dock);
  return [e.meetsA === 'joint' && !(v && e.toward === 'input'), e.meetsB === 'joint' && !(v && e.toward === 'game' && !bent)];
}
const bracketLong = ({ m }: DockArt): number => Math.round((1.3 * m.E) / m.hair) * m.hair;
/** What brackets and rivets cover of a strip's ends, logical px. */
export function ironEnds(art: DockArt, e: EdgePx): [number, number] {
  const [a, b] = brackets(art, e);
  const long = bracketLong(art) / art.c.dpr;
  const r = rivetOf(art);
  const pinned = r ? r.from + r.size : 0;
  return [a ? long : e.meetsA === 'screen' ? pinned : 0, b ? long : e.meetsB === 'screen' ? pinned : 0];
}

export function ironEdges(art: DockArt): void {
  const { ink, f, m, c } = art;
  const { metal, light } = ink;
  const { dpr } = c;
  const lit = light ? 'rgba(255,255,255,0.75)' : thin(metal.hi, 0.8);
  const dark = light ? thin(metal.lo, 0.45) : metal.lo;
  const bracket = mixSrgb(metal.hi, light ? 0.55 : 0.75, metal.iron);
  const [p2, p4] = [at(art, 'body-game'), at(art, 'hair-pane')];
  const stripes = (side: Side, iron: string): Stripe[] => {
    const first = side === 'l' || side === 't';
    const out: Stripe[] = [];
    let contours = 0;
    for (const { role, at: a, px } of m.marks) {
      if (role === 'glow') out.push([a, px, light ? 'rgba(255,255,255,0.55)' : thin(metal.lamp, 0.16)]);
      else if (role === 'contour') out.push([a, px, light ? (contours++ ? thin(metal.lo, 0.75) : ink.engrave) : 'rgba(0,0,0,0.9)']);
      else out.push([a, px, role === 'line' ? metal.hi : iron]);
      if (role === 'hair-game') out.push([a, px, first ? lit : dark]);
      if (role === 'hair-pane') out.push([a, px, first ? dark : lit]);
    }
    // The body: shaded toward the game, lit toward the panes.
    const n = p4 - p2;
    for (let i = 0; i < n; i++) {
      const t = i < m.hair ? 0 : i >= n - m.hair ? 1 : (i + 0.5 - m.hair) / (n - 2 * m.hair);
      out.push([p2 + i, 1, mixSrgb('rgba(255,255,255,0.08)', t, 'rgba(0,0,0,0.14)')]);
    }
    return out;
  };
  for (const e of f.edges) putStripes(art, e.side, e.px, stripes(e.side, metal.iron));
  // The brackets run on out of the corners along the band's body.
  const bk = bracketLong(art);
  const end = light ? ink.engrave : 'rgba(0,0,0,0.75)';
  for (const e of f.edges) {
    const v = e.axis === 'v';
    const run = (atEnd: boolean): void => {
      const b = across(e.side, e.px, p2, p4 - p2, dpr);
      const part = (from: number, px: number, color: string): void => {
        const [a, n] = [(atEnd ? -from - px : from) / dpr, px / dpr];
        const o = atEnd ? (v ? b.y + b.h : b.x + b.w) : v ? b.y : b.x;
        art.patches.push(v ? [b.x, o + a, b.w, n, color] : [o + a, b.y, n, b.h, color]);
      };
      part(0, bk - m.hair, bracket);
      part(bk - m.hair, m.hair, end);
    };
    const [a, z] = brackets(art, e);
    if (a) run(false);
    if (z) run(true);
  }
  // Rivets at the corners and where the band runs into the screen.
  f.joints.forEach((j, i) => {
    if (j.arms.length === 0) return;
    pin(art, `joint${i}`, j.px, (svg) => {
      putArms(svg, j, dpr, (side) => stripes(side, bracket));
      ironRivet(svg, art, j);
    });
  });
  const r = rivetOf(art);
  if (r) f.edges.forEach((e, i) => {
    const { from: rc, size } = r;
    const b = across(e.side, e.px, rc * dpr, size * dpr, dpr);
    const one = (key: string, x: number, y: number): void => pin(art, key, { x, y, w: size, h: size }, (svg) => stud(svg, art, 0, 0, size));
    const v = e.axis === 'v';
    if (e.meetsA === 'screen') one(`${i}a`, v ? b.x : b.x + rc, v ? b.y + rc : b.y);
    if (e.meetsB === 'screen') one(`${i}b`, v ? b.x : b.x + b.w - rc - size, v ? b.y + b.h - rc - size : b.y);
  });
  if (light) putSeps(art, thin(ink.engrave, 0.32), 'rgba(255,255,255,0.6)');
  else if (ink.clear) putSeps(art, thin(metal.hi, 0.9), 'rgba(0,0,0,0.6)');
  else putSeps(art, 'rgba(0,0,0,0.8)', thin(metal.hi, 0.55));
}

/** The title between its rules, the light over it, and on hover six rivets. */
export function ironHead(h: Head, ink: DockInk, c: CellPx): Svg {
  const { metal: m, light, clear, plain } = ink;
  const font = { ...display(titlePx(c.h), 0.08), whole: true };
  const [rw, rh] = [5.5 * c.w, 2.6 * c.h];
  const tw = Math.min(width(font, h.title), h.w - 24);
  const right = Math.max(0, Math.min(2.4 * c.w, h.w - 15 - tw - 6));
  const area: Rect = { x: 0, y: 0, w: h.hot ? h.w : Math.min(h.w, Math.ceil(Math.max(2 * rw, 15 + tw + 6 + right + 2))), h: Math.ceil(rh + 2) };
  const svg = new Svg(area, c.dpr);
  if (!clear) svg.box(area, { fill: [{ rx: rw, ry: rh, cx: rw, cy: 0, stops: [[0, light ? 'rgba(255,255,255,0.4)' : thin(m.lamp, 0.14)], [1, 'transparent']] }] });
  const pen = light ? lch(ink.border, 0.27, (v) => Math.min(v * 0.9, 0.06)) : mixSrgb(lch(m.lamp, plain ? 0.75 : 0.8, (v) => v * (plain ? 0.72 : 0.75)), 0.88, '#ffffff');
  faded(svg, h, c, () => {
    // The rules stand on the row's middle less one px (iron.css: the box's last px is empty).
    const top = (c.h - 1) / 2 - 2;
    const lit = light ? 'rgba(255,255,255,0.85)' : m.hi;
    const bars: [number, string][] = [[-1, lit], [0, lit], [1, m.iron], [2, m.lo]];
    // (Their drop shadows in iron.css never show: the clip cuts them off.)
    const rule = (d: string): void => {
      const clip = svg.def((id) => `<clipPath id="${id}"><path d="${d}"/></clipPath>`);
      svg.group(`clip-path="${clip}"`, () => bars.forEach(([dy, color]) => svg.box({ x: 0, y: Math.round(top) + dy, w: area.w, h: 1 }, { fill: [color] })));
    };
    rule(`M3 ${top + 1.5}L10 ${top}V${top + 3}Z`);
    const tail = Math.round(15 + tw + 6);
    if (right > 2) rule(`M${tail} ${top}L${tail + right} ${top + 1.5}L${tail} ${top + 3}Z`);
    const shadow = light
      ? [{ y: 1, color: 'rgba(255,255,255,0.7)' }]
      : clear
        ? [{ y: -1, color: 'rgba(0,0,0,0.85)' }, { blur: 2, color: '#000000' }, { blur: 5, color: '#000000' }, { y: 1, blur: 1, color: '#000000' }]
        : [{ y: -1, color: 'rgba(0,0,0,0.85)' }, { y: 1, color: thin(lch(m.lamp, plain ? 0.75 : 0.8, (v) => v * (plain ? 0.72 : 0.75)), 0.22) }, { blur: 3, color: 'rgba(0,0,0,0.7)' }];
    // (A line of one em round the letters, in a box whose last px is empty.)
    svg.text(15, titleBase(font.size, c.h - 1), h.title, font, { color: pen, shadow });
  });
  if (h.hot) {
    const [stud, body, rim] = light ? [m.iron, mixSrgb(m.iron, 0.55, m.lo), ink.engrave] : [m.hi, m.iron, 'rgba(0,0,0,0.85)'];
    const pin = light ? '#ffffff' : mixSrgb(m.hi, 0.55, '#ffffff');
    studs(h, c, (b) =>
      svg.box(b, {
        fill: [
          { rx: 1, ry: 1, cx: 2.1, cy: 1.52, stops: [[0, pin], [0.5, pin], [0.9, 'transparent']] },
          { rx: 2, ry: 2, cx: 2.5, cy: 2, stops: [[0, stud], [0.45, stud], [0.6, body], [0.75, rim], [0.95, 'transparent']] },
        ],
      }));
  }
  return svg;
}
