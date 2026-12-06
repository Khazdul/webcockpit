// Stage 96 scratch tool (kept for the record). Run with R6_ROOT=$HOME/.cache/webcockpit-latency/s96/.
import fs from 'node:fs';
const root = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const want = process.argv[3] ?? 'DisplayList';
const procs = []; const walk = (p) => { procs.push(p); for (const c of p.processes ?? []) walk(c); }; walk(root);
for (const p of procs) for (const th of p.threads ?? []) {
  if (th.name !== 'GeckoMain') continue;
  const ms = th.markers.schema, s = th.stringTable;
  const iN = ms.name, iD = ms.data;
  const hits = th.markers.data.filter((r) => s[r[iN]] === want);
  if (hits.length < 50) continue;
  const reasons = new Map();
  for (const r of hits) { const d = r[iD]; const k = JSON.stringify(d ? Object.fromEntries(Object.entries(d).filter(([k]) => !/time|Time|innerWindowID/.test(k))) : null).slice(0, 200); reasons.set(k, (reasons.get(k) ?? 0) + 1); }
  console.log(th.name, p.meta?.processType, hits.length); for (const [k, v] of [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(' ', v, k);
}
