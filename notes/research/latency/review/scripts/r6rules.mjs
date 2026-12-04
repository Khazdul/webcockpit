// Rule T against the strict rule S (first commit over the output pane at or after marks.domOut), per run.
//   node r6rules.mjs m5 [filter]
import { runs, load, perSend, q, f } from './r6lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
console.log('run'.padEnd(36), ' n   T med/p90     S med/p90   T!=S  T<dout  dout med/max  T-dout min/p10/med  commits within 45ms of send {n:count}  2nd-commit gap med  marksOK');
for (const n of runs(block).filter((x) => x.includes(filt))) {
  const d = load(block, n); const ps = perSend(d); const br = !!d.marks;
  const T = ps.map((s) => s.T).filter(Number.isFinite), S = ps.map((s) => s.S).filter(Number.isFinite);
  const diff = ps.filter((s) => s.T !== s.S).length, before = br ? ps.filter((s) => s.T < s.dout).length : 0;
  const gap = ps.filter((s) => Number.isFinite(s.T)).map((s) => s.T - s.dout);
  const h = {}; const g2 = [];
  for (const s of ps) { const k = s.cs.filter((c) => c[0] < 45).length; h[k] = (h[k] ?? 0) + 1; const after = s.cs.filter((c) => c[0] > (s.T ?? 0)); if (after.length) g2.push(after[0][0] - s.T); }
  const ok = br ? ps.filter((s) => s.msg > -1.5 && s.msg < 6 && s.dout >= s.msg - 0.01).length : ps.length;
  console.log(n.padEnd(36), String(T.length).padStart(3), f(q(T, .5)), '/', f(q(T, .9)), ' ', f(q(S, .5)), '/', f(q(S, .9)), String(diff).padStart(5), String(before).padStart(6), '  ', br ? f(q(ps.map((s) => s.dout), .5)) + ' /' + f(Math.max(...ps.map((s) => s.dout))) : '     -     ', '  ', br ? f(Math.min(...gap)) + ' /' + f(q(gap, .1)) + ' /' + f(q(gap, .5)) : '', '  ', JSON.stringify(h), ' ', f(q(g2, .5)), `(${g2.length})`, ' ', ok + '/' + ps.length);
}
