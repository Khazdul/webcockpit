// Stage 96 scratch tool (kept for the record). Run with R6_ROOT=$HOME/.cache/webcockpit-latency/s96/.
// M27 again: per run, msg (send -> WS message handled), dout (send -> output DOM write), dout - msg, and the commit (rule W/S3) lag after dout.
import { runNames, summarise, q, f } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r6/lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
for (const n of runNames(block).filter((x) => x.includes(filt) && !/kitty/.test(x)).sort()) {
  const r = summarise(block, n);
  const msg = r.ss.map((s) => s.msg), dout = r.ss.map((s) => s.dout), hold = r.ss.map((s) => s.dout - s.msg);
  const ff = /firefox/.test(n);
  const c = r.ss.map((s) => (ff ? s.cs.find((c) => c.t >= s.dout + 3.6 && c.k === 'W') : s.cs.find((c) => c.t >= s.dout + 3.8 && c.cov))?.t);
  const lag = r.ss.map((s, i) => c[i] - s.dout);
  console.log(`${n.padEnd(46)} msg ${f(q(msg,.5))} dout ${f(q(dout,.5))}/${f(q(dout,.9))} hold ${f(q(hold,.5))}/${f(q(hold,.9))} commit ${f(q(c,.5))}/${f(q(c,.9))} lag ${f(q(lag,.5))}/${f(q(lag,.9))}`);
}
