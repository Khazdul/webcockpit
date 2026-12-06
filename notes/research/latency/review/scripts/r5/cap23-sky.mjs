// The sky's part of the band (x 1500–2300 px of 3456: right of the text, left of the side panes): mean per frame,
// its spread, the lowest frames, and the frames within 250 ms after each switch with their means.
import fs from 'node:fs';
import path from 'node:path';
const [dir, dumpDir] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ppm')).sort();
const t = files.map((f) => +f.slice(0, -4));
let sw = [];
for (const f of fs.readdirSync(dumpDir)) if (f.endsWith('.json')) sw = sw.concat(JSON.parse(fs.readFileSync(path.join(dumpDir, f))).verifyEnd?.trial?.wx?.switchAt ?? []);
const m = files.map((f) => {
  const b = fs.readFileSync(path.join(dir, f));
  const hdr = b.toString('latin1', 0, 40).split(/\s+/); const w = +hdr[1], h = +hdr[2];
  const off = b.length - w * h * 3; let s = 0, n = 0;
  for (let y = 0; y < h; y += 2) for (let x = 1500; x < 2300; x += 2) { const i = off + (y * w + x) * 3; s += b[i] + b[i + 1] + b[i + 2]; n += 3; }
  return s / n;
});
const sorted = [...m].sort((a, b) => a - b);
console.log('mean', (m.reduce((a, b) => a + b) / m.length).toFixed(2), 'min', sorted[0].toFixed(2), 'p1', sorted[Math.floor(m.length * 0.01)].toFixed(2), 'p99', sorted[Math.floor(m.length * 0.99)].toFixed(2), 'max', sorted.at(-1).toFixed(2));
// jumps: frame-to-frame change of the mean
const j = m.slice(1).map((v, i) => Math.abs(v - m[i]));
const js = [...j].sort((a, b) => a - b);
console.log('step p50', js[Math.floor(j.length / 2)].toFixed(3), 'p99', js[Math.floor(j.length * 0.99)].toFixed(3), 'max', js.at(-1).toFixed(3));
for (const [s, p] of sw) {
  const ks = t.map((x, k) => [x, k]).filter(([x]) => x >= s - 100 && x < s + 250).map(([x, k]) => `${x - s}:${m[k].toFixed(2)}`);
  console.log(p.padEnd(5), ks.join(' '));
}
