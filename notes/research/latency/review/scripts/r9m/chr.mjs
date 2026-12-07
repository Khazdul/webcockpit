import fs from 'node:fs';
import { perSend, summary, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
const f2 = (x) => x.toFixed(1);
for (const p of ['p','b']) for (const sc of ['u','c']) for (const sky of ['off','day','night','cloudy']) {
  const row = [];
  for (const r of [1,2]) {
    const b = `m41-${p}-r${r}`, d = JSON.parse(fs.readFileSync(`${S}/${b}/${b}_r${r}_chromium_${sc}_${sky}.json`, 'utf8'));
    const s2 = summary(d, 1.5), s3 = summary(d, 3.8), s5 = summary(d, 5.0);
    // early fraction: S2 commit within 3.8 of dout ; commits between sends
    const ps = perSend(d); const nc = q(ps.map(s=>s.cs.length),0.5);
    const lagS2 = q(s2.lag,0.5);
    row.push(`S2 ${f2(s2.med)}/${f2(s2.p90)} S3 ${f2(s3.med)}/${f2(s3.p90)} S5 ${f2(s5.med)}/${f2(s5.p90)} dout ${f2(s2.dout)} lag ${f2(lagS2)} cps ${nc}`);
  }
  console.log(p, sc, sky.padEnd(6), row.join('  ||  '));
}
