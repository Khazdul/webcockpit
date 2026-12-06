import fs from 'node:fs'; import path from 'node:path';
const [dir] = process.argv.slice(2);
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ppm')).sort();
let runs = [], cur = null;
files.forEach((f, k) => {
  const b = fs.readFileSync(path.join(dir, f)); const hdr = b.toString('latin1', 0, 40).split(/\s+/); const w = +hdr[1], h = +hdr[2]; const off = b.length - w * h * 3;
  let s = 0, n = 0; for (let y = 0; y < h; y += 4) for (let x = 1500; x < 2300; x += 4) { const i = off + (y * w + x) * 3; s += b[i] + b[i + 1] + b[i + 2]; n += 3; }
  const z = s / n < 5;
  if (z && !cur) cur = { from: +f.slice(0, -4), k, n: 0 };
  if (z) cur.n++;
  if (!z && cur) { cur.to = +f.slice(0, -4); runs.push(cur); cur = null; }
});
if (cur) runs.push(cur);
console.log('first', files[0], 'last', files.at(-1), 'n', files.length);
for (const r of runs) console.log(JSON.stringify(r));
