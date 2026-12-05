// The idle runs (30 sends, then 20 s with nothing sent): pictures per second and the share of time within 200 ms after
// a picture, for the whole idle phase (as r7text.mjs) and for its last 15 s (the first 5 s still hold the end of the
// sends); the damage of the commits in the last 15 s; and the rate per second through the phase.
import { names, load, f } from './r8lib.mjs';
for (const n of names('m9').filter((x) => x.includes('idle'))) {
  const d = load('m9', n), [a, b] = d.costs.idle;
  const mainC = d.all.filter((c) => c[1] === d.main);
  const share = (from, to) => { let busy = 0, upto = from; const ts = mainC.map((c) => c[0]).filter((x) => x >= from - 200 && x < to); for (const x of ts) { const s = Math.max(x, upto, from), e = Math.min(x + 200, to); if (e > s) busy += e - s; upto = Math.max(upto, e); } return busy / (to - from) * 100; };
  const cnt = (from, to) => mainC.filter((c) => c[0] >= from && c[0] < to).length;
  const late = a.t + 5000, kinds = {};
  for (const c of mainC.filter((c) => c[0] >= late && c[0] < b.t)) { const k = c[2].join(';'); kinds[k] = (kinds[k] ?? 0) + 1; }
  const perS = []; for (let t = a.t; t < b.t - 1; t += 1000) perS.push(cnt(t, t + 1000));
  const W = (x, y) => (y.e.package - x.e.package) / ((y.t - x.t) / 1000);
  console.log(n.replace('M9_idle_', '').padEnd(18), 'whole 20 s:', f(cnt(a.t, b.t) / ((b.t - a.t) / 1000)), '/s', f(share(a.t, b.t)), '%   last 15 s:', f(cnt(late, b.t) / ((b.t - late) / 1000)), '/s', f(share(late, b.t)), '%   all-surface commits (r7):', d.commits.filter((x) => x >= a.t && x < b.t).length, 'main:', cnt(a.t, b.t), ' W idle', f(W(a, b)), '\n    per s:', perS.join(' '), '\n    damage, last 15 s:', Object.entries(kinds).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `${k} x${v}`).join('   '), ' pane', JSON.stringify(d.marks.pane));
}
