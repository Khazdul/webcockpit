// node seq.mjs <abs dump.json> [rows]: per send the commits (main surface) until next send: time after send, kind, raw damage; marks. And pattern counts, first-of-kind medians.
import fs from 'node:fs';
import { perSend, q, f } from './lib.mjs';
const d = JSON.parse(fs.readFileSync(process.argv[2])); const rowsN = Number(process.argv[3] ?? 8);
const ps = perSend(d);
const pat = {}; const dmg = {};
for (const s of ps) { const w = s.cs.filter((c) => c[0] < 60); const p = w.map((c) => c[2]).join(' '); pat[p] = (pat[p] || 0) + 1; for (const c of w) for (const r of c[3]) dmg[r] = (dmg[r] || 0) + 1; }
for (const s of ps.slice(0, rowsN)) console.log(`#${s.i} msg ${f(s.msg)} dom ${f(s.dom)} dout ${f(s.dout)} | ` + s.cs.filter((c) => c[0] < 80).map((c) => `${c[0].toFixed(1)}${c[2]}[${c[3].join(';')}]`).join('  ') + ` | prev ${s.prev.slice(-2).map((c) => c[0].toFixed(0) + c[1]).join(',')}`);
console.log('patterns <60ms', JSON.stringify(pat)); console.log('damage', JSON.stringify(Object.fromEntries(Object.entries(dmg).sort((a, b) => b[1] - a[1]).slice(0, 8))));
for (const k of ['W', 'C', 'o']) { const a = ps.map((s) => s.cs.find((c) => c[0] >= 0 && c[0] < 80 && c[2] === k)?.[0]).filter(Number.isFinite); const l = ps.map((s) => { const c = s.cs.find((c) => c[0] >= 0 && c[0] < 80 && c[2] === k); return c ? c[0] - s.dout : NaN; }).filter(Number.isFinite); if (a.length) console.log(`first ${k}: n ${a.length} median ${f(q(a, .5))} p10 ${f(q(a, .1))} p90 ${f(q(a, .9))} ; minus dout: min ${f(Math.min(...l))} p10 ${f(q(l, .1))} med ${f(q(l, .5))} p90 ${f(q(l, .9))}`); }
