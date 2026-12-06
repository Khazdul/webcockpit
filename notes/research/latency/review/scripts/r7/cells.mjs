// States side by side, runs in round order. Firefox: rule W and S3 (+ how many replies they differ in); Chromium:
// S2, S3 and T~ (first commit at/after the first DOM mark); kitty: first commit. Per run median/p90, then the output's
// DOM write (send -> domOut) and write -> main rule's commit, medians; package W and CPU.
//   node cells.mjs <block> [filter]
import { runs, figures, med, p90, fx } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const g = new Map();
for (const run of runs(block).filter((r) => r.includes(filt))) {
  const o = figures(block, run), k = `${o.client} ${o.scene} ${o.sky} ${o.state}`;
  if (!g.has(k)) g.set(k, []);
  g.get(k).push(o);
  delete o.d;
}
const mp = (a) => `${fx(med(a), 1, 4)}/${fx(p90(a), 0, 2)}`;
for (const k of [...g.keys()].sort()) {
  const os = g.get(k).sort((a, b) => a.round.localeCompare(b.round));
  const j = (fn) => os.map(fn).join(' ');
  let s;
  if (!os[0].W) s = `T ${j((o) => mp(o.main))}`;
  else if (os[0].mode === 'firefox') s = `W ${j((o) => mp(o.W))} | S3 ${j((o) => mp(o.S3))} | dif ${j((o) => o.differ)}`;
  else s = `S3 ${j((o) => mp(o.S3))} | S2 ${j((o) => mp(o.S2))} | T~ ${j((o) => fx(med(o.T), 1, 4))}`;
  const wr = j((o) => o.dout ? `${fx(med(o.dout), 1, 4)}+${fx(med(o.main.map((t, i) => t - o.dout[i])), 1, 4)}` : '');
  console.log(`${k.padEnd(46)} ${s} | wr+aft ${wr} | W ${j((o) => fx(o.cost.W, 1, 4))} cpu ${j((o) => fx(o.cost.cpu, 0, 3))}`);
}
