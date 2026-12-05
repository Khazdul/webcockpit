// Firefox: commits by damage kind inside the sends phase: within 60 ms after a reply's domOut, and elsewhere; weather frames by the page's counter.
import fs from 'node:fs';
import { kind } from './lib.mjs';
for (const p of process.argv.slice(2)) { const d = JSON.parse(fs.readFileSync(p)); const main = d.all.filter((c) => c[1] === d.main);
  const [a, b] = d.costs.sends; const inR = {}, out = {}; 
  for (const c of main) { if (c[0] < d.sends[1] || c[0] > b.t) continue; const near = d.sends.some((t) => c[0] >= t && c[0] < t + 60); const k = kind(c); (near ? inR : out)[k] = ((near ? inR : out)[k] || 0) + 1; }
  // runs of C commits outside reply windows: group by gaps < 40 ms
  const oc = main.filter((c) => c[0] >= d.sends[1] && c[0] <= b.t && !d.sends.some((t) => c[0] >= t && c[0] < t + 60)).map((c) => c[0]); let groups = 0, last = -1e9; for (const t of oc) { if (t - last > 40) groups++; last = t; }
  console.log(p.split('/').pop().padEnd(52), 'replies', d.sends.length - 1, '| within 60 ms after a reply', JSON.stringify(inR), '| elsewhere', JSON.stringify(out), `in ${groups} groups`, '| wx frames', d.verify?.trial?.wx?.frames, '->', d.verifyEnd?.trial?.wx?.frames, 'skipped', d.verifyEnd?.trial?.wx?.skippedByCap);
}
