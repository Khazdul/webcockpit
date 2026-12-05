import fs from 'node:fs';
const [f, dumpf, lim = '14'] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const txt = fs.readFileSync(f, 'utf8');
const clock = JSON.parse('{' + txt.slice(txt.lastIndexOf('"wcClock"')).replace(/\}\s*$/, '') + '}').wcClock;
const toWall = (ts) => clock.start.wallMs + (ts - clock.start.monoUs) / 1000;
const want = /"name":"(wc-domOut|RasterTask|SkiaOutputSurfaceImplOnGpu::SwapBuffers|RasterDecoderImpl::DoRasterCHROMIUM|RasterDecoderImpl::DoEndRasterCHROMIUM|RasterImplementation::RasterCHROMIUM|DrawFrame|Paint|UpdateLayer)"/;
const evs = [];
for (const line of txt.split('\n')) { if (!want.test(line)) continue; const e = JSON.parse(line.replace(/,$/, '')); if (!'XIi'.includes(e.ph)) continue; e.w = toWall(e.ts); evs.push(e); }
evs.sort((a, b) => a.ts - b.ts);
const gpu = new Map(); // raster_id -> [do, end]
let cur = null;
for (const e of evs) { if (e.name === 'RasterDecoderImpl::DoRasterCHROMIUM') { cur = e.args.raster_id; gpu.set(cur, [(gpu.get(cur)?.[0] ?? 0) + e.dur, 0]); } else if (e.name === 'RasterDecoderImpl::DoEndRasterCHROMIUM' && cur !== null) { gpu.get(cur)[1] += e.dur; } }
for (let i = 1; i < Math.min(d.sends.length, +lim); i++) {
  const T = d.sends[i];
  const dom = evs.find((e) => e.name === 'wc-domOut' && e.w >= T); if (!dom) continue;
  const swap = evs.find((e) => e.name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers' && e.w >= dom.w);
  const win = evs.filter((e) => e.w >= dom.w && e.w <= swap.w);
  const rt = win.filter((e) => e.name === 'RasterTask');
  const ri = win.filter((e) => e.name === 'RasterImplementation::RasterCHROMIUM');
  const paints = win.filter((e) => e.name === 'Paint').map((e) => e.args.data.nodeName.replace(/^\w+ class=/, '')).join(',');
  console.log(`${i}: ` + rt.map((t, k) => { const id = ri[k]?.args.raster_chromium_id; const g = gpu.get(id + 1) ?? gpu.get(id); return `L${t.tileData?.layerId ?? t.args.tileData.layerId}:${(t.dur / 1000).toFixed(2)}→gpu ${g ? ((g[0] + g[1]) / 1000).toFixed(1) : '?'}`; }).join('  ') + '   paints ' + paints);
}
