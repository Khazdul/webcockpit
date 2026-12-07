// Stage 99 goal 2 (M49): the balloon options under frame_rate 0, reduced. Per run (glass-99.sh blocks): the sends'
// package watts and client CPU (the cost line `cost sends`, no recorder running), the text by time (rule W, as
// reduce-m47.mjs), the glass (glass-metrics.mjs: bad %, cv, lag p90; and the hold reading below), the client's
// commits/s in the recorded idle, and the trial loop's own counts (window.__wcT99: steps by the timer / the lock's
// ticks / the watchdog; the step times against the commits: the step's gap p10/p90 (the timer's own jitter) and
// write -> next commit p50/p90 (Firefox's paint)).
// Hold reading: each new picture of a balloon (a refresh where it moved at least 0.35 of the fitted step) is bad when
// it came after a hold other than the arm's own (H = 1 refresh at 60 Hz and above, 2 at bal-30) or moved by more than
// 0.65 of a refresh's motion away from H refreshes' worth. At H = 1 this is about the glass's bad %; at H = 2 it is
// the only fair reading (glass-metrics' bad % counts every held refresh of a 30 Hz picture as still).
//   node reduce-m49.mjs [block ...]          (default m49-r1 m49-r2; dumps in $M49_ROOT, default s99)
import fs from 'node:fs';
import { analyse } from './glass-metrics.mjs';
import { med, p90, quant, fx } from '../../../latency/review/scripts/r7/lib.mjs';

const ROOT = (process.env.M49_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s99') + '/';
const blocks = process.argv.slice(2).length ? process.argv.slice(2) : ['m49-r1', 'm49-r2'];

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+) (\S+)/);
    if (h) { cur = { label: line.slice(3), block: h[1], round: h[2], profile: h[3], client: h[4], arm: h[5], sends: null, idle: null, invalid: [], verify: null }; out.push(cur); continue; }
    if (!cur) continue;
    const c = line.match(/cost (sends|idle)\s+\d+ s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c) cur[c[1]] = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
    const st = line.match(/bat=(\S+) profile=(\S+)/);
    if (st && !cur.bat) cur.bat = st[1];
  }
  return out;
}

/** The text by time, rule W (as reduce-m47.mjs). */
function textByTime(d) {
  const outs = (d.marks.domOut ?? d.marks.dom ?? []).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const W = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); continue; }
    while (ci < commits.length && commits[ci][0] < o) ci++;
    let w = NaN;
    for (let j = ci; j < commits.length && commits[j][0] < o + 200; j++) {
      const c = commits[j]; if (c[0] < o + 3.6) continue;
      if (c[2].map((s) => s.replace('s:', '').split(',').map(Number)).some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000)) { w = c[0] - t; break; }
    }
    W.push(w);
  }
  return { W: med(W), W90: p90(W), n: W.filter(Number.isFinite).length };
}

function hold(a, H) {
  let n = 0, bad = 0;
  const bySeg = new Map();
  for (const e of a.events) { if (!bySeg.has(e.seg)) bySeg.set(e.seg, []); bySeg.get(e.seg).push(e); }
  for (const es of bySeg.values()) {
    let last = -1, acc = 0;
    for (const e of es) {
      acc += e.r;
      if (e.r < 0.35) continue; // held
      if (last >= 0 && e.k - last <= 6) { n++; if (e.k - last !== H || Math.abs(acc - H) > 0.65) bad++; }
      last = e.k; acc = 0;
    }
  }
  return { n, bad: n ? bad / n : NaN };
}

/** The page's step times (epoch ms) against the client's commits (the wayland clock: ms since midnight). */
function steps(v, d) {
  const t = v?.b99?.times;
  if (!t?.d) return null;
  const ts = [t.t0];
  for (const x of t.d.split('.')) ts.push(ts.at(-1) + Number(x) / 100);
  const gaps = ts.slice(1).map((x, i) => x - ts[i]);
  const cm = d.commits ?? [];
  const lat = [];
  let ci = 0;
  for (const s of ts.map((x) => x - d.midnight)) { while (ci < cm.length && cm[ci] < s) ci++; if (ci < cm.length && cm[ci] - s < 100) lat.push(cm[ci] - s); }
  return { gap10: quant(gaps, 0.1), gap90: quant(gaps, 0.9), lat50: med(lat), lat90: p90(lat), n: ts.length };
}

const rows = [];
for (const b of blocks) for (const r of logRuns(b)) {
  const name = r.label.replace(/[ /]/g, '_');
  const jf = `${ROOT}${b}/${name}.json`, gf = `${ROOT}${b}/${name}.glass.txt`;
  const d = fs.existsSync(jf) ? JSON.parse(fs.readFileSync(jf, 'utf8')) : null;
  const a = fs.existsSync(gf) ? analyse(fs.readFileSync(gf, 'utf8')) : null;
  const H = r.arm.includes('bal-30') ? 2 : 1;
  rows.push({ ...r, text: d ? textByTime(d) : null, a, h: a ? hold(a, H) : null, H, st: d ? steps(r.verify, d) : null, clip: fs.existsSync(`${ROOT}${b}/${name}.mp4`) });
}
const short = (arm) => arm.replace(/^wx-sky:quiet,/, '').replace(/bal:10,bal-seed:1,/, '');
console.log('# M49 per run | W sends, client CPU, pictures/s idle | text rule W med / p90 | glass bad %, cv, lag p90 ms, hold-bad % (H) | loop: steps timer/tick/watchdog, step gap p10/p90, write->commit p50/p90 ms | clock | clip');
for (const r of rows) {
  const a = r.a, b = r.verify?.b99, s = r.st;
  console.log(`${r.block} ${short(r.arm).padEnd(36)}`,
    `| ${fx(r.sends?.W, 2, 6)} W ${fx(r.sends?.cpu, 0, 4)} % ${fx(r.idle?.pics, 0, 4)}/s`,
    `| ${fx(r.text?.W)} / ${fx(r.text?.W90)}`,
    `| ${a ? `${fx(100 * a.bad)} % cv ${fx(a.cv, 2)} lag ${fx(a.lag90)}` : 'no glass'} hold ${r.h ? fx(100 * r.h.bad) : '-'} (H${r.H})`,
    `| ${b ? `${b.byTimer}/${b.byTick}/${b.byWatchdog}` : '-'} gap ${s ? `${fx(s.gap10)}/${fx(s.gap90)}` : '-'} w->c ${s ? `${fx(s.lat50)}/${fx(s.lat90)}` : '-'}`,
    `| ${r.verify?.balClock ?? '-'} | ${r.clip ? 'clip' : '-'}${r.bat && r.bat !== 'Full' && r.bat !== 'Charging' ? ` | bat ${r.bat}` : ''}${r.invalid.length ? ` | ${r.invalid.length} INVALID` : ''}`);
}
console.log('\n# per arm (each run; then the mean): W sends | bad % | hold-bad % | lag p90 | text med / p90');
for (const arm of [...new Set(rows.map((r) => r.arm))]) {
  const rs = rows.filter((r) => r.arm === arm);
  const m = (f) => { const v = rs.map(f).filter(Number.isFinite); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : NaN; };
  console.log(`${short(arm).padEnd(36)} ${rs.map((r) => `${fx(r.sends?.W, 1)} W ${fx(100 * (r.a?.bad ?? NaN))} % ${fx(100 * (r.h?.bad ?? NaN))} % ${fx(r.a?.lag90)} ${fx(r.text?.W)}/${fx(r.text?.W90)}`).join('  ;  ')}  | mean ${fx(m((r) => r.sends?.W), 1)} W ${fx(m((r) => 100 * r.a?.bad))} % hold ${fx(m((r) => 100 * r.h?.bad))} % text ${fx(m((r) => r.text?.W))}/${fx(m((r) => r.text?.W90))}`);
}
