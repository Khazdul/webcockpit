// Stage 101, goal 1: steps in the box between consecutive distinct pictures, on an 8 x 4 grid of cells (luma means),
// per second of the recording: the largest cell step and the number of cell steps above 3 levels. Firefox against
// Chromium on the same script. Prints one row per second, then the totals.
//   node notes/research/latency/cloud-steps-101.mjs <outdir>/<name> ...
import fs from 'node:fs';
const GX = 8, GY = 4, T = Number(process.env.T ?? 3);
for (const base of process.argv.slice(2)) {
  const idx = fs.readFileSync(base + '.frames.idx', 'utf8').split('\n');
  const [w, h] = idx[0].replace('#', '').trim().split(/\s+/).map(Number);
  const t = idx.slice(1).filter(Boolean).map((x) => Number(x) / 1e6);
  // read frame by frame (a recording can pass 2 GiB): the last two frames kept
  const fd = fs.openSync(base + '.frames', 'r'), F = w * h * 3, n = Math.min(t.length, Math.floor(fs.fstatSync(fd).size / F));
  let raw = Buffer.alloc(2 * F);
  const load = (k) => { raw.copy(raw, 0, F, 2 * F); fs.readSync(fd, raw, F, F, k * F); };
  load(0);
  const cells = () => {
    const s = new Float64Array(GX * GY), c = new Float64Array(GX * GY), o = F;
    for (let y = 0; y < h; y++) { const cy = Math.min(GY - 1, Math.floor((y * GY) / h)); for (let x = 0; x < w; x++) { const i = o + (y * w + x) * 3, ci = cy * GX + Math.min(GX - 1, Math.floor((x * GX) / w)); s[ci] += 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2]; c[ci]++; } }
    return s.map((v, i) => v / c[i]);
  };
  let prev = cells(), pk = 0;
  const sec = new Map();
  let total = 0, mx = 0, pics = 0;
  for (let k = 1; k < n; k++) {
    load(k);
    if (!raw.compare(raw, F, 2 * F, 0, F)) continue;
    pics++;
    const c = cells();
    let m = 0, over = 0;
    for (let i = 0; i < c.length; i++) { const d = Math.abs(c[i] - prev[i]); m = Math.max(m, d); if (d > T) over++; }
    const s = Math.floor((t[k] - t[0]) / 1000), e = sec.get(s) ?? [0, 0, 0];
    e[0] = Math.max(e[0], m); e[1] += over; e[2]++;
    sec.set(s, e);
    total += over; mx = Math.max(mx, m);
    prev = c; pk = k;
  }
  console.log(`${base.split('/').slice(-2).join('/')}: ${pics} pictures, cell steps > ${T}: ${total}, largest ${mx.toFixed(2)}`);
  if (process.env.ROWS) console.log('  ' + [...sec].map(([s, [m, o, p]]) => `${s}s:${m.toFixed(1)}/${o}/${p}`).join(' '));
}
