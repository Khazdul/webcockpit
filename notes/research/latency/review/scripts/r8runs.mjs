// Every run of a block in time order: rule S2 recomputed, S2next, the lag domOut -> S2's commit, pictures/s, watts, state line.
//   node r8runs.mjs m9 [filter]
import { names, load, states, summary, phase, q, f } from './r8lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const st = states(block);
const rows = names(block).filter((n) => n.includes(filt)).map((n) => ({ n, st: st.get(n) })).sort((a, b) => (a.st?.order ?? 0) - (b.st?.order ?? 0));
console.log('ord time     run'.padEnd(46), ' n   S2 med / p90   S2next med/p90  dout med  lag min/p10/med  lag<3.9  pics/s  W    state');
for (const { n, st: s } of rows) {
  const d = load(block, n), r = summary(d), ph = phase(d, 'sends');
  console.log(String(s?.order ?? '?').padStart(3), s?.time ?? '', n.padEnd(34), String(r.n).padStart(3), f(r.med), '/', f(r.p90), '  ', f(q(r.S2n, .5)), '/', f(q(r.S2n, .9)), '  ', f(q(r.ps.map((x) => x.dout), .5)), '  ', f(Math.min(...r.lag)), f(q(r.lag, .1)), f(q(r.lag, .5)), ' ', String(r.lag.filter((x) => x < 3.9).length).padStart(3), '  ', f(ph?.pics), f(ph?.W), ' ', (s?.state ?? '').replace(/^\S+ /, '').replace('locked=no dpms=1 ', ''), s?.remarks.join('|') ?? '', r.miss.length ? 'MISS ' + r.miss.length : '', d.verify && JSON.stringify(d.verify) !== JSON.stringify(d.verifyEnd) ? 'verifyEnd differs' : '');
}
