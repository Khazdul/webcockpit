// Chromium (or any): replies by the time from the last commit of the main surface before the output's DOM write, in
// buckets; S3 (Chromium) or W (Firefox) median / p90 (n) pooled over the runs matching <filter> in the given blocks.
// Also the same bucketing by the previous *pane-covering* commit, and the share of replies per bucket.
//   node since.mjs <filter> <block> [block...]
import { runs, figures, med, p90, fx } from './lib.mjs';
const [filt, ...blocks] = process.argv.slice(2);
const edges = (process.env.EDGES ?? '0,17,34,50,67,84,1e9').split(',').map(Number);
const rows = [];
for (const b of blocks) for (const run of runs(b).filter((r) => r.includes(filt))) {
  const o = figures(b, run);
  o.rs.forEach((r, i) => rows.push({ since: r.sincePrev, t: o.main[i], run }));
}
console.log(`${filt} in ${blocks.join(',')}: ${new Set(rows.map((r) => r.run)).size} runs, ${rows.length} replies; all ${fx(med(rows.map((r) => r.t)))}/${fx(p90(rows.map((r) => r.t)))}`);
for (let k = 0; k < edges.length - 1; k++) {
  const sel = rows.filter((r) => r.since >= edges[k] && r.since < edges[k + 1]).map((r) => r.t);
  console.log(`  ${String(edges[k]).padStart(3)}-${String(edges[k + 1] > 1e8 ? '' : edges[k + 1]).padEnd(4)} ${fx(med(sel))}/${fx(p90(sel))} (${sel.length})`);
}
