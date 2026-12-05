// Pictures per second through a run, in 5 s bins from the first send (| marks the end of the sends), main surface only.
//   node r8rate.mjs m9 w-on
import { names, load, states } from './r8lib.mjs';
const [block, filt = '', binS = '5'] = process.argv.slice(2);
const st = states(block);
for (const n of names(block).filter((x) => new RegExp(filt).test(x)).sort((a, b) => st.get(a).order - st.get(b).order)) {
  const d = load(block, n), B = Number(binS) * 1000, t0 = d.sends[0], tEnd = d.costs?.idle?.[1]?.t ?? d.end, tS = d.costs.sends[1].t;
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  let s = '';
  for (let t = t0; t < tEnd; t += B) { const w = Math.min(B, tEnd - t) / 1000; s += (t <= tS && tS < t + B ? '|' : ' ') + String(Math.round(main.filter((x) => x >= t && x < t + B).length / w)).padStart(2); }
  console.log(String(st.get(n).order).padStart(2), n.padEnd(32), s);
}
