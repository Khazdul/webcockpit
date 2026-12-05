// sends with weather layers on (capped) where exactly one output-covering commit follows the reply within 80 ms: all main-surface commits from -300 to +120 ms
import { names, load, perSend, f } from './lib.mjs';
for (const block of ['m15', 'm16a', 'm17w']) for (const n of names(block)) {
  if (!/firefox0?_u/.test(n) || !/wx-cap:(0.2|1)$/.test(n)) continue;
  const d = load(block, n); const main = d.all.filter((c) => c[1] === d.main);
  for (const s of perSend(d)) {
    const cov = s.cs.filter((c) => c[0] >= 0 && c[0] < 80 && c[1]);
    if (cov.length !== 1) continue;
    const near = main.filter((c) => c[0] > s.t - 300 && c[0] < s.t + 120).map((c) => `${(c[0] - s.t).toFixed(1)}[${c[2].join(';')}]`);
    console.log(n.replace(/_u_wxon\+/, ' '), '#' + s.i, 'dout', f(s.dout), '|', near.join(' '));
  }
}
