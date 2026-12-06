// Firefox: the lag from the output's DOM write to rule W's commit (fastest 5 %, 10 %, median), the share of replies whose
// W commit is under 5.5 ms after the write, and the median if a second whole-window commit within 25 ms after such an
// early one is taken instead (the "early commit was not the text's" worst case).
//   node lag.mjs <block> [filter]
import { runs, figures, quant, med, p90, fx, rule } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
for (const run of runs(block).filter((r) => r.includes(filt) && !r.includes('kitty') && !r.includes('chromium'))) {
  const o = figures(block, run);
  const lag = o.rs.map((r) => (rule(r, 'W', 3.6)?.t ?? NaN) - r.dout);
  const early = lag.filter((x) => x < 5.5).length;
  const alt = o.rs.map((r) => { const w = rule(r, 'W', 3.6); if (!w) return NaN; if (w.t - r.dout >= 5.5) return w.t; const w2 = r.cs.find((c) => c.whole && c.t > w.t && c.t <= w.t + 25); return w2 ? w2.t : w.t; });
  console.log(`${run.replace(block + '_', '').padEnd(48)} lag p5 ${fx(quant(lag, 0.05))} p10 ${fx(quant(lag, 0.1))} med ${fx(med(lag))} early<5.5 ${String(early).padStart(2)} | W ${fx(med(o.W))}/${fx(p90(o.W))} worst-case ${fx(med(alt))}/${fx(p90(alt))}`);
}
