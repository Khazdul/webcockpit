// n98: per send in one run: dout, the commits around it (kind W whole window, C content area), the rule-W pick.
import fs from 'node:fs';
import { perSend, q } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r5/lib.mjs';
const f = process.argv[2];
const d = JSON.parse(fs.readFileSync(f, 'utf8'));
for (const s of perSend(d)) {
  const w = s.cs.find((x) => x[0] >= s.dout + 3.6 && x[2] === 'W');
  const W = w ? w[0] : NaN;
  const pre = s.prev.slice(-3).map((c) => `${c[0].toFixed(1)}${c[1]}`).join(' ');
  const post = s.cs.filter((c) => c[0] < 40).map((c) => `${c[0].toFixed(1)}${c[2]}`).join(' ');
  console.log(String(s.i).padStart(3), W > 8 ? 'LATE' : '    ', 'W', W.toFixed(1).padStart(5), 'dout', s.dout.toFixed(1), '| prev', pre, '| after', post);
}
