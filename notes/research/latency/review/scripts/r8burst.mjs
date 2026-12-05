// Firefox with layout.frame_rate 0: where its commits are. Per run: commits before the first send (the dump keeps 1 s),
// in each second after it, and the per-send commit count after the burst; S2 inside and outside the burst.
//   node r8burst.mjs m9 firefox0_u_text
import { names, load, states, summary, q, f } from './r8lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const st = states(block);
for (const n of names(block).filter((x) => new RegExp(filt).test(x)).sort((a, b) => st.get(a).order - st.get(b).order)) {
  const d = load(block, n), t0 = d.sends[0];
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  const perS = []; for (let k = -1; k < 10; k++) perS.push(main.filter((x) => x >= t0 + k * 1000 && x < t0 + (k + 1) * 1000).length);
  // the burst: the longest stretch from the start with gaps under 30 ms
  let endB = null; const after = main.filter((x) => x >= t0 - 1000); for (let i = 1; i < after.length; i++) { if (after[i] - after[i - 1] > 100) { endB = after[i - 1]; break; } }
  const r = summary(d); const inB = [], outB = [];
  r.ps.forEach((s, k) => { const p = r.S2[k]; (s.t <= endB + 50 ? inB : outB).push(p); });
  const kinds = {}; for (const c of d.all.filter((c) => c[1] === d.main && c[0] >= t0 && c[0] < t0 + 1000)) { const k = c[2].join(';'); kinds[k] = (kinds[k] ?? 0) + 1; }
  console.log(n.padEnd(32), 'per s from -1:', perS.join(' '), ' burst ends', f((endB - t0) / 1000, 5, 2), 's  sends in burst', inB.length, 'S2 in', f(q(inB, .5)), 'out', f(q(outB, .5)), '/', f(q(outB, .9)), ' surfaces', [...new Set(d.all.map((c) => c[1]))].join(','), JSON.stringify(kinds).slice(0, 160));
}
