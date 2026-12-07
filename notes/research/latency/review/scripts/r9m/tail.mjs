import fs from 'node:fs';
import { perSend, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
for (const b of ['m41-p-r1','m41-p-r2','m41-b-r1','m41-b-r2']) for (const c of ['firefox0','firefox']) for (const sc of ['c','u']) {
  const f = `${S}/${b}/${b}_r${b.slice(-1)}_${c}_${sc}_night.json`;
  const d = JSON.parse(fs.readFileSync(f,'utf8'));
  const W = [], T=[];
  for (const s of perSend(d)) { const w = s.cs.find((x) => x[0] >= s.dout + 3.6 && x[2] === 'W'); W.push(w ? w[0] : NaN); }
  const all = W.filter(Number.isFinite), head = W.slice(0, -8).filter(Number.isFinite), tail = W.slice(-8).filter(Number.isFinite);
  console.log(b, c, sc, 'n', all.length, 'all', q(all,.5).toFixed(2), q(all,.9).toFixed(2), '| without last 8', q(head,.5).toFixed(2), q(head,.9).toFixed(2), '| last 8 med', q(tail,.5).toFixed(2), 'max', Math.max(...tail).toFixed(1));
}
