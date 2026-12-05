import fs from 'node:fs';
const [f, dumpf] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(f, 'utf8'));
const d = JSON.parse(fs.readFileSync(dumpf, 'utf8'));
const ev = j.traceEvents, c = j.wcClock;
const toWall = (ts) => c.start.wallMs + (ts - c.start.monoUs) / 1000;
const rpid = ev.find((e) => e.name === 'wc-msg').pid;
const get = (n, pid) => ev.filter((e) => e.name === n && (!pid || e.pid === pid) && 'XIi'.includes(e.ph)).map((e) => ({ t: toWall(e.ts), a: e.args, end: toWall(e.ts + (e.dur ?? 0)) })).sort((a, b) => a.t - b.t);
const impl = get('Scheduler::BeginImplFrame', rpid), raf = get('RequestAnimationFrame', rpid), msg = get('wc-msg', rpid), tick = get('DelayBasedBeginFrameSource::OnTimerTick'), setAct = get('DelayBasedTimeSource::SetActive'), obf = get('ExternalBeginFrameSource::OnBeginFrame', rpid), timer = get('TimerBase::run', rpid), drawF = get('DrawFrame', rpid);
const main = d.all.filter((x) => x[1] === d.main);
console.log('  i  prevImpl->raf  prevDraw->raf prevWl->raf  raf->impl  frame_time age at OnBeginFrame  ticks between');
const out = [];
for (let i = 1; i < d.sends.length; i++) {
  const T = d.sends[i];
  const m = msg.find((e) => e.t >= T - 0.3); const r = raf.find((e) => e.t >= m.t - 0.5);
  const prev = impl.filter((e) => e.t < r.t).pop(), next = impl.find((e) => e.t >= r.t);
  const pd = drawF.filter((e) => e.t < r.t).pop(); const pw = main.filter((x) => x[0] < T + (r.t - T)).pop();
  const ob = obf.find((e) => e.t >= r.t);
  const ft = ob?.a?.begin_frame_args?.frame_time_us; const age = ft ? ob.t - toWall(ft) : NaN;
  out.push({ i, gap: r.t - prev.t, wait: next.t - r.t });
  console.log(`${String(i).padStart(3)} ${(r.t - prev.t).toFixed(1).padStart(10)} ${(r.t - pd.t).toFixed(1).padStart(12)} ${(r.t - pw[0]).toFixed(1).padStart(10)} ${(next.t - r.t).toFixed(2).padStart(10)} ${age.toFixed(2).padStart(10)}   ${tick.filter((e) => e.t > r.t - 20 && e.t < next.t + 1).map((e) => (e.t - r.t).toFixed(1)).join(' ')}`);
}
