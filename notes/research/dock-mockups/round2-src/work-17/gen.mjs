// node work-17/gen.mjs   (run in round2-src/)  ->  variants/17.css
// Generates the two mask tiles of 17 (the contour lines and the vellum's grain and wash)
// and writes them into the CSS below. Edit the CSS here, not in variants/17.css.
import fs from 'node:fs';
import path from 'node:path';
const dir = path.dirname(new URL(import.meta.url).pathname);

// ---------- contour lines of a periodic height field: a seamless tile ----------
const W = 480, H = 456, S = 8;                       // 48 cells x 24 rows of the default font
let seed = 20261128;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const TERMS = [[1, 0, 1], [0, 1, 0.9], [1, 1, 0.7], [1, -1, 0.5], [2, 1, 0.38], [1, 2, 0.32], [2, -1, 0.22], [3, 1, 0.12], [1, 3, 0.1]]
  .map(([kx, ky, a]) => ({ kx, ky, a, p: rnd() * 2 * Math.PI }));
const f = (x, y) => TERMS.reduce((n, t) => n + t.a * Math.sin(2 * Math.PI * (t.kx * x / W + t.ky * y / H) + t.p), 0);
const nx = W / S, ny = H / S;
const g = [];
let lo = Infinity, hi = -Infinity;
for (let j = 0; j <= ny; j++) { g.push([]); for (let i = 0; i <= nx; i++) { const v = f(i * S, j * S); g[j].push(v); lo = Math.min(lo, v); hi = Math.max(hi, v); } }
const LEVELS = 9;
function contour(level) {
  // marching squares; a point is keyed by the grid edge it lies on
  const segs = [];
  const pt = (i0, j0, i1, j1) => {
    const a = g[j0][i0], b = g[j1][i1], t = (level - a) / (b - a);
    return { k: `${i0},${j0},${i1},${j1}`, x: (i0 + (i1 - i0) * t) * S, y: (j0 + (j1 - j0) * t) * S };
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = [g[j][i] > level, g[j][i + 1] > level, g[j + 1][i + 1] > level, g[j + 1][i] > level];
    const e = [];                                                     // crossings on top, right, bottom, left
    if (c[0] !== c[1]) e.push(pt(i, j, i + 1, j));
    if (c[1] !== c[2]) e.push(pt(i + 1, j, i + 1, j + 1));
    if (c[3] !== c[2]) e.push(pt(i, j + 1, i + 1, j + 1));
    if (c[0] !== c[3]) e.push(pt(i, j, i, j + 1));
    if (e.length === 2) segs.push(e);
    else if (e.length === 4) { segs.push([e[0], e[3]]); segs.push([e[1], e[2]]); }
  }
  const at = new Map();
  for (const s of segs) for (const p of s) { if (!at.has(p.k)) at.set(p.k, []); at.get(p.k).push(s); }
  const used = new Set(), chains = [];
  const walk = (s, from) => {
    const out = [];
    let cur = s, p = from;
    for (;;) {
      used.add(cur);
      const q = cur[0] === p ? cur[1] : cur[0];
      out.push(q);
      const next = at.get(q.k).find((n) => !used.has(n));
      if (!next) return out;
      p = next[0].k === q.k ? next[0] : next[1]; cur = next;
    }
  };
  for (const s of segs) {
    if (used.has(s)) continue;
    const fwd = walk(s, s[0]);
    const closed = fwd[fwd.length - 1].k === s[0].k;
    let pts = [s[0], ...fwd];
    if (!closed) { const back = at.get(s[0].k).find((n) => !used.has(n)); if (back) pts = [...walk(back, back[0].k === s[0].k ? back[0] : back[1]).reverse(), ...pts]; }
    chains.push({ pts, closed });
  }
  return chains;
}
const n1 = (v) => String(Math.round(v * 10) / 10);
function d(chain) {
  const p = chain.pts;
  if (p.length < 3) return '';
  const mid = (a, b) => `${n1((a.x + b.x) / 2)} ${n1((a.y + b.y) / 2)}`;
  if (chain.closed) {
    const q = p.slice(0, -1);
    let s = `M${mid(q[q.length - 1], q[0])}`;
    for (let i = 0; i < q.length; i++) s += `Q${n1(q[i].x)} ${n1(q[i].y)} ${mid(q[i], q[(i + 1) % q.length])}`;
    return s + 'Z';
  }
  let s = `M${n1(p[0].x)} ${n1(p[0].y)}L${mid(p[0], p[1])}`;
  for (let i = 1; i < p.length - 1; i++) s += `Q${n1(p[i].x)} ${n1(p[i].y)} ${mid(p[i], p[i + 1])}`;
  return s + `L${n1(p[p.length - 1].x)} ${n1(p[p.length - 1].y)}`;
}
let fine = '', index = '';
for (let l = 0; l < LEVELS; l++) {
  const level = lo + (hi - lo) * (l + 0.5) / LEVELS;
  const path = contour(level).map(d).join('');
  if (l % 4 === 1) index += path; else fine += path;
}
const contours = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" stroke="#000" stroke-linecap="round"><path stroke-opacity=".55" d="${fine}"/><path stroke-opacity="1" stroke-width="1.15" d="${index}"/></svg>`;

// ---------- the vellum: a fine grain, and a slow uneven wash ----------
const noise = (size, freq, oct, sd, mul, add) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><filter id="n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" seed="${sd}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${mul} 0 0 0 ${add}"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>`;
const grain = noise(240, 0.85, 2, 7, 1.7, -0.62);
const wash = noise(760, 0.0052, 3, 11, 1.9, -0.12);
const uri = (svg) => `url("data:image/svg+xml,${svg.replace(/#/g, '%23').replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E')}")`;

// ---------- the corners: the neatline's rings painted once more over the mitre's seam ----------
// A ring is the L that a line at `d` px from the surface's rim (thickness `w`) makes in the joint box.
// "max": the frame turns round the game (the game is at the box's corner ax/ay). "min": it turns
// round the dock (br: the right dock's edge turning along the input row; the game is at left/bottom).
const X = (d) => `calc(var(--gv) + ${d}px)`, Y = (d) => `calc(var(--gh) + ${d}px)`;
const ring = (kind, d, w, c) => kind === 'max'
  ? [`linear-gradient(${c}, ${c}) var(--ax) ${X(d)} var(--ay) 0px / ${w}px ${Y(d + w)} no-repeat`,
     `linear-gradient(${c}, ${c}) var(--ax) 0px var(--ay) ${Y(d)} / ${X(d + w)} ${w}px no-repeat`]
  : [`linear-gradient(${c}, ${c}) left ${X(d)} top 0px / ${w}px calc(100% - ${Y(d)}) no-repeat`,
     `linear-gradient(${c}, ${c}) left ${X(d)} bottom ${Y(d)} / calc(100% - ${X(d)}) ${w}px no-repeat`];
const rings = (kind) => [...ring(kind, 1, 4, 'var(--v-fill)'), ...ring(kind, 0, 6, 'var(--v-ink)'), ...ring(kind, 9, 2, 'var(--v-ink)')].join(',\n    ');

const css = fs.readFileSync(path.join(dir, '17.src.css'), 'utf8')
  .replace('/*RINGS-MAX*/', rings('max')).replace('/*RINGS-MIN*/', rings('min')).replaceAll('/*CONTOURS*/', uri(contours)).replaceAll('/*GRAIN*/', uri(grain)).replaceAll('/*WASH*/', uri(wash));
fs.writeFileSync(path.join(dir, '..', 'variants', '17.css'),
  `/* GENERATED by work-17/gen.mjs from work-17/17.src.css (the mask tiles are drawn there). Edit those, then: node work-17/gen.mjs */\n${css}`);
fs.writeFileSync(path.join(dir, 'contours.svg'), contours.replace('stroke="#000"', 'stroke="#d8b878"').replace('<svg ', '<svg style="background:#111" '));
console.log('variants/17.css', `${(css.length / 1024).toFixed(1)} kB`, 'contours', `${(contours.length / 1024).toFixed(1)} kB`);
