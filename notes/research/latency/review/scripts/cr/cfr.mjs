// frames around each reply in a loop-scene trace
import fs from 'node:fs';
const [f, dumpf, idxs = '5,6,7'] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const txt = fs.readFileSync(f, 'utf8');
const clock = JSON.parse('{' + txt.slice(txt.lastIndexOf('"wcClock"')).replace(/\}\s*$/, '') + '}').wcClock;
const toWall = (ts) => clock.start.wallMs + (ts - clock.start.monoUs) / 1000;
const want = /"name":"(Scheduler::BeginImplFrame|DrawFrame|ProxyMain::BeginMainFrame|wc-msg|wc-domOut|EventDispatch|TimerBase::run|ProxyMain::SetNeeds\w+|SendBeginFrameDecision|DelayBasedBeginFrameSource::OnTimerTick|FireAnimationFrame|RequestAnimationFrame|Paint|ScrollLayer|Layout|WebSocketSend|SkiaOutputSurfaceImplOnGpu::SwapBuffers|RasterDecoderImpl::DoRasterCHROMIUM|RasterDecoderImpl::DoEndRasterCHROMIUM|SharedImageStub::\w+|BeginMainFrameAbortedOnImplThread|ProxyImpl::BeginMainFrameAbortedOnImplThread|Scheduler::BeginFrameDropped|InputEvent\w*|RenderWidgetHostImpl::ForwardKeyboardEvent|WidgetBaseInputHandler::OnHandleInputEvent|HitTest|UpdateLayoutTree|FunctionCall|LayerTreeHostImpl::DidNotProduceFrame)"/;
const evs = [];
for (const line of txt.split('\n')) { if (!want.test(line)) continue; const e = JSON.parse(line.replace(/,$/, '')); if (!'XIi'.includes(e.ph)) continue; evs.push(e); }
evs.sort((a, b) => a.ts - b.ts);
const rpid = evs.find((e) => e.name === 'wc-msg').pid;
const main = d.all.filter((x) => x[1] === d.main);
for (const i of idxs.split(',').map(Number)) {
  const T = d.sends[i], key = d.enter?.[i] ?? d.injects[i][0];
  console.log(`\n--- reply ${i}: key at ${(key - T).toFixed(1)}; wl commits: ${main.filter((c) => c[0] > key - 5 && c[0] < T + 50).map((c) => (c[0] - T).toFixed(1) + '[' + c[2].join(';') + ']').join(' ')}`);
  for (const e of evs) {
    const w = toWall(e.ts) - T; if (w < key - T - 3 || w > 45) continue;
    if (e.name === 'FunctionCall' && (e.dur ?? 0) < 300) continue;
    if (/Raster/.test(e.name) && e.dur < 500) continue;
    if (e.pid !== rpid && !/SendBeginFrameDecision|OnTimerTick|SwapBuffers|Raster|SharedImage/.test(e.name)) continue;
    let a = '';
    if (e.name === 'Paint') a = e.args.data.nodeName + ' ' + JSON.stringify(e.args.data.clip.slice(0, 2).concat(e.args.data.clip.slice(4, 6)));
    else if (e.name === 'EventDispatch') a = e.args.data.type;
    else if (e.name === 'Scheduler::BeginImplFrame') a = e.args.args.subtype ?? e.args.args.type;
    else if (e.name === 'SendBeginFrameDecision') a = e.args.reason;
    else if (e.name === 'FunctionCall') a = (e.args.data.functionName || '') + ' ' + (e.args.data.url || '').split('/').pop() + ':' + e.args.data.columnNumber;
    else if (e.name === 'Layout') a = e.args.beginData.dirtyObjects + '/' + e.args.beginData.totalObjects;
    else if (e.name.startsWith('SharedImage')) a = JSON.stringify(e.args);
    else if (e.name === 'ScrollLayer' || e.name === 'HitTest') a = JSON.stringify(e.args).slice(0, 120);
    console.log(`${w.toFixed(2).padStart(8)} ${e.dur !== undefined ? (e.dur / 1000).toFixed(2).padStart(6) : '      '} ${e.name} ${a}`);
  }
}
