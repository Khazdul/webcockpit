// Stage 98, M42: the loaded-clients series reduced to tables and one JSON (a copy of m41-numbers.mjs, adapted).
//
//   node notes/research/latency/m42-numbers.mjs [--json out.json] [--md out.md]
//
// Reads every block ~/.cache/webcockpit-latency/s98/m42-{p,b}-r* (dump directory + the block's .txt). Per run, the text's
// time after the send, by the method's rules:
//   Firefox instant paint  rule W: the first whole-window commit at or after the output pane's DOM mark + 3.6 ms
//   tt++ (kitty), bare and loaded   the first commit after the send (r7text.mjs T): kitty damages its whole window
//   Mudlet, bare and loaded         the first commit holding the text area (r9 F2): damage starting at 0,214
//   Cockpit (kitty + tmux)          the first commit after the send, as tt++; and the next commit (r7text S2next) as an
//                                   upper bound: Cockpit's panes (status every 50 ms, group and timers 100 ms) repaint
//                                   through the same kitty window, whose damage is always the whole window, so the
//                                   first commit may be a pane's and not the game text's.
// and the package W and client CPU of the sends phase (r7text.mjs; Cockpit's CPU includes its tmux server and what
// runs in it, WC_CPU_MARK). Runs with an INVALID remark are kept in the JSON, marked, and left out of every cell.
// The verdict per loaded row (r9's rule, the stage's goal 1): it differs from its bare row when the means of the
// runs' medians or of the slow tenths differ by at least 1 ms AND by more than either row's run spread (max - min).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { perSend, q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S98 ?? path.join(os.homedir(), '.cache/webcockpit-latency/s98');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

/** Mudlet (r9 F2): per send after the first, the first commit of the main surface whose damage starts at 0,214. */
function mudletText(d) {
  const main = d.all.filter((c) => c[1] === d.main), out = [];
  for (let i = 1; i < d.sends.length; i++) {
    const t = d.sends[i], until = d.sends[i + 1] ?? t + 2000;
    const c = main.find((x) => x[0] > t && x[0] < until && x[2].some((b) => b.replace(/\s/g, '').startsWith('0,214,')));
    if (c) out.push(c[0] - t);
  }
  return { n: out.length, median: q(out, 0.5), p90: q(out, 0.9) };
}

const blocks = fs.existsSync(S) ? fs.readdirSync(S).filter((x) => /^m42-[pb]-r\d+\w*$/.test(x) && fs.statSync(path.join(S, x)).isDirectory()).sort() : [];
const runs = [];
for (const b of blocks) {
  const profile = b[4] === 'p' ? 'performance' : 'balanced';
  const tmp = path.join(os.tmpdir(), `m42-${process.pid}-${b}.json`);
  execFileSync('node', [path.join(here, 'review/scripts/r7text.mjs'), path.join(S, b), '--json', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  const r7 = JSON.parse(fs.readFileSync(tmp, 'utf8')); fs.unlinkSync(tmp);
  const startOf = new Map(); let st = null;
  for (const l of fs.readFileSync(path.join(S, b + '.txt'), 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) st = l.slice(2, 10);
    else if (l.startsWith('## ')) startOf.set(l.slice(3).trim().replace(/[ /]/g, '_'), st);
  }
  for (const r of r7.runs) {
    const m = /_r(\d+)_(firefox0|kitty|mudlet)_([uc])_(off|mmapper|loaded|cockpit)$/.exec(r.name);
    if (!m) continue;
    const [, round, mode, scene, what] = m;
    const client = mode === 'firefox0' ? 'firefox0' : what === 'cockpit' ? 'cockpit' : `${mode === 'kitty' ? 'tt++' : 'mudlet'}${what === 'loaded' ? ' loaded' : ''}`;
    let rule, stat, upper = null;
    if (mode === 'firefox0') {
      const d = JSON.parse(fs.readFileSync(path.join(S, b, r.name + '.json'), 'utf8'));
      const W = [];
      for (const s of perSend(d)) { const w = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[2] === 'W'); if (w) W.push(w[0]); }
      rule = 'W'; stat = { n: W.length, median: q(W, 0.5), p90: q(W, 0.9) };
    } else if (mode === 'mudlet') {
      rule = 'text area (0,214)'; stat = mudletText(JSON.parse(fs.readFileSync(path.join(S, b, r.name + '.json'), 'utf8')));
    } else { rule = 'first'; stat = r.T; if (client === 'cockpit') upper = r.S2next; }
    runs.push({
      block: b, profile, round: Number(round), name: r.name, start: startOf.get(r.name) ?? null, client, scene,
      rule, n: stat?.n ?? 0, median: r2(stat?.median), slowTenth: r2(stat?.p90),
      next: upper ? { median: r2(upper.median), slowTenth: r2(upper.p90) } : null,
      packageW: r2(r.sendsPhase?.packageW), clientCpuPct: r2(r.sendsPhase?.clientCpuPct), mmapperCpuPct: r2(r.sendsPhase?.mmapperCpuPct),
      picturesPerS: r2(r.sendsPhase?.picturesPerS), keyToWire: r2(r.keyToWire?.median),
      invalid: (r.remarks ?? []).filter((x) => /INVALID/.test(x)), notes: (r.remarks ?? []).filter((x) => /NOTE/.test(x)),
    });
  }
}

const CLIENTS = ['firefox0', 'tt++', 'tt++ loaded', 'mudlet', 'mudlet loaded', 'cockpit'];
const LABEL = { firefox0: 'Firefox, instant paint, weather off', 'tt++': 'tt++ through MMapper', 'tt++ loaded': 'tt++ through MMapper, loaded',
  mudlet: 'Mudlet through MMapper', 'mudlet loaded': 'Mudlet through MMapper, loaded', cockpit: 'MUME Cockpit (tt++ + tmux) through MMapper' };
const cells = new Map();
for (const r of runs) { if (r.invalid.length || !Number.isFinite(r.median)) continue; const k = `${r.profile}|${r.client}|${r.scene}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); }
const mean = (a0) => { const a = a0.filter((x) => Number.isFinite(x)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : NaN);
const cell = (profile, client, scene) => {
  const rs = cells.get(`${profile}|${client}|${scene}`) ?? [];
  return {
    runs: rs.length, medians: rs.map((r) => r.median), slowTenths: rs.map((r) => r.slowTenth), packageW: rs.map((r) => r.packageW), clientCpuPct: rs.map((r) => r.clientCpuPct),
    median: r2(mean(rs.map((r) => r.median))), slowTenth: r2(mean(rs.map((r) => r.slowTenth))),
    next: client === 'cockpit' ? { median: r2(mean(rs.map((r) => r.next?.median))), slowTenth: r2(mean(rs.map((r) => r.next?.slowTenth))) } : undefined,
  };
};
/** r9's rule: a loaded row differs from its bare row by >= 1 ms and by more than either row's run spread. */
const differs = (a, b, k) => {
  const d = Math.abs(a[k] - b[k]);
  const sa = spread(k === 'median' ? a.medians : a.slowTenths), sb = spread(k === 'median' ? b.medians : b.slowTenths);
  return Number.isFinite(d) && d >= 1 && d > sa && d > sb;
};
const PROFILES = ['performance', 'balanced'];
const table = {}, verdicts = {};
for (const p of PROFILES) {
  table[p] = {}; verdicts[p] = {};
  for (const c of CLIENTS) for (const sc of ['u', 'c']) table[p][`${c} ${sc}`] = cell(p, c, sc);
  for (const [loaded, bare] of [['tt++ loaded', 'tt++'], ['mudlet loaded', 'mudlet'], ['cockpit', 'tt++']]) for (const sc of ['u', 'c']) {
    const a = table[p][`${loaded} ${sc}`], b = table[p][`${bare} ${sc}`];
    if (!a.runs || !b.runs) continue;
    verdicts[p][`${loaded} vs ${bare} ${sc}`] = { median: differs(a, b, 'median'), slowTenth: differs(a, b, 'slowTenth'), deltaMedian: r2(a.median - b.median), deltaSlowTenth: r2(a.slowTenth - b.slowTenth) };
  }
}
const out = {
  series: 'M42, stage 98: loaded clients against bare ones', made: new Date().toISOString(),
  rules: { firefox0: 'rule W (first whole-window commit >= domOut + 3.6 ms)', 'tt++': 'first commit after the send', mudlet: 'first commit holding the text area (damage from 0,214; r9 F2)', cockpit: 'first commit after the send; next: the commit after it (upper bound, the panes share the window)' },
  verdictRule: 'a loaded row differs from its bare row when the mean of the runs\' medians (or slow tenths) differs by >= 1 ms and by more than either row\'s run spread (r9)',
  units: 'ms after the server sends; median and slow tenth (p90) per run of 80 sends (the first dropped); package W and client CPU % during the sends',
  blocks, cells: table, verdicts, runs,
};
const jsonOut = opt('--json');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');

const lines = [];
const fmt = (x) => (x.runs ? `${x.medians.map(r1).join(', ')} / ${x.slowTenths.map(r1).join(', ')}` : '-');
const fw = (x) => (x.runs ? x.packageW.map(r1).join(', ') : '-');
const fc = (x) => (x.runs ? x.clientCpuPct.map((v) => (Number.isFinite(v) ? v.toFixed(0) : '-')).join(', ') : '-');
for (const p of PROFILES) {
  if (!CLIENTS.some((c) => table[p][`${c} u`].runs || table[p][`${c} c`].runs)) continue;
  lines.push(`\n#### ${p}\n`, '| row | u: ms median / slow tenth | W | CPU % | c: ms median / slow tenth | W | CPU % |', '|---|---|---|---|---|---|---|');
  for (const c of CLIENTS) { const u = table[p][`${c} u`], cc = table[p][`${c} c`]; lines.push(`| ${LABEL[c]} | ${fmt(u)} | ${fw(u)} | ${fc(u)} | ${fmt(cc)} | ${fw(cc)} | ${fc(cc)} |`); }
  const ck = ['u', 'c'].map((sc) => table[p][`cockpit ${sc}`]).filter((x) => x.runs);
  if (ck.length) lines.push(`\nCockpit, the next commit (upper bound): ${['u', 'c'].map((sc) => { const x = table[p][`cockpit ${sc}`]; return x.runs ? `${sc} ${r1(x.next.median)} / ${r1(x.next.slowTenth)}` : `${sc} -`; }).join(', ')}`);
  lines.push(`\nVerdicts (${p}):\n`, '| loaded vs bare | Δ median | differs | Δ slow tenth | differs |', '|---|---|---|---|---|');
  for (const [k, v] of Object.entries(verdicts[p])) lines.push(`| ${k} | ${r1(v.deltaMedian)} | ${v.median ? 'yes' : 'no'} | ${r1(v.deltaSlowTenth)} | ${v.slowTenth ? 'yes' : 'no'} |`);
}
const inv = runs.filter((r) => r.invalid.length);
lines.push(`\nRuns: ${runs.length}, INVALID: ${inv.length}${inv.map((r) => `\n- ${r.name}: ${r.invalid.join(' | ')}`).join('')}`);
const md = lines.join('\n') + '\n';
if (opt('--md')) fs.writeFileSync(opt('--md'), md);
console.log(md);
