// Pooled comparison of two states under rule S2 (domOut + 1.5 ms): difference of medians and p90s with a bootstrap over
// runs and sends (runs resampled, then sends within each run), and key -> text minus the server's wait.
//   node r6boot.mjs <block:filterA[,block:filterA2]> <block:filterB[,...]>
import { runs, load, perSend, q, f } from './r6lib.mjs';
const get = (spec) => spec.split(',').flatMap((s) => { const [b, fl] = s.split(':'); return runs(b).filter((n) => n.includes(fl) && (fl.endsWith('$') ? true : true)).filter((n) => n.endsWith(fl)).map((n) => { const d = load(b, n); const ps = perSend(d); const v = [], k = [];
  for (const s of ps) { const c = d.marks ? s.cs.find((c) => c[2] && c[3] && c[0] >= s.dout + 1.5) : s.cs[0]; if (c) { v.push(c[0]); if (Number.isFinite(s.key)) k.push(c[0] - s.key - s.wait); } } return { n, v, k }; }); });
const [A, B] = process.argv.slice(2).map(get);
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const res = (g) => { const out = []; for (let i = 0; i < g.length; i++) { const r = g[Math.floor(rnd() * g.length)].v; for (let j = 0; j < r.length; j++) out.push(r[Math.floor(rnd() * r.length)]); } return out; };
const pa = A.flatMap((r) => r.v), pb = B.flatMap((r) => r.v); const dm = [], dp = [];
for (let i = 0; i < 2000; i++) { const a = res(A), b = res(B); dm.push(q(b, .5) - q(a, .5)); dp.push(q(b, .9) - q(a, .9)); }
console.log('A', A.map((r) => r.n + ' ' + f(q(r.v, .5)) + (r.k.length ? ' key->text-wait ' + f(q(r.k, .5)) : '')).join(' | '));
console.log('B', B.map((r) => r.n + ' ' + f(q(r.v, .5)) + (r.k.length ? ' key->text-wait ' + f(q(r.k, .5)) : '')).join(' | '));
console.log('  pooled median A', f(q(pa, .5)), 'B', f(q(pb, .5)), ' B-A', f(q(pb, .5) - q(pa, .5)), ' 95 % [', f(q(dm, .025)), ',', f(q(dm, .975)), ']   p90 A', f(q(pa, .9)), 'B', f(q(pb, .9)), ' B-A', f(q(pb, .9) - q(pa, .9)), ' 95 % [', f(q(dp, .025)), ',', f(q(dp, .975)), ']');
