// Stage 99 goal 3, M50: where default Firefox holds the text, from a Gecko profile (commit-bench's WC_PROFILE) and the
// run's dump (sends, the page's marks, the Wayland commits). Per send, on the bench's clock (ms since UTC midnight;
// each process's marker times are ms after its meta.startTime, ms since the epoch):
//   before the DOM change: the content process's RefreshDriverTick that ran the page's rAF (`wc-domOut` inside it):
//     send -> tick start, the gap since the tick before (a catch-up tick comes at once; a vsync tick on the beat);
//   after it: the content's ForwardDPTransaction (the display list sent), the parent's SetDisplayList, then the
//     composite that carries it (CompositeToTarget on the Compositor thread), the vsyncs the compositor observed
//     (VsyncTimestamp markers on that thread; none while it does not observe) before it, the render reasons the
//     Renderer recorded for it, its render (Composite #n), and the Wayland commit (rule W, as reduce-m51.mjs).
//   node notes/research/latency/gecko-hold-99.mjs <run.profile.json> <run.json> [--sends]
import fs from 'node:fs';

const [profFile, dumpFile, ...flags] = process.argv.slice(2);
if (!profFile || !dumpFile) { console.error('usage: gecko-hold-99.mjs <profile.json> <dump.json> [--sends]'); process.exit(2); }
const SENDS = flags.includes('--sends');
const root = JSON.parse(fs.readFileSync(profFile, 'utf8'));
const d = JSON.parse(fs.readFileSync(dumpFile, 'utf8'));
const procs = [];
const walk = (p) => { procs.push(p); for (const c of p.processes ?? []) walk(c); };
walk(root);
const col = (s, k) => (Array.isArray(s) ? s.indexOf(k) : s[k]);

/** Markers of a thread as { name, s, e, text } on the bench clock; start/end pairs (phase 2/3) joined. */
function markers(p, th) {
  const base = p.meta.startTime - d.midnight;
  const ms = th.markers?.schema ?? {}, md = th.markers?.data ?? [], S = th.stringTable;
  const iN = col(ms, 'name'), iS = col(ms, 'startTime'), iE = col(ms, 'endTime'), iP = col(ms, 'phase'), iD = col(ms, 'data');
  const out = [], open = new Map();
  for (const r of md) {
    const name = S[r[iN]], ph = r[iP], data = r[iD];
    const text = data && typeof data.name === 'number' ? S[data.name] : undefined;
    if (ph === 0) out.push({ name, s: base + r[iS], e: base + r[iS], text });
    else if (ph === 1) out.push({ name, s: base + r[iS], e: base + r[iE], text });
    else if (ph === 2) { const l = open.get(name) ?? []; l.push({ name, s: base + r[iS], text }); open.set(name, l); }
    else if (ph === 3) { const l = open.get(name); const m = l?.shift(); if (m) { m.e = base + r[iE]; out.push(m); } }
  }
  return out.sort((a, b) => a.s - b.s);
}
const threads = procs.flatMap((p) => (p.threads ?? []).map((th) => ({ p, th, type: p.meta?.processType, name: th.name })));
// The page's process: the content GeckoMain with the most rAF markers.
const content = threads.filter((t) => t.name === 'GeckoMain' && t.type !== 0).map((t) => ({ ...t, m: markers(t.p, t.th) }))
  .sort((a, b) => b.m.filter((x) => x.name === 'requestAnimationFrame callbacks').length - a.m.filter((x) => x.name === 'requestAnimationFrame callbacks').length)[0];
const parentTh = (n) => { const t = threads.find((x) => x.type === 0 && x.name.startsWith(n)) ?? threads.find((x) => x.name.startsWith(n)); return t ? markers(t.p, t.th) : []; };
const comp = parentTh('Compositor'), rend = parentTh('Renderer'), scene = parentTh('WRSceneBuilder#0'), backend = parentTh('WRRenderBackend#0');
const by = (list, n) => list.filter((x) => x.name === n);
const ticks = by(content.m, 'RefreshDriverTick');
const fdp = by(content.m, 'ForwardDPTransaction');
const sdl = by(comp, 'SetDisplayList');
const vs = by(comp, 'VsyncTimestamp');
const ctt = by(comp, 'CompositeToTarget');
const reasons = rend.filter((x) => x.name.startsWith('Render reason '));
const renders = rend.filter((x) => /^Composite #\d/.test(x.name));
const sb = by(scene, 'SceneBuilding'), bf = by(backend, 'BuildFrame');

const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
const commits = d.all.filter((c) => String(c[1]) === String(d.main));
const dpr = d.marks?.pane?.[4] ?? 2;
const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
const whole = (c) => c[2].map(rect).some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000);

const med = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : NaN; };
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.ceil(0.9 * v.length) - 1)] : NaN; };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const tally = (a) => { const m = new Map(); for (const x of a) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}:${v}`).join(' '); };

const rows = [];
for (let i = 1; i < d.sends.length; i++) {
  const s = d.sends[i];
  const o = outs.find((x) => x >= s - 0.5 && x < s + 300);
  if (o === undefined) continue;
  const c = commits.find((x) => x[0] >= o + 3.6 && x[0] < o + 200 && whole(x))?.[0] ?? NaN;
  const tk = ticks.find((t) => t.s <= o + 0.2 && t.e >= o - 0.2);
  const prev = tk ? ticks.filter((t) => t.s < tk.s).pop() : undefined;
  const f = fdp.find((x) => x.s >= (tk?.s ?? o) - 0.1 && x.s < o + 100);
  const l = f ? sdl.find((x) => x.s >= f.s - 0.1 && x.s < f.s + 50) : undefined;
  const cp = l ? ctt.find((x) => x.s >= l.s) : undefined;
  const vBefore = l ? vs.filter((v) => v.s <= l.s).pop() : undefined;
  const vRecent = l ? vs.filter((v) => v.s > l.s - 51 && v.s <= l.s).length : NaN; // vsyncs observed in the 3 frames before
  const vBetween = l && cp ? vs.filter((v) => v.s > l.s && v.s <= cp.s + 0.05).length : NaN;
  const rr = cp ? reasons.filter((x) => x.s >= cp.s - 0.5 && x.s < (Number.isFinite(c) ? c : cp.s + 30)).map((x) => x.name.replace('Render reason ', '')) : [];
  const rd = cp ? renders.find((x) => x.s >= cp.s - 0.1) : undefined;
  const sc = l ? sb.find((x) => x.s >= l.s - 0.1 && x.s < l.s + 30) : undefined;
  const fb = cp ? bf.find((x) => x.s >= cp.s - 0.1 && x.s < cp.s + 30) : undefined;
  rows.push({
    i, send2tick: tk ? tk.s - s : NaN, tickGap: tk && prev ? tk.s - prev.e : NaN, tickPeriod: tk && prev ? tk.s - prev.s : NaN, reason: tk?.text?.replace('Tick reasons: ', '').slice(0, 70) ?? '-',
    send2dom: o - s, dom2c: c - o, send2c: c - s, dom2fdp: f ? f.s - o : NaN, fdp2sdl: f && l ? l.s - f.s : NaN, sdl2ctt: l && cp ? cp.s - l.s : NaN,
    observing: Number.isFinite(vRecent) ? (vRecent > 0 ? 'yes' : 'no') : '?', vRecent, vBetween, vAge: l && vBefore ? l.s - vBefore.s : NaN,
    ctt2render: cp && rd ? rd.s - cp.s : NaN, render: rd ? rd.e - rd.s : NaN, renderEnd2c: rd ? c - rd.e : NaN, scene: sc ? sc.e - sc.s : NaN, build: fb ? fb.e - fb.s : NaN,
    rr: [...new Set(rr)].join('+') || '-',
  });
}
const span = (list) => (list.length > 1 ? (list[list.length - 1].s - list[0].s) / 1000 : NaN);
console.log(`# ${profFile}`);
console.log(`content GeckoMain pid ${content.th.pid ?? content.p.meta.pid}: ${ticks.length} RefreshDriverTicks, ${fdp.length} transactions; parent: ${vs.length} VsyncTimestamp (${f1(vs.length / span(vs))}/s over the profile), ${ctt.length} CompositeToTarget, ${renders.length} renders`);
console.log(`sends ${rows.length}; text commits (rule W) ${rows.filter((r) => Number.isFinite(r.dom2c)).length}`);
const K = (k) => rows.map((r) => r[k]);
for (const [k, label] of [['send2tick', 'send -> the rAF tick starts'], ['tickGap', 'tick before ends -> that tick starts'], ['tickPeriod', 'tick before starts -> that tick starts'], ['send2dom', 'send -> wc-domOut'], ['dom2fdp', 'wc-domOut -> ForwardDPTransaction'], ['fdp2sdl', 'ForwardDPTransaction -> SetDisplayList (parent)'], ['sdl2ctt', 'SetDisplayList -> CompositeToTarget'], ['vAge', 'last observed vsync -> SetDisplayList'], ['scene', 'SceneBuilding (text frame)'], ['build', 'BuildFrame (text frame)'], ['ctt2render', 'CompositeToTarget -> render starts'], ['render', 'render (Composite #n)'], ['renderEnd2c', 'render ends -> Wayland commit'], ['dom2c', 'wc-domOut -> text commit'], ['send2c', 'send -> text commit']]) {
  console.log(`  ${label.padEnd(48)} median ${f1(med(K(k))).padStart(6)}  p90 ${f1(p90(K(k))).padStart(6)} ms`);
}
console.log(`  compositor observing vsync at the transaction (a VsyncTimestamp in the 51 ms before): ${tally(K('observing'))}`);
console.log(`  vsyncs between SetDisplayList and the composite: ${tally(K('vBetween'))}`);
console.log(`  render reasons of the text's composite: ${tally(K('rr'))}`);
console.log(`  the rAF tick's reasons: ${tally(K('reason'))}`);
console.log(`  all render reasons over the profile: ${tally(reasons.map((x) => x.name.replace('Render reason ', '')))}`);
if (SENDS) {
  console.log('\n  i send>tick gap  per send>dom dom>sdl sdl>ctt vAge vRec vBtw render r>c dom>c obs  reasons');
  for (const r of rows) console.log(`  ${String(r.i).padStart(2)} ${f1(r.send2tick).padStart(8)} ${f1(r.tickGap).padStart(5)} ${f1(r.tickPeriod).padStart(5)} ${f1(r.send2dom).padStart(8)} ${f1(r.dom2fdp + r.fdp2sdl).padStart(7)} ${f1(r.sdl2ctt).padStart(7)} ${f1(r.vAge).padStart(5)} ${String(r.vRecent).padStart(4)} ${String(r.vBetween).padStart(4)} ${f1(r.render).padStart(6)} ${f1(r.renderEnd2c).padStart(4)} ${f1(r.dom2c).padStart(5)} ${r.observing.padStart(3)}  ${r.rr}`);
}
