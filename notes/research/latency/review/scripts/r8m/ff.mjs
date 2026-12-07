// r8 (stage 97, M39): default Firefox / Chromium night u per run, main against feat: median, quartiles, write, lag after write.
//   R7_ROOT=~/.cache/webcockpit-latency/s97/ node ff.mjs firefox_u_quiet_none|chromium_u_quiet_none
import { figures, med, p90, quant, fx } from '../r7/lib.mjs';
const blocks = { m: ['m39-m-r1','m39-m-r2','m39x-m-r3','m39x-m-r4'], f: ['m39-f-r1','m39-f-r2','m39x-f-r3','m39x-f-r4'] };
const client = process.argv[2] ?? 'firefox_u_quiet_none';
const pooled = {};
for (const [b, bl] of Object.entries(blocks)) {
  pooled[b] = [];
  for (const blk of bl) {
    const r = blk.match(/r\d$/)[0];
    const o = figures(blk, `${blk}_${r}_${client}`);
    const lag = o.main.map((t, i) => t - o.dout[i]);
    const gaps = o.rs.map(x=>x.gap);
    pooled[b].push(...o.main);
    console.log(b, blk, 'med', fx(med(o.main)), 'p25', fx(quant(o.main,.25)), 'p75', fx(quant(o.main,.75)), 'p90', fx(p90(o.main)), 'mean', fx(o.main.reduce((a,c)=>a+c,0)/o.main.length), 'n', o.main.filter(Number.isFinite).length, 'dout', fx(med(o.dout)), 'lag', fx(med(lag)), 'lagp10', fx(quant(lag,.1)), 'gapmed', fx(med(gaps)));
  }
}
for (const b of ['m','f']) console.log(b, 'pooled med', fx(med(pooled[b])), 'mean', fx(pooled[b].filter(Number.isFinite).reduce((a,c)=>a+c,0)/pooled[b].filter(Number.isFinite).length), 'p90', fx(p90(pooled[b])));
// bootstrap of median over replies, within-run resampling
