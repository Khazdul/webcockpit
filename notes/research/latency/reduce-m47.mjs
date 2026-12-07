// M47 (stage 98 goal 4; TRIAL98B, trial code): the balloons' watts, reduced. reduce-m43.mjs's reading (the idle phase's
// package W, client CPU; the text by time, r8 F6: rule W for Firefox, S3 for Chromium), per client and arm, and the
// balloons flown (trial.bal), the balloon clock, and the trial flags at the end.
//   node notes/research/latency/reduce-m47.mjs [block ...]
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M43_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s98') + '/';
const blocks = process.argv.slice(2).length ? process.argv.slice(2) : ['m47-r1', 'm47-r2'];

/** The series log's runs: header, idle cost, end verify, INVALID lines. */
function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      cur = { block: h[1], round: h[2], client: h[3], state: h[4], idle: null, invalid: [], verify: null, verify0: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+\d+ s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c) cur.idle = { W: +c[1], cpu: +c[2], pics: +c[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  /);
    if (v0) try { cur.verify0 = JSON.parse(v0[1]); } catch { /* leave */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** r8 F6: the text by time. */
function textByTime(d) {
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
      if (Number.isNaN(s) && P && rs.some(([x, y, ww, h]) => Math.min(x + ww, (P[0] + P[2]) * dpr) - Math.max(x, P[0] * dpr) >= 40 && Math.min(y + h, (P[1] + P[3]) * dpr) - Math.max(y, P[1] * dpr) >= 30)) s = c[0] - t;
      if (!Number.isNaN(w) && !Number.isNaN(s)) break;
    }
    W.push(w); S.push(s);
  }
  return { write: med(wr), W: med(W), W90: p90(W), nW: W.filter(Number.isFinite).length, S: med(S), S90: p90(S), nS: S.filter(Number.isFinite).length, marks: outs.length };
}

const rows = [];
for (const b of blocks) for (const r of logRuns(b)) {
  const file = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.state}.json`;
  let text = null;
  if (fs.existsSync(file)) try { text = textByTime(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
  rows.push({ ...r, text });
}
const rule = (r) => (r.client === 'chromium' ? 'S' : 'W');
console.log('# M47 per run: idle W / CPU % / pictures/s | text by time: write, rule W med / p90 (n), S3 med / p90 | balloons flown, balloon clock, flags');
for (const r of rows) {
  const t = r.text ?? {}, tr = r.verify?.trial ?? {};
  console.log(`${r.block.padEnd(7)} ${r.client.padEnd(8)} ${r.state.padEnd(6)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 6)} % ${fx(r.idle?.pics, 1, 6)}/s`,
    `| wr ${fx(t.write)} W ${fx(t.W)} / ${fx(t.W90)} (${t.nW ?? '-'}) S3 ${fx(t.S)} / ${fx(t.S90)} (${t.nS ?? '-'})`,
    `| bal ${tr.bal ?? '-'} clock ${r.verify?.balClock ?? '-'} ${tr.flags ?? '-'}`,
    r.invalid.length ? `| ${r.invalid.length} INVALID (${r.invalid.map((x) => x.replace('INVALID: ', '').slice(0, 60)).join('; ')})` : '');
}
console.log('\n# per client and arm (each run: idle W, CPU, text median / slow tenth by the client\'s rule)');
const key = (r) => `${r.client} ${r.state}`;
for (const k of [...new Set(rows.map(key))].sort()) {
  const rs = rows.filter((r) => key(r) === k);
  const v = (r) => (rule(r) === 'S' ? [r.text?.S, r.text?.S90] : [r.text?.W, r.text?.W90]);
  const mean = (f) => { const a = rs.map(f).filter(Number.isFinite); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
  console.log(`${k.padEnd(16)} ${rs.map((r) => `${fx(r.idle?.W, 2, 5)} W ${fx(r.idle?.cpu, 0, 4)} % ${fx(v(r)[0])} / ${fx(v(r)[1])}`).join('  ;  ')}  | mean ${fx(mean((r) => r.idle?.W), 2)} W ${fx(mean((r) => v(r)[0]))} / ${fx(mean((r) => v(r)[1]))} (rule ${rule(rs[0])})`);
}
