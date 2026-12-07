// r10: one Mudlet run's commits: the first 40 (start-up, layout) and those of sends 10-11, damage as logged.
import fs from 'node:fs';
const [file, from = 1, to = 2] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const main = d.all.filter((c) => c[1] === d.main);
const t0 = d.sends[0];
console.log('surfaces', [...new Set(d.all.map((c) => c[1]))], 'main', d.main, 'n', main.length, 'first send at', (t0 - main[0][0]).toFixed(0), 'ms after the first commit');
for (const c of main.filter((c) => c[0] < t0).slice(-25)) console.log('pre', (c[0] - t0).toFixed(1), c[2].join(' '));
for (let i = +from; i <= +to; i++) { const t = d.sends[i]; console.log('send', i); for (const c of main.filter((c) => c[0] > t - 5 && c[0] < d.sends[i + 1])) console.log('  ', (c[0] - t).toFixed(2), c[2].join(' ')); }
