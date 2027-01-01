// Braid (src/layout/dock-themes/braid.css): dark tan leather whose edge is
// cut to the bold two-strand braid that lies on it toward the game, scored
// separators, titles on small paper labels. The braid and the leather are
// the web client's own drawings, read from its style sheets.

import type { DockPx, EdgePx, JointPx } from '../../../src/layout/dock-frame';
import theme from '../../../src/layout/dock-themes/braid.css?raw';
import drawings from '../../../src/layout/dock-themes/braid.gen.css?raw';
import { type BraidRun, braidRuns, jointCut, stripCut } from '../../../src/layout/dock-themes/braid-path';
import { inkedImage } from '../../../src/layout/dock-themes/texture';
import { stripTransform } from '../../../src/layout/dock-layer';
import { titlePx } from '../../../src/panes/frame';
import type { CellPx } from '../sheets';
import { type DockArt, type DockInk, type Head, across, faded, pin, putArms, putSeps, titleBase } from './dock-parts';
import { lab, lch, mixLab, mixSrgb, thin } from './ink';
import { type Rect, Svg, display, width } from './svg';

/** The value of `--<name>` in a style sheet. */
const value = (css: string, name: string): string => new RegExp(`--${name}:\\s*(url\\("[^"]*"\\)|[^;]*);`).exec(css)?.[1] ?? '';
/** A `url("data:image/svg+xml,…")` as its SVG, laid into a box. */
const placed = (url: string, b: Rect): string => {
  const svg = decodeURIComponent(/^url\("data:image\/svg\+xml,(.*)"\)$/s.exec(url)?.[1] ?? '');
  const own = /^<svg [^>]*?width='([\d.]+)' height='([\d.]+)'/.exec(svg);
  const box = / viewBox='([^']*)'/.exec(svg)?.[1] ?? `0 0 ${own?.[1]} ${own?.[2]}`;
  return `<svg x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" viewBox="${box}" preserveAspectRatio="none">${svg.slice(svg.indexOf('>') + 1)}`;
};
const PERIODS = Number(value(drawings, 'braid-periods'));
const MARGIN = Number(value(drawings, 'braid-margin'));

const penOf = ({ metal, light, plain }: DockInk): string => (light ? metal.iron : lch(metal.lamp, plain ? 0.75 : 0.8, (c) => c * (plain ? 0.72 : 0.75)));
/** `oklch(L C H)`, H in degrees. */
const oklch = (L: number, c: number, h: number, a = 1): string => lab(L, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180), a);
/** The label's paper, its lower side, its ink. (A docked pane knows its dock's lamp only: Plain's pen is the others'.) */
const paperOf = ({ metal, light }: DockInk): [string, string, string] => {
  const pen = lch(metal.lamp, 0.8, (c) => c * 0.75);
  const ink = oklch(0.3, 0.05, 50);
  return light ? [oklch(0.985, 0.012, 88), oklch(0.93, 0.025, 82), ink] : [mixLab(oklch(0.83, 0.04, 84), 0.82, pen), mixLab(oklch(0.74, 0.045, 78), 0.82, pen), ink];
};
/** The hover buttons on a docked pane. */
export const braidButtons = (ink: DockInk): string => thin(paperOf(ink)[0], 0.7);

export function braidSurface(svg: Svg, d: DockPx, { ink }: DockArt): void {
  const b = d.px;
  const { light } = ink;
  svg.box(b, { fill: [ink.fill] });
  const thinner = ink.glass ? (light ? 0.65 : 0.6) : 1;
  svg.group(`opacity="${thinner}"`, () => {
    if (light) svg.box(b, { fill: ['rgba(255,253,245,0.3)'] });
    svg.box(b, { fill: [light ? thin(oklch(0.66, 0.08, 65), 0.12) : thin(oklch(0.5, 0.07, 55), 0.09)] });
    tiled(svg, 'braid-mottle', 800, b, light ? 0.09 : 0.07);
  });
  svg.group(`opacity="${thinner}"`, () => svg.box(b, { fill: [{ rx: b.w * 1.2, ry: b.h * 0.7, cx: b.w / 2, cy: b.h * 0.4, stops: [[0, 'transparent'], [0.5, 'transparent'], [1, light ? 'rgba(110,75,30,0.12)' : 'rgba(0,0,0,0.22)']] }] }));
}
/** The leather's fine grain, in the window's own px. */
export function braidGrain(d: DockPx, art: DockArt, cut: boolean): Svg {
  const { ink, c } = art;
  const svg = new Svg(d.px, c.dpr);
  const draw = (): void => tiled(svg, 'braid-pebble', 200, svg.area, (ink.light ? 0.08 : 0.32) * (ink.glass ? (ink.light ? 0.65 : 0.6) : 1));
  if (cut) braidCut(svg, art, draw);
  else draw();
  return svg;
}
/** A drawing of `side` px over `b`, held by the window's corner. */
function tiled(svg: Svg, name: string, side: number, b: Rect, opacity: number): void {
  const paint = svg.def((id) => `<pattern id="${id}" patternUnits="userSpaceOnUse" x="0" y="0" width="${side}" height="${side}">${placed(value(theme, name), { x: 0, y: 0, w: side, h: side })}</pattern>`);
  svg.raw(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${paint}" opacity="${opacity}"/>`);
}

/** Draws the leather without what lies beyond the braid's outer line: there the weather shows. */
export function braidCut(svg: Svg, { f, m, c }: DockArt, draw: () => void): void {
  const lane = m.E / c.dpr;
  const runs = braidRuns(f.edges, lane);
  const cuts = [...f.edges.map((e, i): [Rect, string] => [e.px, stripCut(e, runs[i]!, lane, e.px)]), ...f.joints.filter((j) => j.arms.length).map((j): [Rect, string] => [j.px, jointCut(j, lane, j.px)])];
  const { x, y, w, h } = svg.area;
  const mask = svg.def((id) => `<mask id="${id}" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${cuts.map(([b, d]) => `<path transform="translate(${b.x} ${b.y})" d="${d}" fill="#000"/>`).join('')}</mask>`);
  svg.group(`mask="${mask}"`, draw);
}

export function braidEdges(art: DockArt): void {
  const { ink, f, m, c } = art;
  const { light, clear } = ink;
  const pen = penOf(ink);
  const hair = light ? thin(ink.engrave, 0.4) : thin(pen, 0.3);
  const lane = m.E / c.dpr;
  const line = m.marks.at(-1)!;
  const runs = braidRuns(f.edges, lane);
  const drawing = (name: string): string => inkedImage(value(drawings, name), pen) ?? '';
  // What the braid casts on the page and the leather.
  const cast: [number, string][] = light ? [[0.4, ink.engrave], [0.4, ink.engrave], clear ? [1.5, 'rgba(255,253,245,0.9)'] : [1, 'rgba(50,35,10,0.32)']] : clear ? [[1.5, 'rgba(0,0,0,0.9)'], [1, 'rgba(0,0,0,0.7)']] : [];
  const sheet = (key: string, b: Rect, cut: string, draw: (svg: Svg, b: Rect) => void): void =>
    pin(art, key, b, (svg, own) => {
      // The leather ends at the braid's outer line: the page beyond it (with weather: `braidCut`).
      if (!clear && !ink.sky) svg.raw(`<path d="${cut}" fill="${ink.page}"/>`);
      if (!cast.length) return void draw(svg, own);
      const drops = cast.map(([blur, color]) => {
        const [, rgb, a] = /^rgba\((\d+,\d+,\d+),([\d.]+)\)$/.exec(color)!;
        return `<feDropShadow dx="0" dy="0" stdDeviation="${blur}" flood-color="rgb(${rgb})" flood-opacity="${a}"/>`;
      });
      const { x, y, w, h } = svg.area;
      const filter = svg.def((id) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}" color-interpolation-filters="sRGB">${drops.join('')}</filter>`);
      svg.group(`filter="${filter}"`, () => draw(svg, own));
    }, cast.length ? 6 : 0);
  const strip = (e: EdgePx, run: BraidRun, i: number): void =>
    sheet(`strip${i}`, e.px, stripCut(e, run, lane, e.px), (svg, b) => {
      svg.box(across(e.side, b, line.at, line.px, c.dpr), { fill: [hair] });
      const long = e.axis === 'v' ? b.h : b.w;
      // Tile by tile, turned with the strip. (Not a pattern: resvg cuts one's filter at the sheet's own size.)
      const wide = run.per * PERIODS;
      const tiles: string[] = [];
      for (let x = -(run.phase % wide); x < long; x += wide) tiles.push(placed(drawing('braid-band'), { x, y: 0, w: wide, h: lane }));
      svg.clip(b, () => svg.raw(`<g transform="${stripTransform(e.side, lane).replace('none', 'translate(0 0)')}">${tiles.join('')}</g>`));
    });
  f.edges.forEach((e, i) => strip(e, runs[i]!, i));
  const joint = (j: JointPx, i: number): void =>
    sheet(`joint${i}`, j.px, jointCut(j, lane, j.px), (svg, b) => {
      putArms(svg, j, c.dpr, () => [[line.at, line.px, hair]]);
      const E = b.w;
      const wide = (MARGIN * E) / 10;
      const [sx, sy] = j.kind === 'concave' ? [1, 1] : [j.dx > 0 ? 1 : -1, j.dy < 0 ? 1 : -1];
      svg.clip(b, () => svg.raw(`<g transform="translate(${E / 2} ${E / 2}) scale(${sx} ${sy})">${placed(drawing(j.kind === 'concave' ? 'braid-elbow' : 'braid-corner'), { x: -E / 2 - wide, y: -E / 2 - wide, w: E + 2 * wide, h: E + 2 * wide })}</g>`));
    });
  f.joints.forEach((j, i) => j.arms.length && joint(j, i));
  if (light) putSeps(art, clear ? thin(pen, 0.4) : thin(ink.metal.lo, 0.34), clear ? 'rgba(255,253,245,0.6)' : 'rgba(255,255,255,0.65)');
  else putSeps(art, clear ? thin(pen, 0.3) : 'rgba(0,0,0,0.6)', clear ? 'rgba(0,0,0,0.55)' : thin(pen, 0.15));
}

/** The title on its label; clear: the label's outline. On hover three stitches. */
export function braidHead(h: Head, ink: DockInk, c: CellPx): Svg {
  const { light, clear } = ink;
  const [paper, low, pen] = paperOf(ink);
  const font = { ...display(titlePx(c.h), 0.13), whole: true };
  // (On whole px, as Chromium lays a box of text.)
  const label = { x: 2, y: 2, w: Math.round(12 + width(font, h.title) - 0.13 * font.size), h: c.h - 4 };
  const svg = new Svg({ x: 0, y: 0, w: h.hot ? h.w : Math.min(h.w, Math.ceil(label.x + label.w + 6)), h: c.h + 2 }, c.dpr);
  faded(svg, h, c, () => {
    if (clear) svg.box(label, { r: 1, border: light ? thin(pen, 0.4) : thin(paper, 0.45) });
    else svg.box(label, {
      r: 1,
      fill: [{ deg: 180, stops: [[0, paper], [0.6, paper], [1, low]] }],
      shadow: light
        ? [{ spread: 0.5, color: thin(ink.engrave, 0.35) }, { y: 1, blur: 1.5, color: 'rgba(60,40,10,0.35)' }, { blur: 2, color: oklch(0.6, 0.05, 70, 0.45), inset: true }]
        : [{ y: 1, blur: 1.5, color: 'rgba(0,0,0,0.65)' }, { blur: 2, color: oklch(0.6, 0.05, 70, 0.6), inset: true }],
    });
    const shadow = light
      ? clear
        ? [{ blur: 2, color: 'rgb(255,253,245)' }, { blur: 5, color: 'rgba(255,253,245,0.8)' }, { y: 1, color: 'rgba(255,255,255,0.7)' }]
        : [{ y: 1, color: 'rgba(255,255,255,0.6)' }]
      : clear
        ? [{ blur: 2, color: '#000000' }, { blur: 5, color: '#000000' }, { y: 1, blur: 1, color: '#000000' }]
        : [];
    svg.text(8, 2 + titleBase(font.size, c.h - 2), h.title, font, { color: clear && !light ? paper : pen, shadow });
  });
  if (h.hot) {
    const [x, y] = [Math.floor(h.w / 2 - 8), Math.floor(c.h / 2 - 3)];
    const [thread, under] = light
      ? clear ? [ink.metal.lo, 'rgba(255,253,245,0.9)'] : [thin(ink.metal.lo, 0.8), 'rgba(255,255,255,0.75)']
      : [thin(paper, clear ? 0.85 : 0.62), clear ? 'rgba(0,0,0,0.8)' : 'rgba(0,0,0,0.47)'];
    const d = [0, 5, 10].map((o) => `M${1.3 + o} 1.3l3.4 3.4M${4.7 + o} 1.3l-3.4 3.4`).join('');
    for (const [dy, color] of [[1, under], [0, thread]] as const) svg.drawing(x, y + dy, 16, 16, `<path d="${d}"/>`, mixSrgb(color, 1, color), 1);
  }
  return svg;
}
