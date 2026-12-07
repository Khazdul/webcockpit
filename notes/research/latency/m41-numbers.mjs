// Stage 97, M41: the final comparison series reduced to tables and one JSON (the report generator's input).
//
//   node notes/research/latency/m41-numbers.mjs [--json notes/research/latency/review/r8-final-numbers.json] [--md out.md]
//
// Reads every block ~/.cache/webcockpit-latency/s97/m41-{p,b}-r* (dump directory + the block's .txt). Per run, the text's time
// after the send, by the method's rules:
//   Firefox (both kinds)  rule W: the first whole-window commit at or after the output pane's DOM mark + 3.6 ms (r5/wrule.mjs)
//   Chromium              rule S2: the first commit covering the output pane at or after its DOM mark + 1.5 ms (r7text.mjs)
//   tt++ (kitty), Mudlet  the first commit after the send (r7text.mjs T)
// and the package W and client CPU of the sends phase (r7text.mjs). Runs with an INVALID remark are kept in the JSON, marked,
// and left out of every cell. "Weather on" for the main chart is the slowest sky (day, night, cloudy) by the mean of the runs'
// medians, per client and scene.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { perSend, q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S97 ?? path.join(os.homedir(), '.cache/webcockpit-latency/s97');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');

const blocks = fs.readdirSync(S).filter((x) => /^m41-[pb]-r\d+\w*$/.test(x) && fs.statSync(path.join(S, x)).isDirectory()).sort();
const runs = [];
for (const b of blocks) {
  const profile = b[4] === 'p' ? 'performance' : 'balanced';
  const tmp = path.join(os.tmpdir(), `m41-${process.pid}-${b}.json`);
  execFileSync('node', [path.join(here, 'review/scripts/r7text.mjs'), path.join(S, b), '--json', tmp], { stdio: ['ignore', 'ignore', 'inherit'] });
  const r7 = JSON.parse(fs.readFileSync(tmp, 'utf8')); fs.unlinkSync(tmp);
  const startOf = new Map(); let st = null;
  for (const l of fs.readFileSync(path.join(S, b + '.txt'), 'utf8').split('\n')) {
    if (/^# \d\d:\d\d:\d\d /.test(l)) st = l.slice(2, 10);
    else if (l.startsWith('## ')) startOf.set(l.slice(3).trim().replace(/[ /]/g, '_'), st);
  }
  for (const r of r7.runs) {
    const m = /_r(\d+)_(firefox0|firefox|chromium|kitty|mudlet)_([uc])_(\w+)$/.exec(r.name);
    if (!m) continue;
    const [, round, client, scene, what] = m;
    let rule, stat;
    if (client === 'firefox' || client === 'firefox0') {
      const d = JSON.parse(fs.readFileSync(path.join(S, b, r.name + '.json'), 'utf8'));
      const W = [];
      for (const s of perSend(d)) { const w = s.cs.find((c) => c[0] >= s.dout + 3.6 && c[2] === 'W'); if (w) W.push(w[0]); }
      rule = 'W'; stat = { n: W.length, median: q(W, 0.5), p90: q(W, 0.9) };
    } else if (client === 'chromium') { rule = 'S2'; stat = r.S2; } else { rule = 'first'; stat = r.T; }
    const terminal = client === 'kitty' || client === 'mudlet';
    const wx = r.verifyEnd?.trial?.wx?.x95 ?? null;
    runs.push({
      block: b, profile, round: Number(round), name: r.name, start: startOf.get(r.name) ?? null,
      client: client === 'kitty' ? 'tt++' : client, scene, sky: terminal ? null : what, route: terminal ? what : null,
      rule, n: stat?.n ?? 0, median: r2(stat?.median), slowTenth: r2(stat?.p90),
      packageW: r2(r.sendsPhase?.packageW), clientCpuPct: r2(r.sendsPhase?.clientCpuPct), mmapperCpuPct: r2(r.sendsPhase?.mmapperCpuPct),
      picturesPerS: r2(r.sendsPhase?.picturesPerS), keyToWire: r2(r.keyToWire?.median),
      skyPath: wx ? { sky: wx.sky, path: wx.path, pageFrames: wx.pageFrames } : null,
      invalid: (r.remarks ?? []).filter((x) => /INVALID/.test(x)),
    });
  }
}

const key = (r) => `${r.profile}|${r.client}|${r.sky ?? r.route}|${r.scene}`;
const cells = new Map();
for (const r of runs) { if (r.invalid.length || !Number.isFinite(r.median)) continue; const k = key(r); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); }
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const cell = (profile, client, where, scene) => {
  const rs = cells.get(`${profile}|${client}|${where}|${scene}`) ?? [];
  return {
    runs: rs.length, medians: rs.map((r) => r.median), slowTenths: rs.map((r) => r.slowTenth), packageW: rs.map((r) => r.packageW), clientCpuPct: rs.map((r) => r.clientCpuPct),
    median: r2(mean(rs.map((r) => r.median))), slowTenth: r2(mean(rs.map((r) => r.slowTenth))),
  };
};
const PROFILES = ['performance', 'balanced'];
const PAGES = ['firefox0', 'firefox', 'chromium'], SKIES = ['off', 'day', 'night', 'cloudy'];
const TERMS = [['tt++', 'direct'], ['tt++', 'mmapper'], ['mudlet', 'mmapper']];
const table = {};
for (const p of PROFILES) {
  table[p] = {};
  for (const c of PAGES) for (const s of SKIES) for (const sc of ['u', 'c']) table[p][`${c} ${s} ${sc}`] = cell(p, c, s, sc);
  for (const [c, rt] of TERMS) for (const sc of ['u', 'c']) table[p][`${c} ${rt} ${sc}`] = cell(p, c, rt, sc);
}
// The main chart (performance): u and c per row; "weather on" = the slowest sky by the mean of the runs' medians.
const slowest = (p, c, sc) => { let best = null; for (const s of ['day', 'night', 'cloudy']) { const x = cell(p, c, s, sc); if (x.runs && (!best || x.median > best.cell.median)) best = { sky: s, cell: x }; } return best; };
const row = (label, f) => ({ label, u: f('u'), c: f('c') });
const pick = (x, extra = {}) => (x ? { median: x.median, slowTenth: x.slowTenth, medians: x.medians, slowTenths: x.slowTenths, runs: x.runs, ...extra } : null);
const chartFor = (p) => [
  row('tt++ through MMapper', (sc) => pick(cell(p, 'tt++', 'mmapper', sc))),
  row('Mudlet through MMapper', (sc) => pick(cell(p, 'mudlet', 'mmapper', sc))),
  row('Firefox, instant paint, weather off', (sc) => pick(cell(p, 'firefox0', 'off', sc))),
  row('Firefox, instant paint, weather on', (sc) => { const s = slowest(p, 'firefox0', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('Firefox, weather off', (sc) => pick(cell(p, 'firefox', 'off', sc))),
  row('Firefox, weather on', (sc) => { const s = slowest(p, 'firefox', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('Chromium, weather off', (sc) => pick(cell(p, 'chromium', 'off', sc))),
  row('Chromium, weather on', (sc) => { const s = slowest(p, 'chromium', sc); return s && pick(s.cell, { sky: s.sky }); }),
  row('tt++ direct (reference)', (sc) => pick(cell(p, 'tt++', 'direct', sc))),
];
const out = {
  series: 'M41, stage 97: the final comparison series', made: new Date().toISOString(),
  build: 'dist-f97b = bench/97-feat d163541e (main + Chromium night on the placeholders + BENCH95/BENCH96)',
  rules: { firefox: 'rule W (first whole-window commit >= domOut + 3.6 ms)', chromium: 'S2 (first output-covering commit >= domOut + 1.5 ms)', terminals: 'first commit after the send' },
  units: 'ms after the server sends; median and slow tenth (p90) per run of 80 sends (the first dropped); package W and client CPU % during the sends',
  weatherOn: 'the slowest of day (still), night and cloudy by the mean of the two runs\' medians, per client and scene; the sky is named',
  blocks, chart: { performance: chartFor('performance'), balanced: chartFor('balanced') }, cells: table, runs,
};
const jsonOut = opt('--json');
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');

// Tables (markdown): per profile, the runs' medians / slow tenths, W, CPU.
const lines = [];
const fmt = (x) => (x.runs ? `${x.medians.map(r1).join(', ')} / ${x.slowTenths.map(r1).join(', ')}` : '-');
const fw = (x) => (x.runs ? x.packageW.map(r1).join(', ') : '-');
const fc = (x) => (x.runs ? x.clientCpuPct.map((v) => (Number.isFinite(v) ? v.toFixed(0) : '-')).join(', ') : '-');
for (const p of PROFILES) {
  lines.push(`\n#### ${p}\n`, '| client | where | u: ms median / slow tenth | W | CPU % | c: ms median / slow tenth | W | CPU % |', '|---|---|---|---|---|---|---|---|');
  for (const c of PAGES) for (const s of SKIES) { const u = table[p][`${c} ${s} u`], cc = table[p][`${c} ${s} c`]; lines.push(`| ${c} | ${s} | ${fmt(u)} | ${fw(u)} | ${fc(u)} | ${fmt(cc)} | ${fw(cc)} | ${fc(cc)} |`); }
  for (const [c, rt] of TERMS) { const u = table[p][`${c} ${rt} u`], cc = table[p][`${c} ${rt} c`]; lines.push(`| ${c} | ${rt} | ${fmt(u)} | ${fw(u)} | ${fc(u)} | ${fmt(cc)} | ${fw(cc)} | ${fc(cc)} |`); }
  lines.push(`\nChart rows (${p}; mean of the runs' medians / slow tenths):\n`, '| row | u | c |', '|---|---|---|');
  for (const r of out.chart[p]) { const f = (x) => (x ? `${r1(x.median)} / ${r1(x.slowTenth)}${x.sky ? ` (${x.sky})` : ''}` : '-'); lines.push(`| ${r.label} | ${f(r.u)} | ${f(r.c)} |`); }
}
const inv = runs.filter((r) => r.invalid.length);
lines.push(`\nRuns: ${runs.length}, INVALID: ${inv.length}${inv.map((r) => `\n- ${r.name}: ${r.invalid.join(' | ')}`).join('')}`);
const md = lines.join('\n') + '\n';
if (opt('--md')) fs.writeFileSync(opt('--md'), md);
console.log(md);
