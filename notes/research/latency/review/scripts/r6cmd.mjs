// The command scenes: where the commits fall relative to the output pane's DOM mark, and the distributions under three rules.
//   node r6cmd.mjs <block> <filter> [delta=1.5]
// T: rule T (r5text). S: first commit over the output pane at or after domOut. S2: the same at or after domOut + delta ms
// (a commit that leaves within delta of the DOM change was composited before it).
import { runs, load, perSend, q, f } from './r6lib.mjs';
const [block, filt = '', dArg = '1.5'] = process.argv.slice(2); const D = Number(dArg);
const hist = (a, lo, hi, step) => { const h = []; for (let x = lo; x < hi; x += step) h.push(a.filter((v) => v >= x && v < x + step).length); return h.join(' '); };
for (const n of runs(block).filter((x) => x.includes(filt))) {
  const d = load(block, n); if (!d.marks) continue; const ps = perSend(d);
  const rel = ps.flatMap((s) => s.cs.filter((c) => c[3]).map((c) => c[0] - s.dout)).filter((v) => v > -6 && v < 8);
  const S2 = ps.map((s) => s.cs.find((c) => c[3] && c[0] >= s.dout + D)?.[0]).filter(Number.isFinite);
  const T = ps.map((s) => s.T).filter(Number.isFinite), S = ps.map((s) => s.S).filter(Number.isFinite);
  const o2 = ps.map((s) => (s.cs.find((c) => c[3] && c[0] >= s.dout + D)?.[0] ?? NaN) - s.dout).filter(Number.isFinite);
  console.log(n.padEnd(34), 'T', f(q(T, .5)), '/', f(q(T, .9)), ' S', f(q(S, .5)), '/', f(q(S, .9)), ' S2', f(q(S2, .5)), '/', f(q(S2, .9)), ' p25', f(q(S2, .25)), 'p75', f(q(S2, .75)), ' mean', f(S2.reduce((a, b) => a + b, 0) / S2.length), ' dout med/p90', f(q(ps.map((s) => s.dout), .5)), '/', f(q(ps.map((s) => s.dout), .9)), ' dout->S2 med', f(q(o2, .5)));
  console.log('     commits at domOut-6..+8 ms, 1 ms bins:', hist(rel, -6, 8, 1), '   S2 0..40 ms, 4 ms bins:', hist(S2, 0, 40, 4), '  dout 0..20, 2 ms bins:', hist(ps.map((s) => s.dout), 0, 20, 2));
}
