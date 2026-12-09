#!/usr/bin/env node
// Stage 101, the demos: reduces run-m64.sh's block files (s101/demos/<phase>-<arm>-r<n>.txt) to one table: per
// browser and state and arm, package W and the browser's CPU % (mean, min-max, n), the paints and animation frames a
// second in the window's first second, and what ran then (the caption's bar: `transform@wc-wdemo-fill`), the quiet
// page's clock; a run measured locked or on battery is dropped (and said).
//   node notes/research/latency/reduce-m64.mjs <file> ...
import fs from 'node:fs';
import path from 'node:path';

const rows = [];
for (const f of process.argv.slice(2)) {
  const arm = /-(A|B)-r\d/.exec(path.basename(f))?.[1] ?? '?';
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!l.startsWith('JSON ')) continue;
    const r = JSON.parse(l.slice(5));
    r.arm = arm;
    r.file = path.basename(f);
    rows.push(r);
  }
}
// a demo state with no caption at the window's start: the demo never started (pre's first `all` runs typed
// `#weather demo all`, a usage error; the bench types the bare command since)
const noDemo = (r) => !r.state.startsWith('wx:') && !r.verify.start.caption;
const dropped = rows.filter((r) => r.machine.locked !== 'no' || /Discharging/.test(r.machine.bat) || r.machine.profile !== 'balanced' || noDemo(r));
const ok = rows.filter((r) => !dropped.includes(r));
const groups = new Map();
for (const r of ok) {
  const k = `${r.browser}\t${r.state}\t${r.arm}`;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(r);
}
const st = (xs) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return `${m.toFixed(2)} (${Math.min(...xs).toFixed(2)}-${Math.max(...xs).toFixed(2)})`;
};
const order = ['sys0', 'sys', 'chromium'];
const keys = [...groups.keys()].sort((a, b) => {
  const [ba, sa, aa] = a.split('\t'), [bb, sb, ab] = b.split('\t');
  return order.indexOf(ba) - order.indexOf(bb) || sa.split(':').slice(1).join(':').localeCompare(sb.split(':').slice(1).join(':')) || sa.localeCompare(sb) || aa.localeCompare(ab);
});
console.log('browser   state             arm  n  secs  package W mean (min-max)  CPU % mean (min-max)  paints/s raf/s (1st s)  running in the 1st s; quiet clock; balloons');
for (const k of keys) {
  const g = groups.get(k);
  const [b, s, a] = k.split('\t');
  const v = g[0].verify.start;
  const run = [...new Set(g.flatMap((r) => r.verify.start.running))].join(',') || '-';
  console.log(`${b.padEnd(9)} ${s.padEnd(17)} ${a}    ${g.length}  ${String(Math.round(g[0].secs)).padStart(4)}  ${st(g.map((r) => r.watts)).padEnd(24)} ${st(g.map((r) => r.cpu)).padEnd(20)} ${g.map((r) => r.verify.start.paints).join('/')} ${g.map((r) => r.verify.start.raf).join('/')}  ${run}; ${v.quiet?.clock ?? '-'}; ${g.map((r) => r.verify.end.balloonClock).join('/')}`);
}
// the demo against the same weather without its caption (pre), and B against A (m64)
const mean = (k) => { const g = groups.get(k); return g ? g.reduce((x, r) => x + r.watts, 0) / g.length : NaN; };
console.log('\ndifferences (package W)');
for (const k of keys) {
  const [b, s, a] = k.split('\t');
  if (s.startsWith('demo:') && a === 'A' && groups.has(`${b}\tnocap:${s.slice(5)}\tA`)) console.log(`${b.padEnd(9)} ${s.padEnd(17)} demo - nocap (A): ${(mean(k) - mean(`${b}\tnocap:${s.slice(5)}\tA`)).toFixed(2)} W`);
  if (a === 'B' && groups.has(`${b}\t${s}\tA`)) console.log(`${b.padEnd(9)} ${s.padEnd(17)} B - A: ${(mean(k) - mean(`${b}\t${s}\tA`)).toFixed(2)} W`);
}
if (dropped.length) console.log(`\ndropped (locked, battery, profile, or no demo): ${dropped.map((r) => `${r.file} ${r.browser} ${r.state} ${r.machine.bat} locked=${r.machine.locked} ${r.machine.profile}${noDemo(r) ? ' no demo' : ''}`).join('; ')}`);
