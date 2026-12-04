// One line per run of every block, in the order the runs were made: clock time, battery, rule T, rule S2
// (first commit that passes rule T's damage test and overlaps the output pane, at or after domOut + 1.5 ms),
// the map's own picture, the page's marks and the verify values. Then the repeats of each state.
//   node r6claims.mjs            (all blocks)
import fs from 'node:fs';
import { S93, runs, load, perSend, parse, rect, q, f } from './r6lib.mjs';
const D = 1.5, rows = [];
for (const block of ['m1', 'm3', 'm4', 'm5']) {
  const txt = fs.readFileSync(S93 + block + '.txt', 'utf8');
  for (const n of runs(block)) {
    const d = load(block, n); const ps = perSend(d); const br = !!d.marks; const id = parse(n);
    const p = d.marks?.pane, right = br ? (p[0] + p[2]) * p[4] : 0;
    const isR = (c) => c[1].every((s) => { const [x, y, w, h] = rect(s, p[4]); return x >= right - 20 && w * h > 40000; });
    const T = [], S2 = [], map = [], both = [], md = [], mo = [];
    for (const s of ps) {
      if (Number.isFinite(s.T)) T.push(s.T);
      const c2 = br ? s.cs.find((c) => c[2] && c[3] && c[0] >= s.dout + D) : s.cs[0];
      if (!c2) continue; S2.push(c2[0]);
      if (br) { md.push(s.dom - s.msg); mo.push(s.dout - s.msg);
        // The map's picture: a commit whose damage is right of the output pane only, before the text's (the worker's canvas); else the first commit within 60 ms after the text's.
        const before = s.cs.find((c) => c[0] < c2[0] && c[0] > 0 && isR(c)), after = s.cs.find((c) => c[0] > c2[0] && c[0] < c2[0] + 60);
        const m = before ? before[0] : after ? after[0] : NaN; if (Number.isFinite(m)) { map.push(m); both.push(Math.max(m, c2[0])); } }
    }
    const hm = new Date(d.midnight + d.sends[0]).toTimeString().slice(0, 5);
    const head = txt.split('\n').find((l, i, a) => a[i - 1] === '## ' + n.replace(/_/g, ' ').replace('map-2d nonoise', 'map-2d nonoise')) ?? '';
    const bat = /battery (\S+)/.exec(head)?.[1] ?? '?';
    const v = d.verify?.trial, ve = d.verifyEnd?.trial;
    rows.push({ n, ...id, hm, bat, T, S2, map, both, md, mo, nmap: map.length, n2: ps.length, info: d.info ? `${d.info.w}x${d.info.h}@${d.info.dpr}` : '-', flags: v ? v.flags.join('+') || 'none' : '-', frames: ve ? ve.mapFrames - v.mapFrames : NaN, posts: ve ? ve.mapPosts - v.mapPosts : NaN, flushes: ve ? ve.outFlushes - v.outFlushes : NaN, panes: d.verify?.panes ?? '-', weather: d.verify?.weather });
  }
}
rows.sort((a, b) => (a.block + a.hm).localeCompare(b.block + b.hm));
console.log('time  bat       run'.padEnd(52), 'T med/p90     S2 med/p90   map-picture med (n)  both med   msg->dom  msg->domOut  window        flags  workerFrames posts flushes  panes weather');
for (const r of rows) console.log(r.hm, r.bat.padEnd(9), r.n.padEnd(36), f(q(r.T, .5)), '/', f(q(r.T, .9)), ' ', f(q(r.S2, .5)), '/', f(q(r.S2, .9)), '   ', f(q(r.map, .5)), `(${String(r.nmap).padStart(3)})`, '     ', f(q(r.both, .5)), '   ', f(q(r.md, .5)), '   ', f(q(r.mo, .5)), '    ', r.info.padEnd(12), r.flags.padEnd(14), String(r.frames).padStart(4), String(r.posts).padStart(5), String(r.flushes).padStart(5), ' ', r.panes, r.weather ?? '');
console.log('\nRepeats of one state (client, state, scene by block): medians of S2 per run, then p90s');
const key = (r) => r.client + ' | ' + (r.block === 'M1' ? (r.state === 'all-on' ? 'ut base' : r.state === '-' ? 'ut' : 'ut ' + r.state) : r.block === 'M3' ? (r.state === 'base' ? 'ut base' : r.state === '-' ? 'ut' : 'ut ' + r.state) : r.block === 'M4' ? r.state.replace(/^u(_|$)/, 'ut ').replace(/^c(_|$)/, 'ct ').replace(/^d(_|$)/, 'dt ').trim() : r.state.replace('_', ' ')).replace(/_/g, ' ');
const g = {}; for (const r of rows) (g[key(r)] ??= []).push(r);
for (const k of Object.keys(g).sort()) { const a = g[k]; const m = a.map((r) => q(r.S2, .5)), p = a.map((r) => q(r.S2, .9)); const pool = a.flatMap((r) => r.S2);
  console.log(k.padEnd(36), 'runs', a.length, ' med', m.map((x) => f(x, 4)).join(' '), ' range', f(Math.max(...m) - Math.min(...m), 4), ' | p90', p.map((x) => f(x, 4)).join(' '), ' | pooled p10/25/50/75/90', [.1, .25, .5, .75, .9].map((x) => f(q(pool, x), 4)).join(' ')); }
