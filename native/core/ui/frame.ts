// A floating pane's frame as the web client draws it (src/panes/frame.ts,
// src/layout/layout.css): a band of iron with riveted corner brackets, a
// hood on it with the title, and a window lit by the lamp; on a light pane
// pewter and brass round parchment. Two sheets: the window's soft light,
// which needs few px, and the iron over its edge.

import { type FrameGeometry, type FramePlate, HOOD_PAD, fitTitle, frameArm, frameGeometry, frameHolePath, framePlate, frameRimPath, frameSeams, hoodRoom, titlePx } from '../../../src/panes/frame';
import type { CellPx } from '../sheets';
import { type Metal, lch, mixLab, mixSrgb, thin } from './ink';
import { type Font, type Layer, type Rect, type Shadow, type Stop, Svg, corners, display, width } from './svg';

/** The label's fade before the hover set over the hood, and the least of it that is left to read, cells (src/panes/pane.ts). */
const COVER_FADE = 1.5;
const COVER_KEEP = 2;

export interface FrameShape {
  g: FrameGeometry;
  plate: FramePlate | null;
  title: string;
  font: Font;
  /** The pane, and the frame's box in it. */
  w: number;
  h: number;
  fw: number;
  fh: number;
}

/** The frame of a pane at `box` (logical px). `hover`: cells at the right end that its buttons take. */
export function frameShape(box: Rect, label: string, c: CellPx, hover: number): FrameShape {
  const g = frameGeometry(box, c.w, c.h, c.dpr);
  const font: Font = { ...display(titlePx(c.h), 0.08), whole: true };
  const wide = (t: string): number => width(font, t) - 0.08 * font.size;
  const title = fitTitle(label, hoodRoom(box, g, c.w), wide);
  const plate = title ? framePlate(box, g, c.w, c.h, wide(title), c.dpr, hover > 0 ? box.w - hover * c.w : Infinity) : null;
  return { g, plate, title: plate ? title : '', font, w: box.w, h: box.h, fw: box.w - g.l - g.r, fh: box.h - g.top - g.b };
}
/** Where the hood ends, and how far the hover set may cover it, px from the pane's left edge (0: no hood). */
export const hoodEnd = ({ g, plate }: FrameShape): number => (plate ? g.l + plate.x1 : 0);
export const hoodKeep = ({ g, plate }: FrameShape, c: CellPx): number => (plate ? g.l + plate.x0 + HOOD_PAD * c.w : 0);
/** The inside of the band. */
export const holeOf = ({ g, fw, fh }: FrameShape): Rect => ({ x: g.l + g.t, y: g.top + g.t, w: fw - 2 * g.t, h: fh - 2 * g.t });

/** What is left of the pane's own colour over the weather, where what is behind is blurred (weather.css, app/src/glass.rs). */
const GLASS = 0.55;

export interface FrameInk {
  metal: Metal;
  border: string;
  light: boolean;
  clear: boolean;
  /** The pane's fill. */
  bg: string;
  /** There is weather behind the pane, and its glass lets it through. */
  sky?: boolean;
}
export const engrave = (b: string): string => lch(b, 0.24, (v) => Math.min(v * 0.5, 0.035), 0.85);
const inkOf = (b: string): string => lch(b, 0.3, (v) => Math.min(v * 0.9, 0.06));
/** `--shade`: the edge of a light window. */
const shade = (b: string, part = 1): string => thin(mixLab(lch(b, 0.48, (v) => Math.min(v * 1.2, 0.07)), 0.5, '#7a5a2a'), 0.2 * part);

/** The window's fill, its light and the shade at its edges. No frame: over the whole pane, without the fill (which the window paints; over weather it is here too). */
export function windowSheet(b: Rect, framed: boolean, k: FrameInk, c: CellPx): Svg {
  const { lamp } = k.metal;
  // Under the band too: its own edge is not drawn as sharply as the iron's.
  const area = framed ? { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 } : b;
  const s = new Svg(area);
  const at = (rx: number, ry: number, cy: number, stops: Stop[]): Layer => ({ rx: b.w * rx, ry, cx: b.w / 2 + b.x - area.x, cy: cy + b.y - area.y, stops });
  const fill: Layer[] = [];
  const edge: Shadow[] = [];
  if (k.light) {
    const warm = (a: number): string => `rgba(255,253,245,${a})`;
    if (framed && !k.clear) fill.push(at(0.42, 3 * c.h, 0, [[0, 'rgba(255,255,255,0.45)'], [1, 'transparent']]));
    if (!k.clear) fill.push(at(1.25, b.h * 0.9, b.h * 0.35, framed ? [[0, warm(0.42)], [0.6, warm(0.26)], [1, warm(0.2)]] : [[0, warm(0.4)], [0.6, warm(0.24)], [1, warm(0.18)]]));
    edge.push(k.clear ? { blur: 0.8 * c.h, color: shade(k.border, 0.7) } : { blur: 1.2 * c.h, color: shade(k.border, framed ? 1 : 0.8) });
  } else {
    if (!k.clear) {
      fill.push(at(0.38, 2.6 * c.h, 0, [[0, thin(lamp, 0.16)], [1, 'transparent']]));
      fill.push(at(1.2, b.h * 0.8, b.h * 0.28, [[0, thin(lamp, 0.19)], [0.55, thin(lamp, 0.06)], [0.88, 'transparent']]));
    }
    edge.push(k.clear ? { blur: c.h, color: thin(lamp, 0.24) } : { blur: (framed ? 1.3 : 1) * c.h, color: `rgba(0,0,0,${framed ? 0.55 : 0.451})` });
  }
  if (!k.clear && (framed || k.sky)) fill.push(k.sky ? thin(k.bg, GLASS) : k.bg);
  if (fill.length) s.box(area, { fill });
  // (The shade is measured from the window's edge; what is under the band is hidden.)
  s.box(b, { shadow: edge.map((q) => ({ ...q, inset: true })) });
  return s;
}

/** The band, the hood and the title. `cover`: where the hover set begins when it lies over the hood, px from the pane's left edge. */
export function rimSheet(f: FrameShape, k: FrameInk, c: CellPx, cover: number | null): Svg {
  const { g, fw, fh, plate: p } = f;
  const { t } = g;
  const { metal: m, light } = k;
  const s = new Svg({ x: 0, y: 0, w: f.w, h: f.h }, 0, c.dpr);
  const hair = Math.max(1, Math.round(c.dpr)) / c.dpr;
  // A browser counts in 64ths of a px and rounds a border's width down.
  const border = Math.max(1, Math.floor((Math.floor(hair * 64) / 64) * c.dpr)) / c.dpr;
  const cut = light ? engrave(k.border) : 'rgba(0,0,0,0.9)';
  const lit = light ? 'rgba(255,255,255,0.75)' : thin(m.hi, 0.8);
  const frame: Rect = { x: g.l, y: g.top, w: fw, h: fh };
  const hole = holeOf(f);
  // The lamp's glow in the gap round the band; on paper a small warm shadow.
  const glow: Shadow = light ? { y: 1, blur: 1.5, color: 'rgba(50,35,10,0.18)' } : k.clear ? { blur: 3, color: thin(m.lamp, 0.2) } : { blur: 2, color: thin(m.lamp, 0.14) };
  s.box(frame, { r: 3, shadow: [glow] });

  const clip = s.def((id) => `<clipPath id="${id}"><path clip-rule="evenodd" d="${frameRimPath(fw, fh, t, p, g.l, g.top)}"/></clipPath>`);
  s.group(`clip-path="${clip}"`, () => {
    const sheen: Layer = { deg: 180, stops: [[0, 'rgba(255,255,255,0.1)'], [0.3, 'transparent'], [1, 'rgba(0,0,0,0.18)']] };
    s.box(frame, { fill: [sheen, m.iron] });
    const arm = frameArm(g, c.dpr);
    const bracket: Stop[] = [[0, m.hi], [1, mixSrgb(m.hi, light ? 0.55 : 0.65, m.iron)]];
    const rivet: Stop[] = light
      ? [[0, thin(m.hi, 0.7)], [0.18, thin(m.hi, 0.7)], [0.3, m.lo], [0.58, m.lo], [0.72, thin(m.lo, 0.4)], [0.92, 'transparent']]
      : [[0, mixSrgb(m.lamp, 0.7, '#ffffff')], [0.3, mixSrgb(m.lamp, 0.7, '#ffffff')], [0.52, m.lo], [0.74, m.lo], [0.96, 'transparent']];
    for (const [right, bottom, deg] of [[0, 0, 135], [1, 0, 225], [0, 1, 45], [1, 1, 315]] as const) {
      const at = (d: number): Rect => ({ x: frame.x + right * (fw - d), y: frame.y + bottom * (fh - d), w: d, h: d });
      s.box(at(arm), { fill: [light ? cut : 'rgba(0,0,0,0.75)'] });
      s.box(at(arm - hair), { fill: [{ deg, stops: bracket }] });
      s.box(at(t), { fill: [{ rx: t / 2, ry: t / 2, cx: t / 2, cy: t / 2, stops: rivet }] });
    }
    // The outer edge: a cut, lit inside it at the top and left, dark at the bottom and right.
    const pad = { x: frame.x + border, y: frame.y + border, w: fw - 2 * border, h: fh - 2 * border };
    s.raw(`<path fill-rule="evenodd" d="${corners(frame, 3)}${corners(pad, 3 - border)}" ${ink(cut)}/>`);
    s.box(pad, { r: 3 - border, shadow: [{ x: hair, y: hair, color: lit, inset: true }, { x: -hair, y: -hair, color: light ? thin(m.lo, 0.45) : m.lo, inset: true }] });
    const seams = frameSeams(fw, fh, t, p);
    s.group(`transform="translate(${g.l} ${g.top})" fill="none" stroke-width="${2 * hair}" stroke-linejoin="miter" stroke-linecap="square"`, () => {
      s.raw(`<path d="${seams.dark}" ${ink(cut, 'stroke')}/><path d="${seams.light}" ${ink(light ? cut : mixSrgb(m.lo, 0.5, '#000000'), 'stroke')}/>`);
    });
  });
  // The hairline at the window's edge.
  const inner = s.def((id) => `<clipPath id="${id}"><path d="${frameHolePath(fw, fh, t, p, g.l, g.top)}"/></clipPath>`);
  s.group(`clip-path="${inner}"`, () =>
    s.box(hole, { shadow: [light ? { y: hair, blur: 1, color: thin(m.lo, 0.35), inset: true } : { spread: hair, color: thin(m.lamp, k.clear ? 0.22 : 0.1), inset: true }] }),
  );
  if (p) hood(s, f, p, k, c, hair, cut, lit, cover === null ? null : cover - g.l);
  return s;
}

function hood(s: Svg, f: FrameShape, p: FramePlate, k: FrameInk, c: CellPx, hair: number, cut: string, lit: string, cover: number | null): void {
  const { g, fw } = f;
  const { metal: m, light } = k;
  const face: Layer[] = light
    ? [{ deg: 180, stops: [[0, 'rgba(255,255,255,0.4)'], [0.55, 'rgba(255,255,255,0.05)'], [1, 'rgba(0,0,0,0.08)']] }, m.iron]
    : [{ deg: 180, stops: [[0, 'rgba(255,255,255,0.08)'], [1, 'rgba(0,0,0,0.15)']] }, m.iron];
  const drop: Shadow = light ? { y: 1, blur: 3, color: 'rgba(50,35,10,0.3)' } : { y: 2, blur: 5, color: 'rgba(0,0,0,0.5)' };
  const lip: Shadow[] = [
    { y: hair, color: cut, inset: true },
    { y: 2 * hair, color: lit, inset: true },
    { y: -hair, color: light ? 'rgba(255,255,255,0.7)' : m.hi, inset: true },
  ];
  const b: Rect = { x: g.l + p.x0, y: g.top, w: p.x1 - p.x0, h: p.y1 };
  s.clip({ x: b.x - 8, y: b.y, w: b.w + 16, h: b.h + 8 }, () => {
    s.box(b, { r: [0, 0, p.r, p.r], fill: face, shadow: [...lip, { spread: hair, color: cut }, drop] });
    const d = Math.max(3, 0.34 * c.w);
    const y = b.y + (b.h - d) / 2 + g.t / 4;
    const pin: Stop[] = [[0, m.lo], [0.52, m.lo], [0.7, thin(m.hi, 0.85)], [0.96, 'transparent']];
    for (const x of [b.x + 0.62 * c.w - d / 2, b.x + b.w - 0.62 * c.w - d / 2]) s.box({ x, y, w: d, h: d }, { fill: [{ rx: d / 2, ry: d / 2, cx: d / 2, cy: d / 2, stops: pin }] });
    // Too little of the label would be left beside the buttons: none of it.
    if (cover !== null && cover - COVER_FADE * c.w - (p.x0 + HOOD_PAD * c.w) < COVER_KEEP * c.w) return;
    const w = width(f.font, f.title) - 0.08 * f.font.size;
    const cap = 0.7 * f.font.size;
    s.text(b.x + (b.w - w) / 2, Math.floor((b.y + (b.h + cap) / 2) * c.dpr) / c.dpr, f.title, f.font, light
      ? { color: inkOf(k.border), shadow: [{ y: 1, color: 'rgba(255,255,255,0.7)' }] }
      : { color: mixSrgb(m.lamp, 0.75, '#ffffff'), shadow: [{ blur: 4, color: thin(m.lamp, 0.85) }, { blur: 10, color: thin(m.lamp, 0.45) }] });
  });
  if (cover === null) return;
  // The hood's own iron comes over the label, and grows to a shelf under the buttons.
  const from = Math.max(b.x, g.l + cover - COVER_FADE * c.w);
  const veil: Rect = { x: from, y: b.y, w: b.x + b.w - from, h: b.h };
  const x1 = from + COVER_FADE * c.w;
  const ramp = s.def((id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${from}" y1="0" x2="${x1}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>`);
  const mask = s.def((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="${veil.x}" y="${veil.y}" width="${veil.w}" height="${veil.h}"><path d="${corners(veil)}" fill="${ramp}"/></mask>`);
  s.group(`mask="${mask}"`, () => s.box(veil, { r: [0, 0, p.r, 0], fill: face, shadow: lip }));
  const x = g.l + cover;
  const shelf: Rect = { x, y: b.y, w: g.l + fw - frameArm(g, c.dpr) - hair - x, h: b.h };
  s.clip({ x, y: b.y, w: shelf.w + 8, h: b.h + 8 }, () => {
    s.box(shelf, { r: [0, 0, p.r, 0], fill: face, shadow: [...lip, { y: hair, color: cut }, { x: hair, color: cut }, drop] });
  });
}
function ink(color: string, what = 'fill'): string {
  const [r, g, b, a = '1'] = color.match(/[\d.]+/g)!;
  return `${what}="rgb(${r},${g},${b})" ${what}-opacity="${a}"`;
}
