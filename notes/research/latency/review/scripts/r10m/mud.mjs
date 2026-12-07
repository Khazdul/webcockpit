// r10: Mudlet per send in M42 (and M41 for reference): first commit, first commit holding the text area (damage from 0,214),
// what the first commit held, the text area's size, and the commits before the text.
import fs from 'node:fs';
import { q } from '../r5/lib.mjs';
const H = process.env.HOME + '/.cache/webcockpit-latency/';
const blocks = [['s98', 'm42-p-r1'], ['s98', 'm42-p-r2'], ['s98', 'm42-b-r1'], ['s98', 'm42-b-r2'], ['s97', 'm41-p-r1'], ['s97', 'm41-p-r2'], ['s97', 'm41-b-r1'], ['s97', 'm41-b-r2']];
const f = (x) => (Number.isFinite(x) ? x.toFixed(2) : '-');
for (const [s, b] of blocks) for (const n of fs.readdirSync(H + s + '/' + b).filter((x) => /mudlet.*\.json$/.test(x)).sort()) {
  const d = JSON.parse(fs.readFileSync(H + s + '/' + b + '/' + n, 'utf8'));
  const main = d.all.filter((c) => c[1] === d.main);
  const first = [], text = [], before = {}, sizes = {}; let notFirst = 0, both = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 2000;
    const cs = main.filter((c) => c[0] > t && c[0] < until);
    if (!cs.length) continue;
    first.push(cs[0][0] - t);
    const k = cs.findIndex((c) => c[2].some((x) => x.replace(/\s/g, '').startsWith('0,214,')));
    if (k < 0) continue;
    text.push(cs[k][0] - t);
    const ta = cs[k][2].find((x) => x.replace(/\s/g, '').startsWith('0,214,')); sizes[ta] = (sizes[ta] || 0) + 1;
    if (k > 0) { notFirst++; for (const c of cs.slice(0, k)) { const key = c[2].join(' '); before[key] = (before[key] || 0) + 1; } }
  }
  console.log(`${b} ${n.replace(/^m4\d-.-r\d_r\d_/, '').replace('.json', '').padEnd(18)} first ${f(q(first, .5))}/${f(q(first, .9))}  text ${f(q(text, .5))}/${f(q(text, .9))} n${text.length} textNotFirst ${notFirst}  ${JSON.stringify(sizes)}  before: ${JSON.stringify(before).slice(0, 200)}`);
}
