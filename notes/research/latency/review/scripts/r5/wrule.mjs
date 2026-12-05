// Firefox runs with the weather's layers on: rule S3 (first output-covering commit >= domOut + 3.6) against rule W (the first whole-window commit >= domOut + 3.6),
// the share of sends where they differ, and the same for weather-off references. node wrule.mjs <dir> [filter]
import fs from 'node:fs';
import { perSend, q, f } from './lib.mjs';
const [dir, filt = ''] = process.argv.slice(2);
for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.json') && /firefox/.test(x) && x.includes(filt)).sort()) {
  const d = JSON.parse(fs.readFileSync(dir + '/' + n)); if (!d.marks) continue;
  const S3 = [], Wr = []; let diff = 0, k = 0, early = 0;
  for (const s of perSend(d)) { k++; const a = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[1]); const w = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[2] === 'W'); if (a) S3.push(a[0]); if (w) Wr.push(w[0]); if (a && w && a !== w) diff++; if (a && !w) early++; }
  console.log(n.replace('.json', '').padEnd(60), `wx=${d.verify?.weather ? 'on ' : 'off'} S3 ${f(q(S3, .5))} /${f(q(S3, .9))}   rule W ${f(q(Wr, .5))} /${f(q(Wr, .9))}   differ in ${String(diff).padStart(3)} of ${k}${early ? ', no W for ' + early : ''}`);
}
