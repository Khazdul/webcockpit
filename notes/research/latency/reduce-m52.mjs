// M52 (stage 99, goal 3, below 20 ms): `gfx.vsync.compositor.unobserve-count` = 0 as a settings tip for default
// Firefox, reduced. One build (dist-f99, stepping in every browser); the arm is the client name (series-99-m52.sh):
// firefox | firefoxu0 (the pref 0), firefox0 | firefox0u0 (frame_rate 0, with the pref 0). The run reading as
// reduce-m51.mjs: the idle phase's package W and client CPU, the text BY TIME (r8 F6), rule W (Firefox).
// Checks: each run's user.js (<dump>.prefs) holds the arm's prefs and no other; the quiet page as f99's ('timer',
// 0 tests, the pulse / fills paused in their states); balloons flown in `bal`; INVALID lines but the pulse's known one.
//   node notes/research/latency/reduce-m52.mjs block ...   (blocks under ~/.cache/webcockpit-latency/s99, or $M52_ROOT)
import fs from 'node:fs';
import { med, p90, fx } from './review/scripts/r7/lib.mjs';

const ROOT = (process.env.M52_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s99') + '/';
const blocks = process.argv.slice(2);
if (!blocks.length) {
  console.error('usage: node notes/research/latency/reduce-m52.mjs m52-a-r1 m52-b-r1 m52-b-r2 m52-a-r2');
  process.exit(2);
}

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)/);
    if (h) {
      cur = { block: h[1], round: h[2], client: h[3], state: h[4], idle: null, invalid: [], verify: null };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c && +c[1] > 0) cur.idle = { W: +c[2], cpu: +c[3], pics: +c[4] };
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (cs) cur.sendsCost = { W: +cs[2], cpu: +cs[3], pics: +cs[4] };
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.verify = JSON.parse(v[1]); } catch { /* leave */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

/** r8 F6: the text by time, rule W (the first whole-window commit 3.6 ms or more after the send's first output mark). */
function textByTime(d) {
  const outs = (d.marks.domOut ?? d.marks.dom).map((x) => x - d.midnight).sort((a, b) => a - b);
  const commits = d.all.filter((c) => String(c[1]) === String(d.main));
  const dpr = d.marks.pane?.[4] ?? 2;
  const rect = (s) => { const sc = s.startsWith('s:'); const v = s.replace('s:', '').split(',').map(Number); return sc ? v.map((x) => x * dpr) : v; };
  const W = [], wr = [];
  let ci = 0;
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i];
    const o = outs.find((x) => x >= t - 0.5 && x < t + 300);
    if (o === undefined) { W.push(NaN); continue; }
    wr.push(o - t);
    while (ci < commits.length && commits[ci][0] < o) ci++;
    let w = NaN;
    for (let j = ci; j < commits.length && commits[j][0] < o + 200; j++) {
      const c = commits[j]; if (c[0] < o + 3.6) continue;
      if (c[2].map(rect).some(([x, y, ww]) => x === 0 && y === 0 && ww >= 3000)) { w = c[0] - t; break; }
    }
    W.push(w);
  }
  return { write: med(wr), W: med(W), W90: p90(W), nW: W.filter(Number.isFinite).length };
}

const ARM = { firefox: ['default Firefox', 'A'], firefoxu0: ['default Firefox', 'B'], firefox0: ['frame_rate 0', 'A'], firefox0u0: ['frame_rate 0', 'B'] };
const WANT = {
  firefox: { u: null, f: null },
  firefoxu0: { u: '0', f: null },
  firefox0: { u: null, f: '0' },
  firefox0u0: { u: '0', f: '0' },
};
const rows = [];
for (const b of blocks) {
  for (const r of logRuns(b)) {
    const base = `${ROOT}${b}/${b}_r${r.round}_${r.client}_${r.state}`;
    let text = null;
    if (fs.existsSync(base + '.json')) try { text = textByTime(JSON.parse(fs.readFileSync(base + '.json', 'utf8'))); } catch (e) { text = { error: String(e).slice(0, 60) }; }
    const pf = fs.existsSync(base + '.prefs') ? fs.readFileSync(base + '.prefs', 'utf8') : null;
    const prefs = pf && {
      seen: !pf.startsWith('user.js not seen'),
      u: pf.match(/"gfx\.vsync\.compositor\.unobserve-count", (\d+)/)?.[1] ?? null,
      f: pf.match(/"layout\.frame_rate", (\d+)/)?.[1] ?? null,
    };
    rows.push({ ...r, text, prefs, side: ARM[r.client]?.[1] ?? '?', group: ARM[r.client]?.[0] ?? r.client });
  }
}

console.log('# M52 per run: idle W / CPU % / pictures/s (sends W, CPU) | text rule W median / p90 (n) | prefs in user.js | quiet page | balloons');
for (const r of rows) {
  const q = r.verify?.q ?? {};
  const t = r.text ?? {};
  console.log(
    `${r.block.padEnd(8)} r${r.round} ${r.client.padEnd(10)} ${r.state.padEnd(6)}`,
    `| ${fx(r.idle?.W, 2, 6)} W ${fx(r.idle?.cpu, 1, 5)} % ${fx(r.idle?.pics, 1, 5)}/s (${fx(r.sendsCost?.W, 2, 5)} W ${fx(r.sendsCost?.cpu, 0, 3)} %)`,
    `| wr ${fx(t.write)} W ${fx(t.W)} / ${fx(t.W90)} (${t.nW ?? '-'})`,
    `| u=${r.prefs?.u ?? '-'} fr=${r.prefs?.f ?? '-'}`,
    `| ${q.quietClock ?? '-'} t${q.quiet?.tests ?? '-'} pulse ${JSON.stringify(q.pulse ?? {})} fills ${JSON.stringify(q.fills ?? {})}`,
    `| bal ${r.verify?.trial?.bal ?? '-'} wxLayers ${r.verify?.weatherLayers ?? '-'}`,
  );
}

console.log('\n# checks (nothing below this line but the summary: every run as expected)');
for (const r of rows) {
  const at = `${r.block} r${r.round} ${r.client} ${r.state}`;
  const q = r.verify?.q;
  const w = WANT[r.client];
  if (!w) { console.log(`${at}: unknown client`); continue; }
  if (!r.prefs) console.log(`${at}: no .prefs file`);
  else if (!r.prefs.seen) console.log(`${at}: user.js not seen`);
  else if (r.prefs.u !== w.u || r.prefs.f !== w.f) console.log(`${at}: prefs u=${r.prefs.u} fr=${r.prefs.f}, want u=${w.u} fr=${w.f}`);
  if (!r.text || r.text.error || !(r.text.nW > 60)) console.log(`${at}: text ${r.text?.error ?? `n ${r.text?.nW}`}`);
  if (!q) { console.log(`${at}: no end verify`); continue; }
  const pul = r.state === 'pulse';
  const bad = r.invalid.filter((x) => !(pul && x.includes('fewer than four stones')));
  if (bad.length) console.log(`${at}: ${bad.length} INVALID (${bad.map((x) => x.replace('INVALID: ', '').slice(0, 70)).join('; ')})`);
  if (q.quietClock !== 'timer') console.log(`${at}: quiet clock ${q.quietClock}, not 'timer'`);
  if (q.quiet && q.quiet.tests !== 0) console.log(`${at}: ${q.quiet.tests} tests`);
  if (pul && (!q.pulsing || (q.pulse?.paused ?? 0) === 0 || (q.pulse?.running ?? 0) > 0)) console.log(`${at}: pulse not stepped (${JSON.stringify(q.pulse)}, pulsing ${q.pulsing})`);
  if (r.state === 'group' && (q.fills?.running ?? 0) > (q.fills?.paused ?? 0)) console.log(`${at}: fills mostly running ${JSON.stringify(q.fills)}`);
  if (r.state === 'bal' && !((r.verify?.trial?.bal ?? 0) >= 3)) console.log(`${at}: only ${r.verify?.trial?.bal ?? 0} balloons flown`);
  if (['night', 'cloudy', 'bal'].includes(r.state) && !r.verify?.weather) console.log(`${at}: weather off`);
}

// Per group and state: each side's run medians (min–max, spread), mean; slow tenth mean; W, CPU at rest; B − A;
// r9: different only if |Δ| ≥ 1 ms and more than either side's run spread.
console.log('\n# summary: A = pref default, B = unobserve-count 0 | idle W min–max (mean) | CPU % | text median: runs min–max (spread) mean | slow tenth: min–max mean');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const rng = (a, d = 1) => (a.length ? `${fx(Math.min(...a), d, 0)}–${fx(Math.max(...a), d, 0)}` : '-');
const keyOf = (r) => `${r.group}|${r.state}`;
const order = ['still', 'pulse', 'group', 'night', 'cloudy', 'bal'];
const keys = [...new Set(rows.map(keyOf))].sort((a, b) => a.split('|')[0].localeCompare(b.split('|')[0]) || order.indexOf(a.split('|')[1]) - order.indexOf(b.split('|')[1]));
for (const k of keys) {
  const side = (s) => {
    const rs = rows.filter((r) => keyOf(r) === k && r.side === s);
    const m = rs.map((r) => r.text?.W).filter(Number.isFinite), p = rs.map((r) => r.text?.W90).filter(Number.isFinite);
    const W = rs.map((r) => r.idle?.W).filter(Number.isFinite), C = rs.map((r) => r.idle?.cpu).filter(Number.isFinite);
    return { n: rs.length, m, p, W, C, mm: mean(m), pm: mean(p), sp: m.length ? Math.max(...m) - Math.min(...m) : NaN };
  };
  const a = side('A'), b = side('B');
  const line = (s) => `n${s.n} ${rng(s.W, 2)} (${fx(mean(s.W), 2, 0)}) W | ${rng(s.C, 0)} % | ${rng(s.m)} (${fx(s.sp, 1, 0)}) ${fx(s.mm, 1, 0)} | ${rng(s.p)} ${fx(s.pm, 1, 0)}`;
  const d = b.mm - a.mm;
  const diff = Number.isFinite(d) ? (Math.abs(d) >= 1 && Math.abs(d) > a.sp && Math.abs(d) > b.sp ? 'different' : 'level') : '-';
  const [g, st] = k.split('|');
  console.log(`${(g + ' ' + st).padEnd(22)} A: ${line(a)}\n${''.padEnd(22)} B: ${line(b)}\n${''.padEnd(22)} B − A: median ${fx(d, 1, 0)} (${diff}), p90 ${fx(b.pm - a.pm, 1, 0)}, W ${fx(mean(b.W) - mean(a.W), 2, 0)}, CPU ${fx(mean(b.C) - mean(a.C), 1, 0)}`);
}
