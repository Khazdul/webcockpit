// series-native-p1.sh reduced: first commit after each send (the app: the first that brings game text) (the first send of a run dropped), per cell the mean of
// the runs' medians and p90s (as m69-numbers.mjs), with the runs beside. Runs marked INVALID are left out and named.
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const bad = new Set(); let cur;
for (const l of fs.readFileSync(path.join(dir, 'p1.txt'), 'utf8').split('\n')) {
  if (l.startsWith('## ')) cur = l.slice(3).replaceAll(' ', '_');
  if (l.startsWith('# INVALID') || l.startsWith('# STOP')) { bad.add(cur); console.log(cur, l); }
}
for (const scene of ['u', 'c']) for (const c of ['powwow', 'raw', 'core']) {
  const runs = fs.readdirSync(path.join(dir, 'p1')).filter((f) => f.endsWith(`_${c}.${scene}.json`) && !bad.has(f.slice(0, -5))).map((f) => {
    const d = JSON.parse(fs.readFileSync(path.join(dir, 'p1', f)));
    const v = d.sends.slice(1).map((s, i) => { const next = d.sends[i + 2] ?? Infinity; const t = (d.textCommits ?? d.commits).find((x) => x >= s); return t < next ? t - s : NaN; });
    const ok = v.filter(Number.isFinite);
    return { other: d.textCommits ? d.commits.filter((x) => x >= d.sends[0]).length - d.textCommits.filter((x) => x >= d.sends[0]).length : null, n: ok.length, none: v.length - ok.length, med: q(ok, 0.5), p90: q(ok, 0.9), max: Math.max(...ok) };
  });
  if (!runs.length) { console.log(scene, c, 'no runs'); continue; }
  const f = (k) => `${mean(runs.map((r) => r[k])).toFixed(2)} (${runs.map((r) => r[k].toFixed(2)).join(' ')})`;
  console.log(scene, c.padEnd(6), 'median', f('med'), ' p90', f('p90'), ' max', Math.max(...runs.map((r) => r.max)).toFixed(1), ' n', runs.map((r) => r.n).join('+'), ' none', runs.map((r) => r.none).join('+'), ...(runs[0].other === null ? [] : [' other pictures', runs.map((r) => r.other).join('+')]));
}
