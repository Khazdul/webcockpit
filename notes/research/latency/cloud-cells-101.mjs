// Stage 101 goal 1 round 4: local blinks the box's mean would average out. The glass frames (cloud-glass-101.mjs) cut
// into GX x GY cells; per cell the luma on a 60 Hz grid (sample and hold), detrended, and its amplitude at the deck's
// key periods (1.2 s, 0.7 s) and the strongest component in 0.3-8 Hz; printed: the largest over all cells, and the
// cell's mean luma (a cell of open black sky has nothing to blink).
//   GX=25 GY=15 node cloud-cells-101.mjs <outdir>/<name> ...
import fs from 'node:fs';
const GX = Number(process.env.GX ?? 25), GY = Number(process.env.GY ?? 15);
const amp = (x, dt, f) => { let re = 0, im = 0; for (let i = 0; i < x.length; i++) { const p = 2 * Math.PI * f * i * dt; re += x[i] * Math.cos(p); im -= x[i] * Math.sin(p); } return (2 * Math.hypot(re, im)) / x.length; };
for (const base of process.argv.slice(2)) {
  const idx = fs.readFileSync(base + '.frames.idx', 'utf8').split('\n');
  const [w, h] = idx[0].replace('#', '').trim().split(/\s+/).map(Number);
  const t = idx.slice(1).filter(Boolean).map((x) => Number(x) / 1e6);
  const raw = fs.readFileSync(base + '.frames');
  const n = Math.min(t.length, Math.floor(raw.length / (w * h * 3)));
  const C = Array.from({ length: GX * GY }, () => new Float64Array(n));
  const cnt = new Float64Array(GX * GY);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cnt[Math.floor((y * GY) / h) * GX + Math.floor((x * GX) / w)]++;
  for (let k = 0; k < n; k++) {
    const o = k * w * h * 3;
    for (let y = 0; y < h; y++) {
      const cy = Math.floor((y * GY) / h) * GX;
      for (let x = 0; x < w; x++) { const i = o + (y * w + x) * 3; C[cy + Math.floor((x * GX) / w)][k] += 0.299 * raw[i] + 0.587 * raw[i + 1] + 0.114 * raw[i + 2]; }
    }
  }
  const dt = 1 / 60, T0 = t[0], T1 = t[n - 1];
  let best = { a12: [0], a07: [0], pk: [0] };
  for (let c = 0; c < GX * GY; c++) {
    const v = C[c].map((s) => s / cnt[c]), x = [];
    let q = 0;
    for (let tt = T0; tt < T1; tt += dt * 1000) { while (q + 1 < n && t[q + 1] <= tt) q++; x.push(v[q]); }
    const m = x.length, mx = (m - 1) / 2, my = x.reduce((a, b) => a + b, 0) / m;
    let sxy = 0, sxx = 0; for (let i = 0; i < m; i++) { sxy += (i - mx) * (x[i] - my); sxx += (i - mx) ** 2; }
    const y = x.map((u, i) => u - my - (sxy / sxx) * (i - mx));
    const a12 = amp(y, dt, 1 / 1.2), a07 = amp(y, dt, 1 / 0.7);
    let pk = [0, 0]; for (let f = 0.3; f <= 8; f += 0.05) { const a = amp(y, dt, f); if (a > pk[1]) pk = [f, a]; }
    if (a12 > best.a12[0]) best.a12 = [a12, c, my];
    if (a07 > best.a07[0]) best.a07 = [a07, c, my];
    if (pk[1] > best.pk[0]) best.pk = [pk[1], c, my, pk[0]];
  }
  const f = (b) => `${b[0].toFixed(3)} (cell ${b[1]}, L ${b[2]?.toFixed(1)}${b[3] ? `, ${b[3].toFixed(2)} Hz` : ''})`;
  console.log(`${base.split('/').slice(-2).join('/')}: ${GX}x${GY} cells, ${n} frames; max amp 1.2 s ${f(best.a12)}; 0.7 s ${f(best.a07)}; peak 0.3-8 Hz ${f(best.pk)}`);
}
