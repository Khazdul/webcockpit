// r12: M42 against M41 for the link rows (Firefox instant paint off, tt++ mmapper), by the page's verdict rule.
import fs from 'node:fs';
const W = '/home/ole/proj/webcockpit/.claude/worktrees/feat-98-report/notes/research/latency/review/';
const A = JSON.parse(fs.readFileSync(W + 'r8-final-numbers.json')), B = JSON.parse(fs.readFileSync(W + 'r10-m42-numbers.json'));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sp = (a) => Math.max(...a) - Math.min(...a);
function verdict(X, Y) {
  const gap = [Math.min(...X) - Math.max(...Y), Math.max(...X) - Math.min(...Y)], d = mean(X) - mean(Y);
  const need = Math.max(1, sp(X), sp(Y));
  return { d: d.toFixed(2), v: gap[0] > 0 && d >= need ? 'later' : gap[1] < 0 && -d >= need ? 'sooner' : 'level' };
}
for (const p of ['performance', 'balanced']) for (const [m42, m41] of [['firefox0', 'firefox0 off'], ['tt++', 'tt++ mmapper']]) for (const sc of ['u', 'c']) {
  const b = B.cells[p][`${m42} ${sc}`], a = A.cells[p][`${m41} ${sc}`];
  for (const w of ['medians', 'slowTenths']) console.log(p, m42, sc, w, 'M42', mean(b[w]).toFixed(2), 'M41', mean(a[w]).toFixed(2), JSON.stringify(verdict(b[w], a[w])));
}
// Cockpit against M41 tt++ (what the chart shows) and against M42 tt++ (what the text says)
for (const p of ['performance', 'balanced']) for (const sc of ['u', 'c']) for (const w of ['medians', 'slowTenths']) {
  const ck = B.cells[p][`cockpit ${sc}`][w], t42 = B.cells[p][`tt++ ${sc}`][w], t41 = A.cells[p][`tt++ mmapper ${sc}`][w];
  console.log('cockpit', p, sc, w, 'vs M42 tt', (mean(ck) - mean(t42)).toFixed(2), 'vs M41 tt (chart)', (mean(ck) - mean(t41)).toFixed(2));
}
