// Mixed-sky runs: every reply put in the flock (busy) or between flocks (quiet) by the main surface's commits in the
// 250 ms before the send (>= 8: the sky draws at 30-60 a second), and for wx-page:auto also by the page's switch log
// (the path shown at the send). The text by rule W / S3 (Firefox) or S2 / S3 (Chromium) per part.
//   node mixed.mjs <block> [filter]
import { runNames, summarise, pick, q, f } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
const pool = new Map();
for (const n of runNames(block).filter((x) => x.includes('_mixed_') && x.includes(filt) && !x.includes('kitty')).sort()) {
  const r = summarise(block, n), ff = r.mode === 'firefox';
  const sw = (r.wx?.switchAt ?? []).map(([e, p]) => [e - r.d.midnight, p]);
  const pathAt = (t) => { let p = sw.length ? 'page' : '-'; for (const [a, b] of sw) if (a <= t) p = b; return p; };
  const parts = { busy: [], quiet: [] }, parts3 = { busy: [], quiet: [] }, byPath = { ph: [], page: [] };
  let agree = 0, n2 = 0;
  for (const s of r.ss) {
    const part = s.before >= 8 ? 'busy' : 'quiet';
    const a = pick(s, ff ? 'W' : 'S', ff ? 3.6 : 1.5)?.t ?? NaN, b = pick(s, 'S', ff ? 3.6 : 3.8)?.t ?? NaN;
    parts[part].push(a); parts3[part].push(b);
    if (sw.length) { const p = pathAt(s.t); byPath[p]?.push(a); n2++; if ((p === 'ph') === (part === 'busy')) agree++; }
    const key = `${r.client} ${r.scene} ${r.state} ${part}`; if (!pool.has(key)) pool.set(key, []); pool.get(key).push(a);
  }
  const fm = (a) => `${f(q(a, .5))} /${f(q(a, .9))} (n ${String(a.length).padStart(2)})`;
  console.log(`${n.padEnd(46)} ${ff ? 'W ' : 'S2'} busy ${fm(parts.busy)} quiet ${fm(parts.quiet)} | S3 busy ${f(q(parts3.busy, .5))} quiet ${f(q(parts3.quiet, .5))}${sw.length ? ` | by path: ph ${fm(byPath.ph)} page ${fm(byPath.page)} (part = path in ${agree}/${n2})` : ''}`);
}
console.log('\npooled over rounds:');
for (const [k, a] of [...pool].sort()) console.log(`${k.padEnd(40)} ${f(q(a, .5))} /${f(q(a, .9))} n ${a.length}`);
