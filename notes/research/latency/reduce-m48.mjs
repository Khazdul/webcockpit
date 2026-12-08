// M48 (stage 99, goal 1): the start page under Firefox's layout.frame_rate 0, reduced. For each run of the blocks
// m48-{bala,perf}-r{1,2} (~/.cache/webcockpit-latency/s99, or $M48_ROOT): the idle phase's package W, client CPU and
// pictures/s (the series log), and from the two verify lines (after the warm-up, at the end) the sky engine's rates
// (TRIAL99 counters: loop steps, painted frames, bodies, clouds, precip a second), its clock and the page's frame-rate
// answer. A run counts when it has an idle cost, no INVALID line, and both verifies show the start page with the arm's
// flag; the clock the arm wants is checked (sky-off 'off', freeze/reduce 'still', sky-tick 'timer', the rest 'raf';
// `fix` is 'timer' only once the page says 'asap': it is reported, not required).
// Then per profile, state, client and arm: the runs' W (each, in block order), the median, the spread, CPU, pictures/s,
// the engine's rates, and the arm's W against the same client's base and against default Firefox's base.
//   node notes/research/latency/reduce-m48.mjs [block ...]
import fs from 'node:fs';

const ROOT = (process.env.M48_ROOT ?? process.env.HOME + '/.cache/webcockpit-latency/s99') + '/';
const blocks = process.argv.slice(2).length ? process.argv.slice(2) : ['m48-bala-r1', 'm48-perf-r1', 'm48-perf-r2', 'm48-bala-r2'];
const FLAG = { base: 'base', 'sky-freeze': 'base', 'sky-reduce': 'base', fix: 'sky-tick-asap:16.667' };
const wantClock = (arm) => (arm === 'sky-off' ? 'off' : arm === 'sky-freeze' || arm === 'sky-reduce' ? 'still' : arm.startsWith('sky-tick:') ? 'timer' : arm === 'fix' ? null : 'raf');

function logRuns(block) {
  const f = `${ROOT}${block}.txt`;
  if (!fs.existsSync(f)) return [];
  const out = [];
  let cur = null;
  let profile = null;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const st = line.match(/^# \S+ locked=.* profile=(\S+)/);
    if (st) profile = st[1]; // the state line just before each header
    const h = line.match(/^## (\S+) r(\d+) (\S+) (\S+) (\S+)/);
    if (h) {
      cur = { block, round: +h[2], client: h[3], state: h[4], arm: h[5], profile, idle: null, invalid: [], v0: null, v1: null, i: out.length };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const c = line.match(/cost idle\s+\d+ s: package ([\d.]+) W .*client CPU ([\d.]+) %\s+pictures ([\d.]+)\/s/);
    if (c) cur.idle = { W: +c[1], cpu: +c[2], pics: +c[3] };
    const v0 = !line.includes('verify(end)') && line.match(/ verify=(\{.*?\})  \{/);
    if (v0) try { cur.v0 = JSON.parse(v0[1]); } catch { /* left */ }
    const v = line.match(/^\s*verify\(end\)=(\{.*\})\s*$/);
    if (v) try { cur.v1 = JSON.parse(v[1]); } catch { /* left */ }
    if (line.startsWith('# INVALID')) cur.invalid.push(line.slice(2));
  }
  return out;
}

function check(r) {
  const why = [...r.invalid];
  if (!r.idle) why.push('no idle cost');
  const flag = FLAG[r.arm] ?? r.arm;
  for (const [k, v] of [['start', r.v0], ['end', r.v1]]) {
    if (!v) { why.push(`no verify (${k})`); continue; }
    if (v.page !== 'start' || v.cockpit) why.push(`not on the start page (${k}: ${v.page})`);
    if (v.trialLS !== flag) why.push(`flag ${v.trialLS} (${k}), not ${flag}`);
  }
  const want = wantClock(r.arm);
  const got = r.v1?.trial?.clock ?? null;
  if (want && got !== want) why.push(`clock ${got}, not ${want}`);
  return why;
}

const rate = (r, k) => {
  const a = r.v0, b = r.v1;
  if (!a?.trial || !b?.trial || !(b.at > a.at)) return NaN;
  return ((b.trial[k] - a.trial[k]) / (b.at - a.at)) * 1000;
};
const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN; };
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '-');
const f0 = (x) => (Number.isFinite(x) ? x.toFixed(0) : '-');

const runs = blocks.flatMap(logRuns).map((r) => ({ ...r, why: check(r) }));
const ok = runs.filter((r) => !r.why.length);
console.log(`M48 reduced ${new Date().toISOString()}  blocks ${blocks.join(' ')}  runs ${runs.length}, valid ${ok.length}`);
for (const r of runs.filter((x) => x.why.length)) console.log(`  NOT COUNTED ${r.block} ${r.client} ${r.state} ${r.arm}: ${r.why.join('; ')}`);

const key = (r) => `${r.profile}|${r.state}|${r.client}|${r.arm}`;
const groups = new Map();
for (const r of ok) (groups.get(key(r)) ?? groups.set(key(r), []).get(key(r))).push(r);
const baseW = (p, s, c) => med((groups.get(`${p}|${s}|${c}|base`) ?? []).map((r) => r.idle.W));

const profiles = [...new Set(ok.map((r) => r.profile))];
const states = [...new Set(ok.map((r) => r.state))];
const clients = ['firefox0', 'firefox', 'chromium'];
for (const p of profiles) {
  for (const s of states) {
    console.log(`\n== profile ${p}, sky ${s}  (idle package W, each run in block order | median, spread | client CPU % | pictures/s | engine a second: loop steps, painted, bodies, clouds, precip | clock, frame rate | ΔW vs this client's base, vs default Firefox's base)`);
    const ffBase = baseW(p, s, 'firefox');
    for (const c of clients) {
      const arms = [...new Set([...groups.keys()].filter((k) => k.startsWith(`${p}|${s}|${c}|`)).map((k) => k.split('|')[3]))];
      arms.sort((a, b) => (a === 'base' ? -1 : b === 'base' ? 1 : a.localeCompare(b)));
      const own = baseW(p, s, c);
      for (const a of arms) {
        const g = groups.get(`${p}|${s}|${c}|${a}`).sort((x, y) => blocks.indexOf(x.block) - blocks.indexOf(y.block));
        const W = g.map((r) => r.idle.W);
        const m = med(W);
        const clocks = [...new Set(g.map((r) => `${r.v1.trial?.clock ?? '-'}/${r.v1.trial?.rate ?? r.v1.quiet?.mode ?? '-'}`))].join(' ');
        console.log(
          `  ${c.padEnd(8)} ${a.padEnd(16)} ${W.map(f1).join(' ').padEnd(24)} | ${f1(m).padStart(5)} ±${f1((Math.max(...W) - Math.min(...W)) / 2).padEnd(4)} | ${f0(med(g.map((r) => r.idle.cpu))).padStart(4)} % | ${f0(med(g.map((r) => r.idle.pics))).padStart(5)}/s | ` +
            `${['ticks', 'paints', 'bodies', 'clouds', 'precip'].map((k) => f0(med(g.map((r) => rate(r, k))))).join(' ').padEnd(22)} | ${clocks.padEnd(14)} | ${a === 'base' ? '' : `${m - own >= 0 ? '+' : ''}${f1(m - own)}`.padStart(6)} ${Number.isFinite(ffBase) ? `${m - ffBase >= 0 ? '+' : ''}${f1(m - ffBase)}` : '-'}`,
        );
      }
    }
  }
}
console.log('\nFigures are the idle phase only (the page sat on the start page); a W is a package mean over the phase. Spread = half the range of the runs.');
