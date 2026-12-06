// A Gecko profile (raw format) read apart from gecko-prof-96.mjs: per thread of interest (the content process's
// GeckoMain with most markers; the parent's Renderer, Compositor, WRRenderBackend), CPU (threadCPUDelta, in the
// profile's units -> ms) over the sampled span; the refresh-driver tick markers (count, median and total duration);
// the share of the thread's CPU under stacks whose labels match /Paint/, /DisplayList|BuildDisplayList/,
// /WebRender|WR|Wr/, /Style|Restyle/, /Animation/.
// (tick: stacks under a RefreshDriver frame label.)
//   node --max-old-space-size=8000 prof.mjs <profile.json>
import fs from 'node:fs';
const root = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const unit = root.meta.sampleUnits?.threadCPUDelta; // 'µs' or 'ns' or 'variable CPU cycles'
const scale = unit === 'ns' ? 1e-6 : unit === 'µs' ? 1e-3 : NaN;
const ps = []; const walk = (p) => { ps.push(p); (p.processes ?? []).forEach(walk); }; walk(root);
const idx = (sc, k) => (Array.isArray(sc) ? sc.indexOf(k) : sc[k]);
const content = ps.filter((p) => p.meta.processType !== 0).flatMap((p) => p.threads.filter((t) => t.name === 'GeckoMain')).sort((a, b) => (b.markers?.data?.length ?? 0) - (a.markers?.data?.length ?? 0))[0];
const parent = ps.find((p) => p.meta.processType === 0).threads;
const pick = [['content GeckoMain', content], ...['Renderer', 'Compositor', 'WRRenderBackend#0'].map((n) => [n, parent.find((t) => t.name === n)])];
const pats = { tick: /RefreshDriver/, paint: /Paint/, dlist: /DisplayList/, wr: /WebRender|WRDisplayList|\bWr|WR/, style: /Style|Restyle/, anim: /Animation/ };
console.log(`units ${unit}`);
for (const [label, th] of pick) {
  if (!th) continue;
  const S = th.samples, sc = S.schema, iS = idx(sc, 'stack'), iC = idx(sc, 'threadCPUDelta'), iT = idx(sc, 'time');
  const st = th.stackTable, ft = th.frameTable, fu = th.funcTable, str = th.stringTable;
  const iP = idx(st.schema, 'prefix'), iF = idx(st.schema, 'frame'), iL = idx(ft.schema, 'location');
  const lab = (f) => str[ft.data[f][iL]] ?? '';
  const memo = new Map();
  const flags = (s) => { if (s == null) return 0; if (memo.has(s)) return memo.get(s); const l = lab(st.data[s][iF]); let m = flags(st.data[s][iP]); let b = 1; for (const k in pats) { if (pats[k].test(l)) m |= b; b <<= 1; } memo.set(s, m); return m; };
  let cpu = 0; const by = Object.fromEntries(Object.keys(pats).map((k) => [k, 0]));
  for (const r of S.data) { const c = (r[iC] ?? 0); cpu += c; const m = flags(r[iS]); let b = 1; for (const k in pats) { if (m & b) by[k] += c; b <<= 1; } }
  const t0 = S.data[0]?.[iT], t1 = S.data.at(-1)?.[iT];
  const M = th.markers, ms = M?.schema ?? {}, iN = idx(ms, 'name'), iSt = idx(ms, 'startTime'), iE = idx(ms, 'endTime');
  const ticks = []; const names = new Map();
  for (const r of M?.data ?? []) { const n = str[r[iN]]; names.set(n, (names.get(n) ?? 0) + 1); if (/RefreshDriverTick|Refresh Driver Tick/i.test(n) && r[iE] != null) ticks.push(r[iE] - r[iSt]); }
  ticks.sort((a, b) => a - b);
  const span = (t1 - t0) / 1000;
  console.log(`${label.padEnd(18)} span ${span.toFixed(1)} s cpu ${(cpu * scale / 1000).toFixed(2)} s | ` + Object.entries(by).map(([k, v]) => `${k} ${(100 * v / cpu).toFixed(0)}%`).join(' ') + (ticks.length ? ` | ticks ${ticks.length} (${(ticks.length / span).toFixed(1)}/s) med ${ticks[ticks.length >> 1].toFixed(2)} ms total ${(ticks.reduce((a, b) => a + b, 0) / 1000).toFixed(2)} s` : ''));
  if (label === 'content GeckoMain' && process.env.NAMES) console.log([...names].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([n, c]) => `${n}:${c}`).join('  '));
}
