// wx-page:auto on a mixed sky: the text of replies sent within WIN ms after a switch (by direction) against the rest
// of the same path, pooled over the runs of a block. Rule W (Firefox), S2 / S3 (Chromium). Also, per switch, the
// commits of the main surface in the 300 ms after it (a gap there would be a refresh without the sky).
//   node switch.mjs <block> [WIN=1000]
import { runNames, summarise, pick, q, f } from './lib.mjs';
const [block, win = '1000'] = process.argv.slice(2);
const WIN = Number(win);
const pool = new Map();
const add = (k, v) => { if (!pool.has(k)) pool.set(k, []); pool.get(k).push(v); };
for (const n of runNames(block).filter((x) => /_mixed_.*auto/.test(x)).sort()) {
  const r = summarise(block, n), ff = r.mode === 'firefox';
  const sw = (r.wx?.switchAt ?? []).map(([e, p]) => [e - r.d.midnight, p]);
  for (const s of r.ss) {
    const v = pick(s, ff ? 'W' : 'S', ff ? 3.6 : 3.8)?.t ?? NaN;
    let last = null; for (const x of sw) if (x[0] <= s.t) last = x;
    const k = `${r.client} ${r.scene} ${r.state}`;
    if (!last) continue;
    const near = s.t - last[0] < WIN;
    add(`${k} ${last[1]} ${near ? 'after switch' : 'settled'}`, v);
  }
}
for (const [k, a] of [...pool].sort()) console.log(`${k.padEnd(52)} ${f(q(a, .5))} /${f(q(a, .9))} n ${a.length}`);
