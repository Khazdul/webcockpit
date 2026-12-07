// Stage 99 M50: the renderer's BeginFrame observation in a Chrome trace (NeedsBeginFrameChanged on its compositor thread):
// share of the trace observing, the observing and idle stretches, BeginMainFrames and rAFs a second.
//   node notes/research/latency/chromium-observe-99.mjs <run.trace.json>
import fs from 'node:fs';
const t = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const ev = t.traceEvents;
const dom = ev.find((e) => e.name === 'wc-domOut'); const rp = dom.pid;
const R = (e) => e.pid === rp && e.tid !== dom.tid;
const n = ev.filter((e) => R(e) && e.name === 'NeedsBeginFrameChanged').sort((a, b) => a.ts - b.ts);
let t0 = Infinity, t1 = 0; for (const e of ev) if (e.ts > 0) { if (e.ts < t0) t0 = e.ts; if (e.ts > t1) t1 = e.ts; }
let on = 0, last = t0, st = null;
for (const e of n) { const v = e.args.data.needsBeginFrame; if (st === 1) on += e.ts - last; st = v; last = e.ts; }
if (st === 1) on += t1 - last;
console.log(process.argv[2].split('/').pop(), 'changes', n.length, 'observing share', (on / (t1 - t0)).toFixed(2), 'span s', ((t1-t0)/1e6).toFixed(1));
const offs = []; let prev = null; for (const e of n) { if (prev && prev.args.data.needsBeginFrame===1 && e.args.data.needsBeginFrame===0) offs.push((e.ts-prev.ts)/1000); prev=e; }
offs.sort((a,b)=>a-b); console.log('  observing stretches ms: median', offs[Math.floor(offs.length/2)]?.toFixed(1), 'n', offs.length, 'min', offs[0]?.toFixed(1), 'max', offs.at(-1)?.toFixed(1));
const ons=[]; prev=null; for (const e of n) { if (prev && prev.args.data.needsBeginFrame===0 && e.args.data.needsBeginFrame===1) ons.push((e.ts-prev.ts)/1000); prev=e; } ons.sort((a,b)=>a-b);
console.log('  off stretches ms: median', ons[Math.floor(ons.length/2)]?.toFixed(1), 'n', ons.length);
// main frames per second (BeginMainFrame) and impl draws
const bmf = ev.filter(e=>e.pid===rp && e.name==='ProxyMain::BeginMainFrame' && e.ph==='X').length;
console.log('  BeginMainFrames/s', (bmf/((t1-t0)/1e6)).toFixed(1), ' rAF fired/s', (ev.filter(e=>e.pid===rp&&e.name==='FireAnimationFrame').length/((t1-t0)/1e6)).toFixed(1));
