// Lag (commit - domOut) of text commits by damage kind, on still pages (weather off, unprompted, default Firefox / frame_rate 0, no trial flag), pooled; and of first C / first W with weather on capped.
import { names, load, perSend, q, f } from './lib.mjs';
const pool = {};
const add = (k, v) => (pool[k] ??= []).push(v);
for (const block of ['m11', 'm12', 'm13a', 'm15', 'm16a', 'm17', 'm18b', 'm17w']) for (const n of names(block)) {
  if (!/firefox0?_u/.test(n)) continue;
  const d = load(block, n); if (!d.marks) continue;
  const ff0 = /firefox0/.test(n) ? 'ff0' : 'ff';
  const fl = d.verify?.trial?.flags ?? []; const wx = d.verify?.weather;
  if (d.env?.WC_GMCP !== 'vitals') continue;
  const prof = /perf|poll|c1/.test(n) ? 'x' : '';
  if (prof) continue;
  let key;
  if (!wx && fl.length === 0) key = ff0 + ' still';
  else if (wx && fl.length === 1 && /^wx-cap:(0.2|1)$/.test(fl[0])) key = ff0 + ' ' + fl[0];
  else if (wx && fl.length === 0) key = ff0 + ' wx default';
  else continue;
  for (const s of perSend(d)) {
    const cov = s.cs.filter((c) => c[0] >= 0 && c[0] < 80 && c[1]);
    if (!cov.length) continue;
    const cold = !s.prev.some((c) => c[0] > -250);
    add(`${key} | n covering commits=${Math.min(cov.length, 3)}`, 1);
    if (cov.length === 1) add(`${key} | single ${cov[0][2]} lag${cold ? ' cold' : ' warm'}`, cov[0][0] - s.dout);
    if (cov.length === 1) add(`${key} | single ${cov[0][2]} time${cold ? ' cold' : ' warm'}`, cov[0][0]);
    if (cov.length >= 2) { add(`${key} | multi first ${cov[0][2]} lag${cold ? ' cold' : ' warm'}`, cov[0][0] - s.dout); add(`${key} | multi second ${cov[1][2]} lag${cold ? ' cold' : ' warm'}`, cov[1][0] - s.dout); add(`${key} | multi second ${cov[1][2]} minus first`, cov[1][0] - cov[0][0]); add(`${key} | multi second ${cov[1][2]} time`, cov[1][0]); add(`${key} | multi first ${cov[0][2]} time`, cov[0][0]); }
  }
}
for (const k of Object.keys(pool).sort()) { const a = pool[k]; console.log(k.padEnd(56), 'n', String(a.length).padStart(5), /n covering/.test(k) ? '' : `min ${f(Math.min(...a))} p10 ${f(q(a, .1))} med ${f(q(a, .5))} p90 ${f(q(a, .9))} max ${f(Math.max(...a))}`); }
