// Rule W's commit against the output's DOM mark: the lag (W - domOut) by quantile, how many replies have a lag under
// LIM ms (sooner than a text paint ever came with the weather off), and of those how many have a second whole-window
// commit within 25 ms after (the text's own paint, if the first was a frame of the sky begun before the DOM write).
// Also rule W with that case counted at the second W ("W2"): an upper bound for the page path.
//   node lag.mjs <block> [filter] [LIM=5.5]
import { runNames, summarise, q, f } from './lib.mjs';
const [block, filt = '', lim = '5.5'] = process.argv.slice(2);
const LIM = Number(lim);
for (const n of runNames(block).filter((x) => /firefox/.test(x) && x.includes(filt)).sort()) {
  const r = summarise(block, n);
  const lag = [], W2 = []; let early = 0, second = 0;
  for (const s of r.ss) {
    const ws = s.cs.filter((c) => c.t >= s.dout + 3.6 && c.k === 'W');
    if (!ws.length) continue;
    const l = ws[0].t - s.dout; lag.push(l);
    let w = ws[0].t;
    if (l < LIM) { early++; if (ws[1] && ws[1].t - ws[0].t < 25) { second++; w = ws[1].t; } }
    W2.push(w);
  }
  console.log(`${n.padEnd(48)} lag p05 ${f(q(lag, .05))} p10 ${f(q(lag, .1))} p25 ${f(q(lag, .25))} med ${f(q(lag, .5))} | under ${LIM}: ${String(early).padStart(2)} (2nd W within 25: ${String(second).padStart(2)}) | W ${f(q(r.ss.map((s) => s.cs.find((c) => c.t >= s.dout + 3.6 && c.k === 'W')?.t), .5))} /${f(q(r.ss.map((s) => s.cs.find((c) => c.t >= s.dout + 3.6 && c.k === 'W')?.t), .9))}  W2 ${f(q(W2, .5))} /${f(q(W2, .9))}`);
}
