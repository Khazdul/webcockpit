// Per-reply stage times from a WC_TRACE trace + the bench dump. node st.mjs trace.json dump.json [--rows]
import fs from 'node:fs';
const [f, dumpf] = process.argv.slice(2);
const rowsOut = process.argv.includes('--rows');
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const ev = j.traceEvents, c = j.wcClock;
const toWall = (ts) => c.start.wallMs + (ts - c.start.monoUs) / 1000;
const pn = new Map(), tn = new Map();
for (const e of ev) if (e.ph === 'M') { if (e.name === 'process_name') pn.set(e.pid, e.args.name); if (e.name === 'thread_name') tn.set(e.pid + ':' + e.tid, e.args.name); }
// the page's renderer: the one with wc-msg marks
const rpid = ev.find((e) => e.name === 'wc-msg').pid;
const P = { R: rpid }; for (const [pid, n] of pn) { if (n === 'GPU Process') P.G = pid; if (n === 'Browser') P.B = pid; if (n.includes('NetworkService')) P.N = pid; }
const idx = new Map(); // "P/thread/name" -> sorted [{t, end}]
const key = (p, t, n) => `${p}/${t}/${n}`;
for (const e of ev) {
  if (e.ph === 'M' || e.ts === undefined) continue;
  const p = Object.keys(P).find((k) => P[k] === e.pid); if (!p) continue;
  if (!'XIiRbn'.includes(e.ph)) continue;
  const t = tn.get(e.pid + ':' + e.tid) ?? '';
  const k = key(p, t, e.name);
  let a = idx.get(k); if (!a) idx.set(k, (a = []));
  a.push({ t: toWall(e.ts), end: toWall(e.ts + (e.dur ?? 0)), dur: (e.dur ?? 0) / 1000, args: e.args, ph: e.ph });
}
for (const a of idx.values()) a.sort((x, y) => x.t - y.t);
const after = (k, t) => (idx.get(k) ?? []).find((e) => e.t >= t);
const enclosing = (k, t) => (idx.get(k) ?? []).find((e) => e.t <= t && e.end >= t);
const M = 'CrRendererMain', C = 'Compositor', V = 'VizCompositorThread', GM = 'CrGpuMain', BM = 'CrBrowserMain';
const main = d.all.filter((x) => x[1] === d.main);
const dpr = d.marks.pane[4], pane = d.marks.pane;
const holds = (cm) => cm[2].some((s) => { const [x, y, w, h] = s.replace('s:', '').split(',').map(Number); const k = s.startsWith('s:') ? dpr : 1; return w * k > 100 && h * k > 100; });
const rows = [];
for (let i = 1; i < d.sends.length; i++) {
  const T = d.sends[i], until = d.sends[i + 1] ?? d.end;
  const r = { i };
  const g = (name, e, field = 't') => { r[name] = e ? e[field] - T : NaN; return e; };
  const net = g('netEpoll', after(key('N', 'Chrome_ChildIOThread', 'EpollEvent'), T - 0.3));
  const wsr = g('wsRecv', after(key('R', M, 'WebSocketReceive'), T - 0.3));
  const msg = g('msg', after(key('R', M, 'wc-msg'), T - 0.3));
  if (!msg || msg.t > until) { rows.push(r); continue; }
  const task = enclosing(key('R', M, 'ThreadControllerImpl::RunTask'), msg.t);
  r.taskStart = task ? task.t - T : NaN; r.taskEnd = task ? task.end - T : NaN;
  const raf = g('rafReq', after(key('R', M, 'RequestAnimationFrame'), msg.t - 0.5));
  const needs = g('needsBF', after(key('R', C, 'ProxyImpl::SetNeedsCommitOnImplThread'), msg.t - 0.5));
  const vizBF = g('vizSendBF', after(key('G', V, 'SendBeginFrameDecision'), raf.t));
  const impl = g('beginImpl', after(key('R', C, 'Scheduler::BeginImplFrame'), raf.t));
  r.frameTimeAge = impl?.args ? NaN : NaN;
  const sbmf = g('sendBMF', after(key('R', C, 'SendBeginMainFrame'), raf.t));
  const bmf = g('bmf', after(key('R', M, 'ProxyMain::BeginMainFrame'), raf.t));
  const dom = g('domOut', after(key('R', M, 'wc-domOut'), msg.t));
  if (!dom || dom.t > until) { rows.push(r); continue; }
  const bmfOf = enclosing(key('R', M, 'ProxyMain::BeginMainFrame'), dom.t);
  r.bmfOfDom = bmfOf ? bmfOf.t - T : NaN; r.bmfEnd = bmfOf ? bmfOf.end - T : NaN;
  r.sameFrame = bmfOf && bmf && bmfOf.t === bmf.t ? 1 : 0;
  const lc = g('lifecycle', after(key('R', M, 'WebFrameWidgetImpl::UpdateLifecycle'), dom.t));
  const paint = g('paintPhase', after(key('R', M, 'LocalFrameView::RunPaintLifecyclePhase'), dom.t));
  const cmM = g('commitMain', after(key('R', M, 'Commit'), dom.t));
  const cmC = g('commitImpl', after(key('R', C, 'ProxyImpl::Commit'), dom.t));
  const act = g('activate', after(key('R', C, 'LayerTreeHostImpl::ActivateSyncTree'), cmC?.t ?? Infinity));
  const draw = g('draw', after(key('R', C, 'ProxyImpl::ScheduledActionDraw'), act?.t ?? Infinity));
  r.drawEnd = draw ? draw.end - T : NaN;
  const vizRecv = g('vizRecv', after(key('G', V, 'Surface::CommitFrame'), draw?.t ?? Infinity));
  const vd = g('vizDraw', after(key('G', V, 'DisplayScheduler::DrawAndSwap'), vizRecv?.t ?? Infinity));
  r.vizDrawEnd = vd ? vd.end - T : NaN;
  const sw = g('gpuSwap', after(key('G', GM, 'SkiaOutputSurfaceImplOnGpu::SwapBuffers'), vd?.t ?? Infinity));
  r.gpuSwapEnd = sw ? sw.end - T : NaN;
  const pres = g('present', after(key('G', GM, 'GbmSurfacelessWayland::Present'), sw?.t ?? Infinity));
  const co = g('browserCommit', after(key('B', BM, 'WaylandBufferManagerHost::CommitOverlays'), pres?.t ?? Infinity));
  const wl = main.find((x) => x[0] >= (co?.t ?? Infinity) - 0.2);
  r.wl = wl ? wl[0] - T : NaN;
  // the bench's rule: first main commit with big damage >= domOut mark + 3.8
  const dm = d.marks.domOut.map((x) => x - d.midnight).find((x) => x >= T && x < until);
  const s2 = main.find((x) => x[0] >= dm + 3.8 && x[0] < until && holds(x));
  r.S2 = s2 ? s2[0] - T : NaN;
  // GPU main thread busy between draw and swap
  rows.push(r);
}
const q = (a, p) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * p))] : NaN; };
const fm = (x) => (Number.isFinite(x) ? x.toFixed(2) : '  -').padStart(6);
const cols = ['netEpoll', 'wsRecv', 'msg', 'taskEnd', 'rafReq', 'vizSendBF', 'beginImpl', 'sendBMF', 'bmfOfDom', 'domOut', 'lifecycle', 'commitMain', 'commitImpl', 'activate', 'draw', 'drawEnd', 'vizRecv', 'vizDraw', 'vizDrawEnd', 'gpuSwap', 'gpuSwapEnd', 'present', 'browserCommit', 'wl', 'S2'];
if (rowsOut) { console.log(['i', ...cols].map((c) => c.slice(0, 6).padStart(6)).join(' ')); for (const r of rows) console.log([String(r.i).padStart(6), ...cols.map((c) => fm(r[c]))].join(' ')); }
console.log(`n ${rows.length}; frames where domOut is in the first BeginMainFrame after the rAF request: ${rows.filter((r) => r.sameFrame).length}; wl == S2: ${rows.filter((r) => Math.abs(r.wl - r.S2) < 0.01).length}`);
console.log('cumulative, ms after the send:      median    p90');
for (const c2 of cols) console.log(`  ${c2.padEnd(16)} ${fm(q(rows.map((r) => r[c2]), 0.5))} ${fm(q(rows.map((r) => r[c2]), 0.9))}`);
const seg = [['send -> WebSocketReceive (network service, IPC, main thread wakes)', 'T', 'wsRecv'], ['WebSocketReceive -> page handler begins (wc-msg)', 'wsRecv', 'msg'], ['page message task (wc-msg -> task end)', 'msg', 'taskEnd'], ['rAF request -> compositor BeginImplFrame (wait for BeginFrame)', 'rafReq', 'beginImpl'], ['rAF request -> SendBeginMainFrame', 'rafReq', 'sendBMF'], ['message task end -> BeginMainFrame starts', 'taskEnd', 'bmfOfDom'], ['BeginMainFrame start -> output written (rAF callbacks; wc-domOut)', 'bmfOfDom', 'domOut'], ['output written -> lifecycle done, commit starts (style/layout rest, prepaint, paint, layerize)', 'domOut', 'commitMain'], ['commit: main -> impl thread', 'commitMain', 'commitImpl'], ['commit -> activation (raster of tiles scheduled, wait ready)', 'commitImpl', 'activate'], ['activation -> draw starts', 'activate', 'draw'], ['renderer draw (incl. sync GPU channel flush)', 'draw', 'drawEnd'], ['submit -> viz receives frame', 'drawEnd', 'vizRecv'], ['viz receives -> viz DrawAndSwap starts', 'vizRecv', 'vizDraw'], ['viz DrawAndSwap (display compositor draw)', 'vizDraw', 'vizDrawEnd'], ['viz draw end -> GPU main thread runs SwapBuffers (queue behind raster)', 'vizDrawEnd', 'gpuSwap'], ['GPU SwapBuffers -> Present', 'gpuSwap', 'present'], ['Present (GPU) -> browser process CommitOverlays', 'present', 'browserCommit'], ['CommitOverlays -> wl_surface.commit', 'browserCommit', 'wl'], ['output written -> wl commit', 'domOut', 'wl'], ['send -> wl commit', 'T', 'wl']];
console.log('\nstage durations                                                              median    p90    max');
for (const [n, a, b] of seg) { const v = rows.map((r) => r[b] - (a === 'T' ? 0 : r[a])); console.log(`  ${n.padEnd(92)} ${fm(q(v, 0.5))} ${fm(q(v, 0.9))} ${fm(q(v, 0.999))}`); }
// slow tenth: stage durations of the slowest rows
const sorted = rows.filter((r) => Number.isFinite(r.wl)).sort((a, b) => a.wl - b.wl);
const slow = sorted.slice(Math.floor(sorted.length * 0.8)), fast = sorted.slice(0, Math.floor(sorted.length * 0.5));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(`\nmean stage duration: fastest half (n ${fast.length}) | slowest fifth (n ${slow.length}) | difference`);
for (const [n, a, b] of seg) { const fn = (r) => r[b] - (a === 'T' ? 0 : r[a]); const x = mean(fast.map(fn)), y = mean(slow.map(fn)); console.log(`  ${n.slice(0, 70).padEnd(70)} ${fm(x)} ${fm(y)} ${fm(y - x)}`); }
