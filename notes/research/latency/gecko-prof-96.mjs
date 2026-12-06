// Stage 96, lead 4: what a Gecko profile (raw format, commit-bench's WC_PROFILE) says about where a page's time goes.
// Per thread of every process: samples, CPU ms (threadCPUDelta), and the share of samples whose stack holds a label;
// for the threads named in THREADS (default GeckoMain of the content process with the page, Renderer, Compositor,
// WRRenderBackend, WRSceneBuilder): the top self frames and the top markers by total duration.
//   node notes/research/latency/gecko-prof-96.mjs <profile.json> [top=25]
import fs from 'node:fs';
const [file, topArg = '25'] = process.argv.slice(2);
const TOP = Number(topArg);
const root = JSON.parse(fs.readFileSync(file, 'utf8'));
const procs = [];
const walk = (p, depth) => { procs.push({ p, depth }); for (const c of p.processes ?? []) walk(c, depth + 1); };
walk(root, 0);
const col = (schema, k) => (Array.isArray(schema) ? schema.indexOf(k) : schema[k]);
const out = [];
for (const { p } of procs) {
  for (const th of p.threads ?? []) {
    const S = th.samples, sd = S.data, ss = S.schema;
    const iStack = col(ss, 'stack'), iCpu = col(ss, 'threadCPUDelta'), iT = col(ss, 'time');
    const st = th.stackTable, ft = th.frameTable, strs = th.stringTable;
    const iPrefix = col(st.schema, 'prefix'), iFrame = col(st.schema, 'frame'), iLoc = col(ft.schema, 'location');
    const label = (fi) => strs[ft.data[fi][iLoc]] ?? '?';
    const t0 = sd.length ? sd[0][iT] : 0, t1 = sd.length ? sd[sd.length - 1][iT] : 0;
    let cpu = 0; for (const r of sd) cpu += iCpu >= 0 ? (r[iCpu] ?? 0) : 0;
    const name = `${p.meta?.processType ?? '?'}:${p.meta?.pid ?? ''}:${th.name}`;
    const self = new Map(), incl = new Map();
    for (const r of sd) {
      let s = r[iStack]; if (s === null || s === undefined) continue;
      const w = iCpu >= 0 ? (r[iCpu] ?? 0) : 1;
      if (!w) continue;
      const leaf = label(st.data[s][iFrame]); self.set(leaf, (self.get(leaf) ?? 0) + w);
      const seen = new Set();
      while (s !== null && s !== undefined) { const l = label(st.data[s][iFrame]); if (!seen.has(l)) { seen.add(l); incl.set(l, (incl.get(l) ?? 0) + w); } s = st.data[s][iPrefix]; }
    }
    const mk = th.markers, md = mk?.data ?? [], ms = mk?.schema ?? {};
    const iN = col(ms, 'name'), iS = col(ms, 'startTime'), iE = col(ms, 'endTime');
    const mt = new Map();
    for (const r of md) { const n = strs[r[iN]]; const d = (r[iE] ?? NaN) - (r[iS] ?? NaN); if (!Number.isFinite(d)) continue; const e = mt.get(n) ?? { n: 0, ms: 0 }; e.n++; e.ms += d; mt.set(n, e); }
    out.push({ name, samples: sd.length, secs: (t1 - t0) / 1000, cpuUnits: cpu, self, incl, mt });
  }
}
const unit = root.meta?.sampleUnits?.threadCPUDelta ?? 'units';
console.log(`# ${file}: threadCPUDelta in ${unit}`);
for (const t of out.sort((a, b) => b.cpuUnits - a.cpuUnits).slice(0, 14)) console.log(`${t.name.padEnd(48)} samples ${String(t.samples).padStart(6)} over ${t.secs.toFixed(1)} s  cpu ${(t.cpuUnits / (unit === 'ns' ? 1e6 : unit === 'µs' ? 1e3 : 1)).toFixed(0)} ms`);
const want = (process.env.THREADS ?? 'GeckoMain,Renderer,WRRenderBackend,WRSceneBuilder,Compositor').split(',');
for (const t of out.filter((x) => want.some((w) => x.name.endsWith(':' + w)) && x.cpuUnits > 0).sort((a, b) => b.cpuUnits - a.cpuUnits).slice(0, 6)) {
  console.log(`\n== ${t.name}`);
  const pr = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, v]) => `  ${(100 * v / t.cpuUnits).toFixed(1).padStart(5)} %  ${k.slice(0, 110)}`).join('\n');
  console.log(' inclusive:\n' + pr(t.incl));
  console.log(' markers (count, total ms):\n' + [...t.mt].sort((a, b) => b[1].ms - a[1].ms).slice(0, 15).map(([k, v]) => `  ${String(v.n).padStart(6)} ${v.ms.toFixed(0).padStart(8)}  ${k}`).join('\n'));
}
