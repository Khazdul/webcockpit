import fs from 'node:fs';
const [f, dumpf] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const txt = fs.readFileSync(f, 'utf8');
const clock = JSON.parse('{' + txt.slice(txt.lastIndexOf('"wcClock"')).replace(/\}\s*$/, '') + '}').wcClock;
const toWall = (ts) => clock.start.wallMs + (ts - clock.start.monoUs) / 1000;
const want = /"name":"(wc-domOut|RasterTask|SkiaOutputSurfaceImplOnGpu::SwapBuffers|RasterDecoderImpl::DoRasterCHROMIUM|RasterDecoderImpl::DoEndRasterCHROMIUM|SharedImageStub::OnCreateSharedImage|PaintLayerScrollableArea::UpdateScrollOffset|DrawFrame|RasterDecoderImpl::DoBeginRasterCHROMIUM|DirectRenderer::DrawFrame ProcessForOverlays)"/;
const evs = [];
for (const line of txt.split('\n')) { if (!want.test(line)) continue; const e = JSON.parse(line.replace(/,$/, '')); if (!'XIi'.includes(e.ph)) continue; e.w = toWall(e.ts); evs.push(e); }
evs.sort((a, b) => a.ts - b.ts);
const main = d.all.filter((x) => x[1] === d.main);
const out = [];
for (let i = 1; i < d.sends.length; i++) {
  const T = d.sends[i];
  const dom = evs.find((e) => e.name === 'wc-domOut' && e.w >= T); if (!dom) continue;
  const draw = evs.find((e) => e.name === 'DrawFrame' && e.w >= dom.w);
  const swap = evs.find((e) => e.name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers' && e.w >= draw.w);
  const win = evs.filter((e) => e.w >= dom.w && e.w <= swap.w);
  const sc = evs.filter((e) => e.name.endsWith('UpdateScrollOffset') && e.w >= T && e.w <= dom.w).pop();
  const rt = win.filter((e) => e.name === 'RasterTask');
  const gr = win.filter((e) => /Do(End)?RasterCHROMIUM$/.test(e.name));
  const cs = win.filter((e) => e.name === 'SharedImageStub::OnCreateSharedImage');
  const prev = main.filter((c) => c[0] < T).pop();
  out.push({ i, y: sc?.args.y, yTile: sc ? (sc.args.y % 512) : null, tasks: rt.length, gpuRasterMs: +(gr.reduce((s, e) => s + e.dur, 0) / 1000).toFixed(1), maxMs: +(Math.max(0, ...gr.map((e) => e.dur)) / 1000).toFixed(1), created: cs.map((e) => e.args.width + 'x' + e.args.height).join(','), sincePrevCommit: +(T - prev[0]).toFixed(0), drawToSwap: +(swap.w - draw.w).toFixed(1) });
}
for (const o of out) console.log(JSON.stringify(o));
