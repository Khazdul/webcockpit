import fs from 'node:fs';
const [f, wall, before = '8', after = '2'] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const ev = j.traceEvents, c = j.wcClock;
const toWall = (ts) => c.start.wallMs + (ts - c.start.monoUs) / 1000;
const pn = new Map(), tn = new Map();
for (const e of ev) if (e.ph === 'M') { if (e.name === 'process_name') pn.set(e.pid, e.args.name); if (e.name === 'thread_name') tn.set(e.pid + ':' + e.tid, e.args.name); }
const T = +wall;
const skip = /PostTask|PerfettoTrace|DoIdleWork|lambda|mojo message|AsyncTask|OnHandleReady|V8\.GC|Marking|ThreadControllerImpl|WaitableEvent|TaskGraphWork|UpdateStyleAndLayout|SchedulerStateMachine|Graphics.Pipeline|ScrollTree|draw_property|UpdateDrawProp|Blink\./;
const rows = [];
for (const e of ev) {
  if (e.ph === 'M' || !e.ts) continue;
  const w = toWall(e.ts) - T;
  if (w < -before || w > +after) continue;
  const p = pn.get(e.pid); const t = tn.get(e.pid + ':' + e.tid) ?? '';
  if (/Extension|WebUI|tracing|storage/.test(p)) continue;
  if (skip.test(e.name) || skip.test(t)) continue;
  if (!'XIibnRC'.includes(e.ph)) continue;
  rows.push([w, `${w.toFixed(2).padStart(7)} ${e.dur !== undefined ? (e.dur / 1000).toFixed(2).padStart(6) : '      '} ${e.ph} ${p.slice(0, 3)}/${t.slice(0, 14).padEnd(14)} ${e.name}${e.args && Object.keys(e.args).length ? ' ' + JSON.stringify(e.args).slice(0, +(process.env.ARGS ?? 200)) : ''}`]);
}
rows.sort((a, b) => a[0] - b[0]);
console.log(rows.map((r) => r[1]).join('\n'));
