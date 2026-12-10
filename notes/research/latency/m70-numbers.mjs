// Stage 103, M70: MMapper's integrated client against tt++ in kitty through MMapper (series-103-m70.sh), reduced to
// one numbers file in the shape of review/m69-numbers.json (m69-numbers.mjs), so the report builder's adapter
// (page/build-latency-page.mjs loadNumbers) reads it as it reads M69's: runs[] and cells[profile]["<client> <route>
// <scene>"]. Clients: `mmapper client` (MMapper's Client Panel, commit-bench.mjs mode mmclient) and `tt++` (kitty),
// route `mmapper` for both; a builder key would be perf.mmc.mm.u with WHO.mmc = 'mmapper client' (tt.mm as in M69).
//
//   node notes/research/latency/m70-numbers.mjs [--json review/m70-numbers.json] [--plan <plan file>]
//        (default $S103/series-m70.plan; the smoke's plan, series-m70-smoke.plan, reduces the smoke)
//
// Reads the blocks of the plan under $S103 (default ~/.cache/webcockpit-latency/s103): <block>.txt and the dumps
// <block>/<label>.json. Label `<block> r<round> <config> <what>.<scene>`.
// The ruler: server socket write -> the client's Wayland commit that carries the text. Per send (the first of a
// run dropped, as everywhere):
//   tt++ (kitty)     the first commit of the main surface after the send (m69-numbers.mjs `firstCommit`, unchanged)
//   MMapper client   the first commit of MMapper's main window after the send whose damage holds a rectangle taller
//                    than 40 buffer px: its input line's caret blinks about twice a second, each blink a commit of its
//                    own whose only damage is the caret (20-24 x 36 px), which `first` could take for the text. The
//                    other rule (`first`) is kept per run as otherRule. The map canvas is a subsurface of its own (not
//                    measured; it repaints once per command in the typed scene).
// Per run: median, slow tenth (p90), n, package W and client CPU over the sends (for MMapper's client: MMapper's
// processes), pictures a second, key -> wire (typed scene), and for MMapper's client the measured surface's commits a
// second at rest (the bench's own figures: the 5 s before the first send; between replies) and the share of sends
// whose first commit was a caret blink.
// Runs with an INVALID or STOP remark are kept in the JSON, marked, and left out of every cell.
// A cell = the runs of one profile, client and scene: `median` and `slowTenth` are the means of the runs' (as M69),
// `medianOfRunMedians` and `medianOfRunSlowTenths` the medians. Against M69: review/m69-numbers.json's tt++ mmapper
// cells beside this series' kitty cells.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { perSend, q } from './review/scripts/r5/lib.mjs';

const here = path.dirname(new URL(import.meta.url).pathname);
const S = process.env.S103 ?? path.join(os.homedir(), '.cache/webcockpit-latency/s103');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1]; };
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const RAPL_RANGE = (() => { try { return Number(fs.readFileSync('/sys/class/powercap/intel-rapl:0/max_energy_range_uj', 'utf8')) / 1e6; } catch { return 262143.32885; } })();
const planFile = opt('--plan') ?? path.join(S, 'series-m70.plan');
if (!fs.existsSync(planFile)) { console.error(`no plan at ${planFile}`); process.exit(2); }
const plan = fs.readFileSync(planFile, 'utf8').split('\n').filter(Boolean).map((l) => { const [block, profile, runs] = l.split('\t'); return { block, profile, planned: runs.split(' ').length }; });

const fin = (a) => a.filter(Number.isFinite);
const mean = (a0) => { const a = fin(a0); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; };
const med = (a0) => q(fin(a0), 0.5);
const spread = (a0) => { const a = fin(a0); return a.length ? Math.max(...a) - Math.min(...a) : NaN; };
const rng = (a0, d = 1) => { const a = fin(a0); return a.length ? `${Math.min(...a).toFixed(d)}–${Math.max(...a).toFixed(d)}` : '-'; };

// ---------------------------------------------------------------- the block's text file (as m69-numbers.mjs)
function logRuns(block) {
  const f = path.join(S, `${block}.txt`);
  if (!fs.existsSync(f)) return null;
  const out = { date: null, runs: [], stops: [] };
  let cur = null, st = null, guard = [];
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const h0 = line.match(/^# \S+ start (\S+)/);
    if (h0 && !out.date) { out.date = h0[1]; continue; }
    if (/^# guard /.test(line)) { guard.push(line.slice(8)); continue; }
    if (/^# \d\d:\d\d:\d\d /.test(line)) { st = line.slice(2, 10); continue; }
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+)\.([uc])$/);
    if (h) {
      cur = { block: h[1], round: Number(h[2]), cfg: h[3], what: h[4], scene: h[5], name: line.slice(3).trim().replace(/[ /]/g, '_'), start: st, guard, invalid: [], notes: [], pics: NaN, header: null };
      guard = []; out.runs.push(cur);
      continue;
    }
    if (line.startsWith('# STOP')) { out.stops.push(line.slice(2)); if (cur) cur.invalid.push(line.slice(2)); continue; }
    if (!cur) continue;
    const cs = line.match(/cost sends\s+(\d+) s: package ([\d.-]+) W .*client CPU ([\d.]+) %.*pictures ([\d.]+)\/s/);
    if (cs) cur.pics = +cs[4];
    if (/^(kitty|mmclient) sends \d+ /.test(line)) cur.header = line.slice(0, line.indexOf('  battery') > 0 ? line.indexOf('  battery') : 200);
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
    if (line.startsWith('# NOTE')) cur.notes.push(line.slice(2));
  }
  return out;
}

// ---------------------------------------------------------------- the rules
/** A terminal: per send after the first, the first commit of the main surface at or after it (m69-numbers.mjs). */
const firstCommit = (d) => perSend(d).map((s) => s.cs.find((c) => c[0] >= 0)?.[0] ?? NaN);
const tall = (rects) => rects.some((r) => Number(r.replace('s:', '').split(',')[3]) > 40);
/** MMapper's client: the first commit after the send with a damage rectangle taller than the caret's. */
const textCommit = (d) => perSend(d).map((s) => s.cs.find((c) => c[0] >= 0 && tall(c[3]))?.[0] ?? NaN);
/** The share of sends whose first commit was a caret blink only (no tall damage). */
const blinkFirst = (d) => { const p = perSend(d).map((s) => s.cs.find((c) => c[0] >= 0)).filter(Boolean); return p.length ? p.filter((c) => !tall(c[3])).length / p.length : NaN; };
const stat = (a) => { const v = fin(a); return { n: v.length, median: q(v, 0.5), p90: q(v, 0.9) }; };
function phase(d, ph) {
  const c = d.costs?.[ph];
  if (c?.length !== 2) return null;
  const s = (c[1].t - c[0].t) / 1000;
  let e = c[1].e.package - c[0].e.package, wrapped = false;
  if (e < 0) { e += RAPL_RANGE; wrapped = true; }
  return { s, W: e / s, cpu: ((c[1].cpu - c[0].cpu) / s) * 100, mm: Number.isFinite(c[1].mm) ? ((c[1].mm - c[0].mm) / s) * 100 : NaN, wrapped };
}

// ---------------------------------------------------------------- the runs
const CLIENT = { mmclient: 'mmapper client', kitty: 'tt++' };
const runs = [], blocksSeen = [], stops = [], aborted = [];
let planned = 0;
for (const b of plan) {
  planned += b.planned;
  const L = logRuns(b.block);
  for (const x of fs.readdirSync(S)) if (x.startsWith(`${b.block}.aborted-`)) aborted.push(x);
  if (!L) continue;
  blocksSeen.push(b.block);
  for (const s of L.stops) stops.push(`${b.block}: ${s}`);
  for (const lr of L.runs) {
    const mmc = lr.cfg === 'mmclient';
    const r = {
      block: b.block, profile: b.profile, round: lr.round, name: lr.name, date: (L.date ?? '').slice(0, 10), start: lr.start, part: 'chart',
      client: CLIENT[lr.cfg] ?? lr.cfg, scene: lr.scene, sky: null, route: lr.what,
      rule: null, n: 0, median: null, slowTenth: null, packageW: null, clientCpuPct: null, mmapperCpuPct: null, picturesPerS: r2(lr.pics), keyToWire: null,
      invalid: [...lr.invalid], notes: [...lr.notes], guard: lr.guard,
    };
    if (!CLIENT[lr.cfg]) r.invalid.push(`INVALID: unknown config ${lr.cfg}`);
    const file = path.join(S, b.block, `${lr.name}.json`);
    let d = null;
    if (fs.existsSync(file)) { try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { r.invalid.push(`INVALID: dump unreadable: ${String(e).slice(0, 50)}`); } }
    else if (!r.invalid.some((x) => /no dump/.test(x))) r.invalid.push('INVALID: no dump');
    if (d) {
      try {
        const lat = mmc ? textCommit(d) : firstCommit(d);
        r.rule = mmc ? 'first commit with damage taller than the caret (> 40 px)' : 'first';
        if (mmc) {
          const o = stat(firstCommit(d)); r.otherRule = { rule: 'first', median: r2(o.median), slowTenth: r2(o.p90), n: o.n };
          r.caretFirstShare = r2(blinkFirst(d));
          r.surface = d.mmclient?.surface ?? d.main;
          r.restPerS = { beforeSends: r2(d.mmclient?.restBefore), betweenReplies: r2(d.mmclient?.restBetween) };
          r.play = d.mmclient?.play ?? null;
        }
        const s = stat(lat);
        r.n = s.n; r.sends = d.sends.length - 1; r.median = r2(s.median); r.slowTenth = r2(s.p90);
        r.lat = fin(lat);
        const c = phase(d, 'sends');
        if (c) { r.packageW = r2(c.W); r.clientCpuPct = r2(c.cpu); r.mmapperCpuPct = r2(c.mm); r.seconds = r2(c.s); if (c.wrapped) r.wrapped = true; }
        const kw = []; for (let i = 1; i < d.sends.length; i++) if (d.enter?.[i] != null && d.injects?.[i]) kw.push(d.injects[i][1] - d.enter[i]);
        r.keyToWire = kw.length ? r2(q(kw, 0.5)) : null;
        if (s.n < r.sends * 0.75) r.invalid.push(`INVALID: only ${s.n} of ${r.sends} sends have a commit by the rule`);
      } catch (e) { r.invalid.push(`INVALID: reduction failed: ${String(e).slice(0, 80)}`); }
      if (d.mmapper) r.mmapper = { version: d.mmapper.version, xml: d.mmapper.xml, gmcp: d.mmapper.gmcp };
    }
    runs.push(r);
  }
}
if (!runs.length) { console.error(`no runs under ${S} for ${planFile}`); process.exit(1); }

// ---------------------------------------------------------------- cells
const PROFILES = ['performance', 'balanced'];
const ROWS = [['mmapper client', 'mmapper'], ['tt++', 'mmapper']];
const good = (r) => !r.invalid.length && Number.isFinite(r.median);
function cellOf(profile, client, route, scene) {
  const rs = runs.filter((r) => r.profile === profile && r.client === client && r.route === route && r.scene === scene && good(r)).sort((a, b) => a.round - b.round);
  return {
    runs: rs.length, medians: rs.map((r) => r.median), slowTenths: rs.map((r) => r.slowTenth), packageW: rs.map((r) => r.packageW), clientCpuPct: rs.map((r) => r.clientCpuPct),
    picturesPerS: rs.map((r) => r.picturesPerS), lateShares: rs.map(() => null),
    median: r2(mean(rs.map((r) => r.median))), slowTenth: r2(mean(rs.map((r) => r.slowTenth))),
    medianOfRunMedians: r2(med(rs.map((r) => r.median))), medianOfRunSlowTenths: r2(med(rs.map((r) => r.slowTenth))),
    lateShare: null, watts: r2(mean(rs.map((r) => r.packageW))), cpu: r2(mean(rs.map((r) => r.clientCpuPct))),
    ...(client === 'mmapper client' ? { restPerS: r2(mean(rs.map((r) => r.restPerS?.betweenReplies))), caretFirstShare: r2(mean(rs.map((r) => r.caretFirstShare))), firstRuleMedian: r2(mean(rs.map((r) => r.otherRule?.median))) } : {}),
  };
}
const cells = {};
for (const p of PROFILES) {
  cells[p] = {};
  for (const [c, rt] of ROWS) for (const sc of ['u', 'c']) {
    const x = cellOf(p, c, rt, sc);
    if (x.runs || runs.some((r) => r.profile === p && r.client === c && r.route === rt && r.scene === sc)) cells[p][`${c} ${rt} ${sc}`] = x;
  }
}
const C = (p, c, sc) => cells[p]?.[`${c} mmapper ${sc}`] ?? null;
/** r9's rule on two cells; d = a − b. */
function versus(a, b, k = 'median') {
  if (!a?.runs || !b?.runs) return null;
  const d = a[k] - b[k], arr = k === 'median' ? 'medians' : 'slowTenths';
  const sa = spread(a[arr]), sb = spread(b[arr]);
  return { delta: r2(d), different: Math.abs(d) >= 1 && Math.abs(d) > sa && Math.abs(d) > sb, spreads: [r2(sa), r2(sb)] };
}
const verdicts = {};
for (const p of PROFILES) {
  verdicts[p] = {};
  for (const sc of ['u', 'c']) {
    const m = versus(C(p, 'mmapper client', sc), C(p, 'tt++', sc)), t = versus(C(p, 'mmapper client', sc), C(p, 'tt++', sc), 'slowTenth');
    if (m && t) verdicts[p][`mmapper client vs tt++ ${sc}`] = { median: m.different, slowTenth: t.different, deltaMedian: m.delta, deltaSlowTenth: t.delta };
  }
}

// ---------------------------------------------------------------- tables
const lines = [];
const P = (s = '') => lines.push(s);
const dates = [...new Set(runs.map((r) => r.date))].join(', ');
const times = runs.map((r) => r.start).filter(Boolean);
P('# M70 (stage 103): MMapper\'s integrated client against tt++ in kitty through MMapper');
P(`stage dir ${S}; plan ${path.basename(planFile)}; blocks with runs: ${blocksSeen.length} of ${plan.length}; date ${dates}; first run ${times[0] ?? '-'}, last ${times[times.length - 1] ?? '-'}`);
const inv = runs.filter((r) => r.invalid.length);
P(`runs: ${runs.length} of ${planned} planned; with an INVALID or STOP remark (left out of every cell): ${inv.length}; RAPL counter wraps corrected: ${runs.filter((r) => r.wrapped).length}`);
for (const r of inv) P(`- ${r.name}: ${r.invalid.join(' | ').slice(0, 400)}`);
const busy = runs.filter((r) => r.guard.some((g) => /BUSY/.test(g)));
P(`guard: ${runs.length - busy.length} runs started on a first OK look; ${busy.length} waited`);
if (stops.length) P(`STOP lines:\n${stops.map((s) => `- ${s}`).join('\n')}`);
if (aborted.length) P(`blocks run again after a STOP (the first try kept aside, not reduced): ${aborted.join(', ')}`);
const cellLine = (x) => (x?.runs ? `${x.median.toFixed(1)} (${rng(x.medians)}; median ${r1(x.medianOfRunMedians)}) | ${x.slowTenth.toFixed(1)} (median ${r1(x.medianOfRunSlowTenths)}) | ${r1(x.watts)} | ${r1(x.cpu)} | ${x.runs}` : '- | - | - | - | 0');
for (const p of PROFILES) {
  if (!Object.values(cells[p]).some((x) => x.runs)) continue;
  P(`\n## ${p}: per cell, mean of the run medians (range; median of them) | mean slow tenth (median of them) | package W | client CPU % | runs`);
  P('| client | text on its own (u) | reply to a typed command (c) |'); P('|---|---|---|');
  for (const [c] of ROWS) P(`| ${c} | ${cellLine(C(p, c, 'u'))} | ${cellLine(C(p, c, 'c'))} |`);
  for (const sc of ['u', 'c']) {
    const x = C(p, 'mmapper client', sc);
    if (x?.runs) P(`- MMapper client ${sc}: measured surface commits at rest ${r1(x.restPerS)}/s (between replies, mean of runs; the caret's blink); sends whose first commit was a caret blink ${r1(x.caretFirstShare * 100)} %; by the plain first-commit rule ${r1(x.firstRuleMedian)} ms median`);
    const m = versus(C(p, 'mmapper client', sc), C(p, 'tt++', sc)), t = versus(C(p, 'mmapper client', sc), C(p, 'tt++', sc), 'slowTenth');
    if (m) P(`- MMapper client − tt++ (${sc === 'u' ? 'text' : 'typed'}): median ${m.delta >= 0 ? '+' : ''}${m.delta.toFixed(1)} ms (${m.different ? 'different' : 'level'} by r9), slow tenth ${t.delta >= 0 ? '+' : ''}${t.delta.toFixed(1)} (${t.different ? 'different' : 'level'})`);
  }
}
// M69's reference row beside this series' kitty cells (the same bench, server bytes and rule).
const m69File = path.join(here, 'review', 'm69-numbers.json');
const againstM69 = [];
if (fs.existsSync(m69File)) {
  const J = JSON.parse(fs.readFileSync(m69File, 'utf8'));
  P('\n## tt++ through MMapper: M69 (review/m69-numbers.json) → M70, mean of run medians / slow tenths');
  for (const p of PROFILES) for (const sc of ['u', 'c']) {
    const o = J.cells?.[p]?.[`tt++ mmapper ${sc}`], x = C(p, 'tt++', sc);
    if (!o?.runs || !x?.runs) continue;
    const d = x.median - o.median, dt = x.slowTenth - o.slowTenth;
    againstM69.push({ profile: p, scene: sc, m69: [o.median, o.slowTenth], m70: [x.median, x.slowTenth], delta: [r2(d), r2(dt)], m69Runs: o.runs, m70Runs: x.runs, oneMsOrMore: Math.abs(d) >= 1 || Math.abs(dt) >= 1 });
    P(`- ${p} ${sc}: ${o.median.toFixed(1)} / ${o.slowTenth.toFixed(1)} (n${o.runs}, ${rng(o.medians)}) → ${x.median.toFixed(1)} / ${x.slowTenth.toFixed(1)} (n${x.runs}, ${rng(x.medians)}): Δ ${d >= 0 ? '+' : ''}${d.toFixed(1)} / ${dt >= 0 ? '+' : ''}${dt.toFixed(1)}${Math.abs(d) >= 1 || Math.abs(dt) >= 1 ? '  <-- 1 ms or more' : ''}`);
  }
}
console.log(lines.join('\n') + '\n');

const jsonOut = opt('--json');
if (jsonOut) {
  const out = {
    series: 'M70, stage 103: MMapper\'s integrated client (its Client Panel) against tt++ in kitty through MMapper', made: new Date().toISOString(),
    dates, plan: path.basename(planFile),
    rules: { 'mmapper client': 'first commit of MMapper\'s main window after the send with a damage rectangle taller than 40 buffer px (not the input caret\'s blink)', terminals: 'first commit after the send' },
    units: 'ms after the server sends; median and slow tenth (p90) per run (80 sends, the first dropped); a cell\'s median and slowTenth are the means of its runs\' (as M69), medianOfRunMedians and medianOfRunSlowTenths their medians; package W and client CPU % during the sends (MMapper\'s client: MMapper\'s processes)',
    verdictRule: 'two rows differ when the mean of the runs\' medians (or slow tenths) differs by >= 1 ms and by more than either row\'s run spread (r9)',
    notes: [
      'client "mmapper client" = MMapper 26.06.0\'s integrated client (commit-bench.mjs mode mmclient), its window tiled on the bench\'s workspace with MMapper\'s default docks; "tt++" = tt++ in kitty through MMapper (M69\'s row, MMapper\'s window on another workspace). Route mmapper for both: the same server bytes (no GMCP to the client, XML on as MMapper asks).',
      'restPerS: commits a second of MMapper\'s main window between replies (its input caret blinks); caretFirstShare: the share of sends whose first commit was only the caret (the rule skips those)',
      'againstM69: this series\' tt++ cells beside review/m69-numbers.json\'s, same bench, rule and server bytes',
    ],
    blocks: blocksSeen, planned, stops, aborted, cells, verdicts, againstM69,
    runs: runs.map(({ lat, ...r }) => r),
  };
  fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${jsonOut}`);
}
