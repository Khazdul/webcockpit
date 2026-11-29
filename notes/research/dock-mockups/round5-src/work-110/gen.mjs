// node work-110/gen.mjs   (in round5-src/)
// Writes variants/110.css … 113.css (round 6, Braid). Each is today's Braid (work-50/tpl/50.css,
// read and rescoped, its weave hover cut out) with the drawings work-50/gen.mjs makes (the same code,
// copied here so 50–54 are untouched), plus the parts in work-110/tpl/NNN.css: the new hover (a small
// knotted cord or a few stitches in the row's middle, after 63) and, in 111–113, a borrowed heading box.
// 72's leather tiles come from work-70/lib.mjs's svg(), drawn as in work-72/gen.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { buildDockBraid } from '../../../../../scripts/build-dock-braid.ts';
import { noiseImage } from '../../../../../src/layout/dock-themes/texture.ts';
import { svg } from '../work-70/lib.mjs';

const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(dir, '..');

const num = (v) => { const s = String(Number(v.toFixed(2))); return s === '-0' ? '0' : s.replace(/^(-?)0\./, '$1.'); };
const svgUrl = (s) => `url("data:image/svg+xml,${s.replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`;

// ---------------------------------------------------------------- the real braid (as work-50/gen.mjs)
const real = buildDockBraid();
const prop = (name) => { const m = new RegExp(`--${name}: (url\\("[^"]*"\\));`).exec(real.css); if (!m) throw new Error(name); return m[1]; };
const C = Object.fromEntries([...real.ts.matchAll(/(\w+): ([\d.]+),/g)].map(([, k, v]) => [k, Number(v)]));
const depth = /depth: \[([^\]]*)\]/.exec(real.ts)[1].split(',').map(Number);
const TILE = C.period * C.periods;
function contourMask(d, step, tile, h) {
  const pts = d.map((v, i) => `${num(i * step)},${num(h - v)}`);
  pts.push(`${num(tile)},${num(h - d[0])}`);
  return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${tile} ${h}' width='${tile}' height='${h}' preserveAspectRatio='none'><path d='M0,0L${tile},0L${pts.reverse().join('L')}Z'/></svg>`);
}
const cornerBg = (rIn) => svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10' preserveAspectRatio='none'><path fill-rule='evenodd' d='M0,0H10V10H0Z M0,${num(10 - rIn)}A${num(rIn)},${num(rIn)} 0 0 1 ${num(rIn)},10L0,10Z'/></svg>`);
const elbowBg = (rOut) => svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10' preserveAspectRatio='none'><path d='M10,0L${num(10 - rOut)},0A${num(rOut)},${num(rOut)} 0 0 0 10,${num(rOut)}Z'/></svg>`);

const shared = {
  BAND: prop('braid-band'),
  CORNER: prop('braid-corner'),
  ELBOW: prop('braid-elbow'),
  CONTOUR: contourMask(depth, C.step, TILE, C.lane),
  CORNER_BG: cornerBg(C.rIn),
  ELBOW_BG: elbowBg(C.rOut),
  FIBRES: noiseImage('fibres', 'rgb(222 190 140)'),
  WASH: noiseImage('wash', '#000'),
};

// ---------------------------------------------------------------- the hover marks (masks, filterless)
// A knotted cord, 18 x 6: a hairline of thread with three small knots on it (alpha: thread .45, knots 1).
shared.KNOTS = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='18' height='6' viewBox='0 0 18 6'>`
  + `<path d='M0.5,3.1H17.5' stroke='#000' stroke-opacity='.45' stroke-width='.8'/>`
  + [4, 9, 14].map((x) => `<ellipse cx='${x}' cy='3' rx='1.5' ry='1.3'/><path d='M${x - 1.6},1.8l3.2,2.4' stroke='#000' stroke-width='.5'/>`).join('')
  + `</svg>`);
// Three cross-stitches, 16 x 6: two short slanted strokes each, in thread.
shared.STITCHES = svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='16' height='6' viewBox='0 0 16 6'>`
  + [3, 8, 13].map((x) => `<path d='M${x - 1.7},1.3L${x + 1.7},4.7M${x + 1.7},1.3L${x - 1.7},4.7' stroke='#000' stroke-width='1' stroke-linecap='round'/>`).join('')
  + `</svg>`);

// ---------------------------------------------------------------- 72's leather (work-72/gen.mjs's drawings)
shared.PEBBLE = svg(`<filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='turbulence' baseFrequency='.32' numOctaves='2' seed='5' stitchTiles='stitch'/>`
  + `<feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.2 0 0 0 .9'/></filter><rect width='100%' height='100%' filter='url(#n)'/>`, 200, 200);
// 62's grain (60's core): white fractal noise at 5 %, as a background image
shared.GRAIN62 = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n' x='0' y='0' width='100%25' height='100%25'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' seed='7' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .05 0 0 0 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
shared.MOTTLE = svg(`<filter id='m' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.006 .009' numOctaves='3' seed='31' stitchTiles='stitch'/>`
  + `<feColorMatrix values='0 0 0 0 .55 0 0 0 0 .36 0 0 0 0 .2 0 0 0 1.6 -.62'/></filter><rect width='100%' height='100%' filter='url(#m)'/>`, 800, 800);

// ---------------------------------------------------------------- 50's rules, without its hover
const base50 = fs.readFileSync(path.join(root, 'work-50', 'tpl', '50.css'), 'utf8');
const bodyStart = base50.indexOf('.v50 .dkf {');
const hoverAt = base50.indexOf('/* --- hover:');
if (bodyStart < 0 || hoverAt < 0) throw new Error('50.css: layout changed');
const braid = base50.slice(bodyStart, hoverAt).trimEnd() + '\n';

for (const f of fs.readdirSync(path.join(dir, 'tpl')).filter((f) => f.endsWith('.css')).sort()) {
  const id = f.slice(0, -4);
  const tpl = fs.readFileSync(path.join(dir, 'tpl', f), 'utf8');
  let css = tpl.replace('{{>braid}}', () => braid.replaceAll('.v50', `.v${id}`));
  // parts may hold parts: expand until none is left
  for (let n = 0; /\{\{>/.test(css); n++) {
    if (n > 5) throw new Error(`${f}: parts nest too deep`);
    css = css.replace(/\{\{>([\w.]+)\}\}/g, (_, p) => fs.readFileSync(path.join(dir, 'tpl', p), 'utf8').replaceAll('.vNN', `.v${id}`));
  }
  css = css.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in shared)) throw new Error(`${f}: no {{${k}}}`); return shared[k]; });
  const head = `/* GENERATED by work-110/gen.mjs from work-110/tpl/${f} and work-50/tpl/50.css: edit those\n * and run \`node work-110/gen.mjs\` in round5-src/. */\n`;
  fs.writeFileSync(path.join(root, 'variants', `${id}.css`), head + css);
  fs.copyFileSync(path.join(dir, 'tpl', `${id}.json`), path.join(root, 'variants', `${id}.json`));
  console.log('wrote', id, `${(css.length / 1024).toFixed(1)} kB`);
}
