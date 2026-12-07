// Stage 99 goal 3, M50: where Chromium holds the text, from a Chrome trace (commit-bench's WC_TRACE) and the run's
// dump (the sends, the page's marks, the Wayland commits). Per send, on the trace's clock (wcClock maps it to the
// bench's):
//   before the DOM change: whether the renderer observed BeginFrames when the reply came (NeedsBeginFrameChanged),
//     the BeginFrames it received and the impl frames it began (NORMAL / MISSED) until the frame whose main frame ran
//     the page's rAF (`wc-domOut`), and whether it dropped any (SendDidNotProduceFrame, skipped MISSED frames);
//   after it: the PipelineReporter whose SendBeginMainFrameToCommit holds `wc-domOut`, its stages (and the
//     presentation sub-stages), the cc deadline modes scheduled until the text's commit, viz's pending swaps when it
//     drew the text's frame, the viz draws and Wayland commits in between, and the text commit's distance to the
//     frame callback before it (HandleFrameCallback in the browser).
// The text's commit is found as reduce-m51.mjs does (by time; S3: the first commit over the output pane 3.6 ms or
// more after the mark; W, a whole-window commit, when the dump has no pane).
//   node notes/research/latency/trace-hold-99.mjs <run.trace.json> <run.json> [--sends]   (--sends: one line a send)
import fs from 'node:fs';

const [traceFile, dumpFile, ...flags] = process.argv.slice(2);
if (!traceFile || !dumpFile) { console.error('usage: trace-hold-99.mjs <trace.json> <dump.json> [--sends]'); process.exit(2); }
const SENDS = flags.includes('--sends');
const tr = JSON.parse(fs.readFileSync(traceFile, 'utf8'));
const d = JSON.parse(fs.readFileSync(dumpFile, 'utf8'));
const ev = tr.traceEvents;
const ck = tr.wcClock;
const toTs = (w) => ck.start.monoUs + (w - ck.start.wallMs) * 1000; // bench ms (since UTC midnight) -> trace µs
const ms = (us) => us / 1000;

// ---- threads
const tname = new Map();
for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') tname.set(`${e.pid}:${e.tid}`, e.args.name);
const marksDom = ev.filter((e) => e.name === 'wc-domOut').sort((a, b) => a.ts - b.ts);
const marksMsg = ev.filter((e) => e.name === 'wc-msg').sort((a, b) => a.ts - b.ts);
if (!marksDom.length) { console.error('no wc-domOut marks in the trace'); process.exit(1); }
const rpid = marksDom[0].pid;
const tidOf = (pid, name) => [...tname].find(([k, v]) => k.startsWith(pid + ':') && v === name)?.[0].split(':')[1];
const rcomp = Number(tidOf(rpid, 'Compositor'));
const rmain = marksDom[0].tid;
const vizKey = [...tname].find(([, v]) => v === 'VizCompositorThread')?.[0];
const [vpid, vtid] = vizKey ? vizKey.split(':').map(Number) : [NaN, NaN];
const bKey = [...tname].find(([, v]) => v === 'CrBrowserMain')?.[0];
const [bpid] = bKey ? bKey.split(':').map(Number) : [NaN];
const on = (pid, tid) => (e) => e.pid === pid && (tid === undefined || e.tid === tid);
const byName = (name, f = () => true) => ev.filter((e) => e.name === name && f(e)).sort((a, b) => a.ts - b.ts);

const R = on(rpid, rcomp);
const needsBF = byName('NeedsBeginFrameChanged', R);
const schedBF = byName('Scheduler::BeginFrame', R);
const bif = byName('Scheduler::BeginImplFrame', R);
const deadlines = byName('Scheduler::ScheduleBeginImplFrameDeadline', R);
const didNot = ev.filter((e) => R(e) && e.name.includes('SendDidNotProduceFrame')).sort((a, b) => a.ts - b.ts);
const smDumps = byName('SchedulerStateMachine', R);
const rafReq = byName('RequestAnimationFrame', on(rpid, rmain));
const vizDraw = byName('Display::DrawAndSwap', on(vpid, vtid));
const vizBF = byName('DisplayScheduler::BeginFrame', on(vpid, vtid));
const frameCb = byName('HandleFrameCallback', on(bpid));
const playback = byName('WaylandFrameManager.PlaybackFrame', on(bpid)).filter((e) => e.ph === 'b');
// The browser's frame queue (Ozone/Wayland): a frame arrives with CommitOverlays and leaves (wl_surface.commit) with
// its PlaybackFrame; frames between wait in WaylandFrameManager's pending_frames_ for the frame callback.
const overlays = byName('WaylandBufferManagerHost::CommitOverlays', on(bpid));
const queuedAt = (t) => overlays.filter((e) => e.ts <= t).length - playback.filter((e) => e.ts < t).length;
// viz's pending swaps: async b/e pairs on the viz thread; open at t = begun before t and not ended before t.
const pend = new Map();
for (const e of byName('DisplayScheduler:pending_swaps', on(vpid, vtid))) {
  const k = e.id2?.local ?? e.id; const p = pend.get(k) ?? {};
  if (e.ph === 'b') p.b = e.ts; else if (e.ph === 'e') p.e = e.ts;
  pend.set(k, p);
}
const pendIv = [...pend.values()].filter((p) => p.b !== undefined);
const pendingAt = (t) => pendIv.filter((p) => p.b < t && (p.e === undefined || p.e > t)).length;

// ---- PipelineReporters: b/e by id on the renderer's compositor thread, stages nested with the same id.
// A reporter id is reused: one instance from its b to its e. At equal times: stage ends, the reporter's end, its begin, stage begins.
const reps = [];
const ord = (e) => (e.ph === 'e' ? (e.name === 'PipelineReporter' ? 1 : 0) : e.name === 'PipelineReporter' ? 2 : 3);
{
  const cur = new Map();
  for (const e of ev.filter((x) => R(x) && (x.ph === 'b' || x.ph === 'e') && x.id2?.local && (x.cat ?? '').includes('benchmark')).sort((a, b) => a.ts - b.ts || ord(a) - ord(b))) {
    const k = e.id2.local;
    if (e.name === 'PipelineReporter') {
      if (e.ph === 'b') { const r = { id: k, b: e.ts, args: e.args?.frame_reporter ?? e.args?.chrome_frame_reporter ?? e.args, stages: [], open: new Map() }; cur.set(k, r); reps.push(r); }
      else { const r = cur.get(k); if (r) { r.e = e.ts; cur.delete(k); } }
      continue;
    }
    const r = cur.get(k); if (!r) continue;
    if (e.ph === 'b') r.open.set(e.name, e.ts);
    else if (r.open.has(e.name)) { r.stages.push([e.name, r.open.get(e.name), e.ts]); r.open.delete(e.name); }
  }
}

// ---- the text's commit per send (reduce-m51's textByTime)
const dpr = d.marks?.pane?.[4] ?? 2, P = d.marks?.pane;
const outsW = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
const commits = d.all.filter((c) => String(c[1]) === String(d.main));
const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
const isText = (c) => {
  const rs = c[2].map(rect);
  if (P) return rs.some(([x, y, ww, h]) => Math.min(x + ww, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30);
  return rs.some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000);
};
// The clock check: the trace's wc-domOut against the dump's domOut (both the page's), median offset in ms.
const offs = [];
for (const m of marksDom) { const w = ck.start.wallMs + (m.ts - ck.start.monoUs) / 1000; const o = outsW.reduce((b, x) => (Math.abs(x - w) < Math.abs(b - w) ? x : b), Infinity); if (Math.abs(o - w) < 50) offs.push(o - w); }
offs.sort((a, b) => a - b);

const med = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : NaN; };
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.ceil(0.9 * v.length) - 1)] : NaN; };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const tally = (a) => { const m = new Map(); for (const x of a) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}:${v}`).join(' '); };
const short = (m) => String(m).replace(/^.*::/, '').replace('BeginImplFrameDeadlineMode', '').slice(0, 9);

const rows = [];
for (let i = 1; i < d.sends.length; i++) {
  const sW = d.sends[i];
  const oW = outsW.find((x) => x >= sW - 0.5 && x < sW + 300);
  if (oW === undefined) continue;
  const s = toTs(sW), o = toTs(oW) - (offs.length ? med(offs) * 1000 : 0); // o on the trace's clock
  const oTr = marksDom.find((m) => Math.abs(m.ts - o) < 2000)?.ts ?? o;
  const cRow = commits.find((c) => c[0] >= oW + 3.6 && c[0] < oW + 200 && isText(c));
  const cW = cRow?.[0];
  const c = cW !== undefined ? toTs(cW) : NaN;
  const msg = marksMsg.find((m) => m.ts >= s - 500 && m.ts < oTr)?.ts;
  // before the DOM
  const obsAtSend = (() => { const n = needsBF.filter((e) => e.ts < s).pop(); return n ? n.args?.data?.needsBeginFrame : '?'; })();
  const nbfBetween = needsBF.filter((e) => e.ts >= s && e.ts < oTr).map((e) => e.args?.data?.needsBeginFrame);
  const bfIn = schedBF.filter((e) => e.ts >= s && e.ts < oTr);
  const bifIn = bif.filter((e) => e.ts >= s && e.ts < oTr);
  const bifRaf = bif.filter((e) => e.ts < oTr).pop();
  const sub = (e) => e?.args?.args?.subtype ?? e?.args?.args?.type ?? '?';
  const dropped = didNot.filter((e) => e.ts >= s && e.ts < oTr).length;
  const vizBFin = vizBF.filter((e) => e.ts >= s && e.ts < oTr).length;
  const raf = rafReq.find((e) => e.ts >= s - 500 && e.ts < oTr)?.ts;
  // after the DOM
  const rp = reps.filter((r) => r.stages.some(([n, b, e]) => n === 'SendBeginMainFrameToCommit' && b <= oTr + 100 && e >= oTr));
  const main = rp.find((r) => /PRESENTED/.test(r.args?.state ?? '')) ?? rp[0];
  const stage = (r, n) => { const x = r?.stages.find((st) => st[0] === n); return x ? ms(x[2] - x[1]) : NaN; };
  const submit = main?.stages.find((st) => st[0] === 'EndActivateToSubmitCompositorFrame')?.[2];
  const dl = deadlines.filter((e) => e.ts >= oTr && e.ts < (Number.isFinite(c) ? c : oTr + 100e3)).map((e) => short(e.args?.['deadline mode'] ?? '?'));
  const firstDraw = submit !== undefined ? vizDraw.find((e) => e.ts >= submit) : undefined;
  const pendAtDraw = firstDraw ? pendingAt(firstDraw.ts) : NaN;
  const drawsBetween = vizDraw.filter((e) => e.ts >= oTr && e.ts < c).length;
  const commitsBetween = commits.filter((x) => x[0] > oW && x[0] < cW).length;
  const cbBefore = frameCb.filter((e) => e.ts < c).pop()?.ts;
  const arrive = firstDraw ? overlays.find((e) => e.ts >= firstDraw.ts) : undefined;
  const qAtArrive = arrive ? queuedAt(arrive.ts) : NaN; // the text's frame included
  const arrive2c = arrive ? ms(c - arrive.ts) : NaN;
  const draw2arrive = arrive && firstDraw ? ms(arrive.ts - firstDraw.ts) : NaN;
  rows.push({
    i, send2msg: msg !== undefined ? ms(msg - s) : NaN, send2raf: raf !== undefined ? ms(raf - s) : NaN, send2dom: ms(oTr - s), dom2c: ms(c - oTr), send2c: ms(c - s),
    obsAtSend, nbfBetween: nbfBetween.join(''), bfIn: bfIn.length, bifTypes: bifIn.map(sub).join(','), bifRafType: sub(bifRaf), bifRafAge: bifRaf ? ms(oTr - bifRaf.ts) : NaN,
    send2bifRaf: bifRaf ? ms(bifRaf.ts - s) : NaN, dropped, vizBFin,
    rep: main ? { state: main.args?.state, seq: main.args?.frame_sequence, n: rp.length, stages: Object.fromEntries(main.stages.map(([n, b, e]) => [n, ms(e - b)])), states: rp.map((r) => r.args?.state).join(',') } : null,
    a2s: stage(main, 'EndActivateToSubmitCompositorFrame'), recv2draw: stage(main, 'ReceiveCompositorFrameToStartDraw'), swapEnd2pres: stage(main, 'SwapEndToPresentationCompositorFrame'),
    submit2c: submit !== undefined ? ms(c - submit) : NaN, qAtArrive, arrive2c, draw2arrive, dl: dl.join(' '), pendAtDraw, drawsBetween, commitsBetween, cb2c: cbBefore !== undefined ? ms(c - cbBefore) : NaN,
  });
}

console.log(`# ${traceFile}`);
console.log(`renderer ${rpid} (compositor tid ${rcomp}), viz ${vpid}:${vtid}, browser ${bpid}; ${marksDom.length} wc-domOut marks; clock check trace vs dump domOut: median ${f1(med(offs))} ms over ${offs.length}`);
console.log(`sends ${rows.length}; text commits found ${rows.filter((r) => Number.isFinite(r.dom2c)).length}${P ? ' (S3: over the output pane)' : ' (W: whole window)'}`);
const col = (k) => rows.map((r) => r[k]);
for (const [k, label] of [['send2msg', 'send -> message handled (wc-msg)'], ['send2raf', 'send -> rAF requested'], ['send2bifRaf', "send -> BeginImplFrame of the rAF's frame"], ['bifRafAge', "that BeginImplFrame -> wc-domOut"], ['send2dom', 'send -> wc-domOut'], ['dom2c', 'wc-domOut -> text commit'], ['send2c', 'send -> text commit'], ['a2s', 'reporter: EndActivateToSubmitCompositorFrame'], ['recv2draw', 'reporter: ReceiveCompositorFrameToStartDraw'], ['swapEnd2pres', 'reporter: SwapEndToPresentationCompositorFrame'], ['submit2c', 'renderer submit -> text commit'], ['draw2arrive', "viz draws the text -> the frame reaches the browser"], ['arrive2c', 'frame in the browser -> its wl_surface.commit'], ['cb2c', 'frame callback before -> text commit']]) {
  console.log(`  ${label.padEnd(48)} median ${f1(med(col(k))).padStart(6)}  p90 ${f1(p90(col(k))).padStart(6)} ms`);
}
const stNames = [...new Set(rows.flatMap((r) => Object.keys(r.rep?.stages ?? {})))];
console.log('  reporter stages (median ms over the text frames):');
for (const n of stNames) console.log(`    ${n.padEnd(52)} ${f1(med(rows.map((r) => r.rep?.stages?.[n]))).padStart(6)}  (n ${rows.filter((r) => r.rep?.stages?.[n] !== undefined).length})`);
console.log(`  reporter state: ${tally(rows.map((r) => r.rep?.state ?? 'none'))}; reporters holding the mark: ${tally(rows.map((r) => r.rep?.n ?? 0))}`);
console.log(`  renderer observing BeginFrames at the send (needsBeginFrame): ${tally(col('obsAtSend'))}; changes send->DOM: ${tally(col('nbfBetween').map((x) => x || '-'))}`);
console.log(`  BeginImplFrame of the rAF's frame: ${tally(col('bifRafType'))}; BeginFrames received send->DOM: ${tally(col('bfIn'))}; impl frames send->DOM: ${tally(col('bifTypes').map((x) => x || '-'))}`);
console.log(`  SendDidNotProduceFrame send->DOM: ${tally(col('dropped'))}; viz BeginFrames send->DOM: ${tally(col('vizBFin'))}`);
console.log(`  cc deadline modes scheduled DOM->commit: ${tally(rows.flatMap((r) => r.dl.split(' ').filter(Boolean)))}`);
console.log(`  first deadline mode after the DOM change: ${tally(rows.map((r) => r.dl.split(' ')[0] || '-'))}`);
console.log(`  viz pending swaps when it drew the text's frame: ${tally(col('pendAtDraw'))}`);
console.log(`  frames in the browser's Wayland queue when the text's arrived (itself included): ${tally(col('qAtArrive'))}`);
console.log(`  viz draws DOM->commit: ${tally(col('drawsBetween'))}; Wayland commits DOM->text commit (before it): ${tally(col('commitsBetween'))}`);
if (SENDS) {
  console.log('\n  i  send>msg send>bif bif>dom send>dom dom>c  a2s recv2drw swE2pr sub>c q arr>c cb>c obs bif(raf) bfIn drop pend draws comm  deadlines');
  for (const r of rows) console.log(`  ${String(r.i).padStart(2)} ${f1(r.send2msg).padStart(7)} ${f1(r.send2bifRaf).padStart(8)} ${f1(r.bifRafAge).padStart(7)} ${f1(r.send2dom).padStart(8)} ${f1(r.dom2c).padStart(6)} ${f1(r.a2s).padStart(5)} ${f1(r.recv2draw).padStart(7)} ${f1(r.swapEnd2pres).padStart(6)} ${f1(r.submit2c).padStart(6)} ${String(r.qAtArrive).padStart(2)} ${f1(r.arrive2c).padStart(5)} ${f1(r.cb2c).padStart(5)} ${String(r.obsAtSend).padStart(3)} ${String(r.bifRafType).padStart(8)} ${String(r.bfIn).padStart(4)} ${String(r.dropped).padStart(4)} ${String(r.pendAtDraw).padStart(4)} ${String(r.drawsBetween).padStart(5)} ${String(r.commitsBetween).padStart(4)}  ${r.dl}`);
}
// Steady-state pending swaps (viz), sampled at each viz draw over the whole trace.
console.log(`  browser queue at every arrival (whole trace): ${tally(overlays.map((e) => queuedAt(e.ts)))}`);
console.log(`  viz pending swaps at every draw (whole trace): ${tally(vizDraw.map((e) => pendingAt(e.ts)))}; viz draws ${vizDraw.length}, frame callbacks ${frameCb.length}, playbacks ${playback.length}`);
