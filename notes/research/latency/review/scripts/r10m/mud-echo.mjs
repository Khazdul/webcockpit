// r10: typed Mudlet runs: text-area commits between the key (XTEST injection) and the reply: the command's echo.
import fs from 'node:fs';
import { q } from '../r5/lib.mjs';
for (const file of process.argv.slice(2)) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ta = (c) => c[2].some((x) => x.replace(/\s/g, '').startsWith('0,214,'));
  const main = d.all.filter((c) => c[1] === d.main && ta(c)).map((c) => c[0]);
  const echo = [], lead = []; let none = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const k = d.injects[i][0], s = d.sends[i]; lead.push(s - k);
    const e = main.filter((t) => t > k && t < s); if (e.length) echo.push(e.at(-1) - k); else none++;
  }
  console.log(file.split('/').pop(), 'echo text-area commit after key med/max', q(echo, .5).toFixed(1), Math.max(...echo).toFixed(1), 'sends without one', none, 'reply lead min', Math.min(...lead).toFixed(1));
}
