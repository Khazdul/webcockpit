// r8 (stage 97, M39): exact permutation test over the 8 runs (4 main, 4 feat) and a bootstrap SD of one run median.
//   R7_ROOT=~/.cache/webcockpit-latency/s97/ node perm.mjs firefox_u_quiet_none
import { figures, med, quant } from '../r7/lib.mjs';
const blocks = { m: ['m39-m-r1','m39-m-r2','m39x-m-r3','m39x-m-r4'], f: ['m39-f-r1','m39-f-r2','m39x-f-r3','m39x-f-r4'] };
const client = process.argv[2] ?? 'firefox_u_quiet_none';
const runs = [];
for (const [b, bl] of Object.entries(blocks)) for (const blk of bl) { const r = blk.match(/r\d$/)[0]; const o = figures(blk, `${blk}_${r}_${client}`); runs.push({ b, x: o.main.filter(Number.isFinite) }); }
const mean = (a) => a.reduce((s, c) => s + c, 0) / a.length;
const stat = (idx, f) => { const A = [], B = []; runs.forEach((r, i) => (idx.includes(i) ? B : A).push(r)); return f(A, B); };
const fMeanMed = (A, B) => mean(B.map((r) => med(r.x))) - mean(A.map((r) => med(r.x)));
const fMedMed = (A, B) => med(B.map((r) => med(r.x))) - med(A.map((r) => med(r.x)));
const fPooled = (A, B) => med(B.flatMap((r) => r.x)) - med(A.flatMap((r) => r.x));
const fP90 = (A, B) => mean(B.map((r) => quant(r.x, .9))) - mean(A.map((r) => quant(r.x, .9)));
const combos = []; for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 8; c++) for (let d = c + 1; d < 8; d++) combos.push([a, b, c, d]);
for (const [n, f] of [['mean of run medians', fMeanMed], ['median of run medians', fMedMed], ['pooled median', fPooled], ['mean p90', fP90]]) {
  const obs = stat([4, 5, 6, 7], f); const all = combos.map((c) => stat(c, f));
  console.log(n.padEnd(22), 'obs', obs.toFixed(2), 'perm p(>=obs, one-sided)', (all.filter((v) => v >= obs - 1e-9).length / all.length).toFixed(3), 'perm range', Math.min(...all).toFixed(2), Math.max(...all).toFixed(2));
}
// within-run sampling SD of a run median (bootstrap of replies), pooled
let sds = []; for (const r of runs) { const ms = []; for (let k = 0; k < 2000; k++) { const s = r.x.map(() => r.x[Math.floor(Math.random() * r.x.length)]); ms.push(med(s)); } const m = mean(ms); sds.push(Math.sqrt(mean(ms.map((v) => (v - m) ** 2)))); }
console.log('bootstrap SD of a run median', sds.map((s) => s.toFixed(2)).join(' '));
const mm = runs.filter(r=>r.b==='m').map(r=>med(r.x)), ff = runs.filter(r=>r.b==='f').map(r=>med(r.x));
const sd = (a)=>{const m=mean(a);return Math.sqrt(a.reduce((s,c)=>s+(c-m)**2,0)/(a.length-1));};
console.log('run-median SD m', sd(mm).toFixed(2), 'f', sd(ff).toFixed(2));
