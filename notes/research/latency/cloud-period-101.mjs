// Stage 101, goal 1 round 3: the box's mean luma per rendered refresh (cloud-glass-luma-101.mjs's .luma.json), cut
// into segments (SEGS='name:from-to,...' in s from the recording's start), per segment: the largest cell step
// between pictures (8 x 4 cells are in cloud-steps-101.mjs; here the 4 x 2 cells of the luma file), the range of the
// mean, and the amplitude of the mean at the periods that matter (DFT of the detrended series on the 60 Hz grid):
// 5.5 s (the breathing), 1.2 s and 0.7 s (the deck's key frames, round 4, r30 F2), 3 Hz, 12 Hz, 15 Hz, and the strongest component between 0.1 and 20 Hz.
//   SEGS=... node notes/research/latency/cloud-period-101.mjs <outdir>/<name> ...
import fs from 'node:fs';
const SEGS = (process.env.SEGS ?? 'all:0-999').split(',').map((s) => { const [n, r] = s.split(':'); const [a, b] = r.split('-').map(Number); return { n, a, b }; });
const amp = (x, dt, f) => { let re = 0, im = 0; for (let i = 0; i < x.length; i++) { const p = 2 * Math.PI * f * i * dt; re += x[i] * Math.cos(p); im -= x[i] * Math.sin(p); } return (2 * Math.hypot(re, im)) / x.length; };
for (const base of process.argv.slice(2)) {
  const j = JSON.parse(fs.readFileSync(base + '.luma.json', 'utf8'));
  const t0 = j.t[0];
  const rows = [];
  for (const s of SEGS) {
    const k = j.t.map((t, i) => [(t - t0) / 1000, i]).filter(([t]) => t >= s.a && t < s.b).map(([, i]) => i);
    if (k.length < 60) continue;
    // on a 60 Hz grid: the picture shown at each 1/60 s (sample and hold)
    const T0 = (j.t[k[0]] - t0) / 1000, T1 = (j.t[k.at(-1)] - t0) / 1000, dt = 1 / 60, x = [];
    let q = k[0];
    for (let t = T0; t < T1; t += dt) { while (q + 1 <= k.at(-1) && (j.t[q + 1] - t0) / 1000 <= t) q++; x.push(j.L[q]); }
    // detrend (a straight line)
    const n = x.length, mx = (n - 1) / 2, my = x.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (i - mx) * (x[i] - my); sxx += (i - mx) ** 2; }
    const sl = sxy / sxx, y = x.map((v, i) => v - my - sl * (i - mx));
    let best = [0, 0];
    for (let f = 0.1; f <= 20; f += 0.05) { const a = amp(y, dt, f); if (a > best[1]) best = [f, a]; }
    let cell = 0; for (let i = 1; i < k.length; i++) for (let c = 0; c < j.cells[0].length; c++) cell = Math.max(cell, Math.abs(j.cells[k[i]][c] - j.cells[k[i - 1]][c]));
    rows.push(`${s.n} ${s.a}-${s.b}s: range ${(Math.max(...x) - Math.min(...x)).toFixed(2)} cellstep ${cell.toFixed(2)} | amp 5.5s ${amp(y, dt, 1 / 5.5).toFixed(3)} 3Hz ${amp(y, dt, 3).toFixed(3)} 12Hz ${amp(y, dt, 12).toFixed(3)} 15Hz ${amp(y, dt, 15).toFixed(3)} 1.2s ${amp(y, dt, 1 / 1.2).toFixed(3)} 0.7s ${amp(y, dt, 1 / 0.7).toFixed(3)} peak ${best[0].toFixed(2)}Hz ${best[1].toFixed(3)}`);
  }
  console.log(base.split('/').slice(-2).join('/'));
  for (const r of rows) console.log('  ' + r);
}
