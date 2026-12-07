import fs from 'node:fs';
import { perSend, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const S = process.env.HOME + '/.cache/webcockpit-latency/s97';
for (const b of ['m41-p-r1','m41-p-r2']) for (const c of ['firefox0','firefox']) for (const sc of ['u','c']) {
  const d = JSON.parse(fs.readFileSync(`${S}/${b}/${b}_r${b.slice(-1)}_${c}_${sc}_off.json`,'utf8'));
  const ps = perSend(d); const W=[], Wany=[];
  for (const s of ps) {
    const w = s.cs.find((x) => x[0] >= s.dout + 3.6 && x[2] === 'W');
    const w0 = s.cs.find((x) => x[0] >= s.dout && x[2] === 'W');
    if (w0) Wany.push(w0[0]);
    if (w) W.push(w[0]); else console.log(b,c,sc,'send',s.i,'dout',s.dout.toFixed(1),'commits',JSON.stringify(s.cs.slice(0,4).map(x=>[+x[0].toFixed(1),x[1],x[2]])));
  }
  console.log(b,c,sc,'W',W.length,q(W,.5).toFixed(2),q(W,.9).toFixed(2),' W>=dout (no 3.6)',Wany.length,q(Wany,.5).toFixed(2),q(Wany,.9).toFixed(2));
}
