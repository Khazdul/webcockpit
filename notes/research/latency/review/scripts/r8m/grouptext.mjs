// r8 (stage 97, M40): the group runs text, by time (their per-send marks are misaligned by the group writes): for each
// send the first output-DOM mark after it, then rule W and S3 after that mark.
//   node grouptext.mjs m40-r1-f0:r1_firefox0_group ...
import fs from 'node:fs';
import { med, p90, fx } from '../r7/lib.mjs';
const ROOT = process.env.HOME + '/.cache/webcockpit-latency/s97/';
for (const [blk, run] of process.argv.slice(2).map((s) => s.split(':'))) {
  const d = JSON.parse(fs.readFileSync(`${ROOT}${blk}/${blk}_${run}.json`, 'utf8'));
  const dpr = d.marks.pane?.[4] ?? 2, P = d.marks.pane;
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], S = [], wr = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); S.push(NaN); continue; }
    wr.push(o - t);
    while (ci < commits.length && commits[ci][0] < o) ci++;
    let w = NaN, s = NaN;
    for (let j = ci; j < commits.length && commits[j][0] < o + 200; j++) {
      const c = commits[j]; if (c[0] < o + 3.6) continue;
      const rs = c[2].map(rect);
      if (Number.isNaN(w) && rs.some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000)) w = c[0] - t;
      if (Number.isNaN(s) && rs.some(([x, y, ww, h]) => Math.min(x + ww, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30)) s = c[0] - t;
      if (!Number.isNaN(w) && !Number.isNaN(s)) break;
    }
    W.push(w); S.push(s); if (!Number.isNaN(w)) (globalThis.LAG ??= []).push(w - (o - t));
  }
  const L = globalThis.LAG ?? []; globalThis.LAG = []; const q = (p) => fx([...L].sort((a,b)=>a-b)[Math.floor(p*(L.length-1))]); console.log('lag after write p5/p50/p95', q(.05), q(.5), q(.95), 'whole commits', commits.filter(c=>c[2].some(s=>/^0,0,3[0-9]{3}/.test(s.replace('s:','')))).length);
  console.log(`${blk} ${run}`.padEnd(46), 'marks', outs.length, 'write', fx(med(wr)), '| W', fx(med(W)), '/', fx(p90(W)), 'n', W.filter(Number.isFinite).length, '| S3', fx(med(S)), '/', fx(p90(S)), 'n', S.filter(Number.isFinite).length);
}
