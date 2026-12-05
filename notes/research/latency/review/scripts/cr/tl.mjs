import fs from 'node:fs';
const [f, dumpf, idx = '5', span = '30'] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const ev = j.traceEvents, c = j.wcClock;
const toWall = (ts) => c.start.wallMs + (ts - c.start.monoUs) / 1000;
const pn = new Map(), tn = new Map();
for (const e of ev) if (e.ph === 'M') { if (e.name === 'process_name') pn.set(e.pid, e.args.name); if (e.name === 'thread_name') tn.set(e.pid + ':' + e.tid, e.args.name); }
const T = d.sends[+idx];
const skip = /PostTask|PerfettoTrace|DoIdleWork|lambda|mojo message|AsyncTask|OnHandleReady|V8\.GC|Marking|ThreadControllerImpl|WaitableEvent|TaskGraphWork/;
const short = { 'Renderer': 'R', 'GPU Process': 'G', 'Browser': 'B', 'Service: network.mojom.NetworkService': 'N' };
const rows = [];
for (const e of ev) {
  if (e.ph === 'M' || !e.ts) continue;
  const w = toWall(e.ts) - T;
  if (w < -1 || w > +span) continue;
  const p = pn.get(e.pid); if (!short[p]) continue;
  const t = tn.get(e.pid + ':' + e.tid) ?? '';
  if (skip.test(e.name) || skip.test(t)) continue;
  if (!'XIibenRC'.includes(e.ph)) continue;
  rows.push([w, `${w.toFixed(2).padStart(7)} ${e.dur !== undefined ? (e.dur / 1000).toFixed(2).padStart(6) : '      '} ${e.ph} ${short[p]}/${t.replace('Chrome_ChildIOThread', 'IO').replace('ThreadPoolForegroundWorker', 'pool').slice(0, 14).padEnd(14)} ${e.name}${process.env.ARGS && e.args && Object.keys(e.args).length ? ' ' + JSON.stringify(e.args).slice(0, +process.env.ARGS) : ''}`]);
}
rows.sort((a, b) => a[0] - b[0]);
console.log(`send ${idx} at ${T}; msg ${d.marks.msg.map((x) => x - d.midnight - T).find((x) => x > -1)?.toFixed(2)}; domOut ${d.marks.domOut.map((x) => x - d.midnight - T).find((x) => x > -1)?.toFixed(2)}; commits ${d.all.filter((c) => c[0] > T - 5 && c[0] < T + +span).map((c) => (c[0] - T).toFixed(2) + ' #' + c[1] + ' ' + c[2].join(';')).join(' | ')}`);
console.log(rows.map((r) => r[1]).join('\n'));
