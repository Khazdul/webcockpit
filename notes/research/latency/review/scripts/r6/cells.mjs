// Cells of a block: every state's runs side by side (round order), Firefox by rule W and S3, Chromium by S2 and S3
// (3.8 ms) and the stage's T (first commit at/after the first DOM mark, damage left of the pane's right edge, as
// r7text), terminals by T. Medians / slow tenth per run, package W, CPU.
//   node cells.mjs <block> [filter]
import { runNames, summarise, f, phase, q } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const cells = new Map();
for (const n of runNames(block).filter((x) => x.includes(filt))) {
  const r = summarise(block, n), key = `${r.client} ${r.scene} ${r.sky} ${r.state}`;
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(r);
}
/** The stage's T for Chromium (r7text): first commit >= marks.dom whose damage starts left of the pane's right edge. */
function tStage(r) {
  const p = r.d.marks.pane, dpr = p[4] ?? 2;
  return q(r.ss.map((s) => s.cs.find((c) => c.t >= s.dom)?.t ?? NaN), 0.5);
}
const j = (rs, g) => rs.map(g).join(', ');
for (const k of [...cells.keys()].sort()) {
  const rs = cells.get(k).sort((a, b) => a.round.localeCompare(b.round));
  const ph = rs.map((r) => phase(r.d));
  let t;
  if (!rs[0].S2) t = `T ${j(rs, (r) => `${f(r.T.med, 4)}/${f(r.T.p90, 4)}`)}`;
  else if (rs[0].mode === 'firefox') t = `W ${j(rs, (r) => `${f(r.W.med, 4)}/${f(r.W.p90, 4)}`)} | S3 ${j(rs, (r) => `${f(r.S3.med, 4)}/${f(r.S3.p90, 4)}`)} | differ ${j(rs, (r) => r.differ)}`;
  else t = `S2 ${j(rs, (r) => `${f(r.S2.med, 4)}/${f(r.S2.p90, 4)}`)} | S3 ${j(rs, (r) => `${f(r.S3.med, 4)}/${f(r.S3.p90, 4)}`)} | T~ ${j(rs, (r) => f(tStage(r), 4))} | dout ${j(rs, (r) => f(r.dout, 4))}`;
  console.log(`${k.padEnd(44)} ${t}  W ${ph.map((p) => f(p.W, 4)).join(',')} cpu ${ph.map((p) => f(p.cpu, 3, 0)).join(',')}`);
}
