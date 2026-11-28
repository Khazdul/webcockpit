// Generates variants/15.css (the vine, redrawn for scale 1). Run: node work-15/gen.mjs
// The drawings are inline SVGs used as masks, so every colour is the dock's tint.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
let seed = 15;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const f = (v) => String(+v.toFixed(2)).replace(/^(-?)0\./, '$1.');
const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

// ---------------------------------------------------------------- the pen
/** The wobble (the same noise for every layer, so they stay in register) and the paper grain bitten out. */
const pen = (w, h, o = {}) => {
  const { scale = 1.25, ga = 1.4, gb = -0.8, tile = false, pad = 6 } = o;
  const sub = tile ? ` x='0' y='0' width='${w}' height='${h}'` : '';
  const st = tile ? " stitchTiles='stitch'" : '';
  return `<filter id='f' filterUnits='userSpaceOnUse' x='${-pad}' y='${-pad}' width='${w + 2 * pad}' height='${h + 2 * pad}' color-interpolation-filters='sRGB'>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='.055' numOctaves='2' seed='7'${st} result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G' result='d'/>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='3'${st}/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${ga} 0 0 ${gb}' result='g'/>` +
    `<feComposite in='d' in2='g' operator='out'/></filter>`;
};
const tileSvg = (w, h, body, o = {}) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' preserveAspectRatio='none'><defs>${pen(w, h, { ...o, tile: true })}</defs>` +
  `<g filter='url(#f)' fill='none' stroke-linecap='round' stroke-linejoin='round'><g id='b'>${body}</g><use href='#b' x='${-w}'/><use href='#b' x='${w}'/></g></svg>`;
/** A corner drawing: the joint box (bw x bh) with `m` px of margin round it. */
const boxSvg = (bw, bh, m, body, o = {}) =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-m} ${-m} ${bw + 2 * m} ${bh + 2 * m}' preserveAspectRatio='none'><defs>${pen(bw, bh, { ...o, pad: m })}</defs>` +
  `<g filter='url(#f)' fill='none' stroke-linecap='round' stroke-linejoin='round'>${body}</g></svg>`;

// ---------------------------------------------------------------- the parts
const INK = '#0b0705', PALE = '#f0e4c8';
/** Layers every part writes to. `c` is the paint: black for a mask, a colour for a picture. */
const layers = () => ({ sil: '', wood: '', leaf: '', berry: '', ink: '', sheen: '' });

/**
 * A leaf from its base (x, y) to its tip (tx, ty): `w` wide, the tip bent by `c`. `heart`: a
 * broad leaf with round shoulders. The shadow half is the +y one of the leaf's own frame.
 */
function leaf(Ls, x, y, tx, ty, w, c = 0, o = {}) {
  const L = Math.hypot(tx - x, ty - y), ang = Math.atan2(ty - y, tx - x) * 180 / Math.PI, h = w / 2;
  const t = `transform='translate(${f(x)},${f(y)}) rotate(${f(ang)})'`;
  const up = o.heart ? `C${f(-L * 0.16)},${f(-h * 1.55)} ${f(L * 0.5)},${f(-h * 1.3)} ${f(L)},${f(c)}` : `C${f(L * 0.1)},${f(-h * 1.3)} ${f(L * 0.56)},${f(-h * 1.28)} ${f(L)},${f(c)}`;
  const dn = o.heart ? `C${f(L * 0.5)},${f(h * 1.3 + c * 0.4)} ${f(-L * 0.16)},${f(h * 1.55)} 0,0` : `C${f(L * 0.7)},${f(h * 0.98 + c * 0.5)} ${f(L * 0.2)},${f(h * 1.36)} 0,0`;
  const d = `M0,0${up}${dn}Z`;
  const ribEnd = `${f(L * 0.5)},${f(c * 0.15)} ${f(L * 0.92)},${f(c * 0.88)}`;
  const rib = `M${o.heart ? f(L * 0.06) : 0},0Q${ribEnd}`;
  const shade = `M0,0Q${f(L * 0.5)},${f(c * 0.15)} ${f(L)},${f(c)}${dn}Z`;
  let hat = '';
  const n = L > 17 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const u = 0.24 + (0.52 * i) / (n - 1), prof = Math.sin(Math.PI * Math.min(0.96, u + 0.08)) ** 0.7;
    hat += `M${f(L * u)},${f(c * 0.2 * u + 0.5)}L${f(L * u - L * 0.08)},${f(h * prof * 0.86 + c * 0.3 * u)}`;
  }
  const vein = `M${f(L * 0.3)},-.3l${f(L * 0.09)},${f(-h * 0.5)}M${f(L * 0.54)},${f(c * 0.1 - 0.3)}l${f(L * 0.09)},${f(-h * 0.46)}`;
  Ls.sil += `<path ${t} d='${d}' fill='#000' stroke='#000' stroke-width='2'/>`;
  Ls.leaf += `<path ${t} d='${d}' fill='#000' stroke='#000' stroke-width='.3'/>`;
  Ls.ink += `<g ${t}><path d='${shade}' fill='#000' opacity='.46'/><path d='${rib}' stroke='#000' stroke-width='.8' opacity='.9'/>` +
    `<path d='${hat}' stroke='#000' stroke-width='.5' opacity='.75'/><path d='${vein}' stroke='#000' stroke-width='.45' opacity='.5'/></g>`;
  const s0 = o.heart ? 0.12 : 0.22;
  Ls.sheen += `<path ${t} d='M${f(L * s0)},${f(-h * 0.56)}Q${f(L * 0.46)},${f(-h * 0.84)} ${f(L * 0.78)},${f(-h * 0.3 + c * 0.7)}' stroke='#000' stroke-width='.9' opacity='.85'/>`;
}
/** A stalk or a shoot: a thin line of wood with its outline. */
function twig(Ls, d, sw = 1.2) {
  Ls.sil += `<path d='${d}' stroke='#000' stroke-width='${f(sw + 1.5)}'/>`;
  Ls.wood += `<path d='${d}' stroke='#000' stroke-width='${sw}'/>`;
}
function berry(Ls, x, y, r, layer = 'berry') {
  Ls.sil += `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r + 0.85)}' fill='#000'/>`;
  Ls[layer] += `<circle cx='${f(x)}' cy='${f(y)}' r='${f(r)}' fill='#000'/>`;
  Ls.ink += `<path d='M${f(x - r * 0.95)},${f(y + r * 0.3)}A${f(r)},${f(r)} 0 0 0 ${f(x + r * 0.95)},${f(y + r * 0.3)}A${f(r * 1.25)},${f(r * 1.25)} 0 0 1 ${f(x - r * 0.95)},${f(y + r * 0.3)}Z' fill='#000' opacity='.5'/>`;
  Ls.sheen += `<circle cx='${f(x - r * 0.3)}' cy='${f(y - r * 0.38)}' r='${f(r * 0.3)}' fill='#000' opacity='.9'/>`;
}
/** The main stem: wood, its outline, a shadow line on the game's side and a broken strand of light. */
function stem(Ls, d) {
  Ls.sil += `<path d='${d}' stroke='#000' stroke-width='3.9'/>`;
  Ls.wood += `<path d='${d}' stroke='#000' stroke-width='2.3'/>`;
  Ls.ink += `<path d='${d}' transform='translate(0,.8)' stroke='#000' stroke-width='.8' opacity='.42'/>`;
  Ls.sheen += `<path d='${d}' transform='translate(0,-.55)' stroke='#000' stroke-width='.6' stroke-dasharray='8 21 4 30' opacity='.6'/>`;
}

// ---------------------------------------------------------------- the vine tile
// One period is P px: the stem leaves the centre line toward the game, swings back across it
// and returns. Every period starts and ends alike (BX, BY is the stem's direction there), so a
// strip that holds a whole number of periods begins and ends on the centre line and the corner
// drawings can take it over.
const H = 20, MID = 10, P = 60, NP = 14, W = P * NP, BX = 8, BY = 5.2;

function vine() {
  const Ls = layers();
  const per = [];
  for (let p = 0; p < NP; p++) per.push({ x0: P * p, xm: P * p + 30 + R(-3.5, 3.5), k: R(5.6, 6.6), c: R(8, 10) });
  let d = `M0,${MID}`;
  for (const q of per) {
    d += `C${f(q.x0 + BX)},${f(MID + BY)} ${f(q.xm - q.c)},${f(MID + q.k)} ${f(q.xm)},${MID}`;
    d += `C${f(q.xm + q.c)},${f(MID - q.k)} ${f(q.x0 + P - BX)},${f(MID - BY)} ${f(q.x0 + P)},${MID}`;
  }
  // What sits in each hollow: mostly a leaf; now and then a broad leaf, berries or a tendril.
  const kinds = [];
  for (let i = 0; i < NP * 2; i++) {
    const r = rnd(), prev = kinds[i - 1] ?? 'leaf', prev2 = kinds[i - 2] ?? 'leaf';
    let k = 'leaf';
    if (prev === 'leaf' && prev2 !== 'berry' && prev2 !== 'curl') k = r < 0.2 ? 'berry' : r < 0.36 ? 'curl' : r < 0.56 ? 'heart' : 'leaf';
    else if (prev === 'leaf' || prev === 'heart') k = r < 0.25 ? 'heart' : 'leaf';
    kinds.push(k);
  }
  if (kinds[0] !== 'leaf') kinds[0] = 'leaf';
  if (kinds.at(-1) !== 'leaf' && kinds.at(-1) !== 'heart') kinds[kinds.length - 1] = 'leaf';
  // Twigs and leaves first (under the stem), then the stem over their roots.
  const A = layers(), B = layers();
  per.forEach((q, p) => {
    for (const half of [0, 1]) {
      const xa = half ? q.xm : q.x0, xb = half ? q.x0 + P : q.xm, dd = xb - xa;
      const h = half ? 1 : -1; // the hollow's side: -1 the dock's, +1 the game's
      const kind = kinds[p * 2 + half];
      const sx = xa - 3.2, sy = MID + h * 2; // on the stem, before it crosses
      if (kind === 'leaf' || kind === 'heart') {
        const heart = kind === 'heart';
        const L = heart ? R(13.5, 15) : Math.min(dd - 8.5, R(18, 22)), w = heart ? R(9.2, 9.8) : R(8.3, 9);
        const bx = xa + (dd - L) / 2 + (heart ? 1.5 : 0.5) + R(-0.6, 0.6), by = MID + h * (heart ? 3.9 : 3.3);
        const tx = bx + L, ty = MID + h * (heart ? 4.1 : R(3.5, 4.2));
        twig(A, `M${f(sx)},${f(sy)}Q${f((sx + bx) / 2 + 1)},${f(by + h * 0.6)} ${f(bx + 0.6)},${f(by)}`);
        leaf(A, bx, by, tx, ty, w, -h * R(0.5, 1.5), { heart });
      } else if (kind === 'berry') {
        const cx = xa + dd / 2 + R(-1, 1), cy = MID + h * 3.1, r = 2.25, rr = 2.75;
        twig(A, `M${f(sx)},${f(sy)}Q${f(sx + 5)},${f(cy + h * 1.5)} ${f(cx)},${f(cy)}`, 1.1);
        const a0 = h > 0 ? 90 : -90;
        for (const da of [0, 120, 240]) { const a = (a0 + da + R(-8, 8)) * Math.PI / 180; berry(A, cx + rr * Math.cos(a) * 1.08, cy + rr * Math.sin(a), r + R(-0.15, 0.15)); }
      } else {
        // A tendril: a shoot that winds one turn and a half into the hollow.
        const cx = xa + dd / 2 + R(-1, 2), cy = MID + h * 4.1, r0 = 2.9;
        let t = `M${f(sx)},${f(sy)}Q${f(cx - 6)},${f(cy - h * r0)} ${f(cx)},${f(cy - h * r0)}`;
        for (let i = 1; i <= 26; i++) { const u = i / 26, a = (-h * 90 - h * u * 560) * Math.PI / 180, r = r0 * (1 - 0.8 * u); t += `L${f(cx + r * Math.cos(a))},${f(cy + r * Math.sin(a))}`; }
        twig(A, t, 1.05);
      }
    }
  });
  stem(B, d);
  for (const k of Object.keys(Ls)) Ls[k] = k === 'sil' ? B.sil + A.sil : k === 'ink' || k === 'sheen' ? A[k] + B[k] : A[k] + B[k];
  // The stem's outline lies over the leaves' roots: draw it in the wood layer's order instead.
  return { Ls, kinds };
}

// ---------------------------------------------------------------- the corners
// In the joint box (20 x 19, screen px). A strip ends, and the next begins, on the centre
// line with the stem heading toward the game; the corner drawing joins them.
const JW = 20, JH = 19, JM = 5;
function corner(which) {
  const A = layers(), B = layers();
  if (which === 'tr') { // from the left edge to the bottom edge, round the game's corner
    stem(B, 'M0,9.5C4.8,12.6 13.4,13.8 10,19');
    leaf(A, 8.6, 12.6, 16.6, 3.4, 6.6, 1);
  } else if (which === 'bl') { // from the top edge to the right edge, round the game's corner
    stem(B, 'M10,0C13.1,4.8 15.2,12.6 20,9.5');
    leaf(A, 13.6, 8.6, 3.6, 15.9, 6.6, -1);
  } else if (which === 'br') { // from the top edge to the right edge, round the dock's corner
    stem(B, 'M10,0C6.9,4.8 15.2,6.4 20,9.5');
    leaf(A, 10.6, 5.6, 3.4, 15.6, 6.8, 1);
  } else { // tl: both stems spring from a bud in the dock's corner
    stem(B, 'M5.6,5.2C10,3.4 15.2,6.4 20,9.5');
    stem(B, 'M5.6,5.2C4,9.5 6.9,14.2 10,19');
    leaf(A, 8.4, 7.8, 16.4, 15.6, 6.6, 1);
    berry(B, 5.2, 4.8, 2.5, 'leaf');
  }
  const L = {};
  for (const k of Object.keys(A)) L[k] = k === 'sil' ? B.sil + A.sil : A[k] + B[k];
  const col = (s, c) => s.replace(/#000/g, c);
  return {
    sil: boxSvg(JW, JH, JM, col(L.sil, INK)),
    wood: boxSvg(JW, JH, JM, L.wood),
    leaf: boxSvg(JW, JH, JM, L.leaf),
    top: boxSvg(JW, JH, JM, col(L.ink, INK) + col(L.sheen, PALE), { gb: -0.86 }),
  };
}

// ---------------------------------------------------------------- the paper
const grain = `<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='g' x='0' y='0' width='100%' height='100%'>` +
  `<feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' seed='5' stitchTiles='stitch'/>` +
  `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 -.85'/></filter><rect width='256' height='256' filter='url(#g)'/></svg>`;
const fibre = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='g' x='0' y='0' width='100%' height='100%'>` +
  `<feTurbulence type='fractalNoise' baseFrequency='.03 .22' numOctaves='2' seed='9' stitchTiles='stitch'/>` +
  `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.2 -1'/></filter><rect width='320' height='320' filter='url(#g)'/></svg>`;
const wash = `<svg xmlns='http://www.w3.org/2000/svg' width='640' height='640'><filter id='g' x='0' y='0' width='100%' height='100%'>` +
  `<feTurbulence type='fractalNoise' baseFrequency='.0042 .006' numOctaves='3' seed='21' stitchTiles='stitch'/>` +
  `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 3.4 -1.3'/></filter><rect width='640' height='640' filter='url(#g)'/></svg>`;

// ---------------------------------------------------------------- write
const { Ls, kinds } = vine();
const T = {};
for (const k of Object.keys(Ls)) T[k] = uri(tileSvg(W, H, Ls[k], k === 'ink' || k === 'sheen' ? { gb: -0.86 } : {}));
const C = {};
for (const c of ['tl', 'tr', 'bl', 'br']) { const s = corner(c); C[c] = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, uri(v)])); }
const G = { grain: uri(grain), fibre: uri(fibre), wash: uri(wash) };

const src = fs.readFileSync(path.join(dir, '15.src.css'), 'utf8');
const css = src.replace(/\$\{([\w.]+)\}/g, (m, key) => {
  const v = key.split('.').reduce((o, k) => o?.[k], { T, C, G, NP, P });
  if (v === undefined) throw new Error(`no ${key}`);
  return String(v);
});
fs.writeFileSync(path.join(dir, '..', 'variants', '15.css'), css);
console.log('variants/15.css', `${(css.length / 1024).toFixed(1)} kB`, kinds.join(' '));
