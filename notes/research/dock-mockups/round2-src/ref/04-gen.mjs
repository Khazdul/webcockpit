// Generates variants/04.css: a line engraving in one light pen. Run: node work-04/gen.mjs
import fs from 'node:fs';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
let seed = 4;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const R = (a, b) => a + (b - a) * rnd();
const f = (v) => String(+v.toFixed(2)).replace(/^(-?)0\./, '$1.');
const uri = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

/** The pen: a wobble and grain bitten out of the alpha; `rep` makes the noise repeat over the tile. */
const pen = (w, h, o = {}) => {
  const { freq = 0.07, scale = 1.1, ga = 1.1, gb = -0.68, rep = false } = o;
  const sub = rep ? ` x='0' y='0' width='${w}' height='${h}'` : '', st = rep ? " stitchTiles='stitch'" : '';
  return `<filter id='f' filterUnits='userSpaceOnUse' x='-8' y='-6' width='${w + 16}' height='${h + 12}' color-interpolation-filters='sRGB'>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='${freq}' numOctaves='2' seed='4'${st} result='n'/>` +
    `<feDisplacementMap in='SourceGraphic' in2='n' scale='${scale}' xChannelSelector='R' yChannelSelector='G' result='d'/>` +
    `<feTurbulence${sub} type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='11'${st}/>` +
    `<feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${ga} 0 0 ${gb}' result='g'/>` +
    `<feComposite in='d' in2='g' operator='out'/></filter>`;
};
const svg = (w, h, body, o = {}) => {
  const g = o.rep ? `<g id='b'>${body}</g><use href='#b' x='${-w}'/><use href='#b' x='${w}'/>` : body;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' preserveAspectRatio='none'><defs>${pen(w, h, o)}${o.defs ?? ''}</defs><g filter='url(#f)' fill='none' stroke='#000' stroke-linecap='round' stroke-linejoin='round'>${g}</g></svg>`;
};

// ---------------------------------------------------------------- the moulding (lying down: the dock above, the game below)
const W = 608, H = 10;
const TOP = 2, THICK = 7.4, THIN = 9; // a thin rule, then the thick-and-thin pair toward the game
/** Hand hatching between the rules, in groups as a hand makes them: each swells and falls, and thins out into stipple. */
function hatching(x0, x1, sd) {
  seed = sd;
  let d = '', d2 = '', dots = '', x = x0 + 3;
  const y0 = THICK - 0.9, top = TOP + 1;
  while (x < x1 - 14) {
    const n = Math.round(R(6, 15)), g = R(2.1, 3.1), tall = R(0.72, 1);
    for (let i = 0; i < n && x < x1 - 5; i++) {
      const len = Math.max(0.3, Math.sin(Math.PI * (i + 0.6) / (n + 0.2)) ** 0.55 * tall + R(-0.08, 0.08)), y1 = y0 - (y0 - top) * len, lean = (y0 - y1) * 0.8;
      d += `M${f(x)},${f(y0)}Q${f(x + lean * 0.5 + R(-0.25, 0.25))},${f((y0 + y1) / 2 + R(-0.3, 0.3))} ${f(x + lean)},${f(y1)}`;
      if (n >= 10 && i > n * 0.3 && i < n * 0.72) d2 += `M${f(x + 3)},${f(y0)}L${f(x + 3 - R(1.6, 2.4))},${f(y0 - R(2, 3))}`;
      x += g + R(-0.3, 0.3);
    }
    // The rest between two groups: a few dots, smaller as they go.
    const rest = Math.min(R(7, 20), x1 - x - 3);
    for (let k = 0, dx = 2.4; dx < rest - 3; k++) { dots += `<circle cx='${f(x + dx)}' cy='${f(y0 - 0.5 + R(-0.35, 0.35))}' r='${f(Math.max(0.3, 0.55 - k * 0.07))}'/>`; dx += R(2.6, 3.6); }
    x += rest;
  }
  return `<path d='${d}' stroke-width='.7' opacity='.78'/><path d='${d2}' stroke-width='.55' opacity='.6'/><g fill='#000' stroke='none' opacity='.75'>${dots}</g>`;
}
const rules = (x0, x1) => `<path d='M${x0},${TOP}H${x1}' stroke-width='.7' opacity='.75'/><path d='M${x0},${THICK}H${x1}' stroke-width='1.25'/><path d='M${x0},${THIN}H${x1}' stroke-width='.5' opacity='.75'/>`;
const band = svg(W, H, rules(0, W) + hatching(0, W, 4), { rep: true, freq: 0.05, scale: 0.9 });
const bandQuiet = svg(W, H, `<path d='M0,${THICK}H${W}' stroke-width='1' opacity='.8'/>`, { rep: true, freq: 0.05, scale: 0.9 });
const bandHot = svg(W, H, `<path d='M0,${THICK}H${W}' stroke-width='1.6'/><path d='M0,${THIN}H${W}' stroke-width='.6'/>`, { rep: true, freq: 0.05, scale: 0.9 });

// The end at the screen (the screen at x = 0): the rules close in a point, the hatching thins out.
const EW = 26;
const end = svg(EW, H, `<path d='M${EW + 2},${TOP}H19C13,${TOP} 8.5,2.2 4,4.6' stroke-width='.7' opacity='.7'/><path d='M${EW + 2},${THICK}H19C13,${THICK} 8.5,6.9 4,4.6' stroke-width='1.25'/>` +
  `<path d='M${EW + 2},${THIN}H21C17,${THIN} 14,9 11.5,8.2' stroke-width='.5' opacity='.75'/><circle cx='1.6' cy='4.6' r='.7' fill='#000' stroke='none'/>` +
  `<path d='M9.8,5.6l.9,-1.2M12.6,6.2l1.5,-2.2M15.6,6.4l2,-2.9M18.6,6.5l2.3,-3.3M21.4,6.5l2,-2.9M24,6.5l1.4,-2' stroke-width='.7' opacity='.78'/>`, { freq: 0.07, scale: 0.8 });

// ---------------------------------------------------------------- a leaf in line (a faint tone inside)
function leaf(x, y, ang, L, w, c = 0, tone = 0.3) {
  const h = w / 2, t = `transform='translate(${f(x)},${f(y)}) rotate(${f(ang)})'`;
  const d = `M0,0C${f(L * 0.16)},${f(-h * 1.3)} ${f(L * 0.6)},${f(-h * 1.2)} ${f(L)},${f(c)}C${f(L * 0.72)},${f(h * 0.9 + c * 0.4)} ${f(L * 0.26)},${f(h * 1.35)} 0,0Z`;
  let hat = '';
  for (let i = 0; i < 3; i++) { const u = 0.26 + 0.2 * i; hat += `M${f(L * u)},${f(c * 0.2 * u + 0.3)}L${f(L * u - L * 0.08)},${f(h * Math.sin(Math.PI * u) * 0.8)}`; }
  return `<g ${t}><path d='${d}' fill='#000' fill-opacity='${tone}' stroke-width='.85'/><path d='M.6,0Q${f(L * 0.5)},${f(c * 0.2 - 0.25)} ${f(L * 0.86)},${f(c * 0.8)}' stroke-width='.55'/><path d='${hat}' stroke-width='.45' opacity='.8'/></g>`;
}

// ---------------------------------------------------------------- joint: a corner block with a four-leaved rose
const JW = 18;
const block = (() => {
  let s = `<rect x='2.2' y='2.2' width='13.6' height='13.6' stroke-width='1.1'/>`;
  for (const a of [-45, 45, 135, 225]) s += leaf(9 + Math.cos(a * Math.PI / 180) * 1.5, 9 + Math.sin(a * Math.PI / 180) * 1.5, a, 5.8, 3.4, 0, 0.32).replace(/<path d='M[^']*L[^']*' stroke-width='.45' opacity='.8'\/>/, '');
  s += `<circle cx='9' cy='9' r='1.15' fill='#000' stroke='none'/>`;
  return svg(JW, JW, s, { freq: 0.08, scale: 0.7 });
})();

// ---------------------------------------------------------------- heading: one sprig after the title
const sprig = svg(30, 15,
  `<path d='M1,10.4C6,10.6 10,9.6 13.5,7.4C16.5,5.5 19.5,4.6 23,5.2C26.6,5.9 27.8,9.2 25.6,10.5C23.9,11.5 22.2,10.2 23,8.7' stroke-width='.95'/>` +
  leaf(7.2, 9.8, -62, 6.6, 3.7, 0.4, 0.34) + leaf(13.2, 7.7, 38, 6.8, 3.7, -0.4, 0.34) + leaf(16.4, 5.7, -50, 5.2, 3.1, 0.3, 0.34), { freq: 0.09, scale: 0.8 });

// The hairline above a heading and in the split; and how the split runs out in three dots.
const LW = 236;
const hair = (() => {
  seed = 9;
  let d = `M${-LW},2.5`, x = -LW;
  while (x < 2 * LW) { const s = LW / 5; d += `Q${f(x + s / 2)},${f(2.5 + R(-0.55, 0.55))} ${f(x + s)},2.5`; x += s; }
  return svg(LW, 5, `<path d='${d}' stroke-width='.9'/>`, { rep: true, freq: 0.05, scale: 0.9 });
})();
const dots = svg(16, 5, `<circle cx='2.4' cy='2.5' r='1' fill='#000' stroke='none'/><circle cx='7.4' cy='2.5' r='.78' fill='#000' stroke='none'/><circle cx='11.8' cy='2.5' r='.56' fill='#000' stroke='none'/>`, { freq: 0.09, scale: 0.5 });
const grain = `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><filter id='g' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' seed='5' stitchTiles='stitch'/><feColorMatrix type='matrix' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 0 0 -1.05'/></filter><rect width='220' height='220' filter='url(#g)'/></svg>`;

const all = { band, bandQuiet, bandHot, end, block, sprig, hair, dots, grain };
const css = fs.readFileSync(path.join(dir, '04.src.css'), 'utf8').replace(/\$\{([\w.]+)\}/g, (_, k) => {
  if (typeof all[k] !== 'string') throw new Error(`no drawing ${k}`);
  return uri(all[k]);
});
fs.writeFileSync(path.join(dir, '..', 'variants', '04.css'), css);
console.log('variants/04.css', `${(css.length / 1024).toFixed(1)} kB`);

// A debug sheet: the drawings big.
{
  const lay = (m, y, h, extra = '') => `<i style="position:absolute;left:0;top:${y}px;width:1500px;height:${h}px;background:#d9c39a;-webkit-mask:${uri(m).replace(/"/g, '&quot;')} ${extra || '0 0/auto 100% repeat-x'}"></i>`;
  fs.writeFileSync(path.join(dir, 'dbg.html'), `<body style="margin:0;background:#120c0a">${lay(band, 10, 60)}${lay(band, 80, 60, '-700px 0/auto 100% repeat-x')}${lay(band, 150, 20)}${lay(band, 180, 10)}${lay(end, 200, 60, '0 0/auto 100% no-repeat')}${lay(block, 200, 108, '300px 0/auto 100% no-repeat')}${lay(sprig, 200, 90, '500px 0/auto 100% no-repeat')}</body>`);
}
