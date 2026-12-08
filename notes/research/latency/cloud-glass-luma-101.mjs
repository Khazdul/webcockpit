// Stage 101, goal 1: reduces cloud-glass-101.mjs's recordings. Per run: the box's mean luma (Rec. 601) on every frame
// the compositor rendered, its frame-to-frame changes (|dL| p50, p95, max; a 4 x 2 grid of cells' largest |dL|), and
// the same for the page's own frames (the tap). Optional: PNG strip and chart (cloud-png-101.mjs).
//   node notes/research/latency/cloud-glass-luma-101.mjs <outdir> [name ...]   ->  <name>.luma.json
import fs from 'node:fs';
import path from 'node:path';

const [dir, ...names0] = process.argv.slice(2);
const names = names0.length ? names0 : fs.readdirSync(dir).filter((f) => f.endsWith('.frames')).map((f) => f.slice(0, -7));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
export function readFrames(base) {
  const idx = fs.readFileSync(base + '.frames.idx', 'utf8').split('\n');
  const [w, h] = idx[0].replace('#', '').trim().split(/\s+/).map(Number);
  const t = idx.slice(1).filter(Boolean).map((x) => Number(x) / 1e6);
  const raw = fs.readFileSync(base + '.frames');
  const n = Math.min(t.length, Math.floor(raw.length / (w * h * 3)));
  return { w, h, t: t.slice(0, n), raw, n };
}
for (const name of names) {
  const base = path.join(dir, name);
  const { w, h, t, raw, n } = readFrames(base);
  const GX = 4, GY = 2;
  const L = [], cells = [];
  for (let k = 0; k < n; k++) {
    const o = k * w * h * 3;
    let s = 0;
    const c = new Float64Array(GX * GY), cn = new Float64Array(GX * GY);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = o + (y * w + x) * 3, v = 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2];
      s += v;
      const ci = Math.min(GY - 1, Math.floor((y * GY) / h)) * GX + Math.min(GX - 1, Math.floor((x * GX) / w));
      c[ci] += v; cn[ci]++;
    }
    L.push(s / (w * h));
    cells.push([...c].map((v, i) => v / cn[i]));
  }
  // changed pictures only (a refresh that repeats the picture is not a new frame)
  const d = [], dt = [];
  let cellMax = 0, last = 0;
  for (let k = 1; k < n; k++) {
    if (raw.compare(raw, k * w * h * 3, (k + 1) * w * h * 3, (k - 1) * w * h * 3, k * w * h * 3) === 0) continue;
    d.push(Math.abs(L[k] - L[k - 1]));
    dt.push(t[k] - t[last]);
    last = k;
    for (let i = 0; i < GX * GY; i++) cellMax = Math.max(cellMax, Math.abs(cells[k][i] - cells[k - 1][i]));
  }
  let tap = null;
  try { tap = JSON.parse(fs.readFileSync(base + '.tap.json', 'utf8')); } catch {}
  const pg = tap ? tap.rec.filter((x) => x.src === 'page') : [];
  const pd = pg.slice(1).map((x, i) => Math.abs(x.lum[0][0] - pg[i].lum[0][0]));
  const span = (t[n - 1] - t[0]) / 1000;
  const out = { name, w, h, frames: n, span, changed: d.length, changedPerS: d.length / span, L, t, cells,
    glass: { mean: L.reduce((a, b) => a + b, 0) / n, min: Math.min(...L), max: Math.max(...L), dP50: q(d, 0.5), dP95: q(d, 0.95), dMax: q(d, 1), cellMax },
    page: pg.length ? { n: pg.length, dP95: q(pd, 0.95), dMax: q(pd, 1) } : null, path: tap?.path ?? null };
  // forced phases (WC_PHASES): the box's mean luma in each, from 400 ms after its start
  if (tap?.forces?.length) {
    out.phases = tap.forces.map(([f, t0], i) => {
      const t1 = tap.forces[i + 1]?.[1] ?? Infinity;
      const v = L.filter((_, k) => t[k] >= t0 + 400 && t[k] < t1);
      return { f, n: v.length, L: v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN };
    });
    console.log('  phases', out.phases.map((p) => `${p.f} ${f2(p.L)} (${p.n})`).join(' | '));
  }
  fs.writeFileSync(base + '.luma.json', JSON.stringify(out));
  console.log(`${name.padEnd(20)} glass: ${n} refreshes ${out.changedPerS.toFixed(1)} new/s, L ${f2(out.glass.mean)} [${f2(out.glass.min)}..${f2(out.glass.max)}] |dL| p50 ${f2(out.glass.dP50)} p95 ${f2(out.glass.dP95)} max ${f2(out.glass.dMax)} cell max ${f2(cellMax)} | page: ${pg.length} frames |dL| p95 ${f2(out.page?.dP95)} max ${f2(out.page?.dMax)} | path ${tap?.path?.now ?? '-'}`);
}
