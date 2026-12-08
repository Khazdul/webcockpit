// Stage 101, goal 1: on cloud-glass-101.mjs recordings, per-pixel luma moves between consecutive pictures and reversals (up then down by >= T), a blink a box mean would hide.
//   T=2 node notes/research/latency/cloud-spike-101.mjs <outdir>/<name> ...
import fs from 'node:fs';
// per-pixel temporal spikes over consecutive distinct pictures: luma up then down (or down then up) by >= T each
const T = Number(process.env.T ?? 2);
for (const base of process.argv.slice(2)) {
  const idx = fs.readFileSync(base + '.frames.idx', 'utf8').split('\n');
  const [w, h] = idx[0].replace('#', '').trim().split(/\s+/).map(Number);
  const raw = fs.readFileSync(base + '.frames'), F = w * h * 3, n = Math.floor(raw.length / F);
  const fr = (k) => raw.subarray(k * F, (k + 1) * F);
  const pics = []; for (let k = 0; k < n; k++) if (!k || fr(k).compare(fr(k - 1))) pics.push(k);
  const lum = (k) => { const f = fr(k), o = new Float32Array(w * h); for (let i = 0; i < w * h; i++) o[i] = 0.299 * f[i * 3] + 0.587 * f[i * 3 + 1] + 0.114 * f[i * 3 + 2]; return o; };
  let a = lum(pics[0]), b = lum(pics[1]), spikes = 0, moves = 0, big = 0;
  for (let i = 2; i < pics.length; i++) {
    const c = lum(pics[i]);
    for (let p = 0; p < w * h; p++) {
      const d1 = b[p] - a[p], d2 = c[p] - b[p];
      if (Math.abs(d2) >= T) moves++;
      if (Math.abs(d2) >= 6) big++;
      if ((d1 >= T && d2 <= -T) || (d1 <= -T && d2 >= T)) spikes++;
    }
    a = b; b = c;
  }
  const per = (x) => (x / (pics.length - 2)).toFixed(0);
  console.log(base.split('/').slice(-2).join('/').padEnd(22), 'pictures', pics.length, `px/picture: moved>=${T}`, per(moves), 'moved>=6', per(big), 'reversals', per(spikes), `(${(100 * spikes / Math.max(1, moves)).toFixed(1)} % of moves)`);
}
