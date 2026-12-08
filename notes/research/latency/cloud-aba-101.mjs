// Stage 101, goal 1: on cloud-glass-101.mjs recordings, pictures that come back after a different one (A B A) and how many refreshes each picture is held.
//   node notes/research/latency/cloud-aba-101.mjs <outdir>/<name> ...
import fs from 'node:fs';
for (const base of process.argv.slice(2)) {
  const idx = fs.readFileSync(base + '.frames.idx', 'utf8').split('\n');
  const [w, h] = idx[0].replace('#', '').trim().split(/\s+/).map(Number);
  const raw = fs.readFileSync(base + '.frames'), F = w * h * 3, n = Math.floor(raw.length / F);
  const fr = (k) => raw.subarray(k * F, (k + 1) * F);
  // distinct pictures in order; a picture that comes back after a different one (A B A within 3 distinct)
  const pics = []; for (let k = 0; k < n; k++) if (!k || fr(k).compare(fr(k - 1))) pics.push(k);
  let back = 0; for (let i = 2; i < pics.length; i++) if (!fr(pics[i]).compare(fr(pics[i - 2]))) back++;
  // hold lengths in refreshes
  const holds = {}; for (let i = 1; i < pics.length; i++) { const d = pics[i] - pics[i - 1]; holds[d] = (holds[d] ?? 0) + 1; }
  console.log(base.split('/').slice(-2).join('/'), 'refreshes', n, 'pictures', pics.length, 'ABA', back, 'holds', JSON.stringify(holds));
}
