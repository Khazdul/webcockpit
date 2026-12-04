// The commit sequence per send: the damage class and time of every main-surface commit within WIN ms of the send.
//   node r6seq.mjs m5 [filter] [win=60]
// Classes: F whole window; O output pane only; R right of the output pane only (side panes, map); B both sides; I below the output pane (input line); ? other.
import { runs, load, perSend, rect, q, f } from './r6lib.mjs';
const [block, filt = '', winArg = '60'] = process.argv.slice(2); const WIN = Number(winArg);
for (const n of runs(block).filter((x) => x.includes(filt))) {
  const d = load(block, n); if (!d.marks) continue; const p = d.marks.pane, dpr = p[4]; const ps = perSend(d);
  const right = (p[0] + p[2]) * dpr;
  // Chromium's damage is in surface coordinates with the browser's own bars above the page: the page's top is the surface height minus innerHeight.
  const cls = (dm) => { const k = dm.map((s) => { const [x, y, w, h] = rect(s, dpr); if (x === 0 && w >= 3000 && h >= 1800) return 'F'; const l = x < right - 20, r = x + w > right + 20; if (h < 80 && w < 200) return 'I'; return l && r ? 'B' : l ? 'O' : r ? 'R' : '?'; }); return [...new Set(k)].sort().join(''); };
  const pat = {}, times = {};
  for (const s of ps) { const cs = s.cs.filter((c) => c[0] < WIN); const key = cs.map((c) => cls(c[1])).join(' ') || '(none)'; pat[key] = (pat[key] ?? 0) + 1; cs.forEach((c, j) => ((times[key] ??= [])[j] ??= []).push(c[0])); }
  console.log(n, ' dout med', f(q(ps.map((s) => s.dout), .5)));
  for (const [k, v] of Object.entries(pat).sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log('   ', String(v).padStart(3), '×', k.padEnd(14), ' at', times[k]?.map((a) => f(q(a, .5)) + ' (p90' + f(q(a, .9)) + ')').join(', ') ?? '');
}
