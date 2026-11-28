// Generates variants/16.css (the engraver's border: a guilloche cut with one light pen).
// Run: node work-16/gen.mjs. The drawings are inline SVG masks, so the pen is the tint's.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
let seed = 16;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const f = (v) => String(+v.toFixed(2)).replace(/^(-?)0\./, '$1.');
const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

/** The hand: a slight wobble, and a little grain bitten out of the line. */
const pen = (w, h, o = {}) => {
  const { scale = 0.9, ga = 1.3, gb = -0.84, tile = false, pad = 3, freq = 0.07 } = o;
  const sub = tile ? ` x='0' y='0' width='${w}' height='${h}'` : '';
  const st = tile ? " stitchTiles='stitch'" : '';
  return `<filter id='f' filterUnits='userSpaceOnUse' x='${-pad}' y='${-pad}' width='${w + 2 * pad}' height='${h + 2 * pad}' color-interpolation-filters='sRGB'>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='${freq}' numOctaves='2' seed='4'${st} result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G' result='d'/>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='11'${st}/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${ga} 0 0 ${gb}' result='g'/>` +
    `<feComposite in='d' in2='g' operator='out'/></filter>`;
};

// ---------------------------------------------------------------- the guilloche
// Two strands wind round each other in a band H px thick: an eye is E px long, a period two
// eyes. A strand swells and is at full strength where it passes over the other; it thins,
// dims and is cut short where it passes under, so the plait reads without an outline. A strip
// begins and ends in the middle of an eye (the strands farthest apart and running straight),
// where the corner takes them over.
const H = 10, MID = 5, AMP = 2.35, E = 14, P = 2 * E, NP = 10, W = P * NP, WMAX = 2, WMIN = 1.05, NE = NP * 2;

function guilloche() {
  // Small differences from eye to eye, as a hand makes them.
  const amp = Array.from({ length: NE }, () => R(-0.14, 0.14));
  const am = (i) => amp[((i % NE) + NE) % NE];
  const ya = (x, sgn) => {
    const e = x / E, i = Math.floor(e), u = e - i;
    return MID + sgn * (AMP + am(i) * (1 - u) + am(i + 1) * u) * Math.cos(Math.PI * x / E);
  };
  // A (sgn +1) is over at x = 1.5 E + P j, B (sgn -1) at x = 0.5 E + P j.
  const over = (x, sgn) => (sgn > 0 ? Math.sin(Math.PI * (x - E / 2) / P) ** 2 : Math.cos(Math.PI * (x - E / 2) / P) ** 2);
  const ribbon = (sgn, x0, x1, extra = 0, wfix) => {
    const top = [], bot = [];
    for (let x = x0; x <= x1 + 1e-6; x += 0.5) {
      const y = ya(x, sgn), dy = (ya(x + 0.05, sgn) - ya(x - 0.05, sgn)) / 0.1, n = Math.hypot(1, dy);
      const w = (wfix ?? WMIN + (WMAX - WMIN) * over(x, sgn)) / 2 + extra;
      top.push(`${f(x + (dy / n) * w)},${f(y - w / n)}`); bot.push(`${f(x - (dy / n) * w)},${f(y + w / n)}`);
    }
    return `M${top.join('L')}L${bot.reverse().join('L')}Z`;
  };
  let cutA = '', cutB = '', dots = '';
  for (let j = 0; j < NP; j++) {
    cutA += ribbon(-1, E / 2 + P * j - 4.6, E / 2 + P * j + 4.6, 0.8, WMAX); // A passes under B here
    cutB += ribbon(1, 1.5 * E + P * j - 4.6, 1.5 * E + P * j + 4.6, 0.8, WMAX);
  }
  for (let e = 0; e < NE; e++) dots += loz(E * e + R(-0.2, 0.2), MID, R(1.7, 1.95), R(1.15, 1.3)); // a lozenge in each eye
  const full = `<rect x='-4' y='-4' width='${W + 8}' height='${H + 8}' fill='#fff'/>`;
  const grad = (id, o) => `<linearGradient id='${id}' gradientUnits='userSpaceOnUse' x1='${o}' x2='${o + P}' y1='0' y2='0' spreadMethod='repeat'>` +
    `<stop offset='0' stop-opacity='.5'/><stop offset='.3' stop-opacity='.78'/><stop offset='.5' stop-opacity='1'/><stop offset='.7' stop-opacity='.78'/><stop offset='1' stop-opacity='.5'/></linearGradient>`;
  const body =
    `<mask id='a' maskUnits='userSpaceOnUse' x='-4' y='-4' width='${W + 8}' height='${H + 8}'>${full}<path d='${cutA}' fill='#000'/></mask>` +
    `<mask id='b' maskUnits='userSpaceOnUse' x='-4' y='-4' width='${W + 8}' height='${H + 8}'>${full}<path d='${cutB}' fill='#000'/></mask>` +
    grad('ga', E / 2) + grad('gb', -E / 2) +
    `<g filter='url(#f)'><g id='t'><path d='${ribbon(1, 0, W)}' fill='url(#ga)' mask='url(#a)'/><path d='${ribbon(-1, 0, W)}' fill='url(#gb)' mask='url(#b)'/><path d='${dots}' fill='#000'/></g><use href='#t' x='${-W}'/><use href='#t' x='${W}'/></g>`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' width='${W}' height='${H}' preserveAspectRatio='none'><defs>${pen(W, H, { tile: true })}</defs>${body}</svg>`;
}
/** A lozenge, `a` long (along x unless `turn`) and `b` across. */
function loz(x, y, a, b, turn) {
  const [dx, dy] = turn ? [b, a] : [a, b];
  return `M${f(x - dx)},${f(y)}L${f(x)},${f(y - dy)}L${f(x + dx)},${f(y)}L${f(x)},${f(y + dy)}Z`;
}

/** The corner (10 x 10, drawn for the arcs' centre at the bottom left): the two strands run round it side by side, one long eye. */
function corner() {
  const m = 2, w = (WMIN + WMAX) / 2, ri = MID - AMP, ro = MID + AMP;
  const arc = (r) => `M0,${f(10 - r)}A${f(r)},${f(r)} 0 0 1 ${f(r)},10`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-m} ${-m} ${10 + 2 * m} ${10 + 2 * m}' preserveAspectRatio='none'><defs>${pen(10, 10, { pad: m })}</defs>` +
    `<g filter='url(#f)' fill='none' stroke='#000' stroke-opacity='.78' stroke-width='${f(w)}'><path d='${arc(ri)}'/><path d='${arc(ro)}'/><path d='${loz(0, MID, 1.8, 1.2)}${loz(MID, 10, 1.8, 1.2, true)}' fill='#000' stroke='none'/></g></svg>`;
}

// ---------------------------------------------------------------- the page's hatching
// Lines along (4, 3) in a 120 x 90 tile, `sp` px apart: each wraps onto itself after 150 px,
// so its breaks (a dash pattern of that length) repeat without a seam. `dense`: long strokes
// with a few lifts of the pen; else short strokes and dots.
function hatch(sp, dense) {
  const TW = 120, TH = 90, n = 360 / (5 * sp);
  let d = '';
  for (let j = 0; j < n; j++) {
    const c = 5 * sp * j, x0 = c / 3 - 160; // 3x - 4y = c
    const gaps = dense ? [R(96, 118), R(2, 3.5)] : [R(14, 22), R(4, 7), R(6, 10), R(5, 8), R(10, 18), R(6, 9), R(2, 4), R(5, 8)];
    const used = gaps.reduce((a, b) => a + b, 0), rest = Math.max(4, 150 - used);
    const k = 150 / (used + rest);
    d += `<path d='M${f(x0)},${-120}l${f(4 * 110)},${f(3 * 110)}' stroke-dasharray='${[...gaps, rest * 0.7, rest * 0.3].map((v) => f(v * k)).join(' ')}' stroke-dashoffset='${f(R(0, 150))}' stroke-width='${f(R(0.7, 0.85))}'/>`;
  }
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${TW} ${TH}' width='${TW}' height='${TH}'><defs>${pen(TW, TH, { tile: true, scale: 1.1, freq: 0.03, gb: -0.84 })}</defs>` +
    `<g filter='url(#f)' fill='none' stroke='#000' stroke-linecap='round'>${d}</g></svg>`;
}

// ---------------------------------------------------------------- write
const V = { band: uri(guilloche()), corner: uri(corner()), near: uri(hatch(6, true)), far: uri(hatch(6, false)), NP, P };
const src = fs.readFileSync(path.join(dir, '16.src.css'), 'utf8');
const css = src.replace(/\$\{([\w.]+)\}/g, (m, key) => { if (V[key] === undefined) throw new Error(`no ${key}`); return String(V[key]); });
fs.writeFileSync(path.join(dir, '..', 'variants', '16.css'), css);
console.log('variants/16.css', `${(css.length / 1024).toFixed(1)} kB`);
