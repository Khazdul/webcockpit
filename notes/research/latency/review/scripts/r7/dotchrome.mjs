// Chromium with something moving: per reply, the commits after the output's DOM write split by whether their damage
// touches the output pane. Prints the medians of: first commit >= dout+3.8 (any), first pane-touching one (S3), how
// many pane-free commits come between, and the rate of pane-touching commits between replies (sky frames etc.).
//   node dotchrome.mjs <block> <filter>
import { runs, figures, med, p90, fx, rule } from './lib.mjs';
const [block, filt = 'chromium'] = process.argv.slice(2);
for (const run of runs(block).filter((r) => r.includes(filt) && r.includes('chromium'))) {
  const o = figures(block, run);
  const any = [], s3 = [], between = [], dom2s3 = [];
  let paneBetween = 0, span = 0;
  for (const r of o.rs) {
    const a = r.cs.find((c) => c.t >= r.dout + 3.8), s = rule(r, 'S', 3.8);
    any.push(a?.t ?? NaN); s3.push(s?.t ?? NaN);
    if (a && s) between.push(r.cs.filter((c) => c.t >= a.t && c.t < s.t).length);
    const late = r.cs.filter((c) => c.t > 150 && c.pane); paneBetween += late.length; span += Math.max(0, r.gap - 150);
  }
  console.log(`${run.replace(block + '_', '').padEnd(46)} any>=dout+3.8 ${fx(med(any))}/${fx(p90(any))}  S3 ${fx(med(s3))}/${fx(p90(s3))}  pane-free commits before S3 med ${fx(med(between), 0, 2)}  pane commits/s away from replies ${fx(paneBetween / span * 1000)}`);
}
