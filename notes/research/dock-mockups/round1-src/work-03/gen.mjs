// Generates variants/03.css: the drawings (inline SVG masks) are made here so that
// the vine can vary along a long tile. Run: node work-03/gen.mjs
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
let seed = 20261128;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const f = (v) => String(+v.toFixed(2)).replace(/^(-?)0\./, '$1.');
const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

/**
 * The pen: a displacement (the wobble) and paper grain bitten out of the alpha.
 * `tile`: the noise repeats over w x h, so a repeated tile has no seam; the
 * filter region is wider so that what is displaced in from outside exists.
 */
const pen = (w, h, o = {}) => {
  const { freq = 0.07, scale = 1.5, ga = 1.5, gb = -0.72, tile = false, seed: sd = 4 } = o;
  const sub = tile ? ` x='0' y='0' width='${w}' height='${h}'` : '';
  const st = tile ? " stitchTiles='stitch'" : '';
  return `<filter id='f' filterUnits='userSpaceOnUse' x='-8' y='-6' width='${w + 16}' height='${h + 12}' color-interpolation-filters='sRGB'>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='${freq}' numOctaves='2' seed='${sd}'${st} result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G' result='d'/>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='11'${st}/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${ga} 0 0 ${gb}' result='g'/>` +
    `<feComposite in='d' in2='g' operator='out'/></filter>`;
};
/** A standalone SVG; `rep`: the body is drawn at -w and +w too (a repeating tile). */
const svg = (w, h, body, o = {}) => {
  const g = o.rep ? `<g id='b'>${body}</g><use href='#b' x='${-w}'/><use href='#b' x='${w}'/>` : body;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' preserveAspectRatio='none'><defs>${pen(w, h, { ...o, tile: !!o.rep })}${o.defs ?? ''}</defs><g filter='url(#f)' fill='none' stroke-linecap='round' stroke-linejoin='round'>${g}</g></svg>`;
};

// ---------------------------------------------------------------- a leaf
/**
 * A leaf from its base (x, y) along `ang` degrees: length L, width w, the tip
 * bent by `c`. Returns the three layers' markup: fill, ink, sheen. The shadow
 * half is the +y one (`flip` -1 mirrors the leaf across its rib first).
 */
function leaf(x, y, ang, L, w, c = 0, o = {}) {
  const h = w / 2, t = `transform='translate(${f(x)},${f(y)}) rotate(${f(ang)})'`;
  const d = `M0,0C${f(L * 0.16)},${f(-h * 1.3)} ${f(L * 0.6)},${f(-h * 1.2)} ${f(L)},${f(c)}C${f(L * 0.72)},${f(h * 0.9 + c * 0.4)} ${f(L * 0.26)},${f(h * 1.35)} 0,0Z`;
  const rib = `M.6,0Q${f(L * 0.5)},${f(c * 0.2 - 0.25)} ${f(L * 0.88)},${f(c * 0.82)}`;
  let hat = '';
  const n = L > 15 ? 5 : L > 10 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const u = 0.2 + (0.62 * i) / (n - 1) + R(-0.02, 0.02), prof = Math.sin(Math.PI * Math.min(0.97, u * 0.95 + 0.05)) ** 0.7;
    hat += `M${f(L * u)},${f(c * 0.2 * u + 0.35)}L${f(L * u - L * 0.075)},${f(h * prof * 0.8 + c * 0.3 * u)}`;
  }
  const vein = o.veins === false ? '' : `M${f(L * 0.3)},-.2l${f(L * 0.1)},${f(-h * 0.55)}M${f(L * 0.52)},${f(c * 0.1 - 0.2)}l${f(L * 0.1)},${f(-h * 0.5)}`;
  return {
    fill: `<path ${t} d='${d}' fill='#000' stroke='#000' stroke-width='.9'/>`,
    ink: `<g ${t} stroke='#000'><path d='${d}' stroke-width='${o.ol ?? 0.85}'/><path d='${rib}' stroke-width='.6'/><path d='${hat}' stroke-width='.5' opacity='.7'/>${vein ? `<path d='${vein}' stroke-width='.4' opacity='.7'/>` : ''}</g>`,
    sheen: `<path ${t} d='M${f(L * 0.2)},${f(-h * 0.5)}Q${f(L * 0.48)},${f(-h * 0.82)} ${f(L * 0.8)},${f(-h * 0.28 + c * 0.75)}' stroke='#000' stroke-width='.7' opacity='.8'/>`,
  };
}

// ---------------------------------------------------------------- the vine tile
const H = 20, MID = 10;
const bez = (p, t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]); };
const tan = (p, t) => { const a = bez(p, t - 0.01), b = bez(p, t + 0.01); return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; };

/**
 * A winding vine of `n` half waves over `W` px (n even). `rich` 0…1: how many
 * bays get a leaf. Returns the mask SVGs: stem (wood), leaves, ink, sheen.
 */
function vine(W, n, rich, sd) {
  seed = sd;
  let ds = Array.from({ length: n }, () => R(30, 47));
  const sum = ds.reduce((a, b) => a + b, 0); ds = ds.map((d) => d * W / sum);
  const xs = [0]; for (const d of ds) xs.push(xs.at(-1) + d);
  const ms = Array.from({ length: n }, () => R(0.95, 1.2)); ms.push(ms[0]);
  const sg = (k) => (k % 2 === 0 ? 1 : -1);
  const seg = (k) => { // may be -1 (the last, one tile to the left)
    const kk = (k + n) % n, sh = k < 0 ? -W : 0, d = ds[kk], s = sg(kk);
    const c = d * 0.2, lim = (v) => Math.min(v, 7.6); // steep through the staff, flat along the bay
    return [[xs[kk] + sh, MID], [xs[kk] + sh + c, MID + s * lim(ms[kk] * c)], [xs[kk + 1] + sh - c, MID + s * lim(ms[kk + 1] * c)], [xs[kk + 1] + sh, MID]];
  };
  let stem = `M0,${MID}`;
  for (let k = 0; k < n; k++) { const p = seg(k); stem += `C${f(p[1][0])},${f(p[1][1])} ${f(p[2][0])},${f(p[2][1])} ${f(p[3][0])},${f(p[3][1])}`; }
  // Where the stem passes behind the rod (every other crossing): cut it out.
  let behind = '';
  for (let k = 1; k <= n; k += 2) behind += `<rect x='${f(xs[k] - 5)}' y='8.2' width='10' height='3.6' fill='#000' stroke='none'/>`;
  if (n % 2 === 0) { /* crossing 0 = crossing n: in front */ }

  let twig = '', fine = '', L1 = '', I = '', S = '', berryF = '', berryI = '';
  let last = '';
  for (let k = 0; k < n; k++) {
    const side = -sg(k), d = ds[k], prev = seg(k - 1);
    let kind = rnd() < rich ? 'leaf' : 'none';
    const r = rnd();
    if (kind === 'leaf' && last === 'leaf') { if (r < 0.2) kind = 'two'; else if (r < 0.36) kind = 'curl'; else if (r < 0.46) kind = 'berry'; }
    if (kind === 'none' && r < 0.5 && last !== 'curl') kind = 'curl';
    last = kind;
    if (kind === 'none') continue;
    const s0 = bez(prev, R(0.66, 0.74)); // where the shoot leaves the stem
    const bx = xs[k] + R(1, 4); let by = MID + side * R(4.2, 4.9);
    const shoot = (ex, ey) => `M${f(s0[0])},${f(s0[1])}Q${f(s0[0] + (ex - s0[0]) * 0.55)},${f(ey + side * 0.2)} ${f(ex)},${f(ey)}`;
    if (kind === 'leaf') {
      const L = Math.min(d - 8, R(18, 26)), w = R(5.8, 7.2); by = MID + side * (7.6 - w / 2 - R(0, 0.5)); const a = side * R(-5, 5), c = -side * R(0.2, 1.6);
      twig += shoot(bx, by);
      const lf = leaf(bx, by, a, L, w, c); L1 += lf.fill; I += lf.ink; S += lf.sheen;
    } else if (kind === 'two') {
      twig += shoot(bx, by);
      const a1 = leaf(bx, by, side * R(8, 16), R(11, 13), R(4.2, 5), -side * 0.6, { veins: false });
      const x2 = bx + R(9, 12), y2 = MID + side * R(3.2, 4);
      twig += `M${f(bx)},${f(by)}Q${f((bx + x2) / 2)},${f(by - side * 1.2)} ${f(x2)},${f(y2)}`;
      const a2 = leaf(x2, y2, side * R(-3, 6), Math.min(d - 22, R(12, 16)), R(4.4, 5.4), -side * 1, { veins: false });
      L1 += a1.fill + a2.fill; I += a1.ink + a2.ink; S += a1.sheen + a2.sheen;
    } else if (kind === 'curl') {
      // A tendril: out along the bay and round into a spiral.
      const cx = xs[k] + d * R(0.48, 0.62), cy = MID + side * R(3.8, 4.4), r0 = R(2.4, 2.9);
      let p = `M${f(s0[0])},${f(s0[1])}Q${f((s0[0] + cx) / 2)},${f(cy + side * r0 * 1.15)} ${f(cx)},${f(cy + side * r0)}`;
      const turns = R(1.2, 1.5), N = 16;
      for (let i = 1; i <= N; i++) {
        const u = i / N, an = Math.PI / 2 * side - side * u * turns * 2 * Math.PI, rr = r0 * (1 - 0.72 * u);
        p += `L${f(cx + Math.cos(an) * rr)},${f(cy + Math.sin(an) * rr)}`;
      }
      fine += p;
    } else {
      const ex = xs[k] + d * 0.42, ey = MID + side * 4.6;
      fine += shoot(ex, ey);
      for (const [dx, dy, rr] of [[1.8, -side * 0.6, 1.6], [4.5, side * 0.9, 1.4], [-0.5, side * 1.5, 1.25]]) {
        berryF += `<circle cx='${f(ex + dx)}' cy='${f(ey + dy)}' r='${rr}' fill='#000' fill-opacity='.72' stroke='none'/>`;
        berryI += `<circle cx='${f(ex + dx)}' cy='${f(ey + dy)}' r='${f(rr + 0.2)}' stroke='#000' stroke-width='.7'/>`;
      }
    }
  }
  const mk = `<mask id='m' maskUnits='userSpaceOnUse' x='${-W}' y='-6' width='${3 * W}' height='${H + 12}'><rect x='${-W}' y='-6' width='${3 * W}' height='${H + 12}' fill='#fff' stroke='none'/>${behind}`;
  const o = { rep: true, freq: 0.06, scale: 1.7 };
  return {
    wood: svg(W, H, `<g mask='url(#m)'><path d='${stem}' stroke='#000' stroke-width='2.1'/></g><path d='${twig}' stroke='#000' stroke-width='1.3'/><path d='${fine}' stroke='#000' stroke-width='1.05'/>`,
      { ...o, ga: 1.2, gb: -0.7, defs: `${mk}</mask>` }),
    leaf: svg(W, H, L1, { ...o, ga: 1.5, gb: -0.74 }),
    // The outlines: the stem's is a fat stroke with its own body cut out of it.
    ink: svg(W, H, `<g mask='url(#m)'><path d='${stem}' stroke='#000' stroke-width='3.9'/><path d='${twig}' stroke='#000' stroke-width='2.9'/></g>${I}${berryI}`,
      { ...o, ga: 0.9, gb: -0.62, defs: `${mk}<path d='${stem}' stroke='#000' stroke-width='2.1' fill='none'/><path d='${twig}' stroke='#000' stroke-width='1.3' fill='none'/></mask>` }),
    sheen: svg(W, H, S + berryF, { ...o, ga: 1.3, gb: -0.7 }),
  };
}

const W = 608;
const lush = vine(W, 16, 0.86, 20261128);
const thin = vine(W, 14, 0.34, 977);

// The rod: a band whose edges wobble; its colours are straight bands in the CSS.
const rod = svg(W, H, `<rect x='0' y='8.2' width='${W}' height='3.6' fill='#000' stroke='none'/>`, { rep: true, freq: 0.05, scale: 1.3, ga: 1.1, gb: -0.7 });

// ---------------------------------------------------------------- end piece: a turned finial (the screen is at x = 0)
const EW = 30;
const fin = (() => {
  const body = `<path d='M3,10C5.5,9.2 6.4,6.1 10.2,6.1C13.6,6.1 15.3,8 15.5,10C15.3,12 13.6,13.9 10.2,13.9C6.4,13.9 5.5,10.8 3,10Z' fill='#000' stroke='none'/>` + // the bud
    `<rect x='15.4' y='7.9' width='2.2' height='4.2' fill='#000' stroke='none'/><rect x='17.6' y='6' width='3' height='8' rx='1.2' fill='#000' stroke='none'/><rect x='20.6' y='8.3' width='10' height='3.4' fill='#000' stroke='none'/>`;
  const ink = `<path d='M3,10C5.5,9.2 6.4,6.1 10.2,6.1C13.6,6.1 15.3,8 15.5,10C15.3,12 13.6,13.9 10.2,13.9C6.4,13.9 5.5,10.8 3,10Z' stroke='#000' stroke-width='.9'/>` +
    `<rect x='17.6' y='6' width='3' height='8' rx='1.2' stroke='#000' stroke-width='.9'/><path d='M15.5,8v4' stroke='#000' stroke-width='.7'/>` +
    `<path d='M7.4,11.2L6.9,12.4M9,11.4L8.5,13.1M10.6,11.4L10.1,13.3M12.2,11.3L11.8,13M13.6,11L13.3,12.3' stroke='#000' stroke-width='.5'/><path d='M18.2,10.6v2.6M19.3,10.6v2.6' stroke='#000' stroke-width='.45'/>` +
    `<path d='M20.9,8.7H32M20.9,11.3H32' stroke='#000' stroke-width='.8'/>`;
  const sheen = `<path d='M7.2,8.4Q10,6.9 13,8.2' stroke='#000' stroke-width='.9'/><path d='M18.6,7.2h1.1' stroke='#000' stroke-width='.9'/><path d='M21.5,9.45H31' stroke='#000' stroke-width='.7'/>`;
  const o = { freq: 0.07, scale: 1.1 };
  return { fill: svg(EW, H, body, { ...o, ga: 1.1, gb: -0.7 }), ink: svg(EW, H, ink, { ...o, ga: 0.8, gb: -0.6 }), sheen: svg(EW, H, sheen, { ...o, ga: 1.2, gb: -0.7 }) };
})();

// ---------------------------------------------------------------- joint: a four-leaved boss
const JW = 30, JH = 29;
const boss = (() => {
  seed = 5;
  let F = '', I = '', S = '';
  for (const a of [-42, 48, 136, 226]) {
    const r = 3.2, x = JW / 2 + Math.cos(a * Math.PI / 180) * r, y = JH / 2 + Math.sin(a * Math.PI / 180) * r;
    const lf = leaf(x, y, a, R(9.4, 10.6), R(5.4, 6.2), R(-0.8, 0.8), { veins: false, ol: 0.85 });
    F += lf.fill; I += lf.ink; S += lf.sheen;
  }
  const ball = `<circle cx='${JW / 2}' cy='${JH / 2}' r='3.7' fill='#000' stroke='none'/>`;
  const o = { freq: 0.08, scale: 1 };
  return {
    leaf: svg(JW, JH, F, { ...o, ga: 1.4, gb: -0.74 }),
    ball: svg(JW, JH, ball, { ...o, ga: 1, gb: -0.7 }),
    ink: svg(JW, JH, I + `<circle cx='${JW / 2}' cy='${JH / 2}' r='3.8' stroke='#000' stroke-width='.9'/><path d='M13,15.6L12.5,17.2M14.4,16.2L14,17.8M15.8,16.3L15.5,17.7' stroke='#000' stroke-width='.45'/>`, { ...o, ga: 0.8, gb: -0.6 }),
    sheen: svg(JW, JH, S + `<path d='M14,12.8Q15.6,11.9 17,13.2' stroke='#000' stroke-width='.9'/>`, { ...o, ga: 1.2, gb: -0.7 }),
  };
})();

// ---------------------------------------------------------------- heading: a sprig, a twig rule, its last leaf
const sprig = (() => {
  seed = 31;
  const a = leaf(8.2, 8.6, -34, 8.6, 4.6, -0.5, { veins: false, ol: 0.8 });
  const b = leaf(4.6, 11.4, -98, 6.4, 3.8, 0.5, { veins: false, ol: 0.75 });
  const c = leaf(6.4, 11.6, 14, 7.6, 4, 0.7, { veins: false, ol: 0.75 });
  const st = `M1,16.2Q3.4,13.6 5.6,11.6Q7,10.2 8.2,8.6`;
  const o = { freq: 0.09, scale: 0.9 };
  return {
    fill: svg(18, 19, `<path d='${st}' stroke='#000' stroke-width='1.3'/>` + a.fill + b.fill + c.fill, { ...o, ga: 1.3, gb: -0.74 }),
    ink: svg(18, 19, a.ink + b.ink + c.ink, { ...o, ga: 0.8, gb: -0.6 }),
    sheen: svg(18, 19, a.sheen + b.sheen + c.sheen, { ...o, ga: 1.2, gb: -0.7 }),
  };
})();
const RW = 228, RH = 9;
const twigRule = (() => {
  seed = 77;
  let d = `M${-RW},4.5`, x = -RW;
  while (x < 2 * RW) { const s = RW / 6; d += `Q${f(x + s / 2)},${f(4.5 + R(-1.1, 1.1))} ${f(x + s)},4.5`; x += s; }
  // Three small buds on the twig, unevenly placed.
  let buds = '';
  for (const bx of [41, 118, 171]) buds += `M${bx},4.6q1.6,-2.6 4.4,-2.9M${bx + 60},0`;
  return svg(RW, RH, `<path d='${d}' stroke='#000' stroke-width='1.05'/><path d='M41,4.4q1.4,-2.2 3.9,-2.6M118,4.7q1.6,2.3 4.2,2.4M171,4.5q1.2,-2.3 3.6,-2.9' stroke='#000' stroke-width='.9'/>`, { rep: true, freq: 0.05, scale: 1.2, ga: 1.1, gb: -0.7 });
})();
const tip = (() => {
  seed = 13;
  const a = leaf(2.5, 5.4, -8, 11.5, 5.2, 0.9, { ol: 0.8 });
  const o = { freq: 0.09, scale: 0.9 };
  return { fill: svg(16, 11, `<path d='M0,5.5L2.5,5.4' stroke='#000' stroke-width='1.1'/>` + a.fill, { ...o, ga: 1.3, gb: -0.74 }), ink: svg(16, 11, a.ink, { ...o, ga: 0.8, gb: -0.6 }) };
})();

// The split: a thin shoot, and a bud where it starts.
const SW = 190;
const shootLine = (() => {
  seed = 3;
  let d = `M${-SW},5`, x = -SW;
  while (x < 2 * SW) { const s = SW / 5; d += `Q${f(x + s / 2)},${f(5 + R(-1.3, 1.3))} ${f(x + s)},5`; x += s; }
  return svg(SW, 10, `<path d='${d}' stroke='#000' stroke-width='1.05'/><path d='M57,5q1.5,-2.4 4,-2.8M133,5.2q1.4,2.2 3.8,2.4' stroke='#000' stroke-width='.9'/>`, { rep: true, freq: 0.05, scale: 1.2, ga: 1.1, gb: -0.7 });
})();
const bud = (() => {
  seed = 19;
  const a = leaf(1.5, 5, 0, 9, 4.6, 0.3, { veins: false, ol: 0.8 });
  const o = { freq: 0.09, scale: 0.8 };
  return { fill: svg(12, 10, a.fill, { ...o, ga: 1.3, gb: -0.74 }), ink: svg(12, 10, a.ink, { ...o, ga: 0.8, gb: -0.6 }) };
})();

// Paper grain for the surface.
const grain = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' seed='7' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 0 0 -1.05'/></filter><rect width='240' height='240' filter='url(#g)'/></svg>`;
const fibre = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.012 .16' numOctaves='2' seed='3' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1.1 0 0 -.5'/></filter><rect width='300' height='300' filter='url(#g)'/></svg>`;

const css = fs.readFileSync(path.join(dir, '03.src.css'), 'utf8').replace(/\$\{([\w.]+)\}/g, (_, k) => {
  const v = k.split('.').reduce((o, p) => o?.[p], { lush, thin, rod, fin, boss, sprig, twigRule, tip, shootLine, bud, grain, fibre });
  if (typeof v !== 'string') throw new Error(`no drawing ${k}`);
  return uri(v);
});
fs.writeFileSync(path.join(dir, '..', 'variants', '03.css'), css);
console.log('variants/03.css', `${(css.length / 1024).toFixed(1)} kB`);

// A debug sheet: the drawings big, in fixed colours.
{
  const lay = (m, col, extra = '') => `<i style="position:absolute;inset:0;background:${col};-webkit-mask:${uri(m).replace(/"/g, '&quot;')} 0 0/auto 100% repeat-x;${extra}"></i>`;
  const strip = (v, y) => `<div style="position:absolute;left:0;top:${y}px;width:1500px;height:120px;background:linear-gradient(#1a0e0e 50%,#000 50%)">` +
    lay(rod, 'linear-gradient(transparent 41.5%,#0c0806 41.5% 45.5%,#c9a37a 45.5% 49%,#8a6a48 49% 52.5%,#5a4530 52.5% 54.5%,#0c0806 54.5% 58.5%,transparent 58.5%)') + lay(v.wood, '#8a6a48') + lay(v.leaf, '#8a9a58') + lay(v.ink, '#0c0806') + lay(v.sheen, '#f4e6c8') + '</div>';
  fs.writeFileSync(path.join(dir, 'dbg.html'), `<body style="margin:0;background:#222">${strip(lush, 0)}${strip(thin, 130)}<div style="position:absolute;left:0;top:270px;width:1500px;height:40px;background:linear-gradient(#1a0e0e 50%,#000 50%)">${lay(lush.wood, '#8a6a48')}${lay(lush.leaf, '#8a9a58')}${lay(lush.ink, '#0c0806')}${lay(lush.sheen, '#f4e6c8')}</div></body>`);
}
