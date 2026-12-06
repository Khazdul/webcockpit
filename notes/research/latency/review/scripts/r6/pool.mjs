// Pool the replies of named cells over blocks and compare two states: per-run medians and slow tenths, pooled median
// and p90, and a bootstrap over runs (resample runs, then replies within each) for the difference of the pooled
// median and p90 (B -A), 2000 draws, a fixed seed.
//   node pool.mjs <client_scene_sky> <stateA> <stateB> <block,block,...> [rule: W|S2|S3]
import { runNames, summarise, pick, q, f } from './lib.mjs';
const [cell, A, B, blocks, ruleArg] = process.argv.slice(2);
const runsOf = (st) => {
  const out = [];
  for (const b of blocks.split(',')) for (const n of runNames(b).filter((x) => x.endsWith(`_${cell}_${st}`))) {
    const r = summarise(b, n), ff = r.mode === 'firefox';
    const rule = ruleArg ?? (ff ? 'W' : 'S3');
    const v = r.ss.map((s) => (rule === 'W' ? pick(s, 'W', 3.6) : rule === 'S2' ? pick(s, 'S', 1.5) : pick(s, 'S', ff ? 3.6 : 3.8))?.t ?? NaN).filter(Number.isFinite);
    out.push({ n, v });
  }
  return out;
};
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const boot = (runs) => { const all = []; for (let i = 0; i < runs.length; i++) { const r = runs[Math.floor(rnd() * runs.length)]; for (let j = 0; j < r.v.length; j++) all.push(r.v[Math.floor(rnd() * r.v.length)]); } return all; };
const ra = runsOf(A), rb = runsOf(B);
for (const [st, rs] of [[A, ra], [B, rb]]) {
  const all = rs.flatMap((r) => r.v);
  console.log(`${st.padEnd(22)} runs ${rs.length}: ${rs.map((r) => `${f(q(r.v, .5), 4)}/${f(q(r.v, .9), 4)}`).join(', ')} | pooled ${f(q(all, .5))} /${f(q(all, .9))} n ${all.length}`);
}
const dm = [], dp = [];
for (let i = 0; i < 2000; i++) { const a = boot(ra), b = boot(rb); dm.push(q(b, .5) - q(a, .5)); dp.push(q(b, .9) - q(a, .9)); }
console.log(`B - A: median ${f(q(dm, .5))} [${f(q(dm, .025))},${f(q(dm, .975))}]   p90 ${f(q(dp, .5))} [${f(q(dp, .025))},${f(q(dp, .975))}]  (95 % bootstrap over runs and replies)`);
