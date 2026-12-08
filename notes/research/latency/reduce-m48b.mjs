// M48b (stage 99 goal 1, ADR 0199): the start sky's final series, reduced. Blocks m48b-<prof>-r<r>-<m|f>
// (~/.cache/webcockpit-latency/s99, or $M48B_ROOT): for each start-page run, the idle phase's package W, client CPU and
// pictures/s (the series log), and from the two verify lines (after the warm-up, at the end) the sky's paints a second
// (BENCH99S counters: paints = loop steps that painted, bodies, clouds, precip) and its clock (data-sky-clock: feat
// only). A run counts when it has an idle cost, no INVALID line, and both verifies show the start page. The checks: feat
// with Firefox frame_rate 0 must say 'timer', feat elsewhere 'raf'; main has no clock attribute.
// Then per profile, sky state, client: main's and feat's runs (W each, in block order), medians, spreads, CPU,
// pictures/s, paints a second; feat - main; Firefox frame_rate 0 against default Firefox (the pass line: frame_rate 0 at
// or below default Firefox + 4 W; level elsewhere, r9's "different": at least 1 W and more than either side's spread).
// The cockpit runs (`cockpit`): the sky gone (no .wc-start-sky, no paints between the verifies), send -> commit and
// send -> frame shown medians / p90.
//   node notes/research/latency/reduce-m48b.mjs [block ...]
import fs from 'node:fs';

const ROOT = (process.env.M48B_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s99') + '/';
const ORDER = ['m48b-bala-r1-m', 'm48b-bala-r1-f', 'm48b-perf-r1-f', 'm48b-perf-r1-m', 'm48b-perf-r2-m', 'm48b-perf-r2-f', 'm48b-bala-r2-f', 'm48b-bala-r2-m'];
const blocks = process.argv.slice(2).length ? process.argv.slice(2) : ORDER;

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const build = block.match(/-([mf])$/)?.[1] ?? '?';
  const out = [];
  let cur = null;
  let profile = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const st = line.match(/^# \S+ locked=.* profile=(\S+)/);
    if (st) profile = st[1];
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+) (\S+)/);
    if (h) {
      cur = { block, build, round: +h[2], client: h[3], state: h[4], i: +h[5], profile, idle: null, invalid: [], v0: null, v1: null, text: {} };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+\d+ s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c) cur.idle = { W: +c[1], cpu: +c[2], pics: +c[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  /);
    if (v0) try { cur.v0 = JSON.parse(v0[1]); } catch { /* left */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.v1 = JSON.parse(v[1]); } catch { /* left */ }
    const t = line.match(/^\s+send -> (commit|frame shown)\s+n\s+(\d+).*median\s+([\d.-]+)\s+p90\s+([\d.-]+)/);
    if (t) cur.text[t[1]] = { n: +t[2], med: +t[3], p90: +t[4] };
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

function check(r) {
  const why = [...r.invalid];
  if (!r.idle) why.push('no idle cost');
  if (r.state === 'cockpit') {
    for (const [k, v] of [['start', r.v0], ['end', r.v1]]) {
      if (!v) why.push(`no verify (${k})`);
      else if (v.page !== 'cockpit' && !v.cockpit) why.push(`not in the cockpit (${k}: ${v.page})`);
    }
    return why;
  }
  for (const [k, v] of [['start', r.v0], ['end', r.v1]]) {
    if (!v) { why.push(`no verify (${k})`); continue; }
    if (v.page !== 'start' || v.cockpit) why.push(`not on the start page (${k}: ${v.page})`);
    if (!v.sb) why.push(`no sky counters (${k}): not a BENCH99S build?`);
  }
  return why;
}

/** The clock the build should show: feat 'timer' under frame_rate 0, 'raf' elsewhere; main none. */
function clockFault(r) {
  const got = r.v1?.sky?.skyClock ?? null;
  const want = r.build === 'm' ? null : r.client === 'firefox0' ? 'timer' : 'raf';
  return got === want ? null : `clock ${got}, not ${want}`;
}

const rate = (r, k) => {
  const a = r.v0, b = r.v1;
  if (!a?.sb || !b?.sb || !(b.at > a.at)) return NaN;
  return ((b.sb[k] - a.sb[k]) / (b.at - a.at)) * 1000;
};
const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const spread = (a) => (a.length ? (Math.max(...a) - Math.min(...a)) / 2 : NaN);
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : '-');
const sg = (x) => (Number.isFinite(x) ? `${x >= 0 ? '+' : ''}${x.toFixed(1)}` : '-');

const runs = blocks.flatMap(logRuns).map((r) => ({ ...r, why: check(r) }));
const ok = runs.filter((r) => !r.why.length);
console.log(`M48b reduced ${new Date().toISOString()}  blocks ${blocks.join(' ')}  runs ${runs.length}, valid ${ok.length}`);
for (const r of runs.filter((x) => x.why.length)) console.log(`  NOT COUNTED ${r.block} ${r.client} ${r.state} ${r.i}: ${r.why.join('; ')}`);
for (const r of ok.filter((x) => x.state !== 'cockpit')) { const f = clockFault(r); if (f) console.log(`  CLOCK FAULT ${r.block} ${r.client} ${r.state} ${r.i}: ${f}`); }

const start = ok.filter((r) => r.state !== 'cockpit');
const sel = (p, s, c, b) => start.filter((r) => r.profile === p && r.state === s && r.client === c && r.build === b).sort((x, y) => blocks.indexOf(x.block) - blocks.indexOf(y.block));
const profiles = [...new Set(start.map((r) => r.profile))];
const states = [...new Set(start.map((r) => r.state))];
const summary = [];
for (const p of profiles) {
  for (const s of states) {
    console.log(`\n== profile ${p}, sky ${s}  (idle package W, each run in block order | median ±spread | client CPU % | pictures/s | paints a second: steps, bodies, clouds, precip | clock)`);
    const cell = {};
    for (const c of ['firefox0', 'firefox', 'chromium']) {
      for (const b of ['m', 'f']) {
        const g = sel(p, s, c, b);
        if (!g.length) continue;
        const W = g.map((r) => r.idle.W);
        cell[`${c}|${b}`] = { m: med(W), sp: spread(W), n: W.length };
        const clocks = [...new Set(g.map((r) => r.v1.sky?.skyClock ?? '-'))].join(' ');
        console.log(
          `  ${c.padEnd(8)} ${b === 'm' ? 'main' : 'feat'} ${W.map(f1).join(' ').padEnd(30)} | ${f1(med(W)).padStart(5)} ±${f1(spread(W)).padEnd(4)} | ${f0(med(g.map((r) => r.idle.cpu))).padStart(4)} % | ${f0(med(g.map((r) => r.idle.pics))).padStart(5)}/s | ` +
            `${['paints', 'bodies', 'clouds', 'precip'].map((k) => f0(med(g.map((r) => rate(r, k))))).join(' ').padEnd(20)} | ${clocks}`,
        );
      }
    }
    const d = (c) => { const a = cell[`${c}|m`], b = cell[`${c}|f`]; return a && b ? { d: b.m - a.m, diff: Math.abs(b.m - a.m) >= 1 && Math.abs(b.m - a.m) > Math.max(a.sp, b.sp) } : null; };
    for (const c of ['firefox0', 'firefox', 'chromium']) { const x = d(c); if (x) console.log(`  feat - main ${c.padEnd(8)} ${sg(x.d)} W${x.diff ? '  (different: >= 1 W and over both spreads)' : '  (level)'}`); }
    const f0f = cell['firefox0|f'], fff = cell['firefox|f'];
    if (f0f && fff) {
      const pass = f0f.m <= fff.m + 4;
      console.log(`  feat frame_rate 0 - default Firefox: ${sg(f0f.m - fff.m)} W  (pass line +4 W: ${pass ? 'PASS' : 'FAIL'})`);
      summary.push({ p, s, ff0: f0f.m, ff: fff.m, pass, d: d('firefox0')?.d, dff: d('firefox'), dcr: d('chromium') });
    }
  }
}
console.log('\n== summary (feat): frame_rate 0 vs default Firefox +4 W; feat - main per client');
for (const x of summary) console.log(`  ${x.p.padEnd(12)} ${x.s.padEnd(6)} ff0 ${f1(x.ff0)} W, default ${f1(x.ff)} W: ${x.pass ? 'PASS' : 'FAIL'} | ff0 ${sg(x.d)} | default ${sg(x.dff?.d)}${x.dff?.diff ? ' DIFFERENT' : ''} | chromium ${sg(x.dcr?.d)}${x.dcr?.diff ? ' DIFFERENT' : ''}`);

const cockpit = runs.filter((r) => r.state === 'cockpit');
if (cockpit.length) {
  console.log('\n== the cockpit runs (Firefox frame_rate 0, entered from the start page): the sky gone, the text');
  for (const r of cockpit) {
    const gone = !r.v0?.sky && !r.v1?.sky;
    const p = r.v0?.sb && r.v1?.sb ? r.v1.sb.paints - r.v0.sb.paints : NaN;
    const t = r.text;
    console.log(
      `  ${r.block.padEnd(16)} ${r.build === 'm' ? 'main' : 'feat'} sky root ${gone ? 'gone' : 'STILL THERE'}, paints between the verifies ${Number.isFinite(p) ? p : '-'}${p > 0 ? ' (THE SKY STILL STEPS)' : ''}` +
        ` | send -> commit ${f1(t.commit?.med)} / ${f1(t.commit?.p90)} ms, frame shown ${f1(t['frame shown']?.med)} / ${f1(t['frame shown']?.p90)} ms (n ${t.commit?.n ?? '-'}) | idle ${f1(r.idle?.W)} W ${f0(r.idle?.cpu)} %${r.why.length ? ` | NOT COUNTED: ${r.why.join('; ')}` : ''}`,
    );
  }
}
console.log('\nFigures are the idle phase only; a W is a package mean over the phase. Spread = half the range of the runs.');
