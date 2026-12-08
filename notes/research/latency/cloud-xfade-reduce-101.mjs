// Stage 101 goal 1 round 4: the cross-fade probe's results (cloud-xfade-101.mjs) reduced.
//   node cloud-xfade-reduce-101.mjs <dir>   prints, per arm and configuration: the largest error against the spec's
//   value (alpha and alpha-weighted colour, 0-255 levels) over all steps and regions, the largest drift of the
//   'same-*' regions (dP = dN: must not move at all), and the largest difference from Chromium's 'cr' arm.
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2];
const arms = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const key = (e) => `${e.where}/${e.kind} ${e.w}x${e.h} ${e.op}${e.dirty ? '+dirty' : ''} ${e.read}`;
const flat = (a) => {
  const m = new Map();
  for (const side of ['worker', 'page']) for (const e of a.res?.[side]?.res?.out ?? []) m.set(key(e), e);
  return m;
};
const ref = arms.find((a) => a.arm === 'cr');
const refM = ref ? flat(ref) : new Map();
for (const a of arms) {
  const g = a.backend?.graphics, fs2 = a.backend?.featureStatus;
  console.log(`\n## ${a.arm} (${a.bat})`, a.res?.worker?.error ?? '', a.res?.page?.error ?? '');
  if (g) {
    const f = (n) => (g.featureLog?.features ?? []).find((x) => x.name === n);
    console.log('  compositor', g.windowLayerManagerType, '| webrender', g.webrender ?? '', '| accelerated canvas', JSON.stringify(f('ACCELERATED_CANVAS2D')?.status ?? null),
      '| canvas remote', JSON.stringify(f('REMOTE_CANVAS')?.status ?? null), '| prefs', JSON.stringify(a.backend.prefs));
  }
  if (fs2) console.log('  chromium featureStatus 2d_canvas', fs2['2d_canvas'], 'gpu_compositing', fs2.gpu_compositing, 'rasterization', fs2.rasterization);
  const regions = a.res?.worker?.res?.regions ?? a.res?.page?.res?.regions;
  for (const [k, e] of flat(a)) {
    let errA = 0, errC = 0, drift = 0, vsRef = 0, where = '';
    const same = regions.map((r, i) => (r.startsWith('same') ? i : -1)).filter((i) => i >= 0);
    for (const r of e.rows)
      r.got.forEach((v, i) => {
        const x = r.exp[i];
        const dA = Math.abs(v[3] - x[3]), dC = Math.max(...[0, 1, 2].map((c) => Math.abs(v[c] - x[c])));
        if (dA > errA) { errA = dA; where = `${regions[i]}@s${r.s}`; }
        errC = Math.max(errC, dC);
      });
    for (const i of same) {
      const L = e.rows.map((r) => r.got[i][3]);
      drift = Math.max(drift, Math.max(...L) - Math.min(...L));
    }
    const o = refM.get(k);
    if (o && a !== ref) e.rows.forEach((r, j) => r.got.forEach((v, i) => v.forEach((c, n) => (vsRef = Math.max(vsRef, Math.abs(c - o.rows[j].got[i][n]))))));
    console.log(`  ${k.padEnd(40)} err A ${errA.toFixed(2).padStart(6)} (${where}) C ${errC.toFixed(2).padStart(6)}  same-drift ${drift.toFixed(2).padStart(6)}  vs cr ${o && a !== ref ? vsRef.toFixed(2) : '-'}`);
  }
}
