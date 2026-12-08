// M54 (stage 99): the anchors (Firefox instant paint off, bare tt++) against M41 and M42 by the page's verdict rule (r12's links.mjs),
// and powwow's gaps to the same-series and M41 rows (what the main chart would show).  node notes/research/latency/m54-links.mjs
import fs from 'node:fs';
const R = new URL('./review/', import.meta.url).pathname;
const A = JSON.parse(fs.readFileSync(R + 'r8-final-numbers.json')), B = JSON.parse(fs.readFileSync(R + 'r10-m42-numbers.json'));
const C = JSON.parse(fs.readFileSync(process.env.M54_JSON ?? R + 'm54-numbers.json'));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sp = (a) => Math.max(...a) - Math.min(...a);
function verdict(X, Y) {
  const gap = [Math.min(...X) - Math.max(...Y), Math.max(...X) - Math.min(...Y)], d = mean(X) - mean(Y);
  const need = Math.max(1, sp(X), sp(Y));
  return `${d.toFixed(2)} ${gap[0] > 0 && d >= need ? 'later' : gap[1] < 0 && -d >= need ? 'sooner' : 'level'}`;
}
for (const p of ['performance', 'balanced']) for (const [c54, m41, m42] of [['firefox0', 'firefox0 off', 'firefox0'], ['tt++', 'tt++ mmapper', 'tt++']]) for (const sc of ['u', 'c']) {
  const x = C.cells[p][`${c54} ${sc}`], a = A.cells[p][`${m41} ${sc}`], b = B.cells[p][`${m42} ${sc}`];
  for (const w of ['medians', 'slowTenths']) console.log(p.slice(0,4), c54.padEnd(8), sc, w.padEnd(10), 'M54', mean(x[w]).toFixed(2), JSON.stringify(x[w]), '| M41', mean(a[w]).toFixed(2), verdict(x[w], a[w]), '| M42', mean(b[w]).toFixed(2), verdict(x[w], b[w]));
}
// powwow vs M41 tt++ (chart) vs same-series tt++
for (const p of ['performance', 'balanced']) for (const sc of ['u', 'c']) for (const w of ['medians', 'slowTenths']) {
  const pw = C.cells[p][`powwow ${sc}`][w], t54 = C.cells[p][`tt++ ${sc}`][w], t41 = A.cells[p][`tt++ mmapper ${sc}`][w], f41 = A.cells[p][`firefox0 off ${sc}`][w], f54 = C.cells[p][`firefox0 ${sc}`][w];
  console.log('powwow', p.slice(0,4), sc, w.padEnd(10), mean(pw).toFixed(2), 'vs M54 tt', (mean(pw)-mean(t54)).toFixed(2), 'vs M41 tt', (mean(pw)-mean(t41)).toFixed(2), 'vs M54 ff', (mean(pw)-mean(f54)).toFixed(2), 'vs M41 ff', (mean(pw)-mean(f41)).toFixed(2));
}
