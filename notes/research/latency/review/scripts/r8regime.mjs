// Weather keys by flow group, pooled over a key's runs, with the rules S2, S3 (floor: shortest still-page lag) and
// S4 (floor: the median still-page lag of that client in the balanced profile: the text needs as long as on a still page).
// S2next: the commit after S2's (never later than this).  node r8regime.mjs [--json out.json]
// regimes(print, true): Firefox keys also get rule W (review r5, F1: the first whole-window commit at or after domOut + 3.6 ms).
import fs from 'node:fs';
import { names, load, perSend, pick, pickW, q, f, r1 } from './r8lib.mjs';
import { keyOf, FLOOR } from './r8keys.mjs';
const SLOW = { firefox: 6.3, firefox0: 6.2, chromium: 5.5 };
export function regimes(print = false, ruleW = false) {
const G = {};
for (const n of names('m9')) {
  const key = keyOf(n); if (!key || !/\.(clear|rain)\./.test(key)) continue;
  const d = load('m9', n);
  for (const s of perSend(d)) {
    const rate = s.prev.filter((x) => x >= -200).length * 5; const g = rate < 20 ? 'quiet' : rate < 45 ? 'mid' : 'moving';
    const o = ((G[key] ??= {})[g] ??= { n: 0, runs: new Set(), dout: [], S2: [], S3: [], S4: [], S2n: [], rate: [], W: [], noW: 0 });
    o.n++; o.runs.add(n); o.dout.push(s.dout); o.rate.push(rate);
    const a = pick(s, true, 1.5), b = pick(s, true, FLOOR[d.mode]), c = pick(s, true, SLOW[d.mode]);
    if (a) { o.S2.push(a[0]); o.S2n.push(s.cs[a[1] + 1]?.[0] ?? NaN); } if (b) o.S3.push(b[0]); if (c) o.S4.push(c[0]);
    if (ruleW && /^firefox/.test(d.mode)) { const w = pickW(s, FLOOR[d.mode], d.marks?.pane?.[4] ?? 2); if (w != null) o.W.push(w); else o.noW++; }
  }
}
const out = {}; const mp = (a) => `${f(q(a, .5))} /${f(q(a, .9))}`;
if (print) console.log('key'.padEnd(22), 'group    n runs  rate  domOut   S2 med/p90     S3 med/p90     S4 med/p90   S2next med/p90');
for (const key of Object.keys(G).sort()) for (const g of ['quiet', 'mid', 'moving']) {
  const o = G[key][g]; if (!o) continue;
  if (print) console.log(key.padEnd(22), g.padEnd(6), String(o.n).padStart(4), String(o.runs.size).padStart(3), f(q(o.rate, .5)), f(q(o.dout, .5)), '  ', mp(o.S2), '  ', mp(o.S3), '  ', mp(o.S4), '  ', mp(o.S2n));
  if (o.n >= 30) out[`${key}@${g}`] = { sends: o.n, runs: o.runs.size, picturesPerSBefore: q(o.rate, .5), domOut: r1(q(o.dout, .5)), S2: [r1(q(o.S2, .5)), r1(q(o.S2, .9))], S3: [r1(q(o.S3, .5)), r1(q(o.S3, .9))], S4: [r1(q(o.S4, .5)), r1(q(o.S4, .9))], S2next: [r1(q(o.S2n, .5)), r1(q(o.S2n, .9))], ...(ruleW && /^ffs?\./.test(key) ? { W: [r1(q(o.W, .5)), r1(q(o.W, .9))], noW: o.noW, rule: 'W' } : {}) };
}
return out;
}
if (import.meta.url === `file://${process.argv[1]}`) { const out = regimes(true); const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(out, null, 1)); }
