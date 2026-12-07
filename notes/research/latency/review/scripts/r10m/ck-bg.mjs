// r10: kitty rows (tt++ bare/loaded, Cockpit). Per send: first commit, second commit (if before the next key/send), and the
// background: commits in quiet windows [s + 60 ms, next key (c) or next send (u) - 5 ms), their count and the exposure.
// P(a background commit falls before the text) ~ 1 - exp(-rate * first) per send (Poisson), summed.
import fs from 'node:fs';
import { q } from '../r5/lib.mjs';
const H = process.env.HOME + '/.cache/webcockpit-latency/s98/';
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-');
const agg = {};
for (const b of ['m42-p-r1', 'm42-p-r2', 'm42-b-r1', 'm42-b-r2']) for (const n of fs.readdirSync(H + b).filter((x) => /kitty.*\.json$/.test(x)).sort()) {
  const d = JSON.parse(fs.readFileSync(H + b + '/' + n, 'utf8'));
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  const typed = d.injects?.length > 0;
  const first = [], second = []; let bg = 0, expo = 0, pAny = 0, nSecond = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const s = d.sends[i], nextS = d.sends[i + 1] ?? s + 400, nextK = typed && d.injects[i + 1] ? d.injects[i + 1][0] : nextS;
    const cs = main.filter((t) => t >= s - 0.5 && t < Math.min(nextK, nextS));
    if (cs.length) first.push(cs[0] - s);
    if (cs.length > 1 && cs[1] - s < 60) { second.push(cs[1] - cs[0]); nSecond++; }
    const a = s + 60, z = Math.min(nextK, nextS) - 5;
    if (z > a) { expo += z - a; bg += main.filter((t) => t >= a && t < z).length; }
  }
  const rate = bg / expo; // per ms
  for (const x of first) pAny += 1 - Math.exp(-rate * x);
  const row = `${b} ${n.replace(/^m42-.-r\d_r\d_kitty_/, '').replace('.json', '').padEnd(10)} first ${f(q(first, .5), 2)}/${f(q(first, .9), 2)}  2nd commit <60ms in ${nSecond}/79 sends, +${f(q(second, .5))} ms  background ${bg} commits in ${f(expo / 1000)} s quiet = ${f(rate * 1000, 2)}/s  expected sends with a bg commit before the first: ${f(pAny, 2)}`;
  console.log(row);
}
