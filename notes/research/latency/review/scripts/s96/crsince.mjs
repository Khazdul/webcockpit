// Stage 96 scratch tool (kept for the record). Run with R6_ROOT=$HOME/.cache/webcockpit-latency/s96/.
// Chromium: S3 per reply by the time since the last commit before the output's DOM write (any surface commit), pooled.
import { runNames, summarise, pick, q, f } from '/home/ole/proj/webcockpit/notes/research/latency/review/scripts/r6/lib.mjs';
const [blocks, filt] = process.argv.slice(2);
const B = [0, 8, 17, 34, 50, 84, 1e9], rows = B.slice(1).map(() => []);
let n = 0;
for (const b of blocks.split(',')) for (const nm of runNames(b).filter((x) => new RegExp(filt).test(x))) {
  n++;
  const r = summarise(b, nm), all = r.d.all.map((c) => c[0]);
  for (const s of r.ss) {
    const w = pick(s, 'S', 3.8); if (!w) continue;
    const mark = s.t + s.dout, prev = all.filter((t) => t < mark).pop();
    const since = prev === undefined ? 1e8 : mark - prev;
    rows[B.findIndex((x, i) => since >= x && since < B[i + 1])].push(w.t);
  }
}
console.log(`${filt}: ${n} runs`);
for (let i = 0; i < rows.length; i++) console.log(`  last commit ${String(B[i]).padStart(3)}-${String(B[i + 1] > 1e6 ? '' : B[i + 1]).padEnd(3)} ms before the write: n ${String(rows[i].length).padStart(4)}  text ${f(q(rows[i], .5))} /${f(q(rows[i], .9))}`);
