// Stage 99, M54: powwow beside tt++ and Firefox instant paint, reduced to tables and one JSON (m42-numbers.mjs, adapted).
//
//   node notes/research/latency/m54-numbers.mjs [--json out.json] [--md out.md]
//
// Reads every block ~/.cache/webcockpit-latency/s99/m54-{p,b}-r* (dump directory + the block's .txt; S99 overrides).
// Per run, the text's time after the send:
//   Firefox instant paint        rule W: the first whole-window commit at or after the output pane's DOM mark + 3.6 ms
//   tt++ (kitty), powwow (kitty) the first commit after the send (r7text.mjs T): kitty damages its whole window
// and the package W and client CPU of the sends phase (r7text.mjs). Runs with an INVALID remark are kept in the JSON,
// marked, and left out of every cell.
// Background commits (powwow's caveat): loaded powwow's 4 Hz delay clears and redraws the prompt row each time, which
// kitty paints, so the "first commit after the send" may be such a redraw and not the text. Per run: the main
// surface's commits per second in the quiet stretches, from 300 ms after a send to the next send (u) or to the next
// key (c: injects), and the share of sends a commit that rate would put first: rate x the run's median (bias toward
// faster, at most that share of sends). 0 for a client that paints only when the text comes.
// Verdicts (r9's rule, as M42): two rows differ when the means of the runs' medians or of the slow tenths differ by at
// least 1 ms AND by more than either row's run spread (max - min). Pairs: powwow loaded vs powwow bare (does the load
// cost powwow anything), powwow bare vs tt++ bare (is powwow its own row on the main chart), powwow vs Firefox.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { perSend, q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S99 ?? path.join(os.homedir(), '.cache/webcockpit-latency/s99');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

/** Commits per second of the main surface in the quiet stretches between sends (see the head). */
function background(d) {
  const main = d.all.filter((c) => c[1] === d.main).map((c) => c[0]);
  let n = 0, ms = 0;
  for (let i = 1; i < d.sends.length - 1; i++) {
    const from = d.sends[i] + 300, to = d.injects?.[i + 1]?.[0] ?? d.sends[i + 1];
    if (!(to > from)) continue;
    ms += to - from;
    n += main.filter((t) => t >= from && t < to).length;
  }
  return ms > 0 ? { perS: (n * 1000) / ms, quietS: ms / 1000, commits: n } : { perS: NaN, quietS: 0, commits: 0 };
}

const blocks = fs.existsSync(S) ? fs.readdirSync(S).filter((x) => /^m54-[pb]-r\d+\w*$/.test(x) && fs.statSync(path.join(S, x)).isDirectory()).sort() : [];
const runs = [];
for (const b of blocks) {
  const profile = b[4] === 'p' ? 'performance' : 'balanced';
  const tmp = path.join(os.tmpdir(), `m54-${process.pid}-${b}.json`);
  execFileSync('node', [path.join(here, 'review/scripts/r7text.mjs'), path.join(S, b), '--json', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  const r7 = JSON.parse(fs.readFileSync(tmp, 'utf8')); fs.unlinkSync(tmp);
  const startOf = new Map(); let st = null;
  for (const l of fs.readFileSync(path.join(S, b + '.txt'), 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) st = l.slice(2, 10);
    else if (l.startsWith('## ')) startOf.set(l.slice(3).trim().replace(/[ /]/g, '_'), st);
  }
  for (const r of r7.runs) {
    const m = /_r(\d+)_(firefox0|kitty)_([uc])_(off|mmapper|powwow|powwow-loaded)$/.exec(r.name);
    if (!m) continue;
    const [, round, mode, scene, what] = m;
    const client = mode === 'firefox0' ? 'firefox0' : what === 'mmapper' ? 'tt++' : what === 'powwow' ? 'powwow' : 'powwow loaded';
    const d = JSON.parse(fs.readFileSync(path.join(S, b, r.name + '.json'), 'utf8'));
    let rule, stat;
    if (mode === 'firefox0') {
      const W = [];
      for (const s of perSend(d)) { const w = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[2] === 'W'); if (w) W.push(w[0]); }
      rule = 'W'; stat = { n: W.length, median: q(W, 0.5), p90: q(W, 0.9) };
    } else { rule = 'first'; stat = r.T; }
    const bg = mode === 'kitty' ? background(d) : null;
    runs.push({
      block: b, profile, round: Number(round), name: r.name, start: startOf.get(r.name) ?? null, client, scene,
      rule, n: stat?.n ?? 0, median: r2(stat?.median), slowTenth: r2(stat?.p90),
      packageW: r2(r.sendsPhase?.packageW), clientCpuPct: r2(r.sendsPhase?.clientCpuPct), mmapperCpuPct: r2(r.sendsPhase?.mmapperCpuPct),
      picturesPerS: r2(r.sendsPhase?.picturesPerS), keyToWire: r2(r.keyToWire?.median),
      backgroundPerS: r2(bg?.perS), quietS: r2(bg?.quietS), firstMaybeNotText: bg && Number.isFinite(stat?.median) ? r2((bg.perS * stat.median) / 1000) : null,
      invalid: (r.remarks ?? []).filter((x) => /INVALID/.test(x)), notes: (r.remarks ?? []).filter((x) => /NOTE/.test(x)),
    });
  }
}

const CLIENTS = ['firefox0', 'tt++', 'powwow', 'powwow loaded'];
const LABEL = { firefox0: 'Firefox, instant paint, weather off', 'tt++': 'tt++ through MMapper', powwow: 'powwow through MMapper',
  'powwow loaded': 'powwow through MMapper, loaded' };
const cells = new Map();
for (const r of runs) { if (r.invalid.length || !Number.isFinite(r.median)) continue; const k = `${r.profile}|${r.client}|${r.scene}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); }
const mean = (a0) => { const a = a0.filter((x) => Number.isFinite(x)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : NaN);
const cell = (profile, client, scene) => {
  const rs = cells.get(`${profile}|${client}|${scene}`) ?? [];
  return {
    runs: rs.length, medians: rs.map((r) => r.median), slowTenths: rs.map((r) => r.slowTenth), packageW: rs.map((r) => r.packageW), clientCpuPct: rs.map((r) => r.clientCpuPct),
    backgroundPerS: rs.map((r) => r.backgroundPerS), firstMaybeNotText: rs.map((r) => r.firstMaybeNotText),
    median: r2(mean(rs.map((r) => r.median))), slowTenth: r2(mean(rs.map((r) => r.slowTenth))),
  };
};
/** r9's rule: two rows differ by >= 1 ms and by more than either row's run spread. */
const differs = (a, b, k) => {
  const d = Math.abs(a[k] - b[k]);
  const sa = spread(k === 'median' ? a.medians : a.slowTenths), sb = spread(k === 'median' ? b.medians : b.slowTenths);
  return Number.isFinite(d) && d >= 1 && d > sa && d > sb;
};
const PROFILES = ['performance', 'balanced'];
const PAIRS = [['powwow loaded', 'powwow'], ['powwow', 'tt++'], ['powwow loaded', 'tt++'], ['powwow', 'firefox0']];
const table = {}, verdicts = {};
for (const p of PROFILES) {
  table[p] = {}; verdicts[p] = {};
  for (const c of CLIENTS) for (const sc of ['u', 'c']) table[p][`${c} ${sc}`] = cell(p, c, sc);
  for (const [x, y] of PAIRS) for (const sc of ['u', 'c']) {
    const a = table[p][`${x} ${sc}`], b = table[p][`${y} ${sc}`];
    if (!a.runs || !b.runs) continue;
    verdicts[p][`${x} vs ${y} ${sc}`] = { median: differs(a, b, 'median'), slowTenth: differs(a, b, 'slowTenth'), deltaMedian: r2(a.median - b.median), deltaSlowTenth: r2(a.slowTenth - b.slowTenth) };
  }
}
const out = {
  series: 'M54, stage 99: powwow beside tt++ and Firefox instant paint, bare and loaded', made: new Date().toISOString(),
  rules: { firefox0: 'rule W (first whole-window commit >= domOut + 3.6 ms)', 'tt++': 'first commit after the send', powwow: 'first commit after the send (as tt++)' },
  notes: [
    'powwow refuses GMCP (DONT GMCP to MMapper), so neither powwow row gets any: the loaded profile has no GMCP handlers (loaded/counts.json powwow.notMirrored)',
    "loaded powwow's 4 Hz delay redraws the prompt row (kitty paints it): backgroundPerS and firstMaybeNotText per run bound how often the first commit may not be the text",
  ],
  verdictRule: 'two rows differ when the mean of the runs\' medians (or slow tenths) differs by >= 1 ms and by more than either row\'s run spread (r9)',
  units: 'ms after the server sends; median and slow tenth (p90) per run of 80 sends (the first dropped); package W and client CPU % during the sends; background commits per second in the quiet stretches',
  blocks, cells: table, verdicts, runs,
};
const jsonOut = opt('--json');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');

const lines = [];
const fmt = (x) => (x.runs ? `${x.medians.map(r1).join(', ')} / ${x.slowTenths.map(r1).join(', ')}` : '-');
const fw = (x) => (x.runs ? x.packageW.map(r1).join(', ') : '-');
const fc = (x) => (x.runs ? x.clientCpuPct.map((v) => (Number.isFinite(v) ? v.toFixed(0) : '-')).join(', ') : '-');
const fb = (x) => (x.runs ? x.backgroundPerS.map((v, i) => (Number.isFinite(v) ? `${v.toFixed(1)} (${((x.firstMaybeNotText[i] ?? 0) * 100).toFixed(1)} %)` : '-')).join(', ') : '-');
for (const p of PROFILES) {
  if (!CLIENTS.some((c) => table[p][`${c} u`].runs || table[p][`${c} c`].runs)) continue;
  lines.push(`\n#### ${p}\n`, '| row | u: ms median / slow tenth | W | CPU % | bg/s (share) | c: ms median / slow tenth | W | CPU % | bg/s (share) |', '|---|---|---|---|---|---|---|---|---|');
  for (const c of CLIENTS) { const u = table[p][`${c} u`], cc = table[p][`${c} c`]; lines.push(`| ${LABEL[c]} | ${fmt(u)} | ${fw(u)} | ${fc(u)} | ${c === 'firefox0' ? '-' : fb(u)} | ${fmt(cc)} | ${fw(cc)} | ${fc(cc)} | ${c === 'firefox0' ? '-' : fb(cc)} |`); }
  lines.push(`\nMeans of the runs (${p}): ${CLIENTS.map((c) => `${c} u ${r1(table[p][`${c} u`].median)} / ${r1(table[p][`${c} u`].slowTenth)}, c ${r1(table[p][`${c} c`].median)} / ${r1(table[p][`${c} c`].slowTenth)}`).join('; ')}`);
  lines.push(`\nVerdicts (${p}):\n`, '| pair | Δ median | differs | Δ slow tenth | differs |', '|---|---|---|---|---|');
  for (const [k, v] of Object.entries(verdicts[p])) lines.push(`| ${k} | ${r1(v.deltaMedian)} | ${v.median ? 'yes' : 'no'} | ${r1(v.deltaSlowTenth)} | ${v.slowTenth ? 'yes' : 'no'} |`);
}
const inv = runs.filter((r) => r.invalid.length);
lines.push(`\nRuns: ${runs.length}, INVALID: ${inv.length}${inv.map((r) => `\n- ${r.name}: ${r.invalid.join(' | ')}`).join('')}`);
const md = lines.join('\n') + '\n';
if (opt('--md')) fs.writeFileSync(opt('--md'), md);
console.log(md);
