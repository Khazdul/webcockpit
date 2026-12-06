// The page path's slow tenth: replies with a commit of the sky's own (any main-surface commit) in the WIN (default 40) ms before
// the DOM mark against those without; rule W after the mark. If the 2d draw (3 ms) held the reply, the share of
// replies with a sky commit near the mark would be about 2 % and their delay at most 3 ms.
//   node slow.mjs <block> [filter] [WIN ms]
import { runNames, summarise, pick, q, f, load, sends } from './lib.mjs';
const [block, filt = "", winArg = "40"] = process.argv.slice(2);
const WIN = Number(winArg);
for (const n of runNames(block).filter((x) => /firefox/.test(x) && x.includes(filt)).sort()) {
  const r = summarise(block, n), d = r.d;
  const main = d.all.filter((c) => String(c[1]) === String(d.main)).map((c) => c[0]);
  const near = [], far = [];
  for (const s of r.ss) {
    const w = pick(s, 'W', 3.6); if (!w) continue;
    const mark = s.t + s.dout;
    const had = main.some((t) => t >= mark - WIN && t < mark + 3.6);
    (had ? near : far).push(w.t);
  }
  const all = [...near, ...far], p90 = q(all, .9);
  const slowNear = near.filter((x) => x >= p90).length, slowFar = far.filter((x) => x >= p90).length;
  console.log(`${n.padEnd(48)} sky commit within ${WIN} ms before the mark: ${String(near.length).padStart(2)} replies ${f(q(near, .5))} /${f(q(near, .9))} | without: ${String(far.length).padStart(2)} ${f(q(far, .5))} /${f(q(far, .9))} | of the slow tenth (>= ${f(p90)}): ${slowNear} with, ${slowFar} without`);
}
