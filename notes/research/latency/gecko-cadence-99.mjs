// Stage 99 M50: cadences in a Gecko profile over the sends of its run (dump): the parent Compositor's VsyncTimestamp
// (vsyncs it observed), CompositeToTarget, SetDisplayList, and the page's RefreshDriverTick: rate and gap histogram (ms).
//   node notes/research/latency/gecko-cadence-99.mjs <run.profile.json> <run.json>
import fs from 'node:fs';
const root = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const dd = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')); const W0 = dd.midnight + dd.sends[0] - 200, W1 = dd.midnight + dd.sends.at(-1) + 500;
const procs = []; const walk = (p) => { procs.push(p); for (const c of p.processes ?? []) walk(c); }; walk(root);
const get = (pred, name) => { const out = []; for (const p of procs) for (const th of p.threads ?? []) { if (!pred(p, th)) continue; const S = th.stringTable, sc = th.markers.schema; for (const r of th.markers.data) if (S[r[sc.name]] === name) { const t = r[sc.startTime] || r[sc.endTime]; if (r[sc.phase] !== 3) out.push(p.meta.startTime + t); } } return out.filter((t) => t >= W0 && t <= W1).sort((a, b) => a - b); };
const par = (p, th) => p.meta.processType === 0;
const hist = (ts, label) => { const g = ts.slice(1).map((t, i) => t - ts[i]); const b = { '<12': 0, '12-21': 0, '21-38': 0, '38-55': 0, '55-200': 0, '>200': 0 }; for (const x of g) b[x < 12 ? '<12' : x < 21 ? '12-21' : x < 38 ? '21-38' : x < 55 ? '38-55' : x < 200 ? '55-200' : '>200']++; const span = (ts.at(-1) - ts[0]) / 1000; console.log(`  ${label.padEnd(26)} n ${String(ts.length).padStart(5)} ${(ts.length / span).toFixed(1).padStart(5)}/s  gaps ${JSON.stringify(b)}`); };
console.log(process.argv[2].split('/').pop());
hist(get((p, th) => par(p) && th.name === 'Compositor', 'VsyncTimestamp'), 'VsyncTimestamp (Compositor)');
hist(get((p, th) => par(p) && th.name === 'Compositor', 'CompositeToTarget'), 'CompositeToTarget');
hist(get((p, th) => par(p) && th.name === 'Compositor', 'SetDisplayList'), 'SetDisplayList');
hist(get((p, th) => par(p) && th.name === 'Compositor', 'ImageBridgeTransaction'), 'ImageBridgeTransaction');
hist(get((p, th) => par(p) && th.name === 'Compositor', 'EmptyTransaction'), 'EmptyTransaction');
const ct = procs.filter((p) => p.meta.processType !== 0).flatMap((p) => p.threads.filter((t) => t.name === 'GeckoMain').map((th) => ({ p, th }))).sort((a, b) => b.th.markers.data.length - a.th.markers.data.length)[0];
hist(get((p, th) => th === ct.th, 'RefreshDriverTick'), 'RefreshDriverTick (content)');
for (const p of procs) for (const th of p.threads) if (/vsync/i.test(th.name)) console.log('  vsync thread:', p.meta.processType, th.name, th.markers.data.length, 'markers');
