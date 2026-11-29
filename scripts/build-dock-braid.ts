// The Braid dock theme's drawings (stage 82 part E2, ADR 0178; the approved
// mock 32 "Flätband", notes/research/dock-mockups/round3-src/variants/32.css,
// whose generator work-24/gen.mjs this re-derives), reproducible:
//
//   node scripts/build-dock-braid.ts
//
// Writes, both committed and compared byte for byte by
// tests/unit/dock-braid-gen.test.ts:
//
//   src/layout/dock-themes/braid.gen.css    the masks as custom properties
//                                           on the braid's docks: the band
//                                           (a tile of PERIODS periods), the
//                                           corner round a corner of the
//                                           game and the elbow
//   src/layout/dock-themes/braid-contour.gen.ts
//                                           the braid's outer contour toward
//                                           the game over one tile, and the
//                                           corner radii, for the surface's
//                                           clip (dock-themes/braid-path.ts)
//
// All drawings are in "lane units": the braid lies in a lane H = 10 units
// thick (the whole strip; its edge line over the drawing's empty top), the
// game at y = H. Two strands wind
// round each other: an eye is EYE units long, a period two eyes. A strand
// swells and is at full strength where it passes over the other, thins,
// dims and is cut short where it passes under. A tile starts in the middle
// of an eye (the strands farthest apart and running straight), so a strip
// with a whole number of periods ends there too and a corner takes the
// strands over. A light jitter of the amplitude per eye and of each eye's
// lozenge, and a pen filter (a slight wobble, a little grain bitten out)
// make it engraved rather than drawn. Seeded: every run writes the same
// bytes.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The lane's thickness (units): the whole strip, the game at y = H; its
 * edge line takes the strip's last px on the panes' side (y < 1 at E 10),
 * over the empty top of the drawing. The braid's middle lies SHIFT below
 * the lane's, so it keeps the mock's size and stands a little apart from
 * the line (the mock drew the line just past the strip).
 */
const H = 10;
const SHIFT = 0.4;
const MID = H / 2 + SHIFT;
/** The bold braid (the owner's choice of round 3's 27): eye length, amplitude, strand widths, periods per tile. */
const EYE = 20;
const AMP = 2.75;
const W_OVER = 2.9;
const W_UNDER = 1.5;
const PERIODS = 8;
/** A strand's opacity where it passes under; the gap cut round the strand passing over it; the lozenge's half axes. */
const UNDER = 0.42;
const CUT = 1.05;
const LOZ = [2.2, 1.35] as const;
/** How far inside the braid's outer edge the surface stops (units), so no sliver of it shows past the pen. */
const INSET = 0.55;
/** The pen's wobble (feDisplacementMap scale, units). */
const WOBBLE = 0.9;

/** The contour's sampling step (units). */
const STEP = 0.5;

const PERIOD = 2 * EYE;
const TILE = PERIOD * PERIODS;
const EYES = 2 * PERIODS;

/** A linear congruential generator, seeded (the mock's seed, so the braid is the approved one). */
function random(seed: number): (a: number, b: number) => number {
  let s = seed >>> 0;
  return (a, b) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return a + (b - a) * (s / 4294967296);
  };
}

/** A number for SVG and CSS: two decimals, no trailing zeros, no leading zero. */
function num(v: number): string {
  const s = String(Number(v.toFixed(2)));
  return s === '-0' ? '0' : s.replace(/^(-?)0\./, '$1.');
}

/** An SVG as a CSS `url()` (the escapes the CSS and the CSP need; Iron's masks are written the same way). */
function svgUrl(svg: string): string {
  const body = svg.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'");
  return `url("data:image/svg+xml,${body}")`;
}

/**
 * The pen: a displacement by low noise (the wobble) and, unless `grain` is
 * off, fine noise bitten out of the line. `tile` stitches the noise so the
 * band repeats seamlessly; `pad` lets the wobble reach past the box.
 */
function pen(w: number, h: number, opts: { tile?: boolean; pad?: number; grain?: boolean } = {}): string {
  const { tile = false, pad = 3, grain = true } = opts;
  const region = tile ? ` x='0' y='0' width='${w}' height='${h}'` : '';
  const stitch = tile ? " stitchTiles='stitch'" : '';
  let f = `<filter id='f' filterUnits='userSpaceOnUse' x='${-pad}' y='${-pad}' width='${w + 2 * pad}' height='${h + 2 * pad}' color-interpolation-filters='sRGB'>`;
  f += `<feTurbulence${region} type='fractalNoise' baseFrequency='.07' numOctaves='2' seed='4'${stitch} result='n'/>`;
  f += `<feDisplacementMap in='SourceGraphic' in2='n' scale='${WOBBLE}' xChannelSelector='R' yChannelSelector='G'${grain ? " result='d'" : ''}/>`;
  if (grain) {
    f += `<feTurbulence${region} type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='11'${stitch}/>`;
    f += `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.3 0 0 -.84' result='g'/>`;
    f += `<feComposite in='d' in2='g' operator='out'/>`;
  }
  return `${f}</filter>`;
}

/** A lozenge centred on (x, y), `along` half long in x (in y when `upright`), `across` half wide. */
function lozenge(x: number, y: number, along: number, across: number, upright = false): string {
  const [hx, hy] = upright ? [across, along] : [along, across];
  return `M${num(x - hx)},${num(y)}L${num(x)},${num(y - hy)}L${num(x + hx)},${num(y)}L${num(x)},${num(y + hy)}Z`;
}

/** The two strands of one tile: their centre lines, widths and outer contour. */
function strands(rnd: (a: number, b: number) => number) {
  const jitter = Array.from({ length: EYES }, () => rnd(-0.14, 0.14));
  const amp = (x: number): number => {
    const e = x / EYE;
    const i = Math.floor(e);
    const u = e - i;
    const at = (k: number): number => jitter[((k % EYES) + EYES) % EYES]!;
    return AMP + at(i) * (1 - u) + at(i + 1) * u;
  };
  /** Strand `s` (+1: A, -1: B): its centre line's y at x. A is over at 1.5 EYE + k PERIOD, B at 0.5 EYE + k PERIOD. */
  const y = (x: number, s: 1 | -1): number => MID + s * amp(x) * Math.cos((Math.PI * x) / EYE);
  const slope = (x: number, s: 1 | -1): number => (y(x + 0.05, s) - y(x - 0.05, s)) / 0.1;
  /** How much strand `s` is "over" at x: 1 where it crosses over the other, 0 where under. */
  const over = (x: number, s: 1 | -1): number => {
    const a = (Math.PI * (x - EYE / 2)) / PERIOD;
    return s > 0 ? Math.sin(a) ** 2 : Math.cos(a) ** 2;
  };
  const width = (x: number, s: 1 | -1): number => W_UNDER + (W_OVER - W_UNDER) * over(x, s);
  /** The ribbon of strand `s` from x0 to x1 as a closed path; `extra` widens it, `fixed` overrides its width. */
  const ribbon = (s: 1 | -1, x0: number, x1: number, extra = 0, fixed?: number): string => {
    const top: string[] = [];
    const bottom: string[] = [];
    for (let x = x0; x <= x1 + 1e-6; x += 0.5) {
      const d = slope(x, s);
      const n = Math.hypot(1, d);
      const half = (fixed ?? width(x, s)) / 2 + extra;
      const cy = y(x, s);
      top.push(`${num(x + (d / n) * half)},${num(cy - half / n)}`);
      bottom.push(`${num(x - (d / n) * half)},${num(cy + half / n)}`);
    }
    return `M${top.join('L')}L${bottom.reverse().join('L')}Z`;
  };
  /** The braid's outer edge toward the game (the lower edge of the lower strand), y at x. */
  const outer = (x: number): number => {
    let m = -Infinity;
    for (const s of [1, -1] as const) m = Math.max(m, y(x, s) + (width(x, s) / 2) * Math.hypot(1, slope(x, s)));
    return m;
  };
  return { ribbon, outer };
}

/** The band's tile: TILE × H units, the game at the bottom. */
function band(st: ReturnType<typeof strands>, rnd: (a: number, b: number) => number): string {
  const reach = EYE * 0.33;
  let cutA = '';
  let cutB = '';
  for (let k = 0; k < PERIODS; k++) {
    // A is cut where B passes over it, and B where A does.
    cutA += st.ribbon(-1, EYE / 2 + PERIOD * k - reach, EYE / 2 + PERIOD * k + reach, CUT, W_OVER);
    cutB += st.ribbon(1, 1.5 * EYE + PERIOD * k - reach, 1.5 * EYE + PERIOD * k + reach, CUT, W_OVER);
  }
  let dots = '';
  for (let e = 0; e < EYES; e++) dots += lozenge(EYE * e + rnd(-0.2, 0.2), MID, LOZ[0] * rnd(0.95, 1.08), LOZ[1] * rnd(0.95, 1.08));
  const all = `<rect x='-4' y='-4' width='${TILE + 8}' height='${H + 8}' fill='#fff'/>`;
  const gap = (id: string, d: string): string => `<mask id='${id}' maskUnits='userSpaceOnUse' x='-4' y='-4' width='${TILE + 8}' height='${H + 8}'>${all}<path d='${d}' fill='#000'/></mask>`;
  const mid = num((1 + UNDER) / 2 + 0.03);
  // A strand's strength along a period: faint where under, full where over.
  const strength = (id: string, from: number): string =>
    `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${num(from)}' x2='${num(from + PERIOD)}' y1='0' y2='0' spreadMethod='repeat'>` +
    `<stop offset='0' stop-opacity='${num(UNDER)}'/><stop offset='.3' stop-opacity='${mid}'/><stop offset='.5' stop-opacity='1'/><stop offset='.7' stop-opacity='${mid}'/><stop offset='1' stop-opacity='${num(UNDER)}'/></linearGradient>`;
  const body =
    gap('a', cutA) + gap('b', cutB) + strength('ga', EYE / 2) + strength('gb', -EYE / 2);
  // The tile and its neighbours on both sides, so the wobble at its ends is the same as inside.
  const draw =
    `<g filter='url(#f)'><g id='t'><path d='${st.ribbon(1, 0, TILE)}' fill='url(#ga)' mask='url(#a)'/><path d='${st.ribbon(-1, 0, TILE)}' fill='url(#gb)' mask='url(#b)'/><path d='${dots}' fill='#000'/></g>` +
    `<use href='#t' x='${-TILE}'/><use href='#t' x='${TILE}'/></g>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${TILE} ${H}' width='${TILE}' height='${H}' preserveAspectRatio='none'><defs>${pen(TILE, H, { tile: true })}${body}</defs>${draw}</svg>`;
}

/** The margin round a corner drawing (units): room for the wobble. */
const MARGIN = 3;

/**
 * A corner of the lane, drawn as for the game's top right corner: the
 * corner point at the drawing's bottom left, the vertical strip below it,
 * the horizontal one to its left. The strands run round side by side as
 * one long eye, at the strength they have where a strip ends; the halves
 * of the two strips' end lozenges are completed at the drawing's sides.
 */
function corner(): string {
  // The strands' distances from the game edge where a strip ends.
  const inner = H - MID - AMP;
  const outer = H - MID + AMP;
  const mid = num((1 + UNDER) / 2 + 0.03);
  const arc = (r: number): string => `M0,${num(H - r)}A${num(r)},${num(r)} 0 0 1 ${num(r)},${H}`;
  const strokes = `<g fill='none' stroke='#000' stroke-opacity='${mid}' stroke-width='${num((W_OVER + W_UNDER) / 2)}'><path d='${arc(inner)}'/><path d='${arc(outer)}'/></g>`;
  const ends = `<path d='${lozenge(0, MID, LOZ[0], LOZ[1])}${lozenge(H - MID, H, LOZ[0], LOZ[1], true)}' fill='#000'/>`;
  return frame(strokes + ends);
}

/**
 * The elbow (the concave turn where the input row runs on under the right
 * dock), drawn as the right dock's: the corner point (the game's bottom
 * right) at the drawing's bottom left, the vertical strip above, the edge
 * row to the right. The strands turn round the box's far corner (the
 * dock's side), the one nearest the game outside; the two strips' end
 * lozenges are completed at the box's far sides.
 */
function elbow(): string {
  const mid = num((1 + UNDER) / 2 + 0.03);
  // Round (H, 0) in SVG coordinates: from the vertical strand at x = H - r (the box's top) to the horizontal at y = r (its right side).
  const strand = (r: number): string => `M${num(H - r)},0A${num(r)},${num(r)} 0 0 0 ${H},${num(r)}`;
  const strokes = `<g fill='none' stroke='#000' stroke-opacity='${mid}' stroke-width='${num((W_OVER + W_UNDER) / 2)}'><path d='${strand(MID + AMP)}'/><path d='${strand(MID - AMP)}'/></g>`;
  const ends = `<path d='${lozenge(H - MID, 0, LOZ[0], LOZ[1], true)}${lozenge(H, MID, LOZ[0], LOZ[1])}' fill='#000'/>`;
  return frame(strokes + ends);
}

/** A corner drawing in its square: the joint box (H × H) and MARGIN all round. */
function frame(body: string): string {
  const s = H + 2 * MARGIN;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-MARGIN} ${-MARGIN} ${s} ${s}' preserveAspectRatio='none'><defs>${pen(H, H, { pad: MARGIN })}</defs><g filter='url(#f)'>${body}</g></svg>`;
}

/** What the generator writes. */
export interface DockBraidFiles {
  css: string;
  ts: string;
}

export function buildDockBraid(): DockBraidFiles {
  const rnd = random(16);
  const st = strands(rnd);
  const bandSvg = band(st, rnd);
  // The surface's contour: how far from the game edge the braid's outer edge lies (less INSET), per unit over one tile.
  const depth = Array.from({ length: TILE / STEP }, (_, i) => num(H - st.outer(i * STEP) + INSET));
  const wm = (W_OVER + W_UNDER) / 2;
  const rIn = Math.max(0, H - MID - AMP - wm / 2 + INSET);
  const rOut = MID + AMP + wm / 2 - INSET;

  const css =
    `/* GENERATED by scripts/build-dock-braid.ts: edit it and run \`node scripts/build-dock-braid.ts\`.
 * The Braid theme's masks (stage 82 part E2), drawn in lane units: the
 * band is a tile of ${PERIODS} periods (${TILE} × ${H}, the strip), the corner and the
 * elbow the joint box (${H} × ${H}) with ${MARGIN} units of margin; braid.css places them. */

.wc-cockpit[data-dock-theme="braid"] > .wc-dock {
  --braid-periods: ${PERIODS};
  --braid-margin: ${MARGIN};
  --braid-band: ${svgUrl(bandSvg)};
  --braid-corner: ${svgUrl(corner())};
  --braid-elbow: ${svgUrl(elbow())};
}
`;

  const ts =
    `// GENERATED by scripts/build-dock-braid.ts: edit it and run \`node scripts/build-dock-braid.ts\`.
// The Braid theme's outer contour toward the game (stage 82 part E2), for
// the dock surface's clip (dock-themes/braid-path.ts). Lane units: the lane
// is \`lane\` thick, a period \`period\` long, the band's tile \`periods\`
// periods; \`depth[i]\` is how far the braid's outer edge (a hair inside it)
// lies from the game edge at x = i · \`step\` along the tile (linear
// between, the tile repeats). At a corner the surface leaves a quarter disc of \`rIn\` round
// the game's corner uncovered, and at the elbow covers a quarter disc of
// \`rOut\` round the box's far corner.

export const BRAID_CONTOUR = {
  lane: ${H},
  period: ${PERIOD},
  periods: ${PERIODS},
  step: ${STEP},
  rIn: ${num(rIn)},
  rOut: ${num(rOut)},
  depth: [${depth.join(', ')}],
} as const;
`;
  return { css, ts };
}

/** The files the generator writes, relative to the repository. */
export const DOCK_BRAID_FILES = {
  css: 'src/layout/dock-themes/braid.gen.css',
  ts: 'src/layout/dock-themes/braid-contour.gen.ts',
} as const;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = buildDockBraid();
  const root = new URL('../', import.meta.url);
  for (const k of ['css', 'ts'] as const) {
    writeFileSync(new URL(DOCK_BRAID_FILES[k], root), out[k]);
    console.log(DOCK_BRAID_FILES[k], `${(out[k].length / 1024).toFixed(1)} kB`);
  }
}
