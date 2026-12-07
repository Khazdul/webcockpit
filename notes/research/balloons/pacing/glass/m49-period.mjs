// M49 check: the balloon loop's step period (least squares over its longest stretch without a gap > 25 ms, from
// window.__wcT99.times in each run's verify(end) line) against the screen's 16.6664 ms, and the bal-lock state.
//   node m49-period.mjs <block.txt ...>
import fs from 'node:fs';
for (const f of process.argv.slice(2)) for (const sec of fs.readFileSync(f, 'utf8').split(/^## /m).slice(1)) {
  const name = sec.split('\n')[0].replace(/.*bal-seed:1,/, '').split(' ')[0];
  const m = sec.match(/verify\(end\)=(\{.*\})/); if (!m) continue;
  const v = JSON.parse(m[1]); const t = v?.b99?.times; if (!t?.d) { console.log(name, 'no times'); continue; }
  const ts = [t.t0]; for (const x of t.d.split('.')) ts.push(ts.at(-1) + Number(x) / 100);
  const segs = [[ts[0]]]; for (let i = 1; i < ts.length; i++) { if (ts[i] - ts[i-1] > 25) segs.push([]); segs.at(-1).push(ts[i]); }
  const best = segs.sort((a, b) => b.length - a.length)[0];
  let sx=0,sy=0,sxx=0,sxy=0; best.forEach((y,i)=>{sx+=i;sy+=y;sxx+=i*i;sxy+=i*y}); const k=best.length; const P=(k*sxy-sx*sy)/(k*sxx-sx*sx);
  // residual phase drift vs screen period 16.6664: over the stretch
  const drift = (P - 16.6664) * k;
  const lk = v.b99.lock ?? {};
  console.log(`${f.slice(0,6)} ${name.padEnd(30)} stretch ${k} steps, period ${P.toFixed(4)} ms, phase drift vs 16.6664 over it ${drift.toFixed(1)} ms; lock src ${lk.src} ticks ${lk.ticks} good ${lk.good}`);
}
