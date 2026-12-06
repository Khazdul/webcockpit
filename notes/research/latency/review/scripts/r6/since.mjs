// Default Firefox on the page path: the text (rule W) by the time since the main surface's last commit before the
// output's DOM mark (the sky's last picture; the previous reply is 400+ ms back), in buckets, pooled over runs.
//   node since.mjs <block,block,...> <regex on the run name>
import { runNames, summarise, pick, q, f } from './lib.mjs';
const [blocks, filt] = process.argv.slice(2);
const B = [0, 17, 50, 100, 150, 200, 300, 1e9], rows = B.slice(1).map(() => []);
for (const b of blocks.split(',')) for (const n of runNames(b).filter((x) => new RegExp(filt).test(x))) {
  const r = summarise(b, n), main = r.d.all.filter((c) => String(c[1]) === String(r.d.main)).map((c) => c[0]);
  for (const s of r.ss) {
    const w = pick(s, 'W', 3.6); if (!w) continue;
    const mark = s.t + s.dout, prev = main.filter((t) => t < mark).pop();
    const since = prev === undefined ? 1e8 : mark - prev;
    const k = B.findIndex((x, i) => since >= x && since < B[i + 1]); rows[k].push(w.t);
  }
}
for (let i = 0; i < rows.length; i++) console.log(`last commit ${String(B[i]).padStart(3)}-${String(B[i + 1] > 1e6 ? '' : B[i + 1]).padEnd(3)} ms before the mark: n ${String(rows[i].length).padStart(3)}  text ${f(q(rows[i], .5))} /${f(q(rows[i], .9))}`);
