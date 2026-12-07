// M49 check: glass bad % only over pairs of refreshes the compositor rendered back to back (a degraded compositor
// drops renders and the plain bad % then counts its misses, not the page's); the 30 Hz hold reading on clean stretches.
//   node m49-rendered.mjs <run.glass.txt ...>
import fs from 'node:fs';
import { analyse } from './glass-metrics.mjs';
for (const f of process.argv.slice(2)) {
  const a = analyse(fs.readFileSync(f, 'utf8'));
  const bySeg = new Map();
  for (const e of a.events) { if (!bySeg.has(e.seg)) bySeg.set(e.seg, []); bySeg.get(e.seg).push(e); }
  let n = 0, bad = 0, nAll = 0, badAll = 0, rep = 0;
  const H = f.includes('bal-30') ? 2 : 1;
  for (const es of bySeg.values()) {
    for (let i = 1; i < es.length; i++) {
      const e = es[i], p = es[i - 1];
      nAll++; if (e.rep) rep++;
      const b = e.r < 0.35 || e.r > 1.65;
      if (b) badAll++;
      if (!e.rep && !p.rep && e.k - p.k === 1) { n++; if (b) bad++; }
    }
  }
  // 30 Hz: hold reading on clean stretches only
  let hn = 0, hb = 0;
  if (H === 2) for (const es of bySeg.values()) {
    let last = -1, acc = 0, dirty = false;
    for (const e of es) { acc += e.r; if (e.rep) dirty = true; if (e.r < 0.35) continue;
      if (last >= 0 && e.k - last <= 6 && !dirty) { hn++; if (e.k - last !== 2 || Math.abs(acc - 2) > 0.65) hb++; }
      last = e.k; acc = 0; dirty = false; }
  }
  const name = f.replace(/.*\/(m49-r\d).*bal-seed:1,(.*)\.glass\.txt/, '$1 $2');
  console.log(`${name.padEnd(40)} refreshes ${nAll} not rendered ${(100*rep/nAll).toFixed(1)} % | bad all ${(100*badAll/nAll).toFixed(1)} % | bad on rendered pairs ${(100*bad/n).toFixed(1)} % (n ${n})${H===2?` | hold-bad clean ${(100*hb/hn).toFixed(1)} % (n ${hn})`:''}`);
}
