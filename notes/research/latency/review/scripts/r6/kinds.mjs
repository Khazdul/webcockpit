// Commits of the main surface by kind (W whole window, C content area, o other), per reply window
// (the send up to 120 ms after it, or the next send) and between replies; how many replies have exactly one W, how many
// a C before their W (after the DOM mark + 3.6), and the gap C -> W. Tells whether W is the page's own paint (one per
// reply, none elsewhere) in a state, without a strip run.
//   node kinds.mjs <block> [filter]
import { runNames, summarise, q, f } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
for (const n of runNames(block).filter((x) => x.includes(filt) && !x.includes('kitty')).sort()) {
  const r = summarise(block, n); if (!r.ss) continue;
  let oneW = 0, zeroW = 0, multiW = 0, cBefore = 0, wOut = 0, cOut = 0, cIn = 0; const gap = [];
  for (const s of r.ss) {
    const inWin = s.cs.filter((c) => c.t < 120), outWin = s.cs.filter((c) => c.t >= 120);
    const nW = inWin.filter((c) => c.k === 'W').length;
    if (nW === 1) oneW++; else if (nW === 0) zeroW++; else multiW++;
    wOut += outWin.filter((c) => c.k === 'W').length; cOut += outWin.filter((c) => c.k === 'C').length; cIn += inWin.filter((c) => c.k === 'C').length;
    const w = s.cs.find((c) => c.t >= s.dout + 3.6 && c.k === 'W'), c = s.cs.find((c) => c.t >= s.dout + 3.6 && c.k === 'C');
    if (w && c && c.t < w.t) { cBefore++; gap.push(w.t - c.t); }
  }
  console.log(`${n.padEnd(48)} replies ${r.ss.length} oneW ${String(oneW).padStart(2)} zeroW ${String(zeroW).padStart(2)} multiW ${String(multiW).padStart(2)} | C in window ${String(cIn).padStart(4)} | between replies: W ${String(wOut).padStart(4)} C ${String(cOut).padStart(4)} | C before W ${String(cBefore).padStart(2)} gap med ${f(q(gap, .5))}`);
}
