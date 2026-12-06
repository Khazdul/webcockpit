// Firefox: the distribution of (rule W's commit - the output's DOM write) and of (the last commit before W's - the write),
// in 2 ms bins, for the runs matching a filter. With a frame every 16.7 ms, a W lag under ~10 ms would be a frame
// whose paint started before the write.
//   node hist.mjs <block> <filter>
import { runs, figures, fx, rule, med } from './lib.mjs';
const [block, filt] = process.argv.slice(2);
for (const run of runs(block).filter((r) => r.includes(filt) && /firefox0?_/.test(r))) {
  const o = figures(block, run), h = new Array(16).fill(0), prev = [];
  for (const r of o.rs) {
    const w = rule(r, 'W', 3.6); if (!w) continue;
    h[Math.min(15, Math.floor((w.t - r.dout) / 2))]++;
    const p = r.cs.filter((c) => c.t < w.t).at(-1); if (p) prev.push(p.t - r.dout);
  }
  console.log(`${run.replace(block + '_', '').padEnd(44)} ${h.map((x) => String(x).padStart(3)).join('')}  prev-commit med ${fx(med(prev))}`);
}
