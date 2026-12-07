// r10: typed Cockpit runs: commits caused by the key (echo through the input pane, send-keys, the game pane) against the reply.
// Per send: k = injection, s = reply sent. Echo offsets (commit - k) from commits before s; does any echo land after s?
import fs from 'node:fs';
import { q } from '../r5/lib.mjs';
for (const file of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  const echo = [], lead = [], lastEcho = [], afterK = []; let risky = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const s = d.sends[i], k = d.injects[i][0], w = d.injects[i][1];
    lead.push(s - k);
    const e = main.filter((t) => t > k && t < s).map((t) => t - k); echo.push(...e); lastEcho.push(e.length ? Math.max(...e) : NaN);
    afterK.push(e.length);
  }
  const maxE = Math.max(...lastEcho.filter(Number.isFinite));
  for (let i = 1; i < d.sends.length; i++) if (d.sends[i] - d.injects[i][0] < maxE) risky++;
  const cnt = {}; for (const n of afterK) cnt[n] = (cnt[n] || 0) + 1;
  console.log(file.split('/').pop(), 'reply-key lead min/med', Math.min(...lead).toFixed(1), q(lead, .5).toFixed(1), '| echo commits per send', JSON.stringify(cnt), '| last echo after key med/p90/max', q(lastEcho, .5).toFixed(1), q(lastEcho, .9).toFixed(1), maxE.toFixed(1), '| sends with lead < max echo', risky);
}
